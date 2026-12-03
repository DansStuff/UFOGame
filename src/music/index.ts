/**
 * Client-only background music: one global looping track, paused and resumed by the
 * `musicEnabled` setting so turning it back on carries on where it stopped.
 */
import { AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { getSettings, onSettingsChanged } from '../settings'
import { MUSIC_TRACK_SRC, MUSIC_VOLUME } from './constants'

let speaker: Entity | null = null

function applyMusicSetting(enabled: boolean): void {
  if (speaker === null) return
  if (enabled) AudioSource.playSound(speaker, MUSIC_TRACK_SRC, false)
  else AudioSource.stopSound(speaker, false)
}

export function setupMusic(): void {
  if (isServer()) return
  if (speaker !== null) engine.removeEntity(speaker)
  speaker = engine.addEntity()
  // An AudioSource plays only on an entity with a Transform, global or not.
  Transform.create(speaker)
  AudioSource.create(speaker, {
    audioClipUrl: MUSIC_TRACK_SRC,
    playing: getSettings().musicEnabled,
    loop: true,
    volume: MUSIC_VOLUME,
    global: true
  })
  onSettingsChanged((settings) => applyMusicSetting(settings.musicEnabled))
}
