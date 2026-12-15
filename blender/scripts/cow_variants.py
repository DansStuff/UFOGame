"""
Builds the cow variants that are the base cow plus extras, in mcp_models.blend.

  Cow_Gentle  collection: links CowRig and Cow.001 like Cow_Bow, plus GentleHat (a black top hat with a red band,
              tipped a little toward the cow's right, sitting between the ears) and GentleMonocle (a silver ring
              over the cow's right eye with a short chain down to its cheek). The hat is skinned with the bone
              weights of the crown under it (mostly Neck) so it stays on the head through every clip; the monocle
              is wholly on the Head bone, the way CowBow is. Exported by dcl_export.py to
              Abductable/cow_gentle.glb.
  Cow_Tinfoil collection: the cow plus TinfoilHat, a crumpled silver foil cone with a scrunched rim, skinned
              like the crown under it. Exported to Abductable/cow_tinfoil.glb.
  Cow_Cowboy  collection: the cow plus CowboyHat (brown, pinched crown, dark band, a wide brim curling up at
              the sides, tipped back), skinned with the bone weights of the crown under it (mostly Neck) so it stays on
              the head through every clip, and CowboyBandana (a red band around the neck with a
              triangle hanging at the throat), skinned from the nearest cow vertices so it bends with the neck.
              Exported to Abductable/cow_cowboy.glb.
  Cow_Christmas collection: the cow plus ChristmasHat, a red Santa hat whose tip flops over to the cow's
              right, with a lumpy white fur brim and a white pom-pom, skinned like the crown under it.
              Exported to Abductable/cow_christmas.glb (the holiday branch's Christmas cow).

The mini cow has no collection: it is cow.glb at a quarter of the scale (COW_TYPES in
src/abduction/constants.ts), and tools/render_cow_portraits.py shrinks the Cow collection for its portrait.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import cow_variants; cow_variants.build()
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import palette
from crash_cutscene import _eye_center, _skin_to_cow, fresh_collection, join, oriented_cylinder

# Every hat is skinned with the bone weights of the crown under it (_scalp_weights): the cow skin within
# SCALP_RADIUS of the hat's base, across X and Y, and no more than SCALP_DEPTH below it.
SCALP_RADIUS = 0.5
SCALP_DEPTH = 0.3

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

TINFOIL_RADIUS = 0.6
TINFOIL_HEIGHT = 1.4
TINFOIL_CRUMPLE = 0.07  # meters of random dent per vertex
TINFOIL_TILT_DEGREES = 6  # toward the cow's left (+X), so it does not echo the gentlecow's tilt
TINFOIL_SEED = 7

COWBOY_BASE = Vector((0.0, -3.12, 2.46))
COWBOY_TIP_BACK_DEGREES = 12  # brim front raised
COWBOY_BRIM_RADIUS = 1.08
COWBOY_BRIM_CURL = 0.32  # meters the brim rises at its sides
COWBOY_CROWN_RADIUS = (0.5, 0.36)
COWBOY_CROWN_HEIGHT = 0.56
COWBOY_CREASE = 0.22  # how far the top's center dips
COWBOY_BAND_HEIGHT = 0.12

SANTA_BASE = Vector((0.0, -3.15, 2.44))
SANTA_RADIUS = 0.6  # at the brim
SANTA_TIP_RADIUS = 0.07
SANTA_LENGTH = 1.9  # along the hat's bent middle, brim to tip
SANTA_RINGS = 14
SANTA_SEGMENTS = 18
SANTA_BEND_DEGREES = 150  # how far the tip has turned from straight up when it ends
SANTA_BEND_FROM = 0.3  # of the length, where the bend starts
SANTA_FLOP = Vector((-1.0, 0.45, 0.0))  # the way the tip falls: toward the cow's right (-X), where the portraits look from, and a little back (+Y)
SANTA_BRIM_RADIUS = 0.15  # thickness of the fur roll
SANTA_BRIM_LUMPS = 0.035
SANTA_POMPOM_RADIUS = 0.2
SANTA_SEED = 12

# The bandana rings the neck where the Neck bone is BANDANA_AT of the way from its head to its tail.
BANDANA_AT = 0.5
BANDANA_WIDTH = 0.42
BANDANA_STANDOFF = 0.05
BANDANA_RING = 24
BANDANA_FLAP_SPREAD_DEGREES = 70
BANDANA_FLAP_LENGTH = 0.85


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
    _skin_rigid(obj, {"Head": 1.0})


def _scalp_weights(center, radius):
    """The cow's average bone weights over its skin within `radius` (across X and Y) of `center`, at or above
    `center`'s height less SCALP_DEPTH: what the top of the head there follows when the rig moves. The cow's
    crown is mostly on the Neck bone, not Head, so a hat on Head alone slides over it as the head nods."""
    cow = bpy.data.objects["Cow.001"]
    names = [g.name for g in cow.vertex_groups]
    totals = {}
    for v in cow.data.vertices:
        p = cow.matrix_world @ v.co
        # Cow.001 is the +X half (a Mirror modifier makes the rest), so weigh each vertex for both sides.
        if (Vector((p.x, p.y)) - Vector((abs(center.x), center.y))).length > radius or p.z < center.z - SCALP_DEPTH:
            continue
        for g in v.groups:
            if g.weight > 0:
                totals[names[g.group]] = totals.get(names[g.group], 0.0) + g.weight
    whole = sum(totals.values())
    if not whole:
        raise RuntimeError(f"No cow skin within {radius} m of {tuple(center)}")
    return {name: weight / whole for name, weight in totals.items()}


def _skin_rigid(obj, weights):
    """Every vertex with the same bone `weights`, so the object moves in one piece, parented to CowRig with an
    Armature modifier. Replaces any vertex groups it had."""
    rig = bpy.data.objects["CowRig"]
    obj.vertex_groups.clear()
    every = list(range(len(obj.data.vertices)))
    for name, weight in weights.items():
        obj.vertex_groups.new(name=name).add(every, weight, "REPLACE")
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = obj.modifiers.get("Armature") or obj.modifiers.new("Armature", "ARMATURE")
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


def _new_mesh_object(coll, name, bm, swatch):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    coll.objects.link(obj)
    palette.apply_palette(obj, [swatch])
    return obj


def _tinfoil_hat(coll):
    rng = random.Random(TINFOIL_SEED)
    up = Matrix.Rotation(math.radians(TINFOIL_TILT_DEGREES), 3, "Y") @ Vector((0, 0, 1))
    bm = bmesh.new()
    # A cone, cut into rings so the crumple has vertices to push around; flat shading makes the facets read as foil.
    rings, segments = 5, 14
    verts = []
    for i in range(rings + 1):
        t = i / rings
        radius = TINFOIL_RADIUS * (1 - t) + 0.04 * t
        row = []
        for j in range(segments):
            a = 2 * math.pi * (j + 0.5 * (i % 2)) / segments
            dent = rng.uniform(-TINFOIL_CRUMPLE, TINFOIL_CRUMPLE) * (1 - 0.6 * t)
            row.append(bm.verts.new(((radius + dent) * math.cos(a), (radius + dent) * math.sin(a),
                                     TINFOIL_HEIGHT * t + rng.uniform(-0.03, 0.03))))
        verts.append(row)
    for i in range(rings):
        for j in range(segments):
            a, b = verts[i][j], verts[i][(j + 1) % segments]
            c, d = verts[i + 1][(j + 1) % segments], verts[i + 1][j]
            bm.faces.new((a, b, c, d))
    bm.faces.new(list(reversed(verts[0])))
    bm.faces.new(verts[-1])
    # Scrunched rim: a lumpy roll of foil round the bottom.
    rim = []
    for j in range(segments * 2):
        a = 2 * math.pi * j / (segments * 2)
        r = TINFOIL_RADIUS + 0.05 + rng.uniform(-0.03, 0.04)
        rim.append((a, r, rng.uniform(0.0, 0.08)))
    rim_rows = []
    for k, (dr, dz) in enumerate(((0.0, -0.04), (0.09, 0.03), (0.0, 0.1))):
        rim_rows.append([bm.verts.new(((r + dr) * math.cos(a), (r + dr) * math.sin(a), z + dz)) for a, r, z in rim])
    n = len(rim)
    for k in range(len(rim_rows) - 1):
        for j in range(n):
            bm.faces.new((rim_rows[k][j], rim_rows[k][(j + 1) % n], rim_rows[k + 1][(j + 1) % n], rim_rows[k + 1][j]))
    turn = up.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=HAT_BASE, verts=bm.verts)
    obj = _new_mesh_object(coll, "TinfoilHat", bm, "Lube_Cap")
    for poly in obj.data.polygons:
        poly.use_smooth = False
    return obj


def _cowboy_hat(coll):
    # Tipped back: rotate about X so the front (-Y) brim lifts.
    turn = Matrix.Rotation(math.radians(-COWBOY_TIP_BACK_DEGREES), 4, "X")
    bm = bmesh.new()
    segments = 24
    # Brim: rings from the crown out to the edge, the sides (|x|) curling up toward the edge.
    brim_rings = []
    for r in (COWBOY_CROWN_RADIUS[0], (COWBOY_CROWN_RADIUS[0] + COWBOY_BRIM_RADIUS) / 2, COWBOY_BRIM_RADIUS):
        t = (r - COWBOY_CROWN_RADIUS[0]) / (COWBOY_BRIM_RADIUS - COWBOY_CROWN_RADIUS[0])
        row = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            x, y = r * math.cos(a), r * 0.9 * math.sin(a)
            row.append(bm.verts.new((x, y, COWBOY_BRIM_CURL * (t ** 2) * math.cos(a) ** 2)))
        brim_rings.append(row)
    for i in range(len(brim_rings) - 1):
        for j in range(segments):
            bm.faces.new((brim_rings[i][j], brim_rings[i][(j + 1) % segments],
                          brim_rings[i + 1][(j + 1) % segments], brim_rings[i + 1][j]))
    # Crown: tapered sides, the top's middle pressed down in a front-to-back crease.
    r0, r1 = COWBOY_CROWN_RADIUS
    bottom = [bm.verts.new((r0 * math.cos(2 * math.pi * j / segments), r0 * 0.85 * math.sin(2 * math.pi * j / segments), 0))
              for j in range(segments)]
    top = []
    for j in range(segments):
        a = 2 * math.pi * j / segments
        top.append(bm.verts.new((r1 * math.cos(a), r1 * 0.85 * math.sin(a), COWBOY_CROWN_HEIGHT)))
    for j in range(segments):
        bm.faces.new((bottom[j], bottom[(j + 1) % segments], top[(j + 1) % segments], top[j]))
    ridge = [bm.verts.new((0, y, COWBOY_CROWN_HEIGHT - COWBOY_CREASE)) for y in (-r1 * 0.55, r1 * 0.55)]
    # Fan the top onto the two ridge points: the half toward -Y onto the front one, the rest onto the back.
    for j in range(segments):
        a, b = top[j], top[(j + 1) % segments]
        mid_y = (a.co.y + b.co.y) / 2
        bm.faces.new((a, b, ridge[0] if mid_y < 0 else ridge[1]))
    left = [j for j in range(segments) if top[j].co.x < 0 and abs(top[j].co.y) < 1e-4]
    right = [j for j in range(segments) if top[j].co.x > 0 and abs(top[j].co.y) < 1e-4]
    for j in left + right:
        bm.faces.new((top[j], ridge[1], ridge[0]) if top[j].co.x > 0 else (top[j], ridge[0], ridge[1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=COWBOY_BASE, verts=bm.verts)
    hat = _new_mesh_object(coll, "_crown", bm, "News_Counter")

    up = turn.to_3x3() @ Vector((0, 0, 1))
    band_bm = bmesh.new()
    bmesh.ops.create_cone(band_bm, cap_ends=False, segments=segments, radius1=r0 + 0.02,
                          radius2=r0 - (r0 - r1) * COWBOY_BAND_HEIGHT / COWBOY_CROWN_HEIGHT + 0.02,
                          depth=COWBOY_BAND_HEIGHT)
    bmesh.ops.scale(band_bm, vec=(1, 0.85, 1), verts=band_bm.verts)
    bmesh.ops.translate(band_bm, vec=(0, 0, COWBOY_BAND_HEIGHT / 2 + 0.01), verts=band_bm.verts)
    bmesh.ops.transform(band_bm, matrix=turn, verts=band_bm.verts)
    bmesh.ops.translate(band_bm, vec=COWBOY_BASE, verts=band_bm.verts)
    band = _new_mesh_object(coll, "_band", band_bm, "Sign_CowBlack")
    return join("CowboyHat", [hat, band])


def _bandana(coll, tree):
    rig = bpy.data.objects["CowRig"]
    neck = rig.data.bones["Neck"]
    head, tail = rig.matrix_world @ neck.head_local, rig.matrix_world @ neck.tail_local
    axis = (tail - head).normalized()
    center = head + (tail - head) * BANDANA_AT
    # Two directions across the neck: sideways (X) and the other perpendicular, "down" toward the throat.
    side = Vector((1, 0, 0))
    down = axis.cross(side).normalized()
    if down.z > 0:
        down = -down

    def surface(angle, along):
        d = side * math.sin(angle) + down * math.cos(angle)
        mirrored = d.x < 0
        c = center + axis * along
        if mirrored:
            d = Vector((-d.x, d.y, d.z))
            c = Vector((-c.x, c.y, c.z))
        hit, _n, _i, _dist = tree.ray_cast(c + d * 3.0, -d)
        p = (hit if hit is not None else c + d * 0.6) + d * BANDANA_STANDOFF
        return Vector((-p.x, p.y, p.z)) if mirrored else p

    bm = bmesh.new()
    angles = [2 * math.pi * j / BANDANA_RING for j in range(BANDANA_RING)]
    rows = [[bm.verts.new(surface(a, along)) for a in angles] for along in (-BANDANA_WIDTH / 2, BANDANA_WIDTH / 2)]
    for j in range(BANDANA_RING):
        k = (j + 1) % BANDANA_RING
        bm.faces.new((rows[0][j], rows[0][k], rows[1][k], rows[1][j]))
    # The flap: a triangle from the band's lower edge, hanging down at the throat.
    spread = math.radians(BANDANA_FLAP_SPREAD_DEGREES)
    corners = [surface(-spread, -BANDANA_WIDTH / 2), surface(0, -BANDANA_WIDTH / 2), surface(spread, -BANDANA_WIDTH / 2)]
    tip = corners[1] + Vector((0, -0.12, -BANDANA_FLAP_LENGTH))
    flap = [bm.verts.new(c + down * 0.02) for c in corners]
    tipv = bm.verts.new(tip)
    bm.faces.new((flap[0], flap[1], tipv))
    bm.faces.new((flap[1], flap[2], tipv))
    return _new_mesh_object(coll, "CowboyBandana", bm, "News_Red")


def santa_hat(coll, name, base, scale=1.0, flop=SANTA_FLOP, tilt=None, widen=1.0):
    """A Santa hat: the cone as rings around a bent middle line, so the tip flops over `flop`, then the fur roll
    and the pom-pom. Built at the cow's size (the SANTA_* constants) about its brim center, widened across by `widen`
    (height kept), scaled by `scale`, turned by `tilt` (a 3x3 rotation, or None) and moved to `base`. Also the
    players' hat (santa_hat.py)."""
    place = (Matrix.Translation(base) @ (tilt.to_4x4() if tilt is not None else Matrix()) @ Matrix.Scale(scale, 4)
             @ Matrix.Diagonal((widen, widen, 1.0, 1.0)))
    rng = random.Random(SANTA_SEED)
    up = Vector((0, 0, 1))
    flop = flop.normalized()
    hinge = up.cross(flop).normalized()
    step = SANTA_LENGTH / SANTA_RINGS
    bm = bmesh.new()
    point = Vector((0, 0, SANTA_BRIM_RADIUS * 0.6))
    rows = []
    for i in range(SANTA_RINGS + 1):
        t = i / SANTA_RINGS
        bend = max(0.0, (t - SANTA_BEND_FROM) / (1 - SANTA_BEND_FROM))
        turn = Matrix.Rotation(math.radians(SANTA_BEND_DEGREES) * bend * bend * (3 - 2 * bend), 3, hinge)
        direction = turn @ up
        if i:
            point = point + direction * step
        radius = SANTA_RADIUS * (1 - t) ** 0.85 + SANTA_TIP_RADIUS * t
        rows.append([bm.verts.new(point + turn @ Vector((radius * math.cos(a), radius * math.sin(a), 0)))
                     for a in (2 * math.pi * j / SANTA_SEGMENTS for j in range(SANTA_SEGMENTS))])
        tip, tip_direction = point, direction
    for i in range(SANTA_RINGS):
        for j in range(SANTA_SEGMENTS):
            k = (j + 1) % SANTA_SEGMENTS
            bm.faces.new((rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j]))
    bm.faces.new(list(reversed(rows[0])))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=place, verts=bm.verts)
    cone = _new_mesh_object(coll, "_cone", bm, "Santa_Red")

    # The fur roll: a torus round the brim, its tube lumpy so it reads as fur.
    bm = bmesh.new()
    segments, sides = 28, 8
    lumps = [rng.uniform(-SANTA_BRIM_LUMPS, SANTA_BRIM_LUMPS) for _ in range(segments)]
    ring_rows = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        minor = SANTA_BRIM_RADIUS + lumps[i]
        ring_rows.append([bm.verts.new(((SANTA_RADIUS + minor * 0.55 * math.cos(b)) * math.cos(a),
                                        (SANTA_RADIUS + minor * 0.55 * math.cos(b)) * math.sin(a),
                                        minor * math.sin(b) + SANTA_BRIM_RADIUS * 0.6))
                          for b in (2 * math.pi * j / sides for j in range(sides))])
    for i in range(segments):
        for j in range(sides):
            n, k = (i + 1) % segments, (j + 1) % sides
            bm.faces.new((ring_rows[i][j], ring_rows[n][j], ring_rows[n][k], ring_rows[i][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=place, verts=bm.verts)
    brim = _new_mesh_object(coll, "_brim", bm, "Santa_Fur")

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=SANTA_POMPOM_RADIUS)
    for v in bm.verts:
        v.co *= 1 + rng.uniform(-0.08, 0.08)
    bmesh.ops.translate(bm, vec=tip + tip_direction * SANTA_POMPOM_RADIUS * 0.5, verts=bm.verts)
    bmesh.ops.transform(bm, matrix=place, verts=bm.verts)
    pompom = _new_mesh_object(coll, "_pompom", bm, "Santa_Fur")
    for obj in (cone, brim, pompom):
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return join(name, [cone, brim, pompom])


def build_gentle_cow():
    coll = fresh_collection("Cow_Gentle")
    # Joining parts needs them in the view layer.
    _set_excluded(coll, False)
    coll.objects.link(bpy.data.objects["CowRig"])
    coll.objects.link(bpy.data.objects["Cow.001"])
    tree = _cow_surface()
    hat = _top_hat(coll)
    monocle = _monocle(coll, tree)
    # The hat follows the crown it sits on; the monocle stays on Head, with the eye it covers.
    _skin_rigid(hat, _scalp_weights(HAT_BASE, SCALP_RADIUS))
    _skin_to_head(monocle)
    # Excluded from the view layer like the other cow collections.
    _set_excluded(coll, True)
    return coll


def _variant(name, make):
    """A cow collection: the shared rig and body plus whatever `make(coll)` adds, excluded from the view layer."""
    coll = fresh_collection(name)
    _set_excluded(coll, False)
    coll.objects.link(bpy.data.objects["CowRig"])
    coll.objects.link(bpy.data.objects["Cow.001"])
    make(coll)
    _set_excluded(coll, True)
    return coll


def build_tinfoil_cow():
    def make(coll):
        _skin_rigid(_tinfoil_hat(coll), _scalp_weights(HAT_BASE, SCALP_RADIUS))

    return _variant("Cow_Tinfoil", make)


def build_cowboy_cow():
    def make(coll):
        # The crown's weights, not Head alone: on Head the hat slid over the crown as the head moved.
        _skin_rigid(_cowboy_hat(coll), _scalp_weights(COWBOY_BASE, SCALP_RADIUS))
        bandana = _bandana(coll, _cow_surface())
        _skin_to_cow(bandana)

    return _variant("Cow_Cowboy", make)


def build_christmas_cow():
    def make(coll):
        _skin_rigid(santa_hat(coll, "ChristmasHat", SANTA_BASE), _scalp_weights(SANTA_BASE, SCALP_RADIUS))

    return _variant("Cow_Christmas", make)


def build():
    return {name: [o.name for o in build_fn().objects]
            for name, build_fn in (("gentle", build_gentle_cow), ("tinfoil", build_tinfoil_cow),
                                   ("cowboy", build_cowboy_cow), ("christmas", build_christmas_cow))}
