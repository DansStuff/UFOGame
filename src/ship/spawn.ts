/**
 * Server-only. Where the ship starts: the planet's orientation when the server loads, and the
 * planet-local point under the ship that it puts there. Both are cached on first use, so later
 * callers (a crash respawn, a new cow, the landmark layout) get the same spot after the planet has spun.
 * The ship is fixed in the world and the planet turns under it, so restoring this orientation puts
 * the ship back over the same point, heading the same way.
 */
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { findNamed, findPlanet } from '../abduction/sceneLookup'
import { applyShipMotion, getGameState } from '../gamestate'
import type { PlanetRotationSnapshot } from '../gamestate/schema'
import { shipPlanetDirection } from '../surfaceZones/geometry'

/** Cached on first use. The server loads once, so these are never cleared. */
let spawnRotation: PlanetRotationSnapshot | null = null
let spawnDirection: Vector3 | null = null

function cacheSpawn(): void {
  if (spawnRotation !== null) return
  const { x, y, z, w } = getGameState().planetRotation
  spawnRotation = { x, y, z, w }
  const planet = findPlanet()
  const ship = findNamed(EntityNames.Ship)
  const direction = planet !== null && ship !== null ? shipPlanetDirection(planet, ship, spawnRotation) : null
  // Straight up when the ship or planet is missing, which is where the composite puts the ship.
  spawnDirection = direction ?? Vector3.create(0, 1, 0)
}

/** Planet-local direction under the ship when the server loads. */
export function shipSpawnDirection(): Vector3 {
  cacheSpawn()
  return spawnDirection ?? Vector3.create(0, 1, 0)
}

/** Puts the ship back where it started: the load-time planet orientation, level and not moving. */
export function moveShipToSpawn(): void {
  cacheSpawn()
  if (spawnRotation === null) return
  applyShipMotion(0, 0, spawnRotation, { x: 0, y: 0, z: 0 })
}
