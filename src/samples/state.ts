/**
 * Synced per-player sample totals, successful probe counts, found cows and daily bonus records for the players in the
 * scene. The server is
 * the only writer.
 * Each client reads its own entry; the others are there for later (nametags, a leaderboard).
 */
import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { createServerSingleton, findSyncedSingleton } from '../gamestate/singleton'
import type { DailyRecord } from './daily'

const PLAYER_SAMPLES_SYNC_ID = 4

export const PlayerSamplesState = engine.defineComponent('samples:PlayerState', {
  players: Schemas.Array(
    Schemas.Map({
      /** Lower-cased wallet address. */
      address: Schemas.String,
      samples: Schemas.Int,
      /** This player's own successful probes. */
      probes: Schemas.Int,
      /** Corn cobs and presents this player ate, tabloids read and crashes lived through (the Stats tab). */
      cornEaten: Schemas.Int,
      giftsEaten: Schemas.Int,
      tabloidsRead: Schemas.Int,
      crashes: Schemas.Int,
      /** Kinds of cow abducted, by COW_TYPES id: how many times, and how many of those were golden. */
      cows: Schemas.Array(Schemas.Map({ id: Schemas.String, count: Schemas.Int, golden: Schemas.Int })),
      /** UTC day number of this player's last daily bonus claim (-1 for never), and the streak day it was. */
      dailyDay: Schemas.Int,
      dailyStreak: Schemas.Int,
      /** True once this player has finished the tutorial. */
      tutorialSeen: Schemas.Boolean,
      /** True once the Rewards service has assigned this player the wearable. */
      rewardSent: Schemas.Boolean
    })
  )
})

/** One kind of cow in a player's save: how many they have abducted, and how many of those were golden. */
export type CowTally = { count: number; golden: number }

/** Kinds of cow abducted, by COW_TYPES id. A kind is found once its count is at least 1. */
export type FoundCows = Record<string, CowTally>

export type PlayerSamplesEntry = {
  address: string
  samples: number
  probes: number
  cornEaten: number
  giftsEaten: number
  tabloidsRead: number
  crashes: number
  cows: Array<{ id: string } & CowTally>
  dailyDay: number
  dailyStreak: number
  tutorialSeen: boolean
  rewardSent: boolean
}

let stateEntity: Entity | null = null

/** Server-only. Creates the synced entity. */
export function createPlayerSamplesState(): void {
  stateEntity = createServerSingleton(PlayerSamplesState, { players: [] }, PLAYER_SAMPLES_SYNC_ID)
}

export function resetPlayerSamplesState(): void {
  stateEntity = null
}

export type PlayerCounts = {
  probes: number
  cornEaten: number
  giftsEaten: number
  tabloidsRead: number
  crashes: number
}

/** This player's lifetime counts (the Stats tab), or null until the server has loaded them and the state has synced. */
export function getPlayerCounts(address: string): PlayerCounts | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  if (entry === undefined) return null
  return {
    probes: entry.probes,
    cornEaten: entry.cornEaten,
    giftsEaten: entry.giftsEaten,
    tabloidsRead: entry.tabloidsRead,
    crashes: entry.crashes
  }
}

/** This player's total, or null until the server has loaded it and the state has synced. */
export function getPlayerSamples(address: string): number | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  return entry === undefined ? null : entry.samples
}

/** This player's abducted cows (id -> tally), or null until the server has loaded them and the state has synced. */
export function getPlayerCows(address: string): ReadonlyMap<string, CowTally> | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  if (entry === undefined) return null
  return new Map(entry.cows.map((cow) => [cow.id, { count: cow.count, golden: cow.golden }]))
}

/** This player's daily bonus record, or null until the server has loaded it and the state has synced. */
export function getPlayerDaily(address: string): DailyRecord | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  return entry === undefined ? null : { lastDay: entry.dailyDay, streak: entry.dailyStreak }
}

/** Whether this player has finished the tutorial, or null until the server has loaded it and the state has synced. */
export function getPlayerTutorialSeen(address: string): boolean | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  return entry === undefined ? null : entry.tutorialSeen
}

/** Whether this player has been sent the wearable, or null until the server has loaded it and the state has synced. */
export function getPlayerRewardSent(address: string): boolean | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  return entry === undefined ? null : entry.rewardSent
}

/** Server-only. Replaces the synced list. */
export function writePlayerSamples(players: PlayerSamplesEntry[]): void {
  if (stateEntity === null) return
  PlayerSamplesState.getMutable(stateEntity).players = players.map((player) => ({
    ...player,
    cows: player.cows.map((cow) => ({ ...cow }))
  }))
}
