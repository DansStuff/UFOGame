"""Export one Decentraland wearable GLB (Armature + one skinned mesh) from a .blend.

Run headless (never saves the .blend; all prep happens on the in-memory copy):

  & "C:\\Users\\New User\\DCLProjects\\blender-4.5.18-windows-x64\\blender.exe" -b blender\\wearables5.blend `
      --python blender\\export_wearable.py -- headModel wearables\\alien_head_test.glb [helmet]

Args after "--": <mesh object name> <output .glb> [category, default helmet].
Relative output paths resolve against the current working directory.

Works in Blender 4.5 and 5.x. Blender 5.x writes the bones in alphabetical order, which the
Explorer misreads; the GLB is then patched back to the 4.5 order by scripts/patch_glb_joint_order.py.
"""
import json
import os
import struct
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "scripts"))
# Joint order the Decentraland Explorer accepts (from the Blender 4.5 exporter; verified in-world
# 2026-12-15). The Explorer appears to bind JOINTS_0 by index against this fixed order instead of
# resolving the skin's joint list by name. Blender 5.3 writes Neck/Head right after the left hand,
# so a head weighted to "Avatar_Head" rendered on the right shoulder in-world.
from patch_glb_joint_order import EXPECTED_JOINTS, patch_file  # noqa: E402

TRI_LIMITS = {
    "helmet": 4000,  # helmet that hides every head category; 1500 if it hides nothing
    "hat": 1500, "upper_body": 1500, "lower_body": 1500, "feet": 1500, "hair": 1500,
    "mask": 500, "eyewear": 500, "earring": 500, "tiara": 500, "top_head": 500, "facial_hair": 500,
    "hands_wear": 1500,
}


def fail(msg):
    print(f"EXPORT FAILED: {msg}")
    sys.exit(1)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) < 2:
    fail("usage: -- <mesh object> <output.glb> [category]")
mesh_name, out_path = argv[0], os.path.abspath(argv[1])
category = argv[2] if len(argv) > 2 else "helmet"

arm = bpy.data.objects.get("Armature")
obj = bpy.data.objects.get(mesh_name)
if not arm or arm.type != 'ARMATURE':
    fail("no object named 'Armature' (the official DCL rig, unrenamed)")
if not obj or obj.type != 'MESH':
    fail(f"no mesh object named '{mesh_name}'")

# --- the rig must be exactly as shipped -------------------------------------------------
if len(arm.data.bones) != 62:
    fail(f"Armature has {len(arm.data.bones)} bones, expected 62 (no extra/leaf bones)")
if any(abs(s - 0.01) > 1e-6 for s in arm.scale) or abs(arm.rotation_euler.x - 1.5708) > 1e-3 \
        or arm.location.length > 1e-6:
    fail(f"Armature transform was changed (loc {tuple(arm.location)}, rot {tuple(arm.rotation_euler)}, "
         f"scale {tuple(arm.scale)}); expected loc 0, rot X 90, scale 0.01")
for pb in arm.pose.bones:  # export in rest pose
    pb.matrix_basis = Matrix.Identity(4)

# --- prep the mesh (in memory only) ------------------------------------------------------
# The rig and the head may live in collections excluded from the view layer (TempHead, DCL_Rig);
# include them in this in-memory copy so they can be selected and exported.
def include_collections_of(o):
    def walk(lc):
        if any(o.name in c.all_objects for c in [lc.collection]):
            lc.exclude = False
            for child in lc.children:
                walk(child)
    for lc in bpy.context.view_layer.layer_collection.children:
        walk(lc)


for o in (arm, obj):
    include_collections_of(o)
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active = obj
if obj.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()

# make data single-user so nothing shared gets changed
if obj.data.users > 1:
    obj.data = obj.data.copy()

# bake shape keys at their current values (wearables can't carry them)
if obj.data.shape_keys:
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    print("prep: baked shape keys at current values")

# store the vertices in the armature's own space, exactly like the DCL base meshes:
# parented to Armature, identity parent-inverse, identity local transform
world = obj.matrix_world.copy()
obj.parent = arm
obj.parent_type = 'OBJECT'
to_arm = arm.matrix_world.inverted() @ world
obj.data.transform(to_arm)
obj.matrix_parent_inverse = Matrix.Identity(4)
obj.matrix_basis = Matrix.Identity(4)
obj.data.update()

mods = [m for m in obj.modifiers if m.type == 'ARMATURE']
if not mods:
    m = obj.modifiers.new("Armature", 'ARMATURE')
    m.object = arm
elif mods[0].object != arm:
    mods[0].object = arm

bone_names = {b.name for b in arm.data.bones}
weighted = set()
for v in obj.data.vertices:
    for g in v.groups:
        if g.weight > 0:
            weighted.add(obj.vertex_groups[g.group].name)
stray = weighted - bone_names
if stray:
    fail(f"vertex groups that aren't avatar bones carry weight: {sorted(stray)}")
unweighted = sum(1 for v in obj.data.vertices
                 if not any(g.weight > 0 and obj.vertex_groups[g.group].name in bone_names for g in v.groups))
if unweighted:
    fail(f"{unweighted} vertices have no bone weight")

# --- export ------------------------------------------------------------------------------
bpy.ops.object.select_all(action='DESELECT')
for o in (obj, arm):
    o.hide_set(False)
    o.hide_select = False
    o.select_set(True)
bpy.context.view_layer.objects.active = arm

wanted = dict(
    filepath=out_path, export_format='GLB', use_selection=True,
    export_yup=True, export_apply=False,               # never apply modifiers: it would bake the skin
    export_texcoords=True, export_normals=True,
    export_vertex_color='NONE',
    export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=88,
    export_morph=False, export_animations=False,
    export_skins=True, export_all_influences=False,    # max 4 bone influences
    export_rest_position_armature=True, export_armature_object_remove=False,
    export_def_bones=False,
    export_cameras=False, export_lights=False, export_extras=False,
)
available = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
skipped = sorted(k for k in wanted if k not in available)
if skipped:
    print(f"note: exporter in this Blender lacks {skipped}; using its defaults for those")
os.makedirs(os.path.dirname(out_path), exist_ok=True)
bpy.ops.export_scene.gltf(**{k: v for k, v in wanted.items() if k in available})

# --- put the bones back in the order the Explorer expects (a no-op for Blender 4.5 output) ---
for line in patch_file(out_path):
    print(f"patch: {line}")

# --- verify the GLB ----------------------------------------------------------------------
data = open(out_path, 'rb').read()
jlen = struct.unpack('<I', data[12:16])[0]
g = json.loads(data[20:20 + jlen])
nodes = len(g['nodes'])
tris = sum(g['accessors'][p['indices']]['count'] // 3 for m in g['meshes'] for p in m['primitives'])
mats = len(g.get('materials', []))
imgs = len(g.get('images', []))
roots = [g['nodes'][i]['name'] for i in g['scenes'][0]['nodes']]
joints = len(g['skins'][0]['joints']) if g.get('skins') else 0
mesh_nodes = [n for n in g['nodes'] if 'mesh' in n]
morph = any('targets' in p for m in g['meshes'] for p in m['primitives'])

problems = []
if nodes != 64: problems.append(f"{nodes} nodes (expected 64: Armature + 62 bones + 1 mesh)")
if roots != ['Armature']: problems.append(f"scene roots {roots} (expected ['Armature'])")
if joints != 62: problems.append(f"skin has {joints} joints (expected 62)")
joint_names = [g['nodes'][i]['name'] for i in g['skins'][0]['joints']] if joints else []
if joint_names and joint_names != EXPECTED_JOINTS:
    first = next(i for i, (a, b) in enumerate(zip(joint_names, EXPECTED_JOINTS)) if a != b)
    problems.append(f"joint order differs from what the Explorer expects at slot {first} "
                    f"({joint_names[first]} vs {EXPECTED_JOINTS[first]}) even after patching")
if len(mesh_nodes) != 1 or 'skin' not in mesh_nodes[0]: problems.append("mesh is not a single skinned node")
if any(k in mesh_nodes[0] for k in ('translation', 'rotation', 'scale', 'matrix')):
    problems.append("mesh node carries its own transform")
limit = TRI_LIMITS.get(category)
if limit and tris > limit: problems.append(f"{tris} triangles > {limit} for {category}")
if mats > 2: problems.append(f"{mats} materials (max 2 besides AvatarSkin_MAT)")
if imgs > 2: problems.append(f"{imgs} textures (max 2)")
if morph: problems.append("contains morph targets")
size = os.path.getsize(out_path)
if size > 3 * 1024 * 1024: problems.append(f"{size} bytes > 3 MB")

print(f"EXPORTED {out_path}")
print(f"  Blender {bpy.app.version_string} | {nodes} nodes | {joints} joints | {tris} tris | "
      f"{mats} materials | {imgs} textures | {size // 1024} KB | category {category}")
if problems:
    fail("; ".join(problems))
print("EXPORT OK")
