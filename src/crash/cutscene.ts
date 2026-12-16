/**
 * Client-only crash cutscene. Starts on every client that sees the countdown hit zero, runs on the local
 * clock while the server holds the ship still, and ends with the player back on the ship, which the server
 * has moved back to its spawn point by then. Every time is in `constants.ts`; `CUTSCENE_TIMES`
 * adds the shot lengths up into when each event happens.
 *
 * 1. Aerial: the ship is hidden (scaled to nothing) and a wreck built from the ship's own models sits in
 *    the ground where the ship was, leaning toward the landmark, with rocks heaped where its rim goes into
 *    the ground (`spawnRubble`). The camera orbits it.
 * 2. Bunker: a lab inside the planet (`BUNKER_ORIGIN`). The player's real avatar waits, frozen, in a sealed
 *    cell under its floor; a copy of it (an AvatarShape dressed from the player's profile, plus the alien head)
 *    lies strapped to the table, since a real avatar cannot be laid down. A shot of the table, then a cut to
 *    the player's view of the surgical lamps (the copy steps out of the way) as the scientist cow walks in to
 *    the foot of the table, wheeling in an alien probe on a stand beside its head.
 * 3. The player is moved back to where they stood on the ship and can move again.
 *
 * When everyone has voted to skip (`CrashState.skipped`, see `index.ts`), it jumps straight to 3.
 *
 * The camera is taken with `setCameraOverride`, the screen's black comes from `cutsceneBlackness` (drawn by
 * `overlay.tsx`), and nothing is synced: each client plays its own copy.
 */
import {
  Animator,
  AvatarShape,
  ColliderLayer,
  engine,
  Entity,
  getWorldPosition,
  GltfContainer,
  InputModifier,
  LightSource,
  Material,
  MeshRenderer,
  removeEntityWithChildren,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { movePlayerTo } from '~system/RestrictedActions'
import { EntityNames } from '../../assets/scene/entity-names'
import { PLANET_SURFACE_RADIUS_METERS } from '../abduction/constants'
import { findNamed, findPlanet } from '../abduction/sceneLookup'
import { setCameraOverride } from '../camera'
import { CameraTransform, DEG_TO_RAD, lerp, lookAtTransform, orbitTransform, smoothstep } from '../camera/rig'
import {
  ALIEN_HEAD_MODEL_SRC,
  ALIEN_HEAD_OFFSET,
  ALIEN_HEAD_ROTATION,
  ALIEN_HEAD_SCALE,
  SANTA_HAT_MODEL_SRC
} from '../cosmetics/constants'
import { ACTIVITY_RECALL_HEIGHT_METERS } from '../player/constants'
import { playSfx } from '../sfx'
import { shownPropDirection } from '../planetProps'
import { IS_CHRISTMAS } from '../season'
import { SHIP_CENTER_X, SHIP_CENTER_Z, SIMULATION_MAX_DELTA_SECONDS } from '../ship/constants'
import { rotationWithUp, rotationWithUpFacing } from '../sphere/geometry'
import { shipPlanetDirection } from '../surfaceZones/geometry'
import {
  BUNKER_CELL_SPOT,
  BUNKER_MODEL,
  BUNKER_ORIGIN,
  BUNKER_RADIUS_METERS,
  BUNKER_ROOF_METERS,
  CRASH_FADE_OUT_SECONDS,
  CUTSCENE_AERIAL_ANGLE_DEGREES,
  CUTSCENE_AERIAL_DISTANCE_METERS,
  CUTSCENE_AERIAL_FADE_IN_SECONDS,
  CUTSCENE_AERIAL_FADE_OUT_SECONDS,
  CUTSCENE_AERIAL_FOCUS_TOWARD_LANDMARK,
  CUTSCENE_AERIAL_ORBIT_DEGREES,
  CUTSCENE_AERIAL_SECONDS,
  CUTSCENE_BETWEEN_SHOTS_SECONDS,
  CUTSCENE_COW_END,
  CUTSCENE_COW_ENTER_AFTER_SECONDS,
  CUTSCENE_COW_MODEL,
  CUTSCENE_COW_SCALE,
  CUTSCENE_COW_START,
  CUTSCENE_COW_WALK_CLIP_SPEED,
  CUTSCENE_COW_WALK_SECONDS,
  CUTSCENE_DOORWAY_SHADOW_CENTER,
  CUTSCENE_DOORWAY_SHADOW_SIZE,
  CUTSCENE_FILL_LIGHT_COLOR,
  CUTSCENE_FILL_LIGHT_INTENSITY,
  CUTSCENE_FILL_LIGHT_POSITION,
  CUTSCENE_GLANCE_AFTER_SECONDS,
  CUTSCENE_GLANCE_SECONDS,
  CUTSCENE_LAMP_LIGHT_COLOR,
  CUTSCENE_LAMP_LIGHT_INTENSITY,
  CUTSCENE_LAMP_LIGHT_POSITION,
  CUTSCENE_PATIENT_ALIEN_HEAD_HEIGHT_METERS,
  CUTSCENE_PATIENT_FEET,
  CUTSCENE_POV_EYE,
  CUTSCENE_POV_FADE_OUT_SECONDS,
  CUTSCENE_POV_PITCH_END_DEGREES,
  CUTSCENE_POV_PITCH_START_DEGREES,
  CUTSCENE_POV_SECONDS,
  CUTSCENE_POV_SWAY_DEGREES,
  CUTSCENE_PROBE_CART_END,
  CUTSCENE_PROBE_CART_MODEL,
  CUTSCENE_PROBED_SECONDS,
  CUTSCENE_ROCK_MAX_COUNT,
  CUTSCENE_ROCK_MAX_METERS,
  CUTSCENE_ROCK_MIN_METERS,
  CUTSCENE_ROCK_MODEL,
  CUTSCENE_ROCK_MODEL_SIZE_METERS,
  CUTSCENE_ROCK_SCATTER_METERS,
  CUTSCENE_ROCK_SPACING_METERS,
  CUTSCENE_SETUP_SECONDS,
  CUTSCENE_TABLE_CAMERA,
  CUTSCENE_TABLE_FADE_IN_SECONDS,
  CUTSCENE_TABLE_LOOK_AT,
  CUTSCENE_TABLE_PUSH_IN,
  CUTSCENE_TABLE_SECONDS,
  CUTSCENE_WRECK_HEIGHT_METERS,
  CUTSCENE_WRECK_MODELS,
  CUTSCENE_WRECK_RADIUS_METERS,
  CUTSCENE_WRECK_TILT_DEGREES
} from './constants'
import { isCutscenePlaying, setCutscenePlaying } from './cutsceneState'
import { getCrashState, type CrashPhase } from './state'

/** When each event happens, in seconds from the countdown hitting zero. Built from the shot lengths in constants.ts. */
export const CUTSCENE_TIMES = (() => {
  const setup = CRASH_FADE_OUT_SECONDS
  const aerialStart = setup + CUTSCENE_SETUP_SECONDS
  const aerialEnd = aerialStart + CUTSCENE_AERIAL_SECONDS
  const tableStart = aerialEnd + CUTSCENE_BETWEEN_SHOTS_SECONDS
  const povStart = tableStart + CUTSCENE_TABLE_SECONDS
  const povEnd = povStart + CUTSCENE_POV_SECONDS
  const cowEnter = povStart + CUTSCENE_COW_ENTER_AFTER_SECONDS
  const glanceStart = povStart + CUTSCENE_GLANCE_AFTER_SECONDS
  return {
    setup,
    aerialStart,
    aerialEnd,
    tableStart,
    povStart,
    cowEnter,
    cowArrive: cowEnter + CUTSCENE_COW_WALK_SECONDS,
    glanceStart,
    glanceEnd: glanceStart + CUTSCENE_GLANCE_SECONDS,
    povEnd,
    // The PROBED card holds on the black after the view from the table has faded out.
    probedStart: povEnd,
    end: povEnd + CUTSCENE_PROBED_SECONDS
  }
})()

const T = CUTSCENE_TIMES

/** Ship scale while hidden. Not zero, so nothing that reads its children divides by it. */
const HIDDEN_SHIP_SCALE = 0.001
/** Seconds between attempts to bring a player stranded in the bunker back to the ship. */
const RESCUE_RETRY_SECONDS = 2

let clock = 0
let lastPhase: CrashPhase = 'none'
let setupDone = false
let cowWalking = false
let probedPlayed = false
let rescueCooldown = 0
/** Where the player stood when the cutscene took them, scene-relative. */
let returnSpot: Vector3 | null = null
let shipScale: Vector3 | null = null
/** The aerial shot's orbit center, and its heading at mid-shot (radians, looking toward the landmark). */
let aerialFocus: Vector3 | null = null
let aerialHeading = 0
/** Everything spawned for the cutscene, removed at the end. */
let spawned: Entity[] = []
let cow: Entity | null = null
let probeCart: Entity | null = null
let patient: Entity | null = null

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

function inBunker(position: Vector3): boolean {
  return (
    Math.hypot(position.x - BUNKER_ORIGIN.x, position.z - BUNKER_ORIGIN.z) < BUNKER_RADIUS_METERS &&
    position.y < BUNKER_ORIGIN.y + BUNKER_ROOF_METERS
  )
}

/** A spot on the deck near the ship center, for a player with nowhere better to go back to. */
function shipDeckSpot(): Vector3 {
  const ship = findNamed(EntityNames.Ship)
  const y = ship === null ? 70 : getWorldPosition(engine, ship).y + ACTIVITY_RECALL_HEIGHT_METERS
  return Vector3.create(SHIP_CENTER_X, y, SHIP_CENTER_Z)
}

function bunkerPoint(local: Vector3): Vector3 {
  return Vector3.add(BUNKER_ORIGIN, local)
}

// MARK: Black and camera

/** 0 to 1 over `seconds` from `start`. Instant when `seconds` is 0. */
function rampIn(t: number, start: number, seconds: number): number {
  return seconds <= 0 ? (t >= start ? 1 : 0) : clamp01((t - start) / seconds)
}

/** 1 until `seconds` before `end`, then down to 0 at `end`. */
function rampOut(t: number, end: number, seconds: number): number {
  return seconds <= 0 ? (t < end ? 1 : 0) : clamp01((end - t) / seconds)
}

/** How black the screen is now, 0 to 1, or null when no cutscene is playing. */
export function cutsceneBlackness(): number | null {
  if (!isCutscenePlaying()) return null
  const t = clock
  if (t < T.setup) return CRASH_FADE_OUT_SECONDS <= 0 ? 1 : clamp01(t / CRASH_FADE_OUT_SECONDS)
  if (t >= T.aerialStart && t < T.aerialEnd) {
    const shown = Math.min(
      rampIn(t, T.aerialStart, CUTSCENE_AERIAL_FADE_IN_SECONDS),
      rampOut(t, T.aerialEnd, CUTSCENE_AERIAL_FADE_OUT_SECONDS)
    )
    return 1 - shown
  }
  if (t >= T.tableStart && t < T.povEnd) {
    const shown = Math.min(
      rampIn(t, T.tableStart, CUTSCENE_TABLE_FADE_IN_SECONDS),
      rampOut(t, T.povEnd, CUTSCENE_POV_FADE_OUT_SECONDS)
    )
    return 1 - shown
  }
  return 1
}

function aerialCamera(t: number): CameraTransform | null {
  if (aerialFocus === null) return null
  const progress = clamp01((t - T.aerialStart) / Math.max(CUTSCENE_AERIAL_SECONDS, 1e-6))
  return orbitTransform(aerialFocus, {
    heading: aerialHeading + (progress - 0.5) * CUTSCENE_AERIAL_ORBIT_DEGREES * DEG_TO_RAD,
    distance: CUTSCENE_AERIAL_DISTANCE_METERS,
    angle: CUTSCENE_AERIAL_ANGLE_DEGREES * DEG_TO_RAD
  })
}

function tableCamera(t: number): CameraTransform {
  const progress = smoothstep((t - T.tableStart) / Math.max(CUTSCENE_TABLE_SECONDS, 1e-6))
  const target = bunkerPoint(CUTSCENE_TABLE_LOOK_AT)
  const start = bunkerPoint(CUTSCENE_TABLE_CAMERA)
  return lookAtTransform(Vector3.lerp(start, target, CUTSCENE_TABLE_PUSH_IN * progress), target)
}

/** The view from the table toward the feet: up at the lamps, then down at the cow, with a slight breathing sway. */
function povCamera(t: number): CameraTransform {
  const glance = smoothstep((t - T.glanceStart) / Math.max(CUTSCENE_GLANCE_SECONDS, 1e-6))
  const sway = CUTSCENE_POV_SWAY_DEGREES * DEG_TO_RAD
  const pitch =
    lerp(CUTSCENE_POV_PITCH_START_DEGREES, CUTSCENE_POV_PITCH_END_DEGREES, glance) * DEG_TO_RAD + sway * Math.sin(t * 1.3)
  const yaw = sway * 0.6 * Math.sin(t * 0.9)
  const eye = bunkerPoint(CUTSCENE_POV_EYE)
  const look = Vector3.create(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  return lookAtTransform(eye, Vector3.add(eye, look))
}

/** Seconds the PROBED card has been on screen, or null while it is not showing. */
export function cutsceneProbedSeconds(): number | null {
  if (!isCutscenePlaying() || clock < T.probedStart || clock >= T.end) return null
  return clock - T.probedStart
}

/** The cutscene's camera now, or null to leave the view to the game (before the fade-out ends, and after the end). */
function cutsceneCamera(): CameraTransform | null {
  if (!isCutscenePlaying() || !setupDone) return null
  const t = clock
  if (t < T.tableStart) return aerialCamera(t)
  if (t < T.povStart) return tableCamera(t)
  if (t < T.end) return povCamera(t)
  return null
}

// MARK: Spawning

function addModel(parent: Entity | undefined, src: string, transform: Parameters<typeof Transform.create>[1]): Entity {
  const entity = engine.addEntity()
  Transform.create(entity, { ...transform, parent })
  GltfContainer.create(entity, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return entity
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

/**
 * Rocks along the arc where the wreck meets the ground, to hide the seam. Planet-local, with the wreck taken as
 * a flat disc of `CUTSCENE_WRECK_RADIUS_METERS` around `center` facing `normal`, and the planet as a sphere.
 * The disc's plane cuts the sphere in a circle; the part of that circle within the disc's radius of its center
 * is where the rim goes into the ground.
 */
function spawnRubble(planet: Entity, center: Vector3, normal: Vector3): void {
  const radius = PLANET_SURFACE_RADIUS_METERS
  // The plane is every p with p . normal = offset. It cuts the sphere in a circle around normal * offset.
  const offset = Vector3.dot(center, normal)
  if (Math.abs(offset) >= radius) return
  const circleRadius = Math.sqrt(radius * radius - offset * offset)
  const circleCenter = Vector3.scale(normal, offset)
  // u points from the circle's center toward the wreck's, v across, both in the plane.
  const toWreck = Vector3.subtract(center, circleCenter)
  const apart = Vector3.length(toWreck)
  if (apart < 1e-4) return
  const u = Vector3.scale(toWreck, 1 / apart)
  const v = Vector3.normalize(Vector3.cross(normal, u))
  // Points of the circle at angle a from u are sqrt(r^2 + D^2 - 2 r D cos a) from the wreck's center:
  // within the rim while cos a >= (r^2 + D^2 - R^2) / (2 r D).
  const rim = CUTSCENE_WRECK_RADIUS_METERS
  const cosLimit = (circleRadius * circleRadius + apart * apart - rim * rim) / (2 * circleRadius * apart)
  if (cosLimit > 1) return // The rim does not reach the ground.
  const halfAngle = Math.acos(Math.max(cosLimit, -1))
  const arcLength = 2 * halfAngle * circleRadius
  const count = Math.min(CUTSCENE_ROCK_MAX_COUNT, Math.max(2, Math.ceil(arcLength / CUTSCENE_ROCK_SPACING_METERS)))

  for (let i = 0; i < count; i++) {
    const angle = -halfAngle + (2 * halfAngle * (i + Math.random() * 0.6 + 0.2)) / count
    const onArc = Vector3.add(
      circleCenter,
      Vector3.add(Vector3.scale(u, circleRadius * Math.cos(angle)), Vector3.scale(v, circleRadius * Math.sin(angle)))
    )
    const up = Vector3.normalize(onArc)
    // Scatter to either side of the seam, along the ground.
    const across = Vector3.normalize(Vector3.cross(up, Vector3.cross(normal, up)))
    const sideways = Vector3.lengthSquared(across) > 1e-8 ? across : u
    const spot = Vector3.normalize(
      Vector3.add(up, Vector3.scale(sideways, randomBetween(-1, 1) * (CUTSCENE_ROCK_SCATTER_METERS / radius)))
    )
    const size = randomBetween(CUTSCENE_ROCK_MIN_METERS, CUTSCENE_ROCK_MAX_METERS)
    const scale = size / CUTSCENE_ROCK_MODEL_SIZE_METERS
    const rock = addModel(planet, CUTSCENE_ROCK_MODEL, {
      position: Vector3.scale(spot, radius - size * 0.25),
      rotation: Quaternion.multiply(
        rotationWithUp(spot),
        Quaternion.fromEulerDegrees(randomBetween(-20, 20), randomBetween(0, 360), randomBetween(-20, 20))
      ),
      scale: Vector3.create(scale, scale * randomBetween(0.6, 1), scale * randomBetween(0.8, 1.2))
    })
    spawned.push(rock)
  }
}

/**
 * The wreck: the ship's own models, set in the ground under where the ship hangs, leaning so its low edge
 * points at the landmark. Also aims the aerial shot.
 */
function spawnWreck(planet: Entity, ship: Entity): void {
  const planetRotation = Transform.get(planet).rotation
  const direction = shipPlanetDirection(planet, ship, planetRotation)
  if (direction === null) return
  const landmark = shownPropDirection(getCrashState().landmark)
  const upright = landmark === null ? rotationWithUp(direction) : rotationWithUpFacing(direction, landmark)
  const wreck = engine.addEntity()
  const center = Vector3.scale(direction, PLANET_SURFACE_RADIUS_METERS + CUTSCENE_WRECK_HEIGHT_METERS)
  // Positive pitch dips the model's front (+Z), which faces the landmark.
  const rotation = Quaternion.multiply(upright, Quaternion.fromEulerDegrees(CUTSCENE_WRECK_TILT_DEGREES, 0, 0))
  Transform.create(wreck, { parent: planet, position: center, rotation })
  for (const src of CUTSCENE_WRECK_MODELS) addModel(wreck, src, {})
  spawned.push(wreck)
  spawnRubble(planet, center, Vector3.rotate(Vector3.Up(), rotation))

  const planetPosition = getWorldPosition(engine, planet)
  const surfacePoint = (local: Vector3): Vector3 =>
    Vector3.add(planetPosition, Vector3.rotate(Vector3.scale(local, PLANET_SURFACE_RADIUS_METERS), planetRotation))
  const wreckWorld = surfacePoint(direction)
  if (landmark === null) {
    aerialFocus = wreckWorld
    aerialHeading = 0
    return
  }
  const landmarkWorld = surfacePoint(landmark)
  aerialFocus = Vector3.lerp(wreckWorld, landmarkWorld, CUTSCENE_AERIAL_FOCUS_TOWARD_LANDMARK)
  aerialHeading = Math.atan2(landmarkWorld.x - wreckWorld.x, landmarkWorld.z - wreckWorld.z)
}

/** A copy of the local player, lying face up on the table with the head toward -Z, wearing the alien head. */
function spawnPatient(): void {
  const player = getPlayer()
  const avatar = player?.avatar
  const copy = engine.addEntity()
  patient = copy
  Transform.create(copy, {
    position: bunkerPoint(CUTSCENE_PATIENT_FEET),
    // Standing it up +Y facing +Z, -90 about X lays it back: head toward -Z, face up.
    rotation: Quaternion.fromEulerDegrees(-90, 0, 0)
  })
  AvatarShape.create(copy, {
    id: 'crash-patient',
    name: '',
    bodyShape: avatar?.bodyShapeUrn,
    skinColor: avatar?.skinColor,
    hairColor: avatar?.hairColor,
    eyeColor: avatar?.eyesColor,
    wearables: player ? [...player.wearables] : [],
    emotes: []
  })
  const headPlacement = {
    position: Vector3.create(
      ALIEN_HEAD_OFFSET.x,
      CUTSCENE_PATIENT_ALIEN_HEAD_HEIGHT_METERS + ALIEN_HEAD_OFFSET.y,
      ALIEN_HEAD_OFFSET.z
    ),
    rotation: ALIEN_HEAD_ROTATION,
    scale: Vector3.create(ALIEN_HEAD_SCALE, ALIEN_HEAD_SCALE, ALIEN_HEAD_SCALE)
  }
  addModel(copy, ALIEN_HEAD_MODEL_SRC, headPlacement)
  // At Christmas the patient wears the players' Santa hat too.
  if (IS_CHRISTMAS) addModel(copy, SANTA_HAT_MODEL_SRC, headPlacement)
  spawned.push(copy)
}

/** For the view from the table: the copy moves down into the cell, out of sight, so the camera is not inside it. */
function movePatientOutOfShot(t: number): void {
  if (patient === null || t < T.povStart) return
  Transform.getMutable(patient).position = bunkerPoint(BUNKER_CELL_SPOT)
  patient = null
}

/** The probe cart's spot at a point of the cow's walk (0 to 1): it keeps its end offset from the cow throughout. */
function probeCartPoint(progress: number): Vector3 {
  const start = Vector3.add(CUTSCENE_PROBE_CART_END, Vector3.subtract(CUTSCENE_COW_START, CUTSCENE_COW_END))
  return bunkerPoint(Vector3.lerp(start, CUTSCENE_PROBE_CART_END, progress))
}

function spawnCow(): void {
  cow = addModel(undefined, CUTSCENE_COW_MODEL, {
    position: bunkerPoint(CUTSCENE_COW_START),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0),
    scale: Vector3.create(CUTSCENE_COW_SCALE, CUTSCENE_COW_SCALE, CUTSCENE_COW_SCALE)
  })
  Animator.create(cow, {
    states: [{ clip: 'Walk', playing: false, loop: true, speed: CUTSCENE_COW_WALK_CLIP_SPEED }]
  })
  cowWalking = false
  probeCart = addModel(undefined, CUTSCENE_PROBE_CART_MODEL, { position: probeCartPoint(0) })
  spawned.push(cow, probeCart)
}

/** Flat black behind the doorway's plastic strips, so the cow waiting in the corridor reads as in shadow. */
function spawnDoorwayShadow(): void {
  const shadow = engine.addEntity()
  Transform.create(shadow, { position: bunkerPoint(CUTSCENE_DOORWAY_SHADOW_CENTER), scale: CUTSCENE_DOORWAY_SHADOW_SIZE })
  MeshRenderer.setPlane(shadow)
  // Black and unlit-looking: no albedo, no shine, black emission, so the lamps do not pick it out.
  Material.setPbrMaterial(shadow, {
    albedoColor: Color4.Black(),
    emissiveColor: Color3.Black(),
    emissiveIntensity: 1,
    metallic: 0,
    roughness: 1,
    specularIntensity: 0,
    reflectivityColor: Color3.Black()
  })
  spawned.push(shadow)
}

function spawnLights(): void {
  const lamp = engine.addEntity()
  Transform.create(lamp, {
    position: bunkerPoint(CUTSCENE_LAMP_LIGHT_POSITION),
    // A spot shines along its +Z; this turns that straight down.
    rotation: Quaternion.fromEulerDegrees(90, 0, 0)
  })
  LightSource.create(lamp, {
    type: LightSource.Type.Spot({ innerAngle: 35, outerAngle: 70 }),
    color: CUTSCENE_LAMP_LIGHT_COLOR,
    intensity: CUTSCENE_LAMP_LIGHT_INTENSITY
  })
  const fill = engine.addEntity()
  Transform.create(fill, { position: bunkerPoint(CUTSCENE_FILL_LIGHT_POSITION) })
  LightSource.create(fill, {
    type: LightSource.Type.Point({}),
    color: CUTSCENE_FILL_LIGHT_COLOR,
    intensity: CUTSCENE_FILL_LIGHT_INTENSITY,
    range: 14
  })
  spawned.push(lamp, fill)
}

// MARK: Player

/** Moves the player into the bunker's sealed cell, frozen, and remembers where they stood. */
function takePlayer(): void {
  const me = Transform.getOrNull(engine.PlayerEntity)
  returnSpot = me !== null && !inBunker(me.position) ? Vector3.clone(me.position) : shipDeckSpot()
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
  void movePlayerTo({ newRelativePosition: bunkerPoint(BUNKER_CELL_SPOT) })
}

/** Puts the player back where they stood on the ship and lets them move again. */
function returnPlayer(): void {
  InputModifier.deleteFrom(engine.PlayerEntity)
  const spot = returnSpot ?? shipDeckSpot()
  void movePlayerTo({ newRelativePosition: Vector3.create(spot.x, spot.y + 0.3, spot.z) })
  returnSpot = null
}

/** Outside a cutscene nobody belongs in the bunker: a player still there (a lost teleport) goes back to the ship. */
function rescueFromBunker(dt: number): void {
  rescueCooldown = Math.max(0, rescueCooldown - dt)
  if (rescueCooldown > 0) return
  const me = Transform.getOrNull(engine.PlayerEntity)
  if (me === null || !inBunker(me.position)) return
  rescueCooldown = RESCUE_RETRY_SECONDS
  InputModifier.deleteFrom(engine.PlayerEntity)
  void movePlayerTo({ newRelativePosition: shipDeckSpot() })
}

// MARK: Timeline

function start(): void {
  clock = 0
  setupDone = false
  probedPlayed = false
  setCutscenePlaying(true)
}

/** At the end of the fade-out: the player goes to the bunker, the ship becomes a wreck, the bunker is dressed. */
function setUp(): void {
  setupDone = true
  const ship = findNamed(EntityNames.Ship)
  const planet = findPlanet()
  takePlayer()
  if (ship !== null && planet !== null) {
    spawnWreck(planet, ship)
    shipScale = Vector3.clone(Transform.get(ship).scale)
    Transform.getMutable(ship).scale = Vector3.create(HIDDEN_SHIP_SCALE, HIDDEN_SHIP_SCALE, HIDDEN_SHIP_SCALE)
  }
  spawnPatient()
  spawnCow()
  spawnDoorwayShadow()
  spawnLights()
}

function updateCow(t: number): void {
  if (cow === null || t < T.cowEnter) return
  const progress = clamp01((t - T.cowEnter) / Math.max(CUTSCENE_COW_WALK_SECONDS, 1e-6))
  Transform.getMutable(cow).position = Vector3.lerp(bunkerPoint(CUTSCENE_COW_START), bunkerPoint(CUTSCENE_COW_END), progress)
  if (probeCart !== null) Transform.getMutable(probeCart).position = probeCartPoint(progress)
  const walking = progress < 1
  if (walking === cowWalking) return
  cowWalking = walking
  if (walking) Animator.playSingleAnimation(cow, 'Walk', true)
  else {
    Animator.stopAllAnimations(cow, false)
    playSfx('cutsceneMoo')
  }
}

function finish(): void {
  const ship = findNamed(EntityNames.Ship)
  if (ship !== null && shipScale !== null) Transform.getMutable(ship).scale = shipScale
  shipScale = null
  for (const entity of spawned) removeEntityWithChildren(engine, entity)
  spawned = []
  cow = null
  probeCart = null
  patient = null
  aerialFocus = null
  if (setupDone) returnPlayer()
  setupDone = false
  setCutscenePlaying(false)
}

function CrashCutsceneSystem(rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), SIMULATION_MAX_DELTA_SECONDS)
  const phase = getCrashState().phase
  // Only straight out of the countdown: a player who joins mid-crash just sees black.
  if (!isCutscenePlaying() && phase === 'crash' && lastPhase === 'countdown') start()
  lastPhase = phase

  if (!isCutscenePlaying()) {
    rescueFromBunker(dt)
    return
  }
  if (getCrashState().skipped) {
    finish()
    return
  }
  clock += dt
  if (!setupDone && clock >= T.setup) setUp()
  updateCow(clock)
  movePatientOutOfShot(clock)
  if (!probedPlayed && clock >= T.probedStart) {
    probedPlayed = true
    playSfx('probed')
  }
  if (clock >= T.end) finish()
}

/** The bunker stays loaded the whole time, hidden inside the planet, so it is ready when the cutscene cuts to it. */
function spawnBunker(): void {
  const bunker = engine.addEntity()
  Transform.create(bunker, { position: BUNKER_ORIGIN })
  // Solid, so the players waiting in its cell stand on its floor.
  GltfContainer.create(bunker, { src: BUNKER_MODEL, visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS, invisibleMeshesCollisionMask: 0 })
}

export function setupCrashCutscene(): void {
  clock = 0
  lastPhase = 'none'
  setupDone = false
  cowWalking = false
  probedPlayed = false
  rescueCooldown = 0
  returnSpot = null
  shipScale = null
  aerialFocus = null
  spawned = []
  cow = null
  probeCart = null
  patient = null
  setCutscenePlaying(false)
  spawnBunker()
  setCameraOverride(cutsceneCamera)
  engine.addSystem(CrashCutsceneSystem)
}
