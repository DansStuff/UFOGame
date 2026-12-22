/**
 * Server-only. Sends the wearable reward through the Decentraland Rewards service: one POST with the dispenser key
 * (from the REWARDS_DISPENSER_KEY_ENV server variable, so it never reaches a client) and the player's address.
 * Who earns it and whether it was already sent is decided by `samples/` (the save's `rewardSent`); the dispenser's
 * "Assign Only 1 Reward" flag is the backstop against sending twice.
 */
import { EnvVar } from '@dcl/sdk/server'
import { REWARDS_API_URL, REWARDS_DISPENSER_KEY_ENV } from './constants'

let warnedMissingKey = false

/** Asks the Rewards service to send the wearable to `address`. Resolves true once it is assigned. Never throws. */
export async function sendWearableReward(address: string): Promise<boolean> {
  try {
    const key = await EnvVar.get(REWARDS_DISPENSER_KEY_ENV)
    if (key === '') {
      if (!warnedMissingKey) console.log(`[SERVER] ${REWARDS_DISPENSER_KEY_ENV} is not set; wearable rewards wait`)
      warnedMissingKey = true
      return false
    }
    warnedMissingKey = false
    const response = await fetch(REWARDS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign_key: key, beneficiary: address })
    })
    const text = await response.text()
    let body: { ok?: unknown; data?: unknown } | null = null
    try {
      body = JSON.parse(text) as { ok?: unknown; data?: unknown }
    } catch {
      body = null
    }
    // The service answers a dispenser with no stock left with ok true and an empty data list: nothing was assigned.
    const assigned = body !== null && body.ok === true && Array.isArray(body.data) && body.data.length > 0
    if (response.ok && assigned) {
      console.log(`[SERVER] Wearable reward assigned to ${address}: ${text}`)
      return true
    }
    console.error(`[SERVER] Wearable reward for ${address} refused (HTTP ${response.status}): ${text}`)
    return false
  } catch (error) {
    console.error(`[SERVER] Wearable reward request for ${address} failed`, error)
    return false
  }
}
