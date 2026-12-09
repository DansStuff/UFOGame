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

// MARK: Guide beam (client)

/**
 * Guide beam: a strip of chevrons on the deck from the player's waist to the nearest point on the safe zone's edge
 * (SHIP_TILT_SAFE_RADIUS), shown while the cow can be probed and this player is on the deck outside the safe zone.
 * Ported from GiantMonsterGame's ring guide (itself the VirtualSpace project's tutorial beam): one plane stretched
 * every frame, its texture repeated along it so the chevrons keep their size.
 */
export const GUIDE_BEAM_TEXTURE = 'assets/images/guide_beam.png'
/** Ship-local meters above the player's feet where the beam starts. */
export const GUIDE_BEAM_WAIST_HEIGHT = 0.5
/** Ship-local meters above the deck where the beam ends, on the safe zone's edge. */
export const GUIDE_BEAM_TARGET_HEIGHT = 0.15
/** Width of the beam plane, in meters. */
export const GUIDE_BEAM_WIDTH = 0.9
/**
 * One tile of the texture along the beam, in meters: the texture is twice as tall as it is wide (one chevron per tile;
 * cropped from GiantMonsterGame's 1:4 texture so the chevrons come twice as often without being squashed).
 */
export const GUIDE_BEAM_TILE_LENGTH = GUIDE_BEAM_WIDTH * 2
export const GUIDE_BEAM_EMISSIVE_COLOR = { r: 1, g: 1, b: 0 }
export const GUIDE_BEAM_EMISSIVE_INTENSITY = 1
/** The player counts as aboard while their feet are within these ship-local heights of the deck. */
export const GUIDE_BEAM_MIN_LOCAL_Y = -PROBE_MINIGAME_MAX_BELOW_SHIP_METERS
export const GUIDE_BEAM_MAX_LOCAL_Y = 10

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
 * Built-in emote this player plays on each probe they send: a "hurrah!" with both hands
 * thrown in the air. One-shot, so it does not need stopping.
 */
export const PROBE_CHEER_EMOTE = 'handsair'

/** Seconds the avatar takes to turn to the ship center before the cheer. */
export const PROBE_TURN_SECONDS = 0.2

/** Closer than this to the ship center there is no direction to face, so the cheer plays without a turn. */
export const PROBE_TURN_MIN_DISTANCE_METERS = 0.3

/** Already facing the ship center within this many degrees, the cheer plays without a turn. */
export const PROBE_TURN_ALREADY_FACING_DEGREES = 15
