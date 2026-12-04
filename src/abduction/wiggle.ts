/**
 * Client-only. The cow wiggles once when the server accepts a probe: one of its model's
 * wiggle clips, picked at random on each client. The clip ends in the rest pose and holds there.
 */
import { Animator } from '@dcl/sdk/ecs'
import { findAbductable, findAbductableModel } from './components'

/** Plays one random wiggle on the current cow. A missing cow or an empty list plays nothing. */
export function playProbeWiggle(): void {
  const cow = findAbductable()
  if (cow === null || !Animator.has(cow)) return
  const clips = findAbductableModel(cow)?.wiggleClips
  if (!clips || clips.length === 0) return
  const clip = clips[Math.floor(Math.random() * clips.length)]
  if (!clip) return
  // Restarts from the first frame, so a probe during a wiggle starts a fresh one.
  Animator.playSingleAnimation(cow, clip, true)
}
