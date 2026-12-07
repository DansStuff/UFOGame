/**
 * Tunable values for per-player samples: the count each player keeps across visits,
 * and the reward tiers it unlocks.
 */

/**
 * Samples needed for each wearable reward tier, lowest first.
 * Placeholders until the wearable reward is designed.
 */
export const SAMPLE_REWARD_TIERS = [10, 30, 60]

/** Samples each player in the scene earns from one successful probe. */
export const SAMPLES_PER_PROBE = 1

/** Player Storage key holding a player's sample total (a JSON number). */
export const SAMPLES_STORAGE_KEY = 'samples'
/** Player Storage key holding a player's successful probe count (a JSON number). */
export const PROBES_STORAGE_KEY = 'probes'
/**
 * Player Storage key holding the cows a player has found: a JSON object from COW_TYPES `id` to
 * `{ golden: boolean }`, true once they have found that kind golden. A kind not in it is not found yet.
 */
export const COWS_STORAGE_KEY = 'cows'

/** How often the server checks who is in the scene, to load joiners and save leavers. */
export const SAMPLES_ROSTER_POLL_SECONDS = 1
/** How often the server saves changed totals. Storage writes are capped, so never per sample. */
export const SAMPLES_FLUSH_SECONDS = 30
/** Wait before retrying a player whose save failed to load. */
export const SAMPLES_LOAD_RETRY_SECONDS = 10
