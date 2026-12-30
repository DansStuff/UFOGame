import ReactEcs from '@dcl/sdk/react-ecs'
import { Background, Column, Layer, Row, Text, ZoneType } from '@stom66/dcl-ui-component-kit'
import { isDoubleSamples } from '../../admin'
import { playSfx } from '../../sfx'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CloseButton } from './popupParts'
import {
  DOUBLE_SAMPLES_PANEL_WIDTH,
  DOUBLE_SAMPLES_TEXT,
  DOUBLE_SAMPLES_TEXT_LINES,
  DOUBLE_SAMPLES_TITLE,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_GOLD,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_RADIUS,
  RARITY_HEADER_HEIGHT,
  RARITY_PADDING,
  RARITY_PARAGRAPH_FONT_SIZE,
  RARITY_PARAGRAPH_GAP,
  RARITY_PARAGRAPH_LINE_HEIGHT,
  RARITY_TITLE_FONT_SIZE
} from '../constants'

// MARK: DoubleSamplesLayer
/**
 * Double samples popup in the popup palette, centered over the dimmed popup backdrop (`popupBackdropLayer`; clicking
 * it closes this), opened from the HUD x2 button. Says an admin has turned double samples on (`admin/`). Closes itself
 * if they are turned off while it is open, since the button that opened it is gone.
 */
class DoubleSamplesLayer extends Layer {
  constructor() {
    super({
      id: 'double-samples',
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
    popupBackdropLayer.open('double-samples', () => this.close())
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    popupBackdropLayer.close('double-samples')
    this.hide()
  }

  protected body() {
    if (this.isOpen && !isDoubleSamples()) this.close()
    return (
      <Column
        key="double_samples_window"
        width={DOUBLE_SAMPLES_PANEL_WIDTH}
        height="auto"
        spacing={RARITY_PARAGRAPH_GAP}
        padding={RARITY_PADDING}
        alignItems="stretch"
        pointerFilter="block"
      >
        <Background
          key="double_samples_chrome"
          backgroundColor={POPUP_COLOR_PANEL}
          borderColor={POPUP_COLOR_GOLD}
          borderRadius={POPUP_RADIUS}
          borderWidth={2}
        />
        <Row
          key="double_samples_header"
          height={RARITY_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
          uiTransform={{ flexShrink: 0 }}
        >
          <Text
            key="double_samples_title"
            value={DOUBLE_SAMPLES_TITLE}
            fontSize={RARITY_TITLE_FONT_SIZE}
            fontColor={POPUP_COLOR_GOLD}
            uiTransform={{ width: 'auto', flexGrow: 1, flexShrink: 1, alignSelf: 'center' }}
          />
          <CloseButton id="double_samples_close" onClose={() => this.close()} />
        </Row>
        <Text
          key="double_samples_text"
          value={DOUBLE_SAMPLES_TEXT}
          fontSize={RARITY_PARAGRAPH_FONT_SIZE}
          fontColor={POPUP_COLOR_TEXT}
          textAlign="top-left"
          textWrap="wrap"
          uiTransform={{
            width: '100%',
            height: DOUBLE_SAMPLES_TEXT_LINES * RARITY_PARAGRAPH_LINE_HEIGHT,
            flexShrink: 0
          }}
        />
      </Column>
    )
  }
}

export const doubleSamplesLayer = new DoubleSamplesLayer()
