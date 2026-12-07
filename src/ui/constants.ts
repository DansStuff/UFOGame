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

/** Size of the tutorial and redeem popups, centered on the screen, as a share of screen width and height. */
export const POPUP_PANEL_WIDTH = '75vw'
export const POPUP_PANEL_HEIGHT = '75vh'

// MARK: HUD buttons

/** Side of each square top-right icon button (Redeem Samples, Settings), in percent of screen height. */
export const HUD_BUTTON_SIZE_VH = 12
export const HUD_BUTTON_SIZE = `${HUD_BUTTON_SIZE_VH}vh` as const

/** Side of the icon inside each top-right button. */
export const HUD_BUTTON_ICON_SIZE = '7.5vh'

/** Gap between the top-right buttons, in virtual pixels. */
export const HUD_BUTTON_GAP = 12

/** Inset of DUCK's TopRight zone from the screen's top and right edges, in virtual pixels (its preset). */
export const HUD_ZONE_INSET = 8

// MARK: Redeem

/** Padding inside the redeem samples window, in virtual pixels. */
export const REDEEM_PADDING = 24

/** Title row height inside the redeem samples window. */
export const REDEEM_HEADER_HEIGHT = 64

/** Text sizes in the redeem window, in virtual pixels. */
export const REDEEM_TOTAL_FONT_SIZE = 40
export const REDEEM_TEXT_FONT_SIZE = 24

/** Reward cards above the track. Width is a percent of the window's inner width; height and gaps are virtual pixels. */
export const REDEEM_CARD_WIDTH_PERCENT = 18
export const REDEEM_CARD_HEIGHT = 220
export const REDEEM_CARD_GAP = 12
export const REDEEM_CARD_ICON_SIZE = 64

/** The track: its inset from each side (percent), bar thickness, end ticks and tier pips (virtual pixels). */
export const REDEEM_TRACK_INSET_PERCENT = 6
export const REDEEM_TRACK_HEIGHT = 16
export const REDEEM_TICK_WIDTH = 6
export const REDEEM_TICK_HEIGHT = 44
export const REDEEM_TIER_PIP_SIZE = 32

/** The progress marker riding the track: the alien head, rendered by `tools/render_ui_alien_head.py`. */
export const REDEEM_MARKER_IMAGE = 'assets/images/ui/alien_head.png'
export const REDEEM_MARKER_SIZE = 96

/**
 * The kit's Tabs under the window's title: Rewards (the redeem track) and Cows (the collection). These match
 * the kit's own sizes, not set here: its tab bar height (the active tab) and its padding above and below the
 * tab panel's content. Virtual pixels. Recheck them when updating the kit.
 */
export const REDEEM_TABS_BAR_HEIGHT = 44
export const REDEEM_TABS_PANEL_PADDING_Y = 16

// MARK: Cow collection

/**
 * Cards in the Cows tab, one per COW_TYPES row, rarest last. Virtual pixels. Portraits come from
 * tools/render_cow_portraits.py; a kind not found yet shows its portrait as a dark silhouette.
 */
export const COWS_PER_ROW = 4
export const COWS_CARD_WIDTH = 210
export const COWS_CARD_GAP = 16
export const COWS_CARD_PADDING = 10
export const COWS_PORTRAIT_SIZE = 170
export const COWS_NAME_FONT_SIZE = 26
export const COWS_TEXT_FONT_SIZE = 20
/** Tint over an unfound kind's portrait (multiplies the image). */
export const COWS_SILHOUETTE_COLOR = { r: 0, g: 0, b: 0, a: 0.85 }
/** Card trim and label for a kind found golden. */
export const COWS_GOLD_COLOR = { r: 1, g: 0.78, b: 0.25, a: 1 }

// MARK: Admin panel

/** The admin panel on the right edge, shown only to ADMIN_ADDRESSES wallets (src/admin/). Virtual pixels. */
export const ADMIN_PANEL_WIDTH = 300
export const ADMIN_PANEL_PADDING = 14
export const ADMIN_TITLE_FONT_SIZE = 22
export const ADMIN_ROW_FONT_SIZE = 18
export const ADMIN_ROW_HEIGHT = 52
export const ADMIN_TOGGLE_HEIGHT = 32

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
 * Tap hint: a pointing hand at each circle's bottom right, pointing in toward its middle.
 * Size is virtual pixels; the offset places the icon's top-left corner from the circle's
 * top-left as a fraction of the circle's size, so the fingertip overlaps the circle.
 * Dark, to read against the pale sky and the amber circle alike.
 */
export const PROBE_TARGET_HAND_SIZE = 96
export const PROBE_TARGET_HAND_OFFSET = 0.55
/** Degrees the icon is turned. The stock glyph points up; -45 points it up-left. */
export const PROBE_TARGET_HAND_ROTATION_DEGREES = -45
export const PROBE_TARGET_HAND_COLOR = Color4.create(0.1, 0.08, 0.16, 1)

// MARK: Settings

/** Settings popup size: a smaller centered panel than the tutorial, since it only holds a few rows. */
export const SETTINGS_PANEL_WIDTH = '50vw'
export const SETTINGS_PANEL_HEIGHT = '50vh'

/** Padding inside the settings popup, in virtual pixels. */
export const SETTINGS_PADDING = 24

/** Title row height inside the settings popup. */
export const SETTINGS_HEADER_HEIGHT = 64

/** Replay tutorial button in the settings popup, in virtual pixels. */
export const SETTINGS_BUTTON_WIDTH = 320
export const SETTINGS_BUTTON_HEIGHT = 64

/** Height of each setting row, its label size and its toggle's track height, in virtual pixels. */
export const SETTINGS_ROW_HEIGHT = 80
export const SETTINGS_ROW_FONT_SIZE = 24
export const SETTINGS_TOGGLE_HEIGHT = 44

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
 * Tutorial pages, shown in this order. Files live in assets/images/tutorial/ and are
 * numbered to match; the scene cannot list a folder at runtime, so add new pages here.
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
  },
  { title: 'Redeem (coming soon)', frames: [] }
]

/** Padding inside the tutorial popup, in virtual pixels. The image fits inside it. */
export const TUTORIAL_PADDING = 16

/** Height of the title row above a tutorial image, when the page has a title. */
export const TUTORIAL_TITLE_HEIGHT = 112

/** Theme-base px for the tutorial title and text-only pages (theme h2 is 24). */
export const TUTORIAL_TITLE_FONT_SIZE = 52

/** Theme-base px for the Next / Done label (theme default is 14). */
export const TUTORIAL_BUTTON_FONT_SIZE = 32

/** Gap between the tutorial title, image and button row. */
export const TUTORIAL_BUTTON_GAP = 12
/** The panel grows to this scale and back each time the page changes. */
export const TUTORIAL_PAGE_PULSE_SCALE = 1.04
/** Seconds for the page-change pulse, grow and shrink together. */
export const TUTORIAL_PAGE_PULSE_SECONDS = 0.2

/** Next / Done button size, in virtual pixels. */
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
/** Text color, and the dark outline drawn as offset copies behind it (UI text has no outline). */
export const PROBE_REWARD_COLOR = Color4.create(1, 0.85, 0.2, 1)
export const PROBE_REWARD_OUTLINE_COLOR = Color4.create(0.08, 0.05, 0.12, 1)
export const PROBE_REWARD_OUTLINE_PIXELS = 3

// MARK: Cow samples bar

/** Bar at the bottom of the screen showing the samples the cow has left, while it is aboard. */
export const COW_SAMPLES_BAR_WIDTH_PERCENT = 40
export const COW_SAMPLES_BAR_HEIGHT = 28
/** Gap from the bottom of the screen, in percent of its height: clear of the debug button below. */
export const COW_SAMPLES_BAR_BOTTOM_PERCENT = 9
/** Hot magenta, like the probe circles' inner fill. */
export const COW_SAMPLES_BAR_COLOR = Color4.create(0.9, 0.15, 0.55, 1)
/** Title above the bar, outlined like the probe rewards so it reads over the 3D view. */
export const COW_SAMPLES_TITLE = 'Samples remaining'
export const COW_SAMPLES_TITLE_FONT_SIZE = 28
export const COW_SAMPLES_TITLE_HEIGHT = 40
export const COW_SAMPLES_TITLE_COLOR = Color4.create(1, 1, 1, 1)
export const COW_SAMPLES_TITLE_OUTLINE_COLOR = Color4.create(0.08, 0.05, 0.12, 1)
export const COW_SAMPLES_TITLE_OUTLINE_PIXELS = 2
