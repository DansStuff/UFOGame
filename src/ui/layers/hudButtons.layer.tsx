import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import {
  ButtonText,
  Icon,
  Layer,
  Row,
  Text,
  ZoneType,
  atlasIconsFontAwesome,
  easingFunctions,
  getTheme,
  lerp
} from '@stom66/dcl-ui-component-kit'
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
  HUD_CREW_FONT_SIZE,
  HUD_CREW_ICON_SIZE,
  HUD_CREW_PADDING_X,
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
  POPUP_COLOR_GOLD,
  PROBE_REWARD_COLOR,
  PROBE_REWARD_OUTLINE_COLOR
} from '../constants'
import { redeemLayer } from './redeem.layer'
import { settingsLayer } from './settings.layer'

/** One square top-right HUD button showing an icon from the stock Font Awesome atlas. */
function HudIconButton(props: { key?: string; id: string; uvs: number[]; onClick: () => void }) {
  const theme = getTheme()
  return (
    <ButtonText
      id={props.id}
      textLabel=""
      height={HUD_BUTTON_SIZE}
      aspectRatio={1}
      borderColor={theme.colors.secondary}
      callback={withClick(props.onClick)}
    >
      <Icon
        key={`${props.id}_icon`}
        src={atlasIconsFontAwesome.source}
        uvs={props.uvs}
        width={HUD_BUTTON_ICON_SIZE}
        height={HUD_BUTTON_ICON_SIZE}
        iconColor={theme.colors.light}
        pointerFilter="none"
      />
    </ButtonText>
  )
}

/** "x1.5", "x2": the rarity multiplier without trailing zeros. */
function formatMultiplier(luck: number): string {
  return `x${Math.round(luck * 100) / 100}`
}

/**
 * The crew label: players in the crew (with an admin's pretend players) and the rarity multiplier they give the next
 * cow (`cowLuck`). Styled like the buttons beside it; the multiplier turns gold once the crew boosts it.
 */
function CrewLabel() {
  const theme = getTheme()
  const players = crewPlayerCount()
  const luck = cowLuck(players)
  return (
    <UiEntity
      key="hud_crew"
      uiTransform={{
        height: HUD_BUTTON_SIZE,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: { left: HUD_CREW_PADDING_X, right: HUD_CREW_PADDING_X },
        borderRadius: theme.border.radiusSmall,
        borderWidth: theme.buttons.borderWidth,
        borderColor: theme.colors.secondary,
        flexShrink: 0
      }}
      uiBackground={{ color: theme.colors.primary }}
    >
      <Row key="hud_crew_players" width="auto" height="auto" spacing={8} alignItems="center">
        <Icon
          key="hud_crew_icon"
          src={atlasIconsFontAwesome.source}
          uvs={atlasIconsFontAwesome.uv.users}
          width={HUD_CREW_ICON_SIZE}
          height={HUD_CREW_ICON_SIZE}
          iconColor={theme.colors.light}
          pointerFilter="none"
        />
        <Text
          key="hud_crew_count"
          value={`${players} ${players === 1 ? 'player' : 'players'}`}
          fontSize={HUD_CREW_FONT_SIZE}
          fontColor={theme.colors.light}
          textAlign="middle-left"
          textWrap="nowrap"
          uiTransform={{ width: 'auto' }}
        />
      </Row>
      <Text
        key="hud_crew_luck"
        value={`Rarity ${formatMultiplier(luck)}`}
        fontSize={HUD_CREW_FONT_SIZE}
        fontColor={luck > 1 ? POPUP_COLOR_GOLD : theme.colors.light}
        textAlign="middle-left"
        textWrap="nowrap"
        uiTransform={{ width: 'auto' }}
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
 * Top-right square icon buttons, after the crew label (`CrewLabel`): the cow opens the redeem samples window, the gear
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
        <CrewLabel />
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
