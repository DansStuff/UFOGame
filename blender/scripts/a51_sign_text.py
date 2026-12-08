"""
Bakes the small text of the Area 51 landmark (Area51Sign collection) into
textures/a51_signs.png. The big neon AREA 51 stays modeled; anything smaller is drawn here
and shown on flat quads through the A51_Signs material, instead of as text meshes.

The text is laid out flat in a temporary scene (1 unit = 100 px on a 1024 px canvas, origin
bottom-left) and rendered with Workbench, flat lighting and the Standard view transform, so
the colors land in the PNG as given. The scene is deleted afterwards: a second scene in the
.blend would be written into every glTF export as an extra, empty scene.

Atlas regions (canvas units; UV = units / 10.24). Each textured quad's UVs point at one:
    R1 WARNING sign          x 0..7.04,     y 5.44..10.24   (A51_WarnFace)
    R2 NO PHOTOGRAPHY        x 0..7.04,     y 2.0..5.44     (A51_PhotoFace)
    R3 HANGAR 51 plate       x 7.2..10.24,  y 8.72..10.24   (A51_HangarPlate)
    R4 AUTHORIZED PERSONNEL  x 7.2..10.24,  y 6.9..8.42     (A51_AuthPlate)

Usage inside Blender, with mcp_models.blend open:
    exec(open(bpy.path.abspath("//scripts/a51_sign_text.py")).read()); bake()
"""

import bpy

CANVAS = 10.24
OUTPUT = "//textures/a51_signs.png"
SCENE = "_A51TextBake"

# Palette linear colors (palette.py): A51_SignWhite, A51_SignRed, A51_TextBlack, A51_OliveDrab, A51_StripeYellow
WHITE = (0.93, 0.93, 0.9)
RED = (0.75, 0.06, 0.05)
BLACK = (0.03, 0.03, 0.03)
OLIVE = (0.26, 0.29, 0.16)
YELLOW = (0.95, 0.7, 0.05)

# (x0, y0, x1, y1, color, z): backgrounds and bands
RECTS = [
    (0, 0, CANVAS, CANVAS, OLIVE, -0.01),
    (0, 5.44, 7.04, 10.24, WHITE, 0),
    (0, 8.896, 7.04, 10.24, RED, 0.01),
    (0, 2.0, 7.04, 5.44, WHITE, 0),
    (7.2, 8.72, 10.24, 10.24, OLIVE, 0),
    (7.2, 6.9, 10.24, 8.42, YELLOW, 0),
]
# (x0, y0, x1, y1, width, color): border frames
FRAMES = [
    (0.15, 2.15, 6.89, 5.25, 0.12, RED),
    (7.28, 8.8, 10.16, 10.16, 0.07, YELLOW),
    (7.28, 6.98, 10.16, 8.34, 0.07, BLACK),
]
# (text, center x, center y, size, color, max width, outline thickness for weight)
TEXTS = [
    ("WARNING", 3.52, 9.57, 1.0, WHITE, 6.4, 0.02),
    ("RESTRICTED AREA", 3.52, 8.25, 0.62, BLACK, 6.6, 0.015),
    ("NO TRESPASSING", 3.52, 7.55, 0.42, BLACK, 6.2, 0.005),
    ("BEYOND THIS POINT", 3.52, 7.05, 0.42, BLACK, 6.2, 0.005),
    ("USE OF DEADLY FORCE", 3.52, 6.35, 0.46, RED, 6.4, 0.012),
    ("AUTHORIZED", 3.52, 5.85, 0.46, RED, 6.4, 0.012),
    ("NO", 3.52, 4.3, 1.05, RED, 6.0, 0.02),
    ("PHOTOGRAPHY", 3.52, 3.05, 0.95, RED, 6.2, 0.02),
    ("HANGAR", 8.72, 9.86, 0.3, WHITE, 2.6, 0.01),
    ("51", 8.72, 9.22, 0.8, WHITE, 2.6, 0.03),
    ("AUTHORIZED", 8.72, 7.98, 0.38, BLACK, 2.6, 0.012),
    ("PERSONNEL", 8.72, 7.6, 0.32, BLACK, 2.6, 0.008),
    ("ONLY", 8.72, 7.27, 0.3, BLACK, 2.6, 0.008),
]


def bake():
    old = bpy.data.scenes.get(SCENE)
    if old:
        _remove(old)
    scn = bpy.data.scenes.new(SCENE)
    mats = {}

    def mat(rgb):
        if rgb not in mats:
            m = bpy.data.materials.new("_a51_bake")
            m.diffuse_color = (*rgb, 1)
            mats[rgb] = m
        return mats[rgb]

    def rect(x0, y0, x1, y1, rgb, z):
        me = bpy.data.meshes.new("_a51_bake")
        me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
        me.materials.append(mat(rgb))
        scn.collection.objects.link(bpy.data.objects.new("_a51_bake", me))

    for r in RECTS:
        rect(*r)
    for x0, y0, x1, y1, w, rgb in FRAMES:
        rect(x0, y0, x1, y0 + w, rgb, 0.01)
        rect(x0, y1 - w, x1, y1, rgb, 0.01)
        rect(x0, y0, x0 + w, y1, rgb, 0.01)
        rect(x1 - w, y0, x1, y1, rgb, 0.01)
    texts = []
    for body, x, y, size, rgb, max_w, weight in TEXTS:
        cu = bpy.data.curves.new("_a51_bake", "FONT")
        cu.body, cu.size, cu.offset = body, size, weight
        cu.align_x = cu.align_y = "CENTER"
        cu.materials.append(mat(rgb))
        o = bpy.data.objects.new("_a51_bake", cu)
        o.location = (x, y, 0.02)
        scn.collection.objects.link(o)
        texts.append((o, max_w))

    cam_data = bpy.data.cameras.new("_a51_bake")
    cam_data.type, cam_data.ortho_scale = "ORTHO", CANVAS
    cam = bpy.data.objects.new("_a51_bake", cam_data)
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
    # Dither noise makes the flat-colored PNG compress badly (855 KB with it); the GLB embeds this file.
    scn.render.dither_intensity = 0
    scn.render.image_settings.file_format, scn.render.image_settings.color_mode = "PNG", "RGB"
    scn.render.filepath = bpy.path.abspath(OUTPUT)
    try:
        with bpy.context.temp_override(scene=scn):
            # Text dimensions need an evaluated depsgraph; shrink any line wider than its region.
            dg = scn.view_layers[0].depsgraph
            dg.update()
            for o, max_w in texts:
                w = o.evaluated_get(dg).dimensions.x
                if w > max_w:
                    o.scale = (max_w / w,) * 3
            bpy.ops.render.render(write_still=True, scene=scn.name)
    finally:
        _remove(scn)
    img = bpy.data.images.get("a51_signs.png")
    if img:
        img.reload()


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
        if m.name.startswith("_a51_bake") and not m.users:
            bpy.data.materials.remove(m)
