/**
 * Per-player samples, successful probes and found cows. When the crew probes a cow, every player in the
 * scene earns the sample at once, and each keeps their own total across visits. The player
 * whose probe landed also gets a probe counted (`recordProbe`). When the crew takes a cow's last
 * sample, every player in the scene has found that kind of cow, golden or not (`recordCowFound`). A player's first
 * successful probe each UTC day also gives them the daily bonus (`claimDailyBonus`, math in `daily.ts`).
 *
 * Server: keeps each player's stats in memory, keyed by lower-cased address. A player's save
 * is loaded from player Storage (one key per stat) when they appear in the scene (created only
 * when a key is absent, never on a failed read), saved every SAMPLES_FLUSH_SECONDS while it has
 * changed, and saved once more when they leave. Anything earned while a save is still loading
 * is held and added when it arrives. Loaded stats of players in the scene are synced in
 * `PlayerSamplesState` (`state.ts`).
 * The save also keeps whether the player has finished the tutorial (`recordTutorialSeen`), so it shows only once.
 * Client: `getLocalPlayerSamples` reads this player's entry for the HUD.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { getPlayer } from '@dcl/sdk/src/players'
import {
  COWS_STORAGE_KEY,
  DAILY_STORAGE_KEY,
  PROBES_STORAGE_KEY,
  SAMPLE_REWARD_TIERS,
  SAMPLES_FLUSH_SECONDS,
  SAMPLES_LOAD_RETRY_SECONDS,
  SAMPLES_MAX_CONCURRENT_LOADS,
  SAMPLES_ROSTER_POLL_SECONDS,
  SAMPLES_STORAGE_KEY,
  TUTORIAL_STORAGE_KEY
} from './constants'
import {
  dailyBonusStatus,
  msUntilDailyReset,
  parseDailyRecord,
  utcDayNumber,
  type DailyBonusStatus
} from './daily'
import {
  createPlayerSamplesState,
  getPlayerCows,
  getPlayerDaily,
  getPlayerSamples,
  getPlayerTutorialSeen,
  resetPlayerSamplesState,
  writePlayerSamples,
  type FoundCows,
  type PlayerSamplesEntry
} from './state'

// MARK: Server

const ADDRESS = /^0x[0-9a-f]{40}$/

type PlayerStats = {
  /** Samples earned, by anyone's probe while this player was in the scene. */
  samples: number
  /** This player's own successful probes. */
  probes: number
  /** Kinds found, by COW_TYPES id; true once found golden. No prototype (see `stats`). */
  cows: FoundCows
  /** UTC day number of the last daily bonus claim (-1 for never), and the streak day it was. Not added by `addStats`. */
  dailyDay: number
  dailyStreak: number
  /** True once this player has finished the tutorial. Sticks once set. */
  tutorialSeen: boolean
}

function noCows(): FoundCows {
  return Object.create(null) as FoundCows
}

function emptyStats(): PlayerStats {
  return { samples: 0, probes: 0, cows: noCows(), dailyDay: -1, dailyStreak: 0, tutorialSeen: false }
}

/** Adds `from`'s found cows into `into`. Golden sticks once set. */
function mergeCows(into: FoundCows, from: FoundCows): boolean {
  let changed = false
  for (const id of Object.keys(from)) {
    const golden = into[id] === true || from[id] === true
    if (into[id] !== golden) {
      into[id] = golden
      changed = true
    }
  }
  return changed
}

/** The stored shape: id -> { golden }. */
function cowsForStorage(cows: FoundCows): Record<string, { golden: boolean }> {
  const out: Record<string, { golden: boolean }> = {}
  for (const id of Object.keys(cows).sort()) out[id] = { golden: cows[id] === true }
  return out
}

function parseStoredCows(value: unknown): FoundCows {
  const cows = noCows()
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return cows
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (id.length === 0) continue
    const golden = typeof entry === 'object' && entry !== null && (entry as { golden?: unknown }).golden === true
    cows[id] = golden
  }
  return cows
}

/** Loaded stats. No prototype, so an odd key never finds an inherited value. */
const stats: Record<string, PlayerStats> = Object.create(null)
/** Earned before the player's save finished loading. */
const pending: Record<string, PlayerStats> = Object.create(null)
/** Addresses whose stats changed since they were last saved. */
const dirty = new Set<string>()
const loading = new Set<string>()
/** Server time, ms, before which a failed load is not retried. */
const retryAt = new Map<string, number>()
/** Lower-cased addresses in the scene at the last roster poll. */
let present = new Set<string>()
let rosterElapsed = 0
let flushElapsed = 0
let flushing = false

function publish(): void {
  const players: PlayerSamplesEntry[] = []
  for (const address of present) {
    const entry = stats[address]
    if (entry === undefined) continue
    players.push({
      address,
      samples: entry.samples,
      probes: entry.probes,
      cows: Object.keys(entry.cows).map((id) => ({ id, golden: entry.cows[id] === true })),
      dailyDay: entry.dailyDay,
      dailyStreak: entry.dailyStreak,
      tutorialSeen: entry.tutorialSeen
    })
  }
  writePlayerSamples(players)
}

function parseStoredCount(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value
  return 0
}

async function load(address: string): Promise<void> {
  loading.add(address)
  try {
    const [storedSamples, storedProbes, storedCows, storedDaily, storedTutorial] = await Promise.all([
      Storage.player.get<number>(address, SAMPLES_STORAGE_KEY),
      Storage.player.get<number>(address, PROBES_STORAGE_KEY),
      Storage.player.get<unknown>(address, COWS_STORAGE_KEY),
      Storage.player.get<unknown>(address, DAILY_STORAGE_KEY),
      Storage.player.get<unknown>(address, TUTORIAL_STORAGE_KEY)
    ])
    const earned = pending[address] ?? emptyStats()
    delete pending[address]
    const cows = parseStoredCows(storedCows)
    const foundWhileLoading = mergeCows(cows, earned.cows)
    // Absent until the first claim; it is not part of a new save.
    const daily = parseDailyRecord(storedDaily)
    stats[address] = {
      samples: parseStoredCount(storedSamples) + earned.samples,
      probes: parseStoredCount(storedProbes) + earned.probes,
      cows,
      dailyDay: daily.lastDay,
      dailyStreak: daily.streak,
      tutorialSeen: storedTutorial === true || earned.tutorialSeen
    }
    // New keys, or anything earned while loading, are written at the next flush.
    const isNew = storedSamples === null || storedProbes === null || storedCows === null
    const tutorialWhileLoading = earned.tutorialSeen && storedTutorial !== true
    if (isNew || earned.samples > 0 || earned.probes > 0 || foundWhileLoading || tutorialWhileLoading) dirty.add(address)
    console.log(
      `[SERVER] Stats loaded for ${address}: ${stats[address].samples} samples, ${stats[address].probes} probes, ${Object.keys(cows).length} cows${isNew ? ' (new save)' : ''}`
    )
    publish()
  } catch (error) {
    // Never fall back to a fresh save here: writing it would wipe the real one.
    console.error(`[SERVER] Could not load stats for ${address}; retrying in ${SAMPLES_LOAD_RETRY_SECONDS}s`, error)
    retryAt.set(address, Date.now() + SAMPLES_LOAD_RETRY_SECONDS * 1000)
  } finally {
    loading.delete(address)
  }
}

/** Saves one player's stats. Returns true when they are saved (or had nothing to save). */
async function save(address: string): Promise<boolean> {
  const entry = stats[address]
  if (entry === undefined || !dirty.has(address)) return true
  const snapshot = {
    samples: entry.samples,
    probes: entry.probes,
    cows: cowsForStorage(entry.cows),
    daily: { day: entry.dailyDay, streak: entry.dailyStreak },
    tutorialSeen: entry.tutorialSeen
  }
  dirty.delete(address)
  // Storage skips a key whose value has not changed since its last confirmed write. The daily record is written only
  // once there is a claim, so a player who never claims gets no key; the tutorial flag likewise only once it is set.
  const [samplesOk, probesOk, cowsOk, dailyOk, tutorialOk] = await Promise.all([
    Storage.player.set(address, SAMPLES_STORAGE_KEY, snapshot.samples),
    Storage.player.set(address, PROBES_STORAGE_KEY, snapshot.probes),
    Storage.player.set(address, COWS_STORAGE_KEY, snapshot.cows),
    snapshot.daily.day >= 0 ? Storage.player.set(address, DAILY_STORAGE_KEY, snapshot.daily) : Promise.resolve(true),
    snapshot.tutorialSeen ? Storage.player.set(address, TUTORIAL_STORAGE_KEY, true) : Promise.resolve(true)
  ])
  const ok = samplesOk && probesOk && cowsOk && dailyOk && tutorialOk
  const current = stats[address]
  const changedDuringWrite =
    current !== undefined &&
    (current.samples !== snapshot.samples ||
      current.probes !== snapshot.probes ||
      current.dailyDay !== snapshot.daily.day ||
      current.dailyStreak !== snapshot.daily.streak ||
      current.tutorialSeen !== snapshot.tutorialSeen ||
      JSON.stringify(cowsForStorage(current.cows)) !== JSON.stringify(snapshot.cows))
  // A failed write, or anything earned during it, keeps the player dirty for the next flush.
  if (!ok || changedDuringWrite) dirty.add(address)
  if (!ok) console.error(`[SERVER] Stats save failed for ${address}; will retry`)
  return ok
}

async function flushAll(): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    for (const address of Array.from(dirty)) await save(address)
    // Drop players who left once their stats are safely saved.
    for (const address of Object.keys(stats)) {
      if (!present.has(address) && !dirty.has(address)) delete stats[address]
    }
  } finally {
    flushing = false
  }
}

function pollRoster(): void {
  const now = Date.now()
  const next = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    const address = identity.address.toLowerCase()
    if (ADDRESS.test(address)) next.add(address)
  }
  const someoneLeft = Array.from(present).some((address) => !next.has(address))
  present = next
  for (const address of present) {
    if (stats[address] !== undefined || loading.has(address)) continue
    if ((retryAt.get(address) ?? 0) > now) continue
    // The rest wait for a later poll (every SAMPLES_ROSTER_POLL_SECONDS), so a crowd loads a few at a time.
    if (loading.size >= SAMPLES_MAX_CONCURRENT_LOADS) break
    retryAt.delete(address)
    void load(address)
  }
  if (someoneLeft) {
    publish()
    void flushAll()
  }
}

function SamplesServerSystem(dt: number): void {
  rosterElapsed += dt
  flushElapsed += dt
  if (rosterElapsed >= SAMPLES_ROSTER_POLL_SECONDS) {
    rosterElapsed = 0
    pollRoster()
  }
  if (flushElapsed >= SAMPLES_FLUSH_SECONDS) {
    flushElapsed = 0
    void flushAll()
  }
}

/** Adds to one player's stats, or holds it until their save has loaded. */
function addStats(address: string, change: PlayerStats): void {
  const entry = stats[address]
  if (entry !== undefined) {
    entry.samples += change.samples
    entry.probes += change.probes
    const found = mergeCows(entry.cows, change.cows)
    const finishedTutorial = change.tutorialSeen && !entry.tutorialSeen
    if (finishedTutorial) entry.tutorialSeen = true
    if (change.samples !== 0 || change.probes !== 0 || found || finishedTutorial) dirty.add(address)
    return
  }
  const held = pending[address] ?? emptyStats()
  held.samples += change.samples
  held.probes += change.probes
  mergeCows(held.cows, change.cows)
  held.tutorialSeen = held.tutorialSeen || change.tutorialSeen
  pending[address] = held
}

/** Server-only. Gives `count` samples to every player in the scene. */
export function awardSamplesToCrew(count: number): void {
  if (!Number.isInteger(count) || count <= 0) return
  pollRoster()
  for (const address of present) addStats(address, { ...emptyStats(), samples: count })
  publish()
}

/** Server-only. Counts one successful probe for this player. */
export function recordProbe(playerAddress: string): void {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return
  addStats(address, { ...emptyStats(), probes: 1 })
  publish()
}

/** Server-only. Every player in the scene has found this kind of cow (COW_TYPES `id`), golden or not. */
export function recordCowFound(cowId: string, golden: boolean): void {
  if (cowId.length === 0) return
  pollRoster()
  for (const address of present) {
    const cows = noCows()
    cows[cowId] = golden
    addStats(address, { ...emptyStats(), cows })
  }
  publish()
}

/** Server-only. This player finished the tutorial: kept in their save so it does not show again. */
export function recordTutorialSeen(playerAddress: string): void {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return
  addStats(address, { ...emptyStats(), tutorialSeen: true })
  publish()
  console.log(`[SERVER] Tutorial finished by ${address}`)
}

/**
 * Server-only. Called on each of this player's successful probes: the first one on a UTC day claims that day's bonus,
 * adds it to their samples and saves at once, and returns it; any other returns 0. A player whose save has not loaded
 * yet cannot claim (their last claim is unknown); a later probe will.
 */
export function claimDailyBonus(playerAddress: string, now: number = Date.now()): number {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return 0
  const entry = stats[address]
  if (entry === undefined) return 0
  const today = utcDayNumber(now)
  const status = dailyBonusStatus({ lastDay: entry.dailyDay, streak: entry.dailyStreak }, today)
  if (status.claimedToday) return 0
  entry.dailyDay = today
  entry.dailyStreak = status.streakDay
  entry.samples += status.bonus
  dirty.add(address)
  publish()
  console.log(`[SERVER] Daily bonus for ${address}: +${status.bonus} (streak day ${status.streakDay})`)
  // Saved now, not at the next flush, so a server restart cannot hand the same day's bonus out twice.
  void flushAll()
  return status.bonus
}

// MARK: Client

/** This player's total, or null until the server has loaded it. */
export function getLocalPlayerSamples(): number | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerSamples(address)
}

/**
 * The cows this player has found, by COW_TYPES id (true once found golden), or null until the server has loaded
 * them.
 */
export function getLocalPlayerCows(): ReadonlyMap<string, boolean> | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerCows(address)
}

/** Whether this player has finished the tutorial before, or null until the server has loaded their save. */
export function getLocalPlayerTutorialSeen(): boolean | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerTutorialSeen(address)
}

export type LocalDailyBonus = DailyBonusStatus & {
  /** Milliseconds until 00:00 UTC, when today's bonus resets. */
  msUntilReset: number
}

/** This player's daily bonus today, by this client's clock, or null until the server has loaded it. */
export function getLocalPlayerDailyBonus(now: number = Date.now()): LocalDailyBonus | null {
  const address = getPlayer()?.userId
  if (!address) return null
  const record = getPlayerDaily(address)
  if (record === null) return null
  return { ...dailyBonusStatus(record, utcDayNumber(now)), msUntilReset: msUntilDailyReset(now) }
}

export type SampleTierProgress = {
  /** Tiers reached, 0 to SAMPLE_REWARD_TIERS.length. */
  tiersReached: number
  /** Samples at the last tier reached (0 before the first). */
  from: number
  /** Samples needed for the next tier, or null once every tier is reached. */
  next: number | null
}

/** Where `samples` sits between the reward tiers. */
export function sampleTierProgress(samples: number): SampleTierProgress {
  let tiersReached = 0
  let from = 0
  for (const threshold of SAMPLE_REWARD_TIERS) {
    if (samples < threshold) return { tiersReached, from, next: threshold }
    tiersReached++
    from = threshold
  }
  return { tiersReached, from, next: null }
}

export function setupSamples(): void {
  resetPlayerSamplesState()
  if (!isServer()) return
  for (const key of Object.keys(stats)) delete stats[key]
  for (const key of Object.keys(pending)) delete pending[key]
  dirty.clear()
  loading.clear()
  retryAt.clear()
  present = new Set()
  rosterElapsed = SAMPLES_ROSTER_POLL_SECONDS
  flushElapsed = 0
  flushing = false
  createPlayerSamplesState()
  engine.addSystem(SamplesServerSystem)
}
