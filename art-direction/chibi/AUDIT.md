# Chibi art audit (2026-12-11, batch 2 added the same day)

Target: everything matches the chibi style at 1920x1080 with a 160 px Hero (`style/`, rig v0.4.0, `src/anim/clipMap.ts`).
✅ chibi and complete · 🆕 produced in this pass (in the repo, not wired into the game yet) · ⚠️ old style or gap · ❌ missing

## Characters

| Who | Style now | States the game needs | Clips |
| --- | --- | --- | --- |
| Hero (`rigs/hero`) | ✅ chibi rig | idle, walk, run, attack, hurt | ✅ idle_1, walk, run_1, combo, hit |
| Hero: air | ✅ | jump, fall, land (was holding the walk pose) | 🆕 `jump` (crouch, push, hold tuck), `fall` (loop), `land` |
| Hero: climb | 🆕 back-view rig `rigs/hero_climb` (side rig can't turn its back) | ladder, rope, still on each | 🆕 `climb_ladder`, `climb_ladder_still`, `climb_rope`, `climb_rope_still` (animations/hero_climb.json; show at 160 px) |
| Hero: attacks | ✅ | fast attacks restart `combo` | 🆕 `slash` (hit 1) and `smash` (hit 2), one hit event each, cut from `combo`, so the game can alternate them |
| Hero: other | ✅ | death, sit, emote | 🆕 `death` (falls back, lies still), `sit` (loop, blink), `cheer` |
| Hero: cast (Magician skills) | ✅ | cast | 🆕 batch 2: `cast` in `animations/hero.json` (sword raised overhead to gather, then thrust forward at chest height with the free hand open; one `cast` event on the release, where the bolt should spawn; ~0.8 s, once). Preview `previews/hero_cast.png` |
| Pell, Mara, Calden, Ila, Tamsin | ✅ chibi rigs | idle, talk | ✅ idle, talk |
| Wren | ⚠️ was a 16 px recolour of Pell | idle, talk | 🆕 `rigs/wren` flip-book from `npcs/wren.jpg`: `idle` (stand, arms crossed, look), `talk` (point, wave, think) |
| Field Mouse, Wool Sheep, Crow, Boar, Angry Bull, Wool-Shoulder | ✅ chibi rigs | idle, move, attack, hurt, death | ✅ all five |
| Burrow Mole, Bank-Cracker, Earth Sprite, Ember Beetle, Cinderback, Frost Moth, Spark Bug, Shrine Wisp, Dusk Wisp, Wisp, Old Stump, Night Stump, Thornling, Moss Lurker, Mire Toad, Hollow Stag | ⚠️ were 16-32 px pixel sprites (`public/art/chars/`) | idle, move, attack, hurt, death | 🆕 16 rigs `rigs/<monster id>`: every frame of the chibi sheet is a picture; clips `idle`, `move`, `attack` (hit event), `hit`, `death`, the same names as the other mobs |

## Props, icons, effects, UI

| Asset | Style now | This pass |
| --- | --- | --- |
| Item icons (111, `public/art/icons/<id>.png`) | ⚠️ 18 px pixel art | 🆕 all 111 in chibi: `public/art/icons-chibi/<id>.png`, 64x64, from `items/*.jpg` |
| Mob projectiles (`public/art/fx/`) | ⚠️ pixel | 🆕 `public/art/fx-chibi/<mob>_shot.png`: crow pebble, thornling seed, wisp and shrine-wisp orbs, dusk-wisp slash, frost puff, toad mud |
| Combat FX: slash and smash arcs, hit spark, level-up burst, mote, thorn | ⚠️ pixel or drawn in code | 🆕 batch 2: `public/art/fx-chibi/` `slash_arc.png` (5 frames), `smash_arc.png` (6), `hit_spark.png` (5), `levelup_burst.png` (8), `mote.png`, `thorn.png`; frame sizes and pivots in `fx-chibi/FX.md`. `fx/sword.png` needs no new version (the sword is part of the rig) |
| Skill icons (18) and passive icons (7) | ⚠️ 18 px pixel (`icons/skill_<id>.png`, `icons/passive_<id>.png`) | 🆕 batch 2: all 25 in chibi, `public/art/skills-chibi/<skill or node id>.png` (no `skill_`/`passive_` prefix), 64x64, same frame as `icons-chibi`. Sources and grid order in `chibi/skills/` |
| Hero gear look (armour and weapon swaps on the rig) | ❌ every tier looks the same | ❌ proposal below, not produced |
| HUD and windows (DOM UI) | ⚠️ flat CSS, no chibi skin | 🆕 chibi UI kit `public/art/ui-chibi/` (windows, title bar, buttons, slots, bars, tooltip, dialog, tabs, scrollbar); pieces, insets and what each replaces in `ui-chibi/UI.md`; mock `previews/ui_chibi_mock.png`; tool `tools/ui_chibi.py` |
| Town, West, East scenery, decor, world props | kit art in `env/` (v0.4.1–v0.4.2) | 🆕 batch 2: Town storage chest `env/decor/storage_chest_closed.png` / `storage_chest_open.png` (see decor `KIT.md`); Meadow East `parallax/far-hills-v2.png` and `near-hills-v2.png` tile straight with no mirroring (see East `KIT.md`). East `sky.jpg` still doesn't join end to start (keep it fixed) |

## Priority for what's left
1. Use the new art in the game (clip map: Hero air, climb, death, sit, cheer, alternating slash and smash, and `cast` for Magician skills; 16 mobs; Wren; chibi item, skill and passive icons; chibi projectiles and the FX sheets in place of the code-drawn arcs and level-up burst; the storage chest; East `-v2` hills).
2. Use the chibi UI skin in the game (`public/art/ui-chibi/`, see `UI.md`; text colours flip to dark ink on parchment).
3. Gear swaps on the Hero rig (proposal below).
4. East sky that joins end to start, if the sky ever scrolls.

## Gear swaps: proposal (not produced)
- **What shows on the 160 px side-view Hero:** head (cap or hood over the hair), torso (vest or tunic, the biggest read), legs (thighs and shins), boots (the bottom of the shins), gloves (the hands at the end of both forearms), and the weapon in the front hand. The game has these six slots (`data/gear.json`); armour comes in five looks (Cloth, Hide, Leather, Linen, Trail) and weapons are swords, clubs, daggers and staves.
- **Approach:** paint replacement parts on the existing rig, the same way the head already swaps to `head_blink` and `head_hurt`. Each new part keeps the base part's size, pivot and joint, so every clip (idle to cast) works unchanged. Names follow `<part>@<look>`, e.g. `vest@leather`, `shin_f@trail`, `sword@steel_staff`.
- **Per armour look:** one head piece drawn over the hair (hood and cap shapes differ), `vest` and `scarf`, `upperarm_f/_b` and `forearm_f/_b` (sleeves and gloves together), `thigh_f/_b` and `shin_f/_b` (trousers and boots together). Gloves and boots follow their own slot only if the forearm and shin are split into two layers; otherwise they follow the torso and legs look. That's about 11 parts per look, 55 for all five.
- **Weapons:** one `sword@<weapon id>` part per weapon (12), painted from the chibi item art at rig scale with the grip on the hand anchor. Staves and daggers keep the sword bone; their length only changes how far the arc FX should reach.
- **Order:** paint one look end to end first (Leather), check it in every clip, then batch the rest from one painted sheet per look.

## Notes
- No existing clip, rig or sprite was changed. New clips were added to `animations/hero.json` under new names, and every other file is new.
- The new rigs add about 7 MB of atlases. Every rig loads at boot, so they cost load time even while nothing uses them.
- Tools (in `chibi/tools/`): `render_clip.py` (contact sheet and GIF for any clip), `hero_clips_2.py`, `climb_cut.py`, `mob_flip.py`, `npc_flip.py`, `icon_cut.py`, `fx_cut.py`; batch 2: `skill_icon_cut.py`, `fx_chibi_2.py`, `hero_clips_3.py` (adds `cast`), `chest_cut.py`, `hills_v2.py`.
- Batch 2 previews (in `chibi/previews/`): `skills_chibi_all.png`, `fx_chibi_2.png`, `hero_cast.png`, `storage_chest.png`, `east_hills_v2_tiled.jpg`. The climb source sheet is `style/hero-climb-back.jpg`. Contact sheets are in `chibi/previews/`.
