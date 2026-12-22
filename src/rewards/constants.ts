/** Tunable values for sending the wearable reward through the Decentraland Rewards service. */

/** Rewards API endpoint that assigns one item from a dispenser to a beneficiary address. */
export const REWARDS_API_URL = 'https://rewards.decentraland.org/api/rewards'

/**
 * Server environment variable holding the dispenser key (Rewards dApp: the campaign's dispenser, Copy key).
 * Secret: set it with `npx sdk-commands storage env set REWARDS_DISPENSER_KEY --value <key>`, or in `.env` for a
 * local preview, never in code. While it is unset no reward is sent, and earners are retried later.
 */
export const REWARDS_DISPENSER_KEY_ENV = 'REWARDS_DISPENSER_KEY'

/** Seconds before a failed or skipped claim (API error, key not set) is tried again for the same player. */
export const REWARD_RETRY_SECONDS = 300
