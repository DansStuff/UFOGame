/**
 * Players standing off the ship center set its speed and tilt. The server
 * reads them in normalizedShipSpeed, eases that into GameState, and spins the
 * planet as if the ship were flying that way over the surface. Clients ease
 * both the tilt and the planet toward the synced values every frame, because
 * updates arrive in uneven bursts and a stepping deck shakes the avatars on it.
 */
import { engine, Entity, Name, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import {
  PLANET_ROTATION_BLEND_SECONDS,
  PLANET_SPIN_MAX_DEGREES_PER_SECOND,
  SHIP_ABDUCTION_MAX_SPEED_FRACTION,
  SHIP_CENTER_X,
  SHIP_CENTER_Z,
  SHIP_TILT_EDGE_RADIUS,
  SHIP_TILT_SAFE_RADIUS,
  SHIP_TILT_DEADZONE_DEGREES,
  SHIP_TILT_DISPLAY_BLEND_SECONDS,
  SHIP_TILT_MAX_DEGREES,
  SHIP_TILT_MIN_EASE_DEGREES_PER_SECOND,
  SHIP_TILT_SMOOTH_SECONDS,
  SIMULATION_MAX_DELTA_SECONDS
} from './constants'
import {
  applyShipMotion,
  getGameState,
  hasBoundGameState,
  type PlanetAngularVelocitySnapshot,
  type PlanetRotationSnapshot
} from '../gamestate'
import { CARGO_MODELS } from '../cargo/constants'
import { getLandedCargoItems } from '../cargo/state'
import { isShipGrounded } from '../crash/state'

/** Snap the tilt once it is this close, so easing reaches the target instead of crawling. */
const SHIP_TILT_SNAP_DEGREES = 0.01
/** Snap the 0..1 speed once it is this close. */
const SHIP_SPEED_SNAP = 0.001
/**
 * A client whose shown planet is this far off the synced one snaps to it instead of easing.
 * Normal sync lag stays far below this; a crash moving the ship across the planet does not.
 */
const PLANET_ROTATION_SNAP_DEGREES = 30

let shipEntity: Entity | null = null
let planetEntity: Entity | null = null
/** Client-only display pose. Seeded from the first synced orientation, then eased. */
let displayedPlanetRotation: PlanetRotationSnapshot | null = null
/** Client-only display tilt, in degrees. Seeded from the first synced tilt, then eased. */
let displayedShipTilt: { pitch: number; roll: number } | null = null
/**
 * Lean, in degrees, from the same player sample as the last normalizedShipSpeed() call.
 * Positive pitch dips +Z. Negative roll dips +X.
 */
let sampledShipPitch = 0
let sampledShipRoll = 0
/**
 * Server-only. The tilt the ship is easing toward. It follows the sampled tilt only once that
 * has moved more than SHIP_TILT_DEADZONE_DEGREES away, so small shuffles leave the deck still.
 */
let shipTiltTarget = { pitch: 0, roll: 0 }

function smoothToward(current: number, target: number, dt: number, snap: number): number {
  const delta = target - current
  if (Math.abs(delta) <= snap) return target
  const blend = 1 - Math.exp(-dt / SHIP_TILT_SMOOTH_SECONDS)
  return current + delta * blend
}

/**
 * Eases a tilt angle like smoothToward, but never by less than SHIP_TILT_MIN_EASE_DEGREES_PER_SECOND.
 * The exponential tail would otherwise crawl the last fraction of a degree in tiny steps, and each
 * tiny step moves the deck under the players. With the floor it ends in a few larger steps.
 */
function easeTilt(current: number, target: number, dt: number, seconds: number): number {
  const delta = target - current
  const distance = Math.abs(delta)
  if (distance <= SHIP_TILT_SNAP_DEGREES) return target
  const blend = 1 - Math.exp(-dt / seconds)
  const step = Math.max(distance * blend, SHIP_TILT_MIN_EASE_DEGREES_PER_SECOND * dt)
  if (step >= distance) return target
  return current + Math.sign(delta) * step
}

/**
 * 0 just outside the safe radius, 1 at the edge, linear in between.
 * Players past the edge stay at 1.
 */
function tiltContribution(distance: number): number {
  const span = SHIP_TILT_EDGE_RADIUS - SHIP_TILT_SAFE_RADIUS
  if (span <= 0) return 1
  return Math.min(Math.max((distance - SHIP_TILT_SAFE_RADIUS) / span, 0), 1)
}

/**
 * Everything weighing on the deck, as offsets from the ship center: each player in the
 * scene (weight 1), and each landed cargo item, which weighs its kind's `weight` in players
 * standing at its spot.
 */
function deckWeights(): Array<{ x: number; z: number; weight: number }> {
  const weights: Array<{ x: number; z: number; weight: number }> = []
  for (const [, , transform] of engine.getEntitiesWith(PlayerIdentityData, Transform)) {
    weights.push({ x: transform.position.x - SHIP_CENTER_X, z: transform.position.z - SHIP_CENTER_Z, weight: 1 })
  }
  for (const item of getLandedCargoItems(Date.now())) {
    weights.push({ x: item.x, z: item.z, weight: CARGO_MODELS[item.kind].weight })
  }
  return weights
}

/**
 * Players and cargo on the deck, averaged by weight, mapped to a ship speed.
 * Weights inside the safe radius are left out. If nothing is outside it, the speed is 0.
 * Each other weight adds a push toward the side it is on. That push is 0 just
 * outside the safe radius and 1 at the saucer edge, rising in a straight line.
 * The returned speed is the length of the averaged pushes, clamped to 0..1.
 * Top speed is applied by the caller.
 */
export function normalizedShipSpeed(): number {
  sampledShipPitch = 0
  sampledShipRoll = 0

  let sumX = 0
  let sumZ = 0
  let count = 0
  for (const { x, z, weight } of deckWeights()) {
    const distance = Math.hypot(x, z)
    if (distance <= SHIP_TILT_SAFE_RADIUS) continue
    const push = (tiltContribution(distance) / distance) * weight
    sumX += x * push
    sumZ += z * push
    count += weight
  }
  if (count === 0) return 0

  const influenceX = sumX / count
  const influenceZ = sumZ / count
  sampledShipPitch = influenceZ * SHIP_TILT_MAX_DEGREES
  sampledShipRoll = -influenceX * SHIP_TILT_MAX_DEGREES
  return Math.min(Math.hypot(influenceX, influenceZ), 1)
}

/**
 * Pitch dips +Z when positive. Roll dips +X when negative.
 * Composed so a player standing on +X / +Z lowers that side of the saucer.
 */
export function shipTiltQuaternion(pitch: number, roll: number): Quaternion {
  return Quaternion.multiply(
    Quaternion.fromAngleAxis(pitch, Vector3.Right()),
    Quaternion.fromAngleAxis(roll, Vector3.Forward())
  )
}

/**
 * 1 during normal flight. While the cow is on the ship, steering cannot hold
 * more than the abduction cap, and a faster spin eases back down to it.
 */
function speedFractionLimit(abductableOnShip: boolean): number {
  if (abductableOnShip) return SHIP_ABDUCTION_MAX_SPEED_FRACTION
  return 1
}

/** 0..1 speed already written into the synced spin, so the next step can ease from it. */
function syncedSpeedFraction(velocity: PlanetAngularVelocitySnapshot): number {
  if (PLANET_SPIN_MAX_DEGREES_PER_SECOND <= 0) return 0
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z)
  return Math.min(Math.max(speed / PLANET_SPIN_MAX_DEGREES_PER_SECOND, 0), 1)
}

/**
 * Scene-space flight on XZ. Positive pitch flies toward +Z. Negative roll flies toward +X.
 * Null when the ship is level enough that it is not moving.
 */
export function shipTravelDirection(pitch: number, roll: number): { x: number; z: number } | null {
  const travelX = -roll
  const travelZ = pitch
  const travel = Math.hypot(travelX, travelZ)
  if (travel < 0.001) return null
  return { x: travelX / travel, z: travelZ / travel }
}

/**
 * World-space spin, in degrees per second.
 * Direction follows the tilt: a dip toward +X flies toward +X, and the surface scrolls toward -X.
 * `speedFraction` is 0..1 from normalizedShipSpeed. Top speed scales it here.
 */
function planetAngularVelocity(
  pitch: number,
  roll: number,
  speedFraction: number
): PlanetAngularVelocitySnapshot {
  const fraction = Math.min(Math.max(speedFraction, 0), 1)
  const direction = shipTravelDirection(pitch, roll)
  if (fraction <= 0 || direction === null) return { x: 0, y: 0, z: 0 }
  const speed = fraction * PLANET_SPIN_MAX_DEGREES_PER_SECOND
  return {
    x: -direction.z * speed,
    y: 0,
    z: direction.x * speed
  }
}

function integrateRotation(
  rotation: PlanetRotationSnapshot,
  angularVelocity: PlanetAngularVelocitySnapshot,
  dt: number
): PlanetRotationSnapshot {
  const speed = Math.hypot(angularVelocity.x, angularVelocity.y, angularVelocity.z)
  const degrees = speed * dt
  if (degrees <= 0) return rotation
  const axis = Vector3.scale(angularVelocity, 1 / speed)
  const spun = Quaternion.normalize(Quaternion.multiply(Quaternion.fromAngleAxis(degrees, axis), rotation))
  return { x: spun.x, y: spun.y, z: spun.z, w: spun.w }
}

/**
 * Moves the tilt target to the sampled tilt when it is outside the deadzone around it.
 * A level sample always gets through, so the ship ends exactly level when everyone steps inside the safe radius.
 */
function updateShipTiltTarget(): void {
  if (sampledShipPitch === 0 && sampledShipRoll === 0) {
    shipTiltTarget = { pitch: 0, roll: 0 }
    return
  }
  const offset = Math.hypot(sampledShipPitch - shipTiltTarget.pitch, sampledShipRoll - shipTiltTarget.roll)
  if (offset <= SHIP_TILT_DEADZONE_DEGREES) return
  shipTiltTarget = { pitch: sampledShipPitch, roll: sampledShipRoll }
}

/** While the ship is grounded by a crash: the planet stops at once and the tilt eases level. */
function holdShipStill(step: number): void {
  shipTiltTarget = { pitch: 0, roll: 0 }
  const state = getGameState()
  const pitch = easeTilt(state.shipPitch, 0, step, SHIP_TILT_SMOOTH_SECONDS)
  const roll = easeTilt(state.shipRoll, 0, step, SHIP_TILT_SMOOTH_SECONDS)
  const velocity = state.planetAngularVelocity
  const stopped = velocity.x === 0 && velocity.y === 0 && velocity.z === 0
  if (stopped && pitch === state.shipPitch && roll === state.shipRoll) return
  applyShipMotion(pitch, roll, state.planetRotation, { x: 0, y: 0, z: 0 })
}

function ShipMotionServerSystem(dt: number): void {
  const step = Math.min(Math.max(dt, 0), SIMULATION_MAX_DELTA_SECONDS)
  if (isShipGrounded()) {
    holdShipStill(step)
    return
  }
  const state = getGameState()
  const targetSpeed = Math.min(normalizedShipSpeed(), speedFractionLimit(state.abductableOnShip))
  updateShipTiltTarget()
  const pitch = easeTilt(state.shipPitch, shipTiltTarget.pitch, step, SHIP_TILT_SMOOTH_SECONDS)
  const roll = easeTilt(state.shipRoll, shipTiltTarget.roll, step, SHIP_TILT_SMOOTH_SECONDS)
  const speed = smoothToward(syncedSpeedFraction(state.planetAngularVelocity), targetSpeed, step, SHIP_SPEED_SNAP)
  const angularVelocity = planetAngularVelocity(pitch, roll, speed)
  const planetRotation = integrateRotation(state.planetRotation, angularVelocity, step)
  const velocityUnchanged =
    angularVelocity.x === state.planetAngularVelocity.x &&
    angularVelocity.y === state.planetAngularVelocity.y &&
    angularVelocity.z === state.planetAngularVelocity.z

  // Same object means the planet did not spin. Skip the sync when the tilt and velocity are unchanged too.
  if (
    pitch === state.shipPitch &&
    roll === state.shipRoll &&
    planetRotation === state.planetRotation &&
    velocityUnchanged
  ) {
    return
  }

  applyShipMotion(pitch, roll, planetRotation, angularVelocity)
}

function findSceneBodies(): boolean {
  if (shipEntity !== null && planetEntity !== null) {
    if (Transform.getOrNull(shipEntity) && Transform.getOrNull(planetEntity)) return true
    shipEntity = null
    planetEntity = null
  }

  for (const [entity, name] of engine.getEntitiesWith(Name, Transform)) {
    if (name.value === EntityNames.Ship) shipEntity = entity
    else if (name.value === EntityNames.Planet) planetEntity = entity
  }
  return shipEntity !== null && planetEntity !== null
}

function applyRotation(entity: Entity, rotation: PlanetRotationSnapshot): void {
  const current = Transform.getOrNull(entity)
  if (!current) return
  const currentRotation = current.rotation
  if (
    currentRotation.x === rotation.x &&
    currentRotation.y === rotation.y &&
    currentRotation.z === rotation.z &&
    currentRotation.w === rotation.w
  ) {
    return
  }
  Transform.getMutable(entity).rotation = rotation
}

/**
 * Spin ahead with the synced angular velocity, then ease toward the synced orientation
 * so a late update does not step the planet.
 */
function smoothPlanetRotation(
  target: PlanetRotationSnapshot,
  angularVelocity: PlanetAngularVelocitySnapshot,
  dt: number
): PlanetRotationSnapshot {
  if (!displayedPlanetRotation || Quaternion.angle(displayedPlanetRotation, target) > PLANET_ROTATION_SNAP_DEGREES) {
    displayedPlanetRotation = { x: target.x, y: target.y, z: target.z, w: target.w }
    return displayedPlanetRotation
  }

  const step = Math.min(Math.max(dt, 0), SIMULATION_MAX_DELTA_SECONDS)
  const predicted = integrateRotation(displayedPlanetRotation, angularVelocity, step)
  const blend = 1 - Math.exp(-step / PLANET_ROTATION_BLEND_SECONDS)
  const smoothed = Quaternion.normalize(Quaternion.slerp(predicted, target, blend))
  displayedPlanetRotation = { x: smoothed.x, y: smoothed.y, z: smoothed.z, w: smoothed.w }
  return displayedPlanetRotation
}

/**
 * Ease the shown tilt toward the synced one. The server eases smoothly, but its updates reach
 * clients in uneven bursts, so applying them directly steps the deck, and the rim moves a lot
 * for a small angle.
 */
function smoothShipTilt(targetPitch: number, targetRoll: number, dt: number): { pitch: number; roll: number } {
  if (!displayedShipTilt) {
    displayedShipTilt = { pitch: targetPitch, roll: targetRoll }
    return displayedShipTilt
  }
  const step = Math.min(Math.max(dt, 0), SIMULATION_MAX_DELTA_SECONDS)
  const ease = (current: number, target: number): number =>
    easeTilt(current, target, step, SHIP_TILT_DISPLAY_BLEND_SECONDS)
  displayedShipTilt = {
    pitch: ease(displayedShipTilt.pitch, targetPitch),
    roll: ease(displayedShipTilt.roll, targetRoll)
  }
  return displayedShipTilt
}

function ShipMotionClientSystem(dt: number): void {
  if (!findSceneBodies() || shipEntity === null || planetEntity === null) return
  if (!hasBoundGameState()) {
    displayedPlanetRotation = null
    displayedShipTilt = null
    return
  }

  const state = getGameState()
  const tilt = smoothShipTilt(state.shipPitch, state.shipRoll, dt)
  applyRotation(shipEntity, shipTiltQuaternion(tilt.pitch, tilt.roll))
  applyRotation(planetEntity, smoothPlanetRotation(state.planetRotation, state.planetAngularVelocity, dt))
}

export function setupShipMotion(): void {
  shipEntity = null
  planetEntity = null
  displayedPlanetRotation = null
  displayedShipTilt = null
  sampledShipPitch = 0
  sampledShipRoll = 0
  shipTiltTarget = { pitch: 0, roll: 0 }
  if (isServer()) {
    engine.addSystem(ShipMotionServerSystem)
    return
  }
  engine.addSystem(ShipMotionClientSystem)
}
