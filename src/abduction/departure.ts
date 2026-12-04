/**
 * Client-only. A fully probed cow does not vanish: it is beamed up. It spins faster and faster around
 * the ship's up axis, thins to a vertical line and rises, then is removed. The spawn system holds the
 * next cow back until it is gone (`isCowDeparting`). It plays the beam-up sound as it starts.
 *
 * Transform scale is local, and the carried cow is tumbled to a random rotation. So the cow is moved
 * under an unrotated pivot, and the pivot is spun and scaled: scaling a parent along X and Z squashes
 * its rotated child into a line along the parent's up, whatever the child's own rotation. The green beam
 * above the cow is a second child of the pivot, so it thins, spins and rises with it.
 */
import { engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, Schemas, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  ABDUCTABLE_BEAM_ALPHA,
  ABDUCTABLE_BEAM_COLOR,
  ABDUCTABLE_BEAM_DIAMETER_METERS,
  ABDUCTABLE_BEAM_EMISSIVE_INTENSITY,
  ABDUCTABLE_BEAM_LENGTH_METERS,
  ABDUCTABLE_BEAM_START_ABOVE_METERS,
  ABDUCTABLE_DEPART_RISE_METERS,
  ABDUCTABLE_DEPART_SECONDS,
  ABDUCTABLE_DEPART_SPIN_TURNS
} from './constants'
import { Abductable } from './components'
import { simulationStep } from './geometry'
import { playBeamUpSound } from './sound'
import { Spinner } from './spinner'

/** On the pivot. Never synced. `start` is the pivot's position in the cow's former parent's space. */
const Departing = engine.defineComponent('abductable:Departing', {
  elapsed: Schemas.Float,
  start: Schemas.Vector3,
  cow: Schemas.Entity,
  beam: Schemas.Entity
})

/** A glowing cylinder from just above the cow up into the sky. No collider: nothing hits or clicks it. */
function addBeam(pivot: Entity): Entity {
  const beam = engine.addEntity()
  Transform.create(beam, {
    parent: pivot,
    // The cylinder is 1 m tall and centered on its origin, so it is lifted by half its length.
    position: Vector3.create(0, ABDUCTABLE_BEAM_START_ABOVE_METERS + ABDUCTABLE_BEAM_LENGTH_METERS / 2, 0),
    scale: Vector3.create(ABDUCTABLE_BEAM_DIAMETER_METERS, ABDUCTABLE_BEAM_LENGTH_METERS, ABDUCTABLE_BEAM_DIAMETER_METERS)
  })
  MeshRenderer.setCylinder(beam)
  const { r, g, b } = ABDUCTABLE_BEAM_COLOR
  Material.setPbrMaterial(beam, {
    albedoColor: Color4.create(r, g, b, ABDUCTABLE_BEAM_ALPHA),
    emissiveColor: Color3.create(r, g, b),
    emissiveIntensity: ABDUCTABLE_BEAM_EMISSIVE_INTENSITY,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false
  })
  return beam
}

function removeDeparture(pivot: Entity): void {
  const departing = Departing.get(pivot)
  engine.removeEntity(departing.cow)
  engine.removeEntity(departing.beam)
  engine.removeEntity(pivot)
}

/**
 * Turns the cow into a departing one: it stops being the Abductable, so lookups and the spawn system
 * no longer see it. It rises along its parent's local Y: the ship's up while it rides the ship.
 */
export function startDeparture(cow: Entity): void {
  const transform = Transform.getMutable(cow)
  Abductable.deleteFrom(cow)
  Spinner.deleteFrom(cow)

  const pivot = engine.addEntity()
  Transform.create(pivot, {
    parent: transform.parent,
    position: Vector3.clone(transform.position),
    rotation: Quaternion.Identity(),
    scale: Vector3.One()
  })
  // The pivot has the parent's axes, so the cow keeps its rotation and scale relative to it.
  transform.parent = pivot
  transform.position = Vector3.Zero()
  Departing.create(pivot, {
    elapsed: 0,
    start: Vector3.clone(Transform.get(pivot).position),
    cow,
    beam: addBeam(pivot)
  })
  playBeamUpSound()
}

export function isCowDeparting(): boolean {
  for (const _ of engine.getEntitiesWith(Departing)) return true
  return false
}

export function DepartureSystem(dt: number): void {
  const step = simulationStep(dt)
  const finished: Entity[] = []
  for (const [pivot] of engine.getEntitiesWith(Departing, Transform)) {
    const departing = Departing.getMutable(pivot)
    departing.elapsed += step
    const t = Math.min(1, departing.elapsed / ABDUCTABLE_DEPART_SECONDS)
    // Everything eases in: slow at first, fastest as the cow disappears.
    const eased = t * t
    const thin = 1 - eased
    const transform = Transform.getMutable(pivot)
    transform.rotation = Quaternion.fromAngleAxis(ABDUCTABLE_DEPART_SPIN_TURNS * 360 * eased, Vector3.Up())
    transform.scale = Vector3.create(thin, 1, thin)
    transform.position = Vector3.add(departing.start, Vector3.create(0, ABDUCTABLE_DEPART_RISE_METERS * eased, 0))
    if (t >= 1) finished.push(pivot)
  }
  for (const pivot of finished) removeDeparture(pivot)
}

/** Removes any cow still departing, e.g. when the scene sets up again. */
export function removeDepartingCows(): void {
  const pivots: Entity[] = []
  for (const [pivot] of engine.getEntitiesWith(Departing)) pivots.push(pivot)
  for (const pivot of pivots) removeDeparture(pivot)
}
