/**
 * Tunable values for the background music. The track is an OGG made from a candidate in
 * `references/music/` (credits in `attributions`).
 */

/**
 * "UFO Arcade Groove", made with Suno for this game (original in references/music/ufo_arcade_groove.mp3; re-encoded
 * to OGG and turned down 2.45 dB to the previous track's loudness, about -16.5 LUFS, so MUSIC_VOLUME still sits it
 * under the sound effects).
 */
export const MUSIC_TRACK_SRC = 'assets/scene/Sounds/music_ufo_arcade_groove.ogg'

/** Playback volume, 0 to 1. Low, so it sits under the sound effects. */
export const MUSIC_VOLUME = 0.25
