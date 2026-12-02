"""
Low-poly corn field prop: a tight cluster of corn plants, plus a "picked"
variant with the same plants and no cobs (shown while the field is depleted).

Flat-shaded and faceted to match the CornCob model. One material, Corn, with its
own texture map (shared with the deck CornCob, see apply_corn): cob kernels on the
left half, flat husk / stalk / leaf / tassel patches on the right half, room for
more detail later. Origin at the base, Z up, built in meters at roughly real corn
size (about 2-2.6 m tall); the game scales it with CORN_FIELD_MODEL_SCALE in
src/planetProps/constants.ts.

Usage inside Blender (Scripting tab, or via the Blender MCP), with mcp_models.blend open:
    exec(open(r"<path>/corn_field.py").read())
    build_corn_fields()                       # both variants, default seed
    build_corn_fields(plants=6, seed=3)
    build_corn_material(); apply_corn(cob, ["Kernels", "Husk"], kernels_around=16)  # deck CornCob
"""

import importlib
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

_scripts = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else bpy.path.abspath("//scripts")
if _scripts not in sys.path:
    sys.path.insert(0, _scripts)
import palette  # noqa: E402

importlib.reload(palette)

UP = Vector((0, 0, 1))

# Texture region per face material_index.
KERNELS = "Kernels"
SLOTS = ["Stalk", "Leaf", "Tassel", KERNELS, "Husk"]
STALK, LEAF, TASSEL, KERNEL, HUSK = range(5)
# Cob length and thickness multiplier. Oversized on purpose so the plants read as corn from the ship.
COB_SIZE = 1.7
# Cobs are smooth tubes, built with UVs in kernel units (one kernel wide, two rows per tile);
# apply_corn moves them into the texture's kernel area.
COB_SIDES = 8
COB_KERNELS_AROUND = 12


# MARK: Corn texture map

CORN_SIZE = 512
CORN_ROUGHNESS = 0.7
KERNEL_TILE = "corn_kernel_tile.png"   # in blender/textures: one kernel wide, two rows tall
# Kernel bands, one per kernel count around a cob (u0, v0, width, height in UV). A cob's full
# circumference spans its band's width, so kernels stay square: the field cobs have 12 around,
# the deck CornCob (Cargo/corn_cob.glb) 16. Each band holds 12 two-row tiles of length.
KERNEL_BANDS = {
    12: (0.0, 0.0, 0.5, 1.0),
    16: (0.5, 0.25, 0.5, 0.75),
}
# Flat patches in the bottom-right corner (four 64 x 128 px cells), linear colors.
CORN_PATCHES = {
    "Husk": (0.33, 0.58, 0.16),
    "Stalk": (0.36, 0.55, 0.18),
    "Leaf": (0.24, 0.48, 0.12),
    "Tassel": (0.82, 0.66, 0.32),
}
PATCH_RECT = (0.5, 0.0, 0.5, 0.25)


def patch_uv(name):
    u0, v0, w, h = PATCH_RECT
    i = list(CORN_PATCHES).index(name)
    return u0 + (i + 0.5) * w / len(CORN_PATCHES), v0 + h / 2


def kernel_uv(u_kernels, v_tiles, around=COB_KERNELS_AROUND):
    """Kernel-unit UV (u around in kernels, v along in two-row tiles) in its kernel band."""
    u0, v0, w, h = KERNEL_BANDS[around]
    tile_v = 2 * w / around            # square kernels: one kernel is w / around of the texture
    assert 0 <= v_tiles * tile_v <= h + 1e-6, "cob too long for its kernel band"
    return u0 + u_kernels / around * w, v0 + v_tiles * tile_v


def build_corn_material():
    """(Re)builds Corn_BaseColor (blender/textures/corn_basecolor.png) and the Corn material."""
    tile = bpy.data.images.load(os.path.join(bpy.path.abspath(palette.TEXTURE_DIR), KERNEL_TILE),
                                check_existing=False)
    tw, th = tile.size
    tpx = list(tile.pixels)
    bpy.data.images.remove(tile)
    n = CORN_SIZE
    px = [0.0] * (n * n * 4)
    for around, (u0, v0, w, h) in KERNEL_BANDS.items():
        kernel_px = w * n / around
        x0, y0 = round(u0 * n), round(v0 * n)
        for y in range(y0, y0 + round(h * n)):
            ty = int(((y - y0) / (2 * kernel_px)) % 1.0 * th)
            for x in range(x0, x0 + round(w * n)):
                tx = int(((x - x0) / kernel_px) % 1.0 * tw)
                b, s = (y * n + x) * 4, (ty * tw + tx) * 4
                px[b:b + 4] = tpx[s:s + 3] + [1.0]
    u0, v0, w, h = PATCH_RECT
    cw = round(w * n) // len(CORN_PATCHES)
    for i, rgb in enumerate(CORN_PATCHES.values()):
        row = ([palette.srgb(c) for c in rgb] + [1.0]) * cw
        x0 = round(u0 * n) + i * cw
        for y in range(round(v0 * n), round((v0 + h) * n)):
            b = (y * n + x0) * 4
            px[b:b + cw * 4] = row
    img = palette.save_image("Corn_BaseColor", "corn_basecolor.png", n, n, px)

    m = bpy.data.materials.get("Corn") or bpy.data.materials.new("Corn")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (300, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = CORN_ROUGHNESS
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image, tex.location = img, (-400, 0)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    m.use_backface_culling = False     # leaves and husks are single sheets
    return m


def apply_corn(obj, slots=SLOTS, kernels_around=COB_KERNELS_AROUND):
    """Maps obj's faces into the corn texture by material_index (slots[i] is KERNELS or a
    CORN_PATCHES name) and gives it the single Corn material. Kernel faces must carry
    kernel-unit UVs; kernels_around picks their band (16 for the deck CornCob)."""
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.verify()
    for f in bm.faces:
        slot = slots[min(f.material_index, len(slots) - 1)]
        for loop in f.loops:
            loop[uv].uv = kernel_uv(*loop[uv].uv, kernels_around) if slot == KERNELS else patch_uv(slot)
        f.material_index = 0
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(bpy.data.materials.get("Corn") or build_corn_material())
    return obj


# MARK: Plant layout (pure data, shared by both variants)

def _layout(plants, seed):
    rng = random.Random(seed)
    out = []
    for i in range(plants):
        if i == 0:
            pos = Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), 0))
        else:
            a = (i - 1) / (plants - 1) * 2 * math.pi + rng.uniform(-0.35, 0.35)
            r = rng.uniform(0.5, 0.75)
            pos = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        height = rng.uniform(2.0, 2.6) if i else 2.65
        lean_dir = rng.uniform(0, 2 * math.pi)
        plant = {
            "pos": pos,
            "height": height,
            "lean": Vector((math.cos(lean_dir), math.sin(lean_dir), 0)) * rng.uniform(0.05, 0.15),
            "yaw": rng.uniform(0, 2 * math.pi),
            "leaves": [],
            "tassel": [(rng.uniform(0, 2 * math.pi), rng.uniform(0.3, 0.75), rng.uniform(0.22, 0.32)) for _ in range(5)],
            "cobs": [],
        }
        yaw = plant["yaw"]
        for k in range(5):
            yaw += math.radians(rng.uniform(130, 170))
            plant["leaves"].append({
                "h": (0.22 + 0.13 * k + rng.uniform(-0.03, 0.03)) * height,
                "yaw": yaw,
                "len": rng.uniform(0.75, 1.0) * (1.0 - 0.1 * k),
                "width": rng.uniform(0.08, 0.1),
            })
        for c in range(rng.choice((1, 2, 2))):
            plant["cobs"].append({
                "h": (0.42 + 0.12 * c + rng.uniform(-0.02, 0.02)) * height,
                "yaw": plant["yaw"] + c * math.pi + rng.uniform(-0.5, 0.5),
                "tilt": math.radians(rng.uniform(25, 40)),
                "len": rng.uniform(0.34, 0.42) * COB_SIZE,
            })
        out.append(plant)
    return out


# MARK: Mesh builders

def _stalk_center(plant, z):
    t = z / plant["height"]
    return plant["pos"] + plant["lean"] * (t * t) + UP * z


def _ring(bm, center, radius, sides, axis, phase=0.0):
    side = axis.orthogonal().normalized()
    other = axis.cross(side).normalized()
    return [bm.verts.new(center + (side * math.cos(phase + 2 * math.pi * i / sides)
                                   + other * math.sin(phase + 2 * math.pi * i / sides)) * radius)
            for i in range(sides)]


def _bridge(bm, a, b, mat):
    n = len(a)
    for i in range(n):
        f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        f.material_index = mat


def textured_tube(bm, rings, ts, tip_point, length, max_radius, mat, kernels_around=None):
    """Smooth-shaded tube through `rings` (same vertex count each) closed by a cone to `tip_point`,
    UV-mapped for the kernel grid: u wraps `kernels_around` kernels, v keeps the kernels about square.
    The first ring is capped flat. Shared with the deck CornCob rebuild."""
    kernels_around = kernels_around or COB_KERNELS_AROUND
    uv = bm.loops.layers.uv.verify()
    n = len(rings[0])
    kernel = 2 * math.pi * max_radius / kernels_around
    v_of = lambda t: t * length / (2 * kernel)          # texture tile is two kernel rows tall
    u_of = lambda i: i / n * kernels_around
    for (ra, ta), (rb, tb) in zip(zip(rings, ts), zip(rings[1:], ts[1:])):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
            f.material_index = mat; f.smooth = True
            for loop, (u, v) in zip(f.loops, ((u_of(i), v_of(ta)), (u_of(i + 1), v_of(ta)), (u_of(i + 1), v_of(tb)), (u_of(i), v_of(tb)))):
                loop[uv].uv = (u, v)
    tip = bm.verts.new(tip_point)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((rings[-1][i], rings[-1][j], tip))
        f.material_index = mat; f.smooth = True
        for loop, (u, v) in zip(f.loops, ((u_of(i), v_of(ts[-1])), (u_of(i + 1), v_of(ts[-1])), (u_of(i + 0.5), v_of(1.0)))):
            loop[uv].uv = (u, v)
    cap = bm.faces.new(list(reversed(rings[0])))
    cap.material_index = mat
    for loop in cap.loops:
        loop[uv].uv = (0.5, 0.5)


_textured_tube = textured_tube


def _blade(bm, base, forward, bend, side, length, width, rise, droop, segs, mat, fold=0.25):
    """A pointed, V-folded strip (leaf or husk). bend is the direction it arcs toward."""
    rows = []
    for i in range(segs):
        t = i / segs
        p = base + forward * (length * t) + bend * (length * (rise * t - droop * t * t))
        w = width * min(1.0, 0.45 + 3.0 * t) * (1 - t) ** 0.7
        rows.append((bm.verts.new(p - side * w), bm.verts.new(p + bend * (w * fold)), bm.verts.new(p + side * w)))
    tip = bm.verts.new(base + forward * length + bend * (length * (rise - droop)))
    for (l0, m0, r0), (l1, m1, r1) in zip(rows, rows[1:]):
        bm.faces.new((l0, l1, m1, m0)).material_index = mat
        bm.faces.new((m0, m1, r1, r0)).material_index = mat
    l, m, r = rows[-1]
    bm.faces.new((l, tip, m)).material_index = mat
    bm.faces.new((m, tip, r)).material_index = mat


def _stalk(bm, plant):
    h = plant["height"]
    rings = []
    for i, (t, r) in enumerate(((0.0, 0.075), (0.35, 0.065), (0.7, 0.05), (1.0, 0.03))):
        rings.append(_ring(bm, _stalk_center(plant, t * h), r, 6, UP, phase=plant["yaw"]))
    for a, b in zip(rings, rings[1:]):
        _bridge(bm, a, b, STALK)
    bm.faces.new(rings[-1]).material_index = STALK


def _leaves(bm, plant):
    for leaf in plant["leaves"]:
        d = Vector((math.cos(leaf["yaw"]), math.sin(leaf["yaw"]), 0))
        side = UP.cross(d).normalized()
        base = _stalk_center(plant, leaf["h"]) + d * 0.04
        _blade(bm, base, d, UP, side, leaf["len"], leaf["width"], rise=0.65, droop=0.85, segs=4, mat=LEAF)


def _tassel(bm, plant):
    top = _stalk_center(plant, plant["height"])
    spikes = [(0.0, 0.0, 0.3)] + plant["tassel"]
    for yaw, tilt, length in spikes:
        d = (UP * math.cos(tilt) + Vector((math.cos(yaw), math.sin(yaw), 0)) * math.sin(tilt)).normalized()
        rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(bm, cap_ends=False, segments=3, radius1=0.014, radius2=0.0,
                                    depth=length, matrix=Matrix.Translation(top + d * (length / 2)) @ rot)
        for f in {f for v in ret["verts"] for f in v.link_faces}:
            f.material_index = TASSEL


def _cob(bm, plant, cob):
    out = Vector((math.cos(cob["yaw"]), math.sin(cob["yaw"]), 0))
    axis = (UP * math.cos(cob["tilt"]) + out * math.sin(cob["tilt"])).normalized()
    s = COB_SIZE
    base = _stalk_center(plant, cob["h"]) + out * (0.05 + 0.04 * s)
    L = cob["len"]
    # chunky, like the cargo CornCob, so full and picked fields read apart from the ship
    profile = ((0.0, 0.055), (0.25, 0.075), (0.5, 0.078), (0.75, 0.066), (0.95, 0.04))
    rings = [_ring(bm, base + axis * (L * t), r * s, COB_SIDES, axis) for t, r in profile]
    _textured_tube(bm, rings, [t for t, _ in profile], base + axis * L, L,
                   max(r for _, r in profile) * s, KERNEL)
    # three husk leaves wrapping the lower cob and flaring open
    side0 = axis.orthogonal().normalized()
    for k in range(3):
        rad = (Matrix.Rotation(2 * math.pi * k / 3 + 0.4, 3, axis) @ side0).normalized()
        side = axis.cross(rad).normalized()
        _blade(bm, base + rad * (0.065 * s), axis, rad, side, L * 0.85, 0.07 * s,
               rise=0.0, droop=-0.35, segs=3, mat=HUSK, fold=-0.3)


def build_corn_field(name, with_cobs=True, plants=7, seed=11, location=(0, 0, 0), collection=None):
    layout = _layout(plants, seed)
    bm = bmesh.new()
    for plant in layout:
        _stalk(bm, plant)
        _leaves(bm, plant)
        _tassel(bm, plant)
        if with_cobs:
            for cob in plant["cobs"]:
                _cob(bm, plant, cob)
    me = bpy.data.meshes.get(name) or bpy.data.meshes.new(name)
    me.materials.clear()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.get(name) or bpy.data.objects.new(name, me)
    obj.data = me
    obj.location = location
    if collection is not None and obj.name not in collection.objects:
        collection.objects.link(obj)
    apply_corn(obj)
    return obj


def build_corn_fields(plants=7, seed=11, origin=(25, -38, 0), spacing=4.0, collection_name="CornField"):
    """Builds CornField (with cobs) and CornField_Picked (no cobs) side by side."""
    build_corn_material()
    col = bpy.data.collections.get(collection_name)
    if col is None:
        col = bpy.data.collections.new(collection_name)
        bpy.context.scene.collection.children.link(col)
    o = Vector(origin)
    full = build_corn_field("CornField", True, plants, seed, o, col)
    picked = build_corn_field("CornField_Picked", False, plants, seed, o + Vector((spacing, 0, 0)), col)
    return full, picked
