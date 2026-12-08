"""
Bakes the newsstand's printed detail (NewsstandV2 collection) into textures/newsstand_atlas.png:
the yellow NEWSSTAND sign bands and the magazine covers in its windows and on its shelves.
Flat quads show it through the Newsstand_Atlas material; everything else is palette colored.

Laid out flat in a temporary scene (1 unit = 100 px on a 1024 px canvas, origin bottom-left)
and rendered with Workbench, flat lighting and the Standard view transform, like
a51_sign_text.py. The scene is deleted afterwards so it never reaches a glTF export.

Atlas regions (canvas units; UV = units / 10.24), each sized to the aspect of the quads that use it:
    SIGN_LONG   x 0..10.24,   y 8.96..10.24   front and back canopy bands (8:1)
    SIGN_SHORT  x 0..6.8,     y 7.6..8.875    side canopy bands (5.33:1)
    LOTTO       x 6.9..10.24, y 7.3..8.86     small sign on the front corner post (2.14:1)
    SHELF       x 0..10.24,   y 2.4..7.2      magazine wall inside the front opening (2.13:1), 8 x 3 covers
    SIDE        x 0..3.1,     y 0..2.4        side display windows (1.29:1), 3 x 2 covers
    BACK        x 3.2..10.24, y 0..2.4        back display window (2.93:1), 6 x 2 covers

Usage inside Blender, with mcp_models.blend open:
    exec(open(bpy.path.abspath("//scripts/newsstand_atlas.py")).read()); bake()
"""

import math
import random

import bpy

CANVAS = 10.24
OUTPUT = "//textures/newsstand_atlas.png"
SCENE = "_NewsstandAtlasBake"

REGIONS = {
    "SIGN_LONG": (0, 8.96, 10.24, 10.24),
    "SIGN_SHORT": (0, 7.6, 6.8, 8.875),
    "LOTTO": (6.9, 7.3, 10.24, 8.86),
    "SHELF": (0, 2.4, 10.24, 7.2),
    "SIDE": (0, 0, 3.1, 2.4),
    "BACK": (3.2, 0, 10.24, 2.4),
}

YELLOW = (0.95, 0.72, 0.04)
RED = (0.72, 0.03, 0.03)
GREEN = (0.03, 0.2, 0.08)
WHITE = (0.92, 0.9, 0.85)
BLACK = (0.02, 0.02, 0.025)
GAP = (0.05, 0.05, 0.06)

# Cover backgrounds and the title color that reads on each.
COVERS = [
    ((0.75, 0.05, 0.05), WHITE),
    ((0.95, 0.75, 0.05), BLACK),
    ((0.05, 0.25, 0.7), WHITE),
    ((0.9, 0.2, 0.5), WHITE),
    ((0.92, 0.9, 0.85), RED),
    ((0.05, 0.05, 0.05), YELLOW),
    ((0.1, 0.55, 0.25), WHITE),
    ((0.95, 0.45, 0.05), BLACK),
    ((0.45, 0.1, 0.6), YELLOW),
    ((0.3, 0.7, 0.9), BLACK),
]
TITLES = ["UFO!", "PROBED", "COWS", "TRUTH", "AREA 51", "WOW", "ALIENS", "STARS", "SPACE", "BEEF",
          "SECRET", "GOSSIP", "DAILY", "WEEKLY", "SIGHTED", "NEWS", "MOO", "TABLOID", "CORN", "SAUCER"]


def bake():
    old = bpy.data.scenes.get(SCENE)
    if old:
        _remove(old)
    scn = bpy.data.scenes.new(SCENE)
    mats = {}
    rng = random.Random(42)

    def mat(rgb):
        if rgb not in mats:
            m = bpy.data.materials.new("_ns_bake")
            m.diffuse_color = (*rgb, 1)
            mats[rgb] = m
        return mats[rgb]

    def rect(x0, y0, x1, y1, rgb, z):
        me = bpy.data.meshes.new("_ns_bake")
        me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
        me.materials.append(mat(rgb))
        scn.collection.objects.link(bpy.data.objects.new("_ns_bake", me))

    def circle(cx, cy, r, rgb, z):
        n = 20
        me = bpy.data.meshes.new("_ns_bake")
        me.from_pydata([(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n), z) for i in range(n)], [], [list(range(n))])
        me.materials.append(mat(rgb))
        scn.collection.objects.link(bpy.data.objects.new("_ns_bake", me))

    texts = []

    def text(body, x, y, size, rgb, max_w, weight=0.0):
        cu = bpy.data.curves.new("_ns_bake", "FONT")
        cu.body, cu.size, cu.offset = body, size, weight
        cu.align_x = cu.align_y = "CENTER"
        cu.materials.append(mat(rgb))
        o = bpy.data.objects.new("_ns_bake", cu)
        o.location = (x, y, 0.03)
        scn.collection.objects.link(o)
        texts.append((o, max_w))

    # canvas background
    rect(0, 0, CANVAS, CANVAS, GAP, -0.01)

    # signs: yellow band, thin red rules, red lettering
    for key, size in (("SIGN_LONG", 0.95), ("SIGN_SHORT", 0.9)):
        x0, y0, x1, y1 = REGIONS[key]
        rect(x0, y0, x1, y1, YELLOW, 0)
        rect(x0, y0 + 0.08, x1, y0 + 0.14, RED, 0.01)
        rect(x0, y1 - 0.14, x1, y1 - 0.08, RED, 0.01)
        text("NEWSSTAND", (x0 + x1) / 2, (y0 + y1) / 2, size, RED, (x1 - x0) * 0.9, 0.025)
    x0, y0, x1, y1 = REGIONS["LOTTO"]
    rect(x0, y0, x1, y1, RED, 0)
    rect(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, WHITE, 0.005)
    rect(x0 + 0.18, y0 + 0.18, x1 - 0.18, y1 - 0.18, RED, 0.01)
    text("LOTTO", (x0 + x1) / 2, (y0 + y1) / 2 + 0.05, 0.85, YELLOW, (x1 - x0) * 0.8, 0.03)

    # covers: a grid per region, a small dark gap between them
    for key, cols, rows in (("SHELF", 8, 3), ("SIDE", 3, 2), ("BACK", 6, 2)):
        x0, y0, x1, y1 = REGIONS[key]
        cw, ch = (x1 - x0) / cols, (y1 - y0) / rows
        g = 0.06
        for r in range(rows):
            for c in range(cols):
                cx0, cy0 = x0 + c * cw + g, y0 + r * ch + g
                cx1, cy1 = cx0 + cw - 2 * g, cy0 + ch - 2 * g
                bg, fg = rng.choice(COVERS)
                rect(cx0, cy0, cx1, cy1, bg, 0)
                w, h = cx1 - cx0, cy1 - cy0
                # masthead
                text(rng.choice(TITLES), (cx0 + cx1) / 2, cy1 - h * 0.14, h * 0.17, fg, w * 0.86, h * 0.006)
                # cover picture: a blob or a box, and a couple of cover lines
                pic = rng.choice(COVERS)[0]
                if pic == bg:
                    pic = fg
                if rng.random() < 0.5:
                    circle((cx0 + cx1) / 2, cy0 + h * 0.42, min(w, h) * 0.26, pic, 0.01)
                else:
                    rect(cx0 + w * 0.18, cy0 + h * 0.2, cx1 - w * 0.18, cy0 + h * 0.66, pic, 0.01)
                for i in range(2):
                    ly = cy0 + h * (0.1 + 0.06 * i)
                    rect(cx0 + w * 0.12, ly, cx1 - w * (0.12 + 0.2 * i), ly + h * 0.025, fg, 0.015)

    cam_data = bpy.data.cameras.new("_ns_bake")
    cam_data.type, cam_data.ortho_scale = "ORTHO", CANVAS
    cam = bpy.data.objects.new("_ns_bake", cam_data)
    cam.location = (CANVAS / 2, CANVAS / 2, 10)
    scn.collection.objects.link(cam)
    scn.camera = cam

    scn.render.engine = "BLENDER_WORKBENCH"
    sh = scn.display.shading
    sh.light, sh.color_type = "FLAT", "MATERIAL"
    sh.show_shadows = sh.show_cavity = sh.show_object_outline = False
    scn.display.render_aa = "32"
    scn.view_settings.view_transform, scn.view_settings.look = "Standard", "None"
    scn.render.resolution_x = scn.render.resolution_y = 1024
    scn.render.resolution_percentage = 100
    # Dither noise makes the flat-colored PNG compress badly.
    scn.render.dither_intensity = 0
    scn.render.image_settings.file_format, scn.render.image_settings.color_mode = "PNG", "RGB"
    scn.render.filepath = bpy.path.abspath(OUTPUT)
    try:
        with bpy.context.temp_override(scene=scn):
            dg = scn.view_layers[0].depsgraph
            dg.update()
            for o, max_w in texts:
                w = o.evaluated_get(dg).dimensions.x
                if w > max_w:
                    o.scale = (max_w / w,) * 3
            bpy.ops.render.render(write_still=True, scene=scn.name)
    finally:
        _remove(scn)
    img = bpy.data.images.get("newsstand_atlas.png")
    if img:
        img.reload()


def region_uv(key, u, v):
    """UV of a point at fraction (u, v) across a region."""
    x0, y0, x1, y1 = REGIONS[key]
    return ((x0 + (x1 - x0) * u) / CANVAS, (y0 + (y1 - y0) * v) / CANVAS)


def _remove(scn):
    datas = []
    for o in list(scn.collection.all_objects):
        datas.append(o.data)
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(scn)
    for d in datas:
        if d is None or d.users:
            continue
        for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras):
            if d.name in coll and coll[d.name] == d:
                coll.remove(d)
                break
    for m in list(bpy.data.materials):
        if m.name.startswith("_ns_bake") and not m.users:
            bpy.data.materials.remove(m)
