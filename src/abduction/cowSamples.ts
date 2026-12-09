/**
 * Client-only. How much of the cow's samples is left while it rides the ship, for the
 * HUD's bar (`ui/layers/cowSamples.layer.tsx`).
 */
import { getGameState } from '../gamestate'
import { Abductable, findAbductable } from './components'
import { cowTypeProbes } from './models'

/** Share of the cow's samples left, 0 to 1, while it is aboard; null otherwise. */
export function getCowSamplesFraction(): number | null {
  if (!getGameState().abductableOnShip) return null
  const cow = findAbductable()
  if (cow === null) return null
  const { samples, model } = Abductable.get(cow)
  const total = cowTypeProbes(model)
  if (total <= 0) return null
  return Math.min(Math.max(samples / total, 0), 1)
}
