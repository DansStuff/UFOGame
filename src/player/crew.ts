/**
 * The crew size that drives the rarity boost (`cowLuck` in abduction/models.ts) and each cow's probe count: players
 * in the scene, plus any pretend players an admin added (`admin/`). Works on the server, which rolls each cow with it,
 * and on every client, which shows it in the HUD; both count the same synced player entities.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { getExtraPlayers } from '../admin'

/** Players in the scene, by address (one player can briefly have two entities). */
export function realPlayersInScene(): number {
  const addresses = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address) addresses.add(identity.address.toLowerCase())
  }
  return addresses.size
}

/** Players in the scene plus the admin's pretend players. */
export function crewPlayerCount(): number {
  return realPlayersInScene() + getExtraPlayers()
}
