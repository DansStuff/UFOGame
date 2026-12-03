/**
 * Synced per-player sample totals and successful probe counts for the players in the scene. The server is the only writer.
 * Each client reads its own entry; the others are there for later (nametags, a leaderboard).
 */
import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { createServerSingleton, findSyncedSingleton } from '../gamestate/singleton'

const PLAYER_SAMPLES_SYNC_ID = 4

export const PlayerSamplesState = engine.defineComponent('samples:PlayerState', {
  players: Schemas.Array(
    Schemas.Map({
      /** Lower-cased wallet address. */
      address: Schemas.String,
      samples: Schemas.Int,
      /** This player's own successful probes. */
      probes: Schemas.Int
    })
  )
})

let stateEntity: Entity | null = null

/** Server-only. Creates the synced entity. */
export function createPlayerSamplesState(): void {
  stateEntity = createServerSingleton(PlayerSamplesState, { players: [] }, PLAYER_SAMPLES_SYNC_ID)
}

export function resetPlayerSamplesState(): void {
  stateEntity = null
}

/** This player's total, or null until the server has loaded it and the state has synced. */
export function getPlayerSamples(address: string): number | null {
  stateEntity = findSyncedSingleton(PlayerSamplesState, stateEntity)
  if (stateEntity === null) return null
  const key = address.toLowerCase()
  const entry = PlayerSamplesState.get(stateEntity).players.find((player) => player.address === key)
  return entry === undefined ? null : entry.samples
}

/** Server-only. Replaces the synced list. */
export function writePlayerSamples(players: Array<{ address: string; samples: number; probes: number }>): void {
  if (stateEntity === null) return
  PlayerSamplesState.getMutable(stateEntity).players = players.map((player) => ({ ...player }))
}
