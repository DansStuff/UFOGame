/**
 * Synced admin switches. The server is the only writer, and only on a request from an ADMIN_ADDRESSES wallet.
 * Everyone can read them; only the admin panel shows them.
 */
import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { createServerSingleton, findSyncedSingleton } from '../gamestate/singleton'

const ADMIN_STATE_SYNC_ID = 6

export const AdminState = engine.defineComponent('admin:State', {
  /** Every new cow passes the golden roll, however many players are in the scene. */
  forceGolden: Schemas.Boolean
})

let stateEntity: Entity | null = null

/** Server-only. */
export function createAdminState(): void {
  stateEntity = createServerSingleton(AdminState, { forceGolden: false }, ADMIN_STATE_SYNC_ID)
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
