/**
 * Client-only. Draws the crash countdown and the fade to black from the synced `CrashState`.
 * Its own UI renderer over the whole device screen, in front of the HUD and the tabloids.
 * Timing is local: the number pops when the synced seconds change, and the black eases toward
 * the phase, so a late joiner lands in the right place without reading the server's clock.
 */
import { engine } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { playSfx } from '../sfx'
import { OutlinedText } from '../ui/components/outlinedText'
import {
  CRASH_COUNTDOWN_COLOR_A,
  CRASH_COUNTDOWN_COLOR_B,
  CRASH_COUNTDOWN_FLASH_HZ,
  CRASH_COUNTDOWN_FONT_SIZE,
  CRASH_COUNTDOWN_OUTLINE,
  CRASH_COUNTDOWN_OUTLINE_PIXELS,
  CRASH_COUNTDOWN_POP_SCALE,
  CRASH_COUNTDOWN_POP_SECONDS,
  CRASH_COUNTDOWN_TOP_PERCENT,
  CRASH_FADE_IN_SECONDS,
  CRASH_FADE_OUT_SECONDS,
  CRASH_LANDMARKS,
  CRASH_RENDERER_Z_INDEX,
  CRASH_WARNING_FONT_SIZE,
  CUTSCENE_PROBED_BAND_COLOR,
  CUTSCENE_PROBED_BAND_HEIGHT,
  CUTSCENE_PROBED_COLOR,
  CUTSCENE_PROBED_FONT_SIZE,
  CUTSCENE_PROBED_OUTLINE,
  CUTSCENE_PROBED_OUTLINE_PIXELS,
  CUTSCENE_PROBED_POP_SCALE,
  CUTSCENE_PROBED_POP_SECONDS,
  CUTSCENE_PROBED_TEXT
} from './constants'
import { cutsceneBlackness, cutsceneProbedSeconds } from './cutscene'
import { getCrashState, isShipGrounded, type CrashPhase } from './state'
import type { PlanetPropKind } from '../planetProps/constants'

let clock = 0
/** Clock time the countdown number last changed. */
let numberChangedAt = 0
let lastSecondsLeft = -1
let lastPhase: CrashPhase = 'none'
/** 0 clear, 1 black. */
let blackness = 0

function CrashOverlayClockSystem(dt: number): void {
  clock += dt
  const state = getCrashState()
  if (state.phase === 'countdown' && state.secondsLeft !== lastSecondsLeft && state.secondsLeft > 0) {
    numberChangedAt = clock
    playSfx('crashBeep')
  }
  lastSecondsLeft = state.phase === 'countdown' ? state.secondsLeft : -1
  // Only straight out of the countdown, so a player joining mid-crash does not hear it start late.
  if (state.phase === 'crash' && lastPhase === 'countdown') playSfx('crash')
  lastPhase = state.phase

  const scripted = cutsceneBlackness()
  if (scripted !== null) {
    blackness = scripted
  } else if (isShipGrounded()) {
    blackness = CRASH_FADE_OUT_SECONDS <= 0 ? 1 : Math.min(1, blackness + dt / CRASH_FADE_OUT_SECONDS)
  } else {
    blackness = CRASH_FADE_IN_SECONDS <= 0 ? 0 : Math.max(0, blackness - dt / CRASH_FADE_IN_SECONDS)
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3)
}

function Countdown(props: { secondsLeft: number; landmark: string }) {
  const pop = 1 + CRASH_COUNTDOWN_POP_SCALE * (1 - easeOutCubic((clock - numberChangedAt) / CRASH_COUNTDOWN_POP_SECONDS))
  const flash = 0.5 + 0.5 * Math.sin(clock * CRASH_COUNTDOWN_FLASH_HZ * Math.PI * 2)
  const color = Color4.lerp(CRASH_COUNTDOWN_COLOR_A, CRASH_COUNTDOWN_COLOR_B, flash)
  const name = CRASH_LANDMARKS[props.landmark as PlanetPropKind] ?? 'THE BASE'
  const numberHeight = CRASH_COUNTDOWN_FONT_SIZE * (1 + CRASH_COUNTDOWN_POP_SCALE)
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        position: { left: 0, top: `${CRASH_COUNTDOWN_TOP_PERCENT}%` },
        width: '100%',
        flexDirection: 'column',
        alignItems: 'center',
        pointerFilter: 'none'
      }}
    >
      <UiEntity uiTransform={{ width: '100%', height: CRASH_WARNING_FONT_SIZE * 1.6, pointerFilter: 'none' }}>
        <OutlinedText
          id="crashWarning"
          value={`TOO CLOSE TO ${name}! CRASH IN`}
          fontSize={CRASH_WARNING_FONT_SIZE}
          color={color}
          outline={CRASH_COUNTDOWN_OUTLINE}
          outlinePixels={CRASH_COUNTDOWN_OUTLINE_PIXELS / 2}
        />
      </UiEntity>
      <UiEntity uiTransform={{ width: '100%', height: numberHeight, pointerFilter: 'none' }}>
        <OutlinedText
          id="crashNumber"
          value={`${props.secondsLeft}`}
          fontSize={Math.round(CRASH_COUNTDOWN_FONT_SIZE * pop)}
          color={color}
          outline={CRASH_COUNTDOWN_OUTLINE}
          outlinePixels={CRASH_COUNTDOWN_OUTLINE_PIXELS}
        />
      </UiEntity>
    </UiEntity>
  )
}

/** The PROBED card: a dark band across the middle of the screen, the word slamming down onto it. */
function Probed(props: { seconds: number }) {
  const pop = 1 + CUTSCENE_PROBED_POP_SCALE * (1 - easeOutCubic(props.seconds / CUTSCENE_PROBED_POP_SECONDS))
  const bandHeight = CUTSCENE_PROBED_FONT_SIZE * CUTSCENE_PROBED_BAND_HEIGHT
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        position: { left: 0, top: 0 },
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        pointerFilter: 'none'
      }}
    >
      <UiEntity
        uiTransform={{ width: '100%', height: bandHeight, pointerFilter: 'none' }}
        uiBackground={{ color: CUTSCENE_PROBED_BAND_COLOR }}
      >
        <OutlinedText
          id="crashProbed"
          value={CUTSCENE_PROBED_TEXT}
          fontSize={Math.round(CUTSCENE_PROBED_FONT_SIZE * pop)}
          color={CUTSCENE_PROBED_COLOR}
          outline={CUTSCENE_PROBED_OUTLINE}
          outlinePixels={CUTSCENE_PROBED_OUTLINE_PIXELS}
          font="serif"
        />
      </UiEntity>
    </UiEntity>
  )
}

function CrashOverlay() {
  const state = getCrashState()
  const probedSeconds = cutsceneProbedSeconds()
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        position: { left: 0, top: 0 },
        width: '100%',
        height: '100%',
        pointerFilter: 'none'
      }}
    >
      {state.phase === 'countdown' && state.secondsLeft > 0 ? (
        <Countdown secondsLeft={state.secondsLeft} landmark={state.landmark} />
      ) : null}
      {blackness > 0 ? (
        <UiEntity
          uiTransform={{
            positionType: 'absolute',
            position: { left: 0, top: 0 },
            width: '100%',
            height: '100%',
            // Blocks clicks on the HUD while the screen is black.
            pointerFilter: blackness >= 1 ? 'block' : 'none'
          }}
          uiBackground={{ color: Color4.create(0, 0, 0, blackness) }}
        />
      ) : null}
      {probedSeconds !== null ? <Probed seconds={probedSeconds} /> : null}
    </UiEntity>
  )
}

export function setupCrashOverlay(): void {
  clock = 0
  numberChangedAt = 0
  lastSecondsLeft = -1
  lastPhase = 'none'
  blackness = 0
  engine.addSystem(CrashOverlayClockSystem)
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), CrashOverlay, {
    screenInset: 'none',
    zIndex: CRASH_RENDERER_Z_INDEX
  })
}
