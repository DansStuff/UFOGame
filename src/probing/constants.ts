/**
 * Tunable values for the probe minigame. For now it is only entered and left:
 * the probing itself is still to be designed.
 */

/**
 * Leaving takes stepping this many meters past the safe zone's edge (SHIP_TILT_SAFE_RADIUS).
 * Wide enough that the deck shifting under the player as the ship tilts (up to 15 degrees)
 * does not push them out, and standing on the edge does not flicker in and out.
 */
export const PROBE_MINIGAME_EXIT_MARGIN_METERS = 2

/** The player counts as on the deck while no more than this far below the ship origin. */
export const PROBE_MINIGAME_MAX_BELOW_SHIP_METERS = 2

// MARK: Claims (server)

/**
 * Extra room, in meters, on the server's distance check: the server's copy of a player's
 * position lags behind the client's.
 */
export const PROBE_CLAIM_POSITION_SLACK_METERS = 1

/**
 * Shortest time between one player's accepted claims. Circles appear about a second apart
 * and can overlap a little, so this only stops scripted spam.
 */
export const PROBE_CLAIM_MIN_INTERVAL_SECONDS = 0.25

// MARK: Targets (client)
// Circles to tap or click while in the minigame. Each hit claims a probe. Missing one costs
// nothing. Positions and timing are local to each client.

/** How long each circle stays up, in seconds. Its inner circle grows to fill it over this time. */
export const PROBE_TARGET_LIFETIME_SECONDS = 1

/** Average time between new circles, in seconds, and how far each gap may vary from it (0.2 is ±20%). */
export const PROBE_TARGET_INTERVAL_SECONDS = 1
export const PROBE_TARGET_INTERVAL_JITTER = 0.2

/** Wait before the first circle, so none appear while the camera zooms in: one circle's appearance. */
export const PROBE_TARGET_START_DELAY_SECONDS = PROBE_TARGET_LIFETIME_SECONDS

/** Circle centers land in the middle quarter of the screen on both axes, in percent, where the cow is. */
export const PROBE_TARGET_AREA_MIN_PERCENT = 37.5
export const PROBE_TARGET_AREA_MAX_PERCENT = 62.5

// MARK: Pose (client)

/**
 * Built-in emote this player plays on each probe they send: a press on a button in front,
 * the probe machine's. One-shot, so it does not need stopping.
 */
export const PROBE_PRESS_EMOTE = 'buttonFront'

/** Seconds the avatar takes to turn to the ship center before the press. */
export const PROBE_TURN_SECONDS = 0.2

/** Closer than this to the ship center there is no direction to face, so the press plays without a turn. */
export const PROBE_TURN_MIN_DISTANCE_METERS = 0.3

/** Already facing the ship center within this many degrees, the press plays without a turn. */
export const PROBE_TURN_ALREADY_FACING_DEGREES = 15
