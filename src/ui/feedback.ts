/**
 * Client-only. The player-opened feedback form (Scene Feedback, `src/scene-feedback/`): the HUD Feedback button calls
 * `openFeedbackForm`, which shows the open-ended `gameFeedback` question. Answers are saved by the module's server
 * side as CSV in the World's Storage, the `trigger` column 'hud-button'. `isFeedbackFormOpen` lets `behaviors.ts` hide
 * the HUD while the form is up, like the other popups.
 */
import { feedback } from '../scene-feedback'
import { playSfx } from '../sfx'

let formOpen = false

/** Opens the feedback form. Ignored while it is already open (the module ignores it too). */
export function openFeedbackForm(): void {
  if (formOpen) return
  formOpen = true
  playSfx('uiWhooshIn')
  void feedback
    .leaveFeedback(['gameFeedback'], 'hud-button')
    .catch((error) => console.log('[FEEDBACK] form failed', error))
    .finally(() => {
      formOpen = false
    })
}

/** True from the button press until the player sends, skips or closes the form. */
export function isFeedbackFormOpen(): boolean {
  return formOpen
}
