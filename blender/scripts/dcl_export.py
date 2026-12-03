"""Export the open .blend's models into the Decentraland scene.

Convention: blender/<path>/<file>.blend exports to assets/models/<path>/.
Every active collection becomes one model: <collectionName>.gltf, holding the visible objects directly in it.
The scene code places and animates each model as a separate entity, so build one model per collection.
The model's origin is Blender's world origin.
Skipped: objects directly in the top-level Scene Collection, collections that are excluded (unchecked) or hidden
in the outliner (and everything nested in them), hidden objects, cameras, lights, and any collection or object
whose name starts with "_" (scratch / reference). A nested collection exports as its own model.
Textures are referenced from where they are saved, so keep them inside assets/models/.

Rigged models (a collection holding an armature) export, as its own clip, every action in the file that keys only
bones this armature has (so two rigs in one file never get each other's clips), using each
action's own frame range (set a manual frame range on an action to fix its length), and only the armature's deform
bones (Rigify's DEF-* bones), so control and mechanism bones stay out of the model.
In a collection holding a Rigify-generated rig, only that rig is exported: its metarig (and any other armature) is
skipped even when visible. A model may hold only one armature, because the glTF exporter exports every action only
for a single armature (with two, the unassigned actions are silently dropped), so the export stops with an error if
a collection still has more than one.
A collection listed in MODEL_PATHS exports to that path instead; a .glb path exports one binary file.

Per-project settings: an optional blender/dcl_export.json in the scene overrides the defaults below, so one
installed add-on serves several scenes:
  {"models_dir": "assets/scene/Models",          # where models go, relative to the scene root
   "model_paths": {"Cow": "Abductable/cow.glb"}, # collection -> path under models_dir
   "only_listed": true}                          # export only the collections in model_paths
Without the file: models_dir "assets/models", the MODEL_PATHS below, every active collection.

Use it three ways:
  - Blender add-on: Ctrl+Shift+E, or File > Export > Decentraland scene models
  - Scripting tab: open this file and Run Script
  - Command line:  blender -b path/to/file.blend --python blender/scripts/dcl_export.py
"""

bl_info = {
    "name": "Decentraland scene export",
    "author": "GiantMonsterGame",
    "version": (2, 4, 0),
    "blender": (4, 2, 0),
    "location": "File > Export > Decentraland scene models (Ctrl+Shift+E)",
    "description": "Export each collection of the open .blend as one model to the matching assets/models folder",
    "category": "Import-Export",
}

import contextlib
import json
import os
import re
import sys

import bpy

SKIP_PREFIX = "_"

# Collections whose model lives somewhere other than the .blend's mirrored folder, as paths under assets/models/.
# The scene code loads these exact files (e.g. COLOSSUS_MODEL in src/monster/constants.ts).
MODEL_PATHS = {
    "colossus": "colossus/colossus.glb",
    "birds": "birds/birds.glb",
}
MODELS_DIR = "assets/models"
CONFIG_FILE = os.path.join("blender", "dcl_export.json")


def load_config(root):
    """The scene's blender/dcl_export.json merged over the defaults (see the module docstring)."""
    config = {"models_dir": MODELS_DIR, "model_paths": dict(MODEL_PATHS), "only_listed": False}
    path = os.path.join(root, CONFIG_FILE)
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as f:
            config.update(json.load(f))
    return config


def find_scene_root(start):
    """Walk up from the .blend until the folder that holds scene.json."""
    d = os.path.dirname(start)
    while True:
        if os.path.isfile(os.path.join(d, "scene.json")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            return None
        d = parent


def output_dir_for(blend_path):
    """(scene root, folder that mirrors the .blend's place under blender/, config)."""
    root = find_scene_root(blend_path)
    if root is None:
        raise RuntimeError("This .blend is not inside a Decentraland scene (no scene.json above it).")
    blender_dir = os.path.join(root, "blender")
    rel = os.path.relpath(os.path.dirname(blend_path), blender_dir)
    if rel.startswith(".."):
        raise RuntimeError("Save the .blend under the scene's blender/ folder so the export path can be derived.")
    config = load_config(root)
    return root, os.path.normpath(os.path.join(root, config["models_dir"], rel)), config


def active_collections(view_layer):
    """Collections (not the top-level Scene Collection) that are included in the view layer and not hidden.
    An inactive or "_"-prefixed collection disables everything nested in it."""
    active = []

    def walk(layer_coll, is_root):
        coll = layer_coll.collection
        if layer_coll.exclude or layer_coll.hide_viewport or coll.hide_viewport:
            return
        if not is_root:
            if coll.name.startswith(SKIP_PREFIX):
                return
            active.append(coll)
        for child in layer_coll.children:
            walk(child, False)

    walk(view_layer.layer_collection, True)
    return active


def is_rigify_rig(obj):
    """A rig generated by Rigify: Rigify stamps a rig_id on the generated armature's data (its metarig has none)."""
    return obj.type == "ARMATURE" and "rig_id" in obj.data


def exportable_models(context, config):
    """[(collection, objects)] for every active collection that has something to export."""
    models = []
    for coll in active_collections(context.view_layer):
        if config["only_listed"] and coll.name not in config["model_paths"]:
            continue
        objs = [o for o in coll.objects
                if not o.name.startswith(SKIP_PREFIX) and o.visible_get() and o.type not in {"CAMERA", "LIGHT"}]
        # Rigify: export the generated rig only, never its metarig (or any other armature beside it).
        if any(is_rigify_rig(o) for o in objs):
            objs = [o for o in objs if o.type != "ARMATURE" or is_rigify_rig(o)]
        if objs:
            models.append((coll, objs))
    return models


def check_textures(objs, root):
    """A .gltf references its textures in place, so they must live inside assets/ to be deployed.
    (A .glb embeds them, so its textures may live anywhere.)"""
    assets = os.path.normcase(os.path.join(root, "assets"))
    problems = set()
    for o in objs:
        for child in [o, *o.children_recursive]:
            for slot in getattr(child, "material_slots", []):
                mat = slot.material
                if not (mat and mat.use_nodes):
                    continue
                for node in mat.node_tree.nodes:
                    img = getattr(node, "image", None)
                    if img is None:
                        continue
                    path = os.path.normcase(os.path.abspath(bpy.path.abspath(img.filepath)))
                    if img.packed_file or not img.filepath or not path.startswith(assets):
                        problems.add(img.name)
    return sorted(problems)


def model_path(coll, root, out_dir, config):
    """Where a collection's model is written: its model_paths entry, else <out_dir>/<name>.gltf."""
    rel = config["model_paths"].get(coll.name)
    if rel:
        return os.path.normpath(os.path.join(root, config["models_dir"], rel))
    return os.path.join(out_dir, coll.name + ".gltf")


BONE_PATH = re.compile(r'pose\.bones\["(.+?)"\]')


def animated_bones(action):
    """Names of the bones an action keys (slotted actions: every layer, strip and channelbag)."""
    names = set()
    for layer in action.layers:
        for strip in layer.strips:
            for bag in getattr(strip, "channelbags", []):
                for fc in bag.fcurves:
                    m = BONE_PATH.match(fc.data_path)
                    if m:
                        names.add(m.group(1))
    return names


class rig_action_filter:
    """While exporting one rig, skip every action that keys a bone the rig does not have.

    The glTF exporter exports all actions in the file for a lone armature, so without this each rig's model would
    carry every other rig's clips too. It honours a per-scene skip list (Scene.gltf_action_filter, normally created
    by the "Action Filter" option in its export dialog); this fills that list and removes it again afterwards.
    """

    def __init__(self, rig):
        self.bones = {b.name for b in rig.data.bones}

    def __enter__(self):
        scene = bpy.data.scenes[0]
        self.created = not hasattr(scene, "gltf_action_filter")
        if self.created:
            import io_scene_gltf2  # the bundled glTF add-on, which defines the list's item type
            bpy.types.Scene.gltf_action_filter = bpy.props.CollectionProperty(type=io_scene_gltf2.GLTF2_filter_action)
            bpy.types.Scene.gltf_action_filter_active = bpy.props.IntProperty()
        self.saved = [(i.action, i.keep) for i in scene.gltf_action_filter]
        scene.gltf_action_filter.clear()
        for action in bpy.data.actions:
            item = scene.gltf_action_filter.add()
            item.action = action
            bones = animated_bones(action)
            item.keep = bool(bones) and bones <= self.bones
        return [i.action.name for i in scene.gltf_action_filter if i.keep]

    def __exit__(self, *exc):
        scene = bpy.data.scenes[0]
        scene.gltf_action_filter.clear()
        if self.created:
            del bpy.types.Scene.gltf_action_filter
            del bpy.types.Scene.gltf_action_filter_active
        else:
            for action, keep in self.saved:
                item = scene.gltf_action_filter.add()
                item.action, item.keep = action, keep
        return False


def export_all(context):
    blend = bpy.data.filepath
    if not blend:
        raise RuntimeError("Save the .blend first.")
    root, out_dir, config = output_dir_for(blend)
    scene = context.scene
    models = exportable_models(context, config)
    if not models:
        listed = " listed in " + CONFIG_FILE if config["only_listed"] else ""
        raise RuntimeError(f"Nothing to export: no active collection{listed} holds visible objects "
                           "(objects directly in the Scene Collection are not exported).")
    for coll, objs in models:
        rigs = [o.name for o in objs if o.type == "ARMATURE"]
        if len(rigs) > 1:
            raise RuntimeError(f"Collection '{coll.name}' has {len(rigs)} visible armatures ({', '.join(rigs)}); "
                               "a model may hold only one, or most of its actions are dropped. Hide the extra ones "
                               "or prefix their names with '_'.")
    gltf_objs = [o for coll, objs in models if not model_path(coll, root, out_dir, config).lower().endswith(".glb")
                 for o in objs]
    bad = check_textures(gltf_objs, root)
    if bad:
        raise RuntimeError(f"Save these images as files inside {config['models_dir']}/ first (not packed): "
                           + ", ".join(bad))

    frame = scene.frame_current
    scene.frame_set(scene.frame_start)  # rest pose
    selected = list(context.selected_objects)
    active = context.view_layer.objects.active
    exported = []
    try:
        for coll, objs in models:
            for o in context.view_layer.objects:
                o.select_set(False)
            for o in objs:
                o.select_set(True)
            rigs = [o for o in objs if o.type == "ARMATURE"]
            context.view_layer.objects.active = rigs[0] if rigs else objs[0]
            path = model_path(coll, root, out_dir, config)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            # Rigged: only this rig's own actions (see rig_action_filter).
            action_filter = rig_action_filter(rigs[0]) if rigs else contextlib.nullcontext()
            with action_filter:
                bpy.ops.export_scene.gltf(
                    filepath=path,
                    export_format="GLB" if path.lower().endswith(".glb") else "GLTF_SEPARATE",
                    use_selection=True,
                    export_yup=True,
                    export_apply=True,
                    export_cameras=False,
                    export_lights=False,
                    # .gltf: point at the textures where they are saved. A .glb must embed them: keeping the
                    # originals there writes each image with both a uri and an embedded copy, which glTF forbids.
                    export_keep_originals=not path.lower().endswith(".glb"),
                    # Rigged: every action as a clip, each over its own frame range, deform bones only.
                    export_animation_mode="ACTIONS" if rigs else "ACTIVE_ACTIONS",
                    export_def_bones=bool(rigs),
                    export_frame_range=False,
                )
            exported.append(coll.name)
    finally:
        scene.frame_set(frame)
        for o in context.view_layer.objects:
            o.select_set(o in selected)
        context.view_layer.objects.active = active
    return out_dir, exported


class DCL_OT_export_scene_models(bpy.types.Operator):
    bl_idname = "export_scene.dcl_models"
    bl_label = "Decentraland scene models"
    bl_description = "Export each active collection as one model to the matching assets/models folder"

    def execute(self, context):
        try:
            out_dir, names = export_all(context)
        except RuntimeError as e:
            self.report({"ERROR"}, str(e))
            return {"CANCELLED"}
        self.report({"INFO"}, f"Exported {len(names)}: {', '.join(names)} -> {out_dir}")
        return {"FINISHED"}


def menu_entry(self, context):
    self.layout.operator(DCL_OT_export_scene_models.bl_idname, text="Decentraland scene models (.gltf)")


addon_keymaps = []


def register():
    bpy.utils.register_class(DCL_OT_export_scene_models)
    bpy.types.TOPBAR_MT_file_export.append(menu_entry)
    kc = bpy.context.window_manager.keyconfigs.addon
    if kc:
        km = kc.keymaps.new(name="Window", space_type="EMPTY")
        kmi = km.keymap_items.new(DCL_OT_export_scene_models.bl_idname, "E", "PRESS", ctrl=True, shift=True)
        addon_keymaps.append((km, kmi))


def unregister():
    for km, kmi in addon_keymaps:
        km.keymap_items.remove(kmi)
    addon_keymaps.clear()
    bpy.types.TOPBAR_MT_file_export.remove(menu_entry)
    bpy.utils.unregister_class(DCL_OT_export_scene_models)


if __name__ == "__main__":
    if bpy.app.background:
        # Command line: export and exit with a status code.
        try:
            out_dir, names = export_all(bpy.context)
            print(f"Exported {len(names)}: {', '.join(names)} -> {out_dir}")
        except RuntimeError as e:
            print(f"ERROR: {e}")
            sys.exit(1)
    else:
        # Scripting tab: run once.
        out_dir, names = export_all(bpy.context)
        print(f"Exported {len(names)}: {', '.join(names)} -> {out_dir}")
