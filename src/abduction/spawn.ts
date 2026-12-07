/**
 * Client-only. Mirrors the cow described on GameState into a local entity.
 * A new spawn id replaces the cow. Id 0 or a zero direction removes it.
 */
import {
  Animator,
  engine,
  Entity,
  GltfContainer,
  GltfNodeModifiers,
  Material,
  TextureFilterMode,
  Transform
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { cowTypeAt } from './models'
import { COW_GOLDEN_MATERIAL } from './constants'
import { getGameState, type AbductableDirectionSnapshot } from '../gamestate'
import { Abductable, findAbductable } from './components'
import { cowPlanetLocal, hasPlacement, outwardDirection } from './geometry'
import { rotationWithUp } from '../sphere/geometry'
import { placeOnPlanet, placeOnShip, resetClientCarry } from './placement'
import { findNamed, findPlanet } from './sceneLookup'
import { isCowDeparting, startDeparture } from './departure'

function spawnAbductable(
  planet: Entity,
  direction: AbductableDirectionSnapshot,
  id: number,
  yOffset: number,
  samples: number,
  modelIndex: number,
  golden: boolean
): void {
  const model = cowTypeAt(modelIndex)

  const outward = outwardDirection(direction)
  const entity = engine.addEntity()
  Abductable.create(entity, { id, yOffset, samples, model: modelIndex, golden })
  Transform.create(entity, {
    parent: planet,
    // Local to the planet entity, so the scene position is that entity's position plus this offset.
    position: cowPlanetLocal(direction, yOffset, model.originHeight),
    rotation: rotationWithUp(outward),
    scale: Vector3.create(model.scale, model.scale, model.scale)
  })
  // No colliders: nothing clicks the cow. Probing will come from the probe minigame (src/probing/).
  GltfContainer.create(entity, {
    src: model.src,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
  if (golden) {
    // The whole model in gold: the palette on a gold ramp, sampled like the palette (closest), so markings still read.
    GltfNodeModifiers.create(entity, {
      modifiers: [
        {
          path: '',
          material: {
            material: {
              $case: 'pbr',
              pbr: {
                texture: Material.Texture.Common({
                  src: COW_GOLDEN_MATERIAL.texture,
                  filterMode: TextureFilterMode.TFM_POINT
                }),
                metallic: COW_GOLDEN_MATERIAL.metallic,
                roughness: COW_GOLDEN_MATERIAL.roughness
              }
            }
          }
        }
      ]
    })
  }
  // Every clip registered and stopped, so the renderer does not autoplay one: the cow rests in
  // its bind pose until a probe plays a wiggle (wiggle.ts).
  Animator.create(entity, {
    states: model.wiggleClips.map((clip) => ({ clip, playing: false, loop: false, shouldReset: true }))
  })
}

/**
 * True when a replaced cow was riding the ship with its last sample: the server took that sample and
 * placed the next cow in the same tick, so this client never sees the count reach zero.
 */
function wasFullyProbed(cow: Entity, ship: Entity): boolean {
  return Transform.get(cow).parent === ship && Abductable.get(cow).samples <= 1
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
    if (existing !== null) {
      const ship = findNamed(EntityNames.Ship)
      if (ship !== null && wasFullyProbed(existing, ship)) startDeparture(existing)
      else removeAbductables()
    }
    resetClientCarry()
    // The next cow waits until the probed one has left.
    if (isCowDeparting()) return
    const planet = findPlanet()
    if (planet === null) return
    spawnAbductable(
      planet,
      state.abductableDirection,
      state.abductableId,
      state.abductableYOffset,
      state.abductableSamples,
      state.abductableModel,
      state.abductableGolden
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
