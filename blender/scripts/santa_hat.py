"""
Builds the players' Santa hat (src/cosmetics/santaHat.ts, holiday branch) in mcp_models.blend: the SantaHat
collection, one object SantaHat, the Christmas cow's hat (cow_variants.santa_hat) at a quarter of its size, its tip
flopping back and over to the wearer's right, tipped back a little.

It is modelled in the alien head's own frame (src/cosmetics/alienHead.ts, assets/scene/Models/Cosmetics/alien_head.glb):
origin at the avatar's head joint, Blender axes with the face toward -Y, so it sits on the head when the game attaches
it to the same head anchor at the same scale as the alien head. The brim hugs the cranium about a third of the way
down from its top. export_models.py exports it to Cosmetics/santa_hat.glb.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import santa_hat; santa_hat.build()
"""

import math

import bpy
from mathutils import Matrix, Vector

from cow_variants import _set_excluded, santa_hat
from festive_planet import _fresh_collection

NAME = "SantaHat"
# Brim center, in the alien head's frame at scale 1 (meters): the cranium is about 0.3 m across there.
BASE = Vector((0.0, -0.04, 0.1))
# The cow's hat has a 0.6 m brim radius; this gives the head 0.15 m, widened to about 0.17 m (height kept).
SCALE = 0.25
WIDEN = 1.12
TIP_BACK_DEGREES = 12  # the top leans toward the back of the head (+Y)
FLOP = Vector((-0.5, 1.0, 0.0))  # back (+Y) and toward the wearer's right (-X)


def build():
    coll = _fresh_collection(NAME)
    # Joining the hat's parts needs them in the view layer.
    _set_excluded(coll, False)
    tilt = Matrix.Rotation(math.radians(-TIP_BACK_DEGREES), 3, "X")
    hat = santa_hat(coll, NAME, BASE, SCALE, FLOP, tilt, WIDEN)
    _set_excluded(coll, True)
    return hat
