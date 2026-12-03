/**
 * Shared camera placement. Every camera mode describes where it wants to be as a
 * `CameraPose` around the ship, and `poseTransform` turns that into a world transform.
 * Views that are not orbits of the ship (the probe shot, the estimate of the Explorer's
 * own camera) produce a `CameraTransform` directly; `blendTransforms` mixes any two.
 */
import { engine, Entity, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { EntityNames } from '../../assets/scene/entity-names'

/** A spot on a sphere around the ship origin, looking back at it. */
export type CameraPose = {
  /** Radians. 0 sits behind the ship looking toward +Z. */
  heading: number
  /** Meters from the ship origin. */
  distance: number
  /** Radians above level. */
  angle: number
}

export const DEG_TO_RAD = Math.PI / 180

let shipEntity: Entity | null = null

export function findShip(): Entity | null {
  if (shipEntity !== null && Transform.getOrNull(shipEntity)) return shipEntity
  shipEntity = engine.getEntityOrNullByName(EntityNames.Ship)
  return shipEntity
}

export function resetShipLookup(): void {
  shipEntity = null
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t
}

/** Smooth 0..1 ramp with zero speed at both ends. */
export function smoothstep(t: number): number {
  const x = Math.min(Math.max(t, 0), 1)
  return x * x * (3 - 2 * x)
}

/** A world-space camera placement. */
export type CameraTransform = {
  position: Vector3
  rotation: Quaternion
}

/** Camera at `position` looking at `target`, kept level (world up). */
export function lookAtTransform(position: Vector3, target: Vector3): CameraTransform {
  const toward = Vector3.subtract(target, position)
  const rotation =
    Vector3.lengthSquared(toward) < 1e-8
      ? Quaternion.Identity()
      : Quaternion.lookRotation(Vector3.normalize(toward), Vector3.Up())
  return { position, rotation }
}

/** `distance` meters from `target` toward `heading` (radians, 0 sits on -Z), `angle` radians above level, looking at it. */
export function orbitTransform(target: Vector3, pose: CameraPose): CameraTransform {
  const horizontal = pose.distance * Math.cos(pose.angle)
  const position = Vector3.create(
    target.x - Math.sin(pose.heading) * horizontal,
    target.y + pose.distance * Math.sin(pose.angle),
    target.z - Math.cos(pose.heading) * horizontal
  )
  return lookAtTransform(position, target)
}

/** Where a ship-orbit pose puts the camera: behind `pose.heading`, looking at the ship origin. */
export function poseTransform(shipPosition: Vector3, pose: CameraPose): CameraTransform {
  return orbitTransform(shipPosition, pose)
}

/** Mixes two placements: 0 is `from`, 1 is `to`. Position in a straight line, rotation by slerp. */
export function blendTransforms(from: CameraTransform, to: CameraTransform, t: number): CameraTransform {
  if (t <= 0) return from
  if (t >= 1) return to
  return {
    position: Vector3.lerp(from.position, to.position, t),
    rotation: Quaternion.slerp(from.rotation, to.rotation, t)
  }
}

/** Heading, in radians, of `position` seen from `target` on the ground plane (the inverse of `orbitTransform`). */
export function headingFrom(target: Vector3, position: Vector3): number {
  return Math.atan2(target.x - position.x, target.z - position.z)
}

export function writeCameraTransform(camera: Entity, placement: CameraTransform): void {
  const transform = Transform.getMutable(camera)
  transform.position = Vector3.clone(placement.position)
  transform.rotation = Quaternion.create(
    placement.rotation.x,
    placement.rotation.y,
    placement.rotation.z,
    placement.rotation.w
  )
}

/** Puts the camera behind `pose.heading`, `pose.distance` meters out and `pose.angle` above level, looking at the ship. */
export function placeCamera(camera: Entity, shipPosition: Vector3, pose: CameraPose): void {
  writeCameraTransform(camera, poseTransform(shipPosition, pose))
}
