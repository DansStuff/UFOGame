/**
 * Writes the crew sample total onto the samples HUD, opens the tutorial when the
 * camera fly-in lands, advances its flipbook, and hides the top-right buttons and
 * the mobile controls while a popup covers them.
 * Layout lives in src/ui/layers. This file is the only thing that changes those values.
 */
import { engine, InputAction, TouchScreenControls } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { onIntroFinished } from '../camera/intro'
import { getGameState } from '../gamestate'
import { hudButtonsLayer } from './layers/hudButtons.layer'
import { redeemLayer } from './layers/redeem.layer'
import { samplesHudState as samplesHud } from './layers/samples.layer'
import { settingsLayer } from './layers/settings.layer'
import { tutorialLayer } from './layers/tutorial.layer'

/** Buttons the stock mobile HUD keeps hidden. This SDK build has no showDefault(). */
const STOCK_HIDDEN_TOUCH_BUTTONS = [
  InputAction.IA_SECONDARY,
  InputAction.IA_ACTION_3,
  InputAction.IA_ACTION_4,
  InputAction.IA_ACTION_5,
  InputAction.IA_ACTION_6
]

let popupWasOpen = false

/** Hides the top-right buttons, joystick and touch buttons while the tutorial, redeem or settings popup is open. */
function syncPopupCovers(): void {
  const open = tutorialLayer.isOpen || redeemLayer.isOpen || settingsLayer.isOpen
  if (open === popupWasOpen) return
  popupWasOpen = open
  if (open) {
    hudButtonsLayer.hide()
    TouchScreenControls.hideAll()
    TouchScreenControls.hideJoystick()
    return
  }
  hudButtonsLayer.show()
  TouchScreenControls.showAll()
  TouchScreenControls.hide(STOCK_HIDDEN_TOUCH_BUTTONS)
  TouchScreenControls.showJoystick()
}

export function registerUiBehaviors(): void {
  if (isServer()) return
  onIntroFinished(() => tutorialLayer.open())
  engine.addSystem(function UiBehaviorSystem(dt: number) {
    tutorialLayer.tick(dt)
    samplesHud.samplesCollected = getGameState().samplesCollected
    syncPopupCovers()
  })
}
