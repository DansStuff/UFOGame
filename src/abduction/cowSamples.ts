/**
 * Client-only. How much of the cow's samples is left while it rides the ship, for the
 * HUD's bar (`ui/layers/cowSamples.layer.tsx`).
 */
import { isShipGrounded } from '../crash/state'
import { getGameState } from '../gamestate'
import { Abductable, findAbductable } from './components'

/**
 * Share of the cow's samples left, 0 to 1, while it is aboard; null otherwise. Null too once the ship has
 * crashed: the cow aboard is lost, though the server only replaces it when the ship is moved back to spawn.
 */
export function getCowSamplesFraction(): number | null {
  if (!getGameState().abductableOnShip || isShipGrounded()) return null
  const cow = findAbductable()
  if (cow === null) return null
  // The cow's probe total depends on the crew when it spawned, so it comes from the server.
  const total = getGameState().abductableProbes
  if (total <= 0) return null
  return Math.min(Math.max(Abductable.get(cow).probesLeft / total, 0), 1)
}
