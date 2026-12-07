import ReactEcs from '@dcl/sdk/react-ecs'
import {
  Background,
  ButtonImageClose,
  ButtonText,
  Column,
  H2,
  Layer,
  Row,
  Text,
  Toggle,
  ZoneType,
  getTheme
} from '@stom66/dcl-ui-component-kit'
import { getSettings, updateSettings } from '../../settings'
import { playSfx, withClick } from '../../sfx'
import { tutorialLayer } from './tutorial.layer'
import {
  SETTINGS_BUTTON_HEIGHT,
  SETTINGS_BUTTON_WIDTH,
  SETTINGS_HEADER_HEIGHT,
  SETTINGS_PADDING,
  SETTINGS_PANEL_HEIGHT,
  SETTINGS_PANEL_WIDTH,
  SETTINGS_ROW_FONT_SIZE,
  SETTINGS_ROW_HEIGHT,
  SETTINGS_TOGGLE_HEIGHT
} from '../constants'

/** One labelled on/off row. */
function SettingRow(props: {
  key?: string
  id: string
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  const theme = getTheme()
  return (
    <Row key={`${props.id}_row`} height={SETTINGS_ROW_HEIGHT} spacing={0} justifyContent="space-between" alignItems="center">
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={SETTINGS_ROW_FONT_SIZE}
        fontColor={theme.colors.light}
        textAlign="middle-left"
        // Kit Text defaults to width 100% and flexShrink 0, which pushes the toggle out past the row's end.
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <Toggle
        key={`${props.id}_toggle`}
        id={props.id}
        value={props.value}
        height={SETTINGS_TOGGLE_HEIGHT}
        backgroundColor={props.value ? theme.colors.secondary : theme.colors.dark}
        onChange={(value) => {
          playSfx('uiClick')
          props.onChange(value)
        }}
      />
    </Row>
  )
}

// MARK: SettingsLayer
/**
 * Settings popup, centered on the FullScreen zone, opened from the top-right gear button.
 * Each toggle row writes straight into `src/settings`, and the domains react from there.
 * Replay tutorial closes this popup and opens the tutorial from its first page.
 */
class SettingsLayer extends Layer {
  constructor() {
    super({
      id: 'settings',
      zone: ZoneType.FullScreen,
      canBeHidden: true,
      startHidden: true,
      showFrom: 'bottom',
      hideTo: 'bottom',
      zIndex: 10
    })
  }

  /** True from the moment open() is called until close() is called. */
  get isOpen(): boolean {
    return !this.visibility.isHidden
  }

  open(): void {
    if (this.isOpen) return
    playSfx('uiWhooshIn')
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    this.hide()
  }

  protected body() {
    const theme = getTheme()
    const settings = getSettings()
    return (
      <Column
        key="settings_window"
        width={SETTINGS_PANEL_WIDTH}
        height={SETTINGS_PANEL_HEIGHT}
        spacing={0}
        padding={SETTINGS_PADDING}
        alignItems="flex-start"
        pointerFilter="block"
      >
        <Background key="settings_chrome" borderColor={theme.colors.secondary} borderRadius={theme.border.radiusSmall} />
        <Row
          key="settings_header"
          height={SETTINGS_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
        >
          <H2 key="settings_title" value="Settings" fontColor={theme.colors.light} alignSelf="center" />
          <ButtonImageClose key="btn_settings_close" id="btn_settings_close" callback={withClick(() => this.close())} />
        </Row>
        <Column key="settings_body" width="100%" flexGrow={1} spacing={0} justifyContent="flex-start">
          <SettingRow
            key="setting_camera"
            id="setting_default_camera"
            label="Free camera (default controls)"
            value={settings.defaultCameraControl}
            onChange={(value) => updateSettings({ defaultCameraControl: value })}
          />
          <SettingRow
            key="setting_music"
            id="setting_music"
            label="Music"
            value={settings.musicEnabled}
            onChange={(value) => updateSettings({ musicEnabled: value })}
          />
        </Column>
        <Row key="settings_footer" height="auto" spacing={0} justifyContent="center">
          <ButtonText
            key="btn_tutorial_replay"
            id="btn_tutorial_replay"
            textLabel="Replay tutorial"
            width={SETTINGS_BUTTON_WIDTH}
            height={SETTINGS_BUTTON_HEIGHT}
            fontSize={SETTINGS_ROW_FONT_SIZE}
            borderColor={theme.colors.secondary}
            fontColor={theme.colors.light}
            callback={withClick(() => {
              this.close()
              tutorialLayer.open()
            })}
          />
        </Row>
      </Column>
    )
  }
}

export const settingsLayer = new SettingsLayer()
