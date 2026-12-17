/**
 * Tunable numbers for cargo: items abducted onto the ship deck.
 * Deck positions are ship-local meters. The deck is flat at local Y 0.
 */
import { Color4 } from '@dcl/sdk/math'
import type { SfxName } from '../sfx/constants'
import { SHIP_TILT_EDGE_RADIUS, SHIP_TILT_SAFE_RADIUS } from '../ship/constants'

export type CargoKind = 'cornCob' | 'present'

export type CargoModel = {
  src: string
  /** Uniform scale on the deck. */
  scale: number
  /**
   * Height of the model's middle above its origin, in model units. The origin sits on the
   * bottom edge so the item rests on the deck; the arrival tumble spins around this middle.
   */
  centerY: number
  /** Ship-local height of the origin when resting on the deck, meters. Negative sinks it into the deck. */
  restY: number
  /** Weight on steering, in players standing at the item's spot (see deckWeights in ship/motion.ts). */
  weight: number
  /**
   * Pickup area: a player standing within `pickupRadius` meters (horizontal, in ship space) of the
   * item's long axis eats it. The axis runs along the model's X, `pickupHalfLength` meters each way
   * from the origin, already scaled.
   */
  pickupHalfLength: number
  pickupRadius: number
  /** Ship-local height of the tutorial arrow's tip while the item rests on the deck. */
  arrowY: number
  /** Tutorial arrow scale, a bit smaller than the cow's (TUTORIAL_ARROW_COW_SCALE). */
  arrowScale: number
  /** Played when the item starts up the beam. */
  abductSfx: SfxName
  /** Played when the item hits the deck at the end of its arrival. */
  landSfx: SfxName
  /** Played when a player removes the item from the deck. */
  removeSfx: SfxName
  /** Color of the particle burst where the item is eaten (`eatBurst.ts`). */
  eatBurstColor: Color4
}

export const CARGO_MODELS: Record<CargoKind, CargoModel> = {
  cornCob: {
    // 1.5 m long in the file, origin at the bottom center. Source: blender/mcp_models.blend, CornCob collection.
    src: 'assets/scene/Models/Cargo/corn_cob.glb',
    // About 4.5 m long and 2.2 m tall on the deck.
    scale: 3,
    // The file is 0.737 m tall.
    centerY: 0.37,
    restY: -0.5,
    // A giant cob: as heavy as four players. Try 4-5 in playtest.
    weight: 4,
    // The file spans 1.52 m along X and 0.75 m along Z, so 4.56 m by 2.24 m on the deck.
    pickupHalfLength: 2.3,
    // Half the cob's width (1.1 m) plus room for the avatar to bump into it.
    pickupRadius: 1.6,
    // The cob's top sits about 1.7 m above the deck.
    arrowY: 2,
    arrowScale: 1.75,
    abductSfx: 'cornPop',
    landSfx: 'cargoThud',
    removeSfx: 'cornCrunch',
    // Kernel yellow.
    eatBurstColor: Color4.create(1, 0.82, 0.1, 1)
  },
  present: {
    // A green box wrapped in a red ribbon with a bow, 0.77 m across and 0.95 m tall to the top of the bow in the file,
    // origin at the bottom center. Source: blender/mcp_models.blend, Present collection (blender/scripts/present.py).
    src: 'assets/scene/Models/Cargo/present.glb',
    // About 2.3 m across and 2.9 m tall on the deck.
    scale: 3,
    centerY: 0.48,
    // Flat-bottomed, so it sits on the deck.
    restY: 0,
    // As heavy as a corn cob.
    weight: 4,
    // Square, so the pickup is nearly round: half the box (1.15 m) plus room for the avatar to bump into it.
    pickupHalfLength: 0.15,
    pickupRadius: 1.6,
    // The bow's top sits about 2.9 m above the deck.
    arrowY: 3.2,
    arrowScale: 1.75,
    abductSfx: 'cornPop',
    landSfx: 'cargoThud',
    // The same crunch as eating a corn cob.
    removeSfx: 'cornCrunch',
    // Wrapping-paper green.
    eatBurstColor: Color4.create(0.15, 0.6, 0.25, 1)
  }
}

// MARK: Eat burst (client)

/** Particles in the burst when an item is eaten. Several bursts can overlap, so keep the budget of 1,000 in mind. */
export const CARGO_EAT_BURST_COUNT = 20
/** The burst starts inside a sphere this big around the item's middle, each particle flying straight out from it. */
export const CARGO_EAT_BURST_RADIUS_METERS = 1
/** Launch speed range, m/s. */
export const CARGO_EAT_BURST_SPEED_MIN = 3
export const CARGO_EAT_BURST_SPEED_MAX = 7
/** Multiplier on world gravity: the particles arc up and fall back to the deck. */
export const CARGO_EAT_BURST_GRAVITY = 1.5
/** Square edge range, meters. The particles shrink to nothing over their life. */
export const CARGO_EAT_BURST_SIZE_MIN = 0.3
export const CARGO_EAT_BURST_SIZE_MAX = 0.7
/** Seconds each particle lives. The emitter is removed once the last one is gone. */
export const CARGO_EAT_BURST_LIFETIME_SECONDS = 1.2

/** Cargo lands in the outer part of the deck: this fraction of the ship radius, measured in from the rim. */
export const CARGO_DECK_OUTER_FRACTION = 0.25
/** Cargo lands at least this far from the ship center, well outside the safe radius, so it pulls hard on steering. */
export const CARGO_DECK_MIN_RADIUS = Math.max(
  SHIP_TILT_EDGE_RADIUS * (1 - CARGO_DECK_OUTER_FRACTION),
  SHIP_TILT_SAFE_RADIUS + 1
)
/** Cargo lands at most this far from the ship center, so a scaled cob stays clear of the rim wall. */
export const CARGO_DECK_MAX_RADIUS = SHIP_TILT_EDGE_RADIUS - 3
/** Cargo items are kept at least this far apart when placed, measured between origins. */
export const CARGO_MIN_SPACING_METERS = 5
/** Random picks per item before the spacing rule is dropped for it. */
export const CARGO_PLACEMENT_ATTEMPTS = 30

/**
 * Ship-local height band, from the deck, where a player counts for pickup. Tall, so a player
 * mid-jump or a server position that lags a little behind still counts; players below the deck do not.
 */
export const CARGO_PICKUP_MIN_Y = -1
export const CARGO_PICKUP_MAX_Y = 4

// MARK: Arrival
// Clients animate items that arrive while they watch: up the abduction beam from the
// surface under the ship, then spat out in an arc onto the deck spot. The server only
// counts an item's weight once the whole arrival has played (CARGO_ARRIVAL_SECONDS).

/** Seconds to ride the beam from the planet surface up through the deck. */
export const CARGO_BEAM_RISE_SECONDS = 3
/** Ship-local height the item's bottom reaches at the top of the beam, above the central hub. */
export const CARGO_BEAM_TOP_Y = 3
/** Tumble while riding the beam, in degrees per second. */
export const CARGO_BEAM_SPIN_DEGREES_PER_SECOND = 120
/** Seconds of the arc from the top of the beam to the deck spot. */
export const CARGO_SPIT_SECONDS = 1
/** Extra height at the middle of the arc, in meters. */
export const CARGO_SPIT_ARC_METERS = 4
/** Full arrival, from abduction to landing on the deck. */
export const CARGO_ARRIVAL_SECONDS = CARGO_BEAM_RISE_SECONDS + CARGO_SPIT_SECONDS
