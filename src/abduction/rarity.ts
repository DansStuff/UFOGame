/**
 * Cow rarity math: which kind a new cow is, whether it is golden, and how many samples it holds. Pure: no engine,
 * no SDK, and every table and number comes in as an argument, so `models.ts` runs it on COW_TYPES and
 * tools/cow_rarity_sim runs the same code on a table edited in the browser.
 *
 * Rarity is a relative `weight` per row: a spawning row is picked weight / (sum of spawning weights) of the time.
 *
 * Luck L works like rolling L times and keeping the rarest result (Risk of Rain 2's luck rerolls, made continuous):
 * line the rows up commonest first, so each owns a slice of 0..1 as wide as its chance, and draw the highest of L
 * uniform numbers, which is u^(1/L) for one uniform u. A row's chance becomes C^L - B^L, where B and C are the base
 * chances of every commoner row without and with it. For a rare cow that is about L times its base chance; chances
 * never pass 1 however high L goes, the rarer rows always stay rarer, and the common cow shrinks smoothly. L is a real
 * number: 1 is the base table, 2.5 is "two and a half rolls", and below 1 is bad luck. Golden takes the same luck:
 * 1 - (1 - base)^L, the chance that any of L golden rolls passes. The luck itself comes from the crew (`crewLuck`).
 */
import type { CowSampleScaling, CowType } from './constants'

/** The fields of a row that decide its rarity. */
export type CowRarity = Pick<CowType, 'weight' | 'placeholder'>

/** Whether a row can be picked: not a placeholder, and a positive weight. */
export function cowSpawns(row: CowRarity): boolean {
  return row.placeholder !== true && row.weight > 0
}

/**
 * The crew's luck: 1 for one player, plus `perExtraPlayer` for each player after the first, never above `max`
 * (and never below 1).
 */
export function crewLuck(players: number, perExtraPlayer: number, max: number): number {
  const luck = 1 + perExtraPlayer * Math.max(0, players - 1)
  return Math.max(1, Math.min(max, luck))
}

/** A usable luck value: a positive finite number, else 1. */
export function normalizeLuck(luck: number): number {
  return Number.isFinite(luck) && luck > 0 ? luck : 1
}

/** Indices of the spawning rows, commonest (heaviest) first; equal weights keep table order. */
function rarityOrder(rows: readonly CowRarity[]): number[] {
  const order: number[] = []
  for (let i = 0; i < rows.length; i++) if (cowSpawns(rows[i])) order.push(i)
  return order.sort((a, b) => rows[b].weight - rows[a].weight || a - b)
}

function spawningWeight(rows: readonly CowRarity[]): number {
  let total = 0
  for (const row of rows) if (cowSpawns(row)) total += row.weight
  return total
}

/** Chance a new cow is each row at this luck. Rows that do not spawn get 0. Adds up to 1 when any row spawns. */
export function cowChances(rows: readonly CowRarity[], luck: number): number[] {
  const power = normalizeLuck(luck)
  const total = spawningWeight(rows)
  const chances = rows.map(() => 0)
  if (total <= 0) return chances
  let below = 0
  for (const index of rarityOrder(rows)) {
    const upTo = Math.min(1, below + rows[index].weight / total)
    chances[index] = Math.pow(upTo, power) - Math.pow(below, power)
    below = upTo
  }
  return chances
}

/** A random row index, each as likely as `cowChances` at this luck. With no spawning row, 0. */
export function pickCowIndex(rows: readonly CowRarity[], luck: number, random: () => number = Math.random): number {
  const order = rarityOrder(rows)
  const total = spawningWeight(rows)
  if (order.length === 0 || total <= 0) return 0
  // The highest of `luck` uniform rolls.
  const roll = Math.pow(random(), 1 / normalizeLuck(luck))
  let below = 0
  for (const index of order) {
    below += rows[index].weight / total
    if (roll < below) return index
  }
  // Rounding left the slices a hair short of 1: the roll landed on the rarest.
  return order[order.length - 1]
}

/**
 * "1 in N" for a row's card, at luck 1. A row that does not spawn is shown as if it did, so a placeholder's card
 * still says how rare its kind is meant to be.
 */
export function cowOneIn(rows: readonly CowRarity[], index: number): number {
  const row = rows[index]
  if (row === undefined || row.weight <= 0) return Infinity
  const total = spawningWeight(rows) + (cowSpawns(row) ? 0 : row.weight)
  return total / row.weight
}

/** Chance a new cow is golden: `base` at luck 1, 1 - (1 - base)^luck otherwise, so more luck always raises it. */
export function goldenChance(base: number, luck: number): number {
  const chance = Math.min(1, Math.max(0, base))
  return 1 - Math.pow(1 - chance, normalizeLuck(luck))
}

/**
 * How many times rarer a row is than the commonest spawning row (1 for the common cow). The sample counts grow
 * with it.
 */
export function cowRelativeRarity(rows: readonly CowRarity[], index: number): number {
  const row = rows[index]
  let commonest = 0
  for (const other of rows) if (cowSpawns(other)) commonest = Math.max(commonest, other.weight)
  if (row === undefined || row.weight <= 0 || commonest <= 0) return 1
  return Math.max(1, commonest / row.weight)
}

/**
 * Probes a row's cow takes before its last sample is gone, with `players` in the scene when it spawns:
 * `probesBase` x rarity^`probesExponent`, rounded, plus `probesPerPlayer` for each player (at least one counted),
 * and at least 1 in all.
 */
export function cowProbeCount(
  rows: readonly CowRarity[],
  index: number,
  scaling: CowSampleScaling,
  players: number
): number {
  const rarity = cowRelativeRarity(rows, index)
  const base = Math.round(scaling.probesBase * Math.pow(rarity, scaling.probesExponent))
  return Math.max(1, base + Math.round(scaling.probesPerPlayer * Math.max(1, players)))
}

/** Samples each probe of a row's cow gives every player: `perProbeBase` x rarity^`perProbeExponent`, at least 1. */
export function cowSamplesPerProbe(rows: readonly CowRarity[], index: number, scaling: CowSampleScaling): number {
  const rarity = cowRelativeRarity(rows, index)
  return Math.max(1, Math.round(scaling.perProbeBase * Math.pow(rarity, scaling.perProbeExponent)))
}

/** Samples one probe of a row's cow gives every player: `cowSamplesPerProbe`, times `goldenMultiplier` when golden. */
export function cowProbeSamples(
  rows: readonly CowRarity[],
  index: number,
  scaling: CowSampleScaling,
  golden: boolean,
  goldenMultiplier: number
): number {
  const samples = cowSamplesPerProbe(rows, index, scaling)
  return golden ? Math.max(1, Math.round(samples * goldenMultiplier)) : samples
}
