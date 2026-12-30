/**
 * Opens the tutorial when the camera fly-in lands, for a player whose save says they have not finished it, advances
 * its flipbook, runs its last step (the cow button spotlit over the backdrop until clicked) and tells the server when
 * it is finished. Opens the reward sent popup when the server reports the wearable assigned to this player during the
 * visit. Hides the top-right buttons and the mobile controls while a popup covers them.
 * Layout lives in src/ui/layers. This file is the only thing that changes those values.
 */
import { engine, InputAction, TouchScreenControls } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { onIntroFinished } from '../camera/intro'
import { isCutscenePlaying } from '../crash/cutsceneState'
import { requestTutorialSeen } from '../networking/client'
import { getLocalPlayerRewardSent, getLocalPlayerTutorialSeen } from '../samples'
import { TUTORIAL_SEEN_WAIT_SECONDS } from './constants'
import { hudButtonsLayer, tickPayout } from './layers/hudButtons.layer'
import { popupBackdropLayer } from './layers/popupBackdrop.layer'
import { redeemLayer } from './layers/redeem.layer'
import { settingsLayer } from './layers/settings.layer'
import { rarityLayer } from './layers/rarity.layer'
import { doubleSamplesLayer } from './layers/doubleSamples.layer'
import { rewardSentLayer } from './layers/rewardSent.layer'
import { isFeedbackFormOpen } from './feedback'
import { isInProbeMinigame } from '../probing'
import { tutorialLayer } from './layers/tutorial.layer'

/** Buttons the stock mobile HUD keeps hidden. This SDK build has no showDefault(). */
const STOCK_HIDDEN_TOUCH_BUTTONS = [
  InputAction.IA_SECONDARY,
  InputAction.IA_ACTION_3,
  InputAction.IA_ACTION_4,
  InputAction.IA_ACTION_5,
  InputAction.IA_ACTION_6
]

let hudWasHidden = false
let controlsWereHidden = false

/**
 * Hides the top-right buttons while the tutorial panel, redeem, settings, rarity or double samples popup or the feedback form is open, or the crash cutscene
 * plays, and the joystick and touch buttons then and during the tutorial's cow-button step too. The step itself
 * lifts the top-right buttons over the backdrop.
 */
function syncPopupCovers(): void {
  const hudHidden = tutorialLayer.isPanelOpen || redeemLayer.isOpen || settingsLayer.isOpen || rarityLayer.isOpen || doubleSamplesLayer.isOpen || rewardSentLayer.isOpen || isFeedbackFormOpen() || isCutscenePlaying()
  hudButtonsLayer.setRedeemSpotlight(tutorialLayer.isSpotlightingRedeem && !hudHidden)
  if (hudHidden !== hudWasHidden) {
    hudWasHidden = hudHidden
    if (hudHidden) hudButtonsLayer.hide()
    else hudButtonsLayer.show()
  }
  const controlsHidden = hudHidden || tutorialLayer.isOpen
  if (controlsHidden === controlsWereHidden) return
  controlsWereHidden = controlsHidden
  if (controlsHidden) {
    TouchScreenControls.hideAll()
    TouchScreenControls.hideJoystick()
    return
  }
  TouchScreenControls.showAll()
  TouchScreenControls.hide(STOCK_HIDDEN_TOUCH_BUTTONS)
  TouchScreenControls.showJoystick()
}

/** Seconds the landed fly-in has waited for the save, or null when the tutorial is not waiting to open. */
let tutorialWait: number | null = null
/** True when the player finished the tutorial and the server has not been told yet (the room was not ready). */
let tutorialSeenUnsent = false

/**
 * Opens the tutorial once the save says this player has not finished it before, or after TUTORIAL_SEEN_WAIT_SECONDS
 * without an answer. Then retries telling the server the tutorial is finished until the room takes it.
 */
function tickTutorialSave(dt: number): void {
  if (tutorialWait !== null) {
    tutorialWait += dt
    const seen = getLocalPlayerTutorialSeen()
    if (seen !== null || tutorialWait >= TUTORIAL_SEEN_WAIT_SECONDS) {
      tutorialWait = null
      if (seen !== true) tutorialLayer.open()
    }
  }
  if (tutorialSeenUnsent && requestTutorialSeen()) tutorialSeenUnsent = false
}

/** The last `rewardSent` read for this player (null until the save has loaded), and whether the popup is owed. */
let lastRewardSent: boolean | null = null
let rewardPopupOwed = false

/**
 * Owes the reward sent popup when `rewardSent` turns from false to true while this player is here, so a player who
 * was sent it on an earlier visit never sees it. Shows it once nothing else covers the screen and this player is out
 * of the probe minigame (the probe that crosses the goal usually lands mid-minigame).
 */
function tickRewardSent(): void {
  const sent = getLocalPlayerRewardSent()
  if (sent !== null) {
    if (lastRewardSent === false && sent) rewardPopupOwed = true
    lastRewardSent = sent
  }
  if (!rewardPopupOwed) return
  const covered =
    tutorialLayer.isOpen || redeemLayer.isOpen || settingsLayer.isOpen || rarityLayer.isOpen || doubleSamplesLayer.isOpen || isFeedbackFormOpen() || isCutscenePlaying() || isInProbeMinigame()
  if (covered) return
  rewardPopupOwed = false
  rewardSentLayer.open()
}

export function registerUiBehaviors(): void {
  if (isServer()) return
  onIntroFinished(() => {
    tutorialWait = 0
  })
  tutorialLayer.onFinished(() => {
    tutorialSeenUnsent = true
  })
  hudButtonsLayer.onRedeemClicked(() => tutorialLayer.finish())
  engine.addSystem(function UiBehaviorSystem(dt: number) {
    tickTutorialSave(dt)
    tickRewardSent()
    tutorialLayer.tick(dt)
    popupBackdropLayer.tick(dt)
    tickPayout()
    syncPopupCovers()
  })
}
