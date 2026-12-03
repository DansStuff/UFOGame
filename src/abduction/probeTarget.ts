/**
 * Client-only. Where the probing happens: the cow once it has been lifted aboard, and the
 * probing contraption at the ship's center. The camera's probe shot frames these.
 * Derived every frame from the synced state, so a late joiner or a missed event cannot
 * leave anything stuck.
 */
import { engine, getWorldPosition } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import { getGameState } from '../gamestate'
import { sceneEntities } from '../scene/entities'
import { findAbductable } from './components'
import { PROBE_SEQUENCE_START_BELOW_SHIP_METERS } from './constants'
import { findNamed } from './sceneLookup'

export type ProbeTarget = {
  /** The cow's world position. */
  cow: Vector3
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

/**
 * The probe sequence is on while the cow rides the ship and has come up within
 * PROBE_SEQUENCE_START_BELOW_SHIP_METERS of the ship origin. Null otherwise.
 */
export function getProbeTarget(): ProbeTarget | null {
  if (!getGameState().abductableOnShip) return null
  const cowEntity = findAbductable()
  const ship = findNamed(EntityNames.Ship)
  if (cowEntity === null || ship === null) return null
  const cow = getWorldPosition(engine, cowEntity)
  const shipPosition = getWorldPosition(engine, ship)
  if (cow.y < shipPosition.y - PROBE_SEQUENCE_START_BELOW_SHIP_METERS) return null
  return { cow, probes: probeArmsCenter() }
}
