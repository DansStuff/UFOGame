/**
 * Synced admin switches. The server is the only writer, and only on a request from an ADMIN_ADDRESSES wallet.
 * Everyone can read them; only the admin panel shows them.
 */
import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { createServerSingleton, findSyncedSingleton } from '../gamestate/singleton'

const ADMIN_STATE_SYNC_ID = 6

export const AdminState = engine.defineComponent('admin:State', {
  /** Every new cow passes the golden roll, however many players are in the scene. */
  forceGolden: Schemas.Boolean,
  /** Pretend players added to the crew count (`crewPlayerCount` in player/crew.ts), for testing the rarity boost. */
  extraPlayers: Schemas.Int,
  /** Every probe gives the crew ADMIN_DOUBLE_SAMPLES_MULTIPLIER times its samples. */
  doubleSamples: Schemas.Boolean
})

let stateEntity: Entity | null = null

/** Server-only. */
export function createAdminState(): void {
  stateEntity = createServerSingleton(AdminState, { forceGolden: false, extraPlayers: 0, doubleSamples: false }, ADMIN_STATE_SYNC_ID)
}

export function resetAdminState(): void {
  stateEntity = null
}

/** The synced flag; false until it has arrived. */
export function readForceGolden(): boolean {
  stateEntity = findSyncedSingleton(AdminState, stateEntity)
  if (stateEntity === null) return false
  return AdminState.get(stateEntity).forceGolden
}

/** Server-only. */
export function writeForceGolden(enabled: boolean): void {
  if (stateEntity === null) return
  AdminState.getMutable(stateEntity).forceGolden = enabled
}

/** The synced pretend player count; 0 until it has arrived. */
export function readExtraPlayers(): number {
  stateEntity = findSyncedSingleton(AdminState, stateEntity)
  if (stateEntity === null) return 0
  return AdminState.get(stateEntity).extraPlayers
}

/** Server-only. */
export function writeExtraPlayers(count: number): void {
  if (stateEntity === null) return
  AdminState.getMutable(stateEntity).extraPlayers = count
}

/** The synced double samples flag; false until it has arrived. */
export function readDoubleSamples(): boolean {
  stateEntity = findSyncedSingleton(AdminState, stateEntity)
  if (stateEntity === null) return false
  return AdminState.get(stateEntity).doubleSamples
}

/** Server-only. */
export function writeDoubleSamples(enabled: boolean): void {
  if (stateEntity === null) return
  AdminState.getMutable(stateEntity).doubleSamples = enabled
}
