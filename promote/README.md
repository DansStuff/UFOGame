# NoPROBElem! marketing kit

Open **`index.html`** in a browser (it works offline). It has six tabs: Audience, X / Twitter, Instagram, Reddit, YouTube Shorts, and Brand & assets. Each post can be edited, previewed, copied and downloaded there. Nothing in this folder posts anything anywhere: you choose what goes out and post it yourself. The folder is in `.dclignore`, so it is never deployed.

**On a fresh clone, run `python promote/tools/build_kit.py` first.** The page reads `kit-data.js`, which the repo's `.gitignore` (`*.js`) keeps out of git. It is generated from `posts.json` and the images, so the build recreates it.

**Link:** https://decentraland.org/jump/?realm=noprobelem.dcl.eth (World `noprobelem.dcl.eth`)

**Updated 2026-12-22:** the World is live, so the coming-soon posts are launch posts now (`soon-02` to `soon-04` keep their ids, with `{LINK}`), and the `{N}`/`{DATE}` crew-night countdown (`soon-01`) is gone, as no event is planned. Tools refreshed from the updated promote-scene skill; `build_kit.py --skill <skill>/scripts` checks the copies here against it.

## What is here

| Path | What it is |
|---|---|
| `index.html` + `kit-data.js` | The kit page. `kit-data.js` is generated from `posts.json`, with the images embedded so the page works from disk |
| `posts.json` | The source for everything: the audience (each row with its source), the plan, 24 posts, brand colors and fonts, the scene descriptions |
| `copy.md` | Every post as plain text, plus the proposed scene descriptions, the audience and the plan |
| `footage-shotlist.md` | What to record in-world: the Foundation's screenshot and trailer asks, one note per footage post and Short, recording tips |
| `images/renders/` | Five 1600 px stills rendered in Blender from the scene's own models: `hero` (the beam lifting a cow), `deck` (probe arms and a cow inside the dome), `herd` (the cow kinds), `roswell` (the billboard with the saucer), `planet` (a newsstand and a corn field) |
| `images/keyart/` | The `hero` shot at 1920×1080 and 1080×1080, with no text |
| `images/social/` | Key art with the wordmark (1920×1080, 1080×1080), the X header (1500×500), three quote cards |
| `logo/` | Wordmark (transparent), lockup with the tagline, 1024 px icon |
| `tools/` | The scripts that made all of this (below) |

## Regenerate (in this order, from the scene root)

```bash
B="C:/Program Files/Blender Foundation/Blender 5.3/blender.exe"
"$B" -b --factory-startup -P promote/tools/render_shots.py -- preview      # check the previews first
"$B" -b --factory-startup -P promote/tools/render_shots.py -- final        # ~6 s per shot on the RTX 4070 SUPER
"$B" -b --factory-startup -P promote/tools/render_shots.py -- keyart
python promote/tools/make_logo.py
python promote/tools/compose_social.py
python promote/tools/build_kit.py     # after any edit to posts.json (add --skill .claude/skills/promote-scene/scripts to check the tools are current)
python promote/tools/research_venues.py shorts "decentraland free wearable"   # venue evidence (Reddit feeds now need a login)
```

## Notes

- **Seasonal:** the renders use the normal planet, so they stay usable after Christmas. `soon-02` (the Christmas Cow) uses your Christmas cover, `assets/images/navmapThumbnail.jpg`. Its last day is a `[CHECK]`.
- **Not rendered:** the crew. Players are avatars, and avatars have no model Blender can load. So the steering, beam, probing and crash-countdown moments are footage posts and Shorts, listed in `footage-shotlist.md`. Footage posts show a placeholder until you record them. The **Copy video prompt** button on each card asks an AI assistant to cut that one video. Put your recordings in `promote/footage/`.
- **The crash stays secret.** Posts show only the TOO CLOSE TO countdown, never the lab, the cow in the clean-room suit or the PROBED card.
- **Inspirations** (claw machine, gacha) are left out of the copy. They appear only in the audience notes, quoted from the GDD.
- **Handle:** the mockups show `@yourhandle`. `[CHECK]`: put your real handles in `posts.json` (`handle`) and here.
- **Scene metadata, proposed but not applied** (`copy.md` has both descriptions):
  - The deployed description still says "Wearable reward coming soon!" and links to the forum review thread. The reward is live, so `listing.short` is the proposed replacement. Redeploy after changing it, because the link card on X and Discord shows the deployed text.
  - The cover art spells the title "NoProbelem!", while `scene.json` and the posts use "NoPROBElem!". Pick one spelling for everything.
  - The thumbnail is 1920×1080, under 1 MB, and its text sits inside the central square. The Foundation also suggests a gameplay screenshot behind the logo.
  - Tags `game` and `social` are fine.
- **Creator Fund:** published games whose creator owns the World can enroll from the **Earn** tab in the Creator Hub. It pays on new Decentraland players, playtime and returning players, which is what this kit aims at. The beta season ends 2026-12-31, and 2027 plans had not been announced as of 2026-12-22.

## Marketing package (Decentraland Foundation checklist)

| Item | Status |
|---|---|
| Game name | done: NoPROBElem! (name screening not done, see Rights) |
| Category and tags | done: `game`, `social` |
| Jump-in link | done |
| Social handles | missing: `[CHECK]` (Discord in the GDD: banting_) |
| Short description | in the kit (`listing.short`), not yet in `scene.json` |
| Long description | in the kit (`listing.long`) |
| Recurring moments (UTC) | missing: none scheduled; the plan proposes a weekly crew night |
| Scene thumbnail 16:9 | done (Christmas cover, 1920×1080); the non-seasonal farm cover waits in `references/covers/thumbnail_normal.jpg` |
| In-world 16:9 screenshot with people | shot list |
| Social square 1080×1080 | in the kit |
| Event banners | not made (set `"event_banners": true` and re-run `compose_social.py` when you run events) |
| 2–4 gameplay stills | shot list |
| Trailer under 30 s, 16:9 and 9:16 | shot list (`footage-05`, `short-01`) |

## Rights

The kit only flags these. Clearing them is up to you. References: the [Decentraland Content Policy](https://decentraland.org/content) and the Decentraland brand files linked from it.

- **Title:** "NoPROBElem!" has not been checked against trademarks or other games (the GDD says "name screening: not searched").
- **Cow model:** `attributions` credits the base cow to poly.pizza (https://poly.pizza/m/5XSc2Fka3F). Check its license; if it is CC BY, credit it wherever renders of the cows are posted.
- **Music:** "UFO Arcade Groove" was generated on a Suno Pro subscription, taken out for the commercial use rights (model, prompt and Suno id in `attributions`). Use this version in trailers and Shorts, not footage recorded with the earlier tracks.
- **Christmas cover** (`navmapThumbnail.jpg`): confirm where its art came from before using it in ads or the `soon-02` post.
- **Place names:** Roswell, Area 51, Kecksburg and Shag Harbour are real places. They are used as landmarks with no logos or brands.
- **Fonts:** Lilita One (SIL OFL), shipped in `assets/fonts/`. The small text uses Windows Bahnschrift, which is a system font, so do not redistribute the file.
- **Decentraland:** the posts name Decentraland as the platform only, never as an official or partnered release, and no Decentraland logo is used.
