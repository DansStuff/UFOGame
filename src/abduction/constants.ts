/**
 * Tunable numbers and strings for the abduction domain. Grouped by feature with MARK comments.
 * Prefix names so they still make sense away from the module that uses them.
 */

// MARK: Abduction

/**
 * Distance from the planet origin to the surface, in meters.
 * The abductable's origin sits this far out.
 */
export const PLANET_SURFACE_RADIUS_METERS = 97

/**
 * Random picks for a new cow's spot before falling back to the point opposite the ship spawn.
 * A pick is rejected inside a landmark sign's zone (`zoneRadiusDegrees` in planetProps/constants.ts).
 */
export const ABDUCTABLE_PLACEMENT_ATTEMPTS = 30

/**
 * One abductable model. The uniform scale, the sample count, the arrow height, and the clips belong to that file.
 * A new cow picks a row at random, each as likely as its `weight`, and GameState syncs the row's index.
 */
export type AbductableModel = {
  src: string
  /** Relative chance a new cow uses this model. 0 never picks it. */
  weight: number
  scale: number
  /** Samples a probe can extract from this target before it is replaced. */
  samples: number
  /** Meters above this model's origin, along its up. Measured in planet space. */
  arrowLocalY: number
  /**
   * Meters from the model's feet up to its origin, at `scale`. A cow standing on the surface has
   * its origin this far out, so it can tumble around its middle while it is carried.
   */
  originHeight: number
  /**
   * Every clip in the file. An accepted probe plays one, chosen at random, once.
   * Each clip starts and ends in the rest pose, so the model needs no idle clip between them.
   */
  wiggleClips: string[]
  /** One-shot sounds. A successful probe plays one, chosen at random. */
  probeClips: string[]
}

/** Playback volume for a probe clip. 1 is the loudest an AudioSource will play. */
export const ABDUCTABLE_PROBE_VOLUME = 0.7

/**
 * The cow: one rig, mesh size and clip set that every cow variant shares. Each variant is a GLB exported from its
 * own collection in blender/mcp_models.blend, which links the same CowRig and Cow.001 objects plus its extras.
 */
const COW: Omit<AbductableModel, 'src' | 'weight'> = {
  scale: 0.45,
  samples: 10,
  arrowLocalY: 0.87,
  // The GLB's origin is its bounding-box center, 2.506 above the hooves' old origin, times scale 0.45.
  originHeight: 1.128,
  wiggleClips: ['Wiggle_Shake', 'Wiggle_Front', 'Wiggle_Back', 'Wiggle_Jolt'],
  // One recording, pitched -2, -1, 0, +1 and +2 semitones (source: references/sounds/moo/).
  probeClips: [
    'assets/scene/Sounds/cow_moo_1.mp3',
    'assets/scene/Sounds/cow_moo_2.mp3',
    'assets/scene/Sounds/cow_moo_3.mp3',
    'assets/scene/Sounds/cow_moo_4.mp3',
    'assets/scene/Sounds/cow_moo_5.mp3'
  ]
}

/**
 * Models that can be placed on the planet. Add a row for each abductable or variant. Append new rows: GameState
 * syncs the index, and the first row is the fallback for an index a client does not know.
 */
export const ABDUCTABLE_MODELS: AbductableModel[] = [
  { ...COW, src: 'assets/scene/Models/Abductable/cow.glb', weight: 1 },
  // Blender collection Cow_Bow: the cow plus CowBow, a red bow skinned to the Head bone.
  { ...COW, src: 'assets/scene/Models/Abductable/cow_bow.glb', weight: 1 }
]

/** Scene-space height of the ring the direction arrow travels. */
export const RED_ARROW_RING_Y = 45

/**
 * AbductableArrow shows while the angle between the ship and the abductable,
 * measured from the planet center, is within this many degrees.
 * 0 is directly under the ship. 90 is the horizon.
 */
export const ABDUCTABLE_ARROW_MAX_ANGLE_DEGREES = 42

/**
 * Guidance arrows hide while the angle from the planet center is within this many degrees.
 * The abductable is close enough that the indicators are not needed.
 */
export const ARROW_HIDE_ANGLE_DEGREES = 6

/**
 * The abductable rises toward the ship while the angle from the planet center
 * is within this many degrees. 0 is directly under the ship.
 */
export const ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES = 4

/** Rise toward the ship, in meters per second, along the abductable's up. */
export const ABDUCTABLE_LIFT_METERS_PER_SECOND = 6

/**
 * How far past the ship transform the abductable's feet level stops, along the ray from the planet center.
 * Its origin stops `originHeight` further out.
 */
export const ABDUCTABLE_LIFT_ABOVE_SHIP_METERS = 0.5

/**
 * The carried cow counts as levitating above the deck once its feet level (its origin less
 * `originHeight`) is this many meters above the ship-local deck (Y 0). The probe minigame can start from then.
 */
export const PROBE_COW_ABOVE_DECK_METERS = 0

/**
 * Client-only exit of a fully probed cow: seconds from the last probe until it has spun,
 * thinned to nothing and risen out of sight. The next cow spawns after it.
 */
export const ABDUCTABLE_DEPART_SECONDS = 1.2

/** Full turns around the ship's up axis during its exit, speeding up the whole way. */
export const ABDUCTABLE_DEPART_SPIN_TURNS = 4

/** Meters the cow rises along the ship's up during its exit, speeding up the whole way. */
export const ABDUCTABLE_DEPART_RISE_METERS = 4

/**
 * A green beam shown during a fully probed cow's exit: a cylinder from the middle of the cow up into the
 * sky, along the ship's up. It thins away with the cow. Meters, ship-aligned: the ship is at Y 65.4,
 * so 150 m keeps its top well under the scene's 330 m ceiling.
 */
export const ABDUCTABLE_BEAM_START_ABOVE_METERS = 0
export const ABDUCTABLE_BEAM_LENGTH_METERS = 150
export const ABDUCTABLE_BEAM_DIAMETER_METERS = 2

/** Beam color, 0 to 1, its opacity, and how strongly it glows. */
export const ABDUCTABLE_BEAM_COLOR = { r: 0.25, g: 1, b: 0.35 }
export const ABDUCTABLE_BEAM_ALPHA = 0.6
export const ABDUCTABLE_BEAM_EMISSIVE_INTENSITY = 4

/** Played once as a fully probed cow starts its exit. As long as ABDUCTABLE_DEPART_SECONDS. */
export const ABDUCTABLE_BEAM_UP_CLIP = 'assets/scene/Sounds/cow_beam_up.mp3'

/** Playback volume for the beam-up clip. 1 is the loudest an AudioSource will play. */
export const ABDUCTABLE_BEAM_UP_VOLUME = 0.7

/** Client-only tumble while the abductable is off the surface, in degrees per second. */
export const ABDUCTABLE_SPIN_DEGREES_PER_SECOND = 40

/** Client-only slide toward the ship center while carried, in meters per second. */
export const ABDUCTABLE_CENTER_METERS_PER_SECOND = 2

/** Acceleration toward the planet center after the beam lets go, in meters per second squared. */
export const ABDUCTABLE_FALL_GRAVITY_METERS_PER_SECOND_SQUARED = 20
