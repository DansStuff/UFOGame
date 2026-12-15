/**
 * Synced crash state. The server is the only writer. Clients read the phase to draw the
 * countdown and the fade, and the ship's motion reads `isShipGrounded` to hold it still.
 */
import { engine, Entity, Schemas } from '@dcl/sdk/ecs'
import { createServerSingleton, findSyncedSingleton } from '../gamestate/singleton'

const CRASH_STATE_SYNC_ID = 5

/**
 * - `none`: flying normally.
 * - `countdown`: inside a landmark's zone; `secondsLeft` counts down.
 * - `crash`: the countdown hit zero. The screen fades to black and the ship is held still.
 * - `landing`: the ship has just been moved; the screen stays black until it has synced.
 */
export type CrashPhase = 'none' | 'countdown' | 'crash' | 'landing'

export const CrashState = engine.defineComponent('crash:State', {
  phase: Schemas.String,
  /** Whole seconds left on the countdown. Written once a second while counting down. */
  secondsLeft: Schemas.Int,
  /** PlanetPropKind of the landmark the countdown is for. Empty when there is none. */
  landmark: Schemas.String,
  /** During `crash`: players in the scene who voted to skip the cutscene, and how many are in the scene. */
  skipVotes: Schemas.Int,
  skipNeeded: Schemas.Int,
  /** True once everyone voted: the server ended the crash early, and every client cuts its cutscene short. */
  skipped: Schemas.Boolean
})

export type CrashStateSnapshot = {
  phase: CrashPhase
  secondsLeft: number
  landmark: string
  skipVotes: number
  skipNeeded: number
  skipped: boolean
}

const IDLE: CrashStateSnapshot = { phase: 'none', secondsLeft: 0, landmark: '', skipVotes: 0, skipNeeded: 0, skipped: false }

let stateEntity: Entity | null = null

/** Server-only. */
export function createCrashState(): void {
  stateEntity = createServerSingleton(CrashState, { ...IDLE }, CRASH_STATE_SYNC_ID)
}

export function resetCrashState(): void {
  stateEntity = null
}

/** The current state, or idle on a client before the synced state arrives. */
export function getCrashState(): CrashStateSnapshot {
  stateEntity = findSyncedSingleton(CrashState, stateEntity)
  if (stateEntity === null) return IDLE
  const state = CrashState.get(stateEntity)
  return {
    phase: state.phase as CrashPhase,
    secondsLeft: state.secondsLeft,
    landmark: state.landmark,
    skipVotes: state.skipVotes,
    skipNeeded: state.skipNeeded,
    skipped: state.skipped
  }
}

/** Server-only. Writes only the fields that changed. */
export function writeCrashState(next: Partial<CrashStateSnapshot>): void {
  if (stateEntity === null) return
  const current = CrashState.get(stateEntity)
  const changed = (Object.keys(next) as Array<keyof CrashStateSnapshot>).some((key) => current[key] !== next[key])
  if (!changed) return
  Object.assign(CrashState.getMutable(stateEntity), next)
}

/** True from the moment the countdown hits zero until the ship has been moved and synced. The ship does not move. */
export function isShipGrounded(): boolean {
  const phase = getCrashState().phase
  return phase === 'crash' || phase === 'landing'
}
