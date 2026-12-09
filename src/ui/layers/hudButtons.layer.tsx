import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Icon, Layer, Row, ZoneType, atlasIconsFontAwesome, easingFunctions, lerp } from '@stom66/dcl-ui-component-kit'
import { cowLuck } from '../../abduction/models'
import { crewPlayerCount } from '../../player/crew'
import { getLocalPlayerSamples } from '../../samples'
import { OutlinedText } from '../components/outlinedText'
import { withClick } from '../../sfx'
import {
  HUD_BUTTON_GAP,
  HUD_BUTTON_ICON_SIZE,
  HUD_BUTTON_SIZE,
  HUD_BUTTON_SIZE_VH,
  HUD_CREW_OUTLINE_PIXELS,
  HUD_CREW_PLAYERS_FONT_SIZE,
  HUD_CREW_PULSE_SCALE,
  HUD_CREW_PULSE_SECONDS,
  HUD_CREW_RARITY_FONT_SIZE,
  HUD_CREW_WIDTH,
  HUD_PAYOUT_FADE_FRACTION,
  HUD_PAYOUT_FONT_SIZE,
  HUD_PAYOUT_GAP,
  HUD_PAYOUT_HEIGHT,
  HUD_PAYOUT_MERGE_SECONDS,
  HUD_PAYOUT_OUTLINE_PIXELS,
  HUD_PAYOUT_POP_FRACTION,
  HUD_PAYOUT_SECONDS,
  HUD_PAYOUT_WIDTH,
  HUD_ZONE_INSET,
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_GOLD,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_RADIUS,
  PROBE_REWARD_COLOR,
  PROBE_REWARD_OUTLINE_COLOR
} from '../constants'
import { redeemLayer } from './redeem.layer'
import { settingsLayer } from './settings.layer'

const hudHovered = new Map<string, boolean>()

/**
 * One rounded-square top-right HUD button with an icon from the stock Font Awesome atlas, in the popup palette like the popups'
 * panels: indigo with a violet edge, corners rounded like the popup panels (POPUP_RADIUS), the edge and icon alien lime on hover. Plays the click and calls `onClick`
 * (on press on mobile, on release on desktop, like the close button).
 */
function HudIconButton(props: { key?: string; id: string; uvs: number[]; onClick: () => void }) {
  const hovered = hudHovered.get(props.id) === true
  const click = withClick(props.onClick)
  return (
    <UiEntity
      key={props.id}
      uiTransform={{
        width: HUD_BUTTON_SIZE,
        height: HUD_BUTTON_SIZE,
        borderRadius: POPUP_RADIUS,
        borderWidth: 2,
        borderColor: hovered ? POPUP_COLOR_ACCENT : POPUP_COLOR_EDGE,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        pointerFilter: 'block'
      }}
      uiBackground={{ color: hovered ? POPUP_COLOR_CARD : POPUP_COLOR_PANEL }}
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
      <Icon
        key={`${props.id}_icon`}
        src={atlasIconsFontAwesome.source}
        uvs={props.uvs}
        width={HUD_BUTTON_ICON_SIZE}
        height={HUD_BUTTON_ICON_SIZE}
        iconColor={hovered ? POPUP_COLOR_ACCENT : POPUP_COLOR_TEXT}
        pointerFilter="none"
      />
    </UiEntity>
  )
}

/** "x1.5", "x2": the rarity multiplier without trailing zeros. */
function formatMultiplier(luck: number): string {
  return `x${Math.round(luck * 100) / 100}`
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

/** One right-aligned outlined line of the crew label. */
function CrewLine(props: { key?: string; id: string; value: string; fontSize: number; color: Color4 }) {
  return (
    <UiEntity key={props.id} uiTransform={{ width: '100%', height: '50%', pointerFilter: 'none' }}>
      <OutlinedText
        key={`${props.id}_text`}
        id={props.id}
        value={props.value}
        fontSize={props.fontSize}
        color={props.color}
        outline={PROBE_REWARD_OUTLINE_COLOR}
        outlinePixels={HUD_CREW_OUTLINE_PIXELS}
        textAlign="middle-right"
      />
    </UiEntity>
  )
}

/**
 * The crew label: floating outlined text left of the buttons, the rarity multiplier the crew gives the next cow
 * (`cowLuck`, gold once above x1, popping when it changes) over the players in the crew (with an admin's pretend
 * players).
 */
function CrewLabel(props: { now: number }) {
  const players = crewPlayerCount()
  const luck = cowLuck(players)
  const pulse = luckPulse(luck, props.now)
  return (
    <UiEntity
      key="hud_crew"
      uiTransform={{
        width: HUD_CREW_WIDTH,
        height: HUD_BUTTON_SIZE,
        flexDirection: 'column',
        flexShrink: 0,
        pointerFilter: 'none'
      }}
    >
      <CrewLine
        id="hud_crew_rarity"
        value={`Rarity ${formatMultiplier(luck)}`}
        fontSize={Math.round(HUD_CREW_RARITY_FONT_SIZE * pulse)}
        color={luck > 1 ? POPUP_COLOR_GOLD : POPUP_COLOR_TEXT}
      />
      <CrewLine
        id="hud_crew_players"
        value={`${players} ${players === 1 ? 'player' : 'players'}`}
        fontSize={HUD_CREW_PLAYERS_FONT_SIZE}
        color={POPUP_COLOR_TEXT}
      />
    </UiEntity>
  )
}

// MARK: Payout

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

// MARK: HudButtonsLayer
/**
 * Top-right round icon buttons in the popup palette, after the crew label (`CrewLabel`): the cow opens the redeem samples window, the gear
 * opens settings (which also replays the tutorial). Under the cow, a small "+N" shows every payout this player gets
 * (`PayoutText`), so a player who is not probing still sees the crew earning for them. Both icons are placeholders from the stock
 * atlas; the atlas has no cow, so the redeem button uses its horse for now.
 * src/ui/behaviors.ts slides the row away while any popup is open.
 */
class HudButtonsLayer extends Layer {
  constructor() {
    super({ id: 'hud-buttons', zone: ZoneType.TopRight, canBeHidden: true, zIndex: 3 })
  }

  protected body() {
    const now = Date.now()
    return (
      <Row key="hud_buttons" spacing={HUD_BUTTON_GAP} width="auto" height="auto" alignItems="flex-start">
        <CrewLabel now={now} />
        <UiEntity key="hud_redeem_slot" uiTransform={{ flexDirection: 'column', flexShrink: 0 }}>
          <HudIconButton
            key="hud_redeem"
            id="btn_redeem_open"
            uvs={atlasIconsFontAwesome.uv.horse}
            onClick={() => redeemLayer.open()}
          />
          {payout !== null ? <PayoutText now={now} payout={payout} /> : null}
        </UiEntity>
        <HudIconButton
          key="hud_settings"
          id="btn_settings_open"
          uvs={atlasIconsFontAwesome.uv.gear}
          onClick={() => settingsLayer.open()}
        />
      </Row>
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
 * worked out from this layer's layout: [crew label][gap][Redeem][gap][Settings] against the zone's top-right
 * inset, buttons HUD_BUTTON_SIZE_VH square. Pixel insets assume the canvas is scaled to fit
 * its height, which holds on screens at least as wide as the virtual canvas.
 */
export function redeemButtonCenterPercent(): { x: number; y: number } {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const aspect = canvas !== null && canvas.height > 0 ? canvas.width / canvas.height : 16 / 9
  const pixelToHeightPercent = 100 / virtualCanvasHeight()
  const pixelToWidthPercent = pixelToHeightPercent / aspect
  const sizeWidthPercent = HUD_BUTTON_SIZE_VH / aspect
  const fromRight =
    HUD_ZONE_INSET * pixelToWidthPercent + sizeWidthPercent + HUD_BUTTON_GAP * pixelToWidthPercent + sizeWidthPercent / 2
  return {
    x: 100 - fromRight,
    y: HUD_ZONE_INSET * pixelToHeightPercent + HUD_BUTTON_SIZE_VH / 2
  }
}
