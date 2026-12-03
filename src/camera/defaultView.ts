/**
 * Estimate of where the Explorer's own camera (first/third person) is, so a scene shot can
 * start from and end on it. A scene cannot read the player's camera while a VirtualCamera is
 * bound, so while it is free this records the camera's offset from the avatar and its rotation;
 * while bound, the estimate is the avatar's live position plus that offset. Recording waits
 * until the Explorer's fixed blend back from a virtual camera has finished.
 */
import { engine, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  CAMERA_DEFAULT_VIEW_FALLBACK_BACK_METERS,
  CAMERA_DEFAULT_VIEW_FALLBACK_UP_METERS,
  CAMERA_DEFAULT_VIEW_SETTLE_SECONDS
} from './constants'
import { CameraTransform, lookAtTransform } from './rig'

/** Camera position minus avatar position, world axes. Null until first recorded. */
let offset: Vector3 | null = null
let rotation: Quaternion | null = null
/** Seconds the player's own camera has been in charge without interruption. */
let freeSeconds = 0

export function resetDefaultView(): void {
  offset = null
  rotation = null
  freeSeconds = 0
}

/**
 * Call once per frame. `cameraIsFree` is true when no VirtualCamera is bound, so
 * `engine.CameraEntity` is the player's own camera.
 */
export function trackDefaultView(dt: number, cameraIsFree: boolean): void {
  if (!cameraIsFree) {
    freeSeconds = 0
    return
  }
  freeSeconds += dt
  if (freeSeconds < CAMERA_DEFAULT_VIEW_SETTLE_SECONDS) return
  const camera = Transform.getOrNull(engine.CameraEntity)
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (camera === null || player === null) return
  offset = Vector3.subtract(camera.position, player.position)
  rotation = Quaternion.create(camera.rotation.x, camera.rotation.y, camera.rotation.z, camera.rotation.w)
}

/** Where the player's own camera is, or is expected to be. */
export function defaultViewTransform(): CameraTransform {
  const player = Transform.getOrNull(engine.PlayerEntity)
  const playerPosition = player === null ? Vector3.Zero() : player.position
  if (offset !== null && rotation !== null) {
    return { position: Vector3.add(playerPosition, offset), rotation }
  }
  // Never recorded (the player has not had the free camera yet): a plain third-person spot behind the avatar.
  const back = Vector3.rotate(Vector3.Backward(), player === null ? Quaternion.Identity() : player.rotation)
  const position = Vector3.add(
    playerPosition,
    Vector3.add(Vector3.scale(back, CAMERA_DEFAULT_VIEW_FALLBACK_BACK_METERS), Vector3.create(0, CAMERA_DEFAULT_VIEW_FALLBACK_UP_METERS, 0))
  )
  return lookAtTransform(position, Vector3.add(playerPosition, Vector3.create(0, 1, 0)))
}
