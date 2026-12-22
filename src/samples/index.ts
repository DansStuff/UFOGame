/**
 * Per-player samples, successful probes and found cows. When the crew probes a cow, every player in the
 * scene earns the sample at once, and each keeps their own total across visits. The player
 * whose probe landed also gets a probe counted (`recordProbe`). When the crew takes a cow's last
 * sample, every player in the scene has abducted one more of that kind of cow, golden or not (`recordCowFound`), and the
 * save counts them per kind. A player's first
 * successful probe each UTC day also gives them the daily bonus (`claimDailyBonus`, math in `daily.ts`).
 *
 * Server: keeps each player's stats in memory, keyed by lower-cased address. A player's save
 * is loaded from player Storage (one object under SAVE_STORAGE_KEY) when they appear in the scene (created only
 * when the key is absent, never on a failed read), saved every SAMPLES_FLUSH_SECONDS while it has
 * changed, and saved once more when they leave. Anything earned while a save is still loading
 * is held and added when it arrives. Loaded stats of players in the scene are synced in
 * `PlayerSamplesState` (`state.ts`).
 * The save also keeps whether the player has finished the tutorial (`recordTutorialSeen`), so it shows only once, and
 * the Stats tab's counts: corn cobs and presents this player ate (`recordCornEaten`, `recordGiftEaten`), and newsstands flown over
 * (`recordTabloidsRead`) and crashes (`recordCrash`) while they were in the scene.
 * Wearable reward: at each roster poll, a loaded player at or past SAMPLE_REWARD_GOAL whose save has no `rewardSent`
 * is sent the wearable (`rewards/`), whether they just crossed the goal or arrived already past it. `rewardSent` is
 * saved once the Rewards service assigns it; a failed claim is retried after REWARD_RETRY_SECONDS.
 * Client: `getLocalPlayerSamples` reads this player's entry for the HUD.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { getPlayer } from '@dcl/sdk/src/players'
import { sendWearableReward } from '../rewards'
import { REWARD_RETRY_SECONDS } from '../rewards/constants'
import {
  DAILY_BONUS_ALWAYS_DEBUG,
  SAMPLE_REWARD_GOAL,
  SAMPLES_FLUSH_SECONDS,
  SAMPLES_LOAD_RETRY_SECONDS,
  SAMPLES_MAX_CONCURRENT_LOADS,
  SAMPLES_ROSTER_POLL_SECONDS,
  SAVE_STORAGE_KEY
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
  getPlayerCounts,
  getPlayerSamples,
  getPlayerRewardSent,
  getPlayerTutorialSeen,
  resetPlayerSamplesState,
  writePlayerSamples,
  type CowTally,
  type FoundCows,
  type PlayerCounts,
  type PlayerSamplesEntry
} from './state'

// MARK: Server

const ADDRESS = /^0x[0-9a-f]{40}$/

type PlayerStats = {
  /** Samples earned, by anyone's probe while this player was in the scene. */
  samples: number
  /** This player's own successful probes. */
  probes: number
  /** Corn cobs this player ate off the deck. */
  cornEaten: number
  /** Presents this player ate off the deck. */
  giftsEaten: number
  /** Newsstands the ship flew over while this player was in the scene (each one shows the tabloids). */
  tabloidsRead: number
  /** Crashes while this player was in the scene ("Times crashed" on the Stats tab). */
  crashes: number
  /** Kinds abducted, by COW_TYPES id, with how many of each and how many golden. No prototype (see `stats`). */
  cows: FoundCows
  /** UTC day number of the last daily bonus claim (-1 for never), and the streak day it was. Not added by `addStats`. */
  dailyDay: number
  dailyStreak: number
  /** True once this player has finished the tutorial. Sticks once set. */
  tutorialSeen: boolean
  /** True once the Rewards service has assigned this player the wearable. Sticks once set. Not added by `addStats`. */
  rewardSent: boolean
}

/** The stats that only ever count up; `addStats` adds them, and a save loading adds what was earned meanwhile. */
const COUNTERS = ['samples', 'probes', 'cornEaten', 'giftsEaten', 'tabloidsRead', 'crashes'] as const

function noCows(): FoundCows {
  return Object.create(null) as FoundCows
}

function emptyStats(): PlayerStats {
  return {
    samples: 0,
    probes: 0,
    cornEaten: 0,
    giftsEaten: 0,
    tabloidsRead: 0,
    crashes: 0,
    cows: noCows(),
    dailyDay: -1,
    dailyStreak: 0,
    tutorialSeen: false,
    rewardSent: false
  }
}

/** Adds `from`'s abducted cows into `into`, kind by kind. True when anything was added. */
function mergeCows(into: FoundCows, from: FoundCows): boolean {
  let changed = false
  for (const id of Object.keys(from)) {
    const add = from[id]
    if (add.count <= 0 && add.golden <= 0) continue
    const tally = into[id] ?? { count: 0, golden: 0 }
    into[id] = { count: tally.count + add.count, golden: tally.golden + add.golden }
    changed = true
  }
  return changed
}

/** The stored shape: id -> { count, golden }, sorted by id. */
function cowsForStorage(cows: FoundCows): Record<string, CowTally> {
  const out: Record<string, CowTally> = {}
  for (const id of Object.keys(cows).sort()) out[id] = { count: cows[id].count, golden: cows[id].golden }
  return out
}

function parseStoredCount(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value
  return 0
}

/** Reads the stored tallies; a kind with no valid count is left out. */
function parseStoredCows(value: unknown): FoundCows {
  const cows = noCows()
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return cows
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (id.length === 0 || typeof entry !== 'object' || entry === null) continue
    const count = parseStoredCount((entry as { count?: unknown }).count)
    if (count < 1) continue
    cows[id] = { count, golden: Math.min(parseStoredCount((entry as { golden?: unknown }).golden), count) }
  }
  return cows
}

/** The save as stored under SAVE_STORAGE_KEY (see constants.ts). */
type StoredSave = {
  samples: number
  probes: number
  cornEaten: number
  giftsEaten: number
  tabloidsRead: number
  crashes: number
  cows: Record<string, CowTally>
  daily: { day: number; streak: number }
  tutorialSeen: boolean
  rewardSent: boolean
}

function toStoredSave(entry: PlayerStats): StoredSave {
  return {
    samples: entry.samples,
    probes: entry.probes,
    cornEaten: entry.cornEaten,
    giftsEaten: entry.giftsEaten,
    tabloidsRead: entry.tabloidsRead,
    crashes: entry.crashes,
    cows: cowsForStorage(entry.cows),
    daily: { day: entry.dailyDay, streak: entry.dailyStreak },
    tutorialSeen: entry.tutorialSeen,
    rewardSent: entry.rewardSent
  }
}

/** Reads a stored save field by field; anything missing or malformed reads as its starting value. */
function fromStoredSave(value: unknown): PlayerStats {
  const stored = (typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}) as Record<
    string,
    unknown
  >
  const daily = parseDailyRecord(stored.daily)
  return {
    samples: parseStoredCount(stored.samples),
    probes: parseStoredCount(stored.probes),
    cornEaten: parseStoredCount(stored.cornEaten),
    giftsEaten: parseStoredCount(stored.giftsEaten),
    tabloidsRead: parseStoredCount(stored.tabloidsRead),
    crashes: parseStoredCount(stored.crashes),
    cows: parseStoredCows(stored.cows),
    dailyDay: daily.lastDay,
    dailyStreak: daily.streak,
    tutorialSeen: stored.tutorialSeen === true,
    rewardSent: stored.rewardSent === true
  }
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
/** Addresses with a reward claim in flight. Their stats are kept in memory until it settles. */
const rewardInFlight = new Set<string>()
/** Server time, ms, before which a failed reward claim is not retried. */
const rewardRetryAt = new Map<string, number>()

function publish(): void {
  const players: PlayerSamplesEntry[] = []
  for (const address of present) {
    const entry = stats[address]
    if (entry === undefined) continue
    players.push({
      address,
      samples: entry.samples,
      probes: entry.probes,
      cornEaten: entry.cornEaten,
      giftsEaten: entry.giftsEaten,
      tabloidsRead: entry.tabloidsRead,
      crashes: entry.crashes,
      cows: Object.keys(entry.cows).map((id) => ({ id, count: entry.cows[id].count, golden: entry.cows[id].golden })),
      dailyDay: entry.dailyDay,
      dailyStreak: entry.dailyStreak,
      tutorialSeen: entry.tutorialSeen,
      rewardSent: entry.rewardSent
    })
  }
  writePlayerSamples(players)
}

async function load(address: string): Promise<void> {
  loading.add(address)
  try {
    const stored = await Storage.player.get<unknown>(address, SAVE_STORAGE_KEY)
    const earned = pending[address] ?? emptyStats()
    delete pending[address]
    const entry = fromStoredSave(stored)
    const foundWhileLoading = mergeCows(entry.cows, earned.cows)
    for (const counter of COUNTERS) entry[counter] += earned[counter]
    const tutorialWhileLoading = earned.tutorialSeen && !entry.tutorialSeen
    if (tutorialWhileLoading) entry.tutorialSeen = true
    stats[address] = entry
    // A new save, or anything earned while loading, is written at the next flush.
    const isNew = stored === null
    const earnedWhileLoading = COUNTERS.some((counter) => earned[counter] > 0)
    if (isNew || earnedWhileLoading || foundWhileLoading || tutorialWhileLoading) dirty.add(address)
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
  const snapshot = toStoredSave(entry)
  const snapshotJson = JSON.stringify(snapshot)
  dirty.delete(address)
  const ok = await Storage.player.set(address, SAVE_STORAGE_KEY, snapshot)
  const current = stats[address]
  const changedDuringWrite = current !== undefined && JSON.stringify(toStoredSave(current)) !== snapshotJson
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
      if (!present.has(address) && !dirty.has(address) && !rewardInFlight.has(address)) delete stats[address]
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
  claimEarnedRewards(now)
}

/** Sends the wearable to every loaded player in the scene who has reached the goal and not been sent it. */
function claimEarnedRewards(now: number): void {
  for (const address of present) {
    const entry = stats[address]
    if (entry === undefined || entry.rewardSent || entry.samples < SAMPLE_REWARD_GOAL) continue
    if (rewardInFlight.has(address) || (rewardRetryAt.get(address) ?? 0) > now) continue
    void claimReward(address)
  }
}

async function claimReward(address: string): Promise<void> {
  rewardInFlight.add(address)
  try {
    const sent = await sendWearableReward(address)
    const entry = stats[address]
    if (sent && entry !== undefined) {
      entry.rewardSent = true
      dirty.add(address)
      rewardRetryAt.delete(address)
      publish()
      // Saved now, not at the next flush: a restart before it would claim again, and the dispenser's one-per-player
      // limit would refuse that claim at every retry.
      void save(address)
    } else if (!sent) {
      rewardRetryAt.set(address, Date.now() + REWARD_RETRY_SECONDS * 1000)
    }
  } finally {
    rewardInFlight.delete(address)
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
    for (const counter of COUNTERS) entry[counter] += change[counter]
    const found = mergeCows(entry.cows, change.cows)
    const finishedTutorial = change.tutorialSeen && !entry.tutorialSeen
    if (finishedTutorial) entry.tutorialSeen = true
    if (COUNTERS.some((counter) => change[counter] !== 0) || found || finishedTutorial) dirty.add(address)
    return
  }
  const held = pending[address] ?? emptyStats()
  for (const counter of COUNTERS) held[counter] += change[counter]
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

/** Server-only. This player ate a corn cob off the deck. */
export function recordCornEaten(playerAddress: string): void {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return
  addStats(address, { ...emptyStats(), cornEaten: 1 })
  publish()
}

/** Server-only. This player ate a present off the deck. */
export function recordGiftEaten(playerAddress: string): void {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return
  addStats(address, { ...emptyStats(), giftsEaten: 1 })
  publish()
}

/** Server-only. The ship flew over a newsstand: every player in the scene read the tabloids. */
export function recordTabloidsRead(): void {
  pollRoster()
  for (const address of present) addStats(address, { ...emptyStats(), tabloidsRead: 1 })
  publish()
}

/** Server-only. The ship crashed with every player in the scene aboard. */
export function recordCrash(): void {
  pollRoster()
  for (const address of present) addStats(address, { ...emptyStats(), crashes: 1 })
  publish()
}

/** Server-only. Every player in the scene has abducted one more of this kind of cow (COW_TYPES `id`). */
export function recordCowFound(cowId: string, golden: boolean): void {
  if (cowId.length === 0) return
  pollRoster()
  for (const address of present) {
    const cows = noCows()
    cows[cowId] = { count: 1, golden: golden ? 1 : 0 }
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
  if (DAILY_BONUS_ALWAYS_DEBUG) return status.bonus
  if (status.claimedToday) return 0
  entry.dailyDay = today
  entry.dailyStreak = status.streakDay
  entry.samples += status.bonus
  dirty.add(address)
  publish()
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
 * The cows this player has abducted, by COW_TYPES id (how many, and how many golden), or null until the server has
 * loaded them.
 */
export function getLocalPlayerCows(): ReadonlyMap<string, CowTally> | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerCows(address)
}

/** This player's lifetime counts for the Stats tab, or null until the server has loaded their save. */
export function getLocalPlayerStats(): PlayerCounts | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerCounts(address)
}

/** Whether this player has finished the tutorial before, or null until the server has loaded their save. */
export function getLocalPlayerTutorialSeen(): boolean | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerTutorialSeen(address)
}

/** Whether this player has been sent the wearable reward, or null until the save has loaded and synced. */
export function getLocalPlayerRewardSent(): boolean | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerRewardSent(address)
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

export type SampleGoalProgress = {
  /** How far along the goal, 0 to 1. Stops at 1. */
  fraction: number
  /** Samples still needed, 0 once reached. */
  left: number
  /** True once `samples` is at or past SAMPLE_REWARD_GOAL. */
  reached: boolean
}

/** Where `samples` sits on the way to the wearable reward (SAMPLE_REWARD_GOAL). */
export function sampleGoalProgress(samples: number): SampleGoalProgress {
  const left = Math.max(0, SAMPLE_REWARD_GOAL - samples)
  return { fraction: Math.min(1, Math.max(0, samples / SAMPLE_REWARD_GOAL)), left, reached: left === 0 }
}

export function setupSamples(): void {
  resetPlayerSamplesState()
  if (!isServer()) return
  for (const key of Object.keys(stats)) delete stats[key]
  for (const key of Object.keys(pending)) delete pending[key]
  dirty.clear()
  loading.clear()
  retryAt.clear()
  rewardInFlight.clear()
  rewardRetryAt.clear()
  present = new Set()
  rosterElapsed = SAMPLES_ROSTER_POLL_SECONDS
  flushElapsed = 0
  flushing = false
  createPlayerSamplesState()
  engine.addSystem(SamplesServerSystem)
}
