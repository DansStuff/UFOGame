/**
 * Client-only probe minigame. This player is in it after standing in the ship's safe zone
 * (the middle, where weight does not steer) while the cow levitates above the deck. They
 * leave by walking out of the safe zone, or when the cow is no longer aboard: replaced
 * after its last sample (a new spawn id, placed on the planet) or dropped by the beam.
 * The camera's probe shot follows `isInProbeMinigame`. Each client decides for its own
 * player; nothing is synced.
 *
 * While in it, circles appear in the middle of the screen (`targets.ts`, drawn by
 * `ui/layers/probeTargets.layer.tsx`). Hitting one sends `requestProbe` for the cow, which
 * the server checks (`claims.ts`) before taking a sample, and turns this player to the ship
 * center to cheer (`pose.ts`). Missing one costs nothing.
 * On desktop the cursor is kept free while in it so the circles can be clicked.
 */
import { engine, getWorldPosition, PointerLock, Transform } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { isMobile } from '@dcl/sdk/platform'
import { EntityNames } from '../../assets/scene/entity-names'
import { getCowAboard, type CowAboard } from '../abduction/cowAboard'
import { cowProbeSamplesFor } from '../abduction/models'
import { getGameState } from '../gamestate'
import { findNamed } from '../abduction/sceneLookup'
import { requestProbe } from '../networking/client'
import { playProbePose } from './pose'
import { playSfx } from '../sfx'
import { SHIP_CENTER_X, SHIP_CENTER_Z, SHIP_TILT_SAFE_RADIUS } from '../ship/constants'
import { PROBE_MINIGAME_EXIT_MARGIN_METERS, PROBE_MINIGAME_MAX_BELOW_SHIP_METERS } from './constants'
import { setupGuideBeam } from './guideBeam'
import { startProbeTargets, stopProbeTargets, takeProbeTarget, updateProbeTargets, type ProbeTarget } from './targets'

export { getProbeTargets, probeTargetProgress, type ProbeTarget } from './targets'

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

/**
 * Frees the cursor on desktop so the circles can be clicked. Mobile has no cursor.
 * Called every frame in the minigame, not only on entry: a click that misses the circles
 * lands on the world and locks the cursor again. Writes only when it is locked.
 */
function releaseCursor(): void {
  if (isMobile()) return
  const lock = PointerLock.getMutableOrNull(engine.CameraEntity)
  if (lock === null) PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: false })
  else if (lock.isPointerLocked) lock.isPointerLocked = false
}

function enter(cow: CowAboard): void {
  active = true
  activeCowId = cow.id
  releaseCursor()
  startProbeTargets()
  console.log(`[CLIENT] Probe minigame entered (cow ${cow.id})`)
}

function exit(reason: string): void {
  active = false
  stopProbeTargets()
  console.log(`[CLIENT] Probe minigame left: ${reason}`)
}

type ProbeTargetHitListener = (target: ProbeTarget, samples: number, golden: boolean) => void
const hitListeners: ProbeTargetHitListener[] = []

/**
 * Calls `listener` each time this player hits a circle, with the circle, the samples the
 * probe is worth and whether the cow is golden. Fired on the hit, before the server confirms it (it rarely refuses one).
 */
export function onProbeTargetHit(listener: ProbeTargetHitListener): void {
  hitListeners.push(listener)
}

/** Called by the UI when this player hits a circle. Claims a probe on the cow being probed. */
export function hitProbeTarget(id: number): void {
  if (!active) return
  const target = takeProbeTarget(id)
  if (target === null) return
  playSfx('uiClick')
  requestProbe(activeCowId)
  playProbePose()
  // The same count the server awards for this probe (`cowProbeSamplesFor`): golden cows and admin double samples included.
  const { abductableModel, abductableGolden } = getGameState()
  const samples = cowProbeSamplesFor(abductableModel, abductableGolden)
  for (const listener of hitListeners) listener(target, samples, abductableGolden)
}

function ProbeMinigameSystem(dt: number): void {
  const cow = getCowAboard()
  if (active) {
    if (cow === null || cow.id !== activeCowId) exit('the cow is no longer aboard')
    else if (!localPlayerWithin(SHIP_TILT_SAFE_RADIUS + PROBE_MINIGAME_EXIT_MARGIN_METERS)) exit('walked out of the safe zone')
    else {
      releaseCursor()
      updateProbeTargets(dt)
    }
    return
  }
  if (cow !== null && cow.aboveDeck && localPlayerWithin(SHIP_TILT_SAFE_RADIUS)) enter(cow)
}

export function setupProbing(): void {
  active = false
  activeCowId = 0
  stopProbeTargets()
  if (isServer()) return
  engine.addSystem(ProbeMinigameSystem)
  setupGuideBeam()
}
