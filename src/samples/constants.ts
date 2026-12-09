/**
 * Tunable values for per-player samples: the count each player keeps across visits,
 * and the reward tiers it unlocks.
 */

/**
 * Samples needed for each wearable reward tier, lowest first. A player earns about 12.8 samples per cow solo, about
 * half that again for each extra player up to the 5-player luck cap (39.5 at 5), then about 0.3x solo per player
 * (tools/cow_rarity_sim), at about 8 cows per 10-minute session (design/gdd.md):
 * 60 is about 5 cows, in the first session; 400 is a few short daily sessions solo (about 31 cows), fewer with
 * friends; 2000 is for grinders (about 156 cows, ~3 weeks of daily play solo) or a steady group (about 51 cows at 5).
 */
export const SAMPLE_REWARD_TIERS = [60, 400, 2000]

/** Player Storage key holding a player's sample total (a JSON number). */
export const SAMPLES_STORAGE_KEY = 'samples'
/** Player Storage key holding a player's successful probe count (a JSON number). */
export const PROBES_STORAGE_KEY = 'probes'
/**
 * Player Storage key holding the cows a player has found: a JSON object from COW_TYPES `id` to
 * `{ golden: boolean }`, true once they have found that kind golden. A kind not in it is not found yet.
 */
export const COWS_STORAGE_KEY = 'cows'

/**
 * Player Storage key holding a player's daily bonus record: a JSON object `{ day, streak }`, the UTC day number
 * (days since 1970-01-01) of their last claim and the streak day it was. Absent until their first claim.
 */
export const DAILY_STORAGE_KEY = 'daily'

/** Player Storage key holding `true` once a player has finished the tutorial. Absent until then. */
export const TUTORIAL_STORAGE_KEY = 'tutorial'

// MARK: Daily bonus

/**
 * A player's first successful probe each UTC day (it resets at 00:00 UTC) gives them bonus samples (`daily.ts`):
 * DAILY_BONUS_FIRST on the first day of a streak, DAILY_BONUS_STEP more for each day in a row after, up to
 * DAILY_BONUS_MAX (10, 20, 30, 40, then 50 every day). Missing a day starts the streak over at DAILY_BONUS_FIRST.
 */
export const DAILY_BONUS_FIRST = 10
export const DAILY_BONUS_STEP = 10
export const DAILY_BONUS_MAX = 50

/** How often the server checks who is in the scene, to load joiners and save leavers. */
export const SAMPLES_ROSTER_POLL_SECONDS = 1
/** How often the server saves changed totals. Storage writes are capped, so never per sample. */
export const SAMPLES_FLUSH_SECONDS = 30
/**
 * Most player saves loading at once. Each load is 4 Storage reads, and the server allows only 40 host calls in flight
 * (Storage included); a crowd joining together would go past it, and the reads over it fail and wait for a retry.
 * 5 keeps loads to 20 calls, leaving room for saves and everything else.
 */
export const SAMPLES_MAX_CONCURRENT_LOADS = 5
/** Wait before retrying a player whose save failed to load. */
export const SAMPLES_LOAD_RETRY_SECONDS = 10
