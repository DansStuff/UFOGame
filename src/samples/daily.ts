/**
 * Daily bonus math: pure, no SDK, so the server (which claims it) and clients (which show it) agree. A day is a UTC
 * calendar day, so the bonus resets at 00:00 UTC. The first successful probe a player makes on a day claims that day's
 * bonus. Claiming on consecutive days builds a streak, and each streak day is worth DAILY_BONUS_STEP more samples, from
 * DAILY_BONUS_FIRST up to DAILY_BONUS_MAX; a day without a claim starts the streak over.
 */
import { DAILY_BONUS_FIRST, DAILY_BONUS_MAX, DAILY_BONUS_STEP } from './constants'

export const MS_PER_DAY = 86_400_000

/** What a player's save keeps: the UTC day number of their last claim (-1 for never) and the streak it was on. */
export type DailyRecord = { lastDay: number; streak: number }

export const NO_DAILY_RECORD: DailyRecord = { lastDay: -1, streak: 0 }

export type DailyBonusStatus = {
  /** Today's bonus is already claimed. */
  claimedToday: boolean
  /** The streak day today counts as: the one claimed, or the one the next claim would be. */
  streakDay: number
  /** Today's bonus: what was claimed, or what the first probe today will give. */
  bonus: number
  /** What tomorrow's first probe would give if today is (or was) claimed. */
  tomorrowBonus: number
}

/** Days since 1970-01-01 UTC. */
export function utcDayNumber(ms: number): number {
  return Math.floor(ms / MS_PER_DAY)
}

/** Milliseconds until the next 00:00 UTC. */
export function msUntilDailyReset(ms: number): number {
  return (utcDayNumber(ms) + 1) * MS_PER_DAY - ms
}

/** Samples a claim on this streak day gives: 20, 40, 60, 80, then 100 from day 5 on. */
export function dailyBonusAmount(streakDay: number): number {
  return Math.min(DAILY_BONUS_MAX, DAILY_BONUS_FIRST + DAILY_BONUS_STEP * (Math.max(1, streakDay) - 1))
}

/** Where a player stands on UTC day `today`. */
export function dailyBonusStatus(record: DailyRecord, today: number): DailyBonusStatus {
  if (record.lastDay === today) {
    const streakDay = Math.max(1, record.streak)
    return { claimedToday: true, streakDay, bonus: dailyBonusAmount(streakDay), tomorrowBonus: dailyBonusAmount(streakDay + 1) }
  }
  const streakDay = record.lastDay === today - 1 ? Math.max(0, record.streak) + 1 : 1
  return { claimedToday: false, streakDay, bonus: dailyBonusAmount(streakDay), tomorrowBonus: dailyBonusAmount(streakDay + 1) }
}

/** A stored record, or none for anything malformed. */
export function parseDailyRecord(value: unknown): DailyRecord {
  if (typeof value !== 'object' || value === null) return { ...NO_DAILY_RECORD }
  const { day, streak } = value as { day?: unknown; streak?: unknown }
  if (typeof day !== 'number' || !Number.isInteger(day) || typeof streak !== 'number' || !Number.isInteger(streak)) {
    return { ...NO_DAILY_RECORD }
  }
  return { lastDay: day, streak: Math.max(0, streak) }
}
