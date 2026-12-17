/**
 * The bouncing glow shared by the guidance markers (CompassArrow, the probe guide beam). Read from the wall clock,
 * so every marker bounces in step without a system of its own.
 */
import { GUIDE_PULSE_BOUNCE_SECONDS, GUIDE_PULSE_MAX_INTENSITY, GUIDE_PULSE_STEP } from './constants'

/** Emissive intensity right now: |sin| from 0 to GUIDE_PULSE_MAX_INTENSITY, rounded to GUIDE_PULSE_STEP. */
export function guidePulseIntensity(): number {
  const seconds = Date.now() / 1000
  const raw = GUIDE_PULSE_MAX_INTENSITY * Math.abs(Math.sin((Math.PI * seconds) / GUIDE_PULSE_BOUNCE_SECONDS))
  return Math.round(raw / GUIDE_PULSE_STEP) * GUIDE_PULSE_STEP
}
