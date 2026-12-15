"""
Exports the in-game alien head (src/cosmetics/alienHead.ts) from the test wearable head in
wearables5.blend: `headModel` in the TempHead collection, the retopo mesh and the eyes joined, with
the smirk baked in. Writes assets/scene/Models/Cosmetics/alien_head.glb.

The head is placed exactly as it sits on the avatar as a wearable. `headModel` is stored in the DCL
rig's armature space (centimetres, Y up, +Z toward the face, like the DCL base meshes), so the
export moves the Avatar_Head joint to the origin and applies the armature's own object transform
(x0.01, then Y up to Blender's Z up); the glTF exporter turns that back into Y up, +Z forward.
The model's origin is then the head joint and its axes are the avatar's, which is the frame of the
AAPT_HEAD anchor the game attaches it to, so the game needs no offset, rotation or scale for it.
The copy is static: no skin, no vertex groups, no shape keys.

Run headless (never saves the .blend):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b blender/wearables5.blend --python blender/scripts/export_alien_head.py
"""

import os

import bpy
from mathutils import Matrix

SOURCE = "headModel"
ARMATURE = "Armature"
HEAD_BONE = "Avatar_Head"
NAME = "AlienHead"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "scene", "Models", "Cosmetics",
                   "alien_head.glb")


def build():
    arm = bpy.data.objects[ARMATURE]
    src = bpy.data.objects[SOURCE]
    if src.parent != arm:
        raise RuntimeError(f"{SOURCE} should be parented to {ARMATURE}")
    if src.data.shape_keys is not None:
        raise RuntimeError(f"{SOURCE} has shape keys; bake them before exporting")
    head = arm.data.bones[HEAD_BONE].head_local
    # matrix_world is stale while the rig's collection is excluded, so build the chain from the basis matrices.
    to_armature = src.matrix_parent_inverse @ src.matrix_basis
    m = arm.matrix_basis @ Matrix.Translation(-head) @ to_armature
    me = src.data.copy()
    me.name = NAME
    me.transform(m)
    me.update()
    obj = bpy.data.objects.new(NAME, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def export(obj):
    vl = bpy.context.view_layer
    for o in vl.objects:
        o.select_set(False)
    obj.select_set(True)
    vl.objects.active = obj
    path = os.path.normpath(OUT)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
    )
    print("Exported", path)


if __name__ == "__main__":
    export(build())
