/**
 * Client-only probe minigame. This player is in it after standing in the ship's safe zone
 * (the middle, where weight does not steer) while the cow levitates above the deck. They
 * leave by walking out of the safe zone, or when the cow is no longer aboard: replaced
 * after its last sample (a new spawn id, placed on the planet) or dropped by the beam.
 * The camera's probe shot follows `isInProbeMinigame`. Each client decides for its own
 * player; nothing is synced.
 *
 * The probing itself is not designed yet. `requestProbe` (networking/client.ts) and the
 * server's probe handling are kept for it.
 */
import { engine, getWorldPosition, Transform } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import { getCowAboard, type CowAboard } from '../abduction/cowAboard'
import { findNamed } from '../abduction/sceneLookup'
import { SHIP_CENTER_X, SHIP_CENTER_Z, SHIP_TILT_SAFE_RADIUS } from '../ship/constants'
import { PROBE_MINIGAME_EXIT_MARGIN_METERS, PROBE_MINIGAME_MAX_BELOW_SHIP_METERS } from './constants'

let active = false
/** Spawn id of the cow this player started probing. */
let activeCowId = 0

/** True while this player is in the probe minigame. */
export function isInProbeMinigame(): boolean {
  return active
}

/** The cow being probed, or null when not in the minigame. */
export function getProbedCow(): CowAboard | null {
  if (!active) return null
  const cow = getCowAboard()
  return cow !== null && cow.id === activeCowId ? cow : null
}

/**
 * True when this player stands within `radius` of the ship center, measured on the ground
 * plane like the steering safe zone (ship/motion.ts), and is on the deck rather than below it.
 */
function localPlayerWithin(radius: number): boolean {
  const player = Transform.getOrNull(engine.PlayerEntity)
  const ship = findNamed(EntityNames.Ship)
  if (player === null || ship === null) return false
  if (player.position.y < getWorldPosition(engine, ship).y - PROBE_MINIGAME_MAX_BELOW_SHIP_METERS) return false
  return Math.hypot(player.position.x - SHIP_CENTER_X, player.position.z - SHIP_CENTER_Z) <= radius
}

function enter(cow: CowAboard): void {
  active = true
  activeCowId = cow.id
  console.log(`[CLIENT] Probe minigame entered (cow ${cow.id})`)
}

function exit(reason: string): void {
  active = false
  console.log(`[CLIENT] Probe minigame left: ${reason}`)
}

function ProbeMinigameSystem(): void {
  const cow = getCowAboard()
  if (active) {
    if (cow === null || cow.id !== activeCowId) exit('the cow is no longer aboard')
    else if (!localPlayerWithin(SHIP_TILT_SAFE_RADIUS + PROBE_MINIGAME_EXIT_MARGIN_METERS)) exit('walked out of the safe zone')
    return
  }
  if (cow !== null && cow.aboveDeck && localPlayerWithin(SHIP_TILT_SAFE_RADIUS)) enter(cow)
}

export function setupProbing(): void {
  active = false
  activeCowId = 0
  if (isServer()) return
  engine.addSystem(ProbeMinigameSystem)
}
