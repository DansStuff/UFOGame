/**
 * Client-only. Parents the cow to the planet while it is on or falling to the surface,
 * and to the ship while it is being abducted. The server only syncs whether the cow is
 * in the beam and where it lands; the rise and the fall run here every frame, so each
 * client moves it smoothly and may be a little ahead of or behind the others.
 */
import { engine, Entity, getWorldPosition, getWorldRotation, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  ABDUCTABLE_CENTER_METERS_PER_SECOND,
  ABDUCTABLE_FALL_DIRECTION_BLEND_SECONDS,
  ABDUCTABLE_FALL_GRAVITY_METERS_PER_SECOND_SQUARED,
  ABDUCTABLE_LIFT_ABOVE_SHIP_METERS,
  ABDUCTABLE_LIFT_METERS_PER_SECOND,
  PLANET_SURFACE_RADIUS_METERS
} from './constants'
import type { GameStateSnapshot } from '../gamestate'
import { cowPlanetLocal, moveToward, outwardDirection, simulationStep } from './geometry'
import { cowTypeAt } from './models'
import { invertQuaternion, rotationWithUp, unrotate } from '../sphere/geometry'
import { syncSpinner } from './spinner'

/** The cow's ship-local origin while it rides the ship. */
type Carry = { id: number; position: Vector3 }

/** The cow on its way down: planet-local direction, feet height past the surface, downward speed. */
type Fall = { id: number; direction: Vector3; yOffset: number; speed: number }

let carry: Carry | null = null
let fall: Fall | null = null

export function resetClientCarry(): void {
  carry = null
  fall = null
}

/** Reparents the cow, keeping where it is in the world, and returns its position in the new parent's space. */
function reparentInPlace(entity: Entity, parent: Entity): Vector3 {
  const world = getWorldPosition(engine, entity)
  const worldRotation = getWorldRotation(engine, entity)
  const parentRotation = getWorldRotation(engine, parent)
  const local = unrotate(parentRotation, Vector3.subtract(world, getWorldPosition(engine, parent)))
  const transform = Transform.getMutable(entity)
  transform.parent = parent
  transform.position = local
  transform.rotation = Quaternion.multiply(invertQuaternion(parentRotation), worldRotation)
  return local
}

/** Lets go of the ship: the fall starts from wherever the cow is now. */
function startFall(entity: Entity, planet: Entity, state: GameStateSnapshot): Fall {
  const local = reparentInPlace(entity, planet)
  const length = Vector3.length(local)
  const originHeight = cowTypeAt(state.abductableModel).originHeight
  return {
    id: state.abductableId,
    direction: length < 1e-6 ? outwardDirection(state.abductableDirection) : Vector3.scale(local, 1 / length),
    yOffset: Math.max(0, length - PLANET_SURFACE_RADIUS_METERS - originHeight),
    speed: 0
  }
}

/** Parents the cow to the planet: falls toward the synced landing spot, then stands it up there. */
export function placeOnPlanet(entity: Entity, planet: Entity, state: GameStateSnapshot, dt: number): void {
  if (carry !== null && carry.id === state.abductableId) fall = startFall(entity, planet, state)
  carry = null
  if (fall !== null && fall.id !== state.abductableId) fall = null

  const step = simulationStep(dt)
  const landing = outwardDirection(state.abductableDirection)
  const originHeight = cowTypeAt(state.abductableModel).originHeight
  const transform = Transform.getMutable(entity)
  transform.parent = planet

  if (fall !== null) {
    fall.speed += ABDUCTABLE_FALL_GRAVITY_METERS_PER_SECOND_SQUARED * step
    fall.yOffset = Math.max(0, fall.yOffset - fall.speed * step)
    // Drift onto the synced landing spot on the way down, so every client lands the cow in the same place.
    const blend = 1 - Math.exp(-step / ABDUCTABLE_FALL_DIRECTION_BLEND_SECONDS)
    fall.direction = Vector3.normalize(Vector3.lerp(fall.direction, landing, blend))
    if (fall.yOffset > 0) {
      transform.position = cowPlanetLocal(fall.direction, fall.yOffset, originHeight)
      syncSpinner(entity, true)
      return
    }
    fall = null
  }

  transform.position = cowPlanetLocal(landing, 0, originHeight)
  transform.rotation = rotationWithUp(landing)
  syncSpinner(entity, false)
}

/**
 * Parents the cow to the ship, from wherever it is (on the surface or still falling). It rises along
 * the ship's up until its feet are just above the deck, and slides toward the ship center.
 */
export function placeOnShip(entity: Entity, ship: Entity, state: GameStateSnapshot, dt: number): void {
  fall = null
  if (carry === null || carry.id !== state.abductableId) {
    carry = { id: state.abductableId, position: reparentInPlace(entity, ship) }
  }

  const step = simulationStep(dt)
  const centerStep = ABDUCTABLE_CENTER_METERS_PER_SECOND * step
  const topY = ABDUCTABLE_LIFT_ABOVE_SHIP_METERS + cowTypeAt(state.abductableModel).originHeight
  carry.position = Vector3.create(
    moveToward(carry.position.x, 0, centerStep),
    moveToward(carry.position.y, topY, ABDUCTABLE_LIFT_METERS_PER_SECOND * step),
    moveToward(carry.position.z, 0, centerStep)
  )
  const transform = Transform.getMutable(entity)
  transform.parent = ship
  transform.position = Vector3.clone(carry.position)
  syncSpinner(entity, true)
}
