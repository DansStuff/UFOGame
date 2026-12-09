"""
Builds the crash cutscene models in mcp_models.blend (src/crash/cutscene.ts plays them).

  Cow_Scientist  collection: links CowRig and Cow.001 like Cow_Bow, plus clean-room headgear skinned to the
                 head and neck: LabHood (white hood over cranium and neck, the ears poking out through it),
                 LabMask (blue mask over the muzzle), LabFilters (a gas-mask filter canister on each side of the
                 mask) and LabGoggles (round goggles over the eyes). Exported by dcl_export.py.
  Walk           action on CowRig: a one-second walk cycle (diagonal leg pairs, nodding head). It keys only
                 CowRig bones, so every cow variant exports it as a clip.
  Bunker         collection: the underground lab hidden inside the planet. Exported by export_models.py.
                 Its origin is the room's floor center. In scene axes (Blender X, Z, -Y): the operating table
                 stands at the origin with its long axis on Z, the patient's head toward -Z and feet toward +Z;
                 the door is in the +Z wall and a corridor runs on past it; a sealed holding cell for the
                 players' real avatars sits under the room's floor, out of every shot. Beside the door, three
                 unlabelled drums stand in a see-through puddle, with a yellow wet floor sign that says Slippery.
  BunkerProbe    collection: Bunker_ProbeCart, an alien probe on a narrow wheeled stand that the scientist cow
                 wheels in beside its head. Exported on its own by export_models.py
                 with its origin at the foot of its pole; shown in the .blend where the cow leaves it.

The numbers the scene code needs (table top height, lamp spots, cell center) are listed in
LAYOUT below and copied into src/crash/constants.ts; change both together.

No two boxes of the bunker overlap: walls stand between floor and ceiling, end walls fit between side walls, and
props sit against walls or each other rather than inside them, because overlapping coplanar faces flicker in the
Explorer (z-fighting). build_bunker() runs coplanar_overlaps() over the result and reports any that remain.

Usage inside Blender, with mcp_models.blend open:
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import crash_cutscene; crash_cutscene.build()
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector, kdtree

import palette

# Scene-axis layout, meters. Keep in step with src/crash/constants.ts.
LAYOUT = {
    "room_x": (-6.0, 6.0),
    "room_z": (-5.0, 6.5),
    "room_height": 4.5,
    "door_half_width": 1.6,
    "door_height": 3.2,
    "corridor_z": (6.5, 13.5),
    "corridor_half_width": 1.8,
    "corridor_height": 3.4,
    # Under the room's floor, so a player waiting there stands under the ship's center and does not steer it.
    "cell_x": (-1.5, 1.5),
    "cell_z": (-1.5, 1.5),
    "cell_floor": -3.8,
    "cell_height": 2.7,
    "table_top": 1.01,
    "table_half_width": 0.43,
    "table_half_length": 1.13,
    # (x, y, z) of each surgical lamp's glowing face.
    "lamps": ((0.4, 2.6, -0.05), (-0.6, 2.75, 0.9)),
    # (x, z) of the probe cart's pole where the cow leaves it, beside the foot of the table and the cow's head
    # (CUTSCENE_COW_END). Decentraland negates a model's glTF X, so the game places it at x -0.75
    # (CUTSCENE_PROBE_CART_END), on the left of the view from the table.
    "probe_cart": (0.75, 1.3),
    # Plastic strip curtain in the doorway: the rail's underside, and the strips' plane (mid-wall).
    "strips_top": 3.14,
    "strips_z": 6.65,
    # (x, z) of the three drums by the door, and their scale (the cargo barrel is 1); the puddle spreads around them.
    "barrels": ((4.234, 5.924), (5.366, 5.783), (4.8, 4.793)),
    "barrel_scale": 1.414,
    # (x, z) of the wet floor sign's foot, at the puddle's edge on the table's side; one face turns toward
    # CUTSCENE_TABLE_CAMERA (its X negated, as the game's axes are).
    "wet_sign": (3.4, 5.4),
    "wet_sign_faces": (-2.7, -2.6),
}

WALL = 0.3


def bl(x, y, z):
    """Scene axes (Y up, +Z forward) to Blender axes (Z up, -Y forward)."""
    return Vector((x, -z, y))


# MARK: Mesh helpers


def _new_object(name, bm, coll, swatch):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    coll.objects.link(obj)
    palette.apply_palette(obj, [swatch])
    return obj


def box(coll, name, center, size, swatch, rotation=None):
    """Axis-aligned box, scene-axis center and size (x, y, z), optional scene-axis Euler rotation in degrees."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    if rotation:
        rx, ry, rz = (math.radians(a) for a in rotation)
        m = Matrix.Rotation(-rz, 4, "Y") @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Rotation(rx, 4, "X")
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bmesh.ops.translate(bm, vec=bl(*center), verts=bm.verts)
    return _new_object(name, bm, coll, swatch)


def cylinder(coll, name, center, radius, height, swatch, axis="y", radius_top=None, segments=16, caps=True):
    """Cylinder (or cone with radius_top) along a scene axis, centered on `center`. caps=False leaves the ends open."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=segments, radius1=radius,
                          radius2=radius if radius_top is None else radius_top, depth=height)
    # create_cone runs along Blender Z, which is scene Y.
    if axis == "x":
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 4, "Y"))
    elif axis == "z":
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 4, "X"))
    bmesh.ops.translate(bm, vec=bl(*center), verts=bm.verts)
    return _new_object(name, bm, coll, swatch)


def oriented_cylinder(coll, name, center, axis, radius, length, swatch, segments=12):
    """Cylinder in Blender axes, centered on `center` with its length along `axis`."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=length)
    turn = Vector(axis).normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return _new_object(name, bm, coll, swatch)


def sphere(coll, name, center, radius, swatch, segments=16, rings=8):
    """UV sphere at a scene-axis center."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    bmesh.ops.translate(bm, vec=bl(*center), verts=bm.verts)
    return _new_object(name, bm, coll, swatch)


def tube(coll, name, points, radius, swatch, segments=12):
    """Capped tube swept through scene-axis points. `radius` is one number or one per point (a taper)."""
    radii = list(radius) if isinstance(radius, (list, tuple)) else [radius] * len(points)
    pts = [bl(*p) for p in points]
    bm = bmesh.new()
    rings = []
    normal = None
    for i, p in enumerate(pts):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == len(pts) - 1:
            t = pts[-1] - pts[-2]
        else:
            t = (pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()
        t.normalize()
        if normal is None:
            normal = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        else:
            # Carry the previous ring's frame along, so the tube does not twist.
            normal = (normal - t * normal.dot(t)).normalized()
        side = t.cross(normal)
        rings.append([bm.verts.new(p + (normal * math.cos(a) + side * math.sin(a)) * radii[i])
                      for a in (2 * math.pi * k / segments for k in range(segments))])
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segments):
            bm.faces.new((r0[k], r0[(k + 1) % segments], r1[(k + 1) % segments], r1[k]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _new_object(name, bm, coll, swatch)


def join(name, objs):
    """Joins objects into the first one (all share the Palette material) and renames it."""
    ctx = bpy.context
    for o in ctx.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    ctx.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = objs[0]
    obj.name = name
    obj.data.name = name
    return obj


def fresh_collection(name):
    coll = bpy.data.collections.get(name)
    if coll:
        for o in list(coll.objects):
            if o.name in ("CowRig", "Cow.001"):
                coll.objects.unlink(o)
            else:
                bpy.data.objects.remove(o, do_unlink=True)
    else:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


# MARK: Scientist cow


def _rest_cow_points():
    """The cow's evaluated vertices (mirror applied) in the rest pose, world space."""
    rig = bpy.data.objects["CowRig"]
    cow = bpy.data.objects["Cow.001"]
    saved = rig.data.pose_position
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = cow.evaluated_get(dg)
    me = ev.to_mesh()
    pts = [ev.matrix_world @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    rig.data.pose_position = saved
    bpy.context.view_layer.update()
    return pts


def _hull(coll, name, points, grow, swatch):
    """Convex hull of `points` pushed `grow` meters out from its center."""
    center = sum(points, Vector()) / len(points)
    bm = bmesh.new()
    for p in points:
        d = p - center
        bm.verts.new(p + d.normalized() * grow if d.length > 1e-6 else p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    coll.objects.link(obj)
    palette.apply_palette(obj, [swatch])
    return obj


def _skin_to_cow(obj):
    """Copies each vertex's bone weights from the nearest cow vertex, parents it to CowRig and adds the
    Armature modifier, the way CowBow is set up."""
    rig = bpy.data.objects["CowRig"]
    cow = bpy.data.objects["Cow.001"]
    names = [g.name for g in cow.vertex_groups]
    # Cow.001 holds the +X half (the Mirror modifier makes the rest), so look up |x| and swap .L/.R for -X.
    tree = kdtree.KDTree(len(cow.data.vertices))
    for v in cow.data.vertices:
        tree.insert(cow.matrix_world @ v.co, v.index)
    tree.balance()
    groups = {}
    for v in obj.data.vertices:
        p = obj.matrix_world @ v.co
        _, index, _ = tree.find(Vector((abs(p.x), p.y, p.z)))
        for g in cow.data.vertices[index].groups:
            if g.weight <= 0:
                continue
            name = names[g.group]
            if p.x < 0:
                name = name.replace(".L", ".TMP").replace(".R", ".L").replace(".TMP", ".R")
            groups.setdefault(name, []).append((v.index, g.weight))
    for name, members in groups.items():
        vg = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        for index, weight in members:
            vg.add([index], weight, "REPLACE")
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = rig


def _eye_center():
    """Center of the cow's +X eye (the AlienEye pupil faces), world space."""
    cow = bpy.data.objects["Cow.001"]
    u0, v0 = palette.swatch_uv("AlienEye")
    uv = cow.data.uv_layers.active.data
    pts = []
    for poly in cow.data.polygons:
        loop = poly.loop_indices[0]
        u, v = uv[loop].uv
        if abs(u - u0) < 0.01 and abs(v - v0) < 0.01:
            pts.append(cow.matrix_world @ poly.center)
    return sum(pts, Vector()) / len(pts) if pts else Vector((0.53, -3.75, 1.95))


def build_scientist_cow():
    coll = fresh_collection("Cow_Scientist")
    coll.objects.link(bpy.data.objects["CowRig"])
    coll.objects.link(bpy.data.objects["Cow.001"])
    pts = _rest_cow_points()

    # Hood: the whole head but the muzzle tip and the neck down toward the shoulders, as one boxy hull, so no
    # cow shows through. The ears are left out of the hull, so they poke out through its sides.
    # Blender -Y is the cow's front.
    def is_ear(p):
        return abs(p.x) > 0.56 and -3.3 < p.y < -2.95 and p.z > 1.95

    hood_pts = [p for p in pts if -4.25 < p.y < -2.2 and p.z > 0.85 and not is_ear(p)]
    hood = _hull(coll, "LabHood", hood_pts, 0.09, "A51_SignWhite")
    # Mask: the muzzle, standing proud of the hood so it reads as a separate piece.
    mask_pts = [p for p in pts if p.y < -3.95]
    mask = _hull(coll, "LabMask", mask_pts, 0.16, "Lab_MaskBlue")
    bpy.context.view_layer.update()

    # Goggles: a round dark lens in a grey rim over each eye, set on the hood surface.
    eye = _eye_center()
    dg = bpy.context.evaluated_depsgraph_get()
    parts = []
    for side in (1, -1):
        origin = Vector((side * 3.0, eye.y, eye.z))
        hit, location, _normal, _index, _obj, _m = bpy.context.scene.ray_cast(dg, origin, Vector((-side, 0, 0)))
        x = location.x if hit and _obj == hood else side * (abs(eye.x) + 0.1)
        rim = cylinder(coll, "_rim", (x + side * 0.03, eye.z, -eye.y), 0.25, 0.1, "Sign_Post", axis="x", segments=12)
        lens = cylinder(coll, "_lens", (x + side * 0.07, eye.z, -eye.y), 0.19, 0.06, "AlienEye", axis="x", segments=12)
        parts += [rim, lens]
    goggles = join("LabGoggles", parts)

    # Gas-mask filters: a dark canister with a yellow band and cap on each side of the mask, angled out and
    # down, its inner end on the mask's surface.
    filters = []
    for side in (1, -1):
        axis = Vector((side * 0.85, -0.25, -0.45)).normalized()
        aim = Vector((side * 0.2, -4.25, 1.05))
        hit, location, _n, _i = mask.ray_cast(aim + axis * 2.0, -axis)
        base = location if hit else aim + axis * 0.3
        body = 0.32
        filters.append(oriented_cylinder(coll, "_neck", base + axis * 0.05, axis, 0.1, 0.14, "Sign_Post"))
        filters.append(oriented_cylinder(coll, "_can", base + axis * (0.1 + body / 2), axis, 0.19, body, "Sign_Post"))
        filters.append(oriented_cylinder(coll, "_band", base + axis * (0.1 + body * 0.55), axis, 0.2, 0.07, "A51_StripeYellow"))
        filters.append(oriented_cylinder(coll, "_cap", base + axis * (0.12 + body), axis, 0.15, 0.05, "Lube_Cap"))
    lab_filters = join("LabFilters", filters)

    for obj in (hood, mask, goggles, lab_filters):
        bpy.context.view_layer.objects.active = obj
        for o in bpy.context.view_layer.objects:
            o.select_set(o == obj)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        _skin_to_cow(obj)
    return coll


# MARK: Walk cycle


def build_walk():
    """One-second walk: diagonal leg pairs swing 22 degrees, the neck nods twice."""
    rig = bpy.data.objects["CowRig"]
    old = bpy.data.actions.get("Walk")
    if old:
        bpy.data.actions.remove(old)
    if rig.animation_data is None:
        rig.animation_data_create()
    saved = rig.animation_data.action
    action = bpy.data.actions.new("Walk")
    rig.animation_data.action = action
    swing = math.radians(22)
    nod = math.radians(5)
    legs = {"FrontLeg.L": 0.0, "BackLeg.R": 0.0, "FrontLeg.R": 0.5, "BackLeg.L": 0.5}
    frames = 24
    for frame in range(0, frames + 1, 3):
        t = frame / frames
        for bone, phase in legs.items():
            pb = rig.pose.bones[bone]
            pb.rotation_quaternion = Matrix.Rotation(swing * math.sin(2 * math.pi * (t + phase)), 4, "X").to_quaternion()
            pb.keyframe_insert("rotation_quaternion", frame=frame)
        neck = rig.pose.bones["Neck"]
        neck.rotation_quaternion = Matrix.Rotation(nod * math.sin(4 * math.pi * t), 4, "X").to_quaternion()
        neck.keyframe_insert("rotation_quaternion", frame=frame)
    action.use_frame_range = True
    action.frame_start, action.frame_end = 0, frames
    action.use_fake_user = True
    rig.animation_data.action = saved
    for pb in rig.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
    return action


# MARK: Bunker


def _shell(coll, prefix, x0, x1, z0, z1, height, wall_swatch, floor_swatch, ceiling_swatch, near=None, far=None,
           base=0.0):
    """Floor, ceiling and walls around an interior box whose floor is at height `base`, as boxes that touch but
    never overlap: floor and ceiling span the whole footprint, the side (X) walls stand between them, and the end
    (Z) walls fit between the side walls. `near` and `far` are the -Z and +Z end walls: None for solid,
    (half_width, height) to cut a centered door, or "open" for no wall, where another shell's wall closes the end."""
    cx = (x0 + x1) / 2
    za = z0 if near == "open" else z0 - WALL
    zb = z1 if far == "open" else z1 + WALL
    cz, d = (za + zb) / 2, zb - za
    w = x1 - x0 + 2 * WALL
    parts = [
        box(coll, "_f", (cx, -WALL / 2, cz), (w, WALL, d), floor_swatch),
        box(coll, "_c", (cx, height + WALL / 2, cz), (w, WALL, d), ceiling_swatch),
        box(coll, "_w", (x0 - WALL / 2, height / 2, cz), (WALL, height, d), wall_swatch),
        box(coll, "_w", (x1 + WALL / 2, height / 2, cz), (WALL, height, d), wall_swatch),
    ]
    for end, z in ((near, z0 - WALL / 2), (far, z1 + WALL / 2)):
        if end == "open":
            continue
        if end is None:
            parts.append(box(coll, "_w", (cx, height / 2, z), (x1 - x0, height, WALL), wall_swatch))
            continue
        half, door_h = end
        side_w = (x1 - x0) / 2 - half
        parts.append(box(coll, "_w", (cx - half - side_w / 2, height / 2, z), (side_w, height, WALL), wall_swatch))
        parts.append(box(coll, "_w", (cx + half + side_w / 2, height / 2, z), (side_w, height, WALL), wall_swatch))
        parts.append(box(coll, "_w", (cx, (door_h + height) / 2, z), (2 * half, height - door_h, WALL), wall_swatch))
    for part in parts:
        part.location.z += base
    return join(prefix, parts)


def _room(coll):
    L = LAYOUT
    x0, x1 = L["room_x"]
    z0, z1 = L["room_z"]
    h = L["room_height"]
    hw, dh = L["door_half_width"], L["door_height"]
    shell = _shell(coll, "Bunker_Room", x0, x1, z0, z1, h, "A51_Concrete", "A51_SteelDark", "A51_HangarMetal",
                   far=(hw, dh))
    parts = [shell]
    # Olive dado along the lower walls, a hand's width proud. The side walls' runs go corner to corner; the end
    # walls' runs fit between them, and by the door stop at the door frame.
    dado = 0.06
    for (cx, cz, sx, sz) in [(x0 + dado / 2, (z0 + z1) / 2, dado, z1 - z0), (x1 - dado / 2, (z0 + z1) / 2, dado, z1 - z0),
                             ((x0 + x1) / 2, z0 + dado / 2, x1 - x0 - 2 * dado, dado)]:
        parts.append(box(coll, "_dado", (cx, 0.6, cz), (sx, 1.2, sz), "A51_OliveDrab"))
    frame_w = 0.16
    for side in (-1, 1):
        w = x1 - dado - hw - frame_w
        parts.append(box(coll, "_dado", (side * (hw + frame_w + w / 2), 0.6, z1 - dado / 2), (w, 1.2, dado), "A51_OliveDrab"))
    # Hazard frame around the table on the floor: the long sides run the full length, the ends fit between them.
    for (cx, cz, sx, sz) in [(0, -2.0, 3.0, 0.2), (0, 2.0, 3.0, 0.2), (-1.6, 0, 0.2, 4.2), (1.6, 0, 0.2, 4.2)]:
        stripe = box(coll, "_stripe", (cx, 0.006, cz), (sx, 0.012, sz), "A51_StripeYellow")
        # Its underside is never seen, and would share the floor's plane with the feet of stands placed on it.
        bm = bmesh.new()
        bm.from_mesh(stripe.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES_ONLY")
        bm.to_mesh(stripe.data)
        bm.free()
        parts.append(stripe)
    # Door frame, standing against the wall's room face.
    for side in (-1, 1):
        parts.append(box(coll, "_frame", (side * (hw + frame_w / 2), dh / 2, z1 - 0.06), (frame_w, dh, 0.12), "A51_StripeYellow"))
    parts.append(box(coll, "_frame", (0, dh + 0.08, z1 - 0.06), (2 * (hw + frame_w), 0.16, 0.12), "A51_StripeYellow"))
    # Ceiling light panels and pipes.
    for x in (-3.5, 3.5):
        parts.append(box(coll, "_panel", (x, h - 0.04, 0.75), (0.5, 0.08, 7.0), "Lab_LampGlow"))
    for x in (x0 + 0.3, x1 - 0.3):
        parts.append(cylinder(coll, "_pipe", (x, h - 0.4, (z0 + z1) / 2), 0.12, z1 - z0, "A51_Steel", axis="z", segments=10))
    parts.append(cylinder(coll, "_pipe", (x1 - 0.3, h / 2, z0 + 0.3), 0.1, h, "A51_Steel", segments=10))
    room = join("Bunker_Room", parts)

    # Corridor past the door. Open at its room end: it butts against the room's door wall, which closes it.
    c0, c1 = L["corridor_z"]
    cw = L["corridor_half_width"]
    corridor = _shell(coll, "Bunker_Corridor", -cw, cw, c0 + WALL, c1, L["corridor_height"],
                      "A51_Concrete", "A51_SteelDark", "A51_HangarMetal", near="open")
    strip = box(coll, "_strip", (0, L["corridor_height"] - 0.04, (c0 + c1) / 2), (0.3, 0.08, c1 - c0 - 1), "Lab_LampGlow")
    join("Bunker_Corridor", [corridor, strip])

    # Holding cell under the floor: sealed, unlit, never in shot.
    _shell(coll, "Bunker_Cell", *L["cell_x"], *L["cell_z"], L["cell_height"], "A51_Concrete", "A51_SteelDark", "A51_HangarMetal",
           base=L["cell_floor"])
    return room


def _table(coll):
    L = LAYOUT
    top = L["table_top"]
    hw, hl = L["table_half_width"], L["table_half_length"]
    parts = [
        cylinder(coll, "_base", (0, 0.03, 0), 0.5, 0.06, "A51_SteelDark"),
        cylinder(coll, "_pedestal", (0, 0.47, 0), 0.16, 0.82, "A51_Steel"),
        box(coll, "_frame", (0, top - 0.09, 0), (2 * hw + 0.1, 0.1, 2 * hl + 0.1), "Sign_Trim"),
        box(coll, "_pad", (0, top - 0.03, 0), (2 * hw, 0.06, 2 * hl), "Sign_Panel"),
        box(coll, "_headrest", (0, top + 0.03, -hl + 0.2), (0.4, 0.06, 0.3), "Sign_Panel"),
    ]
    return join("Bunker_Table", parts)


def _lamp(coll, x, y, z, arm_x):
    """Surgical lamp: a dish with a glowing face at (x, y, z), hung from the ceiling by an elbowed arm.

    The camera sees these up close, so they get more sides than the other props.
    """
    h = LAYOUT["room_height"]
    elbow = y + 0.95
    # The dish and cap share a rim ring: weld them into one shell.
    shade = join("_shade", [
        cylinder(coll, "_dish", (x, y + 0.08, z), 0.44, 0.14, "Sign_Trim", segments=40),
        cylinder(coll, "_cap", (x, y + 0.25, z), 0.44, 0.2, "Sign_Trim", radius_top=0.1, segments=40),
    ])
    bm = bmesh.new()
    bm.from_mesh(shade.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(shade.data)
    bm.free()
    return [
        cylinder(coll, "_glow", (x, y, z), 0.36, 0.02, "Lab_LampGlow", segments=40),
        shade,
        cylinder(coll, "_handle", (x, y - 0.06, z), 0.04, 0.12, "A51_Steel", segments=16),
        cylinder(coll, "_rod", (x, (y + 0.35 + elbow) / 2, z), 0.04, elbow - y - 0.35, "A51_Steel", segments=16),
        cylinder(coll, "_rod", ((x + arm_x) / 2, elbow, z), 0.045, abs(arm_x - x), "A51_Steel", axis="x", segments=16),
        # Up into the ceiling mount, not through it to the ceiling.
        cylinder(coll, "_rod", (arm_x, (elbow + h - 0.1) / 2, z), 0.05, h - 0.1 - elbow, "A51_Steel", segments=16),
        box(coll, "_knuckle", (x, elbow, z), (0.12, 0.12, 0.12), "A51_SteelDark"),
        box(coll, "_knuckle", (arm_x, elbow, z), (0.12, 0.12, 0.12), "A51_SteelDark"),
        cylinder(coll, "_mount", (arm_x, h - 0.05, z), 0.16, 0.1, "A51_SteelDark", segments=24),
    ]


def _props(coll):
    L = LAYOUT
    parts = []
    (ax, ay, az), (bx, by, bz) = L["lamps"]
    parts += _lamp(coll, ax, ay, az, ax + 0.9)
    parts += _lamp(coll, bx, by, bz, bx - 0.9)

    # Instrument cart beside the table.
    cx, cz = 1.45, -0.5
    for dx in (-0.3, 0.3):
        for dz in (-0.2, 0.2):
            parts.append(cylinder(coll, "_leg", (cx + dx, 0.47, cz + dz), 0.025, 0.94, "A51_Steel", segments=6))
    parts.append(box(coll, "_tray", (cx, 0.95, cz), (0.72, 0.04, 0.5), "Sign_Trim"))
    parts.append(box(coll, "_shelf", (cx, 0.3, cz), (0.72, 0.03, 0.5), "Sign_Trim"))
    parts.append(box(coll, "_scalpel", (cx - 0.15, 0.98, cz - 0.1), (0.03, 0.015, 0.22), "Lube_Cap"))
    parts.append(box(coll, "_forceps", (cx, 0.98, cz - 0.1), (0.04, 0.015, 0.24), "Lube_Cap"))
    parts.append(cylinder(coll, "_syringe", (cx + 0.18, 0.99, cz), 0.025, 0.26, "A51_SignWhite", axis="z", segments=8))
    parts.append(cylinder(coll, "_probe", (cx + 0.05, 1.0, cz + 0.12), 0.035, 0.36, "A51_Steel", axis="x", segments=8))
    parts.append(cylinder(coll, "_probeTip", (cx + 0.25, 1.0, cz + 0.12), 0.05, 0.08, "A51_NeonGreen", axis="x", segments=8))

    # Heart monitor on a pole, screen toward the table.
    mx, mz = -1.5, -1.1
    parts.append(cylinder(coll, "_pole", (mx, 0.83, mz), 0.04, 1.54, "A51_Steel", segments=8))
    parts.append(cylinder(coll, "_foot", (mx, 0.03, mz), 0.3, 0.06, "A51_SteelDark", segments=12))
    parts.append(box(coll, "_monitor", (mx, 1.75, mz), (0.1, 0.48, 0.62), "A51_SteelDark", rotation=(0, -25, 0)))
    parts.append(box(coll, "_screen", (mx + 0.055, 1.75, mz + 0.025), (0.01, 0.38, 0.52), "A51_NeonGreen", rotation=(0, -25, 0)))

    # IV stand with a bag.
    ix, iz = -0.85, -1.75
    parts.append(cylinder(coll, "_iv", (ix, 1.03, iz), 0.02, 1.94, "A51_Steel", segments=6))
    parts.append(cylinder(coll, "_ivFoot", (ix, 0.03, iz), 0.25, 0.06, "A51_SteelDark", segments=10))
    parts.append(box(coll, "_ivBar", (ix, 1.98, iz), (0.4, 0.025, 0.025), "A51_Steel"))
    parts.append(box(coll, "_bag", (ix + 0.15, 1.75, iz), (0.16, 0.3, 0.06), "Lab_MaskBlue"))

    # Cabinets and counter along the back (-Z) wall.
    z0 = L["room_z"][0]
    for x in (-3.6, -1.2, 1.2, 3.6):
        parts.append(box(coll, "_cabinet", (x, 2.6, z0 + 0.25), (2.2, 1.0, 0.5), "A51_HangarMetal"))
        parts.append(box(coll, "_handle", (x, 2.25, z0 + 0.52), (0.4, 0.04, 0.04), "A51_SteelDark"))
    # In front of the back wall's dado (6 cm deep), not through it.
    parts.append(box(coll, "_counter", (0, 0.45, z0 + 0.38), (9.6, 0.9, 0.64), "A51_HangarMetal"))
    parts.append(box(coll, "_countertop", (0, 0.925, z0 + 0.4), (9.7, 0.05, 0.68), "A51_Steel"))

    # Control desk and wall screen on the +X wall, lights blinking red, green and amber.
    x1 = L["room_x"][1]
    parts.append(box(coll, "_desk", (x1 - 0.48, 0.5, 0.5), (0.84, 1.0, 3.4), "A51_SteelDark"))
    # Overhangs the desk's ends by 2 cm, so their end faces do not share a plane.
    parts.append(box(coll, "_deskTop", (x1 - 0.5, 1.05, 0.5), (0.9, 0.1, 3.44), "A51_HangarMetal", rotation=(0, 0, 15)))
    colors = ["A51_Beacon", "A51_NeonGreen", "Sign_RimLights"]
    for i in range(12):
        z = -0.9 + (i % 6) * 0.55
        x = x1 - 0.65 + (i // 6) * 0.3
        parts.append(box(coll, "_button", (x, 1.12 + (i // 6) * 0.08, z), (0.1, 0.05, 0.1), colors[i % 3]))
    parts.append(box(coll, "_wallScreen", (x1 - 0.05, 2.6, 0.5), (0.1, 1.3, 2.6), "A51_SteelDark"))
    parts.append(box(coll, "_wallScreenGlow", (x1 - 0.11, 2.6, 0.5), (0.02, 1.1, 2.4), "Sign_DomeGlow"))

    # Specimen tanks along the -X wall: steel ends, see-through glowing green glass (its own object, since
    # it uses Palette_Transparent).
    x0 = L["room_x"][0]
    glass = []
    for z in (-3.2, -1.4, 0.4, 2.2):
        parts.append(cylinder(coll, "_tankBase", (x0 + 0.6, 0.15, z), 0.45, 0.3, "A51_SteelDark", segments=14))
        # Open-ended: the see-through glass would show its ends flickering against the base and cap they sit on.
        glass.append(cylinder(coll, "_tank", (x0 + 0.6, 1.2, z), 0.38, 1.8, "A51_NeonGreen", segments=14, caps=False))
        parts.append(cylinder(coll, "_tankCap", (x0 + 0.6, 2.2, z), 0.45, 0.2, "Sign_Trim", segments=14))
    tanks = join("Bunker_TankGlass", glass)
    tanks.data.materials.clear()
    tanks.data.materials.append(bpy.data.materials["Palette_Transparent"])
    return join("Bunker_Props", parts)


def _unlabelled_barrel(barrel):
    """A copy of the lube barrel's mesh without its LUBE lettering (the faces painted Lube_Text): the blank label
    band stays. The cargo barrel keeps its own mesh, lettering and all."""
    name = "Bunker_Barrel"
    old = bpy.data.meshes.get(name)
    if old and not old.users:
        bpy.data.meshes.remove(old)
    me = barrel.data.copy()
    me.name = name
    u0, v0 = palette.swatch_uv("Lube_Text")
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active

    def is_text(face):
        u = sum(l[uv].uv.x for l in face.loops) / len(face.loops)
        v = sum(l[uv].uv.y for l in face.loops) / len(face.loops)
        return abs(u - u0) < 0.5 / palette.COLS and abs(v - v0) < 0.5 / palette.ROWS

    bmesh.ops.delete(bm, geom=[f for f in bm.faces if is_text(f)], context="FACES")
    bm.to_mesh(me)
    bm.free()
    return me


def _puddle(coll):
    """A see-through puddle around the drums: one wobbly flat shape a few millimeters off the floor, kept off the
    walls' dado. Palette_Transparent with the shiny Lube_Cap swatch, so it reads as wet."""
    L = LAYOUT
    xs = [x for x, _ in L["barrels"]]
    zs = [z for _, z in L["barrels"]]
    cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
    x_max, z_max = L["room_x"][1] - 0.08, L["room_z"][1] - 0.08
    bm = bmesh.new()
    ring = []
    for k in range(48):
        a = 2 * math.pi * k / 48
        r = 1.55 + 0.22 * math.sin(3 * a + 0.7) + 0.12 * math.sin(5 * a + 2.1) + 0.06 * math.sin(9 * a)
        ring.append(bm.verts.new(bl(min(cx + r * math.cos(a), x_max), 0.004, min(cz + r * math.sin(a), z_max))))
    face = bm.faces.new(ring)
    face.normal_update()
    if face.normal.z < 0:
        face.normal_flip()
    obj = _new_object("Bunker_Puddle", bm, coll, "Lube_Cap")
    obj.data.materials.clear()
    obj.data.materials.append(bpy.data.materials["Palette_Transparent"])
    return obj


def _wet_sign(coll):
    """A yellow A-frame wet floor sign by the puddle. Its two panels lean together into a hinge; each carries a
    face that says Slippery (Bunker_WetSign, its own textured material), one turned toward the table shot."""
    L = LAYOUT
    sx, sz = L["wet_sign"]
    width, length, thick, lean = 0.5, 0.95, 0.02, math.radians(13)
    height, spread = length * math.cos(lean), length * math.sin(lean)
    deg = math.degrees(lean)
    parts = [
        box(coll, "_panel", (0, height / 2, -spread / 2), (width, length, thick), "A51_StripeYellow", rotation=(deg, 0, 0)),
        box(coll, "_panel", (0, height / 2, spread / 2), (width, length, thick), "A51_StripeYellow", rotation=(-deg, 0, 0)),
        cylinder(coll, "_hinge", (0, height - 0.01, 0), 0.03, width + 0.04, "A51_StripeYellow", axis="x", segments=10),
    ]
    body = join("Bunker_WetSignBody", parts)

    # Faces, 2 mm off each panel's outer side, inset so the yellow shows round them; their 1:2 matches the texture.
    face_w, face_h = 0.44, 0.88
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for side in (-1, 1):
        up = Vector((0, math.cos(lean), -side * math.sin(lean)))
        out = Vector((0, math.sin(lean), side * math.cos(lean)))
        center = Vector((0, height / 2, side * spread / 2)) + out * (thick / 2 + 0.002)
        # Seen from outside, scene +X is on the left from the -Z side and on the right from the +Z side.
        left = Vector((1, 0, 0)) if side < 0 else Vector((-1, 0, 0))
        corners = [center + left * face_w / 2 - up * face_h / 2, center - left * face_w / 2 - up * face_h / 2,
                   center - left * face_w / 2 + up * face_h / 2, center + left * face_w / 2 + up * face_h / 2]
        f = bm.faces.new([bm.verts.new(bl(*c)) for c in corners])
        for loop, coord in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            loop[uv].uv = coord
        f.normal_update()
        if f.normal.dot(bl(*out)) < 0:
            f.normal_flip()
    me = bpy.data.meshes.new("Bunker_WetSign")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(_sign_material("Bunker_WetSign", bake_wet_sign()))
    faces = bpy.data.objects.new("Bunker_WetSign", me)
    coll.objects.link(faces)

    # Turn the -Z face toward the table shot, then stand the sign at its spot.
    tx, tz = L["wet_sign_faces"]
    to_cam = bl(tx - sx, 0, tz - sz)
    turn = Matrix.Translation(bl(sx, 0, sz)) @ Matrix.Rotation(math.atan2(-to_cam.x, to_cam.y), 4, "Z")
    for o in (body, faces):
        o.data.transform(turn)
    return faces


def _reused(coll):
    """Linked copies of existing models: a corn cob floating in a specimen tank, and the lube barrel without its
    lettering as three drums by the door."""
    x0 = LAYOUT["room_x"][0]
    out = []
    cob = bpy.data.objects.get("CornCob")
    if cob:
        o = bpy.data.objects.new("Bunker_TankCob", cob.data)
        # The cob's long axis is its local X; stood upright, about 0.75 m tall inside the 1.8 m tank.
        o.location = bl(x0 + 0.6, 1.2, 0.4)
        o.rotation_euler = (0, math.radians(80), math.radians(30))
        o.scale = (0.5, 0.5, 0.5)
        coll.objects.link(o)
        out.append(o)
    barrel = bpy.data.objects.get("LubeBarrel")
    if barrel:
        me = _unlabelled_barrel(barrel)
        for i, (x, z) in enumerate(LAYOUT["barrels"]):
            o = bpy.data.objects.new(f"Bunker_Barrel{i}", me)
            o.location = bl(x, 0, z)
            o.rotation_euler = (0, 0, i * 0.9)
            o.scale = (LAYOUT["barrel_scale"],) * 3
            coll.objects.link(o)
            out.append(o)
    return out


def _probe_cart(coll):
    """The alien probe on its wheeled stand, built around the foot of its pole (scene axes)."""
    parts = []
    # Five legs on casters; the wheels roll along Z, the way the cow wheels it in.
    parts.append(cylinder(coll, "_hub", (0, 0.1, 0), 0.07, 0.08, "A51_SteelDark", segments=24))
    for i in range(5):
        a = 2 * math.pi * i / 5 + math.pi / 5
        dx, dz = math.sin(a), math.cos(a)
        end = (0.3 * dx, 0.075, 0.3 * dz)
        parts.append(tube(coll, "_leg", [(0.04 * dx, 0.1, 0.04 * dz), end], 0.018, "Sign_SaucerMetal", segments=12))
        parts.append(box(coll, "_fork", (end[0], 0.06, end[2]), (0.045, 0.04, 0.04), "A51_SteelDark"))
        parts.append(cylinder(coll, "_wheel", (end[0], 0.035, end[2]), 0.035, 0.025, "A51_TextBlack", axis="x", segments=16))

    # The narrow stand, a collar, and a readout facing the table's head end (-Z), where the patient looks from.
    parts.append(cylinder(coll, "_pole", (0, 0.88, 0), 0.022, 1.56, "Lube_Cap", segments=16))
    parts.append(cylinder(coll, "_collar", (0, 0.62, 0), 0.034, 0.05, "A51_SteelDark", segments=16))
    parts.append(box(coll, "_bracket", (0, 1.3, -0.035), (0.04, 0.04, 0.04), "A51_SteelDark"))
    parts.append(box(coll, "_readout", (0, 1.3, -0.07), (0.2, 0.14, 0.04), "A51_SteelDark"))
    parts.append(box(coll, "_readoutGlow", (0, 1.3, -0.091), (0.17, 0.11, 0.004), "A51_NeonGreen"))
    # Cable from the readout looping down to the collar.
    parts.append(tube(coll, "_cable", [(-0.03, 1.24, -0.07), (-0.1, 1.1, -0.1), (-0.13, 0.9, -0.08),
                                       (-0.09, 0.72, -0.03), (-0.03, 0.64, 0)], 0.01, "A51_TextBlack", segments=8))

    # The head: a little upturned saucer with a glowing dome, rim lights and a red beacon.
    parts.append(cylinder(coll, "_neck", (0, 1.63, 0), 0.04, 0.06, "A51_SteelDark", segments=24))
    parts.append(cylinder(coll, "_belly", (0, 1.7, 0), 0.07, 0.1, "Sign_SaucerMetal", radius_top=0.22, segments=32))
    parts.append(cylinder(coll, "_rim", (0, 1.765, 0), 0.235, 0.03, "Lube_Cap", segments=32))
    for i in range(12):
        a = 2 * math.pi * i / 12
        parts.append(sphere(coll, "_rimLight", (0.235 * math.sin(a), 1.765, 0.235 * math.cos(a)), 0.016,
                            "A51_NeonGreen", segments=8, rings=4))
    parts.append(sphere(coll, "_dome", (0, 1.79, 0), 0.14, "Sign_DomeGlow", segments=32, rings=16))
    parts.append(cylinder(coll, "_antenna", (0, 1.95, 0), 0.012, 0.06, "Lube_Cap", segments=12))
    parts.append(sphere(coll, "_beacon", (0, 1.99, 0), 0.024, "A51_NeonRed", segments=12, rings=6))

    # Jointed arm out of the head toward the table (-X, the cart standing at +X), ending in the probe: a tapering
    # chrome needle with glowing rings, its green tip aimed down at the patient.
    elbow = (-0.12, 1.76, -0.3)
    parts.append(tube(coll, "_arm", [(-0.03, 1.75, -0.08), elbow], 0.022, "Lube_Cap", segments=16))
    parts.append(sphere(coll, "_elbow", elbow, 0.036, "A51_SteelDark", segments=16, rings=8))
    parts.append(tube(coll, "_arm", [elbow, (-0.2, 1.6, -0.46)], 0.02, "Lube_Cap", segments=16))
    base, tip = Vector((-0.19, 1.61, -0.45)), Vector((-0.36, 1.38, -0.73))
    along = lambda f: tuple(base + (tip - base) * f)
    parts.append(tube(coll, "_probeHousing", [along(0), along(0.2)], 0.045, "A51_SteelDark", segments=24))
    taper = [0.03, 0.022, 0.014, 0.008, 0.004]
    parts.append(tube(coll, "_needle", [along(0.2 + 0.2 * k) for k in range(5)], taper, "Lube_Cap", segments=24))
    for f, r in ((0.35, 0.03), (0.55, 0.022), (0.75, 0.015)):
        parts.append(tube(coll, "_glowRing", [along(f - 0.012), along(f + 0.012)], r, "A51_NeonGreen", segments=24))
    parts.append(sphere(coll, "_tip", along(1.0), 0.011, "A51_NeonGreen", segments=12, rings=6))

    cart = join("Bunker_ProbeCart", parts)
    for poly in cart.data.polygons:
        poly.use_smooth = True
    cart.data.set_sharp_from_angle(angle=math.radians(40))
    # Shown in the .blend where it ends up, beside the foot of the table; the export moves it back to the origin.
    x, z = LAYOUT["probe_cart"]
    cart.location = bl(x, 0, z)
    return cart


def build_probe_cart():
    """BunkerProbe collection: the probe cart the scientist cow wheels in (exported on its own; the game moves it)."""
    coll = fresh_collection("BunkerProbe")
    _probe_cart(coll)
    return coll


DOOR_SIGN_TEXTURE = "//textures/bunker_door_sign.png"
WET_SIGN_TEXTURE = "//textures/bunker_wet_sign.png"
BAKE_SCENE = "_BunkerSignBake"
# Linear colors of the palette swatches A51_SignWhite, A51_SignRed, A51_StripeYellow and A51_TextBlack.
SIGN_WHITE = (0.93, 0.93, 0.9)
SIGN_RED = (0.75, 0.06, 0.05)
SIGN_YELLOW = (0.95, 0.7, 0.05)
SIGN_BLACK = (0.03, 0.03, 0.03)


def _bake_flat(path, w, h, resolution, draw):
    """Renders a flat sign face to `path`: `draw(rect, text)` lays it out in a temporary scene, w x h units with the
    origin at the bottom left, and it is rendered flat with Workbench like a51_sign_text.py. rect(x0, y0, x1, y1, rgb,
    z) adds a rectangle; text(body, size, rgb, max_width, center, spacing, offset) adds centered text, scaled down to
    max_width if wider. The scene is deleted afterwards so it never reaches a glTF export."""
    old = bpy.data.scenes.get(BAKE_SCENE)
    if old:
        bpy.data.scenes.remove(old)
    scn = bpy.data.scenes.new(BAKE_SCENE)
    mats = {}
    texts = []

    def mat(rgb):
        if rgb not in mats:
            m = bpy.data.materials.new("_sign_bake")
            m.diffuse_color = (*rgb, 1)
            mats[rgb] = m
        return mats[rgb]

    def rect(x0, y0, x1, y1, rgb, z):
        me = bpy.data.meshes.new("_sign_bake")
        me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
        me.materials.append(mat(rgb))
        scn.collection.objects.link(bpy.data.objects.new("_sign_bake", me))

    def text(body, size, rgb, max_width, center, spacing=1.0, offset=0.0):
        cu = bpy.data.curves.new("_sign_bake", "FONT")
        cu.body, cu.size, cu.offset = body, size, offset
        cu.space_character = spacing
        cu.align_x = cu.align_y = "CENTER"
        cu.materials.append(mat(rgb))
        obj = bpy.data.objects.new("_sign_bake", cu)
        obj.location = (*center, 0.02)
        scn.collection.objects.link(obj)
        texts.append((obj, max_width))

    draw(rect, text)

    cam_data = bpy.data.cameras.new("_sign_bake")
    cam_data.type, cam_data.ortho_scale = "ORTHO", max(w, h)
    cam = bpy.data.objects.new("_sign_bake", cam_data)
    cam.location = (w / 2, h / 2, 10)
    scn.collection.objects.link(cam)
    scn.camera = cam
    scn.render.engine = "BLENDER_WORKBENCH"
    sh = scn.display.shading
    sh.light, sh.color_type = "FLAT", "MATERIAL"
    sh.show_shadows = sh.show_cavity = sh.show_object_outline = False
    scn.display.render_aa = "32"
    scn.view_settings.view_transform, scn.view_settings.look = "Standard", "None"
    scn.render.resolution_x, scn.render.resolution_y = resolution
    scn.render.resolution_percentage = 100
    scn.render.dither_intensity = 0
    scn.render.image_settings.file_format, scn.render.image_settings.color_mode = "PNG", "RGB"
    scn.render.filepath = bpy.path.abspath(path)
    try:
        with bpy.context.temp_override(scene=scn):
            dg = scn.view_layers[0].depsgraph
            dg.update()
            for obj, max_width in texts:
                width = obj.evaluated_get(dg).dimensions.x
                if width > max_width:
                    obj.scale = (max_width / width,) * 3
            bpy.ops.render.render(write_still=True, scene=scn.name)
    finally:
        for o in list(scn.collection.all_objects):
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.scenes.remove(scn)
        # By name: Blender may already have freed some of these along with their objects.
        for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras, bpy.data.materials):
            for d in [d for d in coll if d.name.startswith("_sign_bake") and not d.users]:
                coll.remove(d)
    name = bpy.path.basename(path)
    img = bpy.data.images.get(name)
    if img:
        img.reload()
    else:
        img = bpy.data.images.load(path)
    return img


def _frame(rect, w, h, inset, width, rgb, z):
    rect(inset, inset, w - inset, inset + width, rgb, z)
    rect(inset, h - inset - width, w - inset, h - inset, rgb, z)
    rect(inset, inset, inset + width, h - inset, rgb, z)
    rect(w - inset - width, inset, w - inset, h - inset, rgb, z)


def bake_door_sign():
    """Renders the TOP SECRET sign face to DOOR_SIGN_TEXTURE (1024 x 256, 1 unit = 100 px): red stencil letters and
    a double red border on white."""
    w, h = 10.24, 2.56

    def draw(rect, text):
        rect(0, 0, w, h, SIGN_WHITE, 0)
        _frame(rect, w, h, 0.1, 0.16, SIGN_RED, 0.01)
        _frame(rect, w, h, 0.36, 0.05, SIGN_RED, 0.01)
        text("TOP SECRET", 1.45, SIGN_RED, 8.6, (w / 2, h / 2), spacing=1.15, offset=0.04)

    return _bake_flat(DOOR_SIGN_TEXTURE, w, h, (1024, 256), draw)


def bake_wet_sign():
    """Renders the wet floor sign's face to WET_SIGN_TEXTURE (512 x 1024, 1 unit = 100 px): Slippery in black on
    the sign's yellow, inside a black border."""
    w, h = 5.12, 10.24

    def draw(rect, text):
        rect(0, 0, w, h, SIGN_YELLOW, 0)
        _frame(rect, w, h, 0.22, 0.2, SIGN_BLACK, 0.01)
        text("Slippery", 1.5, SIGN_BLACK, 4.2, (w / 2, h * 0.6))

    return _bake_flat(WET_SIGN_TEXTURE, w, h, (512, 1024), draw)


def _sign_material(name, img):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = 0.8
    m.use_backface_culling = False
    return m


def _door(coll):
    """Over the door, a TOP SECRET sign flanked by red lamps; in the doorway, a curtain of plastic strips the cow
    comes through, so the corridor reads as somewhere it came from rather than a wall it stepped out of."""
    L = LAYOUT
    z1 = L["room_z"][1]
    hw = L["door_half_width"]
    sign_y, sign_w, sign_h = 3.9, 2.48, 0.62
    face_z = z1 - 0.052

    parts = [
        box(coll, "_signPlate", (0, sign_y, z1 - 0.025), (sign_w + 0.18, sign_h + 0.18, 0.05), "A51_SteelDark"),
        box(coll, "_rail", (0, L["strips_top"] + 0.03, L["strips_z"]), (2 * hw, 0.06, 0.1), "A51_Steel"),
    ]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(cylinder(coll, "_bolt", (sx * (sign_w / 2 + 0.045), sign_y + sy * (sign_h / 2 + 0.045), z1 - 0.055),
                                  0.018, 0.012, "A51_Steel", axis="z", segments=10))
        parts.append(cylinder(coll, "_lampBase", (sx * (sign_w / 2 + 0.32), sign_y, z1 - 0.03), 0.11, 0.06,
                              "A51_SteelDark", axis="z", segments=20))
        parts.append(cylinder(coll, "_lamp", (sx * (sign_w / 2 + 0.32), sign_y, z1 - 0.09), 0.08, 0.07,
                              "A51_Beacon", axis="z", radius_top=0.06, segments=20))
    join("Bunker_Door", parts)

    # The sign face: one quad facing into the room (-Z), its own textured material.
    bm = bmesh.new()
    corners = [(sign_w / 2, sign_y - sign_h / 2), (-sign_w / 2, sign_y - sign_h / 2),
               (-sign_w / 2, sign_y + sign_h / 2), (sign_w / 2, sign_y + sign_h / 2)]
    face = bm.faces.new([bm.verts.new(bl(x, y, face_z)) for x, y in corners])
    uv = bm.loops.layers.uv.new("UVMap")
    # Seen from the room (looking +Z), scene +X is on the left: u runs from +X to -X. That winding faces -Z.
    for loop, coord in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = coord
    me = bpy.data.meshes.new("Bunker_DoorSign")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(_sign_material("Bunker_DoorSign", bake_door_sign()))
    sign = bpy.data.objects.new("Bunker_DoorSign", me)
    coll.objects.link(sign)

    # Plastic strips: overlapping, slightly bowed, alternately a hair in front and behind, hanging to just off the floor.
    # Each is a closed slab, not a single plane, so it shows from both sides even where the renderer culls back faces.
    # The outer strips stand 5 mm off the door's sides, and every strip's top tucks 5 mm up into the rail, so no
    # see-through face lies flush on another.
    count, strip_w, thick, gap = 12, 0.3, 0.006, 0.005
    pitch = (2 * (hw - gap) - strip_w) / (count - 1)
    top, bottom = L["strips_top"] + gap, 0.04
    strips = []
    for i in range(count):
        cx = -hw + gap + strip_w / 2 + i * pitch
        cz = L["strips_z"] + (0.01 if i % 2 else -0.01)
        bm = bmesh.new()
        # Cross-section around the slab: along the front (room side, -Z) then back along the rear.
        ring = []
        for side, ks in ((-1, range(7)), (1, range(6, -1, -1))):
            for k in ks:
                f = k / 6
                bow = 0.012 * math.sin(math.pi * f)
                ring.append((cx - strip_w / 2 + strip_w * f, cz - bow + side * thick / 2))
        lo = [bm.verts.new(bl(x, bottom, z)) for x, z in ring]
        hi = [bm.verts.new(bl(x, top, z)) for x, z in ring]
        n = len(ring)
        for k in range(n):
            bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]))
        bm.faces.new(lo)
        bm.faces.new(hi)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        strips.append(_new_object("_strip", bm, coll, "A51_SignWhite"))
    curtain = join("Bunker_DoorStrips", strips)
    curtain.data.materials.clear()
    curtain.data.materials.append(bpy.data.materials["Palette_Transparent"])
    return sign


def coplanar_overlaps(objects, min_size=0.005):
    """Pairs of axis-aligned faces that lie in one plane and overlap, which can flicker (z-fight) in the Explorer:
    faces facing the same way, and faces facing each other where either object is see-through (an opaque pair
    facing each other is two solids touching, and hidden). Overlap is judged on the faces' bounding rectangles,
    so a round face can be reported near a square one it only grazes. Returns readable dicts, in scene axes."""
    faces = []
    for o in objects:
        me, mw = o.data, o.matrix_world
        clear = any(m and m.name == "Palette_Transparent" for m in me.materials)
        rot = mw.to_3x3()
        for p in me.polygons:
            n = (rot @ p.normal).normalized()
            ax = max(range(3), key=lambda i: abs(n[i]))
            if abs(n[ax]) < 0.999:
                continue
            vs = [mw @ me.vertices[i].co for i in p.vertices]
            others = [i for i in range(3) if i != ax]
            faces.append((o.name, clear, ax, round(vs[0][ax], 4), 1 if n[ax] > 0 else -1,
                          [min(v[i] for v in vs) for i in others], [max(v[i] for v in vs) for i in others]))
    planes = {}
    for f in faces:
        planes.setdefault((f[2], f[3]), []).append(f)
    out = []
    for (ax, at), fs in planes.items():
        for i, a in enumerate(fs):
            for b in fs[i + 1:]:
                if a[4] != b[4] and not (a[1] or b[1]):
                    continue
                lo = [max(a[5][k], b[5][k]) for k in range(2)]
                hi = [min(a[6][k], b[6][k]) for k in range(2)]
                if hi[0] - lo[0] > min_size and hi[1] - lo[1] > min_size:
                    center = Vector((0.0, 0.0, 0.0))
                    center[ax] = at
                    for k, i2 in enumerate(i for i in range(3) if i != ax):
                        center[i2] = (lo[k] + hi[k]) / 2
                    out.append({"objects": (a[0], b[0]), "facing": "same" if a[4] == b[4] else "opposite",
                                "scene_center": tuple(round(c, 2) for c in (center.x, center.z, -center.y))})
    return out


def build_bunker():
    coll = fresh_collection("Bunker")
    _room(coll)
    _table(coll)
    _props(coll)
    _door(coll)
    _reused(coll)
    _puddle(coll)
    _wet_sign(coll)
    overlaps = coplanar_overlaps([o for o in coll.objects if o.type == "MESH" and o.data.users == 1])
    for hit in overlaps:
        print("Bunker overlap:", hit)
    return coll


def build():
    palette.build()
    walk = build_walk()
    cow = build_scientist_cow()
    bunker = build_bunker()
    probe = build_probe_cart()
    return {"walk": walk.name, "cow": [o.name for o in cow.objects], "bunker": [o.name for o in bunker.objects],
            "probe": [o.name for o in probe.objects]}
