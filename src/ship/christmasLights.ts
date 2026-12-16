/**
 * Christmas lights draped across the ship's glass wall, only while `SEASON` is Christmas (`src/season.ts`).
 * Client-only and purely visual: one GLB in the ship's own space, a child of the Ship entity at identity, with no
 * colliders.
 */
import { engine, GltfContainer, Transform } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import { IS_CHRISTMAS } from '../season'
import { CHRISTMAS_LIGHTS_MODEL } from './constants'

export function setupChristmasLights(): void {
  if (isServer() || !IS_CHRISTMAS) return
  const ship = engine.getEntityOrNullByName(EntityNames.Ship)
  if (ship === null) {
    console.error('[ship] entity Ship missing from main.composite')
    return
  }
  const lights = engine.addEntity()
  Transform.create(lights, { parent: ship })
  GltfContainer.create(lights, {
    src: CHRISTMAS_LIGHTS_MODEL,
    visibleMeshesCollisionMask: 0,
    invisibleMeshesCollisionMask: 0
  })
}
