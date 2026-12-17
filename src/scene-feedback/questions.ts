import { IntroSpec, QuestionSpec } from './lib/shared/series'

// Scene-specific feedback configuration. Module: Scene Feedback, from decentraland/sdk7-test-scenes
// (scenes/0,-1-scene-feedback). To update it, replace lib/ and keep this file.

// "Ask <id>" button per Question, top-left. Visible only in preview and to the World's
// owner/deployers, never to players. Off: this scene only uses the player-opened form.
export const DEBUG = false

// Local preview only: the mobile layout on desktop, to check it without a phone. Ignored once
// deployed. Size the explorer window like a phone, e.g. 1600x720.
export const PREVIEW_MOBILE = false

// Only matters for game-triggered feedback.ask(), which this scene does not use.
export const ASK_PARTICIPANTS_ONLY = true

// No Intro: the HUD Feedback button opens the question directly, since pressing it already says yes.
export const INTRO: IntroSpec | null = null

// Once live, never change a Question's text under its id: new wording, new id.
export const QUESTIONS = {
  // Open-ended, text only, opened from the HUD Feedback button (ui/feedback.ts).
  gameFeedback: {
    text: 'How do you feel about the game? What would make it better?',
    commentOnly: true,
    commentPrompt: 'Type your thoughts here'
  }
} satisfies Record<string, QuestionSpec>
