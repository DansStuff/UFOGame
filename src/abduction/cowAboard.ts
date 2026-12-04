/**
 * Client-only. The cow while it rides the ship: its spawn id, where it is, whether it has
 * risen above the deck, and where the probing contraption (the four probe arms) is.
 * The probe minigame (`src/probing/`) and the camera's probe shot read this. Derived every
 * frame from the synced state and the mirrored cow, so it cannot go stale.
 */
import { engine, getWorldPosition, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { getGameState } from '../gamestate'
import { sceneEntities } from '../scene/entities'
import { Abductable, findAbductable, findAbductableModel } from './components'
import { PROBE_COW_ABOVE_DECK_METERS } from './constants'
import { findNamed } from './sceneLookup'

export type CowAboard = {
  /** Spawn id. A new id means the cow was replaced. */
  id: number
  /** The cow's world position: its origin, the middle of the model. */
  position: Vector3
  /** True once the cow's feet level has risen PROBE_COW_ABOVE_DECK_METERS above the deck. */
  aboveDeck: boolean
  /** Average world position of the probe arms, or null if none are placed. */
  probes: Vector3 | null
}

function probeArmsCenter(): Vector3 | null {
  let sum = Vector3.Zero()
  let count = 0
  for (const entity of [sceneEntities.probe1, sceneEntities.probe2, sceneEntities.probe3, sceneEntities.probe4]) {
    if (entity === null) continue
    sum = Vector3.add(sum, getWorldPosition(engine, entity))
    count++
  }
  return count === 0 ? null : Vector3.scale(sum, 1 / count)
}

/** The cow while it rides the ship, or null when it is on or falling to the planet (or gone). */
export function getCowAboard(): CowAboard | null {
  if (!getGameState().abductableOnShip) return null
  const cow = findAbductable()
  const ship = findNamed(EntityNames.Ship)
  if (cow === null || ship === null) return null
  const transform = Transform.get(cow)
  // Placement parents the cow to the ship while it rides; until then it is still on the planet.
  if (transform.parent !== ship) return null
  return {
    id: Abductable.get(cow).id,
    position: getWorldPosition(engine, cow),
    // Ship-local: the deck is flat at local Y 0.
    aboveDeck: transform.position.y - (findAbductableModel(cow)?.originHeight ?? 0) >= PROBE_COW_ABOVE_DECK_METERS,
    probes: probeArmsCenter()
  }
}
