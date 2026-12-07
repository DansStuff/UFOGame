/**
 * Admin controls for ADMIN_ADDRESSES wallets. The client shows the admin panel (ui/layers/admin.layer.tsx) only to
 * them; the server acts on an admin request only when the transport-reported sender is one of them, and logs and
 * drops any other. Switches live in the synced AdminState (`state.ts`), in server memory only, so a server restart
 * turns them off.
 */
import { isServer } from '@dcl/sdk/network'
import { getPlayer } from '@dcl/sdk/src/players'
import { ADMIN_ADDRESSES } from './constants'
import { createAdminState, readForceGolden, resetAdminState, writeForceGolden } from './state'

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

export function setupAdmin(): void {
  resetAdminState()
  if (isServer()) createAdminState()
}
