/**
 * Tunable numbers and strings for the abduction domain. Grouped by feature with MARK comments.
 * Prefix names so they still make sense away from the module that uses them.
 */
import { SEASON, type Season } from '../season'

// MARK: Abduction

/**
 * Distance from the planet origin to the surface, in meters.
 * The abductable's origin sits this far out.
 */
export const PLANET_SURFACE_RADIUS_METERS = 97

/**
 * Random picks for a new cow's spot before falling back to the point opposite the ship spawn.
 * A pick is rejected inside a landmark's danger zone (`zoneRadiusDegrees` in planetProps/constants.ts) plus
 * ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES, or near the ship spawn.
 */
export const ABDUCTABLE_PLACEMENT_ATTEMPTS = 30

/**
 * A new cow never lands within this many degrees of the ship spawn point, so the ship never starts or lands after a
 * crash right on top of it. 1 degree is about 1.7 m on the surface.
 */
export const ABDUCTABLE_SHIP_SPAWN_CLEAR_DEGREES = 20

// MARK: Cow types

/**
 * One kind of cow. A new cow is one row of COW_TYPES, picked by `weight` (rarity.ts); GameState syncs the row's index.
 * Everything a kind needs lives in its row: model, size, clips, rarity, name and portraits. Its samples per probe
 * come from its rarity through COW_SAMPLE_SCALING; its probes come from the crew.
 */
export type CowType = {
  /** Stable key saved in each player's found-cows record (`samples/`). Never rename one that has shipped. */
  id: string
  /** Shown on its card in the Cows tab. */
  name: string
  /**
   * Rarity, relative to the other rows: at luck 1 a new cow is this kind `weight` / (sum of every spawning row's
   * `weight`) of the time, so 20 is twice as common as 10 and the numbers need not add up to anything. Its card shows
   * that as "1 in N" (`cowOneIn`). Rarer kinds give more samples per probe (COW_SAMPLE_SCALING). Preview a table with
   * tools/cow_rarity_sim.
   */
  weight: number
  src: string
  scale: number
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
  /** Card art in the Cows tab, normal and golden, from tools/render_cow_portraits.py (its PORTRAITS uses `id`). */
  portrait: string
  portraitGolden: string
  /**
   * A slot for a kind not designed yet: it never spawns, and its card stays "???". While a holiday kind is in season
   * it takes the placeholder's place, and the placeholder is left off the Cows tab (`cowInSeason`).
   */
  placeholder?: boolean
  /**
   * A holiday kind, in play only in this season (`src/season.ts`): then it spawns like any other kind and its card is
   * on the Cows tab. Out of season it never spawns and is left off the Cows tab. Either way its card is on the cow
   * window's Seasonal tab, which counts how many seasonal cows this player has abducted, so it stays collected.
   */
  season?: Exclude<Season, 'normal'>
}

/** Playback volume for a probe clip. 1 is the loudest an AudioSource will play. */
export const ABDUCTABLE_PROBE_VOLUME = 0.7

/**
 * The cow: one rig, mesh size and clip set that every cow variant shares. Each variant is a GLB exported from its
 * own collection in blender/mcp_models.blend, which links the same CowRig and Cow.001 objects plus its extras.
 */
const COW: Pick<CowType, 'scale' | 'arrowLocalY' | 'originHeight' | 'wiggleClips' | 'probeClips'> = {
  scale: 0.45,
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

/** The mini cow's size against the cow. */
const MINI_COW_SIZE = 0.25

function portraits(id: string): Pick<CowType, 'portrait' | 'portraitGolden'> {
  return { portrait: `assets/images/cows/${id}.png`, portraitGolden: `assets/images/cows/${id}_gold.png` }
}

/**
 * Every kind of cow. Per-cow sounds are still the shared COW values, to be tuned per row later.
 * Append new rows: GameState syncs the index, and the first row is the fallback for an index a client does not
 * know. The Cows tab lists them by rarity, not by this order.
 *
 * Weights follow design/gdd.md: four commons (Cow, Cute Cow, Cowboy Cow, Gentlecow), three uncommons and one rare, which at luck 1 should
 * take a solo player around 60 cows (5-10 sessions). The spawning rows add up to 120 and each divides it, so every
 * card's "1 in N" is a whole number (1 in 3, 5, 6, 8, 12, 20, 24; the placeholder 1 in 61). Keep that when retuning:
 * tools/cow_rarity_sim shows the exact values. Making the placeholder spawn changes the total, so retune them all then.
 * At Christmas the Christmas cow spawns in the placeholder's slot: the total is 122, and the cards (rounded) still
 * read 1 in 3, 5, 6, 8, 12, 20, 24 and 61. Out of season its Seasonal tab card reads 1 in 61 too.
 */
export const COW_TYPES: CowType[] = [
  { ...COW, ...portraits('cow'), id: 'cow', name: 'Cow', weight: 40, src: 'assets/scene/Models/Abductable/cow.glb' },
  // Blender collection Cow_Bow: the cow plus CowBow, a red bow skinned to the Head bone.
  {
    ...COW,
    ...portraits('bow'),
    id: 'bow',
    name: 'Cute Cow',
    weight: 24,
    src: 'assets/scene/Models/Abductable/cow_bow.glb'
  },
  // cow.glb at a quarter of the size. Its arrow keeps the cow's gap above its back.
  {
    ...COW,
    ...portraits('mini'),
    id: 'mini',
    name: 'Mini Cow',
    weight: 6,
    src: 'assets/scene/Models/Abductable/cow.glb',
    scale: COW.scale * MINI_COW_SIZE,
    originHeight: COW.originHeight * MINI_COW_SIZE,
    arrowLocalY: COW.arrowLocalY - COW.originHeight * (1 - MINI_COW_SIZE)
  },
  // Blender collection Cow_Gentle (blender/scripts/cow_variants.py): top hat and monocle.
  {
    ...COW,
    ...portraits('gentle'),
    id: 'gentle',
    name: 'Gentlecow',
    weight: 15,
    src: 'assets/scene/Models/Abductable/cow_gentle.glb'
  },
  // Blender collection Cow_Scientist: the crash cutscene's cow, in clean-room hood, mask and goggles.
  {
    ...COW,
    ...portraits('scientist'),
    id: 'scientist',
    name: 'Science Cow',
    weight: 10,
    src: 'assets/scene/Models/Abductable/cow_scientist.glb'
  },
  // Blender collection Cow_Cowboy (cow_variants.py): pinched brown hat and a red bandana.
  {
    ...COW,
    ...portraits('cowboy'),
    id: 'cowboy',
    name: 'Cowboy Cow',
    weight: 20,
    src: 'assets/scene/Models/Abductable/cow_cowboy.glb'
  },
  // Blender collection Cow_Tinfoil (cow_variants.py): a crumpled tinfoil hat.
  {
    ...COW,
    ...portraits('tinfoil'),
    id: 'tinfoil',
    name: 'Tinfoil Cow',
    weight: 5,
    src: 'assets/scene/Models/Abductable/cow_tinfoil.glb'
  },
  // The eighth cow, not designed yet. Give it its real id, name, model and portraits before it ships.
  // A holiday cow in season takes its slot.
  {
    ...COW,
    ...portraits('cow'),
    id: 'placeholder',
    name: 'Placeholder Cow',
    weight: 2,
    src: 'assets/scene/Models/Abductable/cow.glb',
    placeholder: true
  },
  // At Christmas, the eighth cow's slot holds the Christmas cow; the rest of the year it is on the Seasonal tab only.
  // Blender collection Cow_Christmas (cow_variants.py): a Santa hat whose tip flops over. Spawns at the slot's weight.
  {
    ...COW,
    ...portraits('christmas'),
    id: 'christmas',
    name: 'Christmas Cow',
    weight: 2,
    src: 'assets/scene/Models/Abductable/cow_christmas.glb',
    season: 'christmas'
  }
]

/** Whether a holiday kind is in season, so it holds the placeholder's slot. */
const HOLIDAY_COW_IN_SEASON = COW_TYPES.some((cow) => cow.season === SEASON)

/**
 * Whether a row is in play this season: it can spawn (unless it is a placeholder) and its card is on the Cows tab.
 * A holiday kind is in play only in its season, and a placeholder only while no holiday kind is.
 */
export function cowInSeason(cow: CowType): boolean {
  if (cow.season !== undefined) return cow.season === SEASON
  if (cow.placeholder === true) return !HOLIDAY_COW_IN_SEASON
  return true
}

// MARK: Cow samples

/**
 * How many probes a cow takes (`cowProbeCount`: the same for every kind, growing with the crew) and how many samples
 * each gives (`cowSamplesPerProbe`: growing with the cow's rarity).
 */
export type CowSampleScaling = {
  /** Probes every cow takes before its last sample is gone, before the per-player probes. */
  probesBase: number
  /** Probes added for each player in the scene when the cow spawns (at least one player counted). */
  probesPerPlayer: number
  /** Samples each probe of the commonest cow gives every player in the scene. */
  perProbeBase: number
  /** A cow r times rarer than the commonest gives `perProbeBase` x r^this per probe, rounded. */
  perProbeExponent: number
}

/**
 * Every cow takes 5 probes plus one per player, so everyone has circles to hit; rarity shows in the "+N" each probe
 * pops instead. Samples per probe grow a little slower than rarity, so a rare cow is a jackpot without making samples
 * mostly a matter of luck. With the weights above (relative rarity 1 to 8, the placeholder 20): +1 for the cow and
 * Cute Cow, +2 Cowboy Cow and Gentlecow, +3 Science Cow, +4 Mini Cow, +5 Tinfoil Cow, +9 the placeholder; golden
 * doubles each.
 */
export const COW_SAMPLE_SCALING: CowSampleScaling = {
  probesBase: 5,
  probesPerPlayer: 1,
  perProbeBase: 1,
  perProbeExponent: 0.75
}

// MARK: Luck

/**
 * The crew rarity boost (design/gdd.md): the luck multiplier on every new cow's kind and golden rolls (rarity.ts),
 * 1 for a solo player plus COW_LUCK_PER_EXTRA_PLAYER for each other player, up to COW_LUCK_MAX (3x at 5 players).
 * Luck 2 is like rolling twice and keeping the rarer cow. `cowLuck` (models.ts) works it out from the crew.
 */
export const COW_LUCK_PER_EXTRA_PLAYER = 0.5
export const COW_LUCK_MAX = 3

// MARK: Golden cows

/**
 * After its kind is picked, a new cow is golden on a second roll: COW_GOLDEN_CHANCE at luck 1 (a solo player),
 * 1 - (1 - chance)^luck with a crew, so every extra player up to the luck cap raises it. A golden cow is the same model
 * wearing COW_GOLDEN_MATERIAL, and finding one sets the golden flag on that kind in each player's record.
 */
export const COW_GOLDEN_CHANCE = 0.2

/** Each probe of a golden cow gives this many times its kind's samples per probe. */
export const COW_GOLDEN_SAMPLES_MULTIPLIER = 2

/**
 * A golden cow's whole-model material (GltfNodeModifiers). The texture is the palette with every swatch on a gold
 * ramp (`palette.build_gold()` in blender/scripts/palette.py, written by tools/render_cow_portraits.py), so the
 * cow's markings still read; same metallic and roughness as Blender's Palette_Gold.
 */
export const COW_GOLDEN_MATERIAL = {
  texture: 'assets/images/cows/cow_gold_palette.png',
  metallic: 0.85,
  roughness: 0.3
}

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
 * CompassArrow and the probe guide beam glow in a bouncing pulse: emissive intensity
 * GUIDE_PULSE_MAX_INTENSITY * |sin|, one bounce from 0 up and back every GUIDE_PULSE_BOUNCE_SECONDS.
 * The intensity is rounded to GUIDE_PULSE_STEP so materials are only rewritten when it visibly changes.
 */
export const GUIDE_PULSE_MAX_INTENSITY = 1.5
export const GUIDE_PULSE_BOUNCE_SECONDS = 0.8
export const GUIDE_PULSE_STEP = 0.05

/** CompassArrow's material, overriding its glTF's dim NeonGreen so its glow can pulse. */
export const COMPASS_ARROW_ALBEDO_COLOR = { r: 0, g: 0.39, b: 0.0128, a: 1 }
export const COMPASS_ARROW_EMISSIVE_COLOR = { r: 0, g: 1, b: 0.033 }

/**
 * The abductable rises toward the ship while the angle from the planet center
 * is within this many degrees. 0 is directly under the ship.
 */
export const ABDUCTABLE_LIFT_MAX_ANGLE_DEGREES = 4

/** Client-only rise toward the ship, in meters per second, along the ship's up. */
export const ABDUCTABLE_LIFT_METERS_PER_SECOND = 6

/**
 * How far above the ship-local deck (Y 0) the abductable's feet level stops, along the ship's up.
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

/** Client-only acceleration toward the planet center after the beam lets go, in meters per second squared. */
export const ABDUCTABLE_FALL_GRAVITY_METERS_PER_SECOND_SQUARED = 20

/**
 * Client-only. While falling, the cow drifts from where this client dropped it onto the synced landing spot,
 * closing most of the gap in about this many seconds.
 */
export const ABDUCTABLE_FALL_DIRECTION_BLEND_SECONDS = 0.3
