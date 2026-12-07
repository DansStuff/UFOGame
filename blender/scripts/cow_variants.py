"""
Builds the cow variants that are the base cow plus extras, in mcp_models.blend.

  Cow_Gentle  collection: links CowRig and Cow.001 like Cow_Bow, plus GentleHat (a black top hat with a red band,
              tipped a little toward the cow's right, sitting between the ears) and GentleMonocle (a silver ring
              over the cow's right eye with a short chain down to its cheek). Both are skinned wholly to the Head
              bone, the way CowBow is, so every clip moves them. Exported by dcl_export.py to
              Abductable/cow_gentle.glb.

The mini cow has no collection: it is cow.glb at a quarter of the scale (ABDUCTABLE_MODELS in
src/abduction/constants.ts), and tools/render_cow_portraits.py shrinks the Cow collection for its portrait.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import cow_variants; cow_variants.build()
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import palette
from crash_cutscene import _eye_center, fresh_collection, join, oriented_cylinder

# Blender axes: the cow faces -Y, Z is up, so the cow's right is -X. The crown between the ears is near
# (0, -3.2, 2.57) and the ears stand out from |x| 0.57 to 1.12 below z 2.45.
HAT_BASE = Vector((0.0, -3.17, 2.46))
HAT_TILT_DEGREES = 9  # toward the cow's right (-X)
HAT_BRIM_RADIUS = 0.74
HAT_BRIM_THICKNESS = 0.06
HAT_CROWN_RADIUS = (0.46, 0.51)  # bottom, top: a slight flare
HAT_CROWN_HEIGHT = 1.25
HAT_BAND_HEIGHT = 0.2

MONOCLE_RADIUS = 0.27
MONOCLE_WIRE = 0.05
MONOCLE_STANDOFF = 0.06  # meters out from the head surface
CHAIN_END = Vector((0, -3.05, 1.25))  # y, z of where the chain clips on, on the cheek below the ear
CHAIN_LINKS = 9


def _cow_surface():
    """BVH of the cow's +X half in its rest pose (mesh data is the rest shape; the Mirror modifier makes -X)."""
    cow = bpy.data.objects["Cow.001"]
    verts = [cow.matrix_world @ v.co for v in cow.data.vertices]
    polys = [tuple(p.vertices) for p in cow.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def _side_surface_x(tree, y, z, side):
    """|x| of the cow's surface at (y, z), seen from far out on `side` (+1 or -1), signed to that side."""
    hit, _normal, _index, _dist = tree.ray_cast(Vector((3.0, y, z)), Vector((-1, 0, 0)))
    return side * (hit.x if hit is not None else 0.6)


def _torus(coll, name, center, axis, major, minor, swatch, segments=20, sides=8):
    bm = bmesh.new()
    for i in range(segments):
        a = 2 * math.pi * i / segments
        ring = []
        for j in range(sides):
            b = 2 * math.pi * j / sides
            r = major + minor * math.cos(b)
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), minor * math.sin(b))))
        if i:
            for j in range(sides):
                bm.faces.new((prev[j], prev[(j + 1) % sides], ring[(j + 1) % sides], ring[j]))
        else:
            first = ring
        prev = ring
    for j in range(sides):
        bm.faces.new((prev[j], prev[(j + 1) % sides], first[(j + 1) % sides], first[j]))
    turn = Vector(axis).normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    coll.objects.link(obj)
    palette.apply_palette(obj, [swatch])
    return obj


def _skin_to_head(obj):
    """Every vertex wholly on the Head bone, parented to CowRig with an Armature modifier, like CowBow."""
    rig = bpy.data.objects["CowRig"]
    vg = obj.vertex_groups.new(name="Head")
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig


def _top_hat(coll):
    up = Matrix.Rotation(math.radians(-HAT_TILT_DEGREES), 3, "Y") @ Vector((0, 0, 1))
    b = HAT_BASE
    r0, r1 = HAT_CROWN_RADIUS
    parts = [
        oriented_cylinder(coll, "_brim", b + up * (HAT_BRIM_THICKNESS / 2), up, HAT_BRIM_RADIUS, HAT_BRIM_THICKNESS,
                          "Sign_CowBlack", segments=20),
    ]
    # The crown as a slightly flared cone: oriented_cylinder makes straight sides, so build it from a cone.
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r0, radius2=r1, depth=HAT_CROWN_HEIGHT)
    turn = up.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=b + up * (HAT_BRIM_THICKNESS + HAT_CROWN_HEIGHT / 2), verts=bm.verts)
    me = bpy.data.meshes.new("_crown")
    bm.to_mesh(me)
    bm.free()
    crown = bpy.data.objects.new("_crown", me)
    coll.objects.link(crown)
    palette.apply_palette(crown, ["Sign_CowBlack"])
    parts.append(crown)
    band_r = r0 + (r1 - r0) * (HAT_BAND_HEIGHT / 2 / HAT_CROWN_HEIGHT) + 0.015
    parts.append(oriented_cylinder(coll, "_band", b + up * (HAT_BRIM_THICKNESS + HAT_BAND_HEIGHT / 2), up, band_r,
                                   HAT_BAND_HEIGHT, "News_Red", segments=20))
    return join("GentleHat", parts)


def _monocle(coll, tree):
    eye = _eye_center()
    side = -1  # the cow's right eye
    x = _side_surface_x(tree, eye.y, eye.z, side)
    center = Vector((x + side * MONOCLE_STANDOFF, eye.y, eye.z))
    parts = [_torus(coll, "_ring", center, (1, 0, 0), MONOCLE_RADIUS, MONOCLE_WIRE, "Lube_Cap")]
    # Chain: from the ring's lowest point, sagging down and back to the cheek, held off the surface.
    start = center + Vector((0, 0, -MONOCLE_RADIUS))
    points = []
    for i in range(CHAIN_LINKS + 1):
        t = i / CHAIN_LINKS
        y = start.y + (CHAIN_END.y - start.y) * t
        z = start.z + (CHAIN_END.z - start.z) * t - 0.18 * math.sin(math.pi * t)
        sx = _side_surface_x(tree, y, z, side)
        points.append(Vector((sx + side * 0.05, y, z)))
    points[0] = start
    for a, c in zip(points, points[1:]):
        parts.append(oriented_cylinder(coll, "_link", (a + c) / 2, c - a, 0.024, (c - a).length, "Lube_Cap", segments=6))
    return join("GentleMonocle", parts)


def _set_excluded(coll, excluded):
    for lc in bpy.context.view_layer.layer_collection.children:
        if lc.collection == coll:
            lc.exclude = excluded


def build_gentle_cow():
    coll = fresh_collection("Cow_Gentle")
    # Joining parts needs them in the view layer.
    _set_excluded(coll, False)
    coll.objects.link(bpy.data.objects["CowRig"])
    coll.objects.link(bpy.data.objects["Cow.001"])
    tree = _cow_surface()
    hat = _top_hat(coll)
    monocle = _monocle(coll, tree)
    for obj in (hat, monocle):
        _skin_to_head(obj)
    # Excluded from the view layer like the other cow collections.
    _set_excluded(coll, True)
    return coll


def build():
    coll = build_gentle_cow()
    return {"gentle": [o.name for o in coll.objects]}
