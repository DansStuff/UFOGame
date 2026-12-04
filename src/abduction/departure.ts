/**
 * Client-only. A fully probed cow does not vanish: it spins faster and faster around its own up axis,
 * thins to nothing along its X and Z, and rises, then is removed. The spawn system holds the next cow
 * back until it is gone (`isCowDeparting`).
 */
import { engine, Entity, Schemas, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  ABDUCTABLE_DEPART_RISE_METERS,
  ABDUCTABLE_DEPART_SECONDS,
  ABDUCTABLE_DEPART_SPIN_TURNS
} from './constants'
import { Abductable } from './components'
import { simulationStep } from './geometry'
import { Spinner } from './spinner'

/** Never synced. Poses are relative to the start, in the cow's parent space. */
const Departing = engine.defineComponent('abductable:Departing', {
  elapsed: Schemas.Float,
  startPosition: Schemas.Vector3,
  startRotation: Schemas.Quaternion,
  startScale: Schemas.Vector3,
  /** Unit direction in parent space the cow rises along. */
  rise: Schemas.Vector3
})

/**
 * Turns the cow into a departing one: it stops being the Abductable, so lookups and the spawn system
 * no longer see it. `rise` is its parent's up: the ship's local Y while it rides the ship.
 */
export function startDeparture(entity: Entity, rise: Vector3): void {
  const transform = Transform.get(entity)
  Abductable.deleteFrom(entity)
  Spinner.deleteFrom(entity)
  Departing.create(entity, {
    elapsed: 0,
    startPosition: Vector3.clone(transform.position),
    startRotation: Quaternion.create(
      transform.rotation.x,
      transform.rotation.y,
      transform.rotation.z,
      transform.rotation.w
    ),
    startScale: Vector3.clone(transform.scale),
    rise: Vector3.normalize(rise)
  })
}

export function isCowDeparting(): boolean {
  for (const _ of engine.getEntitiesWith(Departing)) return true
  return false
}

export function DepartureSystem(dt: number): void {
  const step = simulationStep(dt)
  const finished: Entity[] = []
  for (const [entity] of engine.getEntitiesWith(Departing, Transform)) {
    const departing = Departing.getMutable(entity)
    departing.elapsed += step
    const t = Math.min(1, departing.elapsed / ABDUCTABLE_DEPART_SECONDS)
    // Everything eases in: slow at first, fastest as the cow disappears.
    const eased = t * t
    const transform = Transform.getMutable(entity)
    const spin = Quaternion.fromAngleAxis(ABDUCTABLE_DEPART_SPIN_TURNS * 360 * eased, Vector3.Up())
    transform.rotation = Quaternion.multiply(departing.startRotation, spin)
    const thin = 1 - eased
    transform.scale = Vector3.create(
      departing.startScale.x * thin,
      departing.startScale.y,
      departing.startScale.z * thin
    )
    transform.position = Vector3.add(
      departing.startPosition,
      Vector3.scale(departing.rise, ABDUCTABLE_DEPART_RISE_METERS * eased)
    )
    if (t >= 1) finished.push(entity)
  }
  for (const entity of finished) engine.removeEntity(entity)
}

/** Removes any cow still departing, e.g. when the scene sets up again. */
export function removeDepartingCows(): void {
  const entities: Entity[] = []
  for (const [entity] of engine.getEntitiesWith(Departing)) entities.push(entity)
  for (const entity of entities) engine.removeEntity(entity)
}
