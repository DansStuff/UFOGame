/**
 * Tunable values for per-player samples: the count each player keeps across visits,
 * and the goal that unlocks the wearable reward.
 */

/**
 * Samples needed to unlock the one wearable reward, the alien head. It is the game's only long-term goal, so it is
 * set to take real commitment. A player earns about 12.8 samples per cow solo, about half that again for each extra
 * player up to the 5-player luck cap (39.5 at 5) (tools/cow_rarity_sim), at about 8 cows per 10-minute session
 * (design/gdd.md), plus the daily bonus (40 to 200 a day):
 * - solo: about 234 cows, about 5 hours of play, or about 3 weeks of one 10-minute session a day;
 * - a steady crew of 5: about 76 cows, about 1.5 hours of play, or about 9 days of one session a day.
 */
export const SAMPLE_REWARD_GOAL = 3000

/**
 * Player Storage key holding a player's whole save, one JSON object:
 * - `samples`, `probes`: sample total and this player's own successful probes.
 * - `cows`: the kinds found, COW_TYPES `id` -> `{ golden: boolean }`, true once found golden. A kind not in it is not
 *   found yet.
 * - `daily`: `{ day, streak }`, the UTC day number (days since 1970-01-01) of the last daily bonus claim and the
 *   streak day it was; `day` is -1 before the first claim.
 * - `tutorialSeen`: true once the player has finished the tutorial.
 * - `rewardSent`: true once the Rewards service has assigned this player the wearable (`rewards/`).
 * A field that is missing or malformed reads as its starting value.
 */
export const SAVE_STORAGE_KEY = 'save'

// MARK: Daily bonus

/**
 * A player's first successful probe each UTC day (it resets at 00:00 UTC) gives them bonus samples (`daily.ts`):
 * DAILY_BONUS_FIRST on the first day of a streak, DAILY_BONUS_STEP more for each day in a row after, up to
 * DAILY_BONUS_MAX (40, 80, 120, 160, then 200 every day). Missing a day starts the streak over at DAILY_BONUS_FIRST.
 */
export const DAILY_BONUS_FIRST = 40
export const DAILY_BONUS_STEP = 40
export const DAILY_BONUS_MAX = 200
/**
 * TEMPORARY, for tuning the daily bonus animation: while true, every successful probe is told it claimed the daily
 * bonus (today's amount), and the save is left alone: no samples added, no streak or claim day written. Turn off
 * before release.
 */
export const DAILY_BONUS_ALWAYS_DEBUG = false

/** How often the server checks who is in the scene, to load joiners and save leavers. */
export const SAMPLES_ROSTER_POLL_SECONDS = 1
/** How often the server saves changed totals. Storage writes are capped, so never per sample. */
export const SAMPLES_FLUSH_SECONDS = 30
/**
 * Most player saves loading at once. Each load is 1 Storage read, and the server allows only 40 host calls in flight
 * (Storage included); a crowd joining together would go past it, and the reads over it fail and wait for a retry.
 * 5 keeps loads to 5 calls, leaving room for saves and everything else.
 */
export const SAMPLES_MAX_CONCURRENT_LOADS = 5
/** Wait before retrying a player whose save failed to load. */
export const SAMPLES_LOAD_RETRY_SECONDS = 10
