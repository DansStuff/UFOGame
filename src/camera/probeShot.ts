/**
 * The probe shot: a close view of the cow and the probing contraption at the ship's center,
 * on while the probe sequence runs (`abduction/probeTarget.ts`). It looks from the side the
 * camera was already on when the shot started, so blending in does not swing around the ship.
 */
import { Vector3 } from '@dcl/sdk/math'
import { getProbeTarget } from '../abduction/probeTarget'
import {
  CAMERA_PROBE_ANGLE_OFF_HORIZONTAL_DEGREES,
  CAMERA_PROBE_COW_WEIGHT,
  CAMERA_PROBE_DISTANCE_METERS
} from './constants'
import { CameraTransform, DEG_TO_RAD, headingFrom, orbitTransform } from './rig'

/** Heading of the shot, fixed when it starts. */
let heading = 0
/** Last focus point, kept so the shot can finish blending out after the target is gone. */
let lastFocus: Vector3 | null = null

export function resetProbeShot(): void {
  heading = 0
  lastFocus = null
}

/** The point the shot looks at: between the probe arms and the cow, or null when no probe sequence is on. */
export function probeShotFocus(): Vector3 | null {
  const target = getProbeTarget()
  if (target === null) return null
  const focus = target.probes === null ? target.cow : Vector3.lerp(target.probes, target.cow, CAMERA_PROBE_COW_WEIGHT)
  lastFocus = focus
  return focus
}

/** Fixes the shot's heading on the side `from` is on. Call when the shot starts blending in. */
export function aimProbeShotFrom(from: CameraTransform, focus: Vector3): void {
  heading = headingFrom(focus, from.position)
}

/** Where the probe shot puts the camera, or null before it has ever had a focus. */
export function probeShotTransform(): CameraTransform | null {
  if (lastFocus === null) return null
  return orbitTransform(lastFocus, {
    heading,
    distance: CAMERA_PROBE_DISTANCE_METERS,
    angle: CAMERA_PROBE_ANGLE_OFF_HORIZONTAL_DEGREES * DEG_TO_RAD
  })
}
