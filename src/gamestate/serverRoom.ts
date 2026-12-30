/**
 * The only server `room.onMessage` / `room.send`. Imported by the state
 * machine; other server modules notify through it, they do not import `room`.
 */
import { room } from '../networking/messages'

export type ServerInboxHandlers = {
  onRoundStart: (playerAddress: string) => void
  onRoundEnd: (playerAddress: string) => void
  onRoundReset: (playerAddress: string) => void
  onInitialState: (playerAddress: string) => void
  onProbe: (playerAddress: string, abductableId: number) => void
  onActivity: (playerAddress: string) => void
  onTutorialSeen: (playerAddress: string) => void
  onSkipCutscene: (playerAddress: string) => void
  onDebugCrash: (playerAddress: string) => void
  /** `playerAddress` is the transport-reported sender, so it can be trusted for the admin check. */
  onAdminForceGolden: (playerAddress: string, enabled: boolean) => void
  /** Like `onAdminForceGolden`: `playerAddress` is the transport-reported sender. */
  onAdminDoubleSamples: (playerAddress: string, enabled: boolean) => void
  /** Like `onAdminForceGolden`: `playerAddress` is the transport-reported sender. */
  onAdminExtraPlayers: (playerAddress: string, count: number) => void
}

export function notifyRoundStart(startedAt: number, to?: string): void {
  const payload = { startedAt }
  if (to) {
    room.send('notifyRoundStart', payload, { to: [to] })
    return
  }
  room.send('notifyRoundStart', payload)
}

export function notifyRoundEnd(endedAt: number, to?: string): void {
  const payload = { endedAt }
  if (to) {
    room.send('notifyRoundEnd', payload, { to: [to] })
    return
  }
  room.send('notifyRoundEnd', payload)
}

export function notifyActivityRecall(
  recalledAt: number,
  to: string,
  position: { x: number; y: number; z: number }
): void {
  room.send(
    'notifyActivityRecall',
    { recalledAt, x: position.x, y: position.y, z: position.z },
    { to: [to] }
  )
}

export function notifyProbed(probedAt: number): void {
  room.send('notifyProbed', { probedAt })
}

export type PlanetPropPayload = {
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

export function notifyPlanetProps(props: PlanetPropPayload[], to: string): void {
  room.send('notifyPlanetProps', { sentAt: Date.now(), props }, { to: [to] })
}

export function notifyTabloids(newsstandId: number): void {
  room.send('notifyTabloids', { sentAt: Date.now(), newsstandId })
}

/** Tells one player their probe claimed today's daily bonus. */
export function notifyDailyBonus(to: string, amount: number): void {
  room.send('notifyDailyBonus', { sentAt: Date.now(), amount }, { to: [to] })
}

export function notifyRoundReset(resetAt: number, to?: string): void {
  const payload = { resetAt }
  if (to) {
    room.send('notifyRoundReset', payload, { to: [to] })
    return
  }
  room.send('notifyRoundReset', payload)
}

export function setupServerInbox(handlers: ServerInboxHandlers): void {
  room.onMessage('requestRoundStart', (_data, context) => {
    if (!context) return
    handlers.onRoundStart(context.from)
  })

  room.onMessage('requestRoundEnd', (_data, context) => {
    if (!context) return
    handlers.onRoundEnd(context.from)
  })

  room.onMessage('requestRoundReset', (_data, context) => {
    if (!context) return
    handlers.onRoundReset(context.from)
  })

  room.onMessage('requestInitialState', (_data, context) => {
    if (!context) return
    handlers.onInitialState(context.from)
  })

  room.onMessage('requestProbe', (data, context) => {
    if (!context) return
    handlers.onProbe(context.from, data.abductableId)
  })

  room.onMessage('requestActivity', (_data, context) => {
    if (!context) return
    handlers.onActivity(context.from)
  })

  room.onMessage('requestTutorialSeen', (_data, context) => {
    if (!context) return
    handlers.onTutorialSeen(context.from)
  })

  room.onMessage('requestSkipCutscene', (_data, context) => {
    if (!context) return
    handlers.onSkipCutscene(context.from)
  })

  room.onMessage('requestDebugCrash', (_data, context) => {
    if (!context) return
    handlers.onDebugCrash(context.from)
  })

  room.onMessage('requestAdminForceGolden', (data, context) => {
    if (!context) return
    handlers.onAdminForceGolden(context.from, data.enabled === true)
  })

  room.onMessage('requestAdminDoubleSamples', (data, context) => {
    if (!context) return
    handlers.onAdminDoubleSamples(context.from, data.enabled === true)
  })

  room.onMessage('requestAdminExtraPlayers', (data, context) => {
    if (!context) return
    handlers.onAdminExtraPlayers(context.from, Number(data.count) || 0)
  })
}
