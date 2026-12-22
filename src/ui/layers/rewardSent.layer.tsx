import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Background, ButtonText, Column, Layer, ZoneType } from '@stom66/dcl-ui-component-kit'
import { playSfx } from '../../sfx'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { CenteredText } from './popupParts'
import {
  POPUP_COLOR_ACCENT,
  POPUP_COLOR_EDGE,
  POPUP_COLOR_ON_ACCENT,
  POPUP_COLOR_PANEL,
  POPUP_COLOR_TEXT,
  POPUP_RADIUS,
  REDEEM_REWARD_IMAGE,
  REWARD_SENT_BUTTON_FONT_SIZE,
  REWARD_SENT_BUTTON_HEIGHT,
  REWARD_SENT_BUTTON_WIDTH,
  REWARD_SENT_GAP,
  REWARD_SENT_IMAGE_SIZE,
  REWARD_SENT_PADDING,
  REWARD_SENT_PANEL_WIDTH,
  REWARD_SENT_TEXT,
  REWARD_SENT_TEXT_FONT_SIZE,
  REWARD_SENT_TITLE,
  REWARD_SENT_TITLE_FONT_SIZE
} from '../constants'

// MARK: RewardSentLayer
/**
 * Reward sent popup in the popup palette, centered over the dimmed popup backdrop (`popupBackdropLayer`; clicking it
 * closes this): the title, the wearable's picture, a line saying it is on its way to the wallet, and OK. Opened by
 * `behaviors.ts` when the server reports the wearable assigned to this player, and from the admin panel to test it.
 * Plays the reward chime when it opens.
 */
class RewardSentLayer extends Layer {
  constructor() {
    super({
      id: 'rewardSent',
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
    playSfx('rewardChime')
    popupBackdropLayer.open('rewardSent', () => this.close())
    this.show()
  }

  close(): void {
    if (!this.isOpen) return
    playSfx('uiWhooshOut')
    popupBackdropLayer.close('rewardSent')
    this.hide()
  }

  protected body() {
    return (
      <Column
        key="reward_sent_window"
        width={REWARD_SENT_PANEL_WIDTH}
        height="auto"
        spacing={REWARD_SENT_GAP}
        padding={REWARD_SENT_PADDING}
        alignItems="center"
        pointerFilter="block"
      >
        <Background
          key="reward_sent_chrome"
          backgroundColor={POPUP_COLOR_PANEL}
          borderColor={POPUP_COLOR_EDGE}
          borderRadius={POPUP_RADIUS}
          borderWidth={2}
        />
        <CenteredText
          key="reward_sent_title"
          value={REWARD_SENT_TITLE}
          fontSize={REWARD_SENT_TITLE_FONT_SIZE}
          fontColor={POPUP_COLOR_ACCENT}
        />
        <UiEntity
          key="reward_sent_image"
          uiTransform={{ width: REWARD_SENT_IMAGE_SIZE, height: REWARD_SENT_IMAGE_SIZE, flexShrink: 0 }}
          uiBackground={{ textureMode: 'stretch', texture: { src: REDEEM_REWARD_IMAGE } }}
        />
        <CenteredText
          key="reward_sent_text"
          value={REWARD_SENT_TEXT}
          fontSize={REWARD_SENT_TEXT_FONT_SIZE}
          fontColor={POPUP_COLOR_TEXT}
        />
        <ButtonText
          key="btn_reward_sent_ok"
          id="btn_reward_sent_ok"
          textLabel="OK"
          width={REWARD_SENT_BUTTON_WIDTH}
          height={REWARD_SENT_BUTTON_HEIGHT}
          fontSize={REWARD_SENT_BUTTON_FONT_SIZE}
          backgroundColor={POPUP_COLOR_ACCENT}
          borderColor={POPUP_COLOR_ACCENT}
          borderRadius={REWARD_SENT_BUTTON_HEIGHT / 2}
          fontColor={POPUP_COLOR_ON_ACCENT}
          callback={() => {
            playSfx('uiClick')
            this.close()
          }}
        />
      </Column>
    )
  }
}

export const rewardSentLayer = new RewardSentLayer()
