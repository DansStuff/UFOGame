/**
 * Client-only. How much of the cow's samples is left while it rides the ship, for the
 * HUD's bar (`ui/layers/cowSamples.layer.tsx`). The SamplesRemaining text sign on the
 * ship that used to show the count is hidden here.
 */
import { EntityNames } from '../../assets/scene/entity-names'
import { getGameState } from '../gamestate'
import { Abductable, findAbductable, findAbductableModel } from './components'
import { findNamed, setVisible } from './sceneLookup'

/** Share of the cow's samples left, 0 to 1, while it is aboard; null otherwise. */
export function getCowSamplesFraction(): number | null {
  if (!getGameState().abductableOnShip) return null
  const cow = findAbductable()
  if (cow === null) return null
  const total = findAbductableModel(cow)?.samples ?? 0
  if (total <= 0) return null
  return Math.min(Math.max(Abductable.get(cow).samples / total, 0), 1)
}

/**
 * Keeps the old SamplesRemaining sign (a TextShape entity in the scene composite) hidden.
 * The HUD bar replaced it; delete the entity from the composite to drop this.
 */
export function HideSamplesSignSystem(): void {
  const sign = findNamed(EntityNames.SamplesRemaining)
  if (sign !== null) setVisible(sign, false)
}
