"""
Synthesizes the landmark crash sounds (src/crash/), in the same B-movie oscillator style as the
saucer speed sounds (synth_ufo_speed.py, whose helpers this reuses).

  crash_beep:  one short alarm beep, played each second of the countdown.
  crash:       the saucer dives (falling oscillator whine for CRASH_FADE_OUT_SECONDS), then hits:
               a low thump, a burst of rumble and a metallic clang, under the black screen.

Usage: python tools/synth_crash.py <out_dir>
Writes 44.1 kHz mono 16-bit WAVs: crash_beep.wav, crash.wav. Needs numpy. Encode to OGG with ffmpeg:
  ffmpeg -i crash.wav -c:a libvorbis -q:a 5 assets/scene/Sounds/crash.ogg
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from synth_ufo_speed import SR, envelope, finish, glide, oscillator_saucer, phase, spring_reverb, write_wav  # noqa: E402

# Seconds from the start of the crash sound to the impact. Matches CRASH_FADE_OUT_SECONDS, so it hits as the screen goes black.
IMPACT_AT = 1.0


def lowpass(x: np.ndarray, a: float) -> np.ndarray:
    out = np.zeros_like(x)
    for i in range(1, len(x)):
        out[i] = out[i - 1] + a * (x[i] - out[i - 1])
    return out


def beep() -> np.ndarray:
    """A square-ish alarm tone with a quick pitch blip at the front, soft-clipped so it reads as an old klaxon."""
    n = int(0.16 * SR)
    freq = np.full(n, 988.0)
    freq[: int(0.012 * SR)] = 1320.0
    p = phase(freq)
    tone = np.tanh(2.5 * np.sin(p)) + 0.3 * np.sin(2 * p)
    x = tone * envelope(n, 0.004, 0.04)
    x = np.concatenate([x, np.zeros(int(0.12 * SR))])
    x = spring_reverb(x, 0.15)
    x = lowpass(x, 0.5)
    return x / np.abs(x).max() * 10 ** (-3 / 20)


def dive() -> np.ndarray:
    """The saucer losing it: the oscillator voice falls fast and its tremolo speeds into a stutter."""
    n = int(IMPACT_AT * SR)
    base = glide(340.0, 70.0, n, 1.8)
    vib_rate = np.linspace(6.0, 14.0, n)
    trem_rate = np.linspace(10.0, 30.0, n)
    swell = np.linspace(0.7, 1.0, n)
    return oscillator_saucer(base, vib_rate, trem_rate) * envelope(n, 0.05, 0.03, swell)


def impact(seconds: float) -> np.ndarray:
    rng = np.random.default_rng(51)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    # Body: a sine thump falling from 70 to 32 Hz.
    thump = np.sin(phase(glide(70.0, 32.0, n, 0.5))) * np.exp(-t / 0.35)
    # Rumble: low-passed noise with a slower decay, plus a bright crack at the front.
    noise = rng.standard_normal(n)
    rumble = lowpass(noise, 0.04) * 6 * np.exp(-t / 0.7)
    crack = lowpass(noise, 0.6) * np.exp(-t / 0.04)
    # Clang: inharmonic partials of a struck hull plate.
    clang = sum(np.sin(2 * np.pi * f * t) * a * np.exp(-t / d) for f, a, d in [(212, 0.5, 0.9), (347, 0.35, 0.6), (523, 0.25, 0.45), (781, 0.15, 0.3)])
    return 1.2 * thump + 0.9 * rumble + 0.5 * crack + 0.45 * clang


def crash() -> np.ndarray:
    whine = dive()
    hit = impact(2.4)
    x = np.zeros(len(whine) + len(hit))
    x[: len(whine)] += 0.55 * whine
    x[len(whine) :] += hit
    return finish(x, peak_db=-1.0)


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, render in [('crash_beep', beep), ('crash', crash)]:
        path = out / f'{name}.wav'
        write_wav(path, render())
        print(path)


if __name__ == '__main__':
    main()
