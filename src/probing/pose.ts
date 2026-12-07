/**
 * Client-only. When this player sends a probe, their avatar turns to the ship center (the
 * probe machine) and presses its button. Only the local player: each client poses its own.
 *
 * The turn is a `movePlayerTo` to the player's own position with an `avatarTarget`. On
 * desktop a scene-driven move cancels a full-body emote, so the emote starts once the turn
 * has finished (a short `duration` makes the move awaitable). Hits during a turn are ignored
 * here; the press from the turn already plays.
 */
import { engine, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { movePlayerTo, triggerEmote } from '~system/RestrictedActions'
import { SHIP_CENTER_X, SHIP_CENTER_Z } from '../ship/constants'
import {
  PROBE_PRESS_EMOTE,
  PROBE_TURN_ALREADY_FACING_DEGREES,
  PROBE_TURN_MIN_DISTANCE_METERS,
  PROBE_TURN_SECONDS
} from './constants'

let turning = false

function press(): void {
  void triggerEmote({ predefinedEmote: PROBE_PRESS_EMOTE })
}

/** True when the avatar already faces (dx, dz) within PROBE_TURN_ALREADY_FACING_DEGREES. */
function facing(rotation: { x: number; y: number; z: number; w: number }, dx: number, dz: number): boolean {
  const forward = Vector3.rotate(Vector3.Forward(), rotation)
  const length = Math.hypot(forward.x, forward.z) * Math.hypot(dx, dz)
  if (length === 0) return false
  const cos = (forward.x * dx + forward.z * dz) / length
  return cos >= Math.cos((PROBE_TURN_ALREADY_FACING_DEGREES * Math.PI) / 180)
}

/** Turns this player to the ship center, then plays the probe press. */
export function playProbePose(): void {
  if (turning) return
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (player === null) return
  const { position, rotation } = player
  const dx = SHIP_CENTER_X - position.x
  const dz = SHIP_CENTER_Z - position.z
  // On the center itself there is no direction to face; facing it already needs no turn.
  if (Math.hypot(dx, dz) < PROBE_TURN_MIN_DISTANCE_METERS || facing(rotation, dx, dz)) {
    press()
    return
  }
  turning = true
  movePlayerTo({
    newRelativePosition: Vector3.clone(position),
    avatarTarget: Vector3.create(SHIP_CENTER_X, position.y, SHIP_CENTER_Z),
    duration: PROBE_TURN_SECONDS
  }).then(
    () => {
      turning = false
      press()
    },
    () => {
      turning = false
    }
  )
}
