/**
 * Client-only moo when the beam picks the cow up and when the server accepts a probe.
 * Global: every player in the scene hears it at full volume, wherever they stand.
 */
import { AssetLoad, AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { ABDUCTABLE_MODELS, ABDUCTABLE_PROBE_VOLUME } from './constants'
import { findAbductable, findAbductableModel } from './components'
import { getGameState } from '../gamestate'

/** Plays the moos. Kept off the cow so replacing the cow does not stop a clip. */
let mooSpeaker: Entity | null = null

function speakerEntity(): Entity {
  if (mooSpeaker !== null && Transform.getOrNull(mooSpeaker) !== null) return mooSpeaker
  mooSpeaker = engine.addEntity()
  // The Explorer plays an AudioSource only on an entity with a Transform, global ones included.
  Transform.create(mooSpeaker)
  return mooSpeaker
}

/**
 * Plays one of the current cow model's probe clips. With no cow (the probed one is leaving and the
 * next has not spawned yet) it uses the first model's clips. An empty list plays nothing.
 */
export function playProbeSound(): void {
  const cow = findAbductable()
  const model = cow === null ? ABDUCTABLE_MODELS[0] : findAbductableModel(cow)
  const clips = model?.probeClips
  if (!clips || clips.length === 0) return
  const clip = clips[Math.floor(Math.random() * clips.length)]
  if (!clip) return
  const speaker = speakerEntity()
  if (AudioSource.getOrNull(speaker) === null) {
    AudioSource.create(speaker, {
      audioClipUrl: clip,
      playing: false,
      loop: false,
      volume: ABDUCTABLE_PROBE_VOLUME,
      global: true
    })
  } else {
    const source = AudioSource.getMutable(speaker)
    source.volume = ABDUCTABLE_PROBE_VOLUME
    source.global = true
  }
  AudioSource.playSound(speaker, clip)
}

/** Loads every probe clip so the first accepted probe can play immediately. */
export function preloadProbeClips(): void {
  const assets: string[] = []
  for (const model of ABDUCTABLE_MODELS) {
    for (const clip of model.probeClips) {
      if (!assets.includes(clip)) assets.push(clip)
    }
  }
  if (assets.length === 0) return
  AssetLoad.create(engine.addEntity(), { assets })
}

/** Last seen pickup state, by cow id. Null until the first look, so a late joiner does not moo for a cow already aboard. */
let lastPickup: { id: number; onShip: boolean } | null = null

/** Moos once when the beam picks the cow up off the surface (synced `abductableOnShip` turning on). */
export function MooOnPickupSystem(): void {
  const state = getGameState()
  const seen = lastPickup
  lastPickup = { id: state.abductableId, onShip: state.abductableOnShip }
  if (seen === null || seen.id !== state.abductableId) return
  if (state.abductableOnShip && !seen.onShip) playProbeSound()
}

export function resetMooSpeaker(): void {
  mooSpeaker = null
  lastPickup = null
}
