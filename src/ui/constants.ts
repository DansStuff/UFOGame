/**
 * Tunable numbers and strings for the UI domain. Grouped by feature with MARK comments.
 * Prefix names so they still make sense away from the module that uses them.
 */

import { Color4 } from '@dcl/sdk/math'

// MARK: Debug

/**
 * Center of the default spawn area in scene.json.
 * The debug button moves the player back here.
 */
export const DEBUG_SPAWN_X = 90.9
export const DEBUG_SPAWN_Y = 67.5
export const DEBUG_SPAWN_Z = 80.51

/** Debug button size, in virtual pixels. */
export const DEBUG_BUTTON_WIDTH = 240
export const DEBUG_BUTTON_HEIGHT = 56

// MARK: Popups

/** Size of the tutorial popup, centered on the screen, as a share of screen width and height. */
export const POPUP_PANEL_WIDTH = '75vw'
export const POPUP_PANEL_HEIGHT = '75vh'

/** Darkness of the backdrop behind a popup, 0 to 1, and how long it takes to fade in or out. */
export const POPUP_BACKDROP_OPACITY = 0.65
export const POPUP_BACKDROP_FADE_SECONDS = 0.2
/**
 * The round close button of the cow window and settings. Big enough to hit easily on a touch screen (it was
 * 44, too small a target on mobile).
 */
export const POPUP_CLOSE_SIZE = 88
export const POPUP_CLOSE_ICON_SIZE = 36

/**
 * Palette of the popups (cow window, settings, tutorial): night-sky indigo panels, alien lime for what is found
 * or unlocked and for main buttons, magenta for samples (the same hue as the samples-remaining bar), gold for
 * golden cows.
 */
export const POPUP_COLOR_PANEL = Color4.create(0.11, 0.1, 0.22, 0.97)
export const POPUP_COLOR_CARD = Color4.create(0.17, 0.15, 0.32, 1)
export const POPUP_COLOR_CARD_LOCKED = Color4.create(0.13, 0.12, 0.25, 1)
/** Wells behind portraits and icons, the empty track, pills. */
export const POPUP_COLOR_WELL = Color4.create(0.07, 0.06, 0.15, 1)
export const POPUP_COLOR_EDGE = Color4.create(0.3, 0.27, 0.52, 1)
export const POPUP_COLOR_TEXT = Color4.create(0.95, 0.93, 1, 1)
export const POPUP_COLOR_MUTED = Color4.create(0.62, 0.59, 0.82, 1)
export const POPUP_COLOR_ACCENT = Color4.create(0.62, 0.95, 0.38, 1)
export const POPUP_COLOR_SAMPLE = Color4.create(0.93, 0.2, 0.6, 1)
export const POPUP_COLOR_GOLD = Color4.create(1, 0.78, 0.25, 1)
export const POPUP_COLOR_CLOSE_HOVER = Color4.create(0.93, 0.2, 0.6, 1)
/** Text on a lime (accent) button. */
export const POPUP_COLOR_ON_ACCENT = Color4.create(0.09, 0.08, 0.2, 1)
/** Panel corner radius. */
export const POPUP_RADIUS = 16


// MARK: HUD buttons

/** Side of each square top-right icon button (Replay tutorial, Redeem Samples, Settings), in percent of screen height. */
export const HUD_BUTTON_SIZE_VH = 13.2
export const HUD_BUTTON_SIZE = `${HUD_BUTTON_SIZE_VH}vh` as const

/** Side of the icon inside each top-right button: nearly the whole button (HUD_BUTTON_SIZE), just inside its edge. */
export const HUD_BUTTON_ICON_SIZE = `${HUD_BUTTON_SIZE_VH - 1}vh` as const

/**
 * Height of each text line on the rarity and daily buttons, as a multiple of its font size: about the spacing of the
 * two lines in Replay Tutorial's label. The pair is centered in the button.
 */
export const HUD_BUTTON_LINE_HEIGHT_EM = 1.15

/**
 * The top-right buttons' icons: full-color cartoon art cut from one generated sheet (originals in references/ui/),
 * shrunk to 256 px by tools/shrink_ui_image.py.
 */
export const HUD_REDEEM_ICON = 'assets/images/ui/icon_cow.png'
export const HUD_SETTINGS_ICON = 'assets/images/ui/icon_gear.png'
/** The Feedback button's icon, between the cow and the gear: an alien with a notepad and "Feedback" drawn in. */
export const HUD_FEEDBACK_ICON = 'assets/images/ui/icon_feedback.png'

/**
 * The Replay Tutorial button, left of the cow: a text label instead of an icon, on two lines so the button stays as
 * tall as the others, in the theme font with a dark outline like the rarity button. Width in percent of screen height,
 * like the buttons; font size and outline in virtual pixels.
 */
export const HUD_TUTORIAL_LABEL = 'Replay\nTutorial'
export const HUD_TUTORIAL_BUTTON_WIDTH = '22vh' as const
export const HUD_TUTORIAL_LABEL_FONT_SIZE = 30
export const HUD_TUTORIAL_LABEL_OUTLINE_PIXELS = 2


/** Gap between the top-right buttons, in virtual pixels. */
export const HUD_BUTTON_GAP = 12

/** Inset of DUCK's TopRight zone from the screen's top and right edges, in virtual pixels (its preset). */
export const HUD_ZONE_INSET = 8

/**
 * The panel holding all the top-right buttons together: a darker, see-through indigo than the buttons (the
 * popups' well color), a violet edge HUD_PANEL_BORDER wide, HUD_PANEL_PADDING inside it, and corners that follow the
 * buttons' (POPUP_RADIUS plus the padding). Virtual pixels.
 */
export const HUD_PANEL_PADDING = 12
export const HUD_PANEL_BORDER = 2
export const HUD_PANEL_COLOR = Color4.create(0.07, 0.06, 0.15, 0.8)

/**
 * Stacking of the top-right row: under the probe "+N" fly-ups normally, and lifted over the popup backdrop (9) but
 * under the tutorial panel (20) for the tutorial's last step, which spotlights the cow button.
 */
export const HUD_Z_INDEX = 3
export const HUD_SPOTLIGHT_Z_INDEX = 15

/**
 * The tutorial's spotlight on the cow button: a lime ring HUD_SPOTLIGHT_RING_GAP outside the button that breathes
 * out a further HUD_SPOTLIGHT_RING_PULSE every HUD_SPOTLIGHT_RING_PERIOD_SECONDS, and a caption under it,
 * right-aligned with the button. Virtual pixels.
 */
export const HUD_SPOTLIGHT_RING_GAP = 8
export const HUD_SPOTLIGHT_RING_PULSE = 10
export const HUD_SPOTLIGHT_RING_WIDTH = 5
export const HUD_SPOTLIGHT_RING_PERIOD_SECONDS = 1.2
export const HUD_SPOTLIGHT_CAPTION = 'Collect samples to earn a wearable!'
export const HUD_SPOTLIGHT_CAPTION_WIDTH = 720
export const HUD_SPOTLIGHT_CAPTION_HEIGHT = 60
export const HUD_SPOTLIGHT_CAPTION_GAP = 30
export const HUD_SPOTLIGHT_CAPTION_FONT_SIZE = 40

/**
 * The x2 button, first in the top-right panel while an admin has double samples on (`isDoubleSamples`): big outlined
 * "x2" text in the first rarity tier's light green (RARITY_COLOR_LOW) on an alien lime edge. Opens the double samples
 * popup. Font size and outline in virtual pixels.
 */
export const HUD_DOUBLE_SAMPLES_LABEL = 'x2'
export const HUD_DOUBLE_SAMPLES_FONT_SIZE = 72
export const HUD_DOUBLE_SAMPLES_OUTLINE_PIXELS = 3

/**
 * The double samples popup, opened from the x2 button: a title and one paragraph, sized like the rarity popup.
 * Virtual pixels.
 */
export const DOUBLE_SAMPLES_PANEL_WIDTH = 620
export const DOUBLE_SAMPLES_TITLE = 'Double Samples x2'
export const DOUBLE_SAMPLES_TEXT =
  'An admin has turned on double samples! Every probe gives the whole crew twice the samples while it lasts.'
/** Lines the paragraph wraps to, at RARITY_PARAGRAPH_FONT_SIZE in DOUBLE_SAMPLES_PANEL_WIDTH. */
export const DOUBLE_SAMPLES_TEXT_LINES = 3

/**
 * The rarity button, first in the top-right panel (after the x2 button while double samples are on): outlined text, centered. The rarity multiplier on top, the player count
 * under it, both in the rarity color (`rarityColor`: green, blue, purple as it rises). Width in percent of screen height like the buttons; font sizes and
 * outline in virtual pixels. When the multiplier changes, its line pops HUD_CREW_PULSE_SCALE times bigger and eases
 * back over HUD_CREW_PULSE_SECONDS.
 */
export const HUD_CREW_WIDTH = '25.3vh' as const
export const HUD_CREW_RARITY_FONT_SIZE = 36
export const HUD_CREW_PLAYERS_FONT_SIZE = 24
export const HUD_CREW_OUTLINE_PIXELS = 2
export const HUD_CREW_PULSE_SCALE = 1.3
export const HUD_CREW_PULSE_SECONDS = 0.6

/**
 * The daily bonus button between the rarity button and Replay Tutorial, styled like it: the bonus on top (today's
 * while it waits, gold; tomorrow's once claimed), "Available" (alien lime) or the countdown to 00:00 UTC under it.
 * While the bonus waits, its edge pulses from violet to gold and back every HUD_DAILY_PULSE_SECONDS. Width in percent
 * of screen height; font sizes in virtual pixels. Wider than the text needs on desktop: mobile's virtual canvas is
 * 720 tall, not 1080, so its text is 1.5 times bigger against the vh-sized buttons and "Daily Bonus +N" needs the room.
 */
export const HUD_DAILY_WIDTH = '30vh' as const
export const HUD_DAILY_BONUS_FONT_SIZE = 28
export const HUD_DAILY_STATUS_FONT_SIZE = 24
export const HUD_DAILY_PULSE_SECONDS = 1.2

/**
 * The payout "+N" under the Redeem Samples button whenever this player's sample total goes up, from anyone's probe or
 * the daily bonus. Increases within HUD_PAYOUT_MERGE_SECONDS of the last one add to the number shown and restart it,
 * so a busy crew shows one climbing number. Pops in, holds, then fades over its last HUD_PAYOUT_FADE_FRACTION.
 */
export const HUD_PAYOUT_SECONDS = 1.4
export const HUD_PAYOUT_MERGE_SECONDS = 0.6
export const HUD_PAYOUT_FADE_FRACTION = 0.4
export const HUD_PAYOUT_POP_FRACTION = 0.15
export const HUD_PAYOUT_FONT_SIZE = 40
export const HUD_PAYOUT_OUTLINE_PIXELS = 2
/** Box the text is centered in, and its gap below the button, in virtual pixels. */
export const HUD_PAYOUT_WIDTH = 220
export const HUD_PAYOUT_HEIGHT = 60
export const HUD_PAYOUT_GAP = 4

// MARK: Redeem

/**
 * The cow window: the kit's Tabs (Rewards, Cows) on a dimmed backdrop, no frame of its own. Fixed size in
 * virtual pixels (the canvas is 1920 x 1080), so both tabs share one size.
 */
export const REDEEM_WINDOW_WIDTH = 1200
export const REDEEM_WINDOW_HEIGHT = 820
/**
 * The cow window's tab handles: the active tab's height (the kit's default is 44) and label size. Sized as
 * touch targets for mobile, as tall as the close button that shares their row.
 */
export const REDEEM_TAB_HEIGHT = POPUP_CLOSE_SIZE
export const REDEEM_TAB_FONT_SIZE = 24
/** Kit font sizes (theme base px; the kit adds a little at large screens). */
export const REDEEM_SUMMARY_FONT_SIZE = 26
export const REDEEM_TEXT_FONT_SIZE = 16
export const REDEEM_SMALL_FONT_SIZE = 13

/** Corner radius of cards; pills are fully round. Virtual pixels. */
export const REDEEM_CARD_RADIUS = 12
export const REDEEM_PILL_HEIGHT = 28

/** Gap between the goal card and the daily bonus card. Virtual pixels. */
export const REDEEM_CARD_GAP = 24

/**
 * The Rewards tab's goal card: the one wearable reward, its picture at the left (the wearable's own thumbnail,
 * `wearables/alien_head_thumbnail.png`, shrunk with tools/shrink_ui_image.py), then its name, tagline and a bar
 * filling toward SAMPLE_REWARD_GOAL. Width is a percent of the tab, the rest virtual pixels.
 */
export const REDEEM_REWARD_NAME = 'Alien Head'
export const REDEEM_REWARD_TAGLINE = 'Be an alien anywhere!'
export const REDEEM_REWARD_IMAGE = 'assets/images/ui/alien_head_thumbnail.png'
export const REDEEM_GOAL_WIDTH_PERCENT = 88
export const REDEEM_GOAL_PADDING = 24
export const REDEEM_GOAL_PORTRAIT_SIZE = 280
/** Gap between the picture and the text, and between the text lines. */
export const REDEEM_GOAL_SECTION_GAP = 32
export const REDEEM_GOAL_LINE_GAP = 10
export const REDEEM_GOAL_TITLE_FONT_SIZE = 44
export const REDEEM_GOAL_TAGLINE_FONT_SIZE = 26
export const REDEEM_GOAL_BAR_HEIGHT = 44
export const REDEEM_GOAL_BAR_FONT_SIZE = 20
/** The round lock (or gift, once unlocked) badge on the picture's top-right corner, and its icon. */
export const REDEEM_GOAL_BADGE_SIZE = 56
export const REDEEM_GOAL_BADGE_ICON_SIZE = 28

/**
 * The daily bonus card under the track (`samples/daily.ts`): status on the left, a chip per streak day (+40 to +200)
 * in the middle, the countdown to 00:00 UTC on the right. As tall as its text (the kit scales fonts up on big screens),
 * at least REDEEM_DAILY_MIN_HEIGHT. Virtual pixels, width in percent of the tab.
 */
export const REDEEM_DAILY_WIDTH_PERCENT = 88
export const REDEEM_DAILY_MIN_HEIGHT = 120
export const REDEEM_DAILY_PADDING = 18
export const REDEEM_DAILY_PADDING_Y = 16
/** Gap between the status lines, and between the status and the chips. */
export const REDEEM_DAILY_LINE_GAP = 6
export const REDEEM_DAILY_SECTION_GAP = 24
export const REDEEM_DAILY_CHIP_WIDTH = 62
export const REDEEM_DAILY_CHIP_HEIGHT = 34
export const REDEEM_DAILY_CHIP_GAP = 8
export const REDEEM_DAILY_TITLE_FONT_SIZE = 20
export const REDEEM_DAILY_TIMER_FONT_SIZE = 26

// MARK: Cow collection

/**
 * Cards in the Cows tab, one per COW_TYPES row, rarest last. Virtual pixels. Portraits come from
 * tools/render_cow_portraits.py, all at one scale (the mini cow stands small); a kind not found yet shows its
 * portrait as a silhouette.
 */
export const COWS_PER_ROW = 4
export const COWS_CARD_WIDTH = 210
export const COWS_CARD_GAP = 16
export const COWS_CARD_PADDING = 12
export const COWS_PORTRAIT_SIZE = 160
export const COWS_NAME_FONT_SIZE = 18
/** Backing behind each portrait: lighter than the card, so a silhouette stands out against it. */
export const COWS_PORTRAIT_BACKING = Color4.create(0.24, 0.22, 0.45, 1)
/** Tint over an unfound kind's portrait (multiplies the image): near black, so only the outline shows. */
export const COWS_SILHOUETTE_COLOR = Color4.create(0.03, 0.025, 0.08, 1)

// MARK: Stats

/**
 * The cow window's Stats tab: one card per lifetime count (gifts eaten, corn eaten, tabloids read, cows probed, times crashed), stacked
 * and centered. Card width, height, the gap between cards and the side padding inside each, in virtual pixels.
 */
export const STATS_CARD_WIDTH = 640
export const STATS_CARD_HEIGHT = 88
export const STATS_CARD_GAP = 16
export const STATS_CARD_PADDING_X = 28

// MARK: Admin panel

/** The admin panel on the right edge, shown only to ADMIN_ADDRESSES wallets (src/admin/). Virtual pixels. */
export const ADMIN_PANEL_WIDTH = 360
export const ADMIN_PANEL_PADDING = 14
export const ADMIN_TITLE_FONT_SIZE = 22
export const ADMIN_ROW_FONT_SIZE = 18
export const ADMIN_ROW_HEIGHT = 52
export const ADMIN_TOGGLE_HEIGHT = 32
/** The minus and plus buttons of a count row, and their icons. */
export const ADMIN_STEP_BUTTON_SIZE = 34
export const ADMIN_STEP_ICON_SIZE = 18

// MARK: Probe targets

/** Diameter of each probe minigame circle, in virtual pixels. */
export const PROBE_TARGET_SIZE = 140
/**
 * The circle to hit (warm amber, which stands out from the pale sky, grey ship and green
 * planet), the inner circle that grows to fill it as its time runs out (hot magenta, like the
 * probe rings), and a white outline that keeps the edge readable over anything.
 * Opaque. The first version was green (0.3, 0.85, 0.45) and purple (0.6, 0.25, 0.9).
 */
export const PROBE_TARGET_OUTER_COLOR = Color4.create(1, 0.72, 0.1, 1)
export const PROBE_TARGET_INNER_COLOR = Color4.create(0.9, 0.15, 0.55, 1)
export const PROBE_TARGET_OUTLINE_COLOR = Color4.create(1, 1, 1, 1)
export const PROBE_TARGET_OUTLINE_WIDTH = 5

/**
 * Tap hint: a pointing hand at each circle's bottom right, pointing up-left toward its middle (the art points that
 * way, its fingertip near the image's top-left corner; same sheet as the HUD icons, original in references/ui/).
 * Size is virtual pixels; the offset places the image's top-left corner from the circle's
 * top-left as a fraction of the circle's size, so the fingertip overlaps the circle.
 * Its dark outline reads against the pale sky and the amber circle alike.
 */
export const PROBE_TARGET_HAND_IMAGE = 'assets/images/ui/icon_hand.png'
export const PROBE_TARGET_HAND_SIZE = 96
export const PROBE_TARGET_HAND_OFFSET = 0.55

// MARK: Settings

/** Settings popup width; its height fits its rows. Virtual pixels. */
export const SETTINGS_PANEL_WIDTH = 720

/** Padding inside the settings popup, in virtual pixels. */
export const SETTINGS_PADDING = 28

/** Title row height inside the settings popup, and the title's kit font size. */
export const SETTINGS_HEADER_HEIGHT = POPUP_CLOSE_SIZE
export const SETTINGS_TITLE_FONT_SIZE = 28

/** Each setting row (a card): height, gap between rows, label size and toggle track height, in virtual pixels. */
export const SETTINGS_ROW_HEIGHT = 72
export const SETTINGS_ROW_GAP = 12
export const SETTINGS_ROW_FONT_SIZE = 20
export const SETTINGS_TOGGLE_HEIGHT = 40

// MARK: Reward sent

/**
 * The reward sent popup (rewardSent.layer.tsx), shown once when the server reports the wearable was assigned to this
 * player: width (its height fits its content), padding, title, the wearable's picture (REDEEM_REWARD_IMAGE), the
 * line under it and the OK button. Virtual pixels.
 */
export const REWARD_SENT_PANEL_WIDTH = 640
export const REWARD_SENT_PADDING = 28
export const REWARD_SENT_GAP = 18
export const REWARD_SENT_TITLE = 'Reward unlocked!'
export const REWARD_SENT_TITLE_FONT_SIZE = 32
export const REWARD_SENT_IMAGE_SIZE = 220
export const REWARD_SENT_TEXT = 'Your Alien Head is on its way to your wallet.'
export const REWARD_SENT_TEXT_FONT_SIZE = 22
export const REWARD_SENT_BUTTON_WIDTH = 260
export const REWARD_SENT_BUTTON_HEIGHT = 80
export const REWARD_SENT_BUTTON_FONT_SIZE = 28

// MARK: Rarity

/**
 * Rarity text colors by the crew's multiplier (`rarityColor` in rarity.layer.tsx): light green at x1, blue at
 * RARITY_COLOR_MID_LUCK, purple at COW_LUCK_MAX, blended in between. Used on the HUD rarity button and the popup.
 */
export const RARITY_COLOR_LOW = Color4.create(0.62, 1, 0.55, 1)
export const RARITY_COLOR_MID = Color4.create(0.4, 0.7, 1, 1)
export const RARITY_COLOR_HIGH = Color4.create(0.78, 0.45, 1, 1)
export const RARITY_COLOR_MID_LUCK = 2

/**
 * The rarity popup (rarity.layer.tsx), opened from the top-right rarity button: width (its height fits its content),
 * padding, title row, wrapped paragraphs (each a fixed number of lines tall, RARITY_PARAGRAPH_LINE_HEIGHT each), and
 * the row of crew size chips. Virtual pixels.
 */
export const RARITY_PANEL_WIDTH = 720
export const RARITY_PADDING = 28
export const RARITY_HEADER_HEIGHT = POPUP_CLOSE_SIZE
export const RARITY_TITLE_FONT_SIZE = 28
export const RARITY_PARAGRAPH_FONT_SIZE = 20
export const RARITY_PARAGRAPH_LINE_HEIGHT = 28
export const RARITY_PARAGRAPH_GAP = 16
export const RARITY_CHIP_HEIGHT = 84
export const RARITY_CHIP_GAP = 10
export const RARITY_CHIP_VALUE_FONT_SIZE = 26
export const RARITY_CHIP_LABEL_FONT_SIZE = 14

// MARK: Tutorial

/**
 * One flipbook frame: an image path, or `{ src, xmirror: true }` to show that image
 * flipped left to right (done with UVs, so no mirrored copy of the file is needed).
 */
export type TutorialFrame = string | { src: string; xmirror?: boolean }

/**
 * One tutorial page, played as a looping flipbook.
 * - `title`: optional text shown above the image.
 * - `frames`: the page's frames (see TutorialFrame). A single frame is a still page;
 *   an empty list is a text-only page with its title centered in the panel.
 * - `sequence`: indices into `frames`, in play order; repeats are fine
 *   (`[0, 1, 2, 1]` ping-pongs). Defaults to every frame in order. Bad indices are skipped.
 * - `fps`: frames of `sequence` shown per second. Defaults to TUTORIAL_DEFAULT_FPS.
 * - `aspect`: the images' width ÷ height (1920x1080 is 16 / 9). The scene cannot read
 *   a texture's size, so leave it out only when they match TUTORIAL_DEFAULT_ASPECT.
 */
export type TutorialPage = {
  title?: string
  frames: TutorialFrame[]
  sequence?: number[]
  fps?: number
  aspect?: number
}

/** Width ÷ height used for any tutorial page that does not set its own `aspect`. */
export const TUTORIAL_DEFAULT_ASPECT = 1

/** Flipbook speed for any tutorial page that does not set its own `fps`. */
export const TUTORIAL_DEFAULT_FPS = 6

/**
 * Tutorial pages, shown in this order. After the last one the panel leaves and the tutorial spotlights the cow
 * button over the dimmed backdrop (HUD_SPOTLIGHT_*); clicking it ends the tutorial. Files live in
 * assets/images/tutorial/ and are numbered to match; the scene cannot list a folder at runtime, so add new pages here.
 * Frames are picked by index in `sequence`; repeat an index to hold it longer.
 */
export const TUTORIAL_PAGES: TutorialPage[] = [
  {
    title: 'Balance the UFO to fly!',
    // Ship rocking: center, right, mirrored center, mirrored right.
    frames: [
      'assets/images/tutorial/TutCenter.png',
      'assets/images/tutorial/TutRight.png',
      { src: 'assets/images/tutorial/TutCenter.png', xmirror: true },
      { src: 'assets/images/tutorial/TutRight.png', xmirror: true }
    ],
    sequence: [0, 1, 2, 3],
    fps: 1.25,
    aspect: 4 / 3
  },
  {
    title: 'Unwanted cargo knocks you off course!',
    // A gift slides into the alien, who loses their footing.
    frames: ['assets/images/tutorial/TutGift1.png', 'assets/images/tutorial/TutGift2.png'],
    sequence: [0, 1],
    fps: 1.25,
    aspect: 4 / 3
  },
  {
    title: 'Camera follows the ship!',
    frames: ['assets/images/tutorial/cameraman1.png', 'assets/images/tutorial/cameraman2.png'],
    sequence: [0, 1],
    fps: 1.25,
    aspect: 16 / 9
  },
  {
    title: 'Abduct cows for samples!',
    // Probe frames alternate back and forth.
    frames: [
      'assets/images/tutorial/alien_cow_probe_flipbook_frame_1.png',
      'assets/images/tutorial/alien_cow_probe_flipbook_frame_2.png'
    ],
    sequence: [0, 1],
    fps: 1.25,
    aspect: 3 / 2
  }
]

/**
 * After the opening fly-in, how long to wait for the player's save (which says whether they have finished the
 * tutorial before) before showing the tutorial anyway.
 */
export const TUTORIAL_SEEN_WAIT_SECONDS = 5

/** Padding inside the tutorial popup, in virtual pixels. The image fits inside it. */
export const TUTORIAL_PADDING = 16

/** Height of the title row above a tutorial image, when the page has a title. */
export const TUTORIAL_TITLE_HEIGHT = 112

/** Theme-base px for the tutorial title and text-only pages (theme h2 is 24). */
export const TUTORIAL_TITLE_FONT_SIZE = 52

/** Theme-base px for the Next label (theme default is 14). */
export const TUTORIAL_BUTTON_FONT_SIZE = 32

/** Gap between the tutorial title, image and button row. */
export const TUTORIAL_BUTTON_GAP = 12
/** The panel grows to this scale and back each time the page changes. */
export const TUTORIAL_PAGE_PULSE_SCALE = 1.04
/** Seconds for the page-change pulse, grow and shrink together. */
export const TUTORIAL_PAGE_PULSE_SECONDS = 0.2

/** Next button size, in virtual pixels. */
export const TUTORIAL_BUTTON_WIDTH = 350
export const TUTORIAL_BUTTON_HEIGHT = 98

// MARK: Probe reward fly-up

/** Seconds for a "+N" to travel from a hit circle to the Redeem Samples button. */
export const PROBE_REWARD_FLY_SECONDS = 0.8
/** Share of the flight spent popping up in place before it heads for the button. */
export const PROBE_REWARD_POP_FRACTION = 0.2
/** Font size at full size, in virtual pixels; it pops to `POP_SCALE` and shrinks to `END_SCALE` on arrival. */
export const PROBE_REWARD_FONT_SIZE = 84
export const PROBE_REWARD_POP_SCALE = 1.25
export const PROBE_REWARD_END_SCALE = 0.6
/**
 * Text color (light blue, gold for a golden cow's doubled samples), and the dark outline drawn as offset copies
 * behind it (UI text has no outline).
 */
export const PROBE_REWARD_COLOR = Color4.create(0.55, 0.85, 1, 1)
export const PROBE_REWARD_GOLDEN_COLOR = Color4.create(1, 0.85, 0.2, 1)
export const PROBE_REWARD_OUTLINE_COLOR = Color4.create(0.08, 0.05, 0.12, 1)
export const PROBE_REWARD_OUTLINE_PIXELS = 3

/**
 * "Daily Bonus! +N", in PROBE_REWARD_GOLDEN_COLOR, when this player's probe claims the daily bonus (`samples/daily.ts`).
 * It starts PROBE_DAILY_BONUS_RISE_PERCENT of the screen height above the circle that claimed it, so it clears that
 * probe's own "+N", plays the reward chime, holds in place for PROBE_DAILY_BONUS_HOLD_FRACTION of its flight so it can be read, then flies to
 * the Redeem Samples button like the others.
 */
export const PROBE_DAILY_BONUS_FONT_SIZE = 64
export const PROBE_DAILY_BONUS_FLY_SECONDS = 3
export const PROBE_DAILY_BONUS_HOLD_FRACTION = 0.75
export const PROBE_DAILY_BONUS_RISE_PERCENT = 12

// MARK: Cow samples bar

/** Bar at the bottom of the screen showing the samples the cow has left, while it is aboard. */
export const COW_SAMPLES_BAR_WIDTH_PERCENT = 40
export const COW_SAMPLES_BAR_HEIGHT = 28
/** Gap from the bottom of the screen, in percent of its height: clear of the debug button below. */
export const COW_SAMPLES_BAR_BOTTOM_PERCENT = 9
/** Hot magenta, like the probe circles' inner fill. */
export const COW_SAMPLES_BAR_COLOR = Color4.create(0.9, 0.15, 0.55, 1)
/**
 * Title above the bar: the cow's name (`CowType.name`), outlined like the probe rewards so it reads over the 3D view.
 * A golden cow's name gets this prefix and turns POPUP_COLOR_GOLD.
 */
export const COW_SAMPLES_GOLDEN_PREFIX = 'Golden '
export const COW_SAMPLES_TITLE_FONT_SIZE = 28
export const COW_SAMPLES_TITLE_HEIGHT = 40
export const COW_SAMPLES_TITLE_COLOR = Color4.create(1, 1, 1, 1)
export const COW_SAMPLES_TITLE_OUTLINE_COLOR = Color4.create(0.08, 0.05, 0.12, 1)
export const COW_SAMPLES_TITLE_OUTLINE_PIXELS = 2
