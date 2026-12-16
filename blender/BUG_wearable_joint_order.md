# Bug report: Explorer binds wearable skin joints by index, not by the skin's joint list, so wearables exported from Blender 5.x attach to the wrong bones

- **Kind:** bug
- **Fingerprint:** `wearable-skin-joints-bound-by-index`
- **Skill:** wearables
- **Status:** filed 2026-12-16 via the report-sdk-issue skill. Root cause confirmed in the Unity Explorer source (`decentraland/unity-explorer`, `dev` at
  `2cfff3366`, 2026-12-16, latest tag `v0.206.0-alpha`).
  No existing issue found for "wearable bone order" or "blender joints wearable".

## Summary

A wearable GLB exported from Blender 5.x, skinned to the official avatar armature, renders on the wrong bones in the
Explorer. A head weighted 100% to `Avatar_Head` appears at the right shoulder. The same .blend exported from
Blender 4.5 LTS renders correctly. Both files are valid glTF 2.0 and describe identical skinning. The only difference is
the order the bones are listed in. The Explorer throws away the wearable's `skin.joints` (the `SkinnedMeshRenderer.bones`
array) and uses the mesh's `JOINTS_0` indices directly as indices into the avatar's own 62-bone array, so a wearable
only skins correctly if its joints are listed in exactly the avatar prefab's bone order.

## What differs between the Blender 4.5 and 5.x exports

We exported the same .blend (official `Armature` with 62 bones, plus one skinned mesh) with Blender 4.5.18
(glTF I/O v4.5.51) and Blender 5.3.0 (glTF I/O v5.3.43), then compared the two GLBs:

| | 4.5 | 5.3 |
|---|---|---|
| Children of `Avatar_Spine2` | LeftShoulder, RightShoulder, Neck | LeftShoulder, **Neck**, RightShoulder |
| Children of each hand | Thumb, Index, Middle, Ring, Pinky | Index, Middle, Pinky, Ring, **Thumb** |
| `skin.joints` order | rig order (the order the rig stores its bones) | depth-first walk over the alphabetically sorted children |
| Node array order | follows the 4.5 hierarchy | follows the 5.3 hierarchy |

Blender 5.x writes every bone's children in alphabetical order, while 4.5 keeps the rig's own child order. Because
`skin.joints` and `JOINTS_0` follow the hierarchy, the joint slots change from slot 16 onward. Everything else is the
same once the bones are matched by name:

- the inverse bind matrix of every bone
- every vertex's bone influences: each vertex's (bone name, weight) pairs
- mesh, accessors and materials

The only other differences are float rounding (1.2e-7) and the JPEG bytes.

Under the glTF 2.0 spec, `JOINTS_0` values index into `skin.joints`, and `skin.joints` refers to nodes. The spec
doesn't require any particular joint or child order, so a spec-compliant loader would render both files the same way.

## Why it matters for wearables, and evidence for index-based binding

With the 5.3 file, a head weighted to `Avatar_Head` rendered on the avatar's right shoulder in-world. That's exactly what
happens if the Explorer reads `JOINTS_0` against the 4.5 / rig order instead of resolving each index through
`skin.joints`:

| `JOINTS_0` value | Bone in the 5.3 file's `skin.joints` | Bone at that index in the fixed order |
|---|---|---|
| 36 | `Avatar_Neck` | `Avatar_RightShoulder` |
| 37 | `Avatar_Head` | `Avatar_RightArm` |

So the neck ring lands on the right shoulder and the head on the upper right arm, as observed. The Explorer source
confirms this (next section).

Impact:

- Blender 5.x is the current Blender release. Anyone who follows the docs and exports with it gets broken wearables,
  with no error from the exporter or, as far as we know, from the Builder.
- The failure only shows up in-world, so creators may think their weights are wrong.
- Any other tool that writes valid glTF with a different bone order will break the same way.
- Body-hugging wearables, which use many bones, would break across the whole body, not just at one attachment point.

## Root cause in the Explorer source

Paths are under `Explorer/Assets/DCL/AvatarRendering/` in `decentraland/unity-explorer` at `2cfff3366`.

1. **The wearable's joint list is discarded.** `AvatarShape/ComputeShader/ComputeShaderSkinning.cs`, `SetupMesh`
   (about line 197), replaces every wearable `SkinnedMeshRenderer` with a `MeshFilter` + `MeshRenderer` and calls
   `Object.Destroy(skin)`. The renderer's `bones` array, which glTFast builds from `skin.joints`, is never read. Only
   the `Mesh` survives.
2. **Bone weights and bind poses are copied as-is.** `AvatarShape/ComputeShader/BufferContainer/ComputeSkinningBufferContainer.cs`,
   `CopyAllBuffers` (line 77), copies `mesh.GetBindposes()` and `mesh.GetBoneWeights()` straight into the GPU buffers.
   Indices below `BASE_BONE_COUNT` (62, `ComputeShaderConstants.cs:14`) are not touched; only spring bone indices
   (62 and up) get an offset.
3. **The bone matrices come from the avatar, in the avatar's order.** `AvatarShape/Systems/AvatarInstantiatorSystem.cs`
   (lines 161 and 243) builds the bone array from `avatarBase.AvatarSkinnedMeshRenderer.bones`, the base avatar
   prefab's renderer, then appends spring bones. `MainPlayerPipeline.Register` / `RemoteAvatarPipeline` upload that
   array into `g_mBones` slot for slot.
4. **The shader pairs them by raw index.** `AvatarShape/Assets/ComputeShaderSkinning.compute` (lines 49 to 52):
   `mul(g_mBones[si.index0], mul(g_BindPoses[baseIndex + si.index0], vP))`.

So for a 5.3 vertex with `JOINTS_0 = 37`, the shader applies the wearable's own slot-37 inverse bind matrix
(`Avatar_Head`'s) and then the avatar's slot-37 bone transform (`Avatar_RightArm`). The head geometry is carried by the
right arm. Nothing in the path maps bones by name, so the wearable's joint order must match the avatar prefab's bone
order exactly. That order is the rig order a Blender 4.5 export happens to produce.

**Spring bones are order-sensitive too.** `Loading/Assets/AttachmentAssetUtility.cs`, `BuildSpringBoneData`
(about line 127), treats `bones[0..61]` of the wearable's renderer as the base skeleton and `bones[62..]` as spring
bones, and computes `isRoot` as `parentIdx < 62`. With Blender 5.x's alphabetical depth-first order, an extra bone
parented to, say, `Avatar_Head` is listed in the middle of the base bones instead of after them. It would be
mistaken for a base bone, and every base bone after it would shift by one slot. A 5.x wearable with spring bones is
broken twice over.

## Reproduction

1. Open the official `AvatarShape_B.blend` from the Decentraland Blender toolkit.
2. Add any mesh, weight it 100% to `Avatar_Head`, parent it to `Armature` and give it an Armature modifier.
3. Export the Armature and the mesh as GLB, with skins on and animations off:
   - once with Blender 4.5 LTS
   - once with Blender 5.x
4. Compare `skin.joints` in the two files. Slot 16 is `Avatar_LeftHandThumb1` in the 4.5 file and
   `Avatar_LeftHandIndex1` in the 5.x file.
5. Wear each GLB in-world. The 4.5 file sits on the head; the 5.x file sits on the right shoulder.

**Seen in:** Unity Explorer, in-world, 2026-12-15 (Explorer v0.206.0-alpha-main, the installed build per Player.log). The code path above is unchanged
on `dev` at `2cfff3366` (2026-12-16); `ComputeSkinningBufferContainer.cs` was last touched by the spring bones PR (#7582).

## Expected

The Explorer resolves each `JOINTS_0` index through `skin.joints` to a node, then maps that node to the avatar bone of
the same name. That way the bone order in the file doesn't matter, as the glTF spec intends.

A cheap fix fits at load time, once per cached asset, before `SetupMesh` destroys the renderer:

1. Build a name-to-slot map from `avatarBase.AvatarSkinnedMeshRenderer.bones` (62 entries).
2. For each wearable `SkinnedMeshRenderer`, build `remap[i]` = avatar slot of `smr.bones[i].name`. Bones not in the
   avatar skeleton are spring/extra bones: give them slots from 62 up, in their existing relative order.
3. If `remap` is the identity (the 4.5-ordered case), do nothing. Otherwise rewrite the mesh's `boneWeights` through
   `remap`, permute `bindposes` to match, and reorder `smr.bones` the same way so `BuildSpringBoneData` sees base bones
   first.

If a fixed order really is required instead, the Builder should reject files that don't follow it, and the wearable
docs should state it and list the order.

## Workaround

Either export wearables with Blender 4.5 LTS, or post-process the 5.x GLB
(see [`scripts/patch_glb_joint_order.py`](scripts/patch_glb_joint_order.py)). The post-process step reorders
`skin.joints` to rig order, permutes the inverse bind matrices to match, remaps every `JOINTS_n` value, and puts the
children lists and node array back in 4.5's order. Afterwards the JSON is identical to a 4.5 export. We haven't yet
confirmed a patched file in-world.

## Not yet known

- Whether the Builder's validation checks joint order.
- Whether the web/legacy Explorer behaves the same way.
- The asset bundle converter (glTFast) path was not read; we assume it keeps glTF joint order in `Mesh.boneWeights`
  and `SkinnedMeshRenderer.bones`, which is glTFast's normal behavior and matches what we saw in-world.

Answered by the source: the Explorer does not depend on node array order. Only `skin.joints` order matters (through
`JOINTS_0`, the inverse bind matrices and, for spring bones, `SkinnedMeshRenderer.bones`). The patch script's node array
reordering is harmless but not required.
