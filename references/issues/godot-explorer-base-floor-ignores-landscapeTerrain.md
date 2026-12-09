# `landscapeTerrain: false` still renders the grass base floor under the scene's parcels

**Repo:** decentraland/godot-explorer
**Checked at:** `2ee318f24af7fc99d6f1a7d827aeea091aebc9a6`
**Labels (suggested):** bug, rendering, parity

## Summary

A scene whose scene.json sets `"landscapeTerrain": false` (support added in #2552) correctly loses the generated floating-island terrain, cliffs and walls. But a grass floor quad is still drawn under every parcel of the scene. `BaseFloorManager` adds these quads unconditionally and never checks the flag. The scene therefore still sits on a flat grass sheet, which is the main thing a creator turning terrain off wants gone (sky-box, space or void scenes, scenes that bring their own ground).

Unity Explorer skips landscape generation entirely when the flag is false (`Landscape.cs`, `IsLandscapeTerrainDisabledByScene`), so this is also a parity gap.

## Steps to reproduce

1. Deploy a single-scene World whose scene.json has `"landscapeTerrain": false` and no ground mesh at y=0 (I reproduced it with a 15×15-parcel world).
2. Open the World in the Godot explorer (seen on the mobile client).
3. Look down or toward the scene's edges.

**Expected:** no generated ground: no island terrain, and no grass floor under the scene's parcels.
**Actual:** the island terrain is gone, but a flat grass floor (`base_floor_material.tres`, the empty-parcel grass texture) covers every parcel of the scene, ending exactly at the scene's boundary.

## Code references

- The flag is honored only for the island terrain. `plan_regeneration` clears islands and walls and returns early, but never touches the base floor:
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/scene_fetcher.rs#L686-L695
- The flag check itself (single non-global scene, not Genesis City):
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/scene_fetcher.rs#L657-L671
- `clear_floating_islands_state` clears islands and walls, but not floors:
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/scene_fetcher.rs#L769-L779
- Floors are added for every spawned scene, with no `landscapeTerrain` check:
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/scene_fetcher.rs#L1694-L1704
- `BaseFloorManager` is created whenever floating islands are in use, which is every normal session:
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/scene_fetcher.rs#L165-L175
- `BaseFloorManager`, one grass quad per parcel of every loaded scene:
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/base_floor.rs#L13-L20
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/fetcher/base_floor.rs#L78-L96
- The flag's doc comment says it controls "the auto-generated landscape terrain … around this scene":
  https://github.com/decentraland/godot-explorer/blob/2ee318f24af7fc99d6f1a7d827aeea091aebc9a6/lib/crates/dcl_engine/src/realm/dcl_scene_entity_definition.rs#L135-L146

## Proposed fix

Hide the base floor whenever `should_disable_landscape_terrain()` is true, in the same place the islands are cleared.

The simplest robust version toggles the floor node's visibility rather than skipping `add_scene_floors`. The flag's outcome can change as scenes load (a second scene arriving turns terrain back on). If the parcels stay registered, the floor can come back without re-adding them. The floor is a `MultiMeshInstance3D` with no collision, so hiding it has no gameplay side effects.

```rust
// scene_fetcher.rs, plan_regeneration()
let disable = self.should_disable_landscape_terrain();
if let Some(floors) = &mut self.base_floor_manager {
    floors.set_visible(!disable);
}
if disable {
    self.clear_floating_islands_state();
    self.last_scene_group_hash = 0;
    return None;
}
```

Alternative: skip `add_scene_floors` in `finish_spawn` when the flag disables terrain. This needs extra handling to add the floors back if the flag stops applying later (for example, a second scene loads).

## Open question

In dynamic loading mode (deep links with dynamic loading), `finish_spawn` never schedules `plan_regeneration`, so this check would not run there. Should `landscapeTerrain: false` also hide the base floors in that mode? Unity hides all generated ground for a single scene that sets the flag.
