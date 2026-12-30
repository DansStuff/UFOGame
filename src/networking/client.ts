/**
 * Client reactions to server notifies. Stale replays are ignored by timestamp.
 * The durable snapshot is GameState; these handlers are the edge triggers.
 */
import { isServer } from '@dcl/sdk/network'
import { catchUpFromGameState, hasBoundGameState, onGameStateCatchUp, type GameStateSnapshot } from '../gamestate'
import { playProbeReaction } from '../ship/probes'
import { room } from './messages'

/** Client-only reaction when the server accepts a probe. */
let onProbeAccepted: (() => void) | null = null

/** Registers the reaction for an accepted probe. The last registration wins. */
export function setOnProbeAccepted(handler: () => void): void {
  onProbeAccepted = handler
}

export type PlanetPropMessage = {
  id: number
  kind: string
  x: number
  y: number
  z: number
  /** Facing direction; zero for no set facing. */
  fx: number
  fy: number
  fz: number
}

/** Client-only reaction to the prop layout. */
let onPlanetProps: ((props: PlanetPropMessage[]) => void) | null = null

/** Registers the reaction to the prop layout. The last registration wins. */
export function setOnPlanetProps(handler: (props: PlanetPropMessage[]) => void): void {
  onPlanetProps = handler
}

/** Client-only reaction to flying over a newsstand. */
let onTabloids: ((newsstandId: number) => void) | null = null

/** Registers the reaction to flying over a newsstand. The last registration wins. */
export function setOnTabloids(handler: (newsstandId: number) => void): void {
  onTabloids = handler
}

/** Client-only reaction to this player's probe claiming the daily bonus. */
let onDailyBonus: ((amount: number) => void) | null = null

/** Registers the reaction to claiming the daily bonus. The last registration wins. */
export function setOnDailyBonus(handler: (amount: number) => void): void {
  onDailyBonus = handler
}

/** Asks the server to probe the cow with this id (a hit circle in the probe minigame). Ignored until the room is ready. */
export function requestProbe(abductableId: number): void {
  if (isServer() || !room.isReady()) return
  room.send('requestProbe', { requestedAt: Date.now(), abductableId })
}

/**
 * Tells the server this player finished the tutorial, for their save.
 * Returns false when the room cannot take the message yet, so the caller can retry.
 */
export function requestTutorialSeen(): boolean {
  if (isServer() || !room.isReady()) return false
  room.send('requestTutorialSeen', { requestedAt: Date.now() })
  return true
}

/**
 * Votes to skip the crash cutscene. Returns false when the room cannot take the message yet, so the caller can retry.
 */
export function requestSkipCutscene(): boolean {
  if (isServer() || !room.isReady()) return false
  room.send('requestSkipCutscene', { requestedAt: Date.now() })
  return true
}

/** Debug: asks the server to crash the ship now, wherever it is. The server ignores it unless `CRASH_DEBUG_ENABLED`. */
export function requestDebugCrash(): void {
  if (isServer() || !room.isReady()) return
  room.send('requestDebugCrash', { requestedAt: Date.now() })
}

/** Admin: asks the server to force every new cow golden, or stop. The server ignores anyone not in ADMIN_ADDRESSES. */
export function requestAdminForceGolden(enabled: boolean): void {
  if (isServer() || !room.isReady()) return
  room.send('requestAdminForceGolden', { requestedAt: Date.now(), enabled })
}

/** Admin: asks the server to double every probe's samples, or stop. The server ignores anyone not in ADMIN_ADDRESSES. */
export function requestAdminDoubleSamples(enabled: boolean): void {
  if (isServer() || !room.isReady()) return
  room.send('requestAdminDoubleSamples', { requestedAt: Date.now(), enabled })
}

/** Admin: asks the server to pretend `count` extra players are in the crew. The server ignores anyone not in ADMIN_ADDRESSES. */
export function requestAdminExtraPlayers(count: number): void {
  if (isServer() || !room.isReady()) return
  room.send('requestAdminExtraPlayers', { requestedAt: Date.now(), count })
}

/**
 * Tells the server this client had input during the last heartbeat window.
 * Returns false when the room cannot take the message yet, so the caller can retry.
 */
export function reportActivity(): boolean {
  if (isServer() || !room.isReady()) return false
  room.send('requestActivity', { reportedAt: Date.now() })
  return true
}

export function setupClientRoom(): void {
  if (isServer()) return

  let appliedStartedAt = 0
  let appliedEndedAt = 0
  let appliedResetAt = 0
  let appliedProbedAt = 0

  function noteSnapshot(state: GameStateSnapshot): void {
    if (state.phase === 'inRound' && state.startedAt > appliedStartedAt) {
      appliedStartedAt = state.startedAt
      console.log(`[CLIENT] Round started (${state.startedAt})`)
    }
    if (state.phase === 'roundEnded' && state.endedAt > appliedEndedAt) {
      appliedEndedAt = state.endedAt
      console.log(`[CLIENT] Round ended (${state.endedAt})`)
    }
  }

  onGameStateCatchUp(noteSnapshot)
  if (hasBoundGameState()) catchUpFromGameState()

  room.onMessage('notifyRoundStart', (data) => {
    if (data.startedAt <= appliedStartedAt) return
    appliedStartedAt = data.startedAt
    console.log(`[CLIENT] Round started (${data.startedAt})`)
  })

  room.onMessage('notifyRoundEnd', (data) => {
    if (data.endedAt <= appliedEndedAt) return
    appliedEndedAt = data.endedAt
    console.log(`[CLIENT] Round ended (${data.endedAt})`)
  })

  room.onMessage('notifyRoundReset', (data) => {
    if (data.resetAt <= appliedResetAt) return
    appliedResetAt = data.resetAt
    appliedStartedAt = 0
    appliedEndedAt = 0
    console.log(`[CLIENT] Round reset (${data.resetAt})`)
  })

  room.onMessage('notifyProbed', (data) => {
    if (data.probedAt <= appliedProbedAt) return
    appliedProbedAt = data.probedAt
    playProbeReaction()
    onProbeAccepted?.()
  })

  let appliedPlanetPropsAt = 0
  room.onMessage('notifyPlanetProps', (data) => {
    if (data.sentAt <= appliedPlanetPropsAt) return
    appliedPlanetPropsAt = data.sentAt
    onPlanetProps?.(data.props)
  })

  let appliedTabloidsAt = 0
  room.onMessage('notifyTabloids', (data) => {
    // Strictly older only: two newsstands can fire in the same millisecond.
    if (data.sentAt < appliedTabloidsAt) return
    appliedTabloidsAt = data.sentAt
    onTabloids?.(data.newsstandId)
  })

  let appliedDailyBonusAt = 0
  room.onMessage('notifyDailyBonus', (data) => {
    if (data.sentAt <= appliedDailyBonusAt) return
    appliedDailyBonusAt = data.sentAt
    onDailyBonus?.(data.amount)
  })

  let requestedInitialState = false
  const requestInitialState = () => {
    if (requestedInitialState) return
    requestedInitialState = true
    room.send('requestInitialState', { requestedAt: Date.now() })
  }

  const unsubscribe = room.onReady((ready) => {
    if (!ready) return
    requestInitialState()
    unsubscribe()
  })

  if (room.isReady()) {
    requestInitialState()
    unsubscribe()
  }
}
