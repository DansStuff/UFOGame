import ReactEcs from '@dcl/sdk/react-ecs'
import { ButtonText, Icon, Layer, Row, ZoneType, atlasIconsFontAwesome, getTheme } from '@stom66/dcl-ui-component-kit'
import { withClick } from '../../sfx'
import { HUD_BUTTON_GAP, HUD_BUTTON_ICON_SIZE, HUD_BUTTON_SIZE } from '../constants'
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
