"""Renders the alien head model to a square UI icon with a transparent background.

Run headless; the .blend is opened read-only and never saved:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b blender/wearables5.blend --python tools/render_ui_alien_head.py
Renders the AlienHead collection as the game exports it: its visible objects, minus "_"-prefixed ones (the
high-poly sculpt). Writes references/ui/alien_head.png (256 px); shrink it into assets/images/ui/ with
  python tools/shrink_ui_image.py references/ui/alien_head.png --width 256
"""
from pathlib import Path

import bpy
from mathutils import Vector

COLLECTION = "AlienHead"
SIZE = 256
OUT = Path(bpy.path.abspath("//")).parent / "references" / "ui" / "alien_head.png"

scene = bpy.context.scene
parts = [o for o in bpy.data.collections[COLLECTION].objects
         if o.type == "MESH" and not o.name.startswith("_") and not o.hide_get()]
for obj in scene.objects:
    obj.hide_render = obj not in parts

# Frame the head from the front (Blender +Y is the model's front), slightly from above.
corners = [o.matrix_world @ Vector(c) for o in parts for c in o.bound_box]
center = sum(corners, Vector()) / len(corners)
extent = max((max(c[i] for c in corners) - min(c[i] for c in corners)) for i in range(3))

cam_data = bpy.data.cameras.new("UiIconCam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = extent * 1.08
cam = bpy.data.objects.new("UiIconCam", cam_data)
scene.collection.objects.link(cam)
direction = Vector((0, 1, 0.25)).normalized()
cam.location = center + direction * extent * 4
cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

sun_data = bpy.data.lights.new("UiIconSun", "SUN")
sun_data.energy = 3
sun = bpy.data.objects.new("UiIconSun", sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (Vector((-0.4, 1, 0.8)).normalized()).to_track_quat("Z", "Y").to_euler()

scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items} else "BLENDER_EEVEE"
scene.render.film_transparent = True
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
if scene.world is not None:
    scene.world.color = (0.6, 0.6, 0.6)
scene.render.filepath = str(OUT)
bpy.ops.render.render(write_still=True)
print("Wrote", OUT)
