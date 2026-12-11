# Chibi art audit (2026-12-11)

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
| Pell, Mara, Calden, Ila, Tamsin | ✅ chibi rigs | idle, talk | ✅ idle, talk |
| Wren | ⚠️ was a 16 px recolour of Pell | idle, talk | 🆕 `rigs/wren` flip-book from `npcs/wren.jpg`: `idle` (stand, arms crossed, look), `talk` (point, wave, think) |
| Field Mouse, Wool Sheep, Crow, Boar, Angry Bull, Wool-Shoulder | ✅ chibi rigs | idle, move, attack, hurt, death | ✅ all five |
| Burrow Mole, Bank-Cracker, Earth Sprite, Ember Beetle, Cinderback, Frost Moth, Spark Bug, Shrine Wisp, Dusk Wisp, Wisp, Old Stump, Night Stump, Thornling, Moss Lurker, Mire Toad, Hollow Stag | ⚠️ were 16-32 px pixel sprites (`public/art/chars/`) | idle, move, attack, hurt, death | 🆕 16 rigs `rigs/<monster id>`: every frame of the chibi sheet is a picture; clips `idle`, `move`, `attack` (hit event), `hit`, `death`, the same names as the other mobs |

## Props, icons, effects, UI

| Asset | Style now | This pass |
| --- | --- | --- |
| Item icons (111, `public/art/icons/<id>.png`) | ⚠️ 18 px pixel art | 🆕 all 111 in chibi: `public/art/icons-chibi/<id>.png`, 64x64, from `items/*.jpg` |
| Mob projectiles (`public/art/fx/`) | ⚠️ pixel | 🆕 `public/art/fx-chibi/<mob>_shot.png`: crow pebble, thornling seed, wisp and shrine-wisp orbs, dusk-wisp slash, frost puff, toad mud |
| Hero sword fx (`fx/sword.png`), mote, thorn | ⚠️ pixel | ❌ still old (the slash arc is drawn in code) |
| Skill icons (14) and passive icons (6) | ⚠️ pixel, no chibi source sheet | ❌ |
| Hero gear look (armour and weapon swaps on the rig) | ❌ every tier looks the same | ❌ |
| HUD and windows (DOM UI) | ⚠️ no chibi skin | ❌ |
| Town, West, East scenery, decor, world props | being moved to kit art in a separate pass (`env/`) | not touched here |

## Priority for what's left
1. Use the new clips and rigs in the game (clip map: Hero air, climb, death, sit, cheer and alternating slash and smash; 16 mobs; Wren; chibi icons and projectiles).
2. Skill and passive icons (one chibi sheet).
3. Chibi UI skin.
4. Gear swaps on the Hero rig.
5. A cast pose for the Magician skills, and a chibi sword-swing effect.

## Notes
- No existing clip, rig or sprite was changed. New clips were added to `animations/hero.json` under new names, and every other file is new.
- The new rigs add about 7 MB of atlases. Every rig loads at boot, so they cost load time even while nothing uses them.
- Tools (in `chibi/tools/`): `render_clip.py` (contact sheet and GIF for any clip), `hero_clips_2.py`, `climb_cut.py`, `mob_flip.py`, `npc_flip.py`, `icon_cut.py`, `fx_cut.py`. The climb source sheet is `style/hero-climb-back.jpg`. Contact sheets are in `chibi/previews/`.
