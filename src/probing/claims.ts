/**
 * Server-only checks on a probe claim (`requestProbe`), before the state machine takes a
 * sample from the cow. The client decides when its player is in the minigame and which
 * circles were hit; the server only confirms the claim is plausible: the cow is aboard,
 * the player stands in the probing zone as the server sees them, and claims are not
 * arriving faster than circles can be hit. The cow id and samples left are checked by the
 * state machine.
 */
import { engine, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { getGameState } from '../gamestate'
import { SHIP_CENTER_X, SHIP_CENTER_Z, SHIP_TILT_SAFE_RADIUS } from '../ship/constants'
import {
  PROBE_CLAIM_MIN_INTERVAL_SECONDS,
  PROBE_CLAIM_POSITION_SLACK_METERS,
  PROBE_MINIGAME_EXIT_MARGIN_METERS
} from './constants'

/** Server time, ms, of each player's last accepted claim, by lower-cased address. */
const lastClaimAt = new Map<string, number>()

export function resetProbeClaims(): void {
  lastClaimAt.clear()
}

function playerDistanceFromShipCenter(address: string): number | null {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address.toLowerCase() !== address) continue
    const transform = Transform.getOrNull(entity)
    if (transform === null) return null
    return Math.hypot(transform.position.x - SHIP_CENTER_X, transform.position.z - SHIP_CENTER_Z)
  }
  return null
}

/** Null when the claim may go ahead (and records it), or the reason it is refused. */
export function probeClaimRejection(playerAddress: string): string | null {
  const address = playerAddress.toLowerCase()
  const now = Date.now()
  const last = lastClaimAt.get(address)
  if (last !== undefined && now - last < PROBE_CLAIM_MIN_INTERVAL_SECONDS * 1000) return 'too soon after the last claim'
  if (!getGameState().abductableOnShip) return 'the cow is not aboard'
  const distance = playerDistanceFromShipCenter(address)
  if (distance === null) return 'no player entity'
  const maxDistance = SHIP_TILT_SAFE_RADIUS + PROBE_MINIGAME_EXIT_MARGIN_METERS + PROBE_CLAIM_POSITION_SLACK_METERS
  if (distance > maxDistance) return `player is ${distance.toFixed(1)} m from the ship center`
  lastClaimAt.set(address, now)
  return null
}
