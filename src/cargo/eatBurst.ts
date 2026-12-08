/**
 * Client-only. A one-shot burst of square particles where a cargo item was eaten: they fly out in
 * every direction from the item's middle, fall under gravity and shrink away. Each burst is its own
 * emitter entity, removed once its particles have died.
 */
import {
  engine,
  Entity,
  ParticleSystem,
  PBParticleSystem_BlendMode,
  PBParticleSystem_PlaybackState,
  PBParticleSystem_SimulationSpace,
  Transform
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import {
  CARGO_EAT_BURST_COUNT,
  CARGO_EAT_BURST_GRAVITY,
  CARGO_EAT_BURST_LIFETIME_SECONDS,
  CARGO_EAT_BURST_RADIUS_METERS,
  CARGO_EAT_BURST_SIZE_MAX,
  CARGO_EAT_BURST_SIZE_MIN,
  CARGO_EAT_BURST_SPEED_MAX,
  CARGO_EAT_BURST_SPEED_MIN
} from './constants'

/** Live bursts and the seconds each has left. */
const bursts = new Map<Entity, number>()

/** Plays a burst at `position`, in the space of `parent` (the ship). */
export function playEatBurst(parent: Entity, position: Vector3, color: Color4): void {
  const entity = engine.addEntity()
  Transform.create(entity, { parent, position })
  ParticleSystem.create(entity, {
    active: true,
    loop: false,
    rate: 0,
    lifetime: CARGO_EAT_BURST_LIFETIME_SECONDS,
    maxParticles: CARGO_EAT_BURST_COUNT,
    gravity: CARGO_EAT_BURST_GRAVITY,
    // No texture: the default sprite is a plain square.
    initialSize: { start: CARGO_EAT_BURST_SIZE_MIN, end: CARGO_EAT_BURST_SIZE_MAX },
    sizeOverTime: { start: 1, end: 0 },
    initialColor: { start: color, end: color },
    initialVelocitySpeed: { start: CARGO_EAT_BURST_SPEED_MIN, end: CARGO_EAT_BURST_SPEED_MAX },
    blendMode: PBParticleSystem_BlendMode.PSB_ALPHA,
    billboard: true,
    // World space, so the particles stay where they flew if the ship tilts.
    simulationSpace: PBParticleSystem_SimulationSpace.PSS_WORLD,
    shape: ParticleSystem.Shape.Sphere({ radius: CARGO_EAT_BURST_RADIUS_METERS }),
    playbackState: PBParticleSystem_PlaybackState.PS_PLAYING,
    bursts: { values: [{ time: 0, count: CARGO_EAT_BURST_COUNT, cycles: 1, interval: 0.01, probability: 1 }] }
  })
  bursts.set(entity, CARGO_EAT_BURST_LIFETIME_SECONDS + 0.5)
}

/** Removes each burst's emitter once its particles are gone. */
export function CargoEatBurstSystem(dt: number): void {
  for (const [entity, left] of Array.from(bursts)) {
    if (left > dt) {
      bursts.set(entity, left - dt)
      continue
    }
    engine.removeEntity(entity)
    bursts.delete(entity)
  }
}

export function resetEatBursts(): void {
  bursts.clear()
}
