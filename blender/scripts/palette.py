"""
Palette materials for the flat-colored low-poly models in mcp_models.blend.

Every object gets one material whose colors come from a texture instead of per-color
materials: a textured material makes Decentraland pick its lit PBR shader (plain-color
materials were falling back to an unlit look), and it keeps one material per model.
Flat-colored models use a palette; a model whose surface needs real detail gets its
own texture map instead (the corn models: corn_field.py).

There are three palettes, each its own material and textures:
  Palette                (SWATCHES): ship cargo, cows, landmark signs, newsstand, bunker.
  Palette_Planet         (PLANET_SWATCHES): the planet terrain and the decorations its
                         Planet_Terrain geometry nodes scatter (Planet_Decorations collection).
  Palette_PlanetFestive  (PLANET_FESTIVE_SWATCHES): the Christmas planet (festive_planet.py):
                         snowy terrain and the Planet_Decorations_Festive collection; the
                         holiday present (present.py); the ship's lights (christmas_lights.py).
Swatch names are unique across palettes, so a swatch name says which palette, and so
which material, a face uses; one object takes all its swatches from one palette.

Texture layout (256 x 256, Closest sampling, saved to blender/textures/): 8 x 8 swatches
of 32 px. A face is colored by collapsing its UVs to the center of a swatch (swatch_uv).
Cell order is list order: never reorder or delete an entry, or existing UVs point at the
wrong color. None marks a free cell (painted black): reuse one or append at the end.

Three textures share that layout per palette: base color (sRGB), emission (sRGB, at
EMISSION_STRENGTH) and metal/roughness (Non-Color: G roughness, B metallic, the glTF
channel order). Palette_Transparent is Palette at 35% alpha (the Roswell sign beam).

The planet terrain is not UV-mapped by apply_palette: Planet_Terrain's "Palette UV Green",
"Palette UV Tan" and "Palette UV Bevel" nodes store swatch_uv("Planet_Green"),
("Planet_Tan") and ("Planet_GreenDark"), so update them if those cells ever move. Both planet
palettes keep their terrain colors in those cells (TERRAIN_CELLS), so one node tree draws
either planet: only the material changes.

Usage inside Blender (scripts are loaded relative to the open .blend in blender/):
    import sys; sys.path.insert(0, bpy.path.abspath("//scripts")); import palette
    palette.build()                                # images + materials, every palette
    palette.apply_palette(obj)                     # by the object's current material names
    palette.apply_palette(obj, ["Lube_Drum", ...]) # swatch per face material_index
"""

import os

import bmesh
import bpy

SIZE = 256
COLS, ROWS, CELL = 8, 8, 32
EMISSION_STRENGTH = 1.5
TRANSPARENT_ALPHA = 0.35
TEXTURE_DIR = "//textures"

# (name, base color linear, emission linear at EMISSION_STRENGTH, metallic, roughness)
SWATCHES = [
    ("A51_HangarMetal", (0.52, 0.53, 0.5), (0, 0, 0), 0, 0.8),
    ("A51_OliveDrab", (0.26, 0.29, 0.16), (0, 0, 0), 0, 0.8),
    ("A51_SteelDark", (0.12, 0.13, 0.13), (0, 0, 0), 0, 0.8),
    ("A51_FloodLamp", (1, 0.9, 0.6), (0.8, 0.72, 0.48), 0, 0.8),
    ("A51_SignWhite", (0.93, 0.93, 0.9), (0, 0, 0), 0, 0.8),
    ("A51_Beacon", (1, 0.1, 0.05), (0.8, 0.08, 0.04), 0, 0.8),
    ("A51_Concrete", (0.62, 0.6, 0.56), (0, 0, 0), 0, 0.8),
    ("A51_StripeYellow", (0.95, 0.7, 0.05), (0, 0, 0), 0, 0.8),
    ("A51_Sand", (0.74, 0.62, 0.45), (0, 0, 0), 0, 0.8),
    ("AlienSkin", (0.42, 0.46, 0.47), (0, 0, 0), 0, 0.55),
    ("AlienEye", (0.005, 0.005, 0.008), (0, 0, 0), 0, 0.08),
    ("A51_NeonGreen", (0.3, 1, 0.2), (0.24, 0.8, 0.16), 0, 0.8),
    ("A51_NeonRed", (1, 0.12, 0.08), (0.8, 0.096, 0.064), 0, 0.8),
    ("A51_Steel", (0.45, 0.47, 0.48), (0, 0, 0), 0, 0.8),
    ("A51_SignRed", (0.75, 0.06, 0.05), (0, 0, 0), 0, 0.8),
    ("A51_TextBlack", (0.03, 0.03, 0.03), (0, 0, 0), 0, 0.8),
    ("A51_BoothWindow", (1, 0.8, 0.45), (0.8, 0.64, 0.36), 0, 0.8),
    ("Sign_StoneDark", (0.36, 0.24, 0.16), (0, 0, 0), 0, 0.8),
    ("A51_FenceWire", (0.55, 0.57, 0.58), (0, 0, 0), 0, 0.8),
    ("CornKernel", (1, 0.72, 0.08), (0, 0, 0), 0, 0.45),
    ("CornHusk", (0.33, 0.58, 0.16), (0, 0, 0), 0, 0.75),
    ("Lube_Drum", (0.05, 0.2, 0.65), (0, 0, 0), 0.6, 0.35),
    ("Lube_Rim", (0.03, 0.12, 0.42), (0, 0, 0), 0.7, 0.4),
    ("Lube_Label", (0.95, 0.93, 0.88), (0, 0, 0), 0, 0.7),
    ("Lube_Stripe", (1, 0.75, 0.05), (0, 0, 0), 0, 0.6),
    ("Lube_Cap", (0.75, 0.75, 0.78), (0, 0, 0), 1, 0.3),
    ("Lube_Text", (0.85, 0.08, 0.45), (0, 0, 0), 0, 0.5),
    # Landmark-sign colors that came from the planet's (Kecksburg crater and pines, Shag Harbour dock posts).
    ("Sign_Dirt", (0.4792, 0.3232, 0.1921), (0, 0, 0), 0, 1),
    ("Santa_Red", (0.62, 0.02, 0.03), (0, 0, 0), 0, 0.95),  # the Christmas cow's Santa hat: matte velvet
    ("Santa_Fur", (0.9, 0.9, 0.88), (0, 0, 0), 0, 1),  # its fur brim and pom-pom
    ("Sign_PineNeedles", (0.07, 0.24, 0.1), (0, 0, 0), 0, 1),
    ("Sign_Bark", (0.28, 0.17, 0.09), (0, 0, 0), 0, 1),
    None,  # free
    None,  # free
    None,  # free
    ("News_Dark", (0.03, 0.03, 0.035), (0, 0, 0), 0, 0.7),
    ("News_Green", (0.05, 0.28, 0.12), (0, 0, 0), 0.3, 0.5),
    ("News_Counter", (0.35, 0.2, 0.09), (0, 0, 0), 0, 0.7),
    ("News_Mag1", (0.95, 0.75, 0.05), (0, 0, 0), 0, 0.6),
    ("News_Paper", (0.82, 0.8, 0.74), (0, 0, 0), 0, 0.9),
    ("News_Mag2", (0.1, 0.35, 0.8), (0, 0, 0), 0, 0.6),
    ("News_Red", (0.7, 0.05, 0.04), (0, 0, 0), 0, 0.6),
    ("News_Mag3", (0.85, 0.2, 0.5), (0, 0, 0), 0, 0.6),
    ("News_White", (0.9, 0.88, 0.82), (0, 0, 0), 0, 0.8),
    ("News_SignText", (1, 0.92, 0.6), (1, 0.85, 0.4), 0, 0.5),
    ("News_Twine", (0.55, 0.4, 0.2), (0, 0, 0), 0, 0.9),
    ("Sign_Sand", (0.78, 0.6, 0.4), (0, 0, 0), 0, 0.8),
    ("Sign_Stone", (0.55, 0.38, 0.26), (0, 0, 0), 0, 0.8),
    ("Sign_Trim", (0.75, 0.75, 0.78), (0, 0, 0), 0, 0.8),
    ("Sign_Panel", (0.08, 0.1, 0.18), (0, 0, 0), 0, 0.8),
    ("Sign_TextWhite", (0.95, 0.95, 0.9), (0, 0, 0), 0, 0.8),
    ("Sign_TextGlow", (0.35, 1, 0.25), (0.28, 0.8, 0.2), 0, 0.8),
    ("Sign_Post", (0.25, 0.25, 0.27), (0, 0, 0), 0, 0.8),
    ("Sign_SaucerMetal", (0.62, 0.66, 0.7), (0, 0, 0), 0, 0.8),
    ("Sign_DomeGlow", (0.3, 0.9, 1), (0.24, 0.72, 0.8), 0, 0.8),
    ("Sign_RimLights", (1, 0.75, 0.15), (0.8, 0.6, 0.12), 0, 0.8),
    ("Sign_CowWhite", (0.92, 0.9, 0.85), (0, 0, 0), 0, 0.8),
    ("Sign_CowBlack", (0.05, 0.05, 0.05), (0, 0, 0), 0, 0.8),
    ("Sign_CowPink", (0.9, 0.55, 0.55), (0, 0, 0), 0, 0.8),
    ("Sign_Cactus", (0.2, 0.45, 0.2), (0, 0, 0), 0, 0.8),
    # Abductable cow (Cow collection): its black is Sign_CowBlack, eye white Sign_CowWhite, pupils AlienEye
    ("Cow_White", (0.64, 0.64, 0.64), (0, 0, 0), 0, 0.7),
    ("Cow_Pink", (0.64, 0.141, 0.173), (0, 0, 0), 0, 0.6),
    # Crash cutscene (crash_cutscene.py): the scientist cow's surgical mask, and the bunker's surgical lamps.
    ("Lab_MaskBlue", (0.32, 0.55, 0.72), (0, 0, 0), 0, 0.85),
    ("Lab_LampGlow", (1, 0.98, 0.92), (1, 0.97, 0.9), 0, 0.3),
]

# The planet terrain (Planet_Tan ground, Planet_Green grass, Planet_GreenDark grass edge bevel) and its decorations.
PLANET_SWATCHES = [
    ("Planet_Tan", (0.4792, 0.3232, 0.1921), (0, 0, 0), 0, 1),
    ("Planet_Green", (0.0578, 0.214, 0.0772), (0, 0, 0), 0, 1),
    ("Planet_GreenDark", (0.0427, 0.1031, 0.029), (0, 0, 0), 0, 1),
    ("Planet_PineNeedles", (0.07, 0.24, 0.1), (0, 0, 0), 0, 1),
    ("Planet_Bark", (0.28, 0.17, 0.09), (0, 0, 0), 0, 1),
    ("Planet_Cactus", (0.24, 0.48, 0.2), (0, 0, 0), 0, 1),
    ("Planet_CactusFlower", (0.9, 0.35, 0.45), (0, 0, 0), 0, 1),
    ("Planet_Rock", (0.42, 0.2754, 0.1633), (0, 0, 0), 0, 1),
    ("Planet_CactusSpine", (0.9, 0.88, 0.82), (0, 0, 0), 0, 0.8),
]

# The Christmas planet. Cells 0-2 are the terrain cells of PLANET_SWATCHES (TERRAIN_CELLS): snow where the
# desert was, the forest floor a little darker, its edge bevel darker still.
PLANET_FESTIVE_SWATCHES = [
    ("Festive_Snow", (0.8, 0.85, 0.9), (0, 0, 0), 0, 0.9),
    ("Festive_Grass", (0.04, 0.16, 0.055), (0, 0, 0), 0, 1),
    ("Festive_GrassDark", (0.03, 0.075, 0.021), (0, 0, 0), 0, 1),
    ("Festive_TreeNeedles", (0.025, 0.17, 0.06), (0, 0, 0), 0, 1),
    ("Festive_TreeTrunk", (0.28, 0.17, 0.09), (0, 0, 0), 0, 1),
    ("Festive_OrnamentRed", (0.8, 0.03, 0.03), (0, 0, 0), 0.25, 0.25),
    ("Festive_OrnamentGold", (1, 0.6, 0.05), (0, 0, 0), 0.25, 0.25),
    ("Festive_OrnamentBlue", (0.04, 0.2, 0.9), (0, 0, 0), 0.25, 0.25),
    ("Festive_OrnamentSilver", (0.75, 0.77, 0.82), (0, 0, 0), 0.25, 0.25),
    ("Festive_Star", (1, 0.68, 0.06), (0.75, 0.45, 0.02), 0, 0.4),
    ("Festive_CandyRed", (0.8, 0.02, 0.03), (0, 0, 0), 0, 0.35),
    ("Festive_CandyWhite", (0.92, 0.92, 0.9), (0, 0, 0), 0, 0.35),
    ("Festive_SnowClump", (0.88, 0.92, 0.97), (0, 0, 0), 0, 0.9),
    # The holiday present (present.py): wrapping paper and ribbon.
    ("Festive_GiftWrap", (0.03, 0.32, 0.08), (0, 0, 0), 0, 0.55),
    ("Festive_GiftRibbon", (0.55, 0.008, 0.015), (0, 0, 0), 0.1, 0.35),
    # The ship's Christmas lights (christmas_lights.py): glowing bulbs on a dark green wire.
    ("Festive_BulbRed", (1, 0.08, 0.05), (1, 0.06, 0.04), 0, 0.3),
    ("Festive_BulbYellow", (1, 0.7, 0.1), (1, 0.6, 0.08), 0, 0.3),
    ("Festive_BulbGreen", (0.1, 1, 0.2), (0.08, 0.9, 0.15), 0, 0.3),
    ("Festive_BulbBlue", (0.1, 0.3, 1), (0.08, 0.25, 1), 0, 0.3),
    ("Festive_LightWire", (0.01, 0.05, 0.02), (0, 0, 0), 0, 0.6),
]

# material name: (swatches, texture file prefix)
PALETTES = {
    "Palette": (SWATCHES, "palette"),
    "Palette_Planet": (PLANET_SWATCHES, "palette_planet"),
    "Palette_PlanetFestive": (PLANET_FESTIVE_SWATCHES, "palette_planet_festive"),
}

# Cells the planet's Planet_Terrain nodes sample (see the module docstring): ground, grass, grass edge bevel.
TERRAIN_CELLS = 3
# Old material names that share another swatch's color.
ALIASES = {"Sign_Beam": "Sign_TextGlow"}
# Old materials that were see-through: their objects get Palette_Transparent.
TRANSPARENT = {"Sign_Beam"}

_WHERE = {}  # swatch name: (material name, cell index)
for _material_name, (_swatches, _prefix) in PALETTES.items():
    assert len(_swatches) <= COLS * ROWS, _material_name
    for _i, _swatch in enumerate(_swatches):
        if _swatch:
            assert _swatch[0] not in _WHERE, _swatch[0]
            _WHERE[_swatch[0]] = (_material_name, _i)
assert all(PLANET_FESTIVE_SWATCHES[i] for i in range(TERRAIN_CELLS))


def palette_of(name):
    """Name of the palette material that holds swatch name."""
    return _WHERE[ALIASES.get(name, name)][0]


def swatch_uv(name):
    i = _WHERE[ALIASES.get(name, name)][1]
    return (i % COLS + 0.5) / COLS, (i // COLS + 0.5) / ROWS


def srgb(c):
    """Linear color channel to the sRGB value stored in a byte texture."""
    c = min(max(c, 0.0), 1.0)
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def save_image(name, filename, width, height, pixels, noncolor=False):
    """Writes RGBA float pixels (stored values, rows bottom-up) to TEXTURE_DIR/filename
    and returns the image, replacing any image of that name."""
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    img = bpy.data.images.new(name, width, height, alpha=False)
    if noncolor:
        img.colorspace_settings.name = "Non-Color"
    img.pixels = pixels
    path = os.path.join(bpy.path.abspath(TEXTURE_DIR), filename)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.filepath = TEXTURE_DIR + "/" + filename
    img.source = "FILE"
    img.reload()
    return img


def _cells(swatches, color_of):
    px = [0.0] * (SIZE * SIZE * 4)
    for i, swatch in enumerate(swatches):
        if swatch is None:
            continue
        row = (list(color_of(swatch)) + [1.0]) * CELL
        x0, y0 = (i % COLS) * CELL, (i // COLS) * CELL
        for y in range(y0, y0 + CELL):
            b = (y * SIZE + x0) * 4
            px[b:b + CELL * 4] = row
    return px


def build_images(material_name="Palette"):
    swatches, prefix = PALETTES[material_name]
    return (save_image(material_name + "_BaseColor", prefix + "_basecolor.png", SIZE, SIZE,
                       _cells(swatches, lambda s: tuple(srgb(c) for c in s[1]))),
            save_image(material_name + "_Emission", prefix + "_emission.png", SIZE, SIZE,
                       _cells(swatches, lambda s: tuple(srgb(c) for c in s[2]))),
            save_image(material_name + "_MetalRough", prefix + "_metalrough.png", SIZE, SIZE,
                       _cells(swatches, lambda s: (1.0, s[4], s[3])), noncolor=True))


def _material(name, images, alpha=None):
    base, emission, metal_rough = images
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (300, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def tex(img, y):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image, t.interpolation, t.location = img, "Closest", (-600, y)
        return t

    nt.links.new(tex(base, 300).outputs["Color"], bsdf.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-300, 0)
    nt.links.new(tex(metal_rough, 0).outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(tex(emission, -300).outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = EMISSION_STRENGTH
    m.use_backface_culling = False
    if alpha is not None:
        bsdf.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    return m


def build():
    """(Re)builds every palette's images and materials (plus Palette_Transparent); returns them by name."""
    materials = {}
    for name in PALETTES:
        images = build_images(name)
        materials[name] = _material(name, images)
        if name == "Palette":
            materials["Palette_Transparent"] = _material("Palette_Transparent", images, TRANSPARENT_ALPHA)
    return materials


# MARK: Gold

# Golden cows (main Palette only): every swatch's brightness mapped onto a ramp from dark to bright gold (linear), so a cow's
# markings still read. The game puts this texture on a golden cow at runtime (GltfNodeModifiers, see
# COW_GOLDEN_MATERIAL in src/abduction/constants.ts); tools/render_cow_portraits.py renders gold portraits with it.
GOLD_DARK = (0.16, 0.075, 0.01)
GOLD_BRIGHT = (1.0, 0.72, 0.22)
GOLD_METALLIC = 0.85
GOLD_ROUGHNESS = 0.3
GOLD_RUNTIME_PATH = "//../assets/images/cows/cow_gold_palette.png"


def _gold_of(color):
    lum = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]
    t = min(1.0, lum ** 0.6)
    return tuple(srgb(d + (b - d) * t) for d, b in zip(GOLD_DARK, GOLD_BRIGHT))


def build_gold():
    """Writes the gold palette texture (textures/ and the scene's runtime copy) and the Palette_Gold material."""
    pixels = _cells(SWATCHES, lambda s: _gold_of(s[1]))
    img = save_image("Palette_Gold", "palette_gold.png", SIZE, SIZE, pixels)
    runtime = bpy.path.abspath(GOLD_RUNTIME_PATH)
    os.makedirs(os.path.dirname(runtime), exist_ok=True)
    img.save(filepath=runtime)
    m = bpy.data.materials.get("Palette_Gold") or bpy.data.materials.new("Palette_Gold")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image, t.interpolation = img, "Closest"
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = GOLD_METALLIC
    bsdf.inputs["Roughness"].default_value = GOLD_ROUGHNESS
    m.use_backface_culling = False
    m.use_fake_user = True
    return m


def apply_palette(obj, slots=None):
    """Recolors obj by face material_index and gives it the single palette material.

    slots[i] names the swatch for faces with material_index i; without slots, the
    object's current material names are used. Every slot must be in the same palette."""
    me = obj.data
    if slots is None:
        slots = [s.material.name if s.material else None for s in obj.material_slots]
    palettes = {palette_of(s) for s in slots}
    assert len(palettes) == 1, f"{obj.name} mixes palettes: {slots}"
    name = palettes.pop()
    transparent = any(s in TRANSPARENT for s in slots)
    assert not transparent or name == "Palette", f"{obj.name}: only Palette has a transparent material"
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.verify()
    for f in bm.faces:
        u, v = swatch_uv(slots[min(f.material_index, len(slots) - 1)])
        for loop in f.loops:
            loop[uv].uv = (u, v)
        f.material_index = 0
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    if transparent:
        name = "Palette_Transparent"
    me.materials.append(bpy.data.materials.get(name) or build()[name])
    return obj
