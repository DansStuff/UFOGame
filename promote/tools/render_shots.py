# promote-scene tool version: 2026-11-27
# Hero renders of a Decentraland scene's own GLBs for its marketing kit (headless Blender, Cycles).
# Copy to <scene>/promote/tools/render_shots.py, then rewrite the SHOTS section for this scene.
# Needs Blender 4.2 or newer (tested on 5.1): clip mode uses the EEVEE that shipped in 4.2.
#
#   B=/Applications/Blender.app/Contents/MacOS/Blender              # macOS
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"   # Windows (PowerShell: & $B ...)
#   B=blender                                                       # Linux, when it is on PATH
#   $B -b -P promote/tools/render_shots.py -- preview [shot ...]   # 480 px, 12 samples -> promote/images/preview/
#   $B -b -P promote/tools/render_shots.py -- final   [shot ...]   # 1600 px, 128 samples -> promote/images/renders/
#   $B -b -P promote/tools/render_shots.py -- keyart preview       # same at 1/4 size, 12 samples -> promote/images/preview/
#   $B -b -P promote/tools/render_shots.py -- keyart               # KEYART_SHOT at KEYART_SIZES -> promote/images/keyart/
#   $B -b -P promote/tools/render_shots.py -- clip preview shot    # 640x360 EEVEE camera move -> promote/images/preview/<shot>_clip.mp4
#   $B -b -P promote/tools/render_shots.py -- clip shot [shot ...] # 1920x1080 EEVEE, CLIP_SECONDS long -> promote/clips/<shot>.mp4
#
# Always run the preview modes first and look at every PNG before the final pass.
# Clips are only made on request, for a post video (see the skill's references/video-posts.md): the same
# shot, 16:9, with a slow camera move (CLIP_MOVE / CLIP_MOVES) rendered in EEVEE at CLIP_FPS. Nothing in
# the scene animates: no avatars, no runtime effects. A 6 s 1080p clip took about 2 minutes on Apple Silicon.
# Finals take 1-3 min each (whole-interior scenes are at the slow end): render them one or two shots
# per command, or in the background, so a shell timeout does not kill the batch half-way.
import bpy, math, sys, os, time
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # scene root
P = os.path.join(ROOT, 'promote')

# ------------------------------------------------------------------ per-scene settings (edit)
MODELS = os.path.join(ROOT, 'assets', 'scene', 'Models')   # relative GLB paths in load() resolve here
KEYART_SHOT = 'hero'                              # the shot re-rendered for key art (no text in it)
KEYART_SIZES = [(1920, 1080), (1080, 1080)]       # expanded kit: add (1080, 1350), (1080, 1920)
MONO = None                                       # font file for in-scene 3D text (signs, boards); None = first of MONO_FALLBACKS found, else Blender's default
CLIP_SECONDS = 6                                  # length of every -- clip
CLIP_FPS = 30                                     # matches the Remotion project in promote/video/
CLIP_SAMPLES = 16                                 # EEVEE TAA samples per frame; 48 looked no better and cost 3x
TIME_LIMIT = 600                                  # seconds per Cycles still (0 = none): a runaway shot stops here instead of running for hours,
                                                  # saved with fewer samples (noisier) and a WARNING line after its RENDERED line
CLIP_MOVE = dict(dolly=-0.10, orbit=4.0, rise=0.0)   # default move: push in 10 % of dist, orbit 4 deg, no rise
CLIP_MOVES = {}                                   # per-shot overrides, e.g. {'hero': dict(orbit=12, dolly=0)}

MONO_FALLBACKS = ['/System/Library/Fonts/Supplemental/Courier New Bold.ttf', r'C:\Windows\Fonts\courbd.ttf',
                  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf']
MONO = MONO or next((f for f in MONO_FALLBACKS if os.path.exists(f)), None)

# ------------------------------------------------------------------ mode
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = argv[0] if argv else 'preview'
if MODE not in ('preview', 'final', 'keyart', 'clip'):
    sys.exit('unknown mode %r: use -- preview [shot ...], -- final [shot ...], -- keyart [preview], -- clip [preview] <shot ...>' % MODE)
DRAFT = MODE == 'preview' or (MODE in ('keyart', 'clip') and 'preview' in argv[1:])
ONLY = [KEYART_SHOT] if MODE == 'keyart' else [a for a in argv[1:] if a != 'preview']
if MODE == 'clip' and not ONLY:   # every clip costs minutes; an unnamed batch outruns shell timeouts
    sys.exit('clip mode needs shot names: -- clip hero security (each 1080p clip takes 2-3 minutes)')
OUT = os.path.join(P, 'images', 'preview') + '/' if DRAFT else (
    os.path.join(P, 'clips') + '/' if MODE == 'clip' else os.path.join(P, 'images', {'final': 'renders', 'keyart': 'keyart'}[MODE]) + '/')
os.makedirs(OUT, exist_ok=True)
RES = (360 if DRAFT else 1080) if MODE == 'clip' else (480 if DRAFT else 1600)
SAMPLES = 12 if DRAFT else (160 if MODE == 'keyart' else 128)
CAM = {}   # the last camera() call, so clip mode can animate it


# ------------------------------------------------------------------ helpers
def reset(aspect=1.0, exposure=-0.7):
    """Empty Cycles scene, AgX High Contrast, near-black world. aspect = width / height.
    In clip mode the engine is EEVEE and the frame is always 16:9 (the aspect argument is ignored)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = bpy.context.scene
    if MODE == 'clip':
        aspect = 16 / 9
        try:
            scn.render.engine = 'BLENDER_EEVEE'        # Blender 5.x
        except TypeError:
            scn.render.engine = 'BLENDER_EEVEE_NEXT'   # Blender 4.2-4.5 (older Blenders are not supported)
        scn.eevee.taa_render_samples = 8 if DRAFT else CLIP_SAMPLES
        scn.eevee.use_raytracing = True
        scn.eevee.use_shadows = True
        scn.eevee.shadow_pool_size = '1024'   # a whole interior with many point lights overflows the 512 MB default
        scn.render.fps = CLIP_FPS
        scn.frame_start, scn.frame_end = 1, int(CLIP_SECONDS * CLIP_FPS)
    else:
        scn.render.engine = 'CYCLES'
        scn.cycles.samples = SAMPLES
        scn.cycles.time_limit = TIME_LIMIT   # whichever of samples or seconds comes first
        scn.cycles.use_denoising = True
        # GPU: the first Cycles backend that lists a device of its own kind (Apple METAL, NVIDIA OPTIX/CUDA,
        # AMD HIP, Intel ONEAPI); else CPU. Each backend is asked for its own list: prefs.devices holds every
        # backend's devices at once, so checking it would pick OPTIX on an AMD or Intel machine and render on the CPU.
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for backend in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try:
                devs = list(prefs.get_devices_for_type(backend))
            except Exception:   # backend not compiled into this Blender
                continue
            gpus = [d for d in devs if d.type == backend]
            if not gpus:
                continue
            prefs.compute_device_type = backend
            for d in devs:
                d.use = d.type == backend
            scn.cycles.device = 'GPU'
            print('Cycles on GPU (%s: %s)' % (backend, ', '.join(d.name for d in gpus)))
            break
        else:
            print('no GPU backend found, rendering on CPU (slower)')
    scn.render.resolution_x = int(round(RES * aspect))
    scn.render.resolution_y = RES
    scn.view_settings.view_transform = 'AgX'
    scn.view_settings.look = 'AgX - High Contrast'
    scn.view_settings.exposure = exposure
    scn.render.image_settings.file_format = 'PNG'
    world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.004, 0.008, 1)
    return scn


def haze(density=0.04, color=(0.8, 0.78, 0.7)):
    """World volume scatter: visible light shafts. 0.02 subtle, 0.06-0.07 thick."""
    wn = bpy.context.scene.world.node_tree
    vol = wn.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density'].default_value = density
    vol.inputs['Anisotropy'].default_value = 0.4
    vol.inputs['Color'].default_value = (*color, 1)
    wn.links.new(vol.outputs['Volume'], wn.nodes['World Output'].inputs['Volume'])


def bbox(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    if not pts:
        return Vector((0, 0, 0)), Vector((0, 0, 0))
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def load(path, at=(0, 0, 0), rot=0, scale=1.0, align_long_x=False, anchor='bottom'):
    """Import a GLB under an empty, normalised by its world bounding box so its footprint centre sits
    at `at` (Blender coords: X right, Y away from camera at az=0, Z up). anchor='bottom' puts the
    lowest point on at[2]; 'center' centres it vertically. align_long_x turns long pieces (walls,
    benches, counters) so their long axis runs along X before `rot` (degrees, about Z) is applied."""
    if not os.path.isabs(path):
        path = os.path.join(MODELS, path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    # The engine strips *_collider meshes to physics; Blender renders them as white boxes. Drop them.
    for o in [o for o in new if '_collider' in o.name.lower()]:
        bpy.data.objects.remove(o, do_unlink=True)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(os.path.basename(path) + '_root', None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None or o.parent not in new:
            o.parent = root
    bpy.context.view_layer.update()
    lo, hi = bbox(new)
    if align_long_x and (hi.y - lo.y) > (hi.x - lo.x):
        rot += 90
    root.rotation_euler = (0, 0, math.radians(rot))
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    lo, hi = bbox(new)
    c = (lo + hi) / 2
    dz = lo.z if anchor == 'bottom' else c.z
    root.location = (at[0] - c.x, at[1] - c.y, at[2] - dz)
    bpy.context.view_layer.update()
    return new


def room(floor, wall=None, ceiling=None, tile=8.0, back_y=5.0, centre_wall=None, ceiling_z=6.0):
    """A 3x3 patch of the scene's floor tiles centred on the origin (tiles at -tile/0/+tile, so no seam
    runs through the middle of the shot), a back wall at y=back_y made of three pieces, and an optional
    ceiling row. Put a doorway piece in `centre_wall`; never stack it in front of a plain wall."""
    objs = []
    for x in (-tile, 0, tile):
        for y in (-tile, 0, tile):
            objs += load(floor, (x, y, 0))
    if wall:
        for x in (-tile, tile):
            objs += load(wall, (x, back_y, 0), align_long_x=True)
        objs += load(centre_wall or wall, (0, back_y, 0), align_long_x=True)
    if ceiling:
        for x in (-tile, 0, tile):
            objs += load(ceiling, (x, 0, ceiling_z))
    return objs


def light_area(loc, energy=400, color=(1.0, 0.93, 0.78), size=(4.0, 0.6), rot=(0, 0, 0)):
    """Rectangular area light. Overhead fluorescent: loc z just under the ceiling, rot (0,0,0).
    Backlight through a doorway: behind the opening, rot=(radians(90),0,0), big size, high energy."""
    bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
    a = bpy.context.active_object.data
    a.shape = 'RECTANGLE'; a.size = size[0]; a.size_y = size[1]; a.energy = energy; a.color = color
    return bpy.context.active_object


def light_point(loc, energy=600, color=(1, 0.1, 0.06), radius=0.8):
    bpy.ops.object.light_add(type='POINT', location=loc)
    l = bpy.context.active_object.data
    l.energy = energy; l.color = color; l.shadow_soft_size = radius
    return bpy.context.active_object


def _pose(target, az, el, dist):
    az_r, el_r = math.radians(az), math.radians(el)
    d = Vector((math.cos(el_r) * math.sin(az_r), -math.cos(el_r) * math.cos(az_r), math.sin(el_r)))
    pos = Vector(target) + d * dist
    return pos, (Vector(target) - pos).to_track_quat('-Z', 'Y').to_euler()


def camera(target, az=0, el=12, dist=6.0, lens=40, fstop=4.0, focus=None):
    """Camera looking at `target`. az=0 looks along +Y from the -Y side; positive az orbits
    counter-clockwise seen from above. el in degrees above the target. DOF focused on the target.
    Clip mode animates this camera along CLIP_MOVE from the pose given here."""
    pos, rot = _pose(target, az, el, dist)
    bpy.ops.object.camera_add(location=pos)
    cam = bpy.context.active_object
    cam.rotation_euler = rot
    cam.data.lens = lens
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = focus or dist
    cam.data.dof.aperture_fstop = fstop
    bpy.context.scene.camera = cam
    CAM.update(obj=cam, target=Vector(target), az=az, el=el, dist=dist, focus=focus)
    return cam


def text(body, at, size=0.5, color=(1, 0.6, 0.1), emit=6.0, font=MONO, rot=(90, 0, 0), align='CENTER'):
    """Emissive 3D text, e.g. to fill a sign or departures board the scene fills at runtime."""
    bpy.ops.object.text_add(location=at, rotation=tuple(math.radians(r) for r in rot))
    t = bpy.context.active_object
    t.data.body = body; t.data.size = size
    if font:   # None: Blender's built-in font
        t.data.font = bpy.data.fonts.load(font)
    t.data.align_x = align; t.data.align_y = 'CENTER'
    m = bpy.data.materials.new('txt'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = emit
    t.data.materials.append(m)
    return t


def render_clip(name):
    """Keyframe the shot's camera from its pose to pose + CLIP_MOVE and render CLIP_SECONDS of H.264."""
    scn = bpy.context.scene
    cam, mv = CAM['obj'], {**CLIP_MOVE, **CLIP_MOVES.get(name, {})}
    n = scn.frame_end
    for frame, k in ((1, 0.0), (n, 1.0)):
        dist = CAM['dist'] * (1 + mv['dolly'] * k)
        pos, rot = _pose(CAM['target'], CAM['az'] + mv['orbit'] * k, CAM['el'] + mv['rise'] * k, dist)
        cam.location, cam.rotation_euler = pos, rot
        cam.data.dof.focus_distance = (CAM['focus'] or CAM['dist']) * dist / CAM['dist']
        cam.keyframe_insert('location', frame=frame)
        cam.keyframe_insert('rotation_euler', frame=frame)
        cam.data.dof.keyframe_insert('focus_distance', frame=frame)
    scn.frame_set(1)
    if hasattr(scn.render.image_settings, 'media_type'):   # Blender 5+
        scn.render.image_settings.media_type = 'VIDEO'
    scn.render.image_settings.file_format = 'FFMPEG'
    scn.render.ffmpeg.format = 'MPEG4'
    scn.render.ffmpeg.codec = 'H264'
    scn.render.ffmpeg.constant_rate_factor = 'HIGH'
    scn.render.ffmpeg.gopsize = CLIP_FPS
    scn.render.use_file_extension = True
    suffix = '_clip' if DRAFT else ''
    scn.render.filepath = OUT + name + suffix + '.mp4'
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    # Blender may append the frame range to a movie file name; normalise to <name>.mp4.
    made = [f for f in os.listdir(OUT) if f.startswith(name + suffix) and f.endswith('.mp4')]
    for f in made:
        if f != name + suffix + '.mp4':
            os.replace(OUT + f, OUT + name + suffix + '.mp4')
    print('RENDERED %s (%.0f s, %d frames at %dx%d)' % (OUT + name + suffix + '.mp4', time.time() - t0, n,
                                                       scn.render.resolution_x, scn.render.resolution_y))


def render(name):
    scn = bpy.context.scene
    if MODE == 'clip':
        return render_clip(name)
    if MODE == 'keyart':
        for w, h in KEYART_SIZES:
            scn.render.resolution_x, scn.render.resolution_y = (w // 4, h // 4) if DRAFT else (w, h)
            scn.render.filepath = OUT + '%s_%dx%d.png' % (name, w, h)
            still()
        return
    scn.render.filepath = OUT + name + '.png'
    still()


def still():
    """One Cycles still to scn.render.filepath. Cycles stops silently at TIME_LIMIT with fewer samples than
    SAMPLES, so a shot that took that long gets a WARNING: lower its cost or raise TIME_LIMIT before shipping it."""
    scn = bpy.context.scene
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    took = time.time() - t0
    print('RENDERED %s (%.0f s)' % (scn.render.filepath, took))
    if TIME_LIMIT and took >= TIME_LIMIT:
        print('WARNING: %s hit TIME_LIMIT (%d s): fewer samples than SAMPLES=%d, expect noise. Lower the shot cost or raise TIME_LIMIT.'
              % (scn.render.filepath, TIME_LIMIT, SAMPLES))


# ------------------------------------------------------------------ SHOTS (NoPROBElem!)
# The scene's own layout (assets/scene/main.composite): the planet's center sits SHIP_Z below the saucer
# (Base.gltf at DCL y 65.4, the planet at y -47), every ship part is a child of the saucer at identity,
# the four probe arms stand 3.5 m from the center. Blender here: planet center at the origin, Z up, the
# saucer at (0, 0, SHIP_Z). Scales from src/: cows 0.45 (mini 0.45 * 0.25), landmark signs 1.5,
# newsstand 2, corn field 2.5. Avatars (the crew) are AvatarShapes and cannot be rendered: footage only.
SHIP_Z = 112.4
SKY = (0x28 / 255, 0x5F / 255, 0x9D / 255)   # the Skybox.glb blue, #285F9D (blender/scripts/skybox.py)
COW_SCALE = 0.45


def srgb_to_lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def daylight(exposure=0.0, sun=4.0, sky=1.0, az=35, el=50):
    """The game's look: flat blue sky (lights the scene too) and a warm sun. Overrides reset()'s night world."""
    scn = bpy.context.scene
    scn.view_settings.look = 'AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [
        i.identifier for i in scn.view_settings.bl_rna.properties['look'].enum_items] else 'None'
    scn.view_settings.exposure = exposure
    bg = scn.world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*srgb_to_lin(SKY), 1)
    bg.inputs['Strength'].default_value = sky
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(90 - el), 0, math.radians(az)))
    l = bpy.context.active_object.data
    l.energy = sun; l.color = (1.0, 0.95, 0.85); l.angle = math.radians(3)


def raw(path, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, quat=None):
    """Import a model as authored (no re-centring, unlike load()), under an empty at loc / rot (degrees XYZ) / scale.
    Drops *_collider meshes and the hidden bone-shape Icosphere the importer adds for rigs."""
    if not os.path.isabs(path):
        path = os.path.join(MODELS, path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in [o for o in bpy.data.objects if o not in before]:
        if '_collider' in o.name.lower() or o.name.startswith('Icosphere'):
            bpy.data.objects.remove(o, do_unlink=True)
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(os.path.basename(path) + '_root', None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None or o.parent not in new:
            o.parent = root
    root.location = loc
    if quat is not None:
        root.rotation_mode = 'QUATERNION'; root.rotation_quaternion = quat
    else:
        root.rotation_euler = tuple(math.radians(r) for r in rot)
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    return root


PLANET = []


def planet():
    root = raw('Planet.gltf')
    PLANET[:] = [o for o in root.children_recursive if o.type == 'MESH']
    return root


def ship(z=SHIP_Z, beam=False, tilt=(0, 0)):
    """The saucer with its probe arms and lights (and the beam). tilt = (x, y) degrees, the crew-at-one-edge lean."""
    root = bpy.data.objects.new('ShipRig', None)
    bpy.context.scene.collection.objects.link(root)
    parts = ['Base.gltf', 'OuterLights.gltf', 'InnerLights.gltf'] + (['Beam.gltf', 'BeamRing.gltf'] if beam else [])
    for p in parts:
        raw(p).parent = root
    for i, (x, y) in enumerate(((3.5, 0), (-3.5, 0), (0, 3.5), (0, -3.5))):
        arm = raw('Probe1.gltf', loc=(x, y, 0.35), rot=(0, 0, [0, 180, -90, 90][i]))
        arm.parent = root
    root.location = (0, 0, z)
    root.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), 0)
    bpy.context.view_layer.update()
    return root


def surface(direction):
    """Point on the planet's surface along a direction from its center (ray cast inward from 200 m out)."""
    d = Vector(direction).normalized()
    best = None
    for o in PLANET:   # the planet only: a scene ray cast from above hits the saucer first
        inv = o.matrix_world.inverted()
        start = inv @ (d * 200)
        hit, loc, nrm, idx = o.ray_cast(start, (inv.to_3x3() @ -d).normalized())
        if hit:
            w = o.matrix_world @ loc
            if best is None or w.length > best.length:
                best = w
    return (best if best is not None else d * 97), d


def on_planet(path, polar, az, scale=1.0, yaw=0.0, lift=0.0):
    """Stand a model on the planet: polar = degrees from the top (under the ship), az = bearing in degrees.
    The model's up is the surface normal; yaw turns it about that normal."""
    pr, ar = math.radians(polar), math.radians(az)
    d = Vector((math.sin(pr) * math.sin(ar), -math.sin(pr) * math.cos(ar), math.cos(pr)))
    p, d = surface(d)
    q = Vector((0, 0, 1)).rotation_difference(d) @ __import__('mathutils').Quaternion((0, 0, 1), math.radians(yaw))
    return raw(path, loc=p + d * lift, quat=q, scale=scale)


def cow(path, loc, yaw=0.0, scale=COW_SCALE, pitch=0.0):
    """A cow, origin at its bounding-box center (2.506 * scale above the hooves)."""
    return raw('Abductable/' + path, loc=loc, rot=(pitch, 0, yaw), scale=scale)


def shot_hero():
    """Key art: the saucer low over the planet's curve, beam on, a cow rising into it. Seen from below the
    rim so the dome and the lights read, with sky above for the wordmark."""
    reset(); daylight(exposure=0.1, sun=3.5, sky=1.1, az=-40, el=35)
    planet()
    ship(beam=True, tilt=(0, 5))
    cow('cow.glb', (0, 0, SHIP_Z - 9), yaw=75, pitch=-10)
    camera((2.5, 0, SHIP_Z - 4), az=-28, el=-5, dist=52, lens=40, fstop=11)
    render('hero')


def shot_deck():
    """The deck under the dome: the four probe arms around the middle and a cow levitating over them."""
    reset(); daylight(exposure=0.2, sun=3.0, sky=1.2, az=20, el=60)
    planet()
    ship()
    cow('cow_gentle.glb', (0, 0, SHIP_Z + 3.4), yaw=60)
    camera((0, 0, SHIP_Z + 2.6), az=-35, el=12, dist=11, lens=24, fstop=8)
    render('deck')


def shot_herd():
    """The collection: the cow kinds in a staggered line on the grass, three-quarter view, the mini cow in front."""
    reset(); daylight(exposure=0.1, sun=3.5, sky=1.1, az=-30, el=40)
    planet()
    top, _ = surface((0, 0, 1))
    herd = ['cow_tinfoil.glb', 'cow_cowboy.glb', 'cow_bow.glb', 'cow_gentle.glb', 'cow_scientist.glb', 'cow.glb']
    for i, f in enumerate(herd):
        x, y = (i - 2.5) * 3.0, (i % 2) * 2.0
        z = surface(Vector((x, y, 97)))[0].z
        cow(f, (x, y, z + 2.506 * COW_SCALE), yaw=-35 + (i % 3) * 8)
    zm = surface(Vector((1.2, -4.5, 97)))[0].z
    cow('cow.glb', (1.2, -4.5, zm + 2.506 * COW_SCALE * 0.25), yaw=-20, scale=COW_SCALE * 0.25)
    camera((0, 0.5, top.z + 2.6), az=0, el=4, dist=16, lens=30, fstop=5)
    render('herd')


def shot_roswell():
    """The danger: the Roswell sign inside its dotted danger ring, the saucer drifting in overhead.
    The countdown is UI and the crash is footage-only, so the still only promises trouble."""
    reset(); daylight(exposure=0.1, sun=3.5, sky=1.1, az=60, el=30)
    planet()
    sign = on_planet('PlanetProps/roswellSign.glb', polar=14, az=0, scale=1.5, yaw=0)
    ship(tilt=(-14, 0))
    p = sign.location
    camera((p.x, p.y + 6, p.z + 12), az=0, el=4, dist=48, lens=35, fstop=11)
    render('roswell')


def shot_planet():
    """Things to fly over: a newsstand and a corn field on the planet, the saucer's rim overhead."""
    reset(); daylight(exposure=0.1, sun=3.5, sky=1.1, az=-50, el=40)
    planet()
    ship()
    ns = on_planet('PlanetProps/newsstand.glb', polar=17, az=10, scale=2, yaw=180)
    on_planet('PlanetProps/cornField.glb', polar=19, az=1, scale=2.5, yaw=30)
    on_planet('PlanetProps/cornField.glb', polar=18.5, az=-5, scale=2.5, yaw=80)
    p = ns.location
    camera((p.x - 2, p.y + 4, p.z + 9), az=-15, el=2, dist=34, lens=32, fstop=11)
    render('planet')


SHOTS = {
    'hero': shot_hero,
    'deck': shot_deck,
    'herd': shot_herd,
    'roswell': shot_roswell,
    'planet': shot_planet,
}

for name, fn in SHOTS.items():
    if ONLY and name not in ONLY:
        continue
    print('=== shot', name)
    fn()
