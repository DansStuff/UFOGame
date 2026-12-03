/**
 * Client-only circles for the probe minigame: when they appear, where, and how long they
 * have left. `src/ui/layers/probeTargets.layer.tsx` draws them; the minigame (`index.ts`)
 * starts and stops them and turns a hit into a probe claim.
 */
import {
  PROBE_TARGET_AREA_MAX_PERCENT,
  PROBE_TARGET_AREA_MIN_PERCENT,
  PROBE_TARGET_INTERVAL_JITTER,
  PROBE_TARGET_INTERVAL_SECONDS,
  PROBE_TARGET_LIFETIME_SECONDS,
  PROBE_TARGET_START_DELAY_SECONDS
} from './constants'

export type ProbeTarget = {
  id: number
  /** Center, in percent of the screen from the left and from the top. */
  xPercent: number
  yPercent: number
  /** Seconds since it appeared. */
  age: number
}

const targets: ProbeTarget[] = []
let nextId = 1
let running = false
/** Seconds until the next circle appears. */
let untilNext = 0

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function randomInterval(): number {
  const spread = PROBE_TARGET_INTERVAL_SECONDS * PROBE_TARGET_INTERVAL_JITTER
  return randomBetween(PROBE_TARGET_INTERVAL_SECONDS - spread, PROBE_TARGET_INTERVAL_SECONDS + spread)
}

/** Circles on screen now, oldest first. Read-only for the UI. */
export function getProbeTargets(): readonly ProbeTarget[] {
  return targets
}

/** 0 when it appeared, 1 when it disappears. */
export function probeTargetProgress(target: ProbeTarget): number {
  if (PROBE_TARGET_LIFETIME_SECONDS <= 0) return 1
  return Math.min(target.age / PROBE_TARGET_LIFETIME_SECONDS, 1)
}

export function startProbeTargets(): void {
  targets.length = 0
  running = true
  untilNext = PROBE_TARGET_START_DELAY_SECONDS
}

export function stopProbeTargets(): void {
  targets.length = 0
  running = false
}

/** Removes the circle and returns it, or null if it was already gone. */
export function takeProbeTarget(id: number): ProbeTarget | null {
  const index = targets.findIndex((target) => target.id === id)
  if (index < 0) return null
  return targets.splice(index, 1)[0]
}

/** Ages the circles, drops expired ones, and adds new ones on schedule. */
export function updateProbeTargets(dt: number): void {
  if (!running) return
  for (const target of targets) target.age += dt
  for (let index = targets.length - 1; index >= 0; index--) {
    if (targets[index].age >= PROBE_TARGET_LIFETIME_SECONDS) targets.splice(index, 1)
  }
  untilNext -= dt
  // A long frame can owe more than one circle; add each with the age it would have by now.
  while (untilNext <= 0) {
    const age = -untilNext
    if (age < PROBE_TARGET_LIFETIME_SECONDS) {
      targets.push({
        id: nextId++,
        xPercent: randomBetween(PROBE_TARGET_AREA_MIN_PERCENT, PROBE_TARGET_AREA_MAX_PERCENT),
        yPercent: randomBetween(PROBE_TARGET_AREA_MIN_PERCENT, PROBE_TARGET_AREA_MAX_PERCENT),
        age
      })
    }
    untilNext += randomInterval()
  }
}
