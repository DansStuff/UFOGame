import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { type CowType } from './constants'
import { cowTypeAt } from './models'

/**
 * The cow. `samples` is how many probes it has left. `yOffset` is meters along local up past the surface.
 * `model` is its COW_TYPES index (the mini cow shares the cow's GLB, so the file cannot tell them apart).
 */
export const Abductable = engine.defineComponent('abductable:Target', {
  id: Schemas.Int,
  yOffset: Schemas.Float,
  samples: Schemas.Int,
  model: Schemas.Int,
  golden: Schemas.Boolean
})

/** The cow that carries Abductable, or null before it has been placed. */
export function findAbductable(): Entity | null {
  for (const [entity] of engine.getEntitiesWith(Abductable)) return entity
  return null
}

/** The COW_TYPES row this cow shows, or undefined for an entity that is not a cow. */
export function findAbductableModel(entity: Entity): CowType | undefined {
  const cow = Abductable.getOrNull(entity)
  return cow === null ? undefined : cowTypeAt(cow.model)
}
