"""Render a Decentraland wearable thumbnail: 256 x 256 PNG, transparent background, wearable only.

Imports the exported GLB into an empty scene (never touches a .blend), frames the mesh in a 3/4 view
and renders with EEVEE.

  & "C:\\Users\\New User\\DCLProjects\\blender-4.5.18-windows-x64\\blender.exe" -b --factory-startup `
      --python blender\\render_thumbnail.py -- wearables\\alien_head_test.glb wearables\\alien_head_thumbnail.png

Args after "--": <input .glb> <output .png> [yaw degrees, default 35] [pitch degrees, default 12] [size, default 256]
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(argv) < 2:
    print("THUMB FAILED: usage: -- <in.glb> <out.png> [yaw] [pitch] [size]")
    sys.exit(1)
glb, out = os.path.abspath(argv[0]), os.path.abspath(argv[1])
yaw = math.radians(float(argv[2])) if len(argv) > 2 else math.radians(35)
pitch = math.radians(float(argv[3])) if len(argv) > 3 else math.radians(12)
size = int(argv[4]) if len(argv) > 4 else 256

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)

# The importer adds a hidden "Icosphere" as the bones' display shape; keep only visible meshes.
meshes = [o for o in scene.objects if o.type == 'MESH' and o.visible_get()]
if not meshes:
    print("THUMB FAILED: no mesh in GLB")
    sys.exit(1)
dg = bpy.context.evaluated_depsgraph_get()
pts = []
for o in meshes:
    ev = o.evaluated_get(dg)
    m = ev.to_mesh()
    pts += [ev.matrix_world @ v.co for v in m.vertices]
    ev.to_mesh_clear()
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2

# The avatar faces -Y in Blender. Orbit from the front by yaw (towards the avatar's left) and look down by pitch.
direction = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
cam_data = bpy.data.cameras.new("ThumbCam")
cam_data.type = 'ORTHO'
cam = bpy.data.objects.new("ThumbCam", cam_data)
scene.collection.objects.link(cam)
radius = (hi - lo).length
cam.location = center + direction * radius * 3
cam.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
bpy.context.view_layer.update()

# fit the ortho frame to the mesh's projected extent, with a margin
inv = cam.matrix_world.inverted()
local = [inv @ p for p in pts]
xs, ys = [p.x for p in local], [p.y for p in local]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
cam.location = cam.matrix_world @ Vector((cx, cy, 0))
cam_data.ortho_scale = max(max(xs) - min(xs), max(ys) - min(ys)) * 1.12
cam_data.clip_end = radius * 10
scene.camera = cam


def light(name, kind, energy, rot_deg, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = color
    o = bpy.data.objects.new(name, d)
    o.rotation_euler = Euler([math.radians(a) for a in rot_deg])
    scene.collection.objects.link(o)


light("Key", 'SUN', 3.0, (50, 0, -35))
light("Fill", 'SUN', 1.2, (65, 0, 60), (0.85, 0.9, 1.0))
light("Rim", 'SUN', 2.0, (-60, 0, 160))
world = bpy.data.worlds.new("ThumbWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.5, 0.5, 0.5, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
scene.world = world

engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in engines else 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = size
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.render.filepath = out
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.render.render(write_still=True)
print(f"THUMB OK {out} ({size}x{size}, {len(pts)} verts framed)")
