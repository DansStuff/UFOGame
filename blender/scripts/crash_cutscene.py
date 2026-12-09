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
                 players' real avatars sits under the room's floor, out of every shot.

The numbers the scene code needs (table top height, strap spots, lamp spots, cell center) are listed in
LAYOUT below and copied into src/crash/constants.ts; change both together.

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
    "strap_z": (-0.35, 0.15, 0.75),
    "strap_height": 0.3,
    # (x, y, z) of each surgical lamp's glowing face.
    "lamps": ((0.4, 2.6, -0.05), (-0.6, 2.75, 0.9)),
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


def cylinder(coll, name, center, radius, height, swatch, axis="y", radius_top=None, segments=16):
    """Cylinder (or cone with radius_top) along a scene axis, centered on `center`."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius,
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


def _shell(coll, prefix, x0, x1, z0, z1, height, wall_swatch, floor_swatch, ceiling_swatch, door=None, base=0.0):
    """Floor, ceiling and four walls around an interior box whose floor is at height `base`.
    `door` = (half_width, height) cuts the +Z wall."""
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    w, d = x1 - x0 + 2 * WALL, z1 - z0 + 2 * WALL
    parts = [
        box(coll, "_f", (cx, -WALL / 2, cz), (w, WALL, d), floor_swatch),
        box(coll, "_c", (cx, height + WALL / 2, cz), (w, WALL, d), ceiling_swatch),
        box(coll, "_w", (x0 - WALL / 2, height / 2, cz), (WALL, height, d), wall_swatch),
        box(coll, "_w", (x1 + WALL / 2, height / 2, cz), (WALL, height, d), wall_swatch),
        box(coll, "_w", (cx, height / 2, z0 - WALL / 2), (w, height, WALL), wall_swatch),
    ]
    if door is None:
        parts.append(box(coll, "_w", (cx, height / 2, z1 + WALL / 2), (w, height, WALL), wall_swatch))
    else:
        half, door_h = door
        side_w = (w - 2 * half) / 2
        parts.append(box(coll, "_w", (cx - half - side_w / 2, height / 2, z1 + WALL / 2), (side_w, height, WALL), wall_swatch))
        parts.append(box(coll, "_w", (cx + half + side_w / 2, height / 2, z1 + WALL / 2), (side_w, height, WALL), wall_swatch))
        parts.append(box(coll, "_w", (cx, (door_h + height) / 2, z1 + WALL / 2), (2 * half, height - door_h, WALL), wall_swatch))
    for part in parts:
        part.location.z += base
    return join(prefix, parts)


def _room(coll):
    L = LAYOUT
    x0, x1 = L["room_x"]
    z0, z1 = L["room_z"]
    h = L["room_height"]
    shell = _shell(coll, "Bunker_Room", x0, x1, z0, z1, h, "A51_Concrete", "A51_SteelDark", "A51_HangarMetal",
                   door=(L["door_half_width"], L["door_height"]))
    parts = [shell]
    # Olive dado along the lower walls, a hand's width proud.
    for (cx, cz, sx, sz) in [(x0 + 0.03, (z0 + z1) / 2, 0.06, z1 - z0), (x1 - 0.03, (z0 + z1) / 2, 0.06, z1 - z0),
                             ((x0 + x1) / 2, z0 + 0.03, x1 - x0, 0.06)]:
        parts.append(box(coll, "_dado", (cx, 0.6, cz), (sx, 1.2, sz), "A51_OliveDrab"))
    for side in (-1, 1):
        w = (x1 - x0) / 2 - L["door_half_width"]
        parts.append(box(coll, "_dado", (side * (L["door_half_width"] + w / 2), 0.6, z1 - 0.03), (w, 1.2, 0.06), "A51_OliveDrab"))
    # Hazard frame around the table on the floor.
    for (cx, cz, sx, sz) in [(0, -2.0, 3.4, 0.2), (0, 2.0, 3.4, 0.2), (-1.6, 0, 0.2, 4.2), (1.6, 0, 0.2, 4.2)]:
        parts.append(box(coll, "_stripe", (cx, 0.006, cz), (sx, 0.012, sz), "A51_StripeYellow"))
    # Door frame.
    hw, dh = L["door_half_width"], L["door_height"]
    for side in (-1, 1):
        parts.append(box(coll, "_frame", (side * (hw + 0.08), dh / 2, z1 - 0.05), (0.16, dh, 0.12), "A51_StripeYellow"))
    parts.append(box(coll, "_frame", (0, dh + 0.08, z1 - 0.05), (2 * hw + 0.32, 0.16, 0.12), "A51_StripeYellow"))
    # Ceiling light panels and pipes.
    for x in (-3.5, 3.5):
        parts.append(box(coll, "_panel", (x, h - 0.04, 0.75), (0.5, 0.08, 7.0), "Lab_LampGlow"))
    for x in (x0 + 0.3, x1 - 0.3):
        parts.append(cylinder(coll, "_pipe", (x, h - 0.4, (z0 + z1) / 2), 0.12, z1 - z0, "A51_Steel", axis="z", segments=10))
    parts.append(cylinder(coll, "_pipe", (x1 - 0.3, h / 2, z0 + 0.3), 0.1, h, "A51_Steel", segments=10))
    room = join("Bunker_Room", parts)

    # Corridor past the door.
    c0, c1 = L["corridor_z"]
    cw = L["corridor_half_width"]
    corridor = _shell(coll, "Bunker_Corridor", -cw, cw, c0 + WALL, c1, L["corridor_height"],
                      "A51_Concrete", "A51_SteelDark", "A51_HangarMetal")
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
    sh = L["strap_height"]
    for z in L["strap_z"]:
        for side in (-1, 1):
            parts.append(box(coll, "_strap", (side * (hw + 0.02), top + sh / 2 - 0.04, z), (0.05, sh + 0.08, 0.12), "Planet_Bark"))
        parts.append(box(coll, "_strap", (0, top + sh, z), (2 * hw + 0.09, 0.05, 0.12), "Planet_Bark"))
        parts.append(box(coll, "_buckle", (0.18, top + sh + 0.03, z), (0.12, 0.04, 0.15), "Lube_Cap"))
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
        cylinder(coll, "_rod", (arm_x, (elbow + h) / 2, z), 0.05, h - elbow, "A51_Steel", segments=16),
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
    parts.append(cylinder(coll, "_pole", (mx, 0.8, mz), 0.04, 1.6, "A51_Steel", segments=8))
    parts.append(cylinder(coll, "_foot", (mx, 0.03, mz), 0.3, 0.06, "A51_SteelDark", segments=12))
    parts.append(box(coll, "_monitor", (mx, 1.75, mz), (0.1, 0.48, 0.62), "A51_SteelDark", rotation=(0, -25, 0)))
    parts.append(box(coll, "_screen", (mx + 0.055, 1.75, mz + 0.025), (0.01, 0.38, 0.52), "A51_NeonGreen", rotation=(0, -25, 0)))

    # IV stand with a bag.
    ix, iz = -0.85, -1.75
    parts.append(cylinder(coll, "_iv", (ix, 1.0, iz), 0.02, 2.0, "A51_Steel", segments=6))
    parts.append(cylinder(coll, "_ivFoot", (ix, 0.03, iz), 0.25, 0.06, "A51_SteelDark", segments=10))
    parts.append(box(coll, "_ivBar", (ix, 1.98, iz), (0.4, 0.025, 0.025), "A51_Steel"))
    parts.append(box(coll, "_bag", (ix + 0.15, 1.75, iz), (0.16, 0.3, 0.06), "Lab_MaskBlue"))

    # Cabinets and counter along the back (-Z) wall.
    z0 = L["room_z"][0]
    for x in (-3.6, -1.2, 1.2, 3.6):
        parts.append(box(coll, "_cabinet", (x, 2.6, z0 + 0.25), (2.2, 1.0, 0.5), "A51_HangarMetal"))
        parts.append(box(coll, "_handle", (x, 2.25, z0 + 0.52), (0.4, 0.04, 0.04), "A51_SteelDark"))
    parts.append(box(coll, "_counter", (0, 0.45, z0 + 0.35), (9.6, 0.9, 0.7), "A51_HangarMetal"))
    parts.append(box(coll, "_countertop", (0, 0.92, z0 + 0.36), (9.7, 0.05, 0.74), "A51_Steel"))

    # Control desk and wall screen on the +X wall, lights blinking red, green and amber.
    x1 = L["room_x"][1]
    parts.append(box(coll, "_desk", (x1 - 0.45, 0.5, 0.5), (0.9, 1.0, 3.4), "A51_SteelDark"))
    parts.append(box(coll, "_deskTop", (x1 - 0.5, 1.05, 0.5), (0.9, 0.1, 3.4), "A51_HangarMetal", rotation=(0, 0, 15)))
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
        glass.append(cylinder(coll, "_tank", (x0 + 0.6, 1.2, z), 0.38, 1.8, "A51_NeonGreen", segments=14))
        parts.append(cylinder(coll, "_tankCap", (x0 + 0.6, 2.2, z), 0.45, 0.2, "Sign_Trim", segments=14))
    tanks = join("Bunker_TankGlass", glass)
    tanks.data.materials.clear()
    tanks.data.materials.append(bpy.data.materials["Palette_Transparent"])
    return join("Bunker_Props", parts)


def _reused(coll):
    """Linked copies of existing models: a corn cob floating in a specimen tank and lube barrels by the door."""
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
        z1 = LAYOUT["room_z"][1]
        for i, (x, z) in enumerate([(4.4, z1 - 0.7), (5.2, z1 - 0.8), (4.8, z1 - 1.5)]):
            o = bpy.data.objects.new(f"Bunker_Barrel{i}", barrel.data)
            o.location = bl(x, 0, z)
            o.rotation_euler = (0, 0, i * 0.9)
            o.scale = barrel.scale.copy()
            coll.objects.link(o)
            out.append(o)
    return out


def build_bunker():
    coll = fresh_collection("Bunker")
    _room(coll)
    _table(coll)
    _props(coll)
    _reused(coll)
    return coll


def build():
    palette.build()
    walk = build_walk()
    cow = build_scientist_cow()
    bunker = build_bunker()
    return {"walk": walk.name, "cow": [o.name for o in cow.objects], "bunker": [o.name for o in bunker.objects]}
