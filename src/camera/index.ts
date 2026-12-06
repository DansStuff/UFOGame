/**
 * Client-only view of the saucer. One virtual camera, placed each frame by blending a
 * base view with the probe shot:
 * - Base view: the saucer camera (`gameplay.ts`, or `promo.ts` while `CAMERA_PROMO_MODE`),
 *   or, with the `defaultCameraControl` setting, an estimate of the Explorer's own camera
 *   (`defaultView.ts`).
 * - Probe shot (`probeShot.ts`): a close view of the cow and the probing contraption while
 *   this player is in the probe minigame (`src/probing/`). `probeBlend` eases toward 1 while it runs and toward 0 after;
 *   other domains read it with `getProbeShotBlend`.
 * A cutscene can take the view outright with `setCameraOverride` (the crash cutscene, `src/crash/`).
 * `intro.ts` is the opening fly-in, which lands on the saucer camera. `rig.ts` holds the
 * shared pose and transform math.
 *
 * The virtual camera is bound while the base is the saucer camera, or while the probe shot
 * has any weight. With the default camera as base it is bound only for the probe shot: it
 * binds standing exactly on the estimate of the player's camera, and releases once the blend
 * is back there, so the Explorer's own fixed hand-back blend has nothing to cover. Every
 * input is read fresh each frame, so a missed event or a late join cannot strand the view.
 */
import { engine, Entity, getWorldPosition, MainCamera, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { getSettings } from '../settings'
import { SIMULATION_MAX_DELTA_SECONDS } from '../ship/constants'
import {
  CAMERA_FOV_DEGREES,
  CAMERA_PROBE_BLEND_IN_SECONDS,
  CAMERA_PROBE_BLEND_OUT_SECONDS,
  CAMERA_PROMO_MODE
} from './constants'
import { defaultViewTransform, resetDefaultView, trackDefaultView } from './defaultView'
import { gameplayPose, resetGameplayCamera, updateGameplayCamera } from './gameplay'
import { isIntroActive, startIntro } from './intro'
import { aimProbeShotFrom, probeShotFocus, probeShotTransform, resetProbeShot } from './probeShot'
import { promoPose } from './promo'
import {
  blendTransforms,
  CameraPose,
  CameraTransform,
  findShip,
  poseTransform,
  resetShipLookup,
  smoothstep,
  writeCameraTransform
} from './rig'

/** A view that takes over the camera while it returns one (a cutscene), whatever the settings. */
let cameraOverride: (() => CameraTransform | null) | null = null

/** Hands the camera to `provider` for every frame it returns a placement. Null removes it. */
export function setCameraOverride(provider: (() => CameraTransform | null) | null): void {
  cameraOverride = provider
}

/** 0 to 1, linear in time. The camera uses it eased (`smoothstep`). */
let probeBlend = 0
let probeWanted = false

/** Weight of the probe shot in the view, 0 to 1, eased. Read-only for other domains. */
export function getProbeShotBlend(): number {
  return smoothstep(probeBlend)
}

/** True while the probe shot is wanted (blending in or held). */
export function isProbeShotActive(): boolean {
  return probeWanted
}

function easeProbeBlend(dt: number): void {
  const seconds = probeWanted ? CAMERA_PROBE_BLEND_IN_SECONDS : CAMERA_PROBE_BLEND_OUT_SECONDS
  const step = seconds <= 0 ? 1 : dt / seconds
  probeBlend = probeWanted ? Math.min(1, probeBlend + step) : Math.max(0, probeBlend - step)
}

/**
 * Binds `camera`, or clears the binding to hand the view to the player's own camera.
 * Clearing writes `undefined`, never 0, which the engine would treat as a dead camera.
 * Writes only on change: re-assigning the active camera is a no-op anyway.
 */
function bindMainCamera(camera: Entity | undefined): void {
  const current = MainCamera.getOrNull(engine.CameraEntity)
  if (current !== null && current.virtualCameraEntity === camera) return
  MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
}

export function setupCamera(): void {
  if (isServer()) return
  resetShipLookup()
  resetGameplayCamera()
  resetDefaultView()
  resetProbeShot()
  probeBlend = 0
  probeWanted = false

  const saucerPose: (shipPosition: Vector3) => CameraPose = CAMERA_PROMO_MODE ? promoPose : gameplayPose

  const camera = engine.addEntity()
  Transform.create(camera)
  VirtualCamera.create(camera, {
    fov: CAMERA_FOV_DEGREES,
    defaultTransition: {
      transitionMode: VirtualCamera.Transition.Time(0.5)
    }
  })

  startIntro(camera, saucerPose)
  bindMainCamera(getSettings().defaultCameraControl ? undefined : camera)

  engine.addSystem(function CameraSystem(rawDt: number) {
    const dt = Math.min(Math.max(rawDt, 0), SIMULATION_MAX_DELTA_SECONDS)
    const useDefaultCamera = getSettings().defaultCameraControl
    const ship = findShip()
    if (!CAMERA_PROMO_MODE) updateGameplayCamera(dt)

    // A cutscene owns the view outright, the default-camera setting included.
    const override = cameraOverride === null ? null : cameraOverride()
    if (override !== null) {
      writeCameraTransform(camera, override)
      bindMainCamera(camera)
      return
    }

    // The fly-in owns the transform until it lands; no probe shot during it.
    if (isIntroActive() || ship === null) {
      bindMainCamera(useDefaultCamera ? undefined : camera)
      trackDefaultView(dt, useDefaultCamera)
      return
    }

    const shipPosition = getWorldPosition(engine, ship)
    const base: CameraTransform = useDefaultCamera
      ? defaultViewTransform()
      : poseTransform(shipPosition, saucerPose(shipPosition))

    const focus = probeShotFocus()
    const wanted = focus !== null
    // Starting from rest: aim the shot from the side the view is on now. Mid blend-out the
    // old heading is kept, so a cow that dips and comes back does not swing the shot.
    if (wanted && probeBlend === 0 && focus !== null) aimProbeShotFrom(base, focus)
    probeWanted = wanted
    easeProbeBlend(dt)

    const shot = probeShotTransform()
    const weight = getProbeShotBlend()
    const view = shot === null || weight <= 0 ? base : blendTransforms(base, shot, weight)

    const bound = !useDefaultCamera || probeBlend > 0
    if (bound) {
      writeCameraTransform(camera, view)
      bindMainCamera(camera)
    } else {
      bindMainCamera(undefined)
    }
    trackDefaultView(dt, !bound)
  })
}
