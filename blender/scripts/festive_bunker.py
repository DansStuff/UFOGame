"""
Builds the bunker's holiday corner in mcp_models.blend: where the three drums and their puddle stand in the normal
bunker (crash_cutscene.py, LAYOUT "barrels"), a Christmas tree with presents in front of it.

  BunkerFestive collection (excluded like the other model collections), in the bunker's own space:
    BunkerFestive_Tree      the planet's Festive_ChristmasTree mesh (linked), TREE_SCALE times: about 2.8 m tall,
                            its star under the 4.5 m ceiling.
    BunkerFestive_Present*  the holiday present (present.py), each at its own size and turn, in its own wrapping
                            (PRESENTS): copies of the Present mesh moved to other Palette_PlanetFestive swatches.

export_models.py exports Bunker/bunker_festive.glb: the Bunker collection without the drums and the puddle
(FESTIVE_SKIP) plus this collection. The holiday build's crash cutscene loads it (BUNKER_MODEL in
src/crash/constants.ts); the normal bunker.glb is untouched.

Run festive_planet.build() and present.build() first: this links their meshes.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import festive_bunker; festive_bunker.build()
"""

import math

import bmesh
import bpy

import palette
from crash_cutscene import LAYOUT, bl
from festive_planet import _fresh_collection, _layer_collection

COLLECTION = "BunkerFestive"
# Objects of the Bunker collection the festive bunker leaves out: the drums and their puddle.
FESTIVE_SKIP = ["Bunker_Barrel0", "Bunker_Barrel1", "Bunker_Barrel2", "Bunker_Puddle"]

# Scene axes (x, z), meters from the room's floor center; the drums stood around (4.8, 5.5), the corner by the door.
TREE_SPOT = (4.85, 5.35)
TREE_SCALE = 16
# Lifted a little so nothing shares the floor's plane.
LIFT = 0.002

# (x, z, scale, turn in degrees, wrap swatch, ribbon swatch). The present model is 0.77 m across and 0.95 m tall at
# scale 1; each sits clear of the tree's lowest branches (0.8 m around its trunk, from 0.35 m up) and of the others.
PRESENTS = [
    (3.7, 5.55, 0.8, 15, "Festive_GiftWrap", "Festive_GiftRibbon"),
    (4.4, 4.15, 0.65, -25, "Festive_CandyRed", "Festive_OrnamentGold"),
    (3.45, 4.35, 0.9, 40, "Festive_OrnamentBlue", "Festive_OrnamentSilver"),
]


def _rewrapped(wrap, ribbon):
    """The Present mesh, or a copy of it with its wrapping and ribbon moved to other swatches."""
    source = bpy.data.objects["Present"].data
    if (wrap, ribbon) == ("Festive_GiftWrap", "Festive_GiftRibbon"):
        return source
    name = f"Present_{wrap}_{ribbon}"
    old = bpy.data.meshes.get(name)
    if old is not None and old.users == 0:
        bpy.data.meshes.remove(old)
    me = source.copy()
    me.name = name
    moves = {palette.swatch_uv("Festive_GiftWrap"): palette.swatch_uv(wrap),
             palette.swatch_uv("Festive_GiftRibbon"): palette.swatch_uv(ribbon)}
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    for f in bm.faces:
        u, v = f.loops[0][uv].uv
        for (u0, v0), target in moves.items():
            if abs(u - u0) < 0.5 / palette.COLS and abs(v - v0) < 0.5 / palette.ROWS:
                for loop in f.loops:
                    loop[uv].uv = target
                break
    bm.to_mesh(me)
    bm.free()
    return me


def build():
    """(Re)builds the BunkerFestive collection. Returns its objects."""
    coll = _fresh_collection(COLLECTION)
    made = []
    tree = bpy.data.objects.new("BunkerFestive_Tree", bpy.data.objects["Festive_ChristmasTree"].data)
    tree.location = bl(TREE_SPOT[0], LIFT, TREE_SPOT[1])
    tree.scale = (TREE_SCALE,) * 3
    coll.objects.link(tree)
    made.append(tree)
    for i, (x, z, scale, turn, wrap, ribbon) in enumerate(PRESENTS):
        o = bpy.data.objects.new(f"BunkerFestive_Present{i}", _rewrapped(wrap, ribbon))
        o.location = bl(x, LIFT, z)
        o.rotation_euler = (0, 0, math.radians(turn))
        o.scale = (scale,) * 3
        coll.objects.link(o)
        made.append(o)
    _layer_collection(COLLECTION).exclude = True
    room_top = LAYOUT["room_height"]
    tree_top = LIFT + TREE_SCALE * bpy.data.objects["Festive_ChristmasTree"].dimensions.z
    assert tree_top < room_top, f"tree {tree_top:.2f} m tall, ceiling {room_top} m"
    return made
