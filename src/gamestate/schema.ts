import { engine, Schemas } from '@dcl/sdk/ecs'

/**
 * Durable snapshot replicated to every client, including late joiners.
 * The auth server is the only writer; see setupGameState().
 */
export const GameState = engine.defineComponent('game:State', {
  /** 'idle' | 'inRound' | 'roundEnded' */
  phase: Schemas.String,
  startedAt: Schemas.Int64,
  endedAt: Schemas.Int64,
  /** Degrees about X. Positive dips the +Z side of the ship. */
  shipPitch: Schemas.Float,
  /** Degrees about Z. Positive lifts the +X side of the ship. */
  shipRoll: Schemas.Float,
  /** Planet orientation. The surface under the ship scrolls opposite the tilt. */
  planetRotation: Schemas.Quaternion,
  /** World-space angular velocity in degrees per second. Clients spin with this between updates. */
  planetAngularVelocity: Schemas.Vector3,
  /**
   * Unit direction from the planet origin to the abductable, in planet space.
   * Zero until the server places it. Clients parent the cow to the planet along this ray.
   */
  abductableDirection: Schemas.Vector3,
  /** 0 until the server places one. Increments each time a new one is placed. */
  abductableId: Schemas.Int,
  /**
   * True while the abductable is in the beam: clients parent it to the ship and lift it there. False parents it
   * to the planet, and clients drop it from wherever it is onto `abductableDirection`.
   */
  abductableOnShip: Schemas.Boolean,
  /**
   * Probes left on the current abductable; each takes `cowProbeSamplesFor` samples. Clients copy this onto the
   * Abductable component. A new placement sets it to `abductableProbes`.
   */
  abductableProbesLeft: Schemas.Int,
  /**
   * Probes the current abductable started with (it depends on the crew when it spawned), for the samples-left bar.
   * Set with each new id.
   */
  abductableProbes: Schemas.Int,
  /**
   * Index into COW_TYPES of the current abductable, set with each new id. Next to the id so a client never
   * sees a new id with the previous model.
   */
  abductableModel: Schemas.Int,
  /** True when the current abductable passed the golden roll. Set with each new id, like `abductableModel`. */
  abductableGolden: Schemas.Boolean
})

export type GamePhase = 'idle' | 'inRound' | 'roundEnded'

export type PlanetRotationSnapshot = {
  x: number
  y: number
  z: number
  w: number
}

/** World-space angular velocity in degrees per second. */
export type PlanetAngularVelocitySnapshot = {
  x: number
  y: number
  z: number
}

/** Unit direction from the planet origin to the abductable, in planet space. */
export type AbductableDirectionSnapshot = {
  x: number
  y: number
  z: number
}

export type GameStateSnapshot = {
  phase: GamePhase
  startedAt: number
  endedAt: number
  shipPitch: number
  shipRoll: number
  planetRotation: PlanetRotationSnapshot
  planetAngularVelocity: PlanetAngularVelocitySnapshot
  abductableDirection: AbductableDirectionSnapshot
  abductableId: number
  abductableOnShip: boolean
  abductableProbesLeft: number
  abductableProbes: number
  abductableModel: number
  abductableGolden: boolean
}
