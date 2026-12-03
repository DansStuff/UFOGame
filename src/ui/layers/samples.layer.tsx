import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Label, Layer, ProgressBar, ZoneType, getTheme } from '@stom66/dcl-ui-component-kit'
import { sampleTierProgress } from '../../samples'
import { SAMPLE_REWARD_TIERS } from '../../samples/constants'
import {
  SAMPLES_HUD_HEIGHT,
  SAMPLES_HUD_TOP,
  SAMPLES_HUD_WIDTH,
  SAMPLES_PROGRESS_GAP,
  SAMPLES_PROGRESS_HEIGHT
} from '../constants'

/** Live values written by src/ui/behaviors.ts. */
export const samplesHudState = {
  /** This player's total, or null until the server has loaded it. */
  samples: null as number | null
}

/** Pill text: the total and what it is working toward. */
function samplesLabel(samples: number | null): string {
  if (samples === null) return 'Samples: loading...'
  const { tiersReached, next } = sampleTierProgress(samples)
  if (next === null) return `Samples: ${samples}  ·  all ${SAMPLE_REWARD_TIERS.length} rewards unlocked`
  return `Samples: ${samples}  ·  reward ${tiersReached + 1} at ${next}`
}

// MARK: SamplesHudLayer
/**
 * This player's sample total, pinned top-center, with a bar toward the next reward tier.
 * Purely visual: never takes pointer input.
 */
class SamplesHudLayer extends Layer {
  constructor() {
    super({ id: 'samples-hud', zone: ZoneType.FullScreen, zIndex: 1 })
  }

  protected body() {
    const theme = getTheme()
    const samples = samplesHudState.samples
    const progress = sampleTierProgress(samples ?? 0)
    // Full once every tier is reached.
    const barMin = progress.next === null ? 0 : progress.from
    const barMax = progress.next ?? 1
    const barValue = progress.next === null ? 1 : (samples ?? 0)
    return (
      <UiEntity
        key="samples_bar"
        uiTransform={{
          width: '100%',
          height: SAMPLES_HUD_HEIGHT + SAMPLES_PROGRESS_GAP + SAMPLES_PROGRESS_HEIGHT,
          positionType: 'absolute',
          position: { top: SAMPLES_HUD_TOP, left: 0 },
          flexDirection: 'column',
          justifyContent: 'flex-start',
          alignItems: 'center',
          pointerFilter: 'none'
        }}
      >
        <Label
          key="samples_label"
          value={samplesLabel(samples)}
          width={SAMPLES_HUD_WIDTH}
          height={SAMPLES_HUD_HEIGHT}
          backgroundColor={theme.colors.dark}
          fontColor={theme.colors.light}
          textAlign="middle-center"
          pointerFilter="none"
        />
        <ProgressBar
          key="samples_progress"
          id="samples_progress"
          value={barValue}
          minValue={barMin}
          maxValue={barMax}
          width={SAMPLES_HUD_WIDTH}
          height={SAMPLES_PROGRESS_HEIGHT}
          fillColor={theme.colors.secondary}
          uiTransform={{ margin: { top: SAMPLES_PROGRESS_GAP } }}
        />
      </UiEntity>
    )
  }
}

export const samplesHudLayer = new SamplesHudLayer()
