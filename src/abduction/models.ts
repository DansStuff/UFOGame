/**
 * Picks and looks up rows of COW_TYPES. The server picks a row for each new cow, and rolls whether it is golden,
 * and syncs both on GameState (`abductableModel`, `abductableGolden`); everyone looks the row up from that index.
 * The math is in rarity.ts; this file feeds it COW_TYPES, the luck and the constants.
 */
import { adminSamplesMultiplier, isForceGolden } from '../admin'
import {
  COW_GOLDEN_CHANCE,
  COW_GOLDEN_SAMPLES_MULTIPLIER,
  COW_LUCK_MAX,
  COW_LUCK_PER_EXTRA_PLAYER,
  COW_SAMPLE_SCALING,
  COW_TYPES,
  cowInSeason,
  type CowType
} from './constants'
import {
  cowOneIn,
  cowProbeCount,
  cowProbeSamples,
  cowSamplesPerProbe,
  crewLuck,
  goldenChance,
  pickCowIndex,
  type CowRarity
} from './rarity'

/**
 * COW_TYPES as the rarity math sees it, index for index. A kind out of season never spawns, like a placeholder, but
 * keeps its weight, so its card still says how rare it is in season.
 */
const RARITY_ROWS: CowRarity[] = COW_TYPES.map((cow) => ({
  weight: cow.weight,
  placeholder: cow.placeholder === true || !cowInSeason(cow)
}))

/** The row at a synced index. An index this build does not know falls back to the first row. */
export function cowTypeAt(index: number): CowType {
  const cow = COW_TYPES[index] ?? COW_TYPES[0]
  if (!cow) throw new Error('COW_TYPES is empty')
  return cow
}

/**
 * The rarity multiplier (luck) for a new cow's kind and golden rolls with this many players in the crew
 * (`crewPlayerCount`): 1 solo, COW_LUCK_PER_EXTRA_PLAYER more per other player, up to COW_LUCK_MAX.
 */
export function cowLuck(players: number): number {
  return crewLuck(players, COW_LUCK_PER_EXTRA_PLAYER, COW_LUCK_MAX)
}

/** A random row index at this luck (rarity.ts). */
export function pickCowTypeIndex(luck: number): number {
  return pickCowIndex(RARITY_ROWS, luck)
}

/** "1 in N" on a row's card, at luck 1. */
export function cowTypeOneIn(index: number): number {
  return cowOneIn(RARITY_ROWS, index)
}

/** Probes a new cow takes before it is replaced, when it spawns with this many players in the crew. */
export function cowProbes(players: number): number {
  return cowProbeCount(COW_SAMPLE_SCALING, players)
}

/** Samples each probe of a normal cow of this row gives every player in the scene. */
export function cowTypeSamplesPerProbe(index: number): number {
  return cowSamplesPerProbe(RARITY_ROWS, index, COW_SAMPLE_SCALING)
}

/**
 * Samples one probe of this cow gives every player in the scene: its row's samples per probe, times
 * COW_GOLDEN_SAMPLES_MULTIPLIER when golden, times 2 while an admin has double samples on (`adminSamplesMultiplier`,
 * synced, so the server's award and the probe's "+N" agree).
 */
export function cowProbeSamplesFor(index: number, golden: boolean): number {
  return (
    cowProbeSamples(RARITY_ROWS, index, COW_SAMPLE_SCALING, golden, COW_GOLDEN_SAMPLES_MULTIPLIER) *
    adminSamplesMultiplier()
  )
}

/** Chance a new cow is golden at this luck. */
export function cowGoldenChance(luck: number): number {
  return goldenChance(COW_GOLDEN_CHANCE, luck)
}

/** Server-only. The second roll a new cow must pass to be golden. An admin can force it (`admin/`). */
export function rollGolden(luck: number): boolean {
  if (isForceGolden()) return true
  return Math.random() < cowGoldenChance(luck)
}
