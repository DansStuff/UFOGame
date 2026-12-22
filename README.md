<div align="center">

<img src="assets/images/thumbnail_christmas.jpg" alt="NoPROBElem! Two alien crew members in Santa hats on the saucer deck, one thinking about a cow" width="100%">

# NoPROBElem!

**Crew a flying saucer with your friends. Beam up cows, probe them for samples, and whatever you do, stay away from Roswell.**

A multiplayer game for [Decentraland](https://decentraland.org), built with SDK7 and an authoritative multiplayer server.

[**▶ Play in the World `noprobelem.dcl.eth`**](https://decentraland.org/jump?realm=noprobelem.dcl.eth)

</div>

---

## How to play

Everyone aboard shares one saucer, and **your feet are the controller**.

1. **Steer by walking.** The ship tilts toward wherever the crew stands. Walk to the edge to fly that way while the little planet spins beneath you. With a crowd, the ship goes where most of the crew stands.
2. **Find the cow.** Follow the arrow to the next cow and fly over it. The beam lifts it onto the deck.
3. **Probe it.** Step into the safe zone in the middle of the deck and the camera zooms in on the probe arms. Tap the circles as they pop up. Each hit gives **every player aboard** samples, and rarer cows give more.
4. **Collect them all.** Every kind of cow you abduct fills a card in your collection. Some are rare, and any of them can turn up **golden**.

### Everything else on the planet

| | |
|---|---|
| 🌽 **Corn fields** | Fly over one to beam a cob aboard. Walk into it to eat it, but until then it weighs down that side of the ship. |
| 📰 **Newsstands** | Fly over one and the tabloids fly at your screen. |
| 🛸 **UFO landmarks** | Four famous UFO sites dot the planet. Linger over one and a countdown starts. If it hits zero you crash, and the crew wakes up strapped to a table in an underground lab while a cow in a clean-room suit looks you over. |
| 🎁 **Daily bonus** | Your first probe each day gives bonus samples: 20 on day one, up to 100 for a five-day streak. |
| 👽 **The reward** | Reach **3,000 samples** and the server sends the alien head wearable to your wallet, so you can be an alien anywhere. |

### Bring friends

The crew's size sets the **rarity multiplier**: ×1 solo, +0.5 for each extra player, up to **×3 with five aboard**. Rare cows show up more often, golden cows are more likely, and everyone earns the samples from every probe. Golden cows pay double.

---

## The herd

<table>
<tr>
<td align="center"><img src="assets/images/cows/cow.png" width="96"><br><b>Cow</b><br>1 in 3</td>
<td align="center"><img src="assets/images/cows/bow.png" width="96"><br><b>Cute Cow</b><br>1 in 5</td>
<td align="center"><img src="assets/images/cows/cowboy.png" width="96"><br><b>Cowboy Cow</b><br>1 in 6</td>
<td align="center"><img src="assets/images/cows/gentle.png" width="96"><br><b>Gentlecow</b><br>1 in 8</td>
</tr>
<tr>
<td align="center"><img src="assets/images/cows/scientist.png" width="96"><br><b>Science Cow</b><br>1 in 12</td>
<td align="center"><img src="assets/images/cows/mini.png" width="96"><br><b>Mini Cow</b><br>1 in 20</td>
<td align="center"><img src="assets/images/cows/tinfoil.png" width="96"><br><b>Tinfoil Cow</b><br>1 in 24</td>
<td align="center"><img src="assets/images/cows/christmas.png" width="96"><br><b>Christmas Cow</b><br>1 in 61 · <i>seasonal</i></td>
</tr>
</table>

<sub>Odds are for a solo player. Every kind also has a golden version (<img src="assets/images/cows/gentle_gold.png" width="20" align="absmiddle"> 1 in 5 solo). Weights live in <code>COW_TYPES</code> in <code>src/abduction/constants.ts</code>; try changes in the rarity simulator (<code>npm run cow-sim</code>) first.</sub>

---

## Running it locally

**Requirements:** Node.js 16+ and npm. [Blender](https://www.blender.org/) is only needed to rebuild models.

```bash
npm install      # also copies the DUCK UI kit's textures and fonts into assets/
npm run start    # preview in a local Explorer, server included
```

Or open the folder in the [Creator Hub](https://decentraland.org/download/creator-hub) and press **Preview**. The Creator Hub is also where the hand-placed entities in `assets/scene/main.composite` are edited.

### Scripts

| Command | What it does |
|---|---|
| `npm run start` | Preview the scene locally |
| `npm run build` | Type-check and bundle |
| `npm run deploy` | Publish to the World `noprobelem.dcl.eth` |
| `npm run server-logs` | Tail the deployed server's logs (Scene Insights) |
| `npm run season -- <normal\|christmas>` | Switch the seasonal dressing (see below) |
| `npm run cow-sim` | Build `tools/cow_rarity_sim.html`, a page for trying cow weights and luck |
| `npm run upgrade-sdk` | Install the latest `auth-server` SDK build |

### The server

Game state is server-authoritative. The headless server owns the ship's tilt, the cow, cargo, crashes and every player's save, and it checks each probe before awarding samples. This needs the **auth-server build of the SDK**, pinned exactly in `package.json` (in `devDependencies` and `overrides`). Stable `@dcl/sdk` releases don't have `isServer`, `syncEntity` or `registerMessages`, so don't swap it for `@dcl/sdk@latest`.

Wearable rewards go out through the Decentraland Rewards service. The dispenser key comes from the server environment variable `REWARDS_DISPENSER_KEY`, which goes in a local `.env` (gitignored) and is never written in code. Without it the game runs normally and simply sends no rewards.

Admin tools (force golden cows, pretend extra players, preview the reward popup) show up only for the wallets listed in `src/admin/constants.ts`, and the server checks the sender too.

### Seasons

Holiday content lives on `main` behind one switch, `SEASON` in `src/season.ts`: snow, Santa hats, presents instead of corn, a festive bunker and the Christmas Cow. Always switch with the script:

```bash
npm run season -- normal      # or: christmas
npm run season                # check that .dclignore matches the current season
```

The script also keeps the other season's models out of the deploy. A couple of things placed in the Creator Hub (the planet model and the ship's Christmas lights) are switched by hand there, and the script prints those steps.

---

## Project layout

Code is grouped **by domain, not by client and server**. `src/index.ts` calls each domain's `setup*` function and returns early on the server, and a domain that behaves differently on each side checks `isServer()` itself.

```
src/
├── index.ts          composition root
├── season.ts         SEASON switch
├── abduction/        cow kinds, rarity rolls, spawning, the beam lift
├── probing/          the probe minigame (client) and claim checks (server)
├── ship/             tilt steering, planet spin, lights, beam, snow, speed sounds
├── cargo/            corn and presents on the deck: weight, arrival, eating
├── planetProps/      corn fields, newsstands, landmark signs
├── crash/            landmark countdown, crash cutscene, bunker, skip votes
├── samples/          per-player saves: samples, cow collection, stats, daily bonus
├── rewards/          sends the wearable through the Rewards service (server)
├── camera/           saucer camera, probe close-up, intro fly-in
├── ui/               the HUD, cow window, tutorial and settings (DUCK UI kit)
├── cosmetics/        alien heads, Santa hats, nameplates, your highlight ring
├── gamestate/        synced state, server inbox, mission state machine
├── surfaceZones/     fly-over detection on the sphere (the server has no physics)
├── sphere/           pure sphere math
└── …                 admin, music, sfx, settings, tabloids, networking, player
```

Each domain keeps its own tunable numbers in its own `constants.ts`.

### Art and audio pipeline

| Path | What's there |
|---|---|
| `blender/mcp_models.blend` | Source for the ship, planet, cows, cargo, props and bunker |
| `blender/wearables5.blend` | Source for the alien head, both the wearable and the in-game version |
| `blender/scripts/` | Headless scripts that build and export models: cow variants, corn fields, the festive planet, the crash cutscene set, the skybox, the shared color palettes |
| `tools/` | Cow portrait and UI renderers, image shrinking, sound synthesis, the season switcher, the rarity simulator |
| `references/` | Full-size originals and candidate sounds and music. Kept out of deploys by `.dclignore` |

Flat-colored models share one textured palette material (8×8 swatches), so each model costs a single material and still gets Decentraland's lit shader. To recolor a face, move its UVs to another swatch.

---

## Built with

- [Decentraland SDK7](https://docs.decentraland.org/creator/), auth-server build, with an authoritative multiplayer server
- [DUCK UI Component Kit](https://github.com/stom66/dcl-ui-component-kit) (a pinned fork) for the HUD and popups
- [Scene Feedback](https://github.com/decentraland/sdk7-test-scenes) module for in-game player feedback
- [Lilita One](https://fonts.google.com/specimen/Lilita+One) font (SIL OFL)
- Blender for every model, scripted wherever possible

## Credits

Sound effects are CC0 from [Freesound](https://freesound.org), trimmed and level-matched. The ship's speed sounds and the crash sounds are synthesized by scripts in `tools/`. The music was made with Suno for this game. UI icons are from Font Awesome Free (CC BY 4.0). The full list with authors and links is in [`attributions`](attributions).

## For contributors and AI agents

[`AGENTS.md`](AGENTS.md) is the detailed design reference: every domain, sync id, constant and export script is described there. Read it before changing the code. Decentraland's SDK skills (`npx skills add decentraland/sdk-skills --all`) cover the SDK7 patterns.

<div align="center">
<sub>Made by DanL</sub>
</div>
