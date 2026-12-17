"""Draws one tile of the probe guide beam: a yellow chevron on transparent, apex up (+V, towards the safe zone).

Usage: python tools/make_guide_beam.py
Writes assets/images/guide_beam.png (128 x 256, RGBA).

The tile is drawn in meters on the deck and squeezed into the image, so the image need not share the tile's aspect:
keep TILE_WIDTH and TILE_LENGTH equal to GUIDE_BEAM_WIDTH and GUIDE_BEAM_TILE_LENGTH in src/probing/constants.ts.
"""
from pathlib import Path

from PIL import Image, ImageDraw

WIDTH_PX, HEIGHT_PX = 128, 256
SUPERSAMPLE = 8
# Tile size on the deck, in meters.
TILE_WIDTH = 1.4
TILE_LENGTH = 1.8
# Chevron, in meters: half its span across the beam, how far the arm tips sit behind the apex, and the stroke's
# thickness measured along the beam.
HALF_SPAN = 0.64
RISE = 0.5
THICKNESS = 0.34
COLOR = (255, 250, 0, 255)

out = Path(__file__).resolve().parent.parent / 'assets' / 'images' / 'guide_beam.png'

w, h = WIDTH_PX * SUPERSAMPLE, HEIGHT_PX * SUPERSAMPLE


def px(x: float, y: float) -> tuple[float, float]:
    """Meters (x across from the middle, y down the image from the tile's middle) to supersampled pixels."""
    return ((x / TILE_WIDTH + 0.5) * w, (y / TILE_LENGTH + 0.5) * h)


# Centre the stroke's full extent (apex top to arm-tip bottom) in the tile.
top = -(RISE + THICKNESS) / 2
apex_top = top
apex_bottom = top + THICKNESS
tip_top = top + RISE
tip_bottom = top + RISE + THICKNESS
polygon = [
    px(0, apex_top),
    px(HALF_SPAN, tip_top),
    px(HALF_SPAN, tip_bottom),
    px(0, apex_bottom),
    px(-HALF_SPAN, tip_bottom),
    px(-HALF_SPAN, tip_top),
]

big = Image.new('RGBA', (w, h), (0, 0, 0, 0))
ImageDraw.Draw(big).polygon(polygon, fill=COLOR)
# Keep the colour solid under the alpha-tested edge: only alpha is filtered down.
alpha = big.getchannel('A').resize((WIDTH_PX, HEIGHT_PX), Image.LANCZOS)
image = Image.new('RGBA', (WIDTH_PX, HEIGHT_PX), COLOR)
image.putalpha(alpha)
image.save(out)
print(f'wrote {out}')
