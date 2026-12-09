import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { type CowType } from './constants'
import { cowTypeAt } from './models'

/**
 * The cow. `probesLeft` is how many probes it has left (each gives the crew `cowProbeSamplesFor` samples).
 * `model` is its COW_TYPES index (the mini cow shares the cow's GLB, so the file cannot tell them apart).
 */
export const Abductable = engine.defineComponent('abductable:Target', {
  id: Schemas.Int,
  probesLeft: Schemas.Int,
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
