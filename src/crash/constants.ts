/**
 * Tunable numbers for the landmark crash: flying too close to a landmark sign (Roswell, Area 51, Kecksburg,
 * Shag Harbour) starts a countdown, and at zero the ship crashes and is moved back to its spawn point.
 */
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import type { PlanetPropKind } from '../planetProps/constants'
import { IS_CHRISTMAS } from '../season'

// MARK: Crash timing (server)

/** Seconds the ship can stay inside a landmark's zone before it crashes. Leaving the zone cancels the countdown. */
export const CRASH_COUNTDOWN_SECONDS = 5

/** Seconds the screen takes to fade to black once the countdown hits zero. */
export const CRASH_FADE_OUT_SECONDS = 1

/**
 * Seconds the screen stays black after the ship is moved, so the new planet rotation has
 * reached every client before the fade back in.
 */
export const CRASH_LANDING_SETTLE_SECONDS = 1

/** Seconds the screen takes to fade back in after the ship is moved. */
export const CRASH_FADE_IN_SECONDS = 1

/**
 * Debug: the Crash button (debug layer) asks the server to crash the ship wherever it is, after a countdown of
 * `CRASH_DEBUG_COUNTDOWN_SECONDS` that leaving a zone does not cancel. Anyone in the scene can press it, so turn
 * this off for release; the server ignores the request and the button is hidden while it is false.
 */
export const CRASH_DEBUG_ENABLED = true
export const CRASH_DEBUG_COUNTDOWN_SECONDS = 3

/** Landmarks the ship crashes near, and the name the countdown shows for each. */
export const CRASH_LANDMARKS: Partial<Record<PlanetPropKind, string>> = {
  roswellSign: 'ROSWELL',
  area51Sign: 'AREA 51',
  kecksburgSign: 'KECKSBURG',
  shagHarbourSign: 'SHAG HARBOUR'
}

// MARK: Crash countdown (client)

/** Draws in front of the HUD and the tabloids. */
export const CRASH_RENDERER_Z_INDEX = 1100

/**
 * The Skip button shown through the crash (`overlay.tsx`), in the bottom-right corner over the black. With more than
 * one player in the scene it shows the votes so far; the cutscene ends once everyone has pressed it (`index.ts`).
 * Virtual pixels.
 */
export const CRASH_SKIP_WIDTH = 220
export const CRASH_SKIP_HEIGHT = 64
export const CRASH_SKIP_MARGIN = 40
export const CRASH_SKIP_FONT_SIZE = 28
export const CRASH_SKIP_OUTLINE_PIXELS = 2
/** Seconds between tries to send the vote while the room is not ready. */
export const CRASH_SKIP_RETRY_SECONDS = 1

/** Shown in the middle of the black to a player who joined during a crash, while the others watch the cutscene. */
export const CRASH_WATCHING_TEXT = 'Players watching cutscene'
export const CRASH_WATCHING_FONT_SIZE = 36
export const CRASH_WATCHING_COLOR = Color4.create(0.85, 0.85, 0.9, 1)
export const CRASH_WATCHING_OUTLINE_PIXELS = 2

/** Size of the countdown number, in pixels, at rest. Each new number pops bigger and shrinks back. */
export const CRASH_COUNTDOWN_FONT_SIZE = 140
/** The number starts this much bigger each second (0.4 = 40%) and shrinks to rest over `CRASH_COUNTDOWN_POP_SECONDS`. */
export const CRASH_COUNTDOWN_POP_SCALE = 0.4
export const CRASH_COUNTDOWN_POP_SECONDS = 0.45
/**
 * The PROBED card: big red serif letters with a dark outline in the center of the black screen at the end of the
 * cutscene. The letters land this much bigger (0.3 = 30%) and settle to size over `CUTSCENE_PROBED_POP_SECONDS`.
 */
export const CUTSCENE_PROBED_TEXT = 'PROBED'
export const CUTSCENE_PROBED_FONT_SIZE = 150
export const CUTSCENE_PROBED_COLOR = Color4.create(0.78, 0.07, 0.06, 1)
export const CUTSCENE_PROBED_OUTLINE = Color4.create(0.05, 0, 0, 1)
export const CUTSCENE_PROBED_OUTLINE_PIXELS = 4
export const CUTSCENE_PROBED_POP_SCALE = 0.3
export const CUTSCENE_PROBED_POP_SECONDS = 0.12

/** Size of the warning line above the number, in pixels. */
export const CRASH_WARNING_FONT_SIZE = 34
/** Pulses per second of the color flash between the two colors. */
export const CRASH_COUNTDOWN_FLASH_HZ = 2
export const CRASH_COUNTDOWN_COLOR_A = Color4.create(1, 0.15, 0.1, 1)
export const CRASH_COUNTDOWN_COLOR_B = Color4.create(1, 0.95, 0.2, 1)
export const CRASH_COUNTDOWN_OUTLINE = Color4.create(0.15, 0, 0, 1)
export const CRASH_COUNTDOWN_OUTLINE_PIXELS = 4
/** Top of the countdown block, in percent of the screen height. */
export const CRASH_COUNTDOWN_TOP_PERCENT = 12

// MARK: Crash cutscene timeline (client)
//
// The cutscene plays on every client that saw the countdown hit zero, while the server holds the ship still.
// Each shot is a duration, laid out in order below; `CUTSCENE_TIMES` in cutscene.ts adds them up into the
// time, from the countdown hitting zero, that each event happens at. With the defaults:
//   0.0  fade to black (CRASH_FADE_OUT_SECONDS)
//   1.0  black: players are moved to the bunker, the ship is hidden and the wreck appears
//   1.0  aerial shot fades in, orbiting the wreck                 (until 5.0, fading out from 4.5)
//   5.0  black between shots                                       (until 5.3)
//   5.3  bunker: the player strapped to the table fades in         (until 8.3)
//   8.3  cut to the player's view of the surgical lamps
//   8.8    the scientist cow starts walking in from the corridor,  (arrives at 12.3)
//          pushing the probe cart
//   9.8    the view glances down from the lamps toward the cow     (until 10.8)
//  13.3  fade to black                                             (until 14.1)
//  14.1  black: the PROBED card and its boom                       (until 14.6)
//  14.6  players are moved back to the ship. The server has moved it by then.
// The server keeps the ship still for CRASH_FADE_OUT_SECONDS + CRASH_CUTSCENE_SECONDS.

/** Black after the fade-out, while players are moved to the bunker, before the aerial shot fades in. */
export const CUTSCENE_SETUP_SECONDS = 0
/** Aerial shot of the wreck: length (fades included), and its fade in and fade out. */
export const CUTSCENE_AERIAL_SECONDS = 4
export const CUTSCENE_AERIAL_FADE_IN_SECONDS = 0.6
export const CUTSCENE_AERIAL_FADE_OUT_SECONDS = 0.5
/** Black between the aerial shot and the bunker. */
export const CUTSCENE_BETWEEN_SHOTS_SECONDS = 0.3
/** Bunker shot of the player strapped to the table: length (fade in included) and its fade in. Ends in a hard cut. */
export const CUTSCENE_TABLE_SECONDS = 3
export const CUTSCENE_TABLE_FADE_IN_SECONDS = 0.5
/** The player's view from the table: length (fade out included) and the fade out that ends the cutscene. */
export const CUTSCENE_POV_SECONDS = 5.8
export const CUTSCENE_POV_FADE_OUT_SECONDS = 0.8
/** Seconds into the view from the table when the cow starts walking in, and how long its walk takes. */
export const CUTSCENE_COW_ENTER_AFTER_SECONDS = 0.5
export const CUTSCENE_COW_WALK_SECONDS = 3.5
/** Seconds into the view from the table when the view starts glancing down at the cow, and how long the glance takes. */
export const CUTSCENE_GLANCE_AFTER_SECONDS = 1.5
export const CUTSCENE_GLANCE_SECONDS = 1
/** Seconds the screen holds fully black after the view from the table fades out, the PROBED card and its boom on it. */
export const CUTSCENE_PROBED_SECONDS = 0.5

/** Seconds from the end of the fade-out to the end of the cutscene. The server holds the ship this long after the fade. */
export const CRASH_CUTSCENE_SECONDS =
  CUTSCENE_SETUP_SECONDS +
  CUTSCENE_AERIAL_SECONDS +
  CUTSCENE_BETWEEN_SHOTS_SECONDS +
  CUTSCENE_TABLE_SECONDS +
  CUTSCENE_POV_SECONDS +
  CUTSCENE_PROBED_SECONDS

// MARK: Crash cutscene: the wreck and the aerial shot

/** The ship models the wreck is built from, the same files the ship uses. */
export const CUTSCENE_WRECK_MODELS = [
  'assets/scene/Models/Base.gltf',
  'assets/scene/Models/InnerLights.gltf',
  'assets/scene/Models/OuterLights.gltf'
]
/** Wreck origin, meters from the planet surface along up. Lower buries more of it. */
export const CUTSCENE_WRECK_HEIGHT_METERS = 2
/** Degrees the wreck leans, its low edge toward the landmark that brought it down. */
export const CUTSCENE_WRECK_TILT_DEGREES = 24
/** Radius of the saucer's rim: Base.gltf is 42.8 m across, scaled 1.057 inside the file. */
export const CUTSCENE_WRECK_RADIUS_METERS = 22.6

/**
 * Rocks hide where the wreck meets the ground. The wreck is treated as a flat disc (its rim circle) and the planet
 * as a sphere; rocks go along the arc where the two meet, about `CUTSCENE_ROCK_SPACING_METERS` apart, each up to
 * `CUTSCENE_ROCK_SCATTER_METERS` to either side of it, sized between the min and max, sunk a quarter of their size.
 */
export const CUTSCENE_ROCK_MODEL = 'assets/scene/Models/PlanetProps/rock.glb'
/** The rock model's width: it is the planet's own scatter rock, 4.4 cm across. */
export const CUTSCENE_ROCK_MODEL_SIZE_METERS = 0.044
export const CUTSCENE_ROCK_SPACING_METERS = 1.4
export const CUTSCENE_ROCK_SCATTER_METERS = 1.5
export const CUTSCENE_ROCK_MIN_METERS = 1.2
export const CUTSCENE_ROCK_MAX_METERS = 3
/** Never more than this many rocks, however long the arc. */
export const CUTSCENE_ROCK_MAX_COUNT = 70

/** The aerial shot orbits a point this far from the wreck toward the landmark (0 the wreck, 1 the landmark). */
export const CUTSCENE_AERIAL_FOCUS_TOWARD_LANDMARK = 0.3
/** Aerial camera distance from that point, height angle, and degrees it orbits over the shot. */
export const CUTSCENE_AERIAL_DISTANCE_METERS = 50
export const CUTSCENE_AERIAL_ANGLE_DEGREES = 32
export const CUTSCENE_AERIAL_ORBIT_DEGREES = 50

// MARK: Crash cutscene: the bunker
// Positions are meters from the bunker origin (its room floor center), in scene axes. The bunker layout comes
// from blender/scripts/crash_cutscene.py (LAYOUT); keep the two in step.

/**
 * Bunker origin in the scene: straight under the ship, inside the planet (center y -47, radius 97), high enough
 * that the holding cell under its floor stays above the ground collider at y 0.
 */
export const BUNKER_ORIGIN = Vector3.create(120, 5, 120)
/** At Christmas, the bunker with a Christmas tree and presents where the drums stand (blender/scripts/festive_bunker.py). */
export const BUNKER_MODEL = IS_CHRISTMAS
  ? 'assets/scene/Models/Bunker/bunker_festive.glb'
  : 'assets/scene/Models/Bunker/bunker.glb'
/**
 * Sealed cell under the room's floor where the players' real avatars wait, out of every shot. It is under the
 * ship's center, so the server does not count anyone waiting there as leaning on the deck.
 */
export const BUNKER_CELL_SPOT = Vector3.create(0, -3.7, 0)
/** Anyone this close to the bunker origin (meters, horizontally) and below its roof is in the bunker. */
export const BUNKER_RADIUS_METERS = 14
export const BUNKER_ROOF_METERS = 5.5

/** Height of the operating table's pad. */
export const BUNKER_TABLE_TOP_METERS = 1.01
/**
 * The copy of the player lying on the table. Its feet are at `CUTSCENE_PATIENT_FEET`, head toward -Z, face up.
 * The avatar's back is about this far behind its origin line, so this lifts it onto the pad.
 */
export const CUTSCENE_PATIENT_FEET = Vector3.create(0, BUNKER_TABLE_TOP_METERS + 0.12, 0.95)
/**
 * Height of the alien head on the copy, above its feet along its body: the Avatar_Head joint at rest on the DCL rig,
 * which is the alien head model's origin. The worn head follows the head bone instead.
 */
export const CUTSCENE_PATIENT_ALIEN_HEAD_HEIGHT_METERS = 1.735

/** The shot of the table: camera spot and where it looks, and how far it drifts toward that point over the shot (0 to 1). */
export const CUTSCENE_TABLE_CAMERA = Vector3.create(2.7, 2.7, -2.6)
export const CUTSCENE_TABLE_LOOK_AT = Vector3.create(0, 1.15, 0.1)
export const CUTSCENE_TABLE_PUSH_IN = 0.12

/**
 * The player's eyes on the table, and the view's pitch above level toward the feet: on the lamps first, then down
 * at the cow. The copy on the table steps out of the way for this shot, so its alien head does not wrap the view.
 */
export const CUTSCENE_POV_EYE = Vector3.create(0, BUNKER_TABLE_TOP_METERS + 0.3, -0.72)
export const CUTSCENE_POV_PITCH_START_DEGREES = 55
export const CUTSCENE_POV_PITCH_END_DEGREES = 24
/** A slight sway in the view, in degrees, as if breathing. */
export const CUTSCENE_POV_SWAY_DEGREES = 1.2

/** The scientist cow: model, scale (the abductable cow's), and its origin height above the floor at that scale. */
export const CUTSCENE_COW_MODEL = 'assets/scene/Models/Abductable/cow_scientist.glb'
export const CUTSCENE_COW_SCALE = 0.45
export const CUTSCENE_COW_ORIGIN_HEIGHT_METERS = 1.128
/** Where its walk starts (in the corridor) and ends (its muzzle just past the foot of the table). It faces -Z. */
export const CUTSCENE_COW_START = Vector3.create(0, CUTSCENE_COW_ORIGIN_HEIGHT_METERS, 10.3)
export const CUTSCENE_COW_END = Vector3.create(0, CUTSCENE_COW_ORIGIN_HEIGHT_METERS, 3.05)
/**
 * A flat black backing just behind the doorway's plastic strips (`strips_z` 6.65 in LAYOUT, the corridor starting at
 * 6.8), so the cow waiting in the corridor is not seen through them and steps out of shadow. Center and size, meters;
 * a little wider and taller than the 3.2 x 3.2 doorway, inside the 3.6 x 3.4 corridor.
 */
export const CUTSCENE_DOORWAY_SHADOW_CENTER = Vector3.create(0, 1.65, 6.85)
export const CUTSCENE_DOORWAY_SHADOW_SIZE = Vector3.create(3.4, 3.3, 1)
/** Playback speed of the cow's one-second Walk clip, matched to the walk's pace. */
export const CUTSCENE_COW_WALK_CLIP_SPEED = 1.5

/**
 * The alien probe on a wheeled stand that the cow pushes in beside its head. It keeps the same offset from the cow all
 * the way, and ends with its pole here, by the foot of the table on the left of the view from the table, its probe
 * angled in at the patient. Its spot is `probe_cart` in crash_cutscene.py's LAYOUT, fitted beside the cow's head at
 * `CUTSCENE_COW_END`; change them together. Decentraland negates a model's glTF X, so LAYOUT's x +0.75 is -0.75 here:
 * on the other side of the table, the cart's arm would point away from it.
 */
export const CUTSCENE_PROBE_CART_MODEL = 'assets/scene/Models/Bunker/probe_cart.glb'
export const CUTSCENE_PROBE_CART_END = Vector3.create(-0.75, 0, 1.3)

/** Lights on only during the cutscene: a spot from the nearer surgical lamp onto the table, and a dim fill. */
export const CUTSCENE_LAMP_LIGHT_POSITION = Vector3.create(0.4, 2.55, -0.05)
export const CUTSCENE_LAMP_LIGHT_INTENSITY = 6000
export const CUTSCENE_LAMP_LIGHT_COLOR = Color3.create(1, 0.97, 0.9)
export const CUTSCENE_FILL_LIGHT_POSITION = Vector3.create(0, 4, 2)
export const CUTSCENE_FILL_LIGHT_INTENSITY = 2500
export const CUTSCENE_FILL_LIGHT_COLOR = Color3.create(0.75, 0.95, 0.85)
