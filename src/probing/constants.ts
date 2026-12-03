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
