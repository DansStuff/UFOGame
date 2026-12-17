"""
A from-scratch raster-to-vector tracer (no potrace / OpenCV / app trace).

  python tools/vectorize_raster.py <in.png> <out.svg> [--colors 32] [--speckle 5] [--smooth 2] [--epsilon 0.9] [--flat]

The tutorial frames (references/tutorial/*.svg) were traced with --speckle 3 --smooth 3 --epsilon 0.7, from sources
whose fully transparent pixels were first cleared to (0,0,0,0), then rendered at 2x to references/tutorial/*.png (an
SVG renderer: Affinity's PNG export was used) and shrunk with tools/shrink_ui_image.py --width 1024.

1. Quantize to a palette (imagequant), alpha kept per color.
2. Mode-filter the palette indices to remove speckles (each pixel takes its neighborhood's most common color).
3. For each color, crack-follow the pixel edges of its mask into closed loops (outer edges and holes alike,
   interior always on the right), at vertices where two pixels touch only diagonally, turning right (4-connectivity).
4. Smooth each loop (circular moving average), simplify it with Douglas-Peucker, then fit Catmull-Rom splines through the points, written as cubic Beziers.
5. SVG: one path per color (evenodd, so holes cut), largest first. Stacked (default): each opaque shape also covers
   the opaque colors drawn on top of it, so smoothed edges never open seams; translucent colors are traced alone and
   drawn last. A thin same-color stroke covers what is left.
"""
import argparse
import sys
from collections import defaultdict

import imagequant
import numpy as np
from PIL import Image, ImageFilter


def quantize(img: Image.Image, colors: int) -> tuple[np.ndarray, list[tuple[int, int, int, int]]]:
    q = imagequant.quantize_pil_image(img, dithering_level=0.0, max_colors=colors)
    pal = q.getpalette(rawmode='RGBA')
    palette = [tuple(pal[i * 4:i * 4 + 4]) for i in range(len(pal) // 4)]
    return np.array(q), palette


def despeckle(indices: np.ndarray, size: int) -> np.ndarray:
    if size <= 1:
        return indices
    return np.array(Image.fromarray(indices.astype(np.uint8), 'L').filter(ImageFilter.ModeFilter(size)))


# Direction of each kind of boundary edge, interior on the right in y-down coordinates.
RIGHT, DOWN, LEFT, UP = (1, 0), (0, 1), (-1, 0), (0, -1)
# Preference at a vertex with two ways out: turn right, then straight, then left.
TURN_ORDER = {RIGHT: [DOWN, RIGHT, UP], DOWN: [LEFT, DOWN, RIGHT], LEFT: [UP, LEFT, DOWN], UP: [RIGHT, UP, LEFT]}


def trace_loops(mask: np.ndarray) -> list[list[tuple[int, int]]]:
    """Closed loops of pixel-corner points around `mask`, interior on the right."""
    h, w = mask.shape
    m = np.pad(mask, 1)
    inner = m[1:-1, 1:-1]
    out = defaultdict(dict)  # start point -> {direction: end point}
    ys, xs = np.nonzero(inner & ~m[:-2, 1:-1])  # top edges, going right
    for x, y in zip(xs.tolist(), ys.tolist()):
        out[(x, y)][RIGHT] = (x + 1, y)
    ys, xs = np.nonzero(inner & ~m[1:-1, 2:])  # right edges, going down
    for x, y in zip(xs.tolist(), ys.tolist()):
        out[(x + 1, y)][DOWN] = (x + 1, y + 1)
    ys, xs = np.nonzero(inner & ~m[2:, 1:-1])  # bottom edges, going left
    for x, y in zip(xs.tolist(), ys.tolist()):
        out[(x + 1, y + 1)][LEFT] = (x, y + 1)
    ys, xs = np.nonzero(inner & ~m[1:-1, :-2])  # left edges, going up
    for x, y in zip(xs.tolist(), ys.tolist()):
        out[(x, y + 1)][UP] = (x, y)

    loops = []
    for start in list(out.keys()):
        while out.get(start):
            direction = next(iter(out[start]))
            point = start
            loop = [point]
            while True:
                end = out[point].pop(direction)
                if not out[point]:
                    del out[point]
                point = end
                if point == start and (point not in out or not out[point]):
                    break
                options = out.get(point)
                if not options:
                    break
                direction = next(d for d in TURN_ORDER[direction] if d in options) if any(
                    d in options for d in TURN_ORDER[direction]) else next(iter(options))
                loop.append(point)
            if len(loop) >= 4:
                loops.append(loop)
    return loops


def douglas_peucker(points: np.ndarray, epsilon: float) -> np.ndarray:
    """Simplify an open polyline (first and last points kept)."""
    keep = np.zeros(len(points), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        p, q = points[a], points[b]
        seg = q - p
        length = np.hypot(*seg)
        rel = points[a + 1:b] - p
        if length == 0:
            dist = np.hypot(rel[:, 0], rel[:, 1])
        else:
            dist = np.abs(seg[0] * rel[:, 1] - seg[1] * rel[:, 0]) / length
        i = int(np.argmax(dist))
        if dist[i] > epsilon:
            mid = a + 1 + i
            keep[mid] = True
            stack.append((a, mid))
            stack.append((mid, b))
    return points[keep]


def smooth_loop(pts: np.ndarray, radius: int) -> np.ndarray:
    """Circular moving average over each point's `radius` neighbors either side: irons out the pixel staircase.
    Short loops get a smaller radius so small shapes keep their size."""
    n = len(pts)
    r = min(radius, max(0, (n - 1) // 6))
    if r == 0:
        return pts
    kernel = np.ones(2 * r + 1) / (2 * r + 1)
    padded = np.vstack([pts[-r:], pts, pts[:r]])
    return np.column_stack([np.convolve(padded[:, k], kernel, mode='valid') for k in range(2)])


def simplify_loop(loop: list[tuple[int, int]], epsilon: float, radius: int = 0) -> np.ndarray:
    pts = smooth_loop(np.array(loop, float), radius)
    # Split the closed loop at its farthest point from the start, simplify both halves.
    far = int(np.argmax(np.hypot(*(pts - pts[0]).T)))
    a = douglas_peucker(np.vstack([pts[:far + 1]]), epsilon)
    b = douglas_peucker(np.vstack([pts[far:], pts[:1]]), epsilon)
    return np.vstack([a[:-1], b[:-1]])


def catmull_rom_path(pts: np.ndarray) -> str:
    """A closed smooth path through `pts`: Catmull-Rom (tension 0.5) as cubic Beziers."""
    n = len(pts)
    if n < 3:
        return ''
    d = [f'M{pts[0][0]:.1f} {pts[0][1]:.1f}']
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = p1 + (p2 - p0) / 6
        c2 = p2 - (p3 - p1) / 6
        d.append(f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}')
    d.append('Z')
    return ''.join(d)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('src')
    parser.add_argument('dst')
    parser.add_argument('--colors', type=int, default=32)
    parser.add_argument('--speckle', type=int, default=5, help='mode filter size, odd; 1 for none')
    parser.add_argument('--epsilon', type=float, default=0.9, help='simplification tolerance in pixels')
    parser.add_argument('--min-area', type=float, default=6.0, help='drop loops smaller than this many px^2')
    parser.add_argument('--flat', dest='stacked', action='store_false', help='trace colors side by side instead of stacked')
    parser.add_argument('--smooth', type=int, default=2, help='edge smoothing radius in boundary steps; 0 for none')
    args = parser.parse_args()

    img = Image.open(args.src).convert('RGBA')
    w, h = img.size
    indices, palette = quantize(img, args.colors)
    indices = despeckle(indices, args.speckle)

    # Draw order: opaque colors by area, largest first, then translucent ones (glass, glows) on top.
    order = []
    for index, (r, g, b, a) in enumerate(palette):
        area = int((indices == index).sum())
        if a >= 16 and area > 0:
            order.append((a < 250, -area, index))
    order.sort()

    shapes = []
    for position, (translucent, neg_area, index) in enumerate(order):
        r, g, b, a = palette[index]
        if args.stacked and not translucent:
            # Stacked: an opaque shape also covers every opaque color drawn after it, so smoothed edges overlap
            # what lies under them instead of leaving seams.
            later = [i for t, _, i in order[position:] if not t]
            mask = np.isin(indices, later)
        else:
            mask = indices == index
        parts = []
        for loop in trace_loops(mask):
            pts = simplify_loop(loop, args.epsilon, args.smooth)
            if len(pts) < 3:
                continue
            x, y = pts[:, 0], pts[:, 1]
            if abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2 < args.min_area:
                continue
            parts.append(catmull_rom_path(pts))
        if parts:
            shapes.append((-neg_area, f'#{r:02x}{g:02x}{b:02x}', a / 255, ''.join(parts)))
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">']
    for _, color, alpha, d in shapes:
        opacity = '' if alpha >= 0.99 else f' fill-opacity="{alpha:.2f}" stroke-opacity="{alpha:.2f}"'
        out.append(f'<path d="{d}" fill="{color}" fill-rule="evenodd" stroke="{color}" stroke-width="0.8" '
                   f'stroke-linejoin="round"{opacity}/>')
    out.append('</svg>')
    with open(args.dst, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out))
    paths = sum(s[3].count('M') for s in shapes)
    print(f'{args.dst}: {len(shapes)} colors, {paths} outlines')


if __name__ == '__main__':
    sys.exit(main())
