import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'
import ReactEcs from '@dcl/sdk/react-ecs'
import { ButtonText, Icon, Layer, Row, ZoneType, atlasIconsFontAwesome, getTheme } from '@stom66/dcl-ui-component-kit'
import { withClick } from '../../sfx'
import { HUD_BUTTON_GAP, HUD_BUTTON_ICON_SIZE, HUD_BUTTON_SIZE, HUD_BUTTON_SIZE_VH, HUD_ZONE_INSET } from '../constants'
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

// MARK: HudButtonsLayer
/**
 * Top-right square icon buttons: the cow opens the redeem samples window, the gear opens
 * settings (which also replays the tutorial). Both icons are placeholders from the stock
 * atlas; the atlas has no cow, so the redeem button uses its horse for now.
 * src/ui/behaviors.ts slides the row away while any popup is open.
 */
class HudButtonsLayer extends Layer {
  constructor() {
    super({ id: 'hud-buttons', zone: ZoneType.TopRight, canBeHidden: true, zIndex: 3 })
  }

  protected body() {
    return (
      <Row key="hud_buttons" spacing={HUD_BUTTON_GAP} width="auto" height="auto" alignItems="flex-start">
        <HudIconButton
          key="hud_redeem"
          id="btn_redeem_open"
          uvs={atlasIconsFontAwesome.uv.horse}
          onClick={() => redeemLayer.open()}
        />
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
 * worked out from this layer's layout: [Redeem][gap][Settings] against the zone's top-right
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
