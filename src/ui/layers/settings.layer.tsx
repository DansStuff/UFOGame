import ReactEcs from '@dcl/sdk/react-ecs'
import { Background, ButtonText, Column, Layer, Row, Text, Toggle, ZoneType } from '@stom66/dcl-ui-component-kit'
import { getSettings, updateSettings } from '../../settings'
import { playSfx, withClick } from '../../sfx'
import { tutorialLayer } from './tutorial.layer'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CloseButton } from './popupParts'
import {
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_ON_ACCENT,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_COLOR_WELL,
  POPUP_RADIUS,
  SETTINGS_BUTTON_HEIGHT,
  SETTINGS_BUTTON_WIDTH,
  SETTINGS_HEADER_HEIGHT,
  SETTINGS_PADDING,
  SETTINGS_PANEL_WIDTH,
  SETTINGS_ROW_FONT_SIZE,
  SETTINGS_ROW_GAP,
  SETTINGS_ROW_HEIGHT,
  SETTINGS_TITLE_FONT_SIZE,
  SETTINGS_TOGGLE_HEIGHT
} from '../constants'

/** One labelled on/off row, on its own card. */
function SettingRow(props: {
  key?: string
  id: string
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <Row
      key={`${props.id}_row`}
      height={SETTINGS_ROW_HEIGHT}
      spacing={0}
      justifyContent="space-between"
      alignItems="center"
      padding={{ left: 20, right: 20 }}
      uiTransform={{ flexShrink: 0 }}
    >
      <Background key={`${props.id}_card`} backgroundColor={POPUP_COLOR_CARD} borderRadius={POPUP_RADIUS - 4} />
      <Text
        key={`${props.id}_label`}
        value={props.label}
        fontSize={SETTINGS_ROW_FONT_SIZE}
        fontColor={POPUP_COLOR_TEXT}
        textAlign="middle-left"
        // Kit Text defaults to width 100% and flexShrink 0, which pushes the toggle out past the row's end.
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <Toggle
        key={`${props.id}_toggle`}
        id={props.id}
        value={props.value}
        height={SETTINGS_TOGGLE_HEIGHT}
        backgroundColor={props.value ? POPUP_COLOR_ACCENT : POPUP_COLOR_WELL}
        toggleColor={POPUP_COLOR_TEXT}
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
 * Settings popup in the popup palette, centered on the FullScreen zone over the dimmed popup backdrop
 * (`popupBackdropLayer`; clicking it closes this popup), opened from the top-right gear button. Each toggle row
 * writes straight into `src/settings`, and the domains react from there. Replay tutorial closes this popup and opens the tutorial
 * from its first page.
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
    popupBackdropLayer.open('settings', () => this.close())
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    popupBackdropLayer.close('settings')
    this.hide()
  }

  protected body() {
    const settings = getSettings()
    return (
      <Column
        key="settings_window"
        width={SETTINGS_PANEL_WIDTH}
        height="auto"
        spacing={SETTINGS_ROW_GAP}
        padding={SETTINGS_PADDING}
        alignItems="stretch"
        pointerFilter="block"
      >
        <Background
          key="settings_chrome"
          backgroundColor={POPUP_COLOR_PANEL}
          borderColor={POPUP_COLOR_EDGE}
          borderRadius={POPUP_RADIUS}
          borderWidth={2}
        />
        <Row
          key="settings_header"
          height={SETTINGS_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
          uiTransform={{ flexShrink: 0 }}
        >
          <Text
            key="settings_title"
            value="Settings"
            fontSize={SETTINGS_TITLE_FONT_SIZE}
            fontColor={POPUP_COLOR_TEXT}
            uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
          />
          <CloseButton id="settings_close" onClose={() => this.close()} />
        </Row>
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
        <SettingRow
          key="setting_lmao"
          id="setting_lmao_mode"
          label="LMAO Mode"
          value={settings.lmaoMode}
          onChange={(value) => updateSettings({ lmaoMode: value })}
        />
        <Row
          key="settings_footer"
          height="auto"
          spacing={0}
          justifyContent="center"
          uiTransform={{ flexShrink: 0, margin: { top: SETTINGS_ROW_GAP } }}
        >
          <ButtonText
            key="btn_tutorial_replay"
            id="btn_tutorial_replay"
            textLabel="Replay tutorial"
            width={SETTINGS_BUTTON_WIDTH}
            height={SETTINGS_BUTTON_HEIGHT}
            fontSize={SETTINGS_ROW_FONT_SIZE}
            backgroundColor={POPUP_COLOR_ACCENT}
            borderColor={POPUP_COLOR_ACCENT}
            borderRadius={SETTINGS_BUTTON_HEIGHT / 2}
            fontColor={POPUP_COLOR_ON_ACCENT}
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
