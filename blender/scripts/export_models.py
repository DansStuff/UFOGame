"""
Re-exports the scene models built in mcp_models.blend into assets/scene/Models/.

Each target is a collection's mesh objects (minus ground discs that only exist for
renders) or a list of objects. Textures are always embedded: GLBs carry them natively,
and the .gltf target (Planet) gets its images packed into its .bin after export. Collections excluded or hidden in the view layer are
included for the export and restored afterwards, as are selection and any offset.

Usage inside Blender, with mcp_models.blend open:
    exec(open(bpy.path.abspath("//scripts/export_models.py")).read())
    export_models()                       # everything
    export_models(["Cargo/corn_cob.glb"]) # just some
"""

import json
import os

import bpy
from mathutils import Vector

MODELS_DIR = os.path.normpath(bpy.path.abspath("//../assets/scene/Models"))

# path under assets/scene/Models: collection (or a list of them) or object list, objects left out, offset. "animations" exports the
# objects' own actions: the active one and NLA stashes, not every armature action in the file (the cow clips), each
# slid to start at 0; "fps" sets the scene frame rate for that export only (this file runs at 24 for the cows).
TARGETS = {
    # The ship, from the Ship collection's children (merged in from Probe.blend). The saucer body is Ship.gltf, which
    # has no source in this file yet. All .gltf with the .bin beside them, at the paths main.composite loads.
    # Hull, rim lights, deck and its honeycomb, glass dome and the invisible floor, wall and roof colliders.
    "Base.gltf": {"collection": "_Base", "gltf_separate": True},
    # The probe arms: bones with the parts parented to them (not skinned), and the 0TPose, Idle and Probe1 clips,
    # keyed at 30 fps (Probe.blend's rate).
    "Probe1.gltf": {"objects": ["Armature", "Cube", "Cylinder.001", "Cylinder.002", "Cylinder.003", "Cylinder.004"],
                    "gltf_separate": True, "animations": True, "fps": 30},
    # Light rings: each light is arrayed around its Pivot empty (applied on export); the pivot is exported too.
    "OuterLights.gltf": {"objects": ["OuterLight", "Pivot"], "gltf_separate": True},
    "InnerLights.gltf": {"objects": ["InnerLight", "Pivot.001"], "gltf_separate": True},
    # The abduction beam (white-fade.png) and the ring that runs up it.
    "Beam.gltf": {"objects": ["Cylinder.005"], "gltf_separate": True},
    "BeamRing.gltf": {"objects": ["Torus"], "gltf_separate": True},
    # christmas_lights.py: strands of bulbs across the gaps in the glass wall, in the ship's space like Base.gltf.
    "ChristmasLights.glb": {"objects": ["ChristmasLights"]},
    # Cosmetics/alien_head.glb now comes from wearables5.blend's headModel (scripts/export_alien_head.py).
    # santa_hat.py: the players' holiday Santa hat, in the alien head's frame (origin at the head joint).
    "Cosmetics/santa_hat.glb": {"objects": ["SantaHat"]},
    "Cargo/lube_barrel.glb": {"objects": ["LubeBarrel"]},
    "Cargo/corn_cob.glb": {"objects": ["CornCob"], "to_origin": True},
    # present.py: the holiday present, both the deck cargo and the planet prop that gives it. Origin at the bottom center.
    "Cargo/present.glb": {"objects": ["Present"]},
    # Green kiosk with NEWSSTAND bands on all four sides; signs and magazine covers come from
    # textures/newsstand_atlas.png (newsstand_atlas.py). Laid out around x 110; the GLB origin is the kiosk floor center.
    "PlanetProps/newsstand.glb": {"collection": "Newsstand", "offset": (-110, 0, 0)},
    # Landmark signs: the sign is raised to the ship's deck height (about 10.3 file units, 15.4 m at the game's
    # 1.5 scale) and reads from both sides.
    "PlanetProps/roswellSign.glb": {"collection": "RoswellSign", "skip": ["Ground"]},
    # Gate, hangar and radar tower; the satellite dish is the highest point. Small text comes from
    # textures/a51_signs.png (a51_sign_text.py). Laid out around x 20 in the .blend; the GLB is centered on the footprint.
    "PlanetProps/area51Sign.glb": {"collection": "Area51Sign", "skip": ["A51_Ground"], "offset": (-21.2, -5.45, 0)},
    # Bronze acorn (kecksburg_acorn.py) buried in a crater, pines, cordon. Laid out around x 50; centered on the footprint.
    "PlanetProps/kecksburgSign.glb": {"collection": "KecksburgSign", "skip": ["KB_Ground"], "offset": (-49.95, 1.36, 0)},
    # Lighthouse, a cove with a half-sunk saucer, dock, boat and shack. Laid out around x 80; centered on the footprint.
    "PlanetProps/shagHarbourSign.glb": {"collection": "ShagHarbourSign", "skip": ["SH_Ground"], "offset": (-79.04, 2.44, 0)},
    # danger_ring.py: unit dotted ring the game scales to each landmark's danger zone
    "PlanetProps/dangerRing.glb": {"objects": ["DangerRing"]},
    "PlanetProps/cornField.glb": {"objects": ["CornField"], "to_origin": True},
    "PlanetProps/cornField_picked.glb": {"objects": ["CornField_Picked"], "to_origin": True},
    "Planet.gltf": {"objects": ["SoccerBall_GP7_7"], "gltf_separate": True},
    # festive_planet.py: the same planet (its inputs are driven from SoccerBall_GP7_7's, so PLANET_FRAME and
    # PLANET_INPUTS reach it too) in snow, with Christmas trees, candy canes, snow patches and snow clumps.
    "PlanetFestive.gltf": {"objects": ["Planet_Festive"], "gltf_separate": True},
    # crash_cutscene.py: the lab hidden inside the planet; origin at the room floor center
    "Bunker/bunker.glb": {"collection": "Bunker"},
    # festive_bunker.py: the same lab with a Christmas tree and presents where the drums and their puddle stand.
    "Bunker/bunker_festive.glb": {"collection": ["Bunker", "BunkerFestive"],
                                  "skip": ["Bunker_Barrel0", "Bunker_Barrel1", "Bunker_Barrel2", "Bunker_Puddle"]},
    # The probe cart the scientist cow wheels in; shown in the .blend beside the table (LAYOUT probe_cart), origin
    # at the foot of its pole
    "Bunker/probe_cart.glb": {"collection": "BunkerProbe", "offset": (-0.75, 1.3, 0)},
    # The planet's scatter rock on its own (4.4 cm across, centered); the crash cutscene scales it up as rubble around the wreck
    "PlanetProps/rock.glb": {"objects": ["Planet_Rock"]},
}

# The shipped planet (exported 2026-11-24) is Planet_Terrain at timeline frame 95 (its
# Rotation input is keyed to the frame) with Threshold 0.5. The .blend has since been
# saved with Threshold 0.51; change these to ship a different planet.
PLANET_FRAME = 95
PLANET_INPUTS = {"Threshold": 0.5}


def _walk(lc):
    yield lc
    for c in lc.children:
        yield from _walk(c)


def _objects(t):
    if "collection" in t:
        skip = set(t.get("skip", ()))
        names = t["collection"] if isinstance(t["collection"], (list, tuple)) else [t["collection"]]
        return [o for n in names for o in bpy.data.collections[n].objects if o.type == "MESH" and o.name not in skip]
    return [bpy.data.objects[n] for n in t["objects"]]


def _embed_images(gltf_path):
    """Moves every external image of a .gltf into its .bin as buffer views and deletes the
    image files, so the model carries its own textures (Decentraland needs them embedded)."""
    with open(gltf_path, encoding="utf-8") as f:
        gltf = json.load(f)
    if not any("uri" in img for img in gltf.get("images", [])):
        return
    folder = os.path.dirname(gltf_path)
    buffer = gltf["buffers"][0]
    bin_path = os.path.join(folder, buffer["uri"])
    with open(bin_path, "rb") as f:
        data = bytearray(f.read())
    used = set()
    for img in gltf["images"]:
        if "uri" not in img:
            continue
        path = os.path.join(folder, img.pop("uri"))
        with open(path, "rb") as f:
            png = f.read()
        used.add(path)
        data += b"\0" * (-len(data) % 4)
        gltf["bufferViews"].append({"buffer": 0, "byteOffset": len(data), "byteLength": len(png)})
        data += png
        img["bufferView"] = len(gltf["bufferViews"]) - 1
        img["mimeType"] = "image/png"
    data += b"\0" * (-len(data) % 4)
    buffer["byteLength"] = len(data)
    with open(bin_path, "wb") as f:
        f.write(data)
    with open(gltf_path, "w", encoding="utf-8") as f:
        json.dump(gltf, f, indent=1)
    for path in used:
        os.remove(path)


def _planet_inputs():
    md = bpy.data.objects["SoccerBall_GP7_7"].modifiers["Planet_Terrain"]
    ids = {it.name: it.identifier for it in md.node_group.interface.items_tree if getattr(it, "in_out", None) == "INPUT"}
    return {name: getattr(md.properties.inputs, ids[name]) for name in PLANET_INPUTS}


def export_models(only=None):
    scene, vl = bpy.context.scene, bpy.context.view_layer
    lcs = list(_walk(vl.layer_collection))
    saved_lc = {lc: (lc.exclude, lc.hide_viewport) for lc in lcs}
    for lc in lcs:
        lc.exclude = False
        lc.hide_viewport = False
    vl.update()
    saved_obj = {o: (o.hide_get(), o.select_get()) for o in vl.objects}
    planet = _planet_inputs()
    saved_planet = {k: s.value for k, s in planet.items()}
    saved_frame = scene.frame_current
    saved_fps = (scene.render.fps, scene.render.fps_base)
    done = []
    try:
        scene.frame_set(PLANET_FRAME)
        for k, s in planet.items():
            s.value = PLANET_INPUTS[k]
        for rel, t in TARGETS.items():
            if only and rel not in only:
                continue
            objs = _objects(t)
            roots = [o for o in objs if o.parent is None]
            offset = -objs[0].location.copy() if t.get("to_origin") else Vector(t.get("offset", (0, 0, 0)))
            for o in vl.objects:
                o.select_set(False)
            for o in objs:
                o.hide_set(False)
                o.select_set(True)
            vl.objects.active = objs[0]
            for o in roots:
                o.location += offset
            if "fps" in t:
                scene.render.fps, scene.render.fps_base = t["fps"], 1.0
            try:
                kw = dict(filepath=os.path.join(MODELS_DIR, *rel.split("/")), use_selection=True,
                          export_apply=True, export_yup=True, export_cameras=False,
                          export_lights=False, export_animations=bool(t.get("animations")))
                if t.get("animations"):
                    kw.update(export_anim_single_armature=False, export_anim_slide_to_zero=True)
                if t.get("gltf_separate"):
                    kw.update(export_format="GLTF_SEPARATE", export_texture_dir="tex")
                else:
                    kw.update(export_format="GLB")
                bpy.ops.export_scene.gltf(**kw)
                if t.get("gltf_separate"):
                    _embed_images(kw["filepath"])
            finally:
                scene.render.fps, scene.render.fps_base = saved_fps
                for o in roots:
                    o.location -= offset
            done.append((rel, len(objs)))
    finally:
        for k, s in planet.items():
            s.value = saved_planet[k]
        scene.frame_set(saved_frame)
        for o, (hidden, selected) in saved_obj.items():
            o.hide_set(hidden)
            o.select_set(selected)
        for lc, (exclude, hide) in saved_lc.items():
            lc.exclude = exclude
            lc.hide_viewport = hide
    return done
