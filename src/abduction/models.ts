/**
 * Picks and looks up rows of ABDUCTABLE_MODELS. The server picks a row for each new cow and syncs its index on
 * GameState (`abductableModel`); everyone looks the row up from that index.
 */
import { ABDUCTABLE_MODELS, type AbductableModel } from './constants'

/** The row at a synced index. An index this build does not know falls back to the first row. */
export function abductableModelAt(index: number): AbductableModel {
  const model = ABDUCTABLE_MODELS[index] ?? ABDUCTABLE_MODELS[0]
  if (!model) throw new Error('ABDUCTABLE_MODELS is empty')
  return model
}

/** A random row index, each row as likely as its `weight`. All weights zero picks the first row. */
export function pickAbductableModelIndex(): number {
  const total = ABDUCTABLE_MODELS.reduce((sum, model) => sum + Math.max(0, model.weight), 0)
  if (total <= 0) return 0
  let roll = Math.random() * total
  for (let i = 0; i < ABDUCTABLE_MODELS.length; i++) {
    roll -= Math.max(0, ABDUCTABLE_MODELS[i]?.weight ?? 0)
    if (roll < 0) return i
  }
  return ABDUCTABLE_MODELS.length - 1
}
