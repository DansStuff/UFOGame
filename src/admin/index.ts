/**
 * Admin controls for ADMIN_ADDRESSES wallets. The client shows the admin panel (ui/layers/admin.layer.tsx) only to
 * them; the server acts on an admin request only when the transport-reported sender is one of them, and logs and
 * drops any other. Switches live in the synced AdminState (`state.ts`), in server memory only, so a server restart
 * turns them off.
 */
import { isServer } from '@dcl/sdk/network'
import { getPlayer } from '@dcl/sdk/src/players'
import { ADMIN_ADDRESSES, ADMIN_DOUBLE_SAMPLES_MULTIPLIER, ADMIN_MAX_EXTRA_PLAYERS } from './constants'
import {
  createAdminState,
  readDoubleSamples,
  readExtraPlayers,
  readForceGolden,
  resetAdminState,
  writeDoubleSamples,
  writeExtraPlayers,
  writeForceGolden
} from './state'

export function isAdminAddress(address: string): boolean {
  return ADMIN_ADDRESSES.includes(address.toLowerCase())
}

/** Client: whether this player gets the admin panel. Display only; the server decides what is allowed. */
export function isLocalPlayerAdmin(): boolean {
  const address = getPlayer()?.userId
  return address !== undefined && isAdminAddress(address)
}

/** Whether every new cow is forced golden. */
export function isForceGolden(): boolean {
  return readForceGolden()
}

/** Server-only. A request to switch forced golden cows on or off, from `from` as the transport reports it. */
export function handleForceGoldenRequest(from: string, enabled: boolean): void {
  if (!isAdminAddress(from)) {
    console.log(`[SERVER] Rejected force golden request from non-admin ${from}`)
    return
  }
  writeForceGolden(enabled)
  console.log(`[SERVER] Force golden cows ${enabled ? 'on' : 'off'} by admin ${from}`)
}

/** Pretend players an admin has added to the crew count. */
export function getExtraPlayers(): number {
  return readExtraPlayers()
}

/** Server-only. A request to set the pretend player count, from `from` as the transport reports it. */
export function handleExtraPlayersRequest(from: string, count: number): void {
  if (!isAdminAddress(from)) {
    console.log(`[SERVER] Rejected extra players request from non-admin ${from}`)
    return
  }
  const clamped = Math.max(0, Math.min(ADMIN_MAX_EXTRA_PLAYERS, Math.round(count)))
  writeExtraPlayers(clamped)
  console.log(`[SERVER] Extra players set to ${clamped} by admin ${from}`)
}

/** Whether an admin has double samples on: everyone sees it, and the HUD shows the x2 button while it is. */
export function isDoubleSamples(): boolean {
  return readDoubleSamples()
}

/** What samples per probe are multiplied by now: ADMIN_DOUBLE_SAMPLES_MULTIPLIER with double samples on, else 1. */
export function adminSamplesMultiplier(): number {
  return readDoubleSamples() ? ADMIN_DOUBLE_SAMPLES_MULTIPLIER : 1
}

/** Server-only. A request to switch double samples on or off, from `from` as the transport reports it. */
export function handleDoubleSamplesRequest(from: string, enabled: boolean): void {
  if (!isAdminAddress(from)) {
    console.log(`[SERVER] Rejected double samples request from non-admin ${from}`)
    return
  }
  writeDoubleSamples(enabled)
  console.log(`[SERVER] Double samples ${enabled ? 'on' : 'off'} by admin ${from}`)
}

export function setupAdmin(): void {
  resetAdminState()
  if (isServer()) createAdminState()
}
