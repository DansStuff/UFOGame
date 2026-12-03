/**
 * Per-player samples. When the crew probes a cow, every player in the scene earns the
 * sample at once, and each keeps their own total across visits.
 *
 * Server: keeps totals in memory, keyed by lower-cased address. A player's save is loaded
 * from player Storage when they appear in the scene (created only when the key is absent,
 * never on a failed read), saved every SAMPLES_FLUSH_SECONDS while it has changed, and
 * saved once more when they leave. Samples earned while a save is still loading are held
 * and added when it arrives. Loaded totals of players in the scene are synced in
 * `PlayerSamplesState` (`state.ts`).
 * Client: `getLocalPlayerSamples` reads this player's entry for the HUD.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { getPlayer } from '@dcl/sdk/src/players'
import {
  SAMPLE_REWARD_TIERS,
  SAMPLES_FLUSH_SECONDS,
  SAMPLES_LOAD_RETRY_SECONDS,
  SAMPLES_ROSTER_POLL_SECONDS,
  SAMPLES_STORAGE_KEY
} from './constants'
import { createPlayerSamplesState, getPlayerSamples, resetPlayerSamplesState, writePlayerSamples } from './state'

// MARK: Server

const ADDRESS = /^0x[0-9a-f]{40}$/

/** Loaded totals. No prototype, so an odd key never finds an inherited value. */
const totals: Record<string, number> = Object.create(null)
/** Samples earned before the player's save finished loading. */
const pending: Record<string, number> = Object.create(null)
/** Addresses whose total changed since it was last saved. */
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
  const players: Array<{ address: string; samples: number }> = []
  for (const address of present) {
    const samples = totals[address]
    if (samples !== undefined) players.push({ address, samples })
  }
  writePlayerSamples(players)
}

function parseStoredTotal(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value
  return 0
}

async function load(address: string): Promise<void> {
  loading.add(address)
  try {
    const stored = await Storage.player.get<number>(address, SAMPLES_STORAGE_KEY)
    const earned = pending[address] ?? 0
    delete pending[address]
    totals[address] = (stored === null ? 0 : parseStoredTotal(stored)) + earned
    // A new save, or samples earned while loading, are written at the next flush.
    if (stored === null || earned > 0) dirty.add(address)
    console.log(`[SERVER] Samples loaded for ${address}: ${totals[address]}${stored === null ? ' (new save)' : ''}`)
    publish()
  } catch (error) {
    // Never fall back to a fresh save here: writing it would wipe the real one.
    console.error(`[SERVER] Could not load samples for ${address}; retrying in ${SAMPLES_LOAD_RETRY_SECONDS}s`, error)
    retryAt.set(address, Date.now() + SAMPLES_LOAD_RETRY_SECONDS * 1000)
  } finally {
    loading.delete(address)
  }
}

/** Saves one player's total. Returns true when it is saved (or had nothing to save). */
async function save(address: string): Promise<boolean> {
  const samples = totals[address]
  if (samples === undefined || !dirty.has(address)) return true
  dirty.delete(address)
  const ok = await Storage.player.set(address, SAMPLES_STORAGE_KEY, samples)
  // A failed write, or a sample earned during it, keeps the player dirty for the next flush.
  if (!ok || totals[address] !== samples) dirty.add(address)
  if (!ok) console.error(`[SERVER] Samples save failed for ${address}; will retry`)
  return ok
}

async function flushAll(): Promise<void> {
  if (flushing) return
  flushing = true
  try {
    for (const address of Array.from(dirty)) await save(address)
    // Drop players who left once their total is safely saved.
    for (const address of Object.keys(totals)) {
      if (!present.has(address) && !dirty.has(address)) delete totals[address]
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
    if (totals[address] !== undefined || loading.has(address)) continue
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

/** Server-only. Gives `count` samples to every player in the scene. */
export function awardSamplesToCrew(count: number): void {
  if (!Number.isInteger(count) || count <= 0) return
  pollRoster()
  for (const address of present) {
    if (totals[address] !== undefined) {
      totals[address] += count
      dirty.add(address)
    } else {
      pending[address] = (pending[address] ?? 0) + count
    }
  }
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
  for (const key of Object.keys(totals)) delete totals[key]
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
