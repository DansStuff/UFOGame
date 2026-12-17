/**
 * Client-only guidance arrows. RedArrow rides a horizontal ring around the ship and
 * points along the horizontal direction from the ship to the cow. CompassArrow is a
 * child of the ship and yaws around its local up so it stays flat on the deck while
 * its forward points at the cow. AbductableArrow is a child of the planet,
 * placed above the cow along the cow's up. It shows while the angle stays
 * inside the outer limit and outside the inner one. Inside the inner limit every
 * arrow hides. CompassArrow shows past that limit. RedArrow shows past the outer one.
 * The angle is measured here from world positions, so it matches the planet this client shows.
 */
import { engine, Entity, getWorldPosition, getWorldRotation, GltfNodeModifiers, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'
import {
  ABDUCTABLE_ARROW_MAX_ANGLE_DEGREES,
  ARROW_HIDE_ANGLE_DEGREES,
  COMPASS_ARROW_ALBEDO_COLOR,
  COMPASS_ARROW_EMISSIVE_COLOR,
  RED_ARROW_RING_Y
} from './constants'
import { guidePulseIntensity } from './guidePulse'
import { sceneEntities } from '../scene/entities'
import { findAbductable, findAbductableModel } from './components'
import { cowTypeAt } from './models'
import { angleBetweenDegrees, directionFromCenter, rotationWithUp, unrotate } from '../sphere/geometry'
import { isCutscenePlaying } from '../crash/cutsceneState'
import { findNamed, findPlanet, setVisible } from './sceneLookup'

/**
 * Degrees between the ship and the cow, measured from the planet center.
 * 0 is directly under the ship. Null until the ship and planet are found.
 */
function abductableAngleDegrees(abductable: Entity): number | null {
  const ship = findNamed(EntityNames.Ship)
  const planet = findPlanet()
  if (ship === null || planet === null) return null
  const center = getWorldPosition(engine, planet)
  const toShip = directionFromCenter(center, getWorldPosition(engine, ship))
  const toCow = directionFromCenter(center, getWorldPosition(engine, abductable))
  if (toShip === null || toCow === null) return null
  return angleBetweenDegrees(toShip, toCow)
}

/**
 * Horizontal direction the ship must fly. Y is ignored.
 * Returns null when the two entities share an XZ position.
 */
function flightDirection(ship: Entity, abductable: Entity): Vector3 | null {
  const shipPosition = getWorldPosition(engine, ship)
  const targetPosition = getWorldPosition(engine, abductable)
  const dx = targetPosition.x - shipPosition.x
  const dz = targetPosition.z - shipPosition.z
  const length = Math.hypot(dx, dz)
  if (length < 1e-4) return null
  return Vector3.create(dx / length, 0, dz / length)
}

/**
 * Slides RedArrow around its ring and turns it to face the abductable.
 * The ring radius is the arrow's current horizontal distance from the ship,
 * so the distance authored on the scene object is the ring size.
 */
export function RedArrowSystem(): void {
  const ship = findNamed(EntityNames.Ship)
  const abductable = findAbductable()
  const entity = sceneEntities.redArrow
  if (ship === null || abductable === null || entity === null) return
  if (Transform.getOrNull(entity) === null) return

  const direction = flightDirection(ship, abductable)
  if (direction === null) return

  const shipPosition = getWorldPosition(engine, ship)
  const arrow = Transform.get(entity)
  const radius = Math.hypot(arrow.position.x - shipPosition.x, arrow.position.z - shipPosition.z)
  if (radius < 1e-4) return

  const transform = Transform.getMutable(entity)
  transform.position.x = shipPosition.x + direction.x * radius
  transform.position.y = RED_ARROW_RING_Y
  transform.position.z = shipPosition.z + direction.z * radius
  transform.rotation = Quaternion.lookRotation(direction, Vector3.Up())
}

/**
 * Direction to the target in the arrow's parent space, flattened onto the deck.
 * The result has no Y, so a look rotation around it is a yaw about local up.
 * Returns null when the target sits on the deck normal.
 */
function deckDirection(arrow: Entity, target: Entity): Vector3 | null {
  const delta = Vector3.subtract(getWorldPosition(engine, target), getWorldPosition(engine, arrow))
  const parent = Transform.get(arrow).parent
  const local = parent === undefined ? delta : unrotate(getWorldRotation(engine, parent), delta)
  const length = Math.hypot(local.x, local.z)
  if (length < 1e-4) return null
  return Vector3.create(local.x / length, 0, local.z / length)
}

/** Emissive intensity last written to CompassArrow's material, or -1 before the first write. */
let compassIntensity = -1

/**
 * Overrides the glTF's material with one glowing at the current pulse. Rewritten only when the rounded intensity
 * changes. Keeps the shadow opt-out the scene setup gave it.
 */
function pulseCompassArrow(entity: Entity): void {
  const intensity = guidePulseIntensity()
  if (intensity === compassIntensity && GltfNodeModifiers.has(entity)) return
  compassIntensity = intensity
  GltfNodeModifiers.createOrReplace(entity, {
    modifiers: [
      {
        path: '',
        castShadows: false,
        material: {
          material: {
            $case: 'pbr',
            pbr: {
              albedoColor: COMPASS_ARROW_ALBEDO_COLOR,
              metallic: 0,
              roughness: 1,
              emissiveColor: COMPASS_ARROW_EMISSIVE_COLOR,
              emissiveIntensity: intensity
            }
          }
        }
      }
    ]
  })
}

/**
 * Yaws CompassArrow around local up so its forward points at the abductable
 * across the deck. Pitch and roll stay at zero, so the arrow stays flat on the ship.
 * It hides inside the inner angle, and its glow pulses while it shows.
 */
export function CompassArrowSystem(): void {
  const entity = sceneEntities.compassArrow
  if (entity === null || Transform.getOrNull(entity) === null) return

  const abductable = findAbductable()
  if (abductable === null) {
    setVisible(entity, false)
    return
  }

  const angleDegrees = abductableAngleDegrees(abductable)
  if (angleDegrees !== null) setVisible(entity, angleDegrees > ARROW_HIDE_ANGLE_DEGREES)
  pulseCompassArrow(entity)

  const direction = deckDirection(entity, abductable)
  if (direction === null) return
  Transform.getMutable(entity).rotation = Quaternion.lookRotation(direction, Vector3.Up())
}

/** Arrow height for the model on this cow. Falls back to the first model. */
function arrowLocalY(abductable: Entity): number {
  return (findAbductableModel(abductable) ?? cowTypeAt(0)).arrowLocalY
}

/**
 * Parents the arrow to the planet, above the cow along the ray from the planet center.
 * World position is used so a cow parented to the ship still places the arrow.
 */
function placeAbductableArrow(arrow: Entity, abductable: Entity, planet: Entity): void {
  const cowWorld = getWorldPosition(engine, abductable)
  const planetWorld = getWorldPosition(engine, planet)
  const fromPlanet = Vector3.subtract(cowWorld, planetWorld)
  if (Vector3.lengthSquared(fromPlanet) < 1e-8) return
  const local = unrotate(Transform.get(planet).rotation, fromPlanet)
  if (Vector3.lengthSquared(local) < 1e-8) return
  const up = Vector3.normalize(local)
  const height = arrowLocalY(abductable)
  const transform = Transform.getMutable(arrow)
  transform.parent = planet
  transform.position.x = local.x + up.x * height
  transform.position.y = local.y + up.y * height
  transform.position.z = local.z + up.z * height
  transform.rotation = rotationWithUp(up)
}

/**
 * Hides both arrows inside the inner angle. Between that and the outer limit,
 * AbductableArrow shows. Past the outer limit, RedArrow shows.
 */
export function AbductableArrowSystem(): void {
  const arrow = sceneEntities.abductableArrow
  const redArrow = sceneEntities.redArrow
  const abductable = findAbductable()
  // Out of the crash cutscene's aerial shot too.
  if (abductable === null || isCutscenePlaying()) {
    if (arrow !== null) setVisible(arrow, false)
    if (redArrow !== null) setVisible(redArrow, false)
    return
  }

  const planet = findPlanet()
  if (arrow !== null && planet !== null) placeAbductableArrow(arrow, abductable, planet)
  const angleDegrees = abductableAngleDegrees(abductable)
  if (angleDegrees === null) return
  const hideBoth = angleDegrees <= ARROW_HIDE_ANGLE_DEGREES
  const showAbductableArrow = !hideBoth && angleDegrees <= ABDUCTABLE_ARROW_MAX_ANGLE_DEGREES
  if (arrow !== null) setVisible(arrow, showAbductableArrow)
  if (redArrow !== null) setVisible(redArrow, !hideBoth && !showAbductableArrow)
}
