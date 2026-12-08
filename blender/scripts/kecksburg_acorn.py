"""
The Kecksburg acorn (KecksburgSign collection): a lathed bronze acorn with the
"hieroglyph" bumper band, plus its texture textures/kecksburg_acorn.png.

The acorn is one revolved mesh with cylindrical UVs: u runs around the axis, v up the
profile, and the texture is laid out in bands of v:
    0.00..0.55  nut: bronze with vertical streaks, scorched toward the tip
    0.55..0.70  bumper band: dark bronze with gold glyphs (24 around)
    0.70..0.95  cap: darker bronze with acorn-cup scales
    0.95..1.00  stem
The texture is generated here (seeded), so re-running gives the same image.

Usage inside Blender, with mcp_models.blend open:
    exec(open(bpy.path.abspath("//scripts/kecksburg_acorn.py")).read())
    build_texture(); obj = build_acorn("KecksburgSign")
"""

import math
import random

import bmesh
import bpy
import numpy as np

TEXTURE = "//textures/kecksburg_acorn.png"
SIZE = 512
SEGMENTS = 32
GLYPHS = 24

V_NUT, V_BAND, V_CAP, V_STEM = 0.55, 0.70, 0.95, 1.0

# sRGB 0..1
BRONZE = np.array((0.69, 0.50, 0.23))
SCORCH = np.array((0.16, 0.11, 0.07))
BAND = np.array((0.36, 0.24, 0.11))
GOLD = np.array((0.95, 0.78, 0.38))
CAP = np.array((0.46, 0.31, 0.13))
CAP_EDGE = np.array((0.27, 0.17, 0.07))
STEM = np.array((0.26, 0.17, 0.08))

# Profile (radius, height, v): tip at the bottom, the band a raised step, then the cap.
NUT_HEIGHT, RADIUS = 3.2, 1.5
BAND_RADIUS, BAND_HEIGHT = 1.64, 0.36
CAP_RADIUS, CAP_HEIGHT = 1.58, 1.15
STEM_RADIUS, STEM_HEIGHT = 0.16, 0.45


def _profile():
    pts = []
    n = 14
    for i in range(n + 1):
        t = i / n
        z = NUT_HEIGHT * t
        r = RADIUS * (1 - (1 - t) ** 2.2) ** 0.55
        pts.append((r, z, V_NUT * t))
    z0, z1 = NUT_HEIGHT, NUT_HEIGHT + BAND_HEIGHT
    pts += [(BAND_RADIUS, z0, V_NUT), (BAND_RADIUS, z1, V_BAND), (CAP_RADIUS, z1, V_BAND)]
    n = 8
    for i in range(1, n + 1):
        t = i / n
        a = t * math.pi / 2
        r = max(CAP_RADIUS * math.cos(a), STEM_RADIUS)
        pts.append((r, z1 + CAP_HEIGHT * math.sin(a) * (1 if r > STEM_RADIUS else 1), V_BAND + (V_CAP - V_BAND) * t))
    zt = pts[-1][1]
    pts += [(STEM_RADIUS, zt + STEM_HEIGHT, V_STEM - 0.01), (0.0, zt + STEM_HEIGHT, V_STEM)]
    return pts


def build_acorn(collection, name="KB_Acorn"):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    prof = _profile()
    rings = []
    for r, z, v in prof:
        ring = []
        for s in range(SEGMENTS + 1):
            a = 2 * math.pi * s / SEGMENTS
            ring.append((bm.verts.new((r * math.cos(a), r * math.sin(a), z)), s / SEGMENTS, v))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for s in range(SEGMENTS):
            quad = [a[s], a[s + 1], b[s + 1], b[s]]
            if quad[0][0].co == quad[3][0].co and quad[1][0].co == quad[2][0].co:
                continue
            verts = [q[0] for q in quad]
            if len({v.co.to_tuple(5) for v in verts}) < 3:
                continue
            try:
                f = bm.faces.new(verts)
            except ValueError:
                continue
            for loop, q in zip(f.loops, quad):
                loop[uv].uv = (q[1], q[2])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    bpy.data.collections[collection].objects.link(obj)
    me.materials.append(_material())
    return obj


def _material():
    m = bpy.data.materials.get("KB_Acorn")
    if m:
        return m
    m = bpy.data.materials.new("KB_Acorn")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(bpy.path.abspath(TEXTURE), check_existing=True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.42
    return m


def _line(img, x0, y0, x1, y1, color, w=1.6):
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    for t in np.linspace(0, 1, n):
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        xs = np.arange(int(x - w), int(x + w) + 1)
        ys = np.arange(int(y - w), int(y + w) + 1)
        for yy in ys:
            for xx in xs:
                if (xx - x) ** 2 + (yy - y) ** 2 <= w * w:
                    img[yy % SIZE if 0 <= yy < SIZE else min(max(yy, 0), SIZE - 1), xx % SIZE] = color


def _ring(img, cx, cy, r, color, w=1.5):
    n = max(12, int(r * 8))
    pts = [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    for (a, b), (c, d) in zip(pts, pts[1:]):
        _line(img, a, b, c, d, color, w)


def build_texture():
    rng = np.random.default_rng(1965)
    img = np.zeros((SIZE, SIZE, 3))
    v = (np.arange(SIZE) + 0.5) / SIZE
    # nut: streaks around u, scorch toward the tip
    streak = 1 + 0.07 * np.convolve(rng.standard_normal(SIZE), np.ones(5) / 5, mode="same")
    for y in range(SIZE):
        vy = v[y]
        if vy < V_NUT:
            t = vy / V_NUT
            burn = np.clip(1 - t / 0.45, 0, 1) ** 1.5
            row = BRONZE * (1 - burn) + SCORCH * burn
            img[y] = row[None, :] * streak[:, None]
        elif vy < V_BAND:
            img[y] = BAND
        elif vy < V_CAP:
            img[y] = CAP
        else:
            img[y] = STEM
    # band trim lines and glyphs
    y0, y1 = int(V_NUT * SIZE), int(V_BAND * SIZE)
    img[y0:y0 + 3] = GOLD * 0.8
    img[y1 - 3:y1] = GOLD * 0.8
    cell = SIZE / GLYPHS
    random.seed(1965)
    top, bot = y1 - 9, y0 + 9
    for g in range(GLYPHS):
        x0 = g * cell + cell * 0.2
        x1 = (g + 1) * cell - cell * 0.2
        xm = (x0 + x1) / 2
        ym = (top + bot) / 2
        kind = random.randrange(6)
        if kind == 0:  # eye
            _ring(img, xm, ym, (x1 - x0) / 2.6, GOLD)
            _line(img, xm, ym - 1, xm, ym + 1, GOLD, 2.2)
        elif kind == 1:  # ankh-like
            _ring(img, xm, top - 8, 4, GOLD)
            _line(img, xm, top - 12, xm, bot, GOLD)
            _line(img, x0, top - 18, x1, top - 18, GOLD)
        elif kind == 2:  # zigzag
            pts = [(x0 + (x1 - x0) * i / 4, top if i % 2 else bot) for i in range(5)]
            for (a, b), (c, d) in zip(pts, pts[1:]):
                _line(img, a, b, c, d, GOLD)
        elif kind == 3:  # dots and bar
            _line(img, x0, ym, x1, ym, GOLD)
            for yy in (top - 4, bot + 4):
                _line(img, xm, yy, xm, yy, GOLD, 2.4)
        elif kind == 4:  # triangle
            for (a, b), (c, d) in zip([(x0, bot), (x1, bot), (xm, top)], [(x1, bot), (xm, top), (x0, bot)]):
                _line(img, a, b, c, d, GOLD)
        else:  # crook
            _line(img, xm, bot, xm, top - 6, GOLD)
            _ring(img, xm + 4, top - 6, 4, GOLD)
    # cap scales: staggered rows of arches darkened at their lower edge
    c0, c1 = int(V_BAND * SIZE), int(V_CAP * SIZE)
    rows, cols = 7, 32
    for y in range(c0, c1):
        t = (y - c0) / (c1 - c0) * rows
        row = int(t)
        f = t - row
        for x in range(SIZE):
            u = x / SIZE * cols + (0.5 if row % 2 else 0)
            d = abs((u % 1) - 0.5) * 2
            edge = f < 0.25 + 0.55 * d * d
            if edge:
                img[y, x] = CAP_EDGE
    img = np.clip(img, 0, 1)
    name = "kecksburg_acorn.png"
    im = bpy.data.images.get(name) or bpy.data.images.new(name, SIZE, SIZE)
    if im.size[0] != SIZE:
        im.scale(SIZE, SIZE)
    rgba = np.concatenate([img, np.ones((SIZE, SIZE, 1))], axis=2).astype(np.float32)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw = bpy.path.abspath(TEXTURE)
    im.file_format = "PNG"
    im.save()
    im.filepath = TEXTURE
    return im
