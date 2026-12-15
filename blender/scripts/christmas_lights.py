"""
Builds the ship's Christmas lights in mcp_models.blend: strands of bulbs draped across the gaps in the glass upper
wall (Sphere.002 in the _Base collection: eight glass ribs every 45 degrees, open gaps between them).

  ChristmasLights collection (excluded like the other model collections): one object, ChristmasLights, in
      Palette_PlanetFestive (glowing Festive_Bulb* swatches on a Festive_LightWire wire). Built in the ship's own
      space, the same as Base.gltf's, so the game shows it on an entity parented to the Ship at identity
      ("ChristmasLights" in main.composite; hide that entity to turn the lights off). export_models.py exports it to
      ChristmasLights.glb.

  In every gap, a strand hangs at each of STRAND_HEIGHTS, tied to the inside of the ribs on either side: the tie
  points come from casting rays at the glass, so the lights follow the wall if it changes (re-run, then re-export).
  Each strand sags in the middle (a parabola, SAG_PER_METER of its length) and carries bulbs about BULB_SPACING
  apart, hanging straight down, colored in BULB_COLORS order and carried on around the ship so neighbours differ.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import christmas_lights; christmas_lights.build()
"""

import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import palette
from festive_planet import _fresh_collection, _layer_collection, _Painter

COLLECTION = "ChristmasLights"
OBJECT = "ChristmasLights"
WALL = "Sphere.002"

# The glass ribs: GAPS of them evenly around, the first gap's middle at FIRST_GAP_DEGREES (ship +X is 0, toward +Y).
# Each gap is GAP_DEGREES wide at the ribs' edges; a strand ties on TIE_INSET_DEGREES inside the rib on each side.
GAPS = 8
FIRST_GAP_DEGREES = 22.5
GAP_DEGREES = 28
TIE_INSET_DEGREES = 1.5
# Meters a tie point sits in from the glass's inner face.
TIE_STANDOFF = 0.06

STRAND_HEIGHTS = (1.6, 4.0, 6.4)  # meters above the deck (ship-local Z 0)
SAG_PER_METER = 0.09  # sag in the middle per meter of strand
WIRE_RADIUS = 0.022
WIRE_SIDES = 4
WIRE_SEGMENTS = 16

BULB_SPACING = 0.5
BULB_COLORS = ("Festive_BulbRed", "Festive_BulbYellow", "Festive_BulbGreen", "Festive_BulbBlue")
# A bulb is a stretched octahedron hanging under the wire: its top BULB_DROP below the wire, BULB_LENGTH long,
# BULB_RADIUS around at its widest.
BULB_DROP = 0.02
BULB_LENGTH = 0.24
BULB_RADIUS = 0.075


def _wall_hit(bvh, matrix, matrix_inv, degrees, z):
    """Point just inside the glass's inner face, straight out from the ship's axis at this angle and height."""
    a = math.radians(degrees)
    direction = Vector((math.cos(a), math.sin(a), 0))
    origin = Vector((0, 0, z))
    local_origin = matrix_inv @ origin
    local_dir = (matrix_inv.to_3x3() @ direction).normalized()
    hit, _normal, _index, _dist = bvh.ray_cast(local_origin, local_dir)
    if hit is None:
        raise RuntimeError(f"No glass at {degrees:.1f} degrees, {z} m up")
    point = matrix @ hit
    return point - direction * TIE_STANDOFF


def _strand(p, start, end, first_color):
    """A sagging wire from start to end with bulbs along it. Returns how many bulbs it got."""
    length = (end - start).length
    sag = SAG_PER_METER * length

    def at(t):
        return start.lerp(end, t) - Vector((0, 0, sag * 4 * t * (1 - t)))

    # wire: a thin tube along the curve
    rings = []
    for i in range(WIRE_SEGMENTS + 1):
        t = i / WIRE_SEGMENTS
        point = at(t)
        tangent = (at(min(t + 0.01, 1)) - at(max(t - 0.01, 0))).normalized()
        side = tangent.cross(Vector((0, 0, 1))).normalized()
        rings.append(p.ring(point, WIRE_RADIUS, WIRE_SIDES, z_axis=tangent, x_axis=side))
    for i in range(WIRE_SEGMENTS):
        a, b = rings[i], rings[i + 1]
        for k in range(WIRE_SIDES):
            m = (k + 1) % WIRE_SIDES
            p.face((a[k], a[m], b[m], b[k]), "Festive_LightWire")
    p.face(list(reversed(rings[0])), "Festive_LightWire")
    p.face(rings[-1], "Festive_LightWire")

    # bulbs, evenly spaced along the strand, none at the very ends
    count = max(1, round(length / BULB_SPACING))
    for j in range(count):
        top = at((j + 0.5) / count) - Vector((0, 0, WIRE_RADIUS + BULB_DROP))
        swatch = BULB_COLORS[(first_color + j) % len(BULB_COLORS)]
        tip = p.bm.verts.new(top)
        bottom = p.bm.verts.new(top - Vector((0, 0, BULB_LENGTH)))
        middle = p.ring(top - Vector((0, 0, BULB_LENGTH * 0.45)), BULB_RADIUS, 4)
        for k in range(4):
            m = (k + 1) % 4
            p.face((middle[k], middle[m], tip), swatch)
            p.face((middle[m], middle[k], bottom), swatch)
    return count


def lights():
    wall = bpy.data.objects[WALL]
    # from the mesh itself (it has no modifiers): _Base is excluded, so the object is not evaluated
    me = wall.data
    bvh = BVHTree.FromPolygons([v.co for v in me.vertices], [list(f.vertices) for f in me.polygons])
    matrix = wall.matrix_world.copy()
    matrix_inv = matrix.inverted()
    p = _Painter()
    color = 0
    for g in range(GAPS):
        middle = FIRST_GAP_DEGREES + g * 360 / GAPS
        left = middle - GAP_DEGREES / 2 - TIE_INSET_DEGREES
        right = middle + GAP_DEGREES / 2 + TIE_INSET_DEGREES
        for z in STRAND_HEIGHTS:
            start = _wall_hit(bvh, matrix, matrix_inv, left, z)
            end = _wall_hit(bvh, matrix, matrix_inv, right, z)
            color += _strand(p, start, end, color)
    return p


def build():
    """(Re)builds the palettes and the ChristmasLights collection. Returns the object."""
    palette.build()
    coll = _fresh_collection(COLLECTION)
    obj = lights().write(OBJECT, coll, Vector((0, 0, 0)))
    _layer_collection(COLLECTION).exclude = True
    return obj
