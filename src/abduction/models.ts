/**
 * Picks and looks up rows of COW_TYPES. The server picks a row for each new cow, and rolls whether it is golden,
 * and syncs both on GameState (`abductableModel`, `abductableGolden`); everyone looks the row up from that index.
 */
import { isForceGolden } from '../admin'
import { COW_GOLDEN_CHANCE, COW_GOLDEN_MIN_PLAYERS, COW_TYPES, type CowType } from './constants'

/** The row at a synced index. An index this build does not know falls back to the first row. */
export function cowTypeAt(index: number): CowType {
  const cow = COW_TYPES[index] ?? COW_TYPES[0]
  if (!cow) throw new Error('COW_TYPES is empty')
  return cow
}

/**
 * Chance a new cow is this row: 1 / `oneIn`, except the first row, which takes what the others leave, and a
 * placeholder, which never spawns.
 */
export function cowTypeChance(index: number): number {
  const cow = COW_TYPES[index]
  if (cow === undefined || cow.placeholder === true) return 0
  if (index !== 0) return 1 / Math.max(1, cow.oneIn)
  let rest = 1
  for (let i = 1; i < COW_TYPES.length; i++) rest -= cowTypeChance(i)
  return Math.max(0, rest)
}

/** A random row index, each row as likely as `cowTypeChance`. */
export function pickCowTypeIndex(): number {
  let roll = Math.random()
  for (let i = COW_TYPES.length - 1; i > 0; i--) {
    roll -= cowTypeChance(i)
    if (roll < 0) return i
  }
  return 0
}

/** Chance a new cow is golden with this many players in the scene. */
export function cowGoldenChance(playerCount: number): number {
  return playerCount >= COW_GOLDEN_MIN_PLAYERS ? COW_GOLDEN_CHANCE : 0
}

/** Server-only. The second roll a new cow must pass to be golden. An admin can force it (`admin/`). */
export function rollGolden(playerCount: number): boolean {
  if (isForceGolden()) return true
  return Math.random() < cowGoldenChance(playerCount)
}
