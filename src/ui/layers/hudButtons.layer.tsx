import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs, { PositionUnit, UiEntity } from '@dcl/sdk/react-ecs'
import { Layer, Row, ZoneType, easingFunctions, lerp } from '@stom66/dcl-ui-component-kit'
import { cowLuck } from '../../abduction/models'
import { isDoubleSamples } from '../../admin'
import { crewPlayerCount } from '../../player/crew'
import { getLocalPlayerDailyBonus, getLocalPlayerSamples } from '../../samples'
import { OutlinedText } from '../components/outlinedText'
import { withClick } from '../../sfx'
import {
  HUD_BUTTON_GAP,
  HUD_BUTTON_ICON_SIZE,
  HUD_BUTTON_LINE_HEIGHT_EM,
  HUD_BUTTON_SIZE,
  HUD_BUTTON_SIZE_VH,
  HUD_CREW_OUTLINE_PIXELS,
  HUD_CREW_PLAYERS_FONT_SIZE,
  HUD_CREW_PULSE_SCALE,
  HUD_CREW_PULSE_SECONDS,
  HUD_CREW_RARITY_FONT_SIZE,
  HUD_CREW_WIDTH,
  HUD_DAILY_BONUS_FONT_SIZE,
  HUD_FEEDBACK_ICON,
  HUD_DAILY_PULSE_SECONDS,
  HUD_DAILY_STATUS_FONT_SIZE,
  HUD_DAILY_WIDTH,
  HUD_DOUBLE_SAMPLES_FONT_SIZE,
  HUD_DOUBLE_SAMPLES_LABEL,
  HUD_DOUBLE_SAMPLES_OUTLINE_PIXELS,
  HUD_PAYOUT_FADE_FRACTION,
  HUD_PAYOUT_FONT_SIZE,
  HUD_PAYOUT_GAP,
  HUD_PAYOUT_HEIGHT,
  HUD_PAYOUT_MERGE_SECONDS,
  HUD_PAYOUT_OUTLINE_PIXELS,
  HUD_PAYOUT_POP_FRACTION,
  HUD_PAYOUT_SECONDS,
  HUD_PANEL_BORDER,
  HUD_PANEL_COLOR,
  HUD_PANEL_PADDING,
  HUD_PAYOUT_WIDTH,
  HUD_REDEEM_ICON,
  HUD_SETTINGS_ICON,
  HUD_SPOTLIGHT_CAPTION,
  HUD_SPOTLIGHT_CAPTION_FONT_SIZE,
  HUD_SPOTLIGHT_CAPTION_GAP,
  HUD_SPOTLIGHT_CAPTION_HEIGHT,
  HUD_SPOTLIGHT_CAPTION_WIDTH,
  HUD_SPOTLIGHT_RING_GAP,
  HUD_SPOTLIGHT_RING_PERIOD_SECONDS,
  HUD_SPOTLIGHT_RING_PULSE,
  HUD_SPOTLIGHT_RING_WIDTH,
  HUD_SPOTLIGHT_Z_INDEX,
  HUD_TUTORIAL_BUTTON_WIDTH,
  HUD_TUTORIAL_LABEL,
  HUD_TUTORIAL_LABEL_FONT_SIZE,
  HUD_TUTORIAL_LABEL_OUTLINE_PIXELS,
  HUD_Z_INDEX,
  HUD_ZONE_INSET,
  POPUP_BACKDROP_OPACITY,
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_GOLD,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_RADIUS,
  PROBE_REWARD_COLOR,
  PROBE_REWARD_OUTLINE_COLOR,
  RARITY_COLOR_LOW
} from '../constants'
import { formatCountdown, redeemLayer } from './redeem.layer'
import { settingsLayer } from './settings.layer'
import { tutorialLayer } from './tutorial.layer'
import { formatMultiplier, rarityColor, rarityLayer } from './rarity.layer'
import { openFeedbackForm } from '../feedback'
import { doubleSamplesLayer } from './doubleSamples.layer'

const hudHovered = new Map<string, boolean>()

/** No tint: the icons are drawn in their own colors. */
const ICON_TINT = Color4.White()

/** `color` as it looks under the popup backdrop: darkened by its opacity. */
function dimmed(color: Color4): Color4 {
  const k = 1 - POPUP_BACKDROP_OPACITY
  return Color4.create(color.r * k, color.g * k, color.b * k, color.a)
}

/**
 * One rounded-square top-right HUD button with a full-color icon image (or, with `label`, outlined text in the theme
 * font instead, or with `content`, whatever it is given, on a button `width` wide), in the popup palette like the popups'
 * panels: indigo with a violet edge, corners rounded like the popup panels (POPUP_RADIUS), the edge alien lime and
 * the panel lighter on hover. Plays the click and calls `onClick`
 * (on press on mobile, on release on desktop, like the close button). `edge` replaces the violet edge while not
 * hovered. `lit` draws it hovered; `dim` draws it as if under the popup backdrop and ignores the pointer (the
 * tutorial's cow-button step).
 */
function HudIconButton(props: {
  key?: string
  id: string
  icon?: string
  label?: string
  content?: ReactEcs.JSX.Element
  edge?: Color4
  width?: PositionUnit
  onClick: () => void
  lit?: boolean
  dim?: boolean
}) {
  const dim = props.dim === true
  const hovered = !dim && (props.lit === true || hudHovered.get(props.id) === true)
  const shade = (color: Color4) => (dim ? dimmed(color) : color)
  const click = withClick(() => {
    if (!dim) props.onClick()
  })
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        width: props.width ?? HUD_BUTTON_SIZE,
        height: HUD_BUTTON_SIZE,
        borderRadius: POPUP_RADIUS,
        borderWidth: 2,
        borderColor: shade(hovered ? POPUP_COLOR_ACCENT : props.edge ?? POPUP_COLOR_EDGE),
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        pointerFilter: 'block'
      }}
      uiBackground={{ color: shade(hovered ? POPUP_COLOR_CARD : POPUP_COLOR_PANEL) }}
      onMouseEnter={() => {
        hudHovered.set(props.id, true)
      }}
      onMouseLeave={() => {
        hudHovered.set(props.id, false)
      }}
      onMouseDown={() => {
        if (isMobile()) click()
      }}
      onMouseUp={() => {
        if (!isMobile()) click()
      }}
    >
      {props.content !== undefined ? (
        props.content
      ) : props.label !== undefined ? (
        <UiEntity
          key={`${props.id}_label`}
          uiTransform={{ width: '100%', height: '100%', flexShrink: 0, pointerFilter: 'none' }}
        >
          <OutlinedText
            key={`${props.id}_label_text`}
            id={`${props.id}_label_text`}
            value={props.label}
            fontSize={HUD_TUTORIAL_LABEL_FONT_SIZE}
            color={shade(hovered ? POPUP_COLOR_ACCENT : POPUP_COLOR_TEXT)}
            outline={shade(PROBE_REWARD_OUTLINE_COLOR)}
            outlinePixels={HUD_TUTORIAL_LABEL_OUTLINE_PIXELS}
          />
        </UiEntity>
      ) : (
        <UiEntity
          key={`${props.id}_icon`}
          uiTransform={{
            width: HUD_BUTTON_ICON_SIZE,
            height: HUD_BUTTON_ICON_SIZE,
            flexShrink: 0,
            pointerFilter: 'none'
          }}
          uiBackground={{ textureMode: 'stretch', texture: { src: props.icon ?? '' }, color: shade(ICON_TINT) }}
        />
      )}
    </UiEntity>
  )
}

/**
 * The x2 button, shown first in the row only while an admin has double samples on (`isDoubleSamples`): big outlined
 * "x2" in the first rarity tier's light green on an alien lime edge. Opens the double samples popup, which explains
 * it. `dim` draws it as if under the popup backdrop.
 */
function DoubleSamplesButton(props: { dim: boolean }) {
  return (
    <HudIconButton
      key="hud_double_samples"
      id="btn_double_samples_open"
      edge={POPUP_COLOR_ACCENT}
      dim={props.dim}
      onClick={() => doubleSamplesLayer.open()}
      content={
        <UiEntity
          key="hud_double_samples_label"
          uiTransform={{ width: '100%', height: '100%', flexShrink: 0, pointerFilter: 'none' }}
        >
          <OutlinedText
            key="hud_double_samples_text"
            id="hud_double_samples_text"
            value={HUD_DOUBLE_SAMPLES_LABEL}
            fontSize={HUD_DOUBLE_SAMPLES_FONT_SIZE}
            color={props.dim ? dimmed(RARITY_COLOR_LOW) : RARITY_COLOR_LOW}
            outline={props.dim ? dimmed(PROBE_REWARD_OUTLINE_COLOR) : PROBE_REWARD_OUTLINE_COLOR}
            outlinePixels={HUD_DOUBLE_SAMPLES_OUTLINE_PIXELS}
          />
        </UiEntity>
      }
    />
  )
}

/** The multiplier last shown, and Date.now() when it last changed, for the pulse. */
let shownLuck: number | null = null
let luckChangedAt = 0

/** How much bigger the rarity line is drawn now: HUD_CREW_PULSE_SCALE just after a change, easing back to 1. */
function luckPulse(luck: number, now: number): number {
  if (shownLuck !== null && luck !== shownLuck) luckChangedAt = now
  shownLuck = luck
  const t = (now - luckChangedAt) / (HUD_CREW_PULSE_SECONDS * 1000)
  if (t >= 1) return 1
  return lerp(HUD_CREW_PULSE_SCALE, 1, easingFunctions.easeOutCubic(t))
}

/**
 * One centered outlined line of a two-line HUD button, HUD_BUTTON_LINE_HEIGHT_EM times `baseFontSize` tall (its
 * `fontSize` when left out), so a line whose text pops bigger for a moment keeps its place. `dim` draws it as if under
 * the popup backdrop.
 */
function ButtonLine(props: {
  key?: string
  id: string
  value: string
  fontSize: number
  baseFontSize?: number
  color: Color4
  dim: boolean
}) {
  const height = Math.round((props.baseFontSize ?? props.fontSize) * HUD_BUTTON_LINE_HEIGHT_EM)
  return (
    <UiEntity key={props.id} uiTransform={{ width: '100%', height, flexShrink: 0, pointerFilter: 'none' }}>
      <OutlinedText
        key={`${props.id}_text`}
        id={props.id}
        value={props.value}
        fontSize={props.fontSize}
        color={props.dim ? dimmed(props.color) : props.color}
        outline={props.dim ? dimmed(PROBE_REWARD_OUTLINE_COLOR) : PROBE_REWARD_OUTLINE_COLOR}
        outlinePixels={HUD_CREW_OUTLINE_PIXELS}
      />
    </UiEntity>
  )
}

/** Two outlined lines centered in a HUD button, one under the other. */
function ButtonLines(props: { key?: string; id: string; children?: ReactEcs.JSX.Element[] }) {
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        width: '100%',
        height: '100%',
        flexDirection: 'column',
        justifyContent: 'center',
        pointerFilter: 'none'
      }}
    >
      {props.children}
    </UiEntity>
  )
}

/**
 * The rarity button: the rarity multiplier the crew gives the next cow (`cowLuck`, popping when it changes) over the
 * players in the crew, both in the rarity color (`rarityColor`: light green at x1, blue, purple at x3) (with an admin's pretend players). Opens the rarity popup, which explains it.
 * `dim` draws it as if under the popup backdrop.
 */
function RarityButton(props: { now: number; dim: boolean }) {
  const players = crewPlayerCount()
  const luck = cowLuck(players)
  const pulse = luckPulse(luck, props.now)
  return (
    <HudIconButton
      key="hud_rarity"
      id="btn_rarity_open"
      width={HUD_CREW_WIDTH}
      dim={props.dim}
      onClick={() => rarityLayer.open()}
      content={
        <ButtonLines key="hud_rarity_lines" id="hud_rarity_lines">
          <ButtonLine
            key="hud_crew_rarity"
            id="hud_crew_rarity"
            value={`Rarity ${formatMultiplier(luck)}`}
            fontSize={Math.round(HUD_CREW_RARITY_FONT_SIZE * pulse)}
            baseFontSize={HUD_CREW_RARITY_FONT_SIZE}
            color={rarityColor(luck)}
            dim={props.dim}
          />
          <ButtonLine
            key="hud_crew_players"
            id="hud_crew_players"
            value={`(${players} ${players === 1 ? 'player' : 'players'})`}
            fontSize={HUD_CREW_PLAYERS_FONT_SIZE}
            color={rarityColor(luck)}
            dim={props.dim}
          />
        </ButtonLines>
      }
    />
  )
}

/** The daily button's edge while the bonus waits: violet to gold and back every HUD_DAILY_PULSE_SECONDS, smoothly. */
function dailyEdge(now: number): Color4 {
  const phase = (now / 1000 / HUD_DAILY_PULSE_SECONDS) * 2 * Math.PI
  return Color4.lerp(POPUP_COLOR_EDGE, POPUP_COLOR_GOLD, (1 - Math.cos(phase)) / 2)
}

/**
 * The daily bonus button. While today's bonus waits for this player's first probe, "Daily Bonus +N" in gold over
 * "Available", its edge pulsing violet to gold (`dailyEdge`); once claimed, tomorrow's bonus, still gold, over "in" and the countdown to 00:00 UTC (this client's clock) in
 * white.
 * Blank while the save loads. Opens the cow window on its Rewards tab, where the daily bonus card is. `dim` draws it
 * as if under the popup backdrop.
 */
function DailyButton(props: { now: number; dim: boolean }) {
  const daily = getLocalPlayerDailyBonus(props.now)
  const ready = daily !== null && !daily.claimedToday
  const bonus = daily === null ? '' : `Daily Bonus +${ready ? daily.bonus : daily.tomorrowBonus}`
  const status = daily === null ? '' : ready ? 'Available' : `in ${formatCountdown(daily.msUntilReset)}`
  return (
    <HudIconButton
      key="hud_daily"
      id="btn_daily_open"
      width={HUD_DAILY_WIDTH}
      dim={props.dim}
      edge={ready ? dailyEdge(props.now) : undefined}
      onClick={() => redeemLayer.open('rewards')}
      content={
        <ButtonLines key="hud_daily_lines" id="hud_daily_lines">
          <ButtonLine
            key="hud_daily_bonus"
            id="hud_daily_bonus"
            value={bonus}
            fontSize={HUD_DAILY_BONUS_FONT_SIZE}
            color={POPUP_COLOR_GOLD}
            dim={props.dim}
          />
          <ButtonLine
            key="hud_daily_status"
            id="hud_daily_status"
            value={status}
            fontSize={HUD_DAILY_STATUS_FONT_SIZE}
            color={ready ? POPUP_COLOR_ACCENT : POPUP_COLOR_TEXT}
            dim={props.dim}
          />
        </ButtonLines>
      }
    />
  )
}

/** This player's sample total last frame, or null before it has loaded. */
let lastTotal: number | null = null
/** The payout on show: samples gained, and Date.now() when it last grew. */
let payout: { amount: number; startedAt: number } | null = null

/**
 * Turns increases in this player's synced sample total into the payout on show. The first total after loading is not
 * a payout. Runs every frame from `tickPayout` (ui/behaviors.ts), not from the layer, so a total that rose while the
 * buttons were hidden behind a popup does not show as one big payout when they return.
 */
function trackPayout(now: number): void {
  const total = getLocalPlayerSamples()
  if (total === null) return
  if (lastTotal !== null && total > lastTotal) {
    const gained = total - lastTotal
    const merging = payout !== null && now - payout.startedAt < HUD_PAYOUT_MERGE_SECONDS * 1000
    payout = { amount: (merging && payout !== null ? payout.amount : 0) + gained, startedAt: now }
  }
  lastTotal = total
  if (payout !== null && now - payout.startedAt >= HUD_PAYOUT_SECONDS * 1000) payout = null
}

function withAlpha(color: Color4, alpha: number): Color4 {
  return Color4.create(color.r, color.g, color.b, color.a * alpha)
}

/** Per-frame payout tracking. */
export function tickPayout(): void {
  trackPayout(Date.now())
}

/** The payout "+N" hanging under the Redeem Samples button: pops in, holds, fades. */
function PayoutText(props: { now: number; payout: { amount: number; startedAt: number } }) {
  const { payout } = props
  const t = (props.now - payout.startedAt) / (HUD_PAYOUT_SECONDS * 1000)
  const scale =
    t < HUD_PAYOUT_POP_FRACTION ? lerp(0.5, 1, easingFunctions.easeOutBack(t / HUD_PAYOUT_POP_FRACTION)) : 1
  const fadeStart = 1 - HUD_PAYOUT_FADE_FRACTION
  const alpha = t < fadeStart ? 1 : Math.max(0, 1 - (t - fadeStart) / HUD_PAYOUT_FADE_FRACTION)
  return (
    <UiEntity
      key="hud_payout"
      uiTransform={{
        positionType: 'absolute',
        position: { top: '100%', left: '50%' },
        width: HUD_PAYOUT_WIDTH,
        height: HUD_PAYOUT_HEIGHT,
        margin: { top: HUD_PAYOUT_GAP, left: -HUD_PAYOUT_WIDTH / 2 },
        pointerFilter: 'none'
      }}
    >
      <OutlinedText
        key="hud_payout_text"
        id="hud_payout_text"
        value={`+${payout.amount}`}
        fontSize={Math.round(HUD_PAYOUT_FONT_SIZE * scale)}
        color={withAlpha(PROBE_REWARD_COLOR, alpha)}
        outline={withAlpha(PROBE_REWARD_OUTLINE_COLOR, alpha)}
        outlinePixels={HUD_PAYOUT_OUTLINE_PIXELS}
      />
    </UiEntity>
  )
}

// MARK: Spotlight

/**
 * The tutorial's spotlight on the cow button: a lime ring around it that breathes in and out, and a caption under
 * it, right-aligned with the button. Both ignore the pointer. Children of the button's slot, which is the button's size.
 */
function RedeemSpotlight(props: { now: number }) {
  const phase = (props.now / 1000 / HUD_SPOTLIGHT_RING_PERIOD_SECONDS) * Math.PI * 2
  const inset = -(HUD_SPOTLIGHT_RING_GAP + HUD_SPOTLIGHT_RING_PULSE * (0.5 - 0.5 * Math.cos(phase)))
  return [
    <UiEntity
      key="hud_spotlight_ring"
      uiTransform={{
        positionType: 'absolute',
        position: { top: inset, left: inset, right: inset, bottom: inset },
        borderRadius: POPUP_RADIUS - inset,
        borderWidth: HUD_SPOTLIGHT_RING_WIDTH,
        borderColor: POPUP_COLOR_ACCENT,
        pointerFilter: 'none'
      }}
    />,
    <UiEntity
      key="hud_spotlight_caption"
      uiTransform={{
        positionType: 'absolute',
        position: { top: '100%', right: 0 },
        width: HUD_SPOTLIGHT_CAPTION_WIDTH,
        height: HUD_SPOTLIGHT_CAPTION_HEIGHT,
        margin: { top: HUD_SPOTLIGHT_CAPTION_GAP },
        pointerFilter: 'none'
      }}
    >
      <OutlinedText
        key="hud_spotlight_caption_text"
        id="hud_spotlight_caption_text"
        value={HUD_SPOTLIGHT_CAPTION}
        fontSize={HUD_SPOTLIGHT_CAPTION_FONT_SIZE}
        color={POPUP_COLOR_ACCENT}
        outline={PROBE_REWARD_OUTLINE_COLOR}
        outlinePixels={HUD_PAYOUT_OUTLINE_PIXELS}
        textAlign="middle-right"
      />
    </UiEntity>
  ]
}

// MARK: HudButtonsLayer
/**
 * Top-right buttons in the popup palette, all in one panel
 * (HUD_PANEL_*): while an admin has double samples on, the x2 button (`DoubleSamplesButton`) comes first and opens the
 * double samples popup; the rarity button (`RarityButton`) opens the rarity popup, the daily
 * bonus button (`DailyButton`) opens the cow window on its Rewards tab, Replay Tutorial (a text button) replays the tutorial from its first page, the cow opens the cow window on its Rewards tab, Feedback
 * (`HUD_FEEDBACK_ICON`) opens the feedback form (`ui/feedback.ts`), the gear
 * opens settings. Under the cow, a small "+N" shows every payout this player gets
 * (`PayoutText`), so a player who is not probing still sees the crew earning for them. The icons are full-color images
 * (HUD_REDEEM_ICON, HUD_FEEDBACK_ICON, HUD_SETTINGS_ICON).
 * src/ui/behaviors.ts slides the row away while any popup is open.
 *
 * For the tutorial's last step, `setRedeemSpotlight(true)` lifts the row over the popup backdrop and spotlights the
 * cow button (`RedeemSpotlight`), drawing the x2, rarity and daily buttons, Replay Tutorial, Feedback and the gear as if still under the backdrop, where
 * they cannot be clicked. `onRedeemClicked` listeners hear every click on the cow button, before the cow window opens.
 */
class HudButtonsLayer extends Layer {
  private redeemSpotlit = false
  private redeemClickListeners: Array<() => void> = []

  constructor() {
    super({ id: 'hud-buttons', zone: ZoneType.TopRight, canBeHidden: true, zIndex: HUD_Z_INDEX })
  }

  /** Spotlights the cow button over the popup backdrop, or puts the row back under it. */
  setRedeemSpotlight(on: boolean): void {
    if (on === this.redeemSpotlit) return
    this.redeemSpotlit = on
    // Layer.render reads zIndex every frame; the kit has no setter for it.
    ;(this as { zIndex?: number }).zIndex = on ? HUD_SPOTLIGHT_Z_INDEX : HUD_Z_INDEX
  }

  onRedeemClicked(listener: () => void): void {
    this.redeemClickListeners.push(listener)
  }

  protected body() {
    const now = Date.now()
    const spotlit = this.redeemSpotlit
    return (
      // One panel around all the buttons, dimmed with them while the cow button is spotlit.
      <UiEntity
        key="hud_panel"
        uiTransform={{
          flexDirection: 'row',
          flexShrink: 0,
          padding: HUD_PANEL_PADDING,
          borderRadius: POPUP_RADIUS + HUD_PANEL_PADDING,
          borderWidth: HUD_PANEL_BORDER,
          borderColor: spotlit ? dimmed(POPUP_COLOR_EDGE) : POPUP_COLOR_EDGE
        }}
        uiBackground={{ color: spotlit ? dimmed(HUD_PANEL_COLOR) : HUD_PANEL_COLOR }}
      >
        <Row key="hud_buttons" spacing={HUD_BUTTON_GAP} width="auto" height="auto" alignItems="flex-start">
          {isDoubleSamples() ? <DoubleSamplesButton dim={spotlit} /> : null}
          <RarityButton now={now} dim={spotlit} />
          <DailyButton now={now} dim={spotlit} />
          <HudIconButton
            key="hud_tutorial"
            id="btn_tutorial_replay"
            label={HUD_TUTORIAL_LABEL}
            width={HUD_TUTORIAL_BUTTON_WIDTH}
            dim={spotlit}
            onClick={() => tutorialLayer.open()}
          />
          {/* Lifted while spotlit: the ring reaches past the slot, and Feedback, the next sibling, drew over it. */}
          <UiEntity key="hud_redeem_slot" uiTransform={{ flexDirection: 'column', flexShrink: 0, zIndex: spotlit ? 1 : 0 }}>
            {spotlit ? RedeemSpotlight({ now }) : null}
            <HudIconButton
              key="hud_redeem"
              id="btn_redeem_open"
              icon={HUD_REDEEM_ICON}
              lit={spotlit}
              onClick={() => {
                for (const listener of this.redeemClickListeners) listener()
                redeemLayer.open('rewards')
              }}
            />
            {payout !== null ? <PayoutText now={now} payout={payout} /> : null}
          </UiEntity>
          <HudIconButton
            key="hud_feedback"
            id="btn_feedback_open"
            icon={HUD_FEEDBACK_ICON}
            dim={spotlit}
            onClick={openFeedbackForm}
          />
          <HudIconButton
            key="hud_settings"
            id="btn_settings_open"
            icon={HUD_SETTINGS_ICON}
            dim={spotlit}
            onClick={() => settingsLayer.open()}
          />
        </Row>
      </UiEntity>
    )
  }
}

export const hudButtonsLayer = new HudButtonsLayer()

/** DUCK's virtual canvas height (desktop 1920x1080, mobile 1600x720). */
function virtualCanvasHeight(): number {
  return isMobile() ? 720 : 1080
}

/**
 * Center of the Redeem Samples button, in percent of the screen from the left and the top,
 * worked out from this layer's layout: [Rarity][gap][Daily][gap][Tutorial][gap][Redeem][gap][Feedback][gap][Settings] inside the panel's edge and padding,
 * against the zone's top-right inset, buttons HUD_BUTTON_SIZE_VH square. Pixel insets assume the canvas is scaled to fit
 * its height, which holds on screens at least as wide as the virtual canvas.
 */
export function redeemButtonCenterPercent(): { x: number; y: number } {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const aspect = canvas !== null && canvas.height > 0 ? canvas.width / canvas.height : 16 / 9
  const pixelToHeightPercent = 100 / virtualCanvasHeight()
  const pixelToWidthPercent = pixelToHeightPercent / aspect
  const sizeWidthPercent = HUD_BUTTON_SIZE_VH / aspect
  // The zone inset, then the panel's edge and padding, before the buttons.
  const panelInset = HUD_ZONE_INSET + HUD_PANEL_BORDER + HUD_PANEL_PADDING
  const gapWidthPercent = HUD_BUTTON_GAP * pixelToWidthPercent
  // Settings, then Feedback, then half the cow button.
  const fromRight =
    panelInset * pixelToWidthPercent + sizeWidthPercent + gapWidthPercent + sizeWidthPercent + gapWidthPercent + sizeWidthPercent / 2
  return {
    x: 100 - fromRight,
    y: panelInset * pixelToHeightPercent + HUD_BUTTON_SIZE_VH / 2
  }
}
