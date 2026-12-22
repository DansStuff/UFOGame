/**
 * Scene composition root. Calls each domain `setup*` and, on the client,
 * registers notify handlers. Server request handling lives in the state machine.
 */
import { isServer } from '@dcl/sdk/network'
import { setupAbduction } from './abduction'
import { setupAdmin } from './admin'
import { setupCamera } from './camera'
import { setupCargo } from './cargo'
import { setupCosmetics } from './cosmetics'
import { setupCrash } from './crash'
import { setupGameState } from './gamestate'
import { setupStateMachine } from './gamestate/stateMachine'
import { setupMusic } from './music'
import { setupClientRoom } from './networking/client'
import { setupPlanetProps } from './planetProps'
import { setupProbing } from './probing'
import { setupSamples } from './samples'
import { setupActivity } from './player/activity'
import { setupSceneEntities } from './scene/entities'
import { preloadModels } from './scene/modelPreload'
import { setupSkybox, setupSkyboxTime } from './scene/skybox'
import { setupSfx } from './sfx'
import { setupShipMotion } from './ship/motion'
import { setupProbes } from './ship/probes'
import { setupSaucerFX } from './ship/saucerFx'
import { setupShipSpeedSfx } from './ship/speedSfx'
import { setupShipWind } from './ship/wind'
import { setupShipSnow } from './ship/snow'
import { setupSurfaceZones } from './surfaceZones'
import { setupTabloids } from './tabloids'
import { registerUiBehaviors } from './ui/behaviors'
import { setupUi } from './ui/index'
// Scene Feedback starts itself on import, client and server (the server saves answers to Storage).
import './scene-feedback'

export function main() {
  setupGameState()
  setupAdmin()
  setupStateMachine()
  setupShipMotion()
  setupSurfaceZones()
  setupAbduction()
  setupCargo()
  setupPlanetProps()
  setupCrash()
  setupSamples()
  setupActivity()

  if (isServer()) {
    console.log('[SERVER] Init server')
    return
  }

  setupSkyboxTime()
  setupSkybox()
  setupSceneEntities()
  setupSfx()
  preloadModels()
  setupMusic()
  setupProbing()
  setupCamera()
  setupClientRoom()
  setupShipWind()
  setupShipSnow()
  setupSaucerFX()
  setupShipSpeedSfx()
  setupProbes()
  setupCosmetics()
  setupTabloids()
  setupUi()
  registerUiBehaviors()
}
