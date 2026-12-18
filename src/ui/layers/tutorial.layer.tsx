import { AssetLoad, engine } from '@dcl/sdk/ecs'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  Background,
  ButtonText,
  Column,
  H2,
  Layer,
  Pulse,
  Row,
  ZoneType,
  playOnce,
  sizeValueToPixels
} from '@stom66/dcl-ui-component-kit'
import { playSfx, withClick } from '../../sfx'
import { popupBackdropLayer } from './popupBackdrop.layer'
import {
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_ON_ACCENT,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_PANEL_HEIGHT,
  POPUP_RADIUS,
  POPUP_PANEL_WIDTH,
  TUTORIAL_BUTTON_FONT_SIZE,
  TUTORIAL_BUTTON_GAP,
  TUTORIAL_PAGE_PULSE_SCALE,
  TUTORIAL_PAGE_PULSE_SECONDS,
  TUTORIAL_BUTTON_HEIGHT,
  TUTORIAL_BUTTON_WIDTH,
  TUTORIAL_DEFAULT_ASPECT,
  TUTORIAL_DEFAULT_FPS,
  TUTORIAL_PAGES,
  TUTORIAL_PADDING,
  TUTORIAL_TITLE_FONT_SIZE,
  TUTORIAL_TITLE_HEIGHT
} from '../constants'
import type { TutorialFrame, TutorialPage } from '../constants'

/**
 * Largest box with the page's aspect that fits the space left in the popup
 * after padding, the title row (when there is one) and the button row. Virtual pixels.
 */
function fitTutorialImage(aspect: number, hasTitle: boolean): { width: number; height: number } {
  const zoneWidth = sizeValueToPixels(POPUP_PANEL_WIDTH) ?? 0
  const zoneHeight = sizeValueToPixels(POPUP_PANEL_HEIGHT) ?? 0
  const maxWidth = Math.max(1, zoneWidth - TUTORIAL_PADDING * 2)
  const titleSpace = hasTitle ? TUTORIAL_TITLE_HEIGHT + TUTORIAL_BUTTON_GAP : 0
  const maxHeight = Math.max(
    1,
    zoneHeight - TUTORIAL_PADDING * 2 - titleSpace - TUTORIAL_BUTTON_GAP - TUTORIAL_BUTTON_HEIGHT
  )
  const ratio = aspect > 0 ? aspect : TUTORIAL_DEFAULT_ASPECT
  if (maxWidth / maxHeight > ratio) {
    return { width: Math.floor(maxHeight * ratio), height: Math.floor(maxHeight) }
  }
  return { width: Math.floor(maxWidth), height: Math.floor(maxWidth / ratio) }
}

/** Play order for a page: its `sequence` minus out-of-range indices, else every frame in order. */
function pageSequence(page: TutorialPage): number[] {
  const valid = (page.sequence ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < page.frames.length)
  return valid.length > 0 ? valid : page.frames.map((_, i) => i)
}

/** UiBackground UVs, bottom-left vertex first, clockwise. Mirrored swaps left and right. */
const UVS_NORMAL = [0, 0, 0, 1, 1, 1, 1, 0]
const UVS_XMIRROR = [1, 0, 1, 1, 0, 1, 0, 0]

function frameSrc(frame: TutorialFrame): string {
  return typeof frame === 'string' ? frame : frame.src
}

function frameXMirror(frame: TutorialFrame): boolean {
  return typeof frame !== 'string' && frame.xmirror === true
}

/** Index into `page.frames` to show `elapsed` seconds into the page, or -1 for none. The sequence loops. */
function pageFrameIndex(page: TutorialPage, elapsed: number): number {
  const sequence = pageSequence(page)
  if (sequence.length === 0) return -1
  const fps = page.fps !== undefined && page.fps > 0 ? page.fps : TUTORIAL_DEFAULT_FPS
  const step = Math.floor(elapsed * fps) % sequence.length
  return sequence[step]
}

/** Loads every tutorial frame image up front, like the sound preloads, so no page opens on blank frames. */
export function preloadTutorialImages(): void {
  const assets: string[] = []
  for (const page of TUTORIAL_PAGES) {
    for (const frame of page.frames) {
      const src = frameSrc(frame)
      if (!assets.includes(src)) assets.push(src)
    }
  }
  if (assets.length === 0) return
  AssetLoad.create(engine.addEntity(), { assets })
}

const FRAME_SHOWN ={ r: 1, g: 1, b: 1, a: 1 }
const FRAME_HIDDEN = { r: 1, g: 1, b: 1, a: 0 }

// MARK: TutorialLayer
/** DUCK playback id for the page-change pulse. */
const PAGE_PULSE_ID = 'tutorial_page_pulse'

/**
 * Centered tutorial popup in the popup palette, POPUP_PANEL_WIDTH x POPUP_PANEL_HEIGHT on the FullScreen zone,
 * over the dimmed popup backdrop (`popupBackdropLayer`),
 * with one page image and a Next button. Next on the last page starts the last step: the panel slides away, the
 * backdrop stays, and src/ui/behaviors.ts lifts the top-right row over it with the cow button spotlit
 * (`hudButtonsLayer.setRedeemSpotlight`); clicking the cow button calls `finish()`, which ends the tutorial.
 * Hidden until src/ui/behaviors.ts opens it when the camera fly-in lands, for a player who has not finished it before.
 * The image keeps its aspect and is centered in the space above the button. Each page is a
 * looping flipbook (see TutorialPage); src/ui/behaviors.ts advances it with tick(). All of a
 * page's frames are drawn stacked and the flipbook only changes which one is opaque.
 */
class TutorialLayer extends Layer {
  private page = 0
  /** Seconds since the current page appeared. Drives its flipbook. */
  private elapsed = 0
  /** The last step: the panel is gone and the tutorial waits for a click on the spotlit cow button. */
  private spotlightingRedeem = false
  private finishedListeners: Array<() => void> = []

  constructor() {
    super({
      id: 'tutorial',
      zone: ZoneType.FullScreen,
      canBeHidden: true,
      startHidden: true,
      zIndex: 20
    })
  }

  /** True from open() until the tutorial ends, the cow-button step included. */
  get isOpen(): boolean {
    return this.isPanelOpen || this.spotlightingRedeem
  }

  /** True while the page panel is up. */
  get isPanelOpen(): boolean {
    return !this.visibility.isHidden
  }

  /** True during the last step, while the cow button is spotlit and waits for a click. */
  get isSpotlightingRedeem(): boolean {
    return this.spotlightingRedeem
  }

  /** Calls `listener` each time the player finishes the tutorial by clicking the spotlit cow button. */
  onFinished(listener: () => void): void {
    this.finishedListeners.push(listener)
  }

  /** Shows the tutorial from its first page. */
  open(): void {
    if (TUTORIAL_PAGES.length === 0) return
    if (!this.isPanelOpen) playSfx('uiWhooshIn')
    this.page = 0
    this.elapsed = 0
    this.spotlightingRedeem = false
    // No click handler: the pages close only through their own button, and the last step only through the cow button.
    popupBackdropLayer.open('tutorial')
    this.show()
  }

  /** Ends the tutorial from its last step. Called when the spotlit cow button is clicked; does nothing otherwise. */
  finish(): void {
    if (!this.spotlightingRedeem) return
    this.spotlightingRedeem = false
    popupBackdropLayer.close('tutorial')
    for (const listener of this.finishedListeners) listener()
  }

  private next(): void {
    if (this.page >= TUTORIAL_PAGES.length - 1) {
      // The backdrop stays held for the cow-button step.
      playSfx('uiWhooshOut')
      this.spotlightingRedeem = true
      this.hide()
      return
    }
    this.page++
    this.elapsed = 0
    playOnce(PAGE_PULSE_ID)
  }

  /** Advances the current page's flipbook. Called once per frame. */
  tick(dt: number): void {
    if (this.isOpen) this.elapsed += dt
  }

  protected body() {
    const page = TUTORIAL_PAGES[this.page]
    const frames = page?.frames ?? []
    const shownFrame = page ? pageFrameIndex(page, this.elapsed) : -1
    const title = page?.title ?? ''
    const hasImage = shownFrame >= 0
    // A text-only page shows its title centered where the image would be.
    const titleOnTop = title !== '' && hasImage
    const size = fitTutorialImage(page?.aspect ?? TUTORIAL_DEFAULT_ASPECT, titleOnTop)
    return (
      // Idle until next() fires it once. Pulse resizes the panel itself, so the frame
      // swells and settles while the image and text keep their size.
      <Pulse
        key="tutorial_page_pulse"
        id={PAGE_PULSE_ID}
        playing={false}
        looping={false}
        burstCount={1}
        duration={TUTORIAL_PAGE_PULSE_SECONDS}
        scaleMin={1}
        scaleMax={TUTORIAL_PAGE_PULSE_SCALE}
      >
        <Column
          key="tutorial_popup"
          width={POPUP_PANEL_WIDTH}
          height={POPUP_PANEL_HEIGHT}
          // The Pulse wrapper keeps the unscaled size; without this the panel shrinks back
          // to it along the wrapper's row axis and only grows vertically.
          flexShrink={0}
          spacing={0}
          padding={TUTORIAL_PADDING}
          alignItems="center"
          pointerFilter="block"
        >
          <Background
            key="tutorial_chrome"
            backgroundColor={POPUP_COLOR_PANEL}
            borderColor={POPUP_COLOR_EDGE}
            borderRadius={POPUP_RADIUS}
            borderWidth={2}
          />
          {titleOnTop ? (
            <H2
              key="tutorial_title"
              value={title}
              width="100%"
              height={TUTORIAL_TITLE_HEIGHT}
              fontSize={TUTORIAL_TITLE_FONT_SIZE}
              margin={{ bottom: TUTORIAL_BUTTON_GAP }}
              font="sans-serif"
              fontColor={POPUP_COLOR_TEXT}
              textAlign="middle-center"
            />
          ) : null}
          <UiEntity
            key="tutorial_image_area"
            uiTransform={{ width: '100%', flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
          >
            {hasImage ? (
              // Every frame stays mounted on its own texture, stacked in one box; only the
              // current one is opaque. Swapping a single image's src blanked for a frame.
              // Same playback id as the panel's Pulse, so the image swells in step with it.
              <Pulse
                key="tutorial_image_pulse"
                id={PAGE_PULSE_ID}
                playing={false}
                looping={false}
                burstCount={1}
                duration={TUTORIAL_PAGE_PULSE_SECONDS}
                scaleMin={1}
                scaleMax={TUTORIAL_PAGE_PULSE_SCALE}
              >
                <UiEntity key="tutorial_image" uiTransform={{ width: size.width, height: size.height, flexShrink: 0 }}>
                  {frames.map((frame, i) => (
                    <UiEntity
                      key={`tutorial_frame_${this.page}_${i}`}
                      uiTransform={{
                        width: '100%',
                        height: '100%',
                        positionType: 'absolute',
                        position: { left: 0, top: 0 }
                      }}
                      uiBackground={{
                        textureMode: 'stretch',
                        texture: { src: frameSrc(frame) },
                        uvs: frameXMirror(frame) ? UVS_XMIRROR : UVS_NORMAL,
                        color: i === shownFrame ? FRAME_SHOWN : FRAME_HIDDEN
                      }}
                    />
                  ))}
                </UiEntity>
              </Pulse>
            ) : (
              <H2
                key="tutorial_text"
                value={title}
                width="100%"
                fontSize={TUTORIAL_TITLE_FONT_SIZE}
                font="sans-serif"
                fontColor={POPUP_COLOR_TEXT}
                textAlign="middle-center"
              />
            )}
          </UiEntity>
          <Row
            key="tutorial_actions"
            height={TUTORIAL_BUTTON_HEIGHT}
            margin={{ top: TUTORIAL_BUTTON_GAP }}
            spacing={0}
            justifyContent="center"
          >
            <ButtonText
              key="btn_tutorial_next"
              id="btn_tutorial_next"
              textLabel="Next"
              width={TUTORIAL_BUTTON_WIDTH}
              height={TUTORIAL_BUTTON_HEIGHT}
              fontSize={TUTORIAL_BUTTON_FONT_SIZE}
              backgroundColor={POPUP_COLOR_ACCENT}
              borderColor={POPUP_COLOR_ACCENT}
              borderRadius={TUTORIAL_BUTTON_HEIGHT / 2}
              fontColor={POPUP_COLOR_ON_ACCENT}
              callback={withClick(() => this.next())}
            />
          </Row>
        </Column>
      </Pulse>
    )
  }
}

export const tutorialLayer = new TutorialLayer()
