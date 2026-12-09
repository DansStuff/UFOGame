import ReactEcs, { UiEntity } from '@dcl/sdk/react-ecs'
import { Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import { ButtonText, Layer, ZoneType, getTheme } from '@stom66/dcl-ui-component-kit'
import { withClick } from '../../sfx'
import { DEBUG_BUTTON_HEIGHT, DEBUG_BUTTON_WIDTH, DEBUG_SPAWN_X, DEBUG_SPAWN_Y, DEBUG_SPAWN_Z } from '../constants'
import { markActivity } from '../../player/activity'
import { CRASH_DEBUG_ENABLED } from '../../crash/constants'
import { requestDebugCrash } from '../../networking/client'

function returnToShip(): void {
  markActivity()
  void movePlayerTo({
    newRelativePosition: Vector3.create(DEBUG_SPAWN_X, DEBUG_SPAWN_Y, DEBUG_SPAWN_Z)
  })
}

// MARK: DebugLayer
/**
 * Temporary debug controls. One button returns the player to the scene spawn; Crash (while `CRASH_DEBUG_ENABLED`) crashes the ship for everyone.
 * Not shown: left out of the HUD's layer list (layers/index.ts), kept in case the buttons come back.
 */
class DebugLayer extends Layer {
  constructor() {
    super({ id: 'debug', zone: ZoneType.BottomCenter, zIndex: 2 })
  }

  protected body() {
    const theme = getTheme()
    return (
      <UiEntity key="debug_row" uiTransform={{ flexDirection: 'row' }}>
        <ButtonText
          key="btn_debug_return"
          id="btn_debug_return"
          textLabel="I Fell :("
          width={DEBUG_BUTTON_WIDTH}
          height={DEBUG_BUTTON_HEIGHT}
          backgroundColor={theme.colors.dark}
          fontColor={theme.colors.light}
          callback={withClick(returnToShip)}
        />
        {CRASH_DEBUG_ENABLED ? <UiEntity key="debug_gap" uiTransform={{ width: 12 }} /> : null}
        {CRASH_DEBUG_ENABLED ? (
          <ButtonText
            key="btn_debug_crash"
            id="btn_debug_crash"
            textLabel="Crash"
            width={DEBUG_BUTTON_WIDTH}
            height={DEBUG_BUTTON_HEIGHT}
            backgroundColor={theme.colors.dark}
            fontColor={theme.colors.light}
            callback={withClick(requestDebugCrash)}
          />
        ) : null}
      </UiEntity>
    )
  }
}

export const debugLayer = new DebugLayer()
