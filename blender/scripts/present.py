"""
Builds the holiday present in mcp_models.blend: a green cube wrapped in a red ribbon, with a bow on top.

  Present collection (excluded like the other model collections): one object, Present, in Palette_PlanetFestive
      (Festive_GiftWrap, Festive_GiftRibbon). Origin at the bottom center, +Z up; square, so it has no front.
      export_models.py exports it to Cargo/present.glb, which is both the cargo on the deck and the planet prop that
      gives it (PlanetProps "present", at its own scale).

  The box is a cube BOX_SIZE across with its edges beveled. Two ribbon bands cross over the top and run down the
  sides and under the bottom, standing RIBBON_THICKNESS proud of the box all round: the box sits on the ribbon,
  RIBBON_THICKNESS up, so no ribbon face lies in the plane of a box face (they z-fought on the bottom). The bow sits where they cross: two flat loops of
  ribbon along X, a knot and two tails lying on the lid.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import present; present.build()
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import palette
from festive_planet import _fresh_collection, _layer_collection, _Painter

COLLECTION = "Present"
OBJECT = "Present"
WRAP, RIBBON = "Festive_GiftWrap", "Festive_GiftRibbon"

BOX_SIZE = 0.75
BOX_BEVEL = 0.02
RIBBON_WIDTH = 0.13
RIBBON_THICKNESS = 0.012

# Each loop is a band of ribbon BOW_LOOP_WIDTH wide and BOW_LOOP_THICKNESS thick (thicker than the flat ribbon, so it
# still reads seen edge-on from the front), running around an ellipse in the XZ plane that starts and ends at the
# knot: BOW_LOOP_LENGTH along X, BOW_LOOP_HEIGHT tall, tipped up by BOW_LOOP_TILT degrees.
BOW_LOOP_LENGTH = 0.24
BOW_LOOP_HEIGHT = 0.16
BOW_LOOP_TILT = 25
BOW_LOOP_WIDTH = 0.1
BOW_LOOP_THICKNESS = 0.035
BOW_LOOP_SEGMENTS = 14
BOW_KNOT = (0.09, 0.12, 0.07)  # x, y, z size
# Tails: flat strips on the lid from the knot toward the front corners, (angle from -Y in degrees, length).
BOW_TAILS = ((35, 0.26), (-35, 0.26))
BOW_TAIL_WIDTH = 0.08


def _box(p, center, size, swatch):
    """An axis-aligned box of `size` (x, y, z) around `center`."""
    made = bmesh.ops.create_cube(p.bm, size=1.0, matrix=Matrix.Translation(center) @ Matrix.Diagonal((*size, 1)))
    faces = {f for v in made["verts"] for f in v.link_faces}
    for f in faces:
        p.swatch[f] = swatch
        p.flat.add(f)
    return made["verts"]


def _loop(p, direction):
    """One bow loop out along +X (direction 1) or -X (-1): a flat band around a tipped ellipse through the knot."""
    top = BOX_SIZE + 2 * RIBBON_THICKNESS
    tilt = math.radians(BOW_LOOP_TILT)
    half_w = BOW_LOOP_WIDTH / 2
    half_t = BOW_LOOP_THICKNESS / 2
    rings = []
    for i in range(BOW_LOOP_SEGMENTS):
        a = 2 * math.pi * i / BOW_LOOP_SEGMENTS
        # ellipse through the origin: x from 0 to LENGTH, z around HEIGHT/2
        x = BOW_LOOP_LENGTH / 2 * (1 - math.cos(a))
        z = BOW_LOOP_HEIGHT / 2 * math.sin(a)
        dx = BOW_LOOP_LENGTH / 2 * math.sin(a)
        dz = BOW_LOOP_HEIGHT / 2 * math.cos(a)
        # tip the loop up about the knot
        x, z = x * math.cos(tilt) - z * math.sin(tilt), x * math.sin(tilt) + z * math.cos(tilt)
        dx, dz = dx * math.cos(tilt) - dz * math.sin(tilt), dx * math.sin(tilt) + dz * math.cos(tilt)
        center = Vector((direction * x, 0, top + BOW_KNOT[2] / 2 + z))
        tangent = Vector((direction * dx, 0, dz)).normalized()
        normal = tangent.cross(Vector((0, 1, 0)))  # in the loop's plane, square to the path
        ring = []
        for sy, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            ring.append(p.bm.verts.new(center + Vector((0, sy * half_w, 0)) + sn * half_t * normal))
        rings.append(ring)
    for j in range(BOW_LOOP_SEGMENTS):
        a, b = rings[j], rings[(j + 1) % BOW_LOOP_SEGMENTS]
        for k in range(4):
            m = (k + 1) % 4
            p.face((a[k], a[m], b[m], b[k]), RIBBON)


def present():
    p = _Painter()
    half = BOX_SIZE / 2
    box = _box(p, Vector((0, 0, RIBBON_THICKNESS + half)), (BOX_SIZE, BOX_SIZE, BOX_SIZE), WRAP)
    edges = list({e for v in box for e in v.link_edges})
    bmesh.ops.bevel(p.bm, geom=box + edges, offset=BOX_BEVEL, segments=1, affect="EDGES")
    for f in p.bm.faces:
        if f not in p.swatch:
            p.swatch[f] = WRAP
            p.flat.add(f)
    wrapped = BOX_SIZE + 2 * RIBBON_THICKNESS
    height = BOX_SIZE + 2 * RIBBON_THICKNESS
    _box(p, Vector((0, 0, height / 2)), (wrapped, RIBBON_WIDTH, height), RIBBON)
    _box(p, Vector((0, 0, height / 2)), (RIBBON_WIDTH, wrapped, height), RIBBON)
    _loop(p, 1)
    _loop(p, -1)
    _box(p, Vector((0, 0, height + BOW_KNOT[2] / 2)), BOW_KNOT, RIBBON)
    for degrees, length in BOW_TAILS:
        a = math.radians(degrees)
        along = Vector((math.sin(a), -math.cos(a), 0))
        center = along * (length / 2) + Vector((0, 0, height + RIBBON_THICKNESS / 2))
        verts = _box(p, Vector((0, 0, 0)), (BOW_TAIL_WIDTH, length, RIBBON_THICKNESS), RIBBON)
        bmesh.ops.transform(p.bm, verts=verts, matrix=Matrix.Translation(center) @ Matrix.Rotation(a, 4, "Z"))
    return p


def build():
    """(Re)builds the palettes and the Present collection. Returns the object."""
    palette.build()
    coll = _fresh_collection(COLLECTION)
    obj = present().write(OBJECT, coll, Vector((0, 0, 0)))
    _layer_collection(COLLECTION).exclude = True
    return obj
