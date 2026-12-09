/**
 * Picks and looks up rows of COW_TYPES. The server picks a row for each new cow, and rolls whether it is golden,
 * and syncs both on GameState (`abductableModel`, `abductableGolden`); everyone looks the row up from that index.
 * The math is in rarity.ts; this file feeds it COW_TYPES, the luck and the constants.
 */
import { isForceGolden } from '../admin'
import {
  COW_GOLDEN_CHANCE,
  COW_GOLDEN_MIN_PLAYERS,
  COW_LUCK_BASE,
  COW_SAMPLE_SCALING,
  COW_TYPES,
  type CowType
} from './constants'
import { cowOneIn, cowProbeCount, cowSamplesPerProbe, goldenChance, pickCowIndex } from './rarity'

/** The row at a synced index. An index this build does not know falls back to the first row. */
export function cowTypeAt(index: number): CowType {
  const cow = COW_TYPES[index] ?? COW_TYPES[0]
  if (!cow) throw new Error('COW_TYPES is empty')
  return cow
}

/** The luck multiplier for the next cow's kind and golden rolls. Raise it here under the conditions that boost it. */
export function cowLuck(): number {
  return COW_LUCK_BASE
}

/** A random row index at this luck (rarity.ts). */
export function pickCowTypeIndex(luck: number): number {
  return pickCowIndex(COW_TYPES, luck)
}

/** "1 in N" on a row's card, at luck 1. */
export function cowTypeOneIn(index: number): number {
  return cowOneIn(COW_TYPES, index)
}

/** Probes a cow of this row takes before it is replaced. */
export function cowTypeProbes(index: number): number {
  return cowProbeCount(COW_TYPES, index, COW_SAMPLE_SCALING)
}

/** Samples each probe of a cow of this row gives every player in the scene. */
export function cowTypeSamplesPerProbe(index: number): number {
  return cowSamplesPerProbe(COW_TYPES, index, COW_SAMPLE_SCALING)
}

/** Chance a new cow is golden with this many players in the scene, at this luck. */
export function cowGoldenChance(playerCount: number, luck: number): number {
  return goldenChance(COW_GOLDEN_CHANCE, luck, playerCount, COW_GOLDEN_MIN_PLAYERS)
}

/** Server-only. The second roll a new cow must pass to be golden. An admin can force it (`admin/`). */
export function rollGolden(playerCount: number, luck: number): boolean {
  if (isForceGolden()) return true
  return Math.random() < cowGoldenChance(playerCount, luck)
}
