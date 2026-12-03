import ReactEcs from '@dcl/sdk/react-ecs'
import {
  Background,
  ButtonImageClose,
  Column,
  H2,
  Layer,
  ProgressBar,
  Row,
  Text,
  ZoneType,
  getTheme
} from '@stom66/dcl-ui-component-kit'
import { getLocalPlayerSamples, sampleTierProgress } from '../../samples'
import { SAMPLE_REWARD_TIERS } from '../../samples/constants'
import { playSfx, withClick } from '../../sfx'
import {
  POPUP_PANEL_HEIGHT,
  POPUP_PANEL_WIDTH,
  REDEEM_BODY_GAP,
  REDEEM_HEADER_HEIGHT,
  REDEEM_PADDING,
  REDEEM_PROGRESS_HEIGHT,
  REDEEM_PROGRESS_WIDTH,
  REDEEM_TEXT_FONT_SIZE,
  REDEEM_TOTAL_FONT_SIZE
} from '../constants'

/** Line under the bar: what the next unlock needs. */
function nextUnlockText(samples: number): string {
  const { tiersReached, next } = sampleTierProgress(samples)
  if (next === null) return `All ${SAMPLE_REWARD_TIERS.length} rewards unlocked`
  const left = next - samples
  return `${left} more ${left === 1 ? 'sample' : 'samples'} to unlock reward ${tiersReached + 1} of ${SAMPLE_REWARD_TIERS.length}`
}

// MARK: RedeemLayer
/**
 * Sample redeem window, POPUP_PANEL_WIDTH x POPUP_PANEL_HEIGHT centered on the FullScreen
 * zone, opened from the top-right cow button. Shows this player's sample total and a bar
 * toward the next reward tier (`samples/`). Redeeming the rewards is not built yet.
 */
class RedeemLayer extends Layer {
  constructor() {
    super({
      id: 'redeem',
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
    const samples = getLocalPlayerSamples()
    const progress = sampleTierProgress(samples ?? 0)
    // Bar runs from the last tier reached to the next one; full once every tier is reached.
    const barMin = progress.next === null ? 0 : progress.from
    const barMax = progress.next ?? 1
    const barValue = progress.next === null ? 1 : (samples ?? 0)
    return (
      <Column
        key="redeem_window"
        width={POPUP_PANEL_WIDTH}
        height={POPUP_PANEL_HEIGHT}
        spacing={0}
        padding={REDEEM_PADDING}
        alignItems="flex-start"
        pointerFilter="block"
      >
        <Background key="redeem_chrome" borderColor={theme.colors.secondary} borderRadius={theme.border.radiusSmall} />
        <Row
          key="redeem_header"
          height={REDEEM_HEADER_HEIGHT}
          spacing={0}
          justifyContent="space-between"
          alignItems="center"
        >
          <H2 key="redeem_title" value="Redeem Samples" fontColor={theme.colors.light} alignSelf="center" />
          <ButtonImageClose key="btn_redeem_close" id="btn_redeem_close" callback={withClick(() => this.close())} />
        </Row>
        <Column key="redeem_body" flexGrow={1} spacing={REDEEM_BODY_GAP} justifyContent="center" alignItems="center">
          <Text
            key="redeem_total"
            value={samples === null ? 'Loading samples...' : `${samples} ${samples === 1 ? 'sample' : 'samples'} collected`}
            fontSize={REDEEM_TOTAL_FONT_SIZE}
            fontColor={theme.colors.light}
            textAlign="middle-center"
          />
          <ProgressBar
            key="redeem_progress"
            id="redeem_progress"
            value={barValue}
            minValue={barMin}
            maxValue={barMax}
            width={REDEEM_PROGRESS_WIDTH}
            height={REDEEM_PROGRESS_HEIGHT}
            fillColor={theme.colors.secondary}
          />
          <Text
            key="redeem_next"
            value={samples === null ? '' : nextUnlockText(samples)}
            fontSize={REDEEM_TEXT_FONT_SIZE}
            fontColor={theme.colors.light}
            textAlign="middle-center"
          />
        </Column>
      </Column>
    )
  }
}

export const redeemLayer = new RedeemLayer()
