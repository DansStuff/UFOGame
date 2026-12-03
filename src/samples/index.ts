/**
 * Per-player samples and successful probes. When the crew probes a cow, every player in the
 * scene earns the sample at once, and each keeps their own total across visits. The player
 * whose probe landed also gets a probe counted (`recordProbe`).
 *
 * Server: keeps each player's stats in memory, keyed by lower-cased address. A player's save
 * is loaded from player Storage (one key per stat) when they appear in the scene (created only
 * when a key is absent, never on a failed read), saved every SAMPLES_FLUSH_SECONDS while it has
 * changed, and saved once more when they leave. Anything earned while a save is still loading
 * is held and added when it arrives. Loaded stats of players in the scene are synced in
 * `PlayerSamplesState` (`state.ts`).
 * Client: `getLocalPlayerSamples` reads this player's entry for the HUD.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { getPlayer } from '@dcl/sdk/src/players'
import {
  PROBES_STORAGE_KEY,
  SAMPLE_REWARD_TIERS,
  SAMPLES_FLUSH_SECONDS,
  SAMPLES_LOAD_RETRY_SECONDS,
  SAMPLES_ROSTER_POLL_SECONDS,
  SAMPLES_STORAGE_KEY
} from './constants'
import { createPlayerSamplesState, getPlayerSamples, resetPlayerSamplesState, writePlayerSamples } from './state'

// MARK: Server

const ADDRESS = /^0x[0-9a-f]{40}$/

type PlayerStats = {
  /** Samples earned, by anyone's probe while this player was in the scene. */
  samples: number
  /** This player's own successful probes. */
  probes: number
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
  const players: Array<{ address: string; samples: number; probes: number }> = []
  for (const address of present) {
    const entry = stats[address]
    if (entry !== undefined) players.push({ address, samples: entry.samples, probes: entry.probes })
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
    const [storedSamples, storedProbes] = await Promise.all([
      Storage.player.get<number>(address, SAMPLES_STORAGE_KEY),
      Storage.player.get<number>(address, PROBES_STORAGE_KEY)
    ])
    const earned = pending[address] ?? { samples: 0, probes: 0 }
    delete pending[address]
    stats[address] = {
      samples: parseStoredCount(storedSamples) + earned.samples,
      probes: parseStoredCount(storedProbes) + earned.probes
    }
    // New keys, or anything earned while loading, are written at the next flush.
    const isNew = storedSamples === null || storedProbes === null
    if (isNew || earned.samples > 0 || earned.probes > 0) dirty.add(address)
    console.log(
      `[SERVER] Stats loaded for ${address}: ${stats[address].samples} samples, ${stats[address].probes} probes${isNew ? ' (new save)' : ''}`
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
  const snapshot = { ...entry }
  dirty.delete(address)
  // Storage skips a key whose value has not changed since its last confirmed write.
  const [samplesOk, probesOk] = await Promise.all([
    Storage.player.set(address, SAMPLES_STORAGE_KEY, snapshot.samples),
    Storage.player.set(address, PROBES_STORAGE_KEY, snapshot.probes)
  ])
  const ok = samplesOk && probesOk
  const current = stats[address]
  const changedDuringWrite =
    current !== undefined && (current.samples !== snapshot.samples || current.probes !== snapshot.probes)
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
    dirty.add(address)
    return
  }
  const held = pending[address] ?? { samples: 0, probes: 0 }
  held.samples += change.samples
  held.probes += change.probes
  pending[address] = held
}

/** Server-only. Gives `count` samples to every player in the scene. */
export function awardSamplesToCrew(count: number): void {
  if (!Number.isInteger(count) || count <= 0) return
  pollRoster()
  for (const address of present) addStats(address, { samples: count, probes: 0 })
  publish()
}

/** Server-only. Counts one successful probe for this player. */
export function recordProbe(playerAddress: string): void {
  const address = playerAddress.toLowerCase()
  if (!ADDRESS.test(address)) return
  addStats(address, { samples: 0, probes: 1 })
  publish()
}

// MARK: Client

/** This player's total, or null until the server has loaded it. */
export function getLocalPlayerSamples(): number | null {
  const address = getPlayer()?.userId
  if (!address) return null
  return getPlayerSamples(address)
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
