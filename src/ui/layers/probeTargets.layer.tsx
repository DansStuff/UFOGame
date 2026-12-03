import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Icon, Layer, ZoneType, atlasIconsFontAwesome } from '@stom66/dcl-ui-component-kit'
import { getProbeTargets, hitProbeTarget, probeTargetProgress, type ProbeTarget } from '../../probing'
import {
  PROBE_TARGET_HAND_COLOR,
  PROBE_TARGET_HAND_OFFSET,
  PROBE_TARGET_HAND_ROTATION_DEGREES,
  PROBE_TARGET_HAND_SIZE,
  PROBE_TARGET_INNER_COLOR,
  PROBE_TARGET_OUTER_COLOR,
  PROBE_TARGET_OUTLINE_COLOR,
  PROBE_TARGET_OUTLINE_WIDTH,
  PROBE_TARGET_SIZE
} from '../constants'

/**
 * One circle: the outer to hit, the inner growing to fill it as its time runs out, and a
 * pointing hand at the bottom right as a tap hint. The hand lets clicks through.
 */
function ProbeTargetCircle(props: { key?: string; target: ProbeTarget }) {
  const { target } = props
  // Grows to the inside of the outline, not over it.
  const inner = Math.max(0, (PROBE_TARGET_SIZE - 2 * PROBE_TARGET_OUTLINE_WIDTH) * probeTargetProgress(target))
  return (
    <UiEntity
      key={`probe_target_${target.id}`}
      uiTransform={{
        positionType: 'absolute',
        position: { left: `${target.xPercent}%`, top: `${target.yPercent}%` },
        width: PROBE_TARGET_SIZE,
        height: PROBE_TARGET_SIZE,
        margin: { left: -PROBE_TARGET_SIZE / 2, top: -PROBE_TARGET_SIZE / 2 },
        borderRadius: PROBE_TARGET_SIZE / 2,
        borderWidth: PROBE_TARGET_OUTLINE_WIDTH,
        borderColor: PROBE_TARGET_OUTLINE_COLOR,
        justifyContent: 'center',
        alignItems: 'center',
        pointerFilter: 'block'
      }}
      uiBackground={{ color: PROBE_TARGET_OUTER_COLOR }}
      // Down, not up: a quick tap or click counts as soon as it lands, on mobile and desktop.
      onMouseDown={() => hitProbeTarget(target.id)}
    >
      <UiEntity
        key={`probe_target_${target.id}_inner`}
        uiTransform={{ width: inner, height: inner, borderRadius: inner / 2, pointerFilter: 'none' }}
        uiBackground={{ color: PROBE_TARGET_INNER_COLOR }}
      />
      <Icon
        key={`probe_target_${target.id}_hand`}
        src={atlasIconsFontAwesome.source}
        uvs={atlasIconsFontAwesome.uv.handPointer}
        rotate={PROBE_TARGET_HAND_ROTATION_DEGREES}
        width={PROBE_TARGET_HAND_SIZE}
        height={PROBE_TARGET_HAND_SIZE}
        iconColor={PROBE_TARGET_HAND_COLOR}
        pointerFilter="none"
        uiTransform={{
          positionType: 'absolute',
          position: { left: PROBE_TARGET_SIZE * PROBE_TARGET_HAND_OFFSET, top: PROBE_TARGET_SIZE * PROBE_TARGET_HAND_OFFSET }
        }}
      />
    </UiEntity>
  )
}

// MARK: ProbeTargetsLayer
/**
 * Circles to tap or click in the probe minigame (`src/probing/targets.ts`), over the whole
 * screen. Only the circles take pointer input; the rest of the layer lets clicks through.
 */
class ProbeTargetsLayer extends Layer {
  constructor() {
    super({ id: 'probe-targets', zone: ZoneType.FullScreen, zIndex: 5 })
  }

  protected body() {
    return (
      <UiEntity
        key="probe_targets"
        uiTransform={{
          positionType: 'absolute',
          position: { top: 0, left: 0 },
          width: '100%',
          height: '100%',
          pointerFilter: 'none'
        }}
      >
        {getProbeTargets().map((target) => (
          <ProbeTargetCircle key={`probe_target_${target.id}`} target={target} />
        ))}
      </UiEntity>
    )
  }
}

export const probeTargetsLayer = new ProbeTargetsLayer()
