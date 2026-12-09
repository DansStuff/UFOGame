import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Background, ButtonText, Column, Layer, Row, Tabs, Text, Toggle, ZoneType } from '@stom66/dcl-ui-component-kit'
import { getLocalPlayerStats } from '../../samples'
import { getSettings, updateSettings } from '../../settings'
import { playSfx, withClick } from '../../sfx'
import { tutorialLayer } from './tutorial.layer'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CenteredText, CloseButton } from './popupParts'
import {
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_CARD,
  POPUP_COLOR_MUTED,
  POPUP_COLOR_ON_ACCENT,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_COLOR_WELL,
  POPUP_RADIUS,
  SETTINGS_BUTTON_HEIGHT,
  SETTINGS_BUTTON_WIDTH,
  SETTINGS_PANEL_WIDTH,
  SETTINGS_ROW_FONT_SIZE,
  SETTINGS_ROW_GAP,
  SETTINGS_ROW_HEIGHT,
  SETTINGS_STAT_FONT_SIZE,
  SETTINGS_TAB_FONT_SIZE,
  SETTINGS_TAB_HEIGHT,
  SETTINGS_TOGGLE_HEIGHT,
  SETTINGS_WINDOW_HEIGHT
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

/** One stat on its own card: the label at the left, the count at the right. */
function StatRow(props: { key?: string; id: string; label: string; value: number }) {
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
        // Kit Text defaults to width 100% and flexShrink 0, which pushes the count out past the row's end.
        uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
      />
      <Text
        key={`${props.id}_value`}
        value={String(props.value)}
        fontSize={SETTINGS_STAT_FONT_SIZE}
        fontColor={POPUP_COLOR_ACCENT}
        textAlign="middle-right"
        textWrap="nowrap"
        uiTransform={{ width: 'auto', flexShrink: 0, alignSelf: 'center' }}
      />
    </Row>
  )
}

// MARK: Tabs

type SettingsTab = 'settings' | 'stats'

const TABS_ID = 'settings_tabs'

const TABS: Array<{ tab: SettingsTab; label: string }> = [
  { tab: 'settings', label: 'Settings' },
  { tab: 'stats', label: 'Stats' }
]

// MARK: SettingsLayer
/**
 * Settings popup in the popup palette, centered on the FullScreen zone over the dimmed popup backdrop
 * (`popupBackdropLayer`; clicking it closes this popup), opened from the top-right gear button. The kit's Tabs, like
 * the cow window, with a round close button at the right end of the tab row.
 * Settings: each toggle row writes straight into `src/settings`, and the domains react from there. Replay tutorial
 * closes this popup and opens the tutorial from its first page.
 * Stats: this player's lifetime counts from their save (`getLocalPlayerStats`): corn eaten, tabloids read, cows
 * probed and crashes ("Trauma").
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
    return (
      <UiEntity
        key="settings_window"
        uiTransform={{
          width: SETTINGS_PANEL_WIDTH,
          height: SETTINGS_WINDOW_HEIGHT,
          flexDirection: 'column',
          pointerFilter: 'block'
        }}
      >
        <Tabs
          key={TABS_ID}
          id={TABS_ID}
          defaultTab="settings"
          backgroundColor={POPUP_COLOR_PANEL}
          uiTransform={{ flexGrow: 1 }}
          tabHeight={SETTINGS_TAB_HEIGHT}
          fontSize={SETTINGS_TAB_FONT_SIZE}
          onChange={() => playSfx('uiClick')}
          tabs={TABS.map((entry) => ({
            id: entry.tab,
            label: entry.label,
            content: () => (entry.tab === 'stats' ? this.statsBody() : this.settingsBody())
          }))}
        />
        <CloseButton
          id="settings_close"
          onClose={() => this.close()}
          uiTransform={{ positionType: 'absolute', position: { top: 0, right: 0 } }}
        />
      </UiEntity>
    )
  }

  private settingsBody() {
    const settings = getSettings()
    return (
      <Column key="settings_body" width="100%" height="auto" spacing={SETTINGS_ROW_GAP} alignItems="stretch">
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

  private statsBody() {
    const stats = getLocalPlayerStats()
    if (stats === null) {
      return (
        <Column key="stats_body" width="100%" flexGrow={1} spacing={0} justifyContent="center" alignItems="center">
          <CenteredText
            key="stats_loading"
            value="Loading stats..."
            fontSize={SETTINGS_ROW_FONT_SIZE}
            fontColor={POPUP_COLOR_MUTED}
          />
        </Column>
      )
    }
    return (
      <Column key="stats_body" width="100%" height="auto" spacing={SETTINGS_ROW_GAP} alignItems="stretch">
        <StatRow key="stat_corn" id="stat_corn" label="Corn eaten" value={stats.cornEaten} />
        <StatRow key="stat_tabloids" id="stat_tabloids" label="Tabloids read" value={stats.tabloidsRead} />
        <StatRow key="stat_probes" id="stat_probes" label="Cows probed" value={stats.probes} />
        <StatRow key="stat_crashes" id="stat_crashes" label="Trauma (times crashed)" value={stats.crashes} />
      </Column>
    )
  }
}

export const settingsLayer = new SettingsLayer()
