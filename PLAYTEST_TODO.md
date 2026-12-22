# Playtest TODO

Features to land before the playtest. We work through them one at a time.
Owner: **Claude** = Claude drafts it, you review. **Together** = complex, we design it step by step.

## Done / verify

- [x] **Mobile lighting** (Claude): fixed by the one-textured-material-per-model refactor (b8eeb28).
  - [ ] Confirm on a mobile client before the playtest.

## Claude's first draft

- [x] **Corn picked up by proximity** (Claude): replace the E-press pointer event with an automatic pickup.
  - Server-side distance check, not TriggerArea: the server has no physics, and it already owns cargo.
    Each tick, turn each player's position into ship-local space (so ship tilt doesn't matter) and
    measure the horizontal distance to the cob's long axis, not just its origin, since the cob is ~4.5 m long.
  - Remove `requestRemoveCargo` and its pointer event; the crunch SFX and removal stay the same.
  - Keep the tutorial arrow; the hover text is gone, since there's no button to press now.
- [x] **Heavier corn** (Claude): cob `weight` 2 -> 4 players (`src/cargo/constants.ts`), tune 4-5 in playtest.
- [x] **Readable tabloids** (Claude): keep the spin-in, but land close to upright
  (`TABLOID_MAX_TILT_DEGREES` 180 -> ~10).
- [ ] **Settings menu** (Claude, DUCK): a gear button next to Tutorial / Redeem Samples opens a settings popup.
  - [x] Toggle: default camera control (turns off the saucer VirtualCamera and gives the player the Explorer's own camera).
  - [x] Toggle: music on/off, on by default (first setting). Track: "UFO Arcade Groove" (made with Suno Pro; model and prompt in `attributions`). Original and earlier candidates in `references/music/`
    for your approval.
- [x] **Player highlight** (Claude): a glowing ring under **your own player only**, so you can find
  yourself in a crowd. Child of the ship, placed under you each frame, so it lies flat on the tilted deck.
- [x] **Per-player samples + progress UI** (Claude, DUCK): rough draft of the progress toward the
  3 wearable tiers.
  - Samples are **per player and persisted** (server storage, by wallet). When a cow is probed,
    everyone in the game earns the samples at once, but each keeps their own count.
  - Replaces the placeholder crew total (`samplesCollected` in `GameState`).
  - Tier thresholds are placeholders until we design the wearable reward.

## Together

- [ ] **Refine the redeem window**: battle-pass layout is in (cards over a track, alien head marker),
  needs a polish pass on sizing, spacing and the placeholder cards.

- [ ] **Point-of-interest models** (Roswell, Area 51): better models, signs readable from every angle.
- [ ] **Ship crash near POIs**: when the ship enters a POI's radius, it crashes.
  Pick an approach: move the planet relative to the ship, or actually crash the ship.
  (`surfaceZones` already detects entering the sign zones; the server only logs it today.)
- [ ] **Cow probing minigame camera**: VirtualCamera transition that frames the probing action.
  - [x] Probe shot blended with the saucer camera or the default camera (`getProbeShotBlend`).
  - [x] Enter by standing in the safe zone while the cow levitates; leave by walking out or when the cow is gone.
    The cow's pointer event is removed.
  - [x] Probing mechanic: tap/click circles in the middle of the screen; each hit claims a sample
    (server-checked), successful probes counted per player.
  - [ ] Tune circle size, timing and colors in-world; probe hit feedback (sound, effect).
  - [ ] Tune framing in-world (distance, angle, focus between cow and probe arms, dome clipping).
- [ ] **Wearable reward**: 3 tiers of probe attachment worn on the character.
  - [ ] Wearable designs (3 tiers).
  - [ ] Unlock logic and how a tier is granted.
  - [ ] Hooks into the samples progress UI above.
