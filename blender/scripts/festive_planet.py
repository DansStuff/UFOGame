"""
Builds the Christmas planet in mcp_models.blend, beside the normal one, which it leaves alone.

  Planet_Decorations_Festive collection: what Planet_Terrain scatters on the festive planet. Each is built at the size
      of the normal decoration it replaces, in its own mesh space (origin at its foot, +Z up): Planet_Terrain reads
      them with Object Info in Original space, so the objects' own placement beside the normal ones does not matter.
        Festive_ChristmasTree  (for Planet_PineTree): four stacked cones on a trunk, ball ornaments in red, gold,
                               blue and silver around the lower rims, and a glowing star on top.
        Festive_CandyCane      (for Planet_Cactus): a cane hooked at the top, a twisted tube with thin red spirals.
        Festive_SnowPatch      (for Planet_Sticks): a low, lumpy disc of snow lying on the ground.
        Festive_SnowClump      (for Planet_Rock): the rock's mesh in snow white.
  Planet_Festive collection (excluded like Planet): Planet_Festive, an object sharing SoccerBall_GP7_7's mesh, with its
      own Planet_Terrain modifier on the same node group. Its decoration objects are the festive ones and its Green,
      Tan and Bevel Material inputs are Palette_PlanetFestive; every other input is driven from SoccerBall_GP7_7's
      modifier, so the terrain, seed, chances, the keyed rotation and the rest stay in step with the normal planet.
      export_models.py exports it to PlanetFestive.gltf.

Colors come from Palette_PlanetFestive (palette.py), whose terrain cells line up with Palette_Planet's, so the
terrain is snow where the desert was and a darker green where the forest floor was.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import festive_planet; festive_planet.build()
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

import palette

MATERIAL = "Palette_PlanetFestive"
DECORATIONS = "Planet_Decorations_Festive"
PLANET_COLLECTION = "Planet_Festive"
PLANET_OBJECT = "Planet_Festive"
SOURCE_PLANET = "SoccerBall_GP7_7"
MODIFIER = "Planet_Terrain"
# Where the decorations stand in the .blend, in a row beside the normal ones (display only, see above).
ROW_START = Vector((0.15, 0, 0))
ROW_STEP = Vector((0.12, 0, 0))

# Christmas tree (file units; the pine it replaces is 0.15 tall and 0.092 across).
TREE_SIDES = 8
TRUNK_RADIUS, TRUNK_TOP, TRUNK_SIDES = 0.009, 0.03, 6
TREE_TIERS = [  # base height, base radius, apex height
    (0.022, 0.05, 0.075),
    (0.05, 0.042, 0.1),
    (0.078, 0.033, 0.124),
    (0.104, 0.022, 0.148),
]
ORNAMENT_RADIUS = 0.0075
# tier, angle in degrees, swatch: hung at the rims of the three lowest tiers, staggered so every side shows some
ORNAMENTS = [
    (0, 0, "Festive_OrnamentRed"),
    (0, 120, "Festive_OrnamentGold"),
    (0, 240, "Festive_OrnamentBlue"),
    (1, 60, "Festive_OrnamentSilver"),
    (1, 180, "Festive_OrnamentRed"),
    (1, 300, "Festive_OrnamentGold"),
    (2, 0, "Festive_OrnamentBlue"),
    (2, 180, "Festive_OrnamentSilver"),
]
STAR_OUTER, STAR_INNER, STAR_THICKNESS = 0.017, 0.0072, 0.004
STAR_CENTER_Z = 0.1605  # its two lower points rest on the top tier's apex

# Candy cane (the cactus it replaces is 0.109 tall): a tube along a straight shaft, a half-circle hook and a short tail.
CANE_RADIUS, CANE_SIDES = 0.0055, 6
CANE_BOTTOM, CANE_SHAFT_TOP = -0.004, 0.085  # the bottom is sunk a little into the ground
CANE_HOOK_RADIUS = 0.016
CANE_TAIL = 0.012
CANE_SEGMENT = 0.0095  # about one tube segment per this length
# The tube is twisted CANE_TWIST sides per segment, so each column of faces winds around it; every
# CANE_STRIPE_PERIOD-th column is red: thin red spirals on white.
CANE_TWIST = 0.5
CANE_STRIPE_PERIOD = 3

# Snow patch (the sticks it replaces cover about 0.047 x 0.074): a low dome with a lobed, uneven outline, its rim
# sunk into the ground. The rim radius around it is 1 plus a few broad lobes (PATCH_LOBES: waves per turn and their
# amplitude, at random phases) plus a little jitter per point, never under PATCH_MIN_LUMP.
PATCH_POINTS = 16
PATCH_RADIUS = 0.03
PATCH_STRETCH = 1.25  # along X
PATCH_LOBES = ((2, 0.22), (3, 0.18), (5, 0.08))
PATCH_JITTER = 0.08
PATCH_MIN_LUMP = 0.5
PATCH_RIM_Z, PATCH_MID_Z, PATCH_TOP_Z = -0.002, 0.003, 0.0048
PATCH_MID = 0.65  # the middle ring's share of the rim radius
PATCH_TOP_SHIFT = (0.12, -0.08)  # the middle ring and top lean off center by these shares of the radius, x and y
PATCH_SEED = 11

# The modifier inputs the festive planet sets itself; every other input is driven from the normal planet.
FESTIVE_INPUTS = {
    "Tree": "Festive_ChristmasTree",
    "Cactus": "Festive_CandyCane",
    "Sticks": "Festive_SnowPatch",
    "Rock": "Festive_SnowClump",
}
FESTIVE_MATERIAL_INPUTS = ("Green", "Tan", "Bevel Material")


# MARK: Mesh helpers


class _Painter:
    """Builds one bmesh whose faces each name a festive swatch, then writes it as a palette-colored object."""

    def __init__(self):
        self.bm = bmesh.new()
        self.swatch = {}
        self.flat = set()

    def face(self, verts, swatch, flat=False):
        f = self.bm.faces.new(verts)
        self.swatch[f] = swatch
        if flat:
            self.flat.add(f)
        return f

    def ring(self, center, radius, sides, z_axis=Vector((0, 0, 1)), x_axis=Vector((1, 0, 0)), phase=0.0):
        y_axis = z_axis.cross(x_axis)
        return [self.bm.verts.new(center + radius * (math.cos(a) * x_axis + math.sin(a) * y_axis))
                for a in (phase + 2 * math.pi * i / sides for i in range(sides))]

    def cone(self, z0, radius, apex, sides, swatch):
        ring = self.ring(Vector((0, 0, z0)), radius, sides)
        top = self.bm.verts.new((0, 0, apex))
        for i in range(sides):
            self.face((ring[i], ring[(i + 1) % sides], top), swatch)
        self.face(list(reversed(ring)), swatch)

    def cylinder(self, z0, z1, radius, sides, swatch):
        low = self.ring(Vector((0, 0, z0)), radius, sides)
        high = self.ring(Vector((0, 0, z1)), radius, sides)
        for i in range(sides):
            j = (i + 1) % sides
            self.face((low[i], low[j], high[j], high[i]), swatch)
        self.face(list(reversed(low)), swatch)
        self.face(high, swatch)

    def ball(self, center, radius, swatch):
        made = bmesh.ops.create_icosphere(self.bm, subdivisions=1, radius=radius, matrix=Matrix.Translation(center))
        for f in {f for v in made["verts"] for f in v.link_faces}:
            self.swatch[f] = swatch

    def write(self, name, collection, location):
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        uv = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            f.smooth = f not in self.flat
            u, v = palette.swatch_uv(self.swatch[f])
            for loop in f.loops:
                loop[uv].uv = (u, v)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(bpy.data.materials[MATERIAL])
        obj = bpy.data.objects.new(name, me)
        obj.location = location
        collection.objects.link(obj)
        return obj


# MARK: Decorations


def christmas_tree():
    p = _Painter()
    p.cylinder(0, TRUNK_TOP, TRUNK_RADIUS, TRUNK_SIDES, "Festive_TreeTrunk")
    for z0, radius, apex in TREE_TIERS:
        p.cone(z0, radius, apex, TREE_SIDES, "Festive_TreeNeedles")
    for tier, degrees, swatch in ORNAMENTS:
        z0, radius, apex = TREE_TIERS[tier]
        # hanging from the rim, mostly outside the cone
        r = radius + 0.2 * ORNAMENT_RADIUS
        a = math.radians(degrees)
        p.ball(Vector((r * math.cos(a), r * math.sin(a), z0 - 0.4 * ORNAMENT_RADIUS)), ORNAMENT_RADIUS, swatch)
    # five-pointed star facing +-Y, one point up: a rim of points and dents, a raised center on each face
    center = Vector((0, 0, STAR_CENTER_Z))
    rim = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        r = STAR_OUTER if k % 2 == 0 else STAR_INNER
        rim.append(p.bm.verts.new(center + Vector((r * math.cos(a), 0, r * math.sin(a)))))
    front = p.bm.verts.new(center + Vector((0, -STAR_THICKNESS, 0)))
    back = p.bm.verts.new(center + Vector((0, STAR_THICKNESS, 0)))
    for k in range(10):
        a, b = rim[k], rim[(k + 1) % 10]
        p.face((a, b, front), "Festive_Star", flat=True)
        p.face((b, a, back), "Festive_Star", flat=True)
    return p


def _cane_path():
    """Points along the cane's center line, with tangents: up the shaft, over the hook (toward +X), down the tail."""
    pts = []
    n = max(1, round((CANE_SHAFT_TOP - CANE_BOTTOM) / CANE_SEGMENT))
    for i in range(n):
        pts.append((Vector((0, 0, CANE_BOTTOM + (CANE_SHAFT_TOP - CANE_BOTTOM) * i / n)), Vector((0, 0, 1))))
    hook_center = Vector((CANE_HOOK_RADIUS, 0, CANE_SHAFT_TOP))
    m = max(2, round(math.pi * CANE_HOOK_RADIUS / CANE_SEGMENT))
    for i in range(m + 1):
        a = math.pi * (1 - i / m)
        pts.append((hook_center + CANE_HOOK_RADIUS * Vector((math.cos(a), 0, math.sin(a))),
                    Vector((math.sin(a), 0, -math.cos(a)))))
    pts.append((Vector((2 * CANE_HOOK_RADIUS, 0, CANE_SHAFT_TOP - CANE_TAIL)), Vector((0, 0, -1))))
    return pts


def candy_cane():
    p = _Painter()
    rings = []
    for j, (point, tangent) in enumerate(_cane_path()):
        # the path lies in the XZ plane, so Y is always square to it; each ring turns CANE_TWIST sides past the last
        rings.append(p.ring(point, CANE_RADIUS, CANE_SIDES, z_axis=tangent, x_axis=Vector((0, 1, 0)),
                            phase=j * CANE_TWIST * 2 * math.pi / CANE_SIDES))
    for j in range(len(rings) - 1):
        a, b = rings[j], rings[j + 1]
        for i in range(CANE_SIDES):
            k = (i + 1) % CANE_SIDES
            red = i % CANE_STRIPE_PERIOD == 0
            p.face((a[i], a[k], b[k], b[i]), "Festive_CandyRed" if red else "Festive_CandyWhite")
    p.face(list(reversed(rings[0])), "Festive_CandyWhite")
    p.face(rings[-1], "Festive_CandyWhite")
    return p


def snow_patch():
    rng = random.Random(PATCH_SEED)
    lobes = [(waves, amplitude, rng.uniform(0, 2 * math.pi)) for waves, amplitude in PATCH_LOBES]
    lumps = []
    for i in range(PATCH_POINTS):
        a = 2 * math.pi * i / PATCH_POINTS
        lump = 1 + sum(amp * math.cos(waves * a + phase) for waves, amp, phase in lobes)
        lumps.append(max(PATCH_MIN_LUMP, lump + rng.uniform(-PATCH_JITTER, PATCH_JITTER)))
    p = _Painter()

    sx, sy = (PATCH_RADIUS * s for s in PATCH_TOP_SHIFT)

    def ring(share, z, dx=0.0, dy=0.0):
        verts = []
        for i, lump in enumerate(lumps):
            a = 2 * math.pi * i / PATCH_POINTS
            r = PATCH_RADIUS * lump * share
            verts.append(p.bm.verts.new((PATCH_STRETCH * r * math.cos(a) + dx, r * math.sin(a) + dy, z)))
        return verts

    rim, mid = ring(1, PATCH_RIM_Z), ring(PATCH_MID, PATCH_MID_Z, sx, sy)
    top = p.bm.verts.new((sx, sy, PATCH_TOP_Z))
    for i in range(PATCH_POINTS):
        j = (i + 1) % PATCH_POINTS
        p.face((rim[i], rim[j], mid[j], mid[i]), "Festive_Snow")
        p.face((mid[i], mid[j], top), "Festive_Snow")
    p.face(list(reversed(rim)), "Festive_Snow")
    return p


def snow_clump():
    """The normal planet's rock, flat-shaded like it, in snow white."""
    p = _Painter()
    p.bm.from_mesh(bpy.data.objects["Planet_Rock"].data)
    for f in p.bm.faces:
        p.swatch[f] = "Festive_SnowClump"
        if not f.smooth:
            p.flat.add(f)
    for layer in list(p.bm.loops.layers.uv):
        p.bm.loops.layers.uv.remove(layer)
    return p


# MARK: Build


def _fresh_collection(name):
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    for o in list(coll.objects):
        me = o.data if o.type == "MESH" and o.name != PLANET_OBJECT else None
        bpy.data.objects.remove(o, do_unlink=True)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)
    return coll


def _layer_collection(name, lc=None):
    lc = lc or bpy.context.view_layer.layer_collection
    if lc.collection.name == name:
        return lc
    for child in lc.children:
        found = _layer_collection(name, child)
        if found:
            return found
    return None


def _inputs(modifier):
    return {it.name: it for it in modifier.node_group.interface.items_tree
            if getattr(it, "in_out", None) == "INPUT" and it.socket_type != "NodeSocketGeometry"}


def _festive_planet(collection):
    src = bpy.data.objects[SOURCE_PLANET]
    src_md = src.modifiers[MODIFIER]
    obj = bpy.data.objects.new(PLANET_OBJECT, src.data)
    obj.matrix_world = src.matrix_world
    collection.objects.link(obj)
    md = obj.modifiers.new(MODIFIER, "NODES")
    md.node_group = src_md.node_group
    material = bpy.data.materials[MATERIAL]
    for name, item in _inputs(md).items():
        socket = getattr(md.properties.inputs, item.identifier)
        if name in FESTIVE_INPUTS:
            socket.value = bpy.data.objects[FESTIVE_INPUTS[name]]
            continue
        if name in FESTIVE_MATERIAL_INPUTS:
            socket.value = material
            continue
        path = f'modifiers["{MODIFIER}"].properties.inputs.{item.identifier}.value'
        size = len(socket.value) if hasattr(socket.value, "__len__") else 0
        for index in range(size) if size else [-1]:
            fc = obj.driver_add(path, index)
            drv = fc.driver
            drv.type = "SCRIPTED"
            drv.expression = "v"
            var = drv.variables.new()
            var.name, var.type = "v", "SINGLE_PROP"
            var.targets[0].id = src
            var.targets[0].data_path = path + (f"[{index}]" if size else "")
    return obj


def build():
    """(Re)builds the festive palette, decorations and planet. Returns the decoration and planet objects."""
    palette.build()
    decorations = _fresh_collection(DECORATIONS)
    made = []
    for i, (name, make) in enumerate((("Festive_ChristmasTree", christmas_tree), ("Festive_CandyCane", candy_cane),
                                      ("Festive_SnowPatch", snow_patch), ("Festive_SnowClump", snow_clump))):
        made.append(make().write(name, decorations, ROW_START + i * ROW_STEP))
    planet_coll = _fresh_collection(PLANET_COLLECTION)
    planet = _festive_planet(planet_coll)
    lc = _layer_collection(PLANET_COLLECTION)
    lc.exclude = True
    return made + [planet]
