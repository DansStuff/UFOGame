"""Draws the glowing ring under the local player: white on transparent, tinted in code.

Usage: python tools/make_highlight_ring.py
Writes assets/images/player_highlight_ring.png (256 px, RGBA).
"""
import math
from pathlib import Path

from PIL import Image

SIZE = 256
# Ring center radius and half-width, as fractions of the half size.
RING_RADIUS = 0.78
RING_HALF_WIDTH = 0.07
# Soft glow falloff on both sides of the ring, same units.
GLOW_WIDTH = 0.16
# Faint fill inside the ring.
INNER_FILL_ALPHA = 0.12

out = Path(__file__).resolve().parent.parent / 'assets' / 'images' / 'player_highlight_ring.png'
image = Image.new('RGBA', (SIZE, SIZE))
pixels = image.load()
half = SIZE / 2
for y in range(SIZE):
    for x in range(SIZE):
        r = math.hypot(x + 0.5 - half, y + 0.5 - half) / half
        d = abs(r - RING_RADIUS)
        if d <= RING_HALF_WIDTH:
            a = 1.0
        else:
            a = max(0.0, 1 - (d - RING_HALF_WIDTH) / GLOW_WIDTH) ** 2 * 0.6
        if r < RING_RADIUS:
            a = max(a, INNER_FILL_ALPHA)
        if r >= 1:
            a = 0.0
        pixels[x, y] = (255, 255, 255, round(a * 255))
image.save(out, optimize=True)
print(out, out.stat().st_size, 'bytes')
