/**
 * Client-only. Mirrors the cow described on GameState into a local entity.
 * A new spawn id replaces the cow. Id 0 or a zero direction removes it.
 */
import { Animator, engine, Entity, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { ABDUCTABLE_MODELS, PLANET_SURFACE_RADIUS_METERS } from './constants'
import { getGameState, type AbductableDirectionSnapshot } from '../gamestate'
import { Abductable, findAbductable } from './components'
import { hasPlacement, outwardDirection } from './geometry'
import { rotationWithUp } from '../sphere/geometry'
import { placeOnPlanet, placeOnShip, resetClientCarry } from './placement'
import { findNamed, findPlanet } from './sceneLookup'

function spawnAbductable(
  planet: Entity,
  direction: AbductableDirectionSnapshot,
  id: number,
  yOffset: number,
  samples: number
): void {
  const model = ABDUCTABLE_MODELS[0]
  if (!model) return

  const outward = outwardDirection(direction)
  const entity = engine.addEntity()
  Abductable.create(entity, { id, yOffset, samples })
  Transform.create(entity, {
    parent: planet,
    // Local to the planet entity, so the scene position is that entity's position plus this offset.
    position: Vector3.scale(outward, PLANET_SURFACE_RADIUS_METERS + yOffset),
    rotation: rotationWithUp(outward),
    scale: Vector3.create(model.scale, model.scale, model.scale)
  })
  // No colliders: nothing clicks the cow. Probing will come from the probe minigame (src/probing/).
  GltfContainer.create(entity, {
    src: model.src,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
  // Every clip registered and stopped, so the renderer does not autoplay one: the cow rests in
  // its bind pose until a probe plays a wiggle (wiggle.ts).
  Animator.create(entity, {
    states: model.wiggleClips.map((clip) => ({ clip, playing: false, loop: false, shouldReset: true }))
  })
}

function removeAbductables(): void {
  const entities: Entity[] = []
  for (const [entity] of engine.getEntitiesWith(Abductable)) entities.push(entity)
  for (const entity of entities) {
    engine.removeEntity(entity)
  }
}

/** Spawns the cow from GameState and parents it to the ship or the planet. */
export function AbductableSpawnSystem(dt: number): void {
  const state = getGameState()
  const placed = state.abductableId !== 0 && hasPlacement(state.abductableDirection)
  let existing = findAbductable()

  if (!placed) {
    resetClientCarry()
    if (existing !== null) removeAbductables()
    return
  }

  if (existing === null || Abductable.get(existing).id !== state.abductableId) {
    if (existing !== null) removeAbductables()
    resetClientCarry()
    const planet = findPlanet()
    if (planet === null) return
    spawnAbductable(
      planet,
      state.abductableDirection,
      state.abductableId,
      state.abductableYOffset,
      state.abductableSamples
    )
    existing = findAbductable()
  }
  if (existing === null) return

  const component = Abductable.getMutable(existing)
  component.id = state.abductableId
  component.yOffset = state.abductableYOffset
  component.samples = state.abductableSamples

  const planet = findPlanet()
  if (planet === null) return
  if (state.abductableOnShip) {
    const ship = findNamed(EntityNames.Ship)
    if (ship === null) return
    placeOnShip(existing, planet, ship, state, dt)
    return
  }
  placeOnPlanet(existing, planet, state)
}
