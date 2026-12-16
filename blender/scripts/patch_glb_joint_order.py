"""Put a skinned wearable GLB's bones back in the order the Decentraland Explorer expects.

Blender 5.x's glTF exporter sorts every bone's children alphabetically, so the skin's joint list
comes out as ... LeftHand, LeftHandIndex1 ..., LeftHandThumb4, Neck, Head, RightShoulder ...
The Explorer binds JOINTS_0 by index against the fixed order Blender 4.5 writes (bones in rig
order, Thumb first, Neck last), so a head weighted to Avatar_Head rendered on the right shoulder.

This rewrites the file so it matches a Blender 4.5 export:
  * skin.joints in EXPECTED_JOINTS order, with the inverse bind matrices and every JOINTS_n
    vertex index remapped to the new slots (the skinning itself is unchanged);
  * each bone's children listed in rig order;
  * the node array in 4.5's order (bones children-first, then the mesh, then Armature),
    with every node reference remapped.
Vertex data, weights, materials and textures are untouched. Patching an already-correct file
changes nothing. Extra joints (spring bones) keep their relative order after the avatar bones.

Standard library only, so it runs from plain Python or inside Blender:
    python blender/scripts/patch_glb_joint_order.py wearables/alien_head.glb [out.glb]
"""
import json
import struct
import sys

EXPECTED_JOINTS = [
    "Avatar_Hips", "Avatar_LeftUpLeg", "Avatar_LeftLeg", "Avatar_LeftFoot", "Avatar_LeftToeBase",
    "Avatar_RightUpLeg", "Avatar_RightLeg", "Avatar_RightFoot", "Avatar_RightToeBase",
    "Avatar_Spine", "Avatar_Spine1", "Avatar_Spine2",
    "Avatar_LeftShoulder", "Avatar_LeftArm", "Avatar_LeftForeArm", "Avatar_LeftHand",
    *[f"Avatar_LeftHand{f}{i}" for f in ("Thumb", "Index", "Middle", "Ring", "Pinky") for i in range(1, 5)],
    "Avatar_RightShoulder", "Avatar_RightArm", "Avatar_RightForeArm", "Avatar_RightHand",
    *[f"Avatar_RightHand{f}{i}" for f in ("Thumb", "Index", "Middle", "Ring", "Pinky") for i in range(1, 5)],
    "Avatar_Neck", "Avatar_Head",
]
RANK = {name: i for i, name in enumerate(EXPECTED_JOINTS)}

_COMPONENT = {5121: ("B", 1), 5123: ("H", 2), 5125: ("I", 4)}  # JOINTS_n index types
_COUNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read_glb(path):
    data = open(path, "rb").read()
    magic, version, _ = struct.unpack("<4sII", data[:12])
    if magic != b"glTF" or version != 2:
        raise ValueError(f"{path} is not a glTF 2.0 binary")
    jlen, jtype = struct.unpack("<I4s", data[12:20])
    if jtype != b"JSON":
        raise ValueError("first chunk is not JSON")
    gltf = json.loads(data[20:20 + jlen])
    rest = data[20 + jlen:]
    if len(rest) >= 8:
        blen, btype = struct.unpack("<I4s", rest[:8])
        if btype != b"BIN\x00":
            raise ValueError("second chunk is not BIN")
        return gltf, bytearray(rest[8:8 + blen])
    return gltf, bytearray()


def write_glb(path, gltf, binary):
    js = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    js += b" " * (-len(js) % 4)
    out = struct.pack("<I4s", len(js), b"JSON") + js
    if binary:
        binary = bytes(binary) + b"\x00" * (-len(binary) % 4)
        out += struct.pack("<I4s", len(binary), b"BIN\x00") + binary
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + len(out)) + out)


def _elements(gltf, accessor_index):
    """Yield (byte offset, struct format, component count) for each element of an accessor."""
    acc = gltf["accessors"][accessor_index]
    if "sparse" in acc or "bufferView" not in acc:
        raise ValueError(f"accessor {accessor_index} is sparse or has no bufferView; not supported")
    bv = gltf["bufferViews"][acc["bufferView"]]
    if bv.get("buffer", 0) != 0:
        raise ValueError("only the GLB's own buffer is supported")
    n = _COUNT[acc["type"]]
    return acc, bv, n


def _remap_joint_indices(gltf, binary, accessor_index, old_to_new):
    acc, bv, n = _elements(gltf, accessor_index)
    fmt, size = _COMPONENT[acc["componentType"]]
    stride = bv.get("byteStride") or n * size
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    for e in range(acc["count"]):
        off = base + e * stride
        old = struct.unpack_from(f"<{n}{fmt}", binary, off)
        struct.pack_into(f"<{n}{fmt}", binary, off, *(old_to_new[j] for j in old))


def _reorder_matrices(gltf, binary, accessor_index, new_from_old):
    acc, bv, n = _elements(gltf, accessor_index)
    if acc["componentType"] != 5126 or acc["type"] != "MAT4":
        raise ValueError("inverseBindMatrices must be float MAT4")
    stride = bv.get("byteStride") or 64
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    mats = [bytes(binary[base + i * stride:base + i * stride + 64]) for i in range(acc["count"])]
    for new_slot, old_slot in enumerate(new_from_old):
        binary[base + new_slot * stride:base + new_slot * stride + 64] = mats[old_slot]


def patch(gltf, binary):
    """Patch in place. Returns a list of human-readable changes (empty if already correct)."""
    nodes = gltf["nodes"]
    names = [n.get("name", "") for n in nodes]
    changes = []

    # 1. skins: joint order, inverse bind matrices, JOINTS_n indices
    for si, skin in enumerate(gltf.get("skins", [])):
        old = skin["joints"]
        known = sorted((j for j in old if names[j] in RANK), key=lambda j: RANK[names[j]])
        extra = [j for j in old if names[j] not in RANK]
        new = known + extra
        if new == old:
            continue
        new_from_old = [old.index(j) for j in new]
        old_to_new = {o: k for k, o in enumerate(new_from_old)}
        if "inverseBindMatrices" in skin:
            _reorder_matrices(gltf, binary, skin["inverseBindMatrices"], new_from_old)
        done = set()
        for node in nodes:
            if node.get("skin") != si or "mesh" not in node:
                continue
            for prim in gltf["meshes"][node["mesh"]]["primitives"]:
                for attr, ai in prim["attributes"].items():
                    if attr.startswith("JOINTS_") and ai not in done:
                        _remap_joint_indices(gltf, binary, ai, old_to_new)
                        done.add(ai)
        skin["joints"] = new
        first = next(k for k, (a, b) in enumerate(zip(old, new)) if a != b)
        changes.append(f"skin {si}: joint order fixed from slot {first} "
                       f"({names[old[first]]} -> {names[new[first]]}); {len(done)} JOINTS accessor(s) remapped")
        if extra:
            changes.append(f"skin {si}: {len(extra)} extra joint(s) kept after the avatar bones: "
                           f"{[names[j] for j in extra]}")

    # 2. bone children in rig order (non-bone children keep their slots)
    for ni, node in enumerate(nodes):
        ch = node.get("children")
        if not ch:
            continue
        slots = [k for k, c in enumerate(ch) if names[c] in RANK]
        bones = sorted((ch[k] for k in slots), key=lambda c: RANK[names[c]])
        new = list(ch)
        for k, c in zip(slots, bones):
            new[k] = c
        if new != ch:
            node["children"] = new
            changes.append(f"children of {names[ni]} put in rig order")

    # 3. node array: children before parents, as Blender 4.5 writes it
    order, seen = [], set()

    def visit(i):
        if i in seen:
            return
        seen.add(i)
        for c in nodes[i].get("children", []):
            visit(c)
        order.append(i)

    for scene in gltf.get("scenes", []):
        for r in scene.get("nodes", []):
            visit(r)
    order += [i for i in range(len(nodes)) if i not in seen]
    # 4.5 lists every bone first (children before parents), then the other nodes (mesh, Armature)
    joints = {j for skin in gltf.get("skins", []) for j in skin["joints"]}
    order = [i for i in order if i in joints] + [i for i in order if i not in joints]
    if order != list(range(len(nodes))):
        new_index = {old: new for new, old in enumerate(order)}
        gltf["nodes"] = [nodes[i] for i in order]
        for node in gltf["nodes"]:
            if "children" in node:
                node["children"] = [new_index[c] for c in node["children"]]
        for scene in gltf.get("scenes", []):
            scene["nodes"] = [new_index[r] for r in scene.get("nodes", [])]
        for skin in gltf.get("skins", []):
            skin["joints"] = [new_index[j] for j in skin["joints"]]
            if "skeleton" in skin:
                skin["skeleton"] = new_index[skin["skeleton"]]
        for anim in gltf.get("animations", []):
            for ch in anim.get("channels", []):
                if "node" in ch.get("target", {}):
                    ch["target"]["node"] = new_index[ch["target"]["node"]]
        changes.append("node array reordered children-first")
    return changes


def joint_names(gltf):
    names = [n.get("name", "") for n in gltf["nodes"]]
    return [names[j] for j in gltf["skins"][0]["joints"]] if gltf.get("skins") else []


def patch_file(src, dst=None):
    gltf, binary = read_glb(src)
    changes = patch(gltf, binary)
    if changes or (dst and dst != src):
        write_glb(dst or src, gltf, binary)
    return changes


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("usage: patch_glb_joint_order.py <in.glb> [out.glb]")
    result = patch_file(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    for line in result or ["already in the expected order; nothing changed"]:
        print(f"patch: {line}")
