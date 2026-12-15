"""
The fake sky: a box the size of the scene, centered on its origin, with its faces turned inward so
it is seen from inside, in one flat blue material with emission 1.0. Its four bottom edges are
beveled (BEVEL_SEGMENTS segments, BEVEL_WIDTH_METERS), so the floor curves up into the walls, and
it is shaded smooth.
setupSkybox (src/scene/skybox.ts) places it at the scene's center at scale 1 (built at full size so
the bevel stays round) and turns off its shadows and colliders.

It is built from scratch and exported straight to assets/scene/Models/Skybox.glb, so no .blend
holds it. Run headless:
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python blender/scripts/skybox.py
"""

import os

import bmesh
import bpy

NAME = "Skybox"
# A deep sky blue, #285F9D (was #2E6DB4, and #87CEEB before that).
COLOR_SRGB = (0x28 / 255, 0x5F / 255, 0x9D / 255)
EMISSION_STRENGTH = 1.0
# The scene's bounds (src/scene/constants.ts: SCENE_SIZE_METERS 240, SCENE_HEIGHT_LIMIT_METERS 156) less
# INSET_METERS on every side: the Explorer hides a model that crosses the scene's edge. Change them together.
INSET_METERS = 0.5
WIDTH_METERS = 240 - 2 * INSET_METERS
HEIGHT_METERS = 156 - 2 * INSET_METERS
BEVEL_WIDTH_METERS = 16.0
BEVEL_SEGMENTS = 3
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "scene", "Models", "Skybox.glb")


def _linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _material():
    color = tuple(_linear(c) for c in COLOR_SRGB) + (1.0,)
    m = bpy.data.materials.new(NAME)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Emission Color"].default_value = color
    bsdf.inputs["Emission Strength"].default_value = EMISSION_STRENGTH
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = True
    return m


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new(NAME)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    # Blender is Z-up; glTF export turns Z into Y.
    bmesh.ops.scale(bm, vec=(WIDTH_METERS, WIDTH_METERS, HEIGHT_METERS), verts=bm.verts[:])
    bottom = [e for e in bm.edges if all(v.co.z < 0 for v in e.verts)]
    assert len(bottom) == 4
    bmesh.ops.bevel(bm, geom=bottom, offset=BEVEL_WIDTH_METERS, offset_type="OFFSET",
                    segments=BEVEL_SEGMENTS, profile=0.5, affect="EDGES")
    # create_cube faces outward; flip every face so the normals point at the center.
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    # Shaded smooth: one normal per vertex, averaged over its faces.
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(_material())
    obj = bpy.data.objects.new(NAME, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def export(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.normpath(OUT)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
    )
    print("Exported", path)


if __name__ == "__main__":
    export(build())
