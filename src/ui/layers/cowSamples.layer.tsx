import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Layer, ProgressBar, ZoneType } from '@stom66/dcl-ui-component-kit'
import { getCowSamplesFraction } from '../../abduction/cowSamples'
import {
  COW_SAMPLES_BAR_BOTTOM_PERCENT,
  COW_SAMPLES_BAR_COLOR,
  COW_SAMPLES_BAR_HEIGHT,
  COW_SAMPLES_BAR_WIDTH_PERCENT
} from '../constants'

// MARK: CowSamplesLayer
/**
 * A bar at the bottom of the screen showing how many samples the cow has left, while it is
 * aboard the ship. It drains as the crew probes. No number: the bar says enough.
 * Purely visual: never takes pointer input.
 */
class CowSamplesLayer extends Layer {
  constructor() {
    super({ id: 'cow-samples', zone: ZoneType.FullScreen, zIndex: 4 })
  }

  protected body() {
    const fraction = getCowSamplesFraction()
    if (fraction === null) return <UiEntity key="cow_samples_none" uiTransform={{ display: 'none' }} />
    return (
      <UiEntity
        key="cow_samples"
        uiTransform={{
          positionType: 'absolute',
          position: { left: 0, bottom: `${COW_SAMPLES_BAR_BOTTOM_PERCENT}%` },
          width: '100%',
          height: COW_SAMPLES_BAR_HEIGHT,
          justifyContent: 'center',
          pointerFilter: 'none'
        }}
      >
        <ProgressBar
          key="cow_samples_bar"
          id="cow_samples_bar"
          value={fraction}
          minValue={0}
          maxValue={1}
          width={`${COW_SAMPLES_BAR_WIDTH_PERCENT}%`}
          height={COW_SAMPLES_BAR_HEIGHT}
          fillColor={COW_SAMPLES_BAR_COLOR}
        />
      </UiEntity>
    )
  }
}

export const cowSamplesLayer = new CowSamplesLayer()
