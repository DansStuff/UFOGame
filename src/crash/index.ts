/**
 * Landmark crash. Flying into a landmark sign's zone (Roswell, Area 51, Kecksburg, Shag Harbour) starts a countdown on
 * every screen; leaving the zone cancels it. At zero the ship crashes: every screen fades to
 * black, the ship is held still, and it is moved (by turning the planet) back to its spawn
 * point, the same spot and heading every time (`ship/spawn.ts`), and any cargo on the deck is cleared off.
 * A cow riding the ship is lost: a new one spawns the way it always does (`replaceAbductable`). A cow on the
 * planet stays where it is. Then
 * the screens fade back in.
 *
 * The server runs the timeline and writes the phase to the synced `CrashState` (`state.ts`).
 * Clients draw it (`overlay.tsx`) and play the crash cutscene (`cutscene.ts`) while the server holds the
 * ship for `CRASH_CUTSCENE_SECONDS`, the cutscene's length.
 *
 * Skipping: a client playing the cutscene shows a Skip button (`overlay.tsx`), which sends `requestSkipCutscene`
 * (`voteSkipCrash`). The crew who must agree are the players in the scene when the countdown hit zero, less any who
 * have left since (`skipVotes` of `skipNeeded`); once they all have voted the server ends the crash at once, exactly
 * as when the time runs out, with `skipped` set, and every client cuts its cutscene short and puts its player back
 * on the deck. A late joiner is not waited for: it sees only black, has no cutscene to skip, and its vote is not
 * needed. A client that is in the crew but not playing the cutscene (still loading when the countdown hit zero)
 * votes on its own, so it never holds the others up.
 */
import { engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isServer } from '@dcl/sdk/network'
import { EntityNames } from '../../assets/scene/entity-names'
import { findNamed, findPlanet } from '../abduction/sceneLookup'
import { getGameState } from '../gamestate'
import type { PlanetPropKind } from '../planetProps/constants'
import { landmarks } from '../planetProps/landmarks'
import { replaceAbductable } from '../abduction/lift'
import { clearCargo } from '../cargo'
import { moveShipToSpawn } from '../ship/spawn'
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
import { recordCrash } from '../samples'

/** Server-only. Landmark zones the ship is inside now, by zone id. */
const landmarkZonesInside = new Map<number, PlanetPropKind>()
/** Server-only. Server clock, ms, when the current phase ends. */
let phaseEndsAt = 0
/** Server-only. A debug countdown, which leaving the zones does not cancel. */
let forcedCountdown = false
/** Server-only. Lower-cased addresses that voted to skip this crash's cutscene. */
const skipVoters = new Set<string>()
/** Server-only. Lower-cased addresses of the players in the scene when the countdown hit zero: who must vote to skip. */
const crashCrew = new Set<string>()

/** Server-only. Lower-cased addresses of the players in the scene now. */
function playersInScene(): Set<string> {
  const players = new Set<string>()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) players.add(identity.address.toLowerCase())
  return players
}

/**
 * Server-only. Counts the skip votes of the crash's crew still in the scene; true once every one of them has voted.
 * Players who joined after the countdown hit zero are left out, so nobody waits on someone still loading in.
 */
function everyoneSkipped(): boolean {
  const players = playersInScene()
  let needed = 0
  let votes = 0
  for (const address of crashCrew) {
    if (!players.has(address)) continue
    needed++
    if (skipVoters.has(address)) votes++
  }
  writeCrashState({ skipVotes: votes, skipNeeded: needed })
  return needed > 0 && votes >= needed
}

/** Server-only. A player votes to skip the crash cutscene. Ignored outside the crash. */
export function voteSkipCrash(playerAddress: string): void {
  if (getCrashState().phase !== 'crash') return
  const address = playerAddress.toLowerCase()
  if (skipVoters.has(address)) return
  skipVoters.add(address)
  console.log(`[SERVER] ${address} voted to skip the crash cutscene`)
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
    skipVoters.clear()
    writeCrashState({
      phase: 'countdown',
      secondsLeft: secondsLeft(now),
      landmark: first.value,
      skipVotes: 0,
      skipNeeded: 0,
      skipped: false
    })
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
    crashCrew.clear()
    for (const address of playersInScene()) crashCrew.add(address)
    phaseEndsAt = now + (CRASH_FADE_OUT_SECONDS + CRASH_CUTSCENE_SECONDS) * 1000
    writeCrashState({ phase: 'crash', secondsLeft: 0 })
    recordCrash()
    console.log('[SERVER] Crash!')
    return
  }

  const skipped = phase === 'crash' && everyoneSkipped()
  if (now < phaseEndsAt && !skipped) return

  if (phase === 'crash') {
    moveShipToSpawn()
    clearCargo()
    const cowLost = getGameState().abductableOnShip
    // After the move, so the new cow is placed clear of the spawn point the ship now sits on.
    if (cowLost) replaceAbductable()
    phaseEndsAt = now + CRASH_LANDING_SETTLE_SECONDS * 1000
    writeCrashState({ phase: 'landing', skipped })
    console.log(
      `[SERVER] Crash${skipped ? ' (cutscene skipped)' : ''}: ship moved back to its spawn point, deck cleared${cowLost ? ', carried cow lost and replaced' : ''}`
    )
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
  skipVoters.clear()
  writeCrashState({ phase: 'countdown', secondsLeft: secondsLeft(now), landmark, skipVotes: 0, skipNeeded: 0, skipped: false })
  return `countdown of ${CRASH_DEBUG_COUNTDOWN_SECONDS} s started`
}

export function setupCrash(): void {
  resetCrashState()
  landmarkZonesInside.clear()
  phaseEndsAt = 0
  forcedCountdown = false
  skipVoters.clear()
  crashCrew.clear()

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
