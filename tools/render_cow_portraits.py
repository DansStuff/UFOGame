"""Renders every cow's portrait for the cow collection tab, normal and golden, from one fixed camera angle.

Every portrait uses the same camera angle and zoom. Most frame the head and neck, where the hats, bows, monocle
and bandana that tell the cows apart sit. A cow whose difference is its size (the mini cow) is framed whole at
the same zoom instead, so it reads as a small cow beside the head shots. Names and rarities are drawn over the
image by the UI, not baked in.

Run headless; the .blend is opened read-only and never saved:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b blender/mcp_models.blend --python tools/render_cow_portraits.py
  ... --python tools/render_cow_portraits.py -- gentle mini     (only these ids)
Writes assets/images/cows/<id>.png and <id>_gold.png (PORTRAIT_SIZE px, transparent background), and rebuilds
the gold palette (assets/images/cows/cow_gold_palette.png) first.

Inside a running Blender (MCP or the Scripting tab) the same works and puts everything back afterwards:
  import runpy; runpy.run_path(r"<scene>/tools/render_cow_portraits.py", run_name="__main__")

PORTRAITS must list every row of COW_TYPES in src/abduction/constants.ts with the same `id` (its `portrait` path).
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

# (id, collection, scale, framing). The scale shrinks the rig about the hooves, so a smaller cow stands on the
# same ground. Framing "head" centers HEAD_CENTER; "body" centers the whole (scaled) cow.
PORTRAITS = [
    ("cow", "Cow", 1.0, "head"),
    ("bow", "Cow_Bow", 1.0, "head"),
    ("mini", "Cow", 0.25, "body"),
    ("gentle", "Cow_Gentle", 1.0, "head"),
    ("scientist", "Cow_Scientist", 1.0, "head"),
    ("tinfoil", "Cow_Tinfoil", 1.0, "head"),
    ("cowboy", "Cow_Cowboy", 1.0, "head"),
    ("christmas", "Cow_Christmas", 1.0, "head"),
]

PORTRAIT_SIZE = 256
# Fixed camera for every portrait, in Blender axes (the cow faces -Y, Z up). The view is from the cow's front
# right (-X), a little above, so the monocle and the face read.
VIEW_DIRECTION = Vector((-0.85, -1.0, 0.38)).normalized()
CAMERA_DISTANCE = 30.0
# Width of the view in metres, the same for every portrait: wide enough for the head, the top of the top hat
# and the bandana on the neck.
ORTHO_SCALE = 4.4
# Head-and-neck framing: around the CowRig Head bone (head (0, -3.2, 2.0), nose tip (0, -4.5, 1.2)), nudged up
# for hats. From this camera, screen right runs along +X / -Y, so the -X offset slides the frame toward the neck
# and leaves the head with room in front of the muzzle.
HEAD_CENTER = Vector((-0.5, -3.85, 1.85))
# Whole-cow framing at full size, scaled about the hooves with the cow.
BODY_CENTER = Vector((0.0, 0.35, 0.75))
# Rest-pose hoof level of the cow rig; scaled cows shrink about this point.
GROUND_Z = -2.574

BLEND_DIR = Path(bpy.path.abspath("//"))
OUT_DIR = BLEND_DIR.parent / "assets" / "images" / "cows"
SCENE_NAME = "_CowPortraits"


def _palette():
    sys.path.insert(0, str(BLEND_DIR / "scripts"))
    import palette

    return palette


def _portrait_scene():
    old = bpy.data.scenes.get(SCENE_NAME)
    if old:
        bpy.data.scenes.remove(old)
    scene = bpy.data.scenes.new(SCENE_NAME)

    cam_data = bpy.data.cameras.new("_PortraitCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ORTHO_SCALE
    cam_data.clip_end = CAMERA_DISTANCE * 3
    cam = bpy.data.objects.new("_PortraitCam", cam_data)
    scene.collection.objects.link(cam)
    cam.rotation_euler = (-VIEW_DIRECTION).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    for name, energy, direction in (("_PortraitKey", 3.2, (-0.6, -1, 0.9)), ("_PortraitRim", 1.4, (0.8, 0.6, 0.5))):
        data = bpy.data.lights.new(name, "SUN")
        data.energy = energy
        light = bpy.data.objects.new(name, data)
        scene.collection.objects.link(light)
        light.rotation_euler = Vector(direction).normalized().to_track_quat("Z", "Y").to_euler()

    world = bpy.data.worlds.get("_PortraitWorld") or bpy.data.worlds.new("_PortraitWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.55, 0.55, 0.6, 1)
        bg.inputs["Strength"].default_value = 1.0
    scene.world = world

    engines = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = PORTRAIT_SIZE
    scene.render.resolution_y = PORTRAIT_SIZE
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    return scene


def _frame_center(framing, scale):
    if framing == "head":
        return HEAD_CENTER
    ground = Vector((0.0, 0.0, GROUND_Z))
    return ground + (BODY_CENTER - ground) * scale


def _meshes(coll):
    return [o for o in coll.all_objects if o.type == "MESH"]


def render(ids=None):
    palette = _palette()
    gold = palette.build_gold()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rig = bpy.data.objects["CowRig"]
    saved_rig = (rig.location.copy(), rig.scale.copy())
    saved_window_scene = bpy.context.window.scene if bpy.context.window else None
    scene = _portrait_scene()
    written = []
    try:
        if bpy.context.window:
            bpy.context.window.scene = scene
        for cow_id, coll_name, scale, framing in PORTRAITS:
            if ids and cow_id not in ids:
                continue
            coll = bpy.data.collections[coll_name]
            scene.collection.children.link(coll)
            scene.camera.location = _frame_center(framing, scale) + VIEW_DIRECTION * CAMERA_DISTANCE
            rig.scale = saved_rig[1] * scale
            rig.location = Vector((0, 0, GROUND_Z * (1 - scale)))
            try:
                for golden in (False, True):
                    swaps = []
                    if golden:
                        for obj in _meshes(coll):
                            swaps.append((obj.data, list(obj.data.materials)))
                            for i in range(len(obj.data.materials)):
                                obj.data.materials[i] = gold
                    try:
                        out = OUT_DIR / f"{cow_id}{'_gold' if golden else ''}.png"
                        scene.render.filepath = str(out)
                        bpy.ops.render.render(write_still=True, scene=scene.name)
                        written.append(str(out))
                    finally:
                        for data, materials in swaps:
                            for i, m in enumerate(materials):
                                data.materials[i] = m
            finally:
                scene.collection.children.unlink(coll)
                rig.location, rig.scale = saved_rig
    finally:
        if saved_window_scene is not None:
            bpy.context.window.scene = saved_window_scene
        for obj in list(scene.collection.objects):
            data = obj.data
            bpy.data.objects.remove(obj)
            if isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)
            elif isinstance(data, bpy.types.Light):
                bpy.data.lights.remove(data)
        bpy.data.scenes.remove(scene)
    for path in written:
        print("Wrote", path)
    return written


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    render(set(argv) or None)
