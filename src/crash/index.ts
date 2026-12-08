/**
 * Landmark crash. Flying into a landmark sign's zone (Roswell, Area 51, Kecksburg, Shag Harbour) starts a countdown on
 * every screen; leaving the zone cancels it. At zero the ship crashes: every screen fades to
 * black, the ship is held still, and it is moved (by turning the planet) to the point
 * opposite the cow. Then the screens fade back in.
 *
 * The server runs the timeline and writes the phase to the synced `CrashState` (`state.ts`).
 * Clients draw it (`overlay.tsx`) and play the crash cutscene (`cutscene.ts`) while the server holds the
 * ship for `CRASH_CUTSCENE_SECONDS`, the cutscene's length.
 */
import { engine, getWorldPosition } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import { hasPlacement, outwardDirection } from '../abduction/geometry'
import { findNamed, findPlanet } from '../abduction/sceneLookup'
import { applyShipMotion, getGameState } from '../gamestate'
import type { PlanetPropKind } from '../planetProps/constants'
import { landmarks } from '../planetProps/landmarks'
import { directionFromCenter, rotationBetween } from '../sphere/geometry'
import { shipPlanetDirection } from '../surfaceZones/geometry'
import { onSurfaceZoneEnter, onSurfaceZoneExit } from '../surfaceZones'
import {
  CRASH_COUNTDOWN_SECONDS,
  CRASH_DEBUG_COUNTDOWN_SECONDS,
  CRASH_DEBUG_ENABLED,
  CRASH_CUTSCENE_SECONDS,
  CRASH_FADE_OUT_SECONDS,
  CRASH_LANDING_SETTLE_SECONDS,
  CRASH_LANDMARKS
} from './constants'
import { setupCrashCutscene } from './cutscene'
import { setupCrashOverlay } from './overlay'
import { createCrashState, getCrashState, resetCrashState, writeCrashState } from './state'

/** Server-only. Landmark zones the ship is inside now, by zone id. */
const landmarkZonesInside = new Map<number, PlanetPropKind>()
/** Server-only. Server clock, ms, when the current phase ends. */
let phaseEndsAt = 0
/** Server-only. A debug countdown, which leaving the zones does not cancel. */
let forcedCountdown = false

/**
 * Server-only. Turns the planet so the point opposite the cow sits under the ship. Pre-multiplying
 * by the shortest turn keeps the rest of the planet's orientation, so the move is as small as it can be.
 */
function moveShipOppositeCow(): void {
  const ship = findNamed(EntityNames.Ship)
  const planet = findPlanet()
  const state = getGameState()
  if (ship === null || planet === null || !hasPlacement(state.abductableDirection)) {
    console.log('[SERVER] Crash: no ship, planet or cow, so the ship stays where it is')
    return
  }
  const shipWorld = directionFromCenter(getWorldPosition(engine, planet), getWorldPosition(engine, ship))
  if (shipWorld === null) return
  const targetLocal = Vector3.scale(outwardDirection(state.abductableDirection), -1)
  const targetWorld = Vector3.rotate(targetLocal, state.planetRotation)
  const rotation = Quaternion.normalize(
    Quaternion.multiply(rotationBetween(targetWorld, shipWorld), state.planetRotation)
  )
  applyShipMotion(0, 0, { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w }, { x: 0, y: 0, z: 0 })
}

function secondsLeft(now: number): number {
  return Math.max(0, Math.ceil((phaseEndsAt - now) / 1000))
}

function CrashServerSystem(): void {
  const now = Date.now()
  const { phase } = getCrashState()

  if (phase === 'none') {
    const first = landmarkZonesInside.values().next()
    if (first.done) return
    phaseEndsAt = now + CRASH_COUNTDOWN_SECONDS * 1000
    writeCrashState({ phase: 'countdown', secondsLeft: secondsLeft(now), landmark: first.value })
    console.log(`[SERVER] Crash countdown started near ${first.value}`)
    return
  }

  if (phase === 'countdown') {
    if (landmarkZonesInside.size === 0 && !forcedCountdown) {
      writeCrashState({ phase: 'none', secondsLeft: 0, landmark: '' })
      console.log('[SERVER] Crash countdown cancelled: the ship got away')
      return
    }
    if (now < phaseEndsAt) {
      writeCrashState({ secondsLeft: secondsLeft(now) })
      return
    }
    forcedCountdown = false
    phaseEndsAt = now + (CRASH_FADE_OUT_SECONDS + CRASH_CUTSCENE_SECONDS) * 1000
    writeCrashState({ phase: 'crash', secondsLeft: 0 })
    console.log('[SERVER] Crash!')
    return
  }

  if (now < phaseEndsAt) return

  if (phase === 'crash') {
    moveShipOppositeCow()
    phaseEndsAt = now + CRASH_LANDING_SETTLE_SECONDS * 1000
    writeCrashState({ phase: 'landing' })
    console.log('[SERVER] Crash: ship moved opposite the cow')
    return
  }

  // Landing settled. The zone exits have fired by now, so the countdown does not restart.
  writeCrashState({ phase: 'none', secondsLeft: 0, landmark: '' })
}

/** Server-only. The landmark kind nearest the point under the ship, so a debug crash still has one to lean toward. */
function nearestLandmark(): PlanetPropKind | '' {
  const ship = findNamed(EntityNames.Ship)
  const planet = findPlanet()
  const under =
    ship === null || planet === null ? null : shipPlanetDirection(planet, ship, getGameState().planetRotation)
  let best: PlanetPropKind | '' = ''
  let bestDot = -2
  for (const { kind, direction } of landmarks()) {
    if (!(kind in CRASH_LANDMARKS)) continue
    const dot = under === null ? -1 : Vector3.dot(under, direction)
    if (dot > bestDot) {
      bestDot = dot
      best = kind
    }
  }
  return best
}

/**
 * Server-only debug: starts a short countdown wherever the ship is, which leaving a zone does not cancel,
 * so the whole countdown, cutscene and respawn run. Returns what happened, for the log.
 */
export function forceCrash(): string {
  if (!CRASH_DEBUG_ENABLED) return 'ignored, CRASH_DEBUG_ENABLED is off'
  const now = Date.now()
  const { phase } = getCrashState()
  if (phase !== 'none' && phase !== 'countdown') return `ignored, already ${phase}`
  forcedCountdown = true
  phaseEndsAt = now + CRASH_DEBUG_COUNTDOWN_SECONDS * 1000
  const landmark = phase === 'countdown' ? getCrashState().landmark : nearestLandmark()
  writeCrashState({ phase: 'countdown', secondsLeft: secondsLeft(now), landmark })
  return `countdown of ${CRASH_DEBUG_COUNTDOWN_SECONDS} s started`
}

export function setupCrash(): void {
  resetCrashState()
  landmarkZonesInside.clear()
  phaseEndsAt = 0
  forcedCountdown = false

  if (!isServer()) {
    setupCrashOverlay()
    setupCrashCutscene()
    return
  }

  createCrashState()
  for (const kind of Object.keys(CRASH_LANDMARKS) as PlanetPropKind[]) {
    onSurfaceZoneEnter(kind, (zone) => landmarkZonesInside.set(zone.id, kind))
    onSurfaceZoneExit(kind, (zone) => landmarkZonesInside.delete(zone.id))
  }
  engine.addSystem(CrashServerSystem)
}
