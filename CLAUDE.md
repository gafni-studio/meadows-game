# Meadows: working notes for Claude

A Phaser 3 + TypeScript + Vite browser MMORPG. Oded decides the design; the designer/producer writes one spec per release in `planning/vX.Y.Z.md`; you implement it. Read `STATUS.md` for the live version and what is in flight.

## Release workflow

1. Read the issue and its `planning/vX.Y.Z.md`. For quest, NPC, dialogue or area work, read `docs/lore/` first (start with `README.md` and `world.md`). Each release is specified by exactly one such file: build exactly that. Specs give design, rules and numbers, not implementation: interpret, and ask on the issue only when something is truly unclear or conflicts with the game.
2. Implement. Data changes go straight into `data/*.json` (see Data).
3. Add or adjust a **fast test** only where you changed *logic* (quests, rules, data invariants). One short case per new rule.
4. Run `npm run verify` before opening the PR. It must pass.
5. Bump `"version"` in `package.json`, write a short `docs/vX.Y.Z.md` (what changed, judgment calls, gaps) and add a section at the top of `CHANGELOG.md`. Update `STATUS.md` briefly.
6. Open a **PR to main**. Do not push to main yourself; the producer reviews and merges. Every push to main deploys to itch.io (`odedgafni/meadows:html5`).

## Standing rules

- **Animation clips:** never edit or overwrite existing clips. New versions get numbered names (`idle_1`, `run_1`, ...). `animations/<asset>.json` is written by the Animation Studio; Oded owns the poses.
- **Art:** everything under `art-direction/` is source material. Use it as is; don't repaint or alter it.
- **Clip mapping:** which clip plays when, for every rigged character, lives in one place: `src/anim/clipMap.ts`. Change clip choices there only.
- **Older zones are frozen:** never change the zones before Solhaven (Sunny Pasture through Stag's Hollow, the Meadows, Dirt Banks / Cave and the Whisperwood areas; their kits draw through `terrainV96` in `kit.ts`) unless Oded names them specifically.
- **Keep runs efficient:** no long-running smoke tests, manual playthroughs, one-off browser scripts or long browser sessions. `npm run verify` is the check. Use `grep` instead of re-reading big files.

## Commands

| | |
| --- | --- |
| `npm run verify` | typecheck + tests + build + short boot smoke (~30 s). Run before every PR |
| `npm test` / `npm run check` | fast Vitest logic tests / typecheck + tests |
| `npm run shots -- <skill>` | contact sheets in `shots/` (needs a build); only if a spec asks |
| `npm run studio` | Animation Studio dev server (port 5180); `studio:build` builds it for GitHub Pages |

## Where things live

| File | Owns |
| --- | --- |
| `docs/lore/` | world lore canon: `README.md` (index, reveal rules, open threads), `world.md`, one file per zone (`zones/`), NPC (`npcs/`) and quest (`quests/`), `creatures.md` |
| `data/*.json` | all tabulated design: items, monsters, drops, skills, costs, gear, quests (`skill_quests`), dialogue (`quest_dialogue`), NPCs, map spawns, formulas |
| `src/data/db.ts` | typed access to the JSON |
| `src/data/assumptions.ts` | numbers the sheet never had: cooldowns, mob speed/AI, contact, projectiles, knockback |
| `src/systems/Quests.ts`, `quests/maps.ts`, `quests/state.ts` | quest engine: start/advance/complete, step mechanics (`TALKSTEP`, `HUNT`, `COLLECT`, `REACH`, ...), quest state (`setState`); v0.5.92: `talk` puts accepted steps before offers, `PAGE_VARIANT` (e.g. Orion's `:met` pages), `HUNT_AREA` / `GATHER_AREA` tracker areas |
| `src/systems/quests/greetings.ts` | v0.5.92 NPC chat lines (`GREETINGS`, moved out of `Quests.ts`) |
| `src/systems/quests/migrate.ts` | v0.5.101 old-save steps for the Solhaven quests (`migrateSolhaven`: v0.5.92 reset, v0.5.101 cut / changed ram and hawk quests, `CUT_LINES`) |
| `src/systems/solhaven.ts` | v0.5.37 Solhaven rules: Lv 10 gate (`gateOpen`), the four sealed spoke arches (`SPOKES`); geometry is `AREAS.solhaven` (`terraces()` builds the stair blocks), `ql_sol_*` quests |
| `src/systems/Forge.ts` | v0.5.44 Torin's forge: Pilgrim's gear recipes (`data/forge_recipes.json`), opens after `ql_pa_hides`; window is `ui/panels/upgrade.ts` |
| `src/systems/shop.ts`, `ui/panels/shopActions.ts` | v0.5.76 shop rules: one-time stock (`stock: "once"`, `p.shopOnce` per vendor), quest-starter sell rules; the shop's Buy / Sell clicks |
| `src/systems/travel.ts` | v0.5.29 fast travel: stops (town, Whisperwood Camp, Shrine Camp), `visited_<area>` flags, `destinations()` |
| `src/systems/combatFeel.ts` | v0.5.18 combat feel numbers and pure rules (chain, aim, buffer, dash), `?combat=classic` switch |
| `src/systems/Player.ts`, `Skills.ts`, `Bar.ts`, `Passives.ts` | stats/inventory, skills and Paths, hotbar slots, passive trees; v0.5.84 attribute gates (`P.gateFor`), branch damage % (`Sk.skillDamagePct`), real cooldowns (`Sk.cooldownFor`), melee bonus (`Pa.meleeAttack`); v0.5.89 Hunter tree shape (`Pa.HUNTER_PREV`, `HUNTER_PATHS`); v0.5.96 standalone nodes (`HUNTER_STANDALONE`) |
| `src/systems/Upgrade.ts`, `ui/panels/upgrade.ts` | gear upgrades (+1..+5), family synergies; data in `gear_upgrades` / `gear_synergies` |
| `src/systems/upgradeRecipe.ts`, `src/data/gearValue.ts` | v0.5.94 gear level (`gear.level`, internal): generated upgrade recipes (pool, hash pick, kill budget); gear buy / sell value and premiums |
| `src/systems/Loot.ts`, `Combat.ts`, `Gear.ts`, `CombatFx.ts` | drops, damage/affinity, gear rolls, attack visuals (`onImpact`) |
| `src/systems/spiritFx.ts` | v0.5.34 code-drawn FX for Soul Drain / Soul Crush / Spirit Flow |
| `src/scenes/world/searingSlash.ts`, `searingSheet.ts`, `searingTarget.ts` | v0.5.90 Searing Slash (id `flame_cleave`): target rule (`pickSearingTarget`), the code-painted fire slash sheet, centred on the hit mob's mid-body |
| `src/systems/fxChibi.ts` | painted FX sheets (arcs, hit spark, level-up burst): frame table + `playSheet` |
| `src/scenes/WorldScene.ts` | scene shell, combat resolution, drops |
| `src/scenes/world/secrets.ts` | v0.5.36 hidden landmarks (`AreaGeometry.secrets`: Hollow Oak, Ruined Arch, Lantern Shrine): shimmer, `E` / Up prompt; secret-quest data lives in `quests/maps.ts` (`INSPECT`, `ALT_GIVER`, `SECRET_TALK`) |
| `src/systems/windcrest.ts`, `scenes/world/windcrest.ts`, `windcrestFx.ts`, `distantBeacon.ts`, `entities/mobs/ElderCairn.ts` | v0.5.104 Windcrest Ruins: arc rules (Tomas's place, shelter / ember / beacon state, journal + brazier inspects, Elder gating); props, flame, gloom lift, Elder wake; effect strips; the far tower on Pilgrim's Road / Cairn Ridge; the Elder Cairn's slam + ground wave |
| `src/scenes/world/coldAltar.ts` | v0.5.74 The Cold Altar: no Forest Shrine Wraiths until the altar is relit (`skipSpawn`), the relight pulse + 3 ambush Wraiths; quest steps in `Quests.ts` `inspectAltar` |
| `src/scenes/world/chapel.ts` | v0.5.78 Alder Chapel (area id `shrine_camp`): chapel, lantern, votive shelf, flagstones, offering table, candle/bell overlays; numbers mirror `public/art/chapel/layout.json`; loads only there |
| `src/scenes/world/chains.ts` | v0.5.81 code-drawn iron chain textures (`chain.mid`, `chain.top`) for shrine / ruin climbs; `kitClimbs` in `kit.ts` picks rope / vine / chain |
| `src/scenes/world/ridgeProps.ts` | v0.5.101 quest props: the cloak rack and Torin's supply cart in Solhaven once their quest is done; the stranded cart secret (`supply_cart`) leaves Cairn Ridge after Hides for the Forge (`secretGone`) |
| `src/scenes/world/lockedGate.ts` | v0.5.53 Solhaven's barred gate below Lv 10 (bars, padlock, "Gate is locked", no portal ring) |
| `src/scenes/world/talkFrame.ts` | #211 / v0.5.93 #263: the dialogue box opens high (`.dlg-high`) when at the bottom it would cover the speaker or the Hero; the camera never moves for a talk |
| `src/scenes/world/hitText.ts`, `entities/mobBars.ts` | v0.5.60 bitmap-font hit numbers (no texture upload per hit); one shared Graphics for all mob HP bars |
| `src/scenes/world/` | `bossShrine.ts` (v0.5.34 signpost captions + boss respawn countdown), `terrain.ts`, `kit.ts` (the painted tile kit, every area; v0.5.105: the pre-Solhaven kits (`OLD_KITS`) draw with the v0.5.96 path `terrainV96`; v0.5.102 `ground()`: shared world fill phase, per-side caps; `groundMatte.ts` / `groundLip.ts`: raised steps on the organic kits drawn without their painted dirt (pixel matte against the fill, baked caps); `banks.ts` / `wood.ts` hold the Dirt Banks and Whisperwood pieces; `kitProps.ts` places the chibi props, Pasture layout table with per-prop height), `puppets.ts` (Hero/NPC clip choice; v0.5.81: climbing plays `HERO_CLIMB` on the main rig), `npcs.ts`, `player.ts` (input, climbing), `ambient.ts`, `projectiles.ts` |
| `src/renderScale.ts`, `src/phaserPatches.ts` | v0.5.77 adaptive WebGL back buffer (no depth/stencil, `?res=full`); linear display-list depth sort; v0.5.86 lean TileSprites (shared fill patterns, no sprite-size canvas), no CanvasTexture readback for Text / TileSprite, finished fade-in reset |
| `src/frameCap.ts` | v0.5.86 frame cap (60 fps on >105 Hz displays, even cadence) and idle throttle (20 fps + paused CSS animations when unfocused / hidden); `?fps=0` turns it off; v0.5.91 the loop wrapper also feeds the perf collector |
| `src/systems/Perf.ts`, `systems/perfSignals.ts`, `src/perfSwitches.ts`, `src/ui/perfReadout.ts`, `ui/panels/settings.ts` | v0.5.91 perf collector + report (`perfSummary`, `setPerfEnv`), Settings > Performance (readout toggle, Copy report, A/B switches: frame cap, half resolution, single-texture batching); the Settings tab itself; v0.5.95 zone-entry timing + per-frame draws / uploads / DOM / heap signals (only while on) |
| `src/scenes/world/warmup.ts`, `world/neighbors.ts`, `scenes/world/backdrops.ts` | v0.5.86 background warm-up of the zones behind this area's portals (`portalNeighbors`): mob labels, then backdrops decoded off-thread while the Hero stands still; v0.5.95: big pictures upload in ~1 MB strips, one per frame (`uploadInStrips`); hill files have their empty top rows cut (`backdropTop` = 1080 - height) |
| `src/scenes/world/veilWash.ts` | v0.5.86 Veil Glade's MULTIPLY wash folded into the vertex tints of everything drawn below it (WebGL; `?canvas` keeps its veil) |
| `src/scenes/world/textCache.ts` | v0.5.77 static in-world text (mob names, `!`) as shared textures; never `add.text` per mob or per frame |
| `src/view.ts` | screen 1920x1080, camera `ZOOM` 3.2 (world units unchanged; 160 px Hero = 50 units) |
| `src/anim/` | `Puppet.ts` (draws a rig from a clip), `assets.ts` (bundles `rigs/` + `animations/`, loads atlases on demand), `areaRigs.ts` (which rigs an area needs), `clipMap.ts` (clip mapping), `rig.ts` + `clip.ts` (shared with the Studio) |
| `src/world/areas.ts`, `surface.ts` | area geometry (blocks, platforms, climbs, portals, spawns); ground/ledge queries |
| `src/entities/Monster.ts`, `mobs/` | mob AI, movement kinds, looks, Hollow Stag |
| `src/cozy.css` | v0.5.53 design system: tokens, the one button family, tabs, dialogue choice cards, modal dimming (loaded last) |
| `src/ui/req.ts` | met/missing requirement lines (green check / red cross) |
| `src/ui/Hud.ts`, `ui/panels/` | DOM HUD, windows, keys, the backtick test console (`src/systems/Cheats.ts`); `ui/fit.ts` scales the UI stage |
| `src/ui/debugMenu.ts`, `scenes/world/clipViewer.ts`, `systems/quests/debug.ts` | the F2 debug menu, its clip viewer, quest-step jump |
| `src/config.ts` | `DEV_CONSOLE` flag (the backtick console is on in the live build) |
| `rigs/<asset>/` | rig parts, atlas, `rig.json`; listed in `rigs/index.json` |
| `animations/<asset>.json` | clips (Studio only) |
| `art-direction/chibi/` | target art: style sheets, environment kits (`env/`), briefs |
| `studio/` | Animation Studio (web tool) |
| `tests/` | data invariants, rules, quest flows, animation |

## Keep files small

`Hud.ts`, `WorldScene.ts`, `Quests.ts` and `CombatFx.ts` are 700-1,150 lines. When a release touches one, split out the piece you are changing into its own module (a pure move), aiming for under ~400 lines per file. No separate big-bang refactor. Update the table above when you add a module.

## Data

- One file per tab: `{ tab, note, columns, rows }`. Edit rows directly; keep `note` updated with a one-line `vX.Y.Z:` note.
- The character is the **Hero** (internal class id `warrior`). Player text is short.
- New item: a row in `items` (+ `gear` if equippable) and an icon `public/art/icons/<id>.png`.
- Quests: rows in `skill_quests`, pages in `quest_dialogue`, entries in `quests/maps.ts`, one case in `tests/quests.test.ts`.
- **Lore:** every new zone, NPC or quest gets its lore file in `docs/lore/` (zone, NPC or quest folder, plus the index in `docs/lore/README.md`) in the same PR. Keep dialogue to the reveal rules there: one small fact per interaction, no lore dumps, no technical text.

## Traps (each one cost a debugging round once)

- Phaser groups: never `group.getChildren().forEach(d => d.destroy())`; it skips every other child. Copy first: `[...group.getChildren()]`.
- `E` both talks/picks up and closes NPC windows; drops on the ground take priority over NPCs.
- `barOf()` re-sorts skills into their slot group: a buff can never sit in an attack slot.
- Hit-stop pauses tweens but not timers. Time damage from inside an animation (`onImpact`).
- Timed buffs and cooldowns use `Date.now()`, not the scene clock.
- The world is drawn through a **zoomed camera** (Phaser zooms about the screen centre). Gameplay numbers are world units, never screen px.
- Rigged characters are *puppets* that follow a hidden physics sprite; change the sprite's body, not the puppet.
- `scene.groundY` is the base ground of a taller world; the floor under x can be a block (`groundAt` in `world/surface.ts`).
- A ledge spawn zone (`y` set) makes a ledge-bound mob. Give a named foe on a ledge a `y` too.
- Old saves are migrated (`migrateQuests`, `migrateBar`, `AREA_ALIAS`); keep those paths working.

## Test hooks

`window.__state` (= `Game`), `window.__game` (Phaser), `window.__version`. The backtick (`) console has `level`, `item`, `copper`, `quest`, `tp`, `spawn`, `god`, `passive`; see `src/systems/Cheats.ts`.

## Code style

TypeScript strict; match the surrounding code. Comments say *why*, with a short `vX.Y.Z:` tag when a spec drove the change. No new dependencies without a reason.
