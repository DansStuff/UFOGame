import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Layer, ZoneType, easingFunctions, lerp } from '@stom66/dcl-ui-component-kit'
import { setOnDailyBonus } from '../../networking/client'
import { onProbeTargetHit } from '../../probing'
import { playSfx } from '../../sfx'
import {
  PROBE_DAILY_BONUS_FLY_SECONDS,
  PROBE_DAILY_BONUS_FONT_SIZE,
  PROBE_DAILY_BONUS_HOLD_FRACTION,
  PROBE_DAILY_BONUS_RISE_PERCENT,
  PROBE_REWARD_COLOR,
  PROBE_REWARD_END_SCALE,
  PROBE_REWARD_FLY_SECONDS,
  PROBE_REWARD_FONT_SIZE,
  PROBE_REWARD_GOLDEN_COLOR,
  PROBE_REWARD_OUTLINE_COLOR,
  PROBE_REWARD_OUTLINE_PIXELS,
  PROBE_REWARD_POP_FRACTION,
  PROBE_REWARD_POP_SCALE
} from '../constants'
import { OutlinedText } from '../components/outlinedText'
import { redeemButtonCenterPercent } from './hudButtons.layer'

/** Text on its way from a hit circle to the Redeem Samples button: a probe's "+N", or the daily bonus. */
type Flyer = {
  id: number
  text: string
  color: Color4
  /** Font size at full size, in virtual pixels. */
  fontSize: number
  /** Seconds from appearing to reaching the button. */
  seconds: number
  /** Share of `seconds` spent popping up and holding in place before it heads for the button. */
  holdFraction: number
  /** Start, in percent of the screen from the left and the top. */
  fromX: number
  fromY: number
  /** Date.now() when it appeared. */
  startedAt: number
}

const flyers: Flyer[] = []
let nextFlyerId = 1
/** Where this player's last hit circle was, for the daily bonus that the server confirms a moment later. */
let lastHit = { x: 50, y: 50 }

/** Box each flyer's text is centered in, in virtual pixels: wide enough for its text at pop size. */
const FLYER_BOX_HEIGHT = 180
function flyerBoxWidth(flyer: Flyer): number {
  return Math.max(360, Math.ceil(flyer.text.length * flyer.fontSize * PROBE_REWARD_POP_SCALE * 0.62))
}

/** Where a flyer is and how big, `t` from 0 (appears) to 1 (reaches the button). */
function flyerPose(flyer: Flyer, t: number, to: { x: number; y: number }): { x: number; y: number; scale: number } {
  // The pop takes PROBE_REWARD_POP_FRACTION of a probe's flight, however long this flyer holds after it.
  const popEnd = Math.min(flyer.holdFraction, (PROBE_REWARD_POP_FRACTION * PROBE_REWARD_FLY_SECONDS) / flyer.seconds)
  if (t < popEnd) {
    // Pop up in place: grow past full size with a little overshoot.
    const pop = easingFunctions.easeOutBack(t / popEnd)
    return { x: flyer.fromX, y: flyer.fromY, scale: lerp(0.4, PROBE_REWARD_POP_SCALE, pop) }
  }
  if (t < flyer.holdFraction) return { x: flyer.fromX, y: flyer.fromY, scale: PROBE_REWARD_POP_SCALE }
  // Then accelerate toward the button, shrinking as it goes.
  const travel = (t - flyer.holdFraction) / (1 - flyer.holdFraction)
  const eased = easingFunctions.easeInCubic(travel)
  return {
    x: lerp(flyer.fromX, to.x, eased),
    y: lerp(flyer.fromY, to.y, eased),
    scale: lerp(PROBE_REWARD_POP_SCALE, PROBE_REWARD_END_SCALE, eased)
  }
}

// MARK: ProbeRewardsLayer
/**
 * "+N" rewards flying from each circle this player hits in the probe minigame to the Redeem
 * Samples button, light blue, or gold from a golden cow. Shown on the hit, before the server confirms it.
 * When the server says a probe claimed the daily bonus (`notifyDailyBonus`), a gold "Daily Bonus! +N" pops up above
 * the last circle hit with the reward chime, holds a moment, and flies the same way.
 */
class ProbeRewardsLayer extends Layer {
  constructor() {
    super({ id: 'probe-rewards', zone: ZoneType.FullScreen, zIndex: 6 })
    onProbeTargetHit((target, samples, golden) => {
      lastHit = { x: target.xPercent, y: target.yPercent }
      flyers.push({
        id: nextFlyerId++,
        text: `+${samples}`,
        color: golden ? PROBE_REWARD_GOLDEN_COLOR : PROBE_REWARD_COLOR,
        fontSize: PROBE_REWARD_FONT_SIZE,
        seconds: PROBE_REWARD_FLY_SECONDS,
        holdFraction: PROBE_REWARD_POP_FRACTION,
        fromX: target.xPercent,
        fromY: target.yPercent,
        startedAt: Date.now()
      })
    })
    setOnDailyBonus((amount) => {
      playSfx('rewardChime')
      flyers.push({
        id: nextFlyerId++,
        text: `Daily Bonus! +${amount}`,
        color: PROBE_REWARD_GOLDEN_COLOR,
        fontSize: PROBE_DAILY_BONUS_FONT_SIZE,
        seconds: PROBE_DAILY_BONUS_FLY_SECONDS,
        holdFraction: PROBE_DAILY_BONUS_HOLD_FRACTION,
        fromX: lastHit.x,
        fromY: Math.max(10, lastHit.y - PROBE_DAILY_BONUS_RISE_PERCENT),
        startedAt: Date.now()
      })
    })
  }

  protected body() {
    const now = Date.now()
    for (let index = flyers.length - 1; index >= 0; index--) {
      if (now - flyers[index].startedAt >= flyers[index].seconds * 1000) flyers.splice(index, 1)
    }
    const to = redeemButtonCenterPercent()
    return (
      <UiEntity
        key="probe_rewards"
        uiTransform={{
          positionType: 'absolute',
          position: { top: 0, left: 0 },
          width: '100%',
          height: '100%',
          pointerFilter: 'none'
        }}
      >
        {flyers.map((flyer) => {
          const t = (now - flyer.startedAt) / (flyer.seconds * 1000)
          const pose = flyerPose(flyer, t, to)
          const boxWidth = flyerBoxWidth(flyer)
          return (
            <UiEntity
              key={`probe_reward_${flyer.id}`}
              uiTransform={{
                positionType: 'absolute',
                position: { left: `${pose.x}%`, top: `${pose.y}%` },
                width: boxWidth,
                height: FLYER_BOX_HEIGHT,
                margin: { left: -boxWidth / 2, top: -FLYER_BOX_HEIGHT / 2 },
                pointerFilter: 'none'
              }}
            >
              <OutlinedText
                key={`probe_reward_${flyer.id}_text`}
                id={`probe_reward_${flyer.id}`}
                value={flyer.text}
                fontSize={Math.round(flyer.fontSize * pose.scale)}
                color={flyer.color}
                outline={PROBE_REWARD_OUTLINE_COLOR}
                outlinePixels={PROBE_REWARD_OUTLINE_PIXELS}
              />
            </UiEntity>
          )
        })}
      </UiEntity>
    )
  }
}

export const probeRewardsLayer = new ProbeRewardsLayer()
