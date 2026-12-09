"""
Synthesizes the PROBED sting of the crash cutscene (src/crash/): a meme-style boom, one huge, overdriven bass hit
that drops in pitch, with a hard click at the front and a dark hall tail.

  probed:  a sub-bass sine falling from 110 to 46 Hz with a mid-range punch and a noise click at the front,
           driven into tanh saturation so it is loud and fuzzy, then a long, damped hall reverb.

Usage: python tools/synth_probed.py <out_dir>
Writes a 44.1 kHz mono 16-bit WAV: probed.wav. Needs numpy. Encode to OGG with ffmpeg:
  ffmpeg -i probed.wav -c:a libvorbis -q:a 5 assets/scene/Sounds/probed.ogg
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from synth_ufo_speed import SR, allpass, comb, glide, phase, write_wav  # noqa: E402

SECONDS = 2.2


def lowpass(x: np.ndarray, a: float) -> np.ndarray:
    out = np.zeros_like(x)
    for i in range(1, len(x)):
        out[i] = out[i - 1] + a * (x[i] - out[i - 1])
    return out


def hall(x: np.ndarray, mix: float) -> np.ndarray:
    """A bigger, darker room than the spring reverb: longer comb delays, more feedback, heavier damping."""
    wet = sum(comb(x, d, fb, 0.55) for d, fb in [(0.0531, 0.84), (0.0613, 0.83), (0.0719, 0.82), (0.0797, 0.81)]) / 4
    wet = allpass(allpass(wet, 0.0089, 0.6), 0.0031, 0.6)
    return (1 - mix) * x + mix * wet


def boom() -> np.ndarray:
    rng = np.random.default_rng(7)
    n = int(SECONDS * SR)
    t = np.arange(n) / SR
    # Body: the pitch drops fast over the first quarter second, then holds low.
    drop = int(0.25 * SR)
    freq = np.concatenate([glide(110.0, 46.0, drop, 0.6), np.full(n - drop, 46.0)])
    p = phase(freq)
    body = (np.sin(p) + 0.35 * np.sin(2 * p)) * np.exp(-t / 0.6)
    # Punch: a short mid-range knock that gives the hit its "doom" vowel on small speakers.
    punch = np.sin(2 * np.pi * 170 * t) * np.exp(-t / 0.07)
    # Click: a few milliseconds of filtered noise for the attack.
    click = lowpass(rng.standard_normal(n), 0.5) * np.exp(-t / 0.006)
    x = body + 0.6 * punch + 0.5 * click
    # Overdrive, the heart of the sound: squares the bass up into loud, buzzy harmonics.
    x = np.tanh(3.5 * x)
    x = hall(x, 0.3)
    # Take the fizz off the top so the drive reads as boom, not buzz.
    x = lowpass(x, 0.3)
    fade = int(0.3 * SR)
    x[-fade:] *= np.linspace(1, 0, fade)
    return x / np.abs(x).max() * 10 ** (-1 / 20)


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    path = out / 'probed.wav'
    write_wav(path, boom())
    print(path)


if __name__ == '__main__':
    main()
