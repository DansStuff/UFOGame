/**
 * Tunable numbers for the props scattered on the planet surface.
 * Sizes are meters in planet space: X and Z lie along the surface, Y points out.
 */
import { Color4 } from '@dcl/sdk/math'
import type { CargoKind } from '../cargo/constants'
import { IS_CHRISTMAS } from '../season'
import { TABLOID_BATCH_SECONDS } from '../tabloids/constants'

export type PlanetPropKind =
  'cornField' | 'present' | 'newsstand' | 'roswellSign' | 'area51Sign' | 'kecksburgSign' | 'shagHarbourSign'

/**
 * A prop the server places once at a set spot instead of scattering.
 * `fromSpawnDegrees` is the angle from the ship spawn point (90 is a quarter of the way around
 * the planet). `bearingDegrees` turns it around that point.
 */
export type PlanetPropFixedPlacement = {
  fromSpawnDegrees: number
  bearingDegrees: number
  /** Turn the model's front (+Z in the GLB, −Y in Blender) toward the spawn point along the surface. */
  faceSpawn?: boolean
}

export type PlanetPropConfig = {
  /** How many the server scatters on load. Ignored for `fixed` props, which are placed once. */
  count: number
  /** Placed once at a set spot instead of scattered. Placed before every scattered prop. */
  fixed?: PlanetPropFixedPlacement
  /** Scattered props never land within this many degrees of a `fixed` prop. */
  clearDegrees?: number
  /** The ship is over this prop within this many degrees, measured from the planet center. 1 degree is about 1.7 m on the surface. */
  zoneRadiusDegrees: number
  /** Seconds a prop stays unavailable after the ship uses it. */
  cooldownSeconds: number
  /** Flying over it takes it and abducts one of this cargo onto the deck (`cargo/`). */
  cargo?: CargoKind
  /** GLB with its origin at the base. Kinds without one show a placeholder cube. */
  model?: string
  /** GLB shown instead of `model` while the prop is cooling down. Same origin and scale. Without one, `model` stays as is. */
  depletedModel?: string
  /** Hide the model while the prop is cooling down, instead of showing `depletedModel`. */
  hideWhenDepleted?: boolean
  /** Uniform scale applied to `model` and `depletedModel`. */
  modelScale?: number
  /** Placeholder cube size. */
  size: { x: number; y: number; z: number }
  color: Color4
  /** Placeholder color while the prop is cooling down. */
  depletedColor: Color4
}

/** Newsstand size multiplier. At 2 it is about 10 m wide and 7.1 m tall. */
export const NEWSSTAND_MODEL_SCALE = 2

/** Corn field size multiplier. At 2.5 it is about 7 m wide and 7.4 m tall. */
export const CORN_FIELD_MODEL_SCALE = 2.5

/** Planet present size multiplier. At 4 it is about 3.1 m across and 3.8 m tall, a bit bigger than on the deck (3). */
export const PRESENT_MODEL_SCALE = 4

/**
 * Landmark sign size multiplier. At 1.5 each sign's panel sits at the ship's deck height (about 15.4 m), so it is seen
 * from far off: Roswell is about 16 x 8 m and 24 m tall, Area 51 about 24 x 28 m and 23 m tall, Kecksburg about
 * 32 x 31 m and 19 m tall, Shag Harbour about 29 x 22 m and 20 m tall.
 */
export const LANDMARK_MODEL_SCALE = 1.5

/**
 * The four landmarks sit on the corners of a tetrahedron, so they are spread evenly over the whole planet: each is
 * 109.5 degrees from the other three (about 185 m along the surface). The ship spawn point is the middle of one edge:
 * two landmarks this many degrees from it (about 93 m) on opposite bearings, and the other two at 180 minus this on
 * the bearings between, around the far side. The point opposite the spawn is the middle of the far edge, just as far
 * from every landmark.
 */
export const LANDMARK_NEAR_SPAWN_DEGREES = 54.74

/**
 * Danger zone around each landmark, in degrees from its center (about 37 m along the surface): with the ship over it
 * the crash countdown runs (src/crash/). A dotted ring on the ground marks the edge. At 22.5 the zones nearest the
 * spawn end about 32 degrees short of it.
 */
export const LANDMARK_DANGER_DEGREES = 22.5

/**
 * The dotted ring at the edge of each landmark's danger zone: a sloped ring of radius 1 the client scales and tilts
 * onto the ground there. Source: blender/scripts/danger_ring.py (DangerRing collection).
 */
export const LANDMARK_DANGER_RING_MODEL = 'assets/scene/Models/PlanetProps/dangerRing.glb'

/** Meters the ring sits above a perfectly round planet, so the terrain's small bumps do not cover it. */
export const LANDMARK_DANGER_RING_LIFT_METERS = 0.3

export const PLANET_PROPS: Record<PlanetPropKind, PlanetPropConfig> = {
  cornField: {
    // Presents grow in their place at Christmas.
    count: IS_CHRISTMAS ? 0 : 19,
    zoneRadiusDegrees: 5,
    // A field grows a new cob this long after giving one up.
    cooldownSeconds: 5,
    cargo: 'cornCob',
    // Seven plants, about 2.7 m wide and 2.95 m tall in the file. The picked variant is the same plants without cobs.
    // Source: blender/mcp_models.blend, CornField collection (blender/scripts/corn_field.py).
    model: 'assets/scene/Models/PlanetProps/cornField.glb',
    depletedModel: 'assets/scene/Models/PlanetProps/cornField_picked.glb',
    modelScale: CORN_FIELD_MODEL_SCALE,
    size: { x: 8, y: 1, z: 8 },
    color: Color4.create(0.95, 0.82, 0.15, 1),
    depletedColor: Color4.create(0.45, 0.33, 0.18, 1)
  },
  present: {
    // Where the corn fields are the rest of the year, at Christmas only.
    count: IS_CHRISTMAS ? 19 : 0,
    zoneRadiusDegrees: 5,
    // A new present appears this long after the last one was taken.
    cooldownSeconds: 5,
    cargo: 'present',
    // The same present as the deck cargo, gone while it cools down. Source: blender/scripts/present.py.
    model: 'assets/scene/Models/Cargo/present.glb',
    hideWhenDepleted: true,
    modelScale: PRESENT_MODEL_SCALE,
    size: { x: 3, y: 3, z: 3 },
    color: Color4.create(0.15, 0.6, 0.25, 1),
    depletedColor: Color4.create(0.3, 0.3, 0.3, 1)
  },
  newsstand: {
    count: 15,
    zoneRadiusDegrees: 3.5,
    // Debounce: no new tabloids until the last batch has played out.
    cooldownSeconds: TABLOID_BATCH_SECONDS,
    // About 5 m wide, 3.5 m deep and 3.55 m tall in the file, readable as a newsstand from all four sides.
    // Source: blender/mcp_models.blend, Newsstand collection.
    model: 'assets/scene/Models/PlanetProps/newsstand.glb',
    modelScale: NEWSSTAND_MODEL_SCALE,
    size: { x: 1.5, y: 2.5, z: 1 },
    color: Color4.create(0.4, 0.38, 0.15, 1),
    depletedColor: Color4.create(0.25, 0.24, 0.12, 1)
  },
  // Landmarks: staying inside one's zone crashes the ship (src/crash/).
  roswellSign: {
    count: 1,
    fixed: { fromSpawnDegrees: LANDMARK_NEAR_SPAWN_DEGREES, bearingDegrees: 0, faceSpawn: true },
    clearDegrees: 12,
    zoneRadiusDegrees: LANDMARK_DANGER_DEGREES,
    cooldownSeconds: 0,
    // About 10.8 m wide, 5 m deep and 16.1 m tall in the file, the panel raised on steel legs and lettered on both
    // faces. Source: blender/mcp_models.blend, RoswellSign collection.
    model: 'assets/scene/Models/PlanetProps/roswellSign.glb',
    modelScale: LANDMARK_MODEL_SCALE,
    size: { x: 11, y: 16.1, z: 5 },
    color: Color4.create(0.55, 0.38, 0.26, 1),
    depletedColor: Color4.create(0.55, 0.38, 0.26, 1)
  },
  area51Sign: {
    count: 1,
    // The other near corner, across the spawn point from the Roswell sign.
    fixed: { fromSpawnDegrees: LANDMARK_NEAR_SPAWN_DEGREES, bearingDegrees: 180, faceSpawn: true },
    clearDegrees: 12,
    zoneRadiusDegrees: LANDMARK_DANGER_DEGREES,
    cooldownSeconds: 0,
    // About 16 m wide, 19.5 m deep and 15.3 m tall in the file: a checkpoint (guard booth, raised boom) under a raised,
    // double-sided neon sign, a road through the open fence gate to the hangar, and a radar tower whose satellite dish is the highest point. Source: blender/mcp_models.blend,
    // Area51Sign collection; its small text is textures/a51_signs.png (blender/scripts/a51_sign_text.py).
    model: 'assets/scene/Models/PlanetProps/area51Sign.glb',
    modelScale: LANDMARK_MODEL_SCALE,
    size: { x: 16, y: 15.3, z: 19.5 },
    color: Color4.create(0.62, 0.6, 0.56, 1),
    depletedColor: Color4.create(0.62, 0.6, 0.56, 1)
  },
  kecksburgSign: {
    count: 1,
    // A far corner, around the planet from the spawn point.
    fixed: { fromSpawnDegrees: 180 - LANDMARK_NEAR_SPAWN_DEGREES, bearingDegrees: 90, faceSpawn: true },
    // Its fallen pines reach about 13 degrees from the center.
    clearDegrees: 14,
    zoneRadiusDegrees: LANDMARK_DANGER_DEGREES,
    cooldownSeconds: 0,
    // About 21 m wide, 20.6 m deep and 12.6 m tall in the file: a giant bronze acorn buried tip-first in a scorched
    // crater, pines, a caution-tape cordon, and the raised double-sided neon sign. Source: blender/mcp_models.blend,
    // KecksburgSign collection; the acorn's texture is textures/kecksburg_acorn.png (blender/scripts/kecksburg_acorn.py).
    model: 'assets/scene/Models/PlanetProps/kecksburgSign.glb',
    modelScale: LANDMARK_MODEL_SCALE,
    size: { x: 21, y: 12.6, z: 20.6 },
    color: Color4.create(0.69, 0.5, 0.23, 1),
    depletedColor: Color4.create(0.69, 0.5, 0.23, 1)
  },
  shagHarbourSign: {
    count: 1,
    // The other far corner, across the far side from Kecksburg.
    fixed: { fromSpawnDegrees: 180 - LANDMARK_NEAR_SPAWN_DEGREES, bearingDegrees: 270, faceSpawn: true },
    clearDegrees: 12,
    zoneRadiusDegrees: LANDMARK_DANGER_DEGREES,
    cooldownSeconds: 0,
    // About 19.2 m wide, 15 m deep and 13.2 m tall in the file: a lighthouse, a cove with a half-sunk glowing saucer,
    // a dock, boat and fish shack, and the raised double-sided neon sign. Source: blender/mcp_models.blend,
    // ShagHarbourSign collection.
    model: 'assets/scene/Models/PlanetProps/shagHarbourSign.glb',
    modelScale: LANDMARK_MODEL_SCALE,
    size: { x: 19.2, y: 13.2, z: 15 },
    color: Color4.create(0.05, 0.2, 0.65, 1),
    depletedColor: Color4.create(0.05, 0.2, 0.65, 1)
  }
}

/**
 * No prop is scattered within this many degrees of the point under the ship when the server loads,
 * so the area players first see stays clear. 1 degree is about 1.7 m on the surface; the saucer is about 40 m across.
 */
export const PLANET_PROP_SHIP_SPAWN_CLEAR_DEGREES = 20

/** Props are kept at least this many degrees apart when scattered. */
export const PLANET_PROP_MIN_SEPARATION_DEGREES = 10

/** Random picks per prop before the separation rule is dropped for it. */
export const PLANET_PROP_PLACEMENT_ATTEMPTS = 50
