import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Layer, ZoneType, easingFunctions, lerp } from '@stom66/dcl-ui-component-kit'
import { onProbeTargetHit } from '../../probing'
import {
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

/** A "+N" on its way from a hit circle to the Redeem Samples button. */
type Flyer = {
  id: number
  text: string
  /** From a golden cow: drawn gold instead of light blue. */
  golden: boolean
  /** Start, in percent of the screen from the left and the top. */
  fromX: number
  fromY: number
  /** Date.now() when it appeared. */
  startedAt: number
}

const flyers: Flyer[] = []
let nextFlyerId = 1

/** Box each flyer's text is centered in, in virtual pixels. Large enough for "+99" at pop size. */
const FLYER_BOX_WIDTH = 360
const FLYER_BOX_HEIGHT = 180
/** Where a flyer is and how big, `t` from 0 (appears) to 1 (reaches the button). */
function flyerPose(flyer: Flyer, t: number, to: { x: number; y: number }): { x: number; y: number; scale: number } {
  if (t < PROBE_REWARD_POP_FRACTION) {
    // Pop up in place: grow past full size with a little overshoot.
    const pop = easingFunctions.easeOutBack(t / PROBE_REWARD_POP_FRACTION)
    return { x: flyer.fromX, y: flyer.fromY, scale: lerp(0.4, PROBE_REWARD_POP_SCALE, pop) }
  }
  // Then accelerate toward the button, shrinking as it goes.
  const travel = (t - PROBE_REWARD_POP_FRACTION) / (1 - PROBE_REWARD_POP_FRACTION)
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
 * Samples button. Purely visual and local: shown on the hit, before the server confirms it.
 */
class ProbeRewardsLayer extends Layer {
  constructor() {
    super({ id: 'probe-rewards', zone: ZoneType.FullScreen, zIndex: 6 })
    onProbeTargetHit((target, samples, golden) => {
      flyers.push({
        id: nextFlyerId++,
        text: `+${samples}`,
        golden,
        fromX: target.xPercent,
        fromY: target.yPercent,
        startedAt: Date.now()
      })
    })
  }

  protected body() {
    const now = Date.now()
    for (let index = flyers.length - 1; index >= 0; index--) {
      if (now - flyers[index].startedAt >= PROBE_REWARD_FLY_SECONDS * 1000) flyers.splice(index, 1)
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
          const t = (now - flyer.startedAt) / (PROBE_REWARD_FLY_SECONDS * 1000)
          const pose = flyerPose(flyer, t, to)
          return (
            <UiEntity
              key={`probe_reward_${flyer.id}`}
              uiTransform={{
                positionType: 'absolute',
                position: { left: `${pose.x}%`, top: `${pose.y}%` },
                width: FLYER_BOX_WIDTH,
                height: FLYER_BOX_HEIGHT,
                margin: { left: -FLYER_BOX_WIDTH / 2, top: -FLYER_BOX_HEIGHT / 2 },
                pointerFilter: 'none'
              }}
            >
              <OutlinedText
                key={`probe_reward_${flyer.id}_text`}
                id={`probe_reward_${flyer.id}`}
                value={flyer.text}
                fontSize={Math.round(PROBE_REWARD_FONT_SIZE * pose.scale)}
                color={flyer.golden ? PROBE_REWARD_GOLDEN_COLOR : PROBE_REWARD_COLOR}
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
