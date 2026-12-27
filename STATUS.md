# Status

Read this first, then `CLAUDE.md`. **End every session by updating this file** (live version, what is in flight, open issues, next step).

## Live
- **v0.5.41** (branch `claude/issue-126-20261227-2228`): open-book Journal (tabs, zones, detail page, reward chips, `P` pin) and the 3-pin HUD tracker (`systems/pins.ts`, `ui/panels/journalData.ts`). Only `npm run verify`; not checked by eye (book layout at 1080p / 720p, tracker on parchment). See `docs/v0.5.41.md`.
- **v0.5.40** (branch `art/ui-phase1-dialog`, PR #123): UI foundation (fonts, type scale, button hierarchy), wide bottom dialogue box with portraits + typewriter, NPC choice menu, Quest Offer / reward cards. Only `npm run verify`; not checked by eye (layout at 1080p / 720p, larger type in old windows). See `docs/v0.5.40.md`.
- **v0.5.39** (branch `claude/issue-121-20261227-1946`): 22-material set with rarity, Forest Shrine (east of Veil Glade), four mobs removed, drop tables + 14 locked Rank 1-5 recipes, Root Lash / Spirit Flow to the Magician (7 + 7), save migration. Only `npm run verify`; not checked by eye (Forest Shrine layout, Magician tree layout). 8 item icons still to paint; Metal Scrap / Diamond / Bone / Sigil / Relic have no source until the Lv 10+ monsters. See `docs/v0.5.39.md`.
- **v0.5.37c** (branch `claude/issue-116-20261227-0752`): Solhaven v2 sprites for 5 buildings, fountain, tree; rescaled/respaced props; rooftop nook 14 -> 11. Only `npm run verify`; not checked by eye. See `docs/v0.5.37c.md`.
- **v0.5.37** (branch `claude/issue-112-20261226-2225`): Sunfield rename (id `meadow_town` kept), Solhaven (Lv 10+ city east of Dirt Banks East, 3 terrace tiers, 4 sealed spoke arches, rooftop nook), 5 rigged NPCs (Shrine Keeper, Orion, Torin, Lyra, Kestrel), 5 Solhaven quests. Only `npm run verify`; not checked by eye (building grounding, arch labels, tints, rig scale, nook ladder). See `docs/v0.5.37.md`.
- **v0.5.36** (branch `claude/issue-108-20261226-2142`): zone overhaul (Meadow West, Briar Trail multi-tier; bough ledges), hidden Sunlit Hollow + Canopy Sanctum (`secrets` in `areas.ts`, `scenes/world/secrets.ts`), Golden Sheep, three secret quests. Only `npm run verify`; not checked by eye (layouts, bough ledge sit, landmark placement, shimmer, reward icons are borrowed). See `docs/v0.5.36.md`.
- **v0.5.35** (branch `claude/issue-105-20261226-2012`): visual polish (prop grass-sink, Wraith/Wisp heights, labels, UI panels). Only `npm run verify`; not checked by eye. See `docs/v0.5.35.md`.
- **v0.5.34** (branch `claude/issue-102-20261226-1809`): rigged Bramble + 6 forest/spirit mobs, Veil Glade (was Charred Glade), Soul Drain / Soul Crush / Spirit Flow, Stag's Hollow boss room (10 min respawn + shrine timer, Antler gear, hybrid weapons), spread Whisperwood spawns, camp Stash, Wren gear upgrades, passives "train". Only `npm run verify`; not checked by eye (new rigs' scale, Veil tint, boss room + shrine, Spirit FX). See `docs/v0.5.34.md`.
- **v0.5.33** (branch `claude/issue-99-20261226-1418`): zone-entry lag, Town Scroll, 2H weapons, essence families, Cave Bug, Cinderback buff, 40-slot bag, nearest-town respawn, selective weaknesses, Flame Cleave nerf. Only `npm run verify`; not checked by eye (Earthbreaker FX, prop shadows/tent offset, Meadow East layout, load time need a browser pass). See `docs/v0.5.33.md`.
- **v0.5.32** (branch `claude/issue-97-20261225-2127`): Log / Fiber renames, Charred Glade (Lv8-10) + Ember Hound / Ash Golem / Cinder Wisp, Lv7-10 drop gaps, Fire Shard recipes restored. Only `npm run verify`; the new area, mob feel and embers need a browser pass. See `docs/v0.5.32.md`.
- **v0.5.31** (branch `claude/issue-94-20261225-1837`): materials consolidated into families (Bark/Heartwood, Root/Moss Fiber, Stone, Earth Shard/Crystal, Metal Scrap, beasts), drops/recipes/exchange/quests remapped, save migration (`systems/migrateMaterials.ts`). Only `npm run verify`. See `docs/v0.5.31.md`.
- **v0.5.29** (branch `claude/issue-91-20261225-1650`): Whisperwood Camp + Bramble, Hunting quest chain (tab hidden until done), Briar Trail (Lv7-10 mobs), Shrine Camp + 2 quests, fast travel. Only `npm run verify`; not checked by eye (new areas, static mob sprites and the travel menu need a browser pass). See `docs/v0.5.29.md`.
- **v0.5.28** (branch `claude/issue-87-20261225-1610`): zone-entry hold, monster scaling, beetle stone drop, Whisperwood props, up-swing, shield glow, attr text, Calden Lv5 stone, unique icons + worn frames. Only `npm run verify`. See `docs/v0.5.28.md`.
- **v0.5.27** (branch `claude/issue-83-20261225-1441`): reachability fixes, `H` help toggle, Magic Attack split + new weapons/rates/sprites, skill mats -25%, gear upgrade mats + Essence, Ila at Lv5 / Calden guide. See `docs/v0.5.27.md`.
- **v0.5.24** (branch `claude/issue-76-20261225-1420`): console ids + `attr`, Mara slap timing, gear drops -0.25, Crow/boss/Ember Beetle numbers, Pasture Gate hunt, far-end climbs, flat Rage, Calden menu. Only `npm run check` + build; not checked by eye. See `docs/v0.5.24.md`.
- **v0.5.21** (branch `claude/issue-67-20261225-0929`): playtest fixes (low-level gear drops +0.5, marker size, climb depth, river water/caps, no gear class locks, level-diff damage). River cap PNGs and music loops come from the producer. Only `npm test` + build.
- **v0.5.20** (branch `claude/issue-63-20261225-0516`): audio (area music + SFX, Menu volume). Only `npm run verify`; nobody has listened. See `docs/v0.5.20.md`.
- **v0.5.19** (branch `claude/issue-61-20261225-0210`): audit UI fixes (journal rows, reward card persists, Mara's card, shop hint, marker above name, classic help line). Only `npm run verify`; not checked by eye. See `docs/v0.5.19.md`.
- **v0.5.18** (branch `claude/issue-58-20261225-0033`): combat feel & controls (no swing root, 3-hit chain, buffers, Up/Down attacks and aim, Z + Shift dash, `?combat=classic`, delta smoothing fix). Only `npm run verify`; not checked by eye. See `docs/v0.5.18.md`.
- **v0.5.17** (branch `claude/issue-49-20261224-2146`): combat feel & movement (stagger, AI jitter, crouch, swing lock, walk-jitter fix, climb tap, random attacks). Only `npm run verify`; not checked by eye. See `docs/v0.5.17.md`.
- **v0.5.16** (branch `claude/issue-48-20261224-1910`): menus & UI (shared list selection, Train button, shop Buy/Sell buttons, journal sections, objectives headers/position, hint contrast, hotbar key pills, stat sheet width). Only `npm run verify`; not checked by eye. See `docs/v0.5.16.md`.
- **v0.5.15** (branch `claude/issue-47-20261224-1814`): title screen scale, Welcome notice, unspent-points badge, stable stat rows. Only `npm run verify`; not checked by eye. See `docs/v0.5.15.md`.
- **v0.5.14** (branch `claude/issue-52-20261224-1618`): playtest quick fixes (marker/number sizes, no shake, intro lockout, practice post 15+ dmg, Twig 10, Fur 12, shop after quest talk, quest marks in shop, Field Mouse HP 25, fur/wool rates, `whatdrops` / `items`). Only `npm run verify`; not checked by eye. See `docs/v0.5.14.md`.
- **v0.5.13** (branch `claude/issue-45-20261220-1221`): gear upgrades +1..+5 at Calden (`systems/Upgrade.ts`, `ui/panels/upgrade.ts`) and gear-family synergies (Character sheet). Only `npm run verify`; not checked by eye. See `docs/v0.5.13.md`.
- **v0.5.12** (branch `claude/issue-43-20261219-1953`): balance pass (XP x2.5 from Lv4, Magician MP, Stag HP, Whisperwood pay, zone gear rates, Meditation rates) and ten Unique monster gear pieces. Only `npm run verify`; not checked by eye. See `docs/v0.5.12.md`.
- **v0.5.11** (branch `claude/issue-41-20261219-0726`): Meditation (Ila) and Hunting (Wren) replace the passive tree; two upgrade slots; Hunter's Luck bonus roll. Only `npm run verify`; not checked by eye. See `docs/v0.5.11.md`.
- **v0.5.10** (branch `claude/issue-39-20261218-1905`): grind feel, auto-loot, streak, UI polish, 8-step intro, balance pass. Only `npm run verify`; not checked by eye. See `docs/v0.5.10.md`.
- **v0.5.9** (branch `claude/issue-37-20261213-0339`): small dark "E:" tag above the name label, exit labels over their portals. Only `npm run verify`; not checked by eye. See `docs/v0.5.9.md`.
- **v0.5.8** (branch `claude/issue-35-20261213-0208`): painted title backdrop + logo, logo fade. Only `npm run verify`; not checked by eye. See `docs/v0.5.8.md`.
- **v0.5.7** (branch `claude/issue-33-20261213-0011`): Dirt Banks river uses `river_front_ripple_f0..f3`, drift removed. Only `npm run verify`; not checked by eye. See `docs/v0.5.7.md`.
- **v0.5.6** (branch `claude/issue-31-20261212-2245`): Sunny Pasture + Whisperwood on painted kits, Pasture ledges 640 px, river stones fix. Only `npm run verify`; no screenshots yet. See `docs/v0.5.6.md`.
- **v0.5.5** (branch `claude/issue-29-20261212-2149`): Dirt Banks West + East on the painted `dirt_banks` kit, kit.ts underside fix. Screenshots in `docs/shots-v0.5.5/`. See `docs/v0.5.5.md`. Next: v0.5.6 (Sunny Pasture, Whisperwood).
- **v0.5.4** (branch `claude/issue-27-20261212-2041`): practice post v3, death2 pose + 1.5 s respawn beat, Boar wind-up/softer hits, mobs stop at contact. Only `npm run verify`; no screenshots. See `docs/v0.5.4.md`.
- **v0.5.3** (branch `claude/issue-25-20261212-1212`): first-session fixes (labels in WebGL, title screen, economy, tutorial, windows, ladders, loot). Only `npm run verify`; no screenshots. See `docs/v0.5.3.md`.
- **v0.4.9** (PR branch `claude/issue-23-20261212-1113`): gear visuals on the Hero, Starter set, bare look (`src/anim/outfit.ts`). Not checked by eye, only `npm run verify`. See `docs/v0.4.9.md`.
- **v0.5.2** (PR from `claude/issue-21-20261211-2253`): town walk / field run_v2, climb v3, painted skill FX v2, lower jump + 1.5-tile ledges, label fixes. Not checked by eye; screenshots not produced. See `docs/v0.5.2.md`.
- **v0.5.1** (same branch, second commit): window fit, Paths layout, met/missing lines (`src/ui/req.ts`). Not checked by eye. See `docs/v0.5.1.md`.
- **v0.5.0** (PR from `claude/issue-19-20261211-2209`): feel and readability (walk shake, speed, jump, text, drops, spell height). Not checked by eye, only `npm run verify`. See `docs/v0.5.0.md`.
- **v0.4.8** (PR from `claude/issue-17-20261211-2152`): Hide gear shows on the Hero (`src/anim/outfit.ts`, worn = item -> set). Not checked by eye, only `npm run verify`. See `docs/v0.4.8.md`.
- **v0.4.7** (PR from `claude/issue-15-20261211-2125`): Leather gear shows on the Hero (`src/anim/outfit.ts`). Not checked by eye, only `npm run verify`. See `docs/v0.4.7.md`.
- **v0.4.6** (PR from `claude/issue-13-20261211-2017`): chibi UI skin (`src/skin.css`). Not checked by eye, only `npm run verify`; needs a visual pass. See `docs/v0.4.6.md`.
- **v0.4.5** (PR from `claude/issue-11-20261211-1949`): smash plays `smash_v2`, no separate smash arc, impact on the clip's `hit` event. See `docs/v0.4.5.md`.
- **v0.4.4** (PR from `claude/issue-9-20261211-1835`): chibi skill/passive icons, painted combat FX, Hero `cast` for bolts, Town storage chest, East v2 hills, F2 FX preview. See `docs/v0.4.4.md`.
- **v0.4.3** (PR from `claude/issue-5-20261211-1713`): Hero jump/fall/land, back-view climbing, alternating slash/smash, death, sit (X) and cheer; all 22 mobs and Wren on rigs; chibi item icons and mob shots; rigs load per area. See `docs/v0.4.3.md`.
- **v0.4.2** (PR from `claude/issue-6-20261211-1715`): Town and West on their kits, props, fixed ground in all three Meadow areas. See `docs/v0.4.2.md`.
- **v0.4.1** (PR from `claude/issue-3-20261211-1616`): F2 debug menu (areas, mobs, quest steps, clip viewer). See `docs/v0.4.1.md`.
- **v0.4.0** (PR from `claude/issue-1-20261211-1536`; live once merged to `main`): 1920x1080, 160 px Hero via a 3.2x camera zoom, native-size Meadow East kit, rigs for the Hero, five NPCs and six Meadow mobs. Before that v0.3.2 (kit look test) and v0.3.1. It is live on itch.io (`odedgafni/meadows:html5`); every push to `main` deploys there. The sandbox cannot reach the site, so a human confirms deploys.
- Health: `npm run verify` passes (51 logic tests ~1 s, boot smoke ~18 s; it visits every area incl. Sunny Pasture and climbs a ladder).

## What the game is now
Hero (internal id `warrior`) walks two Paths: Warrior (Power Strike → Earthbreaker → Root Lash / Flame Cleave; Dig In; Rage) and Magician (Magic Bolt → Mana Shield → Fire Bolt / Thorn Volley → Chain Spark). Trees are hidden until their Path quest is done; finishing one opens its tree once with the first skill pulsing. Areas, left to right: **Sunny Pasture (3–5) → Meadow West (1–3, mirrored, mice by the gate) → Meadow Town (west + east gates; Pell at the west gate) → Meadow East (hills: crows/sheep, Boars on terraces, one Angry Bull in the grove) → Dirt Banks West → Dirt Banks East**; Whisperwood (5–10) north of Meadow East's grove. New Heroes go west first. Welcome to Meadow Town is ten steps (Mara's 18 HP slap, no chest steps). Objectives show count lines; a green farm list; affordable skill nodes glow. Spirit skills, Soul Guard, the Meadow Shrine, the Old Stump (no spawn), Night Stump and Frost Moth stay parked.

## In flight
- **v0.4.0 review:** Oded to playtest at full size: mob sizes (`MOB_RIGS.size`, NPC heights in `src/anim/clipMap.ts`), the objectives panel position, text size in the world, the Hero's air/climb poses (done in v0.4.3, needs a playtest). The next art release (v0.4.1) ports town, west maps and decor to kit art; their scenery is still old pixel placeholders at 3.2x.
- **v0.3.2 kit look test:** Meadow East only (`src/scenes/world/eastKit.ts`, assets `public/art/east/` from `scripts/build-east-kit.py`). Waiting for Oded's verdict; if kept, port the other maps and the decor (trees, signs) to kit art.
- **Meadow rigs and rough base clips** (all on `main`, for Oded to fine-tune in the Studio):
  - **New rigs:** Ila and Tamsin (`rigs/npc_cut.py`); Field Mouse, Wool Sheep, Crow, Boar, Angry Bull and Wool-Shoulder (`rigs/mob_cut.py`, whole-frame hurt/dead/strike pictures).
  - **Hero:** head pictures `head_blink` and `head_hurt` (painted). New clips `run_1` (A B C B), `hit` and `idle_1` (Oded's idle plus one blink).
  - **NPCs:** idle (with a blink) and talk. **Mobs:** idle, move, attack (hit event), hit and death.
  - **Rule:** existing clips are never edited; a name clash becomes a numbered copy.
  - **Known gaps:** Calden's talk gestures with his far arm, which is mostly hidden behind his body (his near hand holds the sword). Tamsin's and Ila's painted blinks are rough.
- **Meadows Animation Studio** (`studio/`, `studio/README.md`) on branch `claude/festive-babbage-bdzucw`, not merged yet. It is a web tool for GitHub Pages: pose the hero rig (`rigs/hero/`) key by key, set per-key timing and blend, preview the looping clip, save to `animations/hero.json` through the GitHub API (or Download). The idle, run and combo clips start at the rest pose; **Oded poses them**. Claude only cuts parts and builds rigs from now on, never poses. Pages goes live once the branch is merged to main and Pages is set to "GitHub Actions" in the repo settings.
- **Town NPC rigs** for the studio: Pell, Mara, Calden (`rigs/npc_cut.py`), each with a still body, a head with `blink` and `talk` pictures (a new studio feature: per-key part pictures), and two arms with IK. Calden holds his sword and Pell his staff. Starting clips are idle and talk, for Oded to pose. Known gap: the body behind a raised arm is filled in from flat colours, which is rough on Calden (behind the sword and arm). Ila and Tamsin can be added the same way.
- **Studio UI pass:**
  - **Layers:** a per-key draw order for every part (`pose.order`, `drawOrder()` in `src/anim/rig.ts`), replacing the sword-only layer switch; older `layer` saves still play.
  - **Layout:** collapsible inspector, stage toolbar, angle nudges, click-to-select parts, key thumbnails on the timeline.
  - **Help:** a Help side panel (button at the bottom right) explaining every control and how to make an animation.
- Rig pass 1 (`art-direction/chibi/rig-pass-1/`) stays as the reference for the first rig; its hand-made poses are superseded by the studio.
- v0.3.1 is released; waiting for Oded's playtest notes.

## Next
- v0.4.3 playtest: mob sizes of the 16 new rigs (`MOB_RIGS.size`), the Hero's climb alignment on ladders/ropes, `HERO_MORE` timings (combo reset, land threshold).
- Playtest v0.3.1: Boar and Angry Bull timings (`MONSTER_FEEL` / `MOB_KIND` in `assumptions.ts`), Sunny Pasture pacing 3–5, the slap, farm list and tracker readability.
- The plan's next release: more Whisperwood maps (deeper, harder), where the Old Stump returns as a boss.
- Split big files piecemeal when a release touches them (see CLAUDE.md "Keep files small"): `Hud.ts` ~1.15k lines (Paths window and journal moved out in v0.3.1), `WorldScene.ts` 950, `Quests.ts` 750, `CombatFx.ts` 780.

## Known gaps and judgment calls worth remembering
- v0.3.1: id `meadow_boar` is now `angry_bull`; the new mob is `boar`. Boar art is original (`scripts/draw-art-v031.py`); the Angry Bull is the old boar sprite recoloured. Wildflowers in Sunny Pasture are not drawn yet (no flower decor slot).
- v0.3.1: the `sunny_pasture` save alias is gone (it is a real area again); intro saves past the removed chest steps are renumbered once (`questFlags.intro_v031`).
- All in-game art is placeholder until the chibi art (`art-direction/chibi/`, `planning/art-plan.md`) is ported. Older stand-ins: Tamsin's sprite (a recolour of Ila's), Wren's (a recolour of Pell's), the Club and Chain Spark icons. v0.3.0 mob/decor art is original, from `scripts/draw-art-v030.py`.
- v0.3.0: Moss Lurker, Mire Toad and Stag timings are first guesses.
- v0.3.0: an NPC with several active quests leads with the conversation that moves one forward; a "not yet" only when nothing is ready.
- Old saves in Dirt Banks load into Dirt Banks West (`AREA_ALIAS`).
- v0.2.6 open questions, answered by Oded: Hero HP (100 + 7/level) is fine; late-rank recipes (3-10, Dirt Banks goods only) stay as they are and will be reworked when more content arrives.
- Pell's quest marker was reported missing in v0.2.7 and could not be reproduced; it is covered by tests. If it recurs, get the exact step from Oded.
- The Cracked Stone and Ember in the Scale start by talking to Calden (`!`); the first Burrow Mole (level 5+) / Ember Beetle (level 6+) kill drops the needed item once.
- The in-game `droprate` console cheat bypasses the 3-per-kill cap on purpose.
- Old saves (before v0.2.9) are migrated in `migrateQuests` / `migrateBar`; keep those paths working when changing quests or slots.
