/**
 * The abductable is a cow on the planet surface. The server picks a direction
 * once and stores it on GameState with a spawn id. Each client parents the cow to the planet along
 * that ray, so it spins with the surface. Each target starts with its own sample
 * count. A successful probe removes one. At zero a new id replaces the cow.
 * Local up points away from the planet origin.
 *
 * Server: `lift.ts` checks the ship is over the cow (surfaceZones geometry), owns the lift onto the ship, and the fall back down.
 * Client: `spawn.ts` and `placement.ts` mirror the cow from GameState,
 * `spinner.ts` tumbles it while airborne, `arrows.ts` drives the guidance arrows,
 * `cowSamples.ts` reports the samples left for the HUD bar, `sound.ts` plays the moo,
 * `wiggle.ts` plays a random wiggle clip when a probe is accepted, and `departure.ts` spins,
 * thins and lifts a fully probed cow away before the next one spawns.
 */
import { engine } from '@dcl/sdk/ecs'
import { isServer } from '@dcl/sdk/network'
import { setOnProbeAccepted } from '../networking/client'
import { AbductableArrowSystem, CompassArrowSystem, RedArrowSystem } from './arrows'
import { AbductableAngleSystem, replaceAbductable, resetLift } from './lift'
import { resetClientCarry } from './placement'
import { HideSamplesSignSystem } from './cowSamples'
import { resetSceneLookup } from './sceneLookup'
import { MooOnPickupSystem, preloadProbeClips, playProbeSound, resetMooSpeaker } from './sound'
import { AbductableSpawnSystem } from './spawn'
import { DepartureSystem, removeDepartingCows } from './departure'
import { SpinnerSystem } from './spinner'
import { playProbeWiggle } from './wiggle'

export { replaceAbductable } from './lift'
export { getCowAboard, type CowAboard } from './cowAboard'
export { getCowSamplesFraction } from './cowSamples'

export function setupAbduction(): void {
  resetSceneLookup()
  resetMooSpeaker()
  resetLift()
  resetClientCarry()

  if (isServer()) {
    replaceAbductable()
    engine.addSystem(AbductableAngleSystem)
    return
  }

  removeDepartingCows()
  setOnProbeAccepted(() => {
    playProbeSound()
    playProbeWiggle()
  })
  preloadProbeClips()
  engine.addSystem(AbductableSpawnSystem)
  engine.addSystem(DepartureSystem)
  engine.addSystem(SpinnerSystem)
  engine.addSystem(MooOnPickupSystem)
  engine.addSystem(RedArrowSystem)
  engine.addSystem(CompassArrowSystem)
  engine.addSystem(AbductableArrowSystem)
  engine.addSystem(HideSamplesSignSystem)
}
