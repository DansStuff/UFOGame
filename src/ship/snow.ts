/**
 * Christmas snow around the ship, only while `SEASON` is Christmas (`src/season.ts`). Client-only and not synced:
 * each player sees their own flakes.
 *
 * Like the wind planes (`wind.ts`), every flake is a child of the planet, in planet space, so flakes stream past as
 * the planet turns under the ship. They spawn in a ring around the ship's axis, which leaves the column over the deck
 * clear, centered ahead of the ship while it flies (`SNOW_LEAD_FRACTION`). Each flake is a billboarded unlit plane
 * with a round texture, and its whole life is one tween sequence, so no flake is touched per frame: it grows in,
 * falls toward the planet center with a little sideways drift, and shrinks away, then this system removes it. A flake
 * that would reach the ground stops there and melts away.
 */
import {
  Billboard,
  BillboardMode,
  EasingFunction,
  engine,
  Entity,
  Material,
  MeshRenderer,
  Transform,
  Tween,
  TweenSequence
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { PLANET_SURFACE_RADIUS_METERS } from '../abduction/constants'
import { IS_CHRISTMAS } from '../season'
import {
  SIMULATION_MAX_DELTA_SECONDS,
  SNOW_DRIFT_METERS_PER_SECOND,
  SNOW_FADE_SECONDS,
  SNOW_FALL_METERS_PER_SECOND,
  SNOW_FLAKES_PER_SECOND,
  SNOW_GROUND_CLEARANCE_METERS,
  SNOW_HEIGHT_METERS,
  SNOW_INNER_RADIUS_METERS,
  SNOW_LEAD_FRACTION,
  SNOW_LIFETIME_SECONDS,
  SNOW_OUTER_RADIUS_METERS,
  SNOW_SIZE_METERS,
  SNOW_TEXTURE
} from './constants'
import { getShipFlight } from './wind'

/** Live flakes and the clock time each is removed at. */
const flakes = new Map<Entity, number>()
let clock = 0
let spawnAccumulator = 0

function between(range: { min: number; max: number }): number {
  return range.min + Math.random() * (range.max - range.min)
}

function outward(position: Vector3): Vector3 {
  return Vector3.lengthSquared(position) < 1e-8 ? Vector3.Up() : Vector3.normalize(position)
}

/** Two unit directions across the surface at `up`, at right angles to it and to each other. */
function tangents(up: Vector3): [Vector3, Vector3] {
  const helper = Math.abs(up.y) < 0.9 ? Vector3.Up() : Vector3.Forward()
  const first = Vector3.normalize(Vector3.cross(up, helper))
  return [first, Vector3.cross(up, first)]
}

/** `point` carried `meters` along the surface in `direction`, by turning it about the planet center. */
function alongSurface(point: Vector3, direction: Vector3, meters: number): Vector3 {
  const radius = Vector3.length(point)
  if (radius < 1e-6 || Math.abs(meters) < 1e-6) return point
  const up = outward(point)
  const across = Vector3.subtract(direction, Vector3.scale(up, Vector3.dot(direction, up)))
  if (Vector3.lengthSquared(across) < 1e-8) return point
  const axis = Vector3.normalize(Vector3.cross(up, Vector3.normalize(across)))
  return Vector3.rotate(point, Quaternion.fromAngleAxis((meters / radius) * (180 / Math.PI), axis))
}

function spawnFlake(planet: Entity, shipLocal: Vector3, direction: Vector3 | null, speed: number): void {
  // The ring's center: under the ship, or ahead of it while flying.
  const lead = direction === null ? 0 : speed * SNOW_LIFETIME_SECONDS * SNOW_LEAD_FRACTION
  const center = direction === null ? shipLocal : alongSurface(shipLocal, direction, lead)
  const up = outward(center)
  const [east, north] = tangents(up)
  const inner = SNOW_INNER_RADIUS_METERS
  const outer = SNOW_OUTER_RADIUS_METERS
  const radius = Math.sqrt(inner * inner + Math.random() * (outer * outer - inner * inner))
  const angle = Math.random() * Math.PI * 2
  const across = Vector3.add(Vector3.scale(east, Math.cos(angle) * radius), Vector3.scale(north, Math.sin(angle) * radius))
  const start = Vector3.add(Vector3.add(center, across), Vector3.scale(up, between(SNOW_HEIGHT_METERS)))

  // The fall: toward the planet center plus a sideways drift, cut short at the ground.
  const startUp = outward(start)
  const [driftEast, driftNorth] = tangents(startUp)
  const driftAngle = Math.random() * Math.PI * 2
  const drift = Vector3.add(
    Vector3.scale(driftEast, Math.cos(driftAngle) * SNOW_DRIFT_METERS_PER_SECOND),
    Vector3.scale(driftNorth, Math.sin(driftAngle) * SNOW_DRIFT_METERS_PER_SECOND)
  )
  const fallSpeed = between(SNOW_FALL_METERS_PER_SECOND)
  const aboveGround = Vector3.length(start) - PLANET_SURFACE_RADIUS_METERS - SNOW_GROUND_CLEARANCE_METERS
  if (aboveGround <= 0) return
  const fade = SNOW_FADE_SECONDS
  const life = Math.max(Math.min(SNOW_LIFETIME_SECONDS, aboveGround / fallSpeed), 2 * fade + 0.1)
  const velocity = Vector3.add(Vector3.scale(startUp, -fallSpeed), drift)
  const at = (seconds: number) => Vector3.add(start, Vector3.scale(velocity, seconds))

  const size = between(SNOW_SIZE_METERS)
  const full = Vector3.create(size, size, size)
  const none = Vector3.Zero()
  const entity = engine.addEntity()
  Transform.create(entity, { parent: planet, position: start, scale: none })
  MeshRenderer.setPlane(entity)
  Billboard.create(entity, { billboardMode: BillboardMode.BM_ALL })
  Material.setBasicMaterial(entity, { texture: Material.Texture.Common({ src: SNOW_TEXTURE }), alphaTest: 0.5, castShadows: false })
  const ms = (seconds: number) => Math.round(seconds * 1000)
  Tween.create(entity, {
    mode: Tween.Mode.MoveRotateScale({ position: { start, end: at(fade) }, scale: { start: none, end: full } }),
    duration: ms(fade),
    easingFunction: EasingFunction.EF_LINEAR
  })
  TweenSequence.create(entity, {
    sequence: [
      {
        mode: Tween.Mode.Move({ start: at(fade), end: at(life - fade) }),
        duration: ms(life - 2 * fade),
        easingFunction: EasingFunction.EF_LINEAR
      },
      {
        mode: Tween.Mode.MoveRotateScale({ position: { start: at(life - fade), end: at(life) }, scale: { start: full, end: none } }),
        duration: ms(fade),
        easingFunction: EasingFunction.EF_LINEAR
      }
    ]
  })
  flakes.set(entity, clock + life)
}

function SnowSystem(rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), SIMULATION_MAX_DELTA_SECONDS)
  clock += dt
  for (const [entity, endsAt] of flakes) {
    if (clock < endsAt) continue
    engine.removeEntity(entity)
    flakes.delete(entity)
  }

  const flight = getShipFlight()
  if (flight === null || !flight.hasBodies || !flight.hasSample) {
    spawnAccumulator = 0
    return
  }
  spawnAccumulator += dt * SNOW_FLAKES_PER_SECOND
  const direction = flight.moving && flight.hasDirection ? flight.direction : null
  while (spawnAccumulator >= 1) {
    spawnAccumulator -= 1
    spawnFlake(flight.planet, flight.shipLocal, direction, flight.speed)
  }
}

/** Call after `setupShipWind`, whose flight sample this reads each frame. */
export function setupShipSnow(): void {
  if (isServer() || !IS_CHRISTMAS) return
  flakes.clear()
  clock = 0
  spawnAccumulator = 0
  engine.addSystem(SnowSystem)
}
