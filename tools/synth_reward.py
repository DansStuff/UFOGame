"""
Synthesizes the daily bonus reward chime (ui/layers/probeRewards.layer.tsx), played when "Daily Bonus! +N" pops up.

  reward_chime:  a quick rising major arpeggio of bell tones (C6 E6 G6) landing on a held C7 chord with a sparkle
                 shimmer on top, through the same spring reverb as the saucer sounds (synth_ufo_speed.py), so it
                 sits with the game's other synthesized clips.

Usage: python tools/synth_reward.py <out_dir>
Writes a 44.1 kHz mono 16-bit WAV: reward_chime.wav. Needs numpy. Encode to OGG with ffmpeg:
  ffmpeg -i reward_chime.wav -c:a libvorbis -q:a 5 assets/scene/Sounds/reward_chime.ogg
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from synth_ufo_speed import SR, spring_reverb, write_wav  # noqa: E402

LENGTH = 1.6
# Seconds between arpeggio notes.
STEP = 0.075


def bell(freq: float, seconds: float, decay: float) -> np.ndarray:
    """A struck bell / glockenspiel tone: a fundamental plus bright, quicker-dying partials, with a soft click attack."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    partials = [(1.0, 1.0, 1.0), (2.0, 0.45, 0.6), (3.0, 0.2, 0.4), (4.2, 0.12, 0.25), (5.4, 0.06, 0.18)]
    x = sum(a * np.sin(2 * np.pi * freq * m * t) * np.exp(-t / (decay * d)) for m, a, d in partials)
    attack = int(0.003 * SR)
    x[:attack] *= np.linspace(0, 1, attack)
    return x


def sparkle(seconds: float) -> np.ndarray:
    """Tiny high pings scattered over the tail, like glitter."""
    rng = np.random.default_rng(7)
    n = int(seconds * SR)
    out = np.zeros(n)
    for _ in range(14):
        at = rng.uniform(0.18, 0.9)
        freq = rng.uniform(3200, 5200)
        ping = bell(freq, 0.25, 0.05) * rng.uniform(0.05, 0.12) * (1 - at / 1.1)
        i = int(at * SR)
        end = min(n, i + len(ping))
        out[i:end] += ping[: end - i]
    return out


def reward_chime() -> np.ndarray:
    n = int(LENGTH * SR)
    x = np.zeros(n)
    c6, e6, g6, c7 = 1046.5, 1318.5, 1568.0, 2093.0
    # Rising arpeggio, each note short so the run reads clearly.
    for k, freq in enumerate([c6, e6, g6]):
        note = bell(freq, 0.6, 0.18) * 0.55
        i = int(k * STEP * SR)
        x[i : i + len(note)] += note
    # The landing: the octave on top, rung over the whole chord and left to ring.
    land = int(3 * STEP * SR)
    for freq, gain in [(c7, 0.7), (g6, 0.35), (e6, 0.3), (c6, 0.3)]:
        note = bell(freq, LENGTH - 3 * STEP, 0.55) * gain
        x[land : land + len(note)] += note
    x += sparkle(LENGTH)
    x = spring_reverb(x, 0.25)
    # Fade the end so the trim is clean, then normalize.
    fade = int(0.25 * SR)
    x[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade)) ** 2
    return x / np.abs(x).max() * 10 ** (-1.5 / 20)


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    path = out / 'reward_chime.wav'
    write_wav(path, reward_chime())
    print(path)


if __name__ == '__main__':
    main()
