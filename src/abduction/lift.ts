/**
 * Server-only. Checks whether the ship is over the cow with the shared surface-zone math.
 * A lift starts within the angle limit while the abduction beam is on, and the cow
 * then rides the ship. The beam follows ship speed, so flying too fast turns it off,
 * which releases the cow to fall onto the planet where the ship carried it.
 * The server only decides whether the cow is in the beam and where it lands: each client
 * moves it up to the ship and back down to the surface on its own (`placement.ts`).
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import {
  ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES,
  ABDUCTABLE_PLACEMENT_ATTEMPTS,
  ABDUCTABLE_SHIP_SPAWN_CLEAR_DEGREES
} from './constants'
import { applyAbductableDirection, applyAbductableOnShip, applyAbductablePlacement, getGameState } from '../gamestate'
import { abductionBeamOn } from '../ship/speed'
import { hasPlacement, outwardDirection, sameDirection } from './geometry'
import { findNamed, findPlanet } from './sceneLookup'
import { cowLuck, cowTypeProbes, pickCowTypeIndex, rollGolden } from './models'
import { landmarkZones } from '../planetProps/landmarks'
import { shipSpawnDirection } from '../ship/spawn'
import { clearArea, cosOfDegrees, isWithinCos, pickClearDirection } from '../sphere/geometry'
import { shipPlanetDirection } from '../surfaceZones/geometry'

const LIFT_MAX_COS = cosOfDegrees(ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES)

/** Players in the scene as the server sees them, by address (one player can briefly have two entities). */
function playersInScene(): number {
  const addresses = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address) addresses.add(identity.address.toLowerCase())
  }
  return addresses.size
}

/**
 * Drops the current cow and places a new one at a random spot on the surface, never in or near a landmark's danger zone or
 * around the ship spawn point, where the ship starts and lands after a crash. The first cow and every later one are
 * placed the same way.
 */
export function replaceAbductable(): void {
  const spawn = shipSpawnDirection()
  const direction = pickClearDirection({
    // Past a landmark's danger zone by the lift angle, so the ship never has to enter the zone to lift the cow.
    clear: [...landmarkZones(ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES), clearArea(spawn, ABDUCTABLE_SHIP_SPAWN_CLEAR_DEGREES)],
    attempts: ABDUCTABLE_PLACEMENT_ATTEMPTS,
    // Opposite the spawn point: the middle of the far tetrahedron edge, 54.7 degrees from every landmark.
    fallback: Vector3.scale(spawn, -1)
  })
  const luck = cowLuck()
  const model = pickCowTypeIndex(luck)
  applyAbductablePlacement(direction, cowTypeProbes(model), model, rollGolden(playersInScene(), luck))
}

export function AbductableAngleSystem(): void {
  const state = getGameState()
  if (state.abductableId === 0 || !hasPlacement(state.abductableDirection)) return

  const ship = findNamed(EntityNames.Ship)
  const planet = findPlanet()
  if (ship === null || planet === null) return

  const shipDirection = shipPlanetDirection(planet, ship, state.planetRotation)
  if (shipDirection === null) return

  if (state.abductableOnShip) {
    // Clients slide the carried cow to the ship center, so it lands under the ship when let go.
    if (!sameDirection(shipDirection, state.abductableDirection)) applyAbductableDirection(shipDirection)
    if (!abductionBeamOn()) applyAbductableOnShip(false)
    return
  }

  // A falling cow can be caught again: it is still under the ship that dropped it.
  const overCow = isWithinCos(shipDirection, outwardDirection(state.abductableDirection), LIFT_MAX_COS)
  if (overCow && abductionBeamOn()) applyAbductableOnShip(true)
}
