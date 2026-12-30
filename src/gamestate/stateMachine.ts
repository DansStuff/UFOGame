/**
 * Server authority: legal transitions and the writes/notifies that follow.
 * `nextState` is pure and returns null for an illegal event, which drops the
 * request. Clients do not run this machine.
 */
import { isServer } from '@dcl/sdk/network'
import { noteActivity } from '../player/activity'
import { replaceAbductable } from '../abduction'
import { forceCrash, voteSkipCrash } from '../crash'
import { publishPlanetProps } from '../planetProps'
import { probeClaimRejection, resetProbeClaims } from '../probing/claims'
import { handleDoubleSamplesRequest, handleExtraPlayersRequest, handleForceGoldenRequest } from '../admin'
import { cowProbeSamplesFor, cowTypeAt } from '../abduction/models'
import { awardSamplesToCrew, claimDailyBonus, recordCowFound, recordProbe, recordTutorialSeen } from '../samples'
import {
  applyAbductableProbeTaken,
  applyRoundEnded,
  applyRoundReset,
  applyRoundStarted,
  getGameState,
  type GamePhase
} from './index'
import { notifyDailyBonus, notifyProbed, notifyRoundEnd, notifyRoundReset, notifyRoundStart, setupServerInbox } from './serverRoom'

export type GameEvent =
  | { type: 'ROUND_START' }
  | { type: 'ROUND_END' }
  | { type: 'ROUND_RESET' }
  | { type: 'PROBE'; abductableId: number }

let currentState: GamePhase = 'idle'

function nextState(state: GamePhase, event: GameEvent): GamePhase | null {
  // Probe does not change phase. It is legal in every phase.
  if (event.type === 'PROBE') return state

  switch (state) {
    case 'idle':
      if (event.type === 'ROUND_START') return 'inRound'
      return null
    case 'inRound':
      if (event.type === 'ROUND_END') return 'roundEnded'
      return null
    case 'roundEnded':
      if (event.type === 'ROUND_RESET') return 'idle'
      return null
  }
}

function applyTransition(from: GamePhase, to: GamePhase, event: GameEvent): void {
  console.log(`[STATE] ${from} → ${to} (${event.type})`)

  if (event.type === 'ROUND_START') {
    const startedAt = Date.now()
    applyRoundStarted(startedAt)
    notifyRoundStart(startedAt)
    return
  }

  if (event.type === 'ROUND_END') {
    const endedAt = Date.now()
    applyRoundEnded(endedAt)
    notifyRoundEnd(endedAt)
    return
  }

  if (event.type === 'ROUND_RESET') {
    applyRoundReset()
    notifyRoundReset(Date.now())
    return
  }

  if (event.type === 'PROBE') {
    notifyProbed(Date.now())
    const remaining = applyAbductableProbeTaken()
    const probed = getGameState()
    awardSamplesToCrew(cowProbeSamplesFor(probed.abductableModel, probed.abductableGolden))
    if (remaining > 0) return
    console.log(`[STATE] Abductable ${event.abductableId} has no samples left`)
    // Taking a cow's last sample is finding it: everyone in the scene gets its kind in their collection.
    const state = getGameState()
    recordCowFound(cowTypeAt(state.abductableModel).id, state.abductableGolden)
    replaceAbductable()
  }
}

export function processEvent(event: GameEvent): boolean {
  // A stale click names a cow that has already been replaced, or one with nothing left to extract.
  if (event.type === 'PROBE') {
    const state = getGameState()
    if (state.abductableId !== event.abductableId || state.abductableProbesLeft <= 0) {
      console.log(`[STATE] Ignored ${event.type} in ${currentState}`)
      return false
    }
  }

  const next = nextState(currentState, event)
  if (next === null) {
    console.log(`[STATE] Ignored ${event.type} in ${currentState}`)
    return false
  }

  const from = currentState
  currentState = next
  applyTransition(from, next, event)
  return true
}

function publishPhase(to: string): void {
  const state = getGameState()
  if (state.phase === 'inRound') {
    notifyRoundStart(state.startedAt, to)
    return
  }
  if (state.phase === 'roundEnded') {
    notifyRoundEnd(state.endedAt, to)
  }
}

export function setupStateMachine(): void {
  currentState = 'idle'
  resetProbeClaims()
  if (!isServer()) return

  setupServerInbox({
    onRoundStart: (from) => {
      if (processEvent({ type: 'ROUND_START' })) {
        console.log(`[SERVER] Round started by ${from}`)
      }
    },
    onRoundEnd: (from) => {
      if (processEvent({ type: 'ROUND_END' })) {
        console.log(`[SERVER] Round ended by ${from}`)
      }
    },
    onRoundReset: (from) => {
      if (processEvent({ type: 'ROUND_RESET' })) {
        console.log(`[SERVER] Round reset by ${from}`)
      }
    },
    onInitialState: (from) => {
      console.log(`[SERVER] Initial state requested by ${from}`)
      publishPhase(from)
      publishPlanetProps(from)
    },
    onProbe: (from, abductableId) => {
      const rejection = probeClaimRejection(from)
      if (rejection !== null) {
        console.log(`[SERVER] Ignored probe of cow ${abductableId} from ${from}: ${rejection}`)
        return
      }
      if (processEvent({ type: 'PROBE', abductableId })) {
        recordProbe(from)
        console.log(`[SERVER] Cow ${abductableId} probed by ${from}`)
        const bonus = claimDailyBonus(from)
        if (bonus > 0) notifyDailyBonus(from, bonus)
      }
    },
    onActivity: (from) => {
      noteActivity(from)
      console.log(`[SERVER] Activity reported by ${from}`)
    },
    onTutorialSeen: (from) => {
      recordTutorialSeen(from)
    },
    onSkipCutscene: (from) => {
      voteSkipCrash(from)
    },
    onDebugCrash: (from) => {
      const result = forceCrash()
      console.log(`[SERVER] Debug crash requested by ${from}: ${result}`)
    },
    onAdminForceGolden: (from, enabled) => {
      handleForceGoldenRequest(from, enabled)
    },
    onAdminDoubleSamples: (from, enabled) => {
      handleDoubleSamplesRequest(from, enabled)
    },
    onAdminExtraPlayers: (from, count) => {
      handleExtraPlayersRequest(from, count)
    }
  })
}
