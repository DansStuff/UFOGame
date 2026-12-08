"""
The dotted ring drawn around each landmark's danger zone (spawnDangerRing in src/planetProps/index.ts), and
its texture textures/danger_ring_dot.png.

A ring of radius 1 around the origin (glTF: in XZ, Y up), sloped like a cone: its middle circle
is at height 0, and height drops one unit for every unit out (inner edge +WIDTH/2, outer edge
-WIDTH/2). The game scales it in X and Z to the zone's radius on the planet and in Y by that
radius times tan(zone angle), and centers it on the landmark's axis, so the band lies on the cone
that touches the sphere along the zone's edge: it follows the curved ground. Width is WIDTH of
the radius (about 1.1 m on a 37 m ring). U runs around the ring with one texture tile per segment,
and the tiles come out about square, so each one shows one round dot. The material is
alpha-clipped (glTF MASK) and emissive, so the dots glow and the gaps show the ground.

Usage inside Blender, with mcp_models.blend open:
    exec(open(bpy.path.abspath("//scripts/danger_ring.py")).read()); build()
"""

import math

import bmesh
import bpy
import numpy as np

TEXTURE = "//textures/danger_ring_dot.png"
TEX_SIZE = 64
WIDTH = 0.03
# Circumference / width, so each tile is about square.
DOTS = round(2 * math.pi / WIDTH)
COLOR = (1.0, 0.22, 0.08)
DOT_DIAMETER = 0.72  # of the tile
COLLECTION = "DangerRing"
NAME = "DangerRing"


def build_texture():
    n = TEX_SIZE
    c = (np.arange(n) + 0.5) / n - 0.5
    d = np.sqrt(c[None, :] ** 2 + c[:, None] ** 2)
    r = DOT_DIAMETER / 2
    alpha = np.clip((r - d) * n + 0.5, 0, 1)  # one pixel of antialiasing
    img = np.zeros((n, n, 4), np.float32)
    img[..., :3] = COLOR
    img[..., 3] = alpha
    name = "danger_ring_dot.png"
    im = bpy.data.images.get(name) or bpy.data.images.new(name, n, n, alpha=True)
    im.alpha_mode = "STRAIGHT"
    im.pixels.foreach_set(img.ravel())
    im.filepath_raw = bpy.path.abspath(TEXTURE)
    im.file_format = "PNG"
    im.save()
    im.filepath = TEXTURE
    return im


def _material(image):
    m = bpy.data.materials.get(NAME) or bpy.data.materials.new(NAME)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    # Round the alpha: the glTF exporter writes that as alphaMode MASK with a 0.5 cutoff.
    clip = nt.nodes.new("ShaderNodeMath")
    clip.operation = "ROUND"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    nt.links.new(tex.outputs["Alpha"], clip.inputs[0])
    nt.links.new(clip.outputs[0], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.9
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = False
    return m


def build():
    image = build_texture()
    col = bpy.data.collections.get(COLLECTION)
    if col is None:
        col = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(col)
    old = bpy.data.objects.get(NAME)
    if old:
        me = old.data
        bpy.data.objects.remove(old)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(NAME)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    r0, r1 = 1 - WIDTH / 2, 1 + WIDTH / 2
    inner, outer = [], []
    for i in range(DOTS + 1):
        a = 2 * math.pi * i / DOTS
        inner.append(bm.verts.new((r0 * math.cos(a), r0 * math.sin(a), 1 - r0)))
        outer.append(bm.verts.new((r1 * math.cos(a), r1 * math.sin(a), 1 - r1)))
    for i in range(DOTS):
        # Wound to face +Z (up on the planet).
        f = bm.faces.new([inner[i], outer[i], outer[i + 1], inner[i + 1]])
        # One tile per segment: u 0..1 around, v 0..1 across.
        for loop, (u, v) in zip(f.loops, [(0, 0), (0, 1), (1, 1), (1, 0)]):
            loop[uv].uv = (u, v)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(NAME, me)
    col.objects.link(obj)
    me.materials.append(_material(image))
    return obj
