import type { Layer } from '@stom66/dcl-ui-component-kit'
import { toastHostLayer } from '@stom66/dcl-ui-component-kit'
import { adminLayer } from './admin.layer'
import { cowSamplesLayer } from './cowSamples.layer'
import { doubleSamplesLayer } from './doubleSamples.layer'
import { hudButtonsLayer } from './hudButtons.layer'
import { popupBackdropLayer } from './popupBackdrop.layer'
import { probeRewardsLayer } from './probeRewards.layer'
import { probeTargetsLayer } from './probeTargets.layer'
import { redeemLayer } from './redeem.layer'
import { settingsLayer } from './settings.layer'
import { rarityLayer } from './rarity.layer'
import { rewardSentLayer } from './rewardSent.layer'
import { tutorialLayer } from './tutorial.layer'

/**
 * Every HUD layer, bottom to top. Paint order also follows each Layer's zIndex.
 * toastHostLayer stays last so showToast() works from any domain.
 * hudButtonsLayer comes after popupBackdropLayer: zIndex orders drawing, but mobile touch picks by tree order, so
 * with the backdrop later in the list it took taps meant for the cow button spotlit over it in the tutorial's last
 * step. The row is hidden whenever a popup is open, so it never sits over one otherwise.
 * debug.layer.tsx (the I Fell and Crash buttons) is left out but kept: import `debugLayer` from it and put it first
 * here to bring the buttons back.
 */
export const layers: Layer[] = [adminLayer, cowSamplesLayer, probeTargetsLayer, probeRewardsLayer, popupBackdropLayer, hudButtonsLayer, redeemLayer, settingsLayer, rarityLayer, doubleSamplesLayer, rewardSentLayer, tutorialLayer, toastHostLayer]
