/**
 * Tunable numbers for the landmark crash: flying too close to a landmark sign (Roswell, Area 51)
 * starts a countdown, and at zero the ship crashes and is moved to the far side of the planet.
 */
import { Color4 } from '@dcl/sdk/math'
import type { PlanetPropKind } from '../planetProps/constants'

// MARK: Crash timing (server)

/** Seconds the ship can stay inside a landmark's zone before it crashes. Leaving the zone cancels the countdown. */
export const CRASH_COUNTDOWN_SECONDS = 5

/** Seconds the screen takes to fade to black once the countdown hits zero. */
export const CRASH_FADE_OUT_SECONDS = 1

/**
 * Seconds the screen stays black after the fade, with the ship held still. Stand-in for the
 * crash cutscene, which will play here.
 */
export const CRASH_CUTSCENE_SECONDS = 2

/**
 * Seconds the screen stays black after the ship is moved, so the new planet rotation has
 * reached every client before the fade back in.
 */
export const CRASH_LANDING_SETTLE_SECONDS = 1

/** Seconds the screen takes to fade back in after the ship is moved. */
export const CRASH_FADE_IN_SECONDS = 1

/** Landmarks the ship crashes near, and the name the countdown shows for each. */
export const CRASH_LANDMARKS: Partial<Record<PlanetPropKind, string>> = {
  roswellSign: 'ROSWELL',
  area51Sign: 'AREA 51'
}

// MARK: Crash countdown (client)

/** Draws in front of the HUD and the tabloids. */
export const CRASH_RENDERER_Z_INDEX = 1100

/** Size of the countdown number, in pixels, at rest. Each new number pops bigger and shrinks back. */
export const CRASH_COUNTDOWN_FONT_SIZE = 140
/** The number starts this much bigger each second (0.4 = 40%) and shrinks to rest over `CRASH_COUNTDOWN_POP_SECONDS`. */
export const CRASH_COUNTDOWN_POP_SCALE = 0.4
export const CRASH_COUNTDOWN_POP_SECONDS = 0.45
/** Size of the warning line above the number, in pixels. */
export const CRASH_WARNING_FONT_SIZE = 34
/** Pulses per second of the color flash between the two colors. */
export const CRASH_COUNTDOWN_FLASH_HZ = 2
export const CRASH_COUNTDOWN_COLOR_A = Color4.create(1, 0.15, 0.1, 1)
export const CRASH_COUNTDOWN_COLOR_B = Color4.create(1, 0.95, 0.2, 1)
export const CRASH_COUNTDOWN_OUTLINE = Color4.create(0.15, 0, 0, 1)
export const CRASH_COUNTDOWN_OUTLINE_PIXELS = 4
/** Top of the countdown block, in percent of the screen height. */
export const CRASH_COUNTDOWN_TOP_PERCENT = 12
