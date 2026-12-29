# Changelog

One section per release, newest first. The full write-up of each release is `docs/vX.Y.Z.md`; the spec it came from is `planning/vX.Y.Z.md`.

## v0.5.105
- Older zones restored (issue #286): every zone before Solhaven (Sunny Pasture, Meadow West, Sunlit Hollow, Sunfield, Meadow East, Dirt Banks, Dirt Cave, Whisperwood, Whisperwood Camp, Briar Trail, Canopy Sanctum, Alder Chapel, Veil Glade, Forest Shrine, Stag's Hollow) looks and plays as at v0.5.96 again. The v0.5.99 forest polish and the older-zone part of v0.5.103 are undone (widths, ledges, props, spawns, arrival points, `ql_blood:2` at x 118), and those zones' kits draw ground, ledges, river and bog with the v0.5.96 renderer. Solhaven, Pilgrim's Road, Cairn Ridge, the Weeping Grotto and Windcrest Ruins keep every polish change; the quest trim (v0.5.101) and the perf work (v0.5.95) stay. `CLAUDE.md` now says older zones change only when Oded names them.

## v0.5.104
- Windcrest Ruins (issue #279): a new Lv 12-14 zone east of Cairn Ridge, climbing to a summit beacon. Wild Lynx (Lv 13, crouch then pounce), Cairn Golem (Lv 14, slow, hard to stagger, telegraphed slam) and the Elder Cairn mini-boss (Lv 15: slam and a slow ground wave to jump; no screen shake). Rare Lynxpaw Boots, Cairnstone Gauntlet and Mossbound Circlet. Keeper Tomas's arc: The Cold Watch (journal + 30 lynxes; Tomas moves to the lit shelter), Stones That Remember (20 Hearth-Rune Fragments, pale ember), The Elder Cairn (defeat, relight, the gloom lifts; reward the unique Beacon Charm). Afterwards the beacon burns far off behind Pilgrim's Road and Cairn Ridge. See docs/v0.5.104.md.
- Review round: merged with main (v0.5.95 perf, v0.5.102 ground; Cairn Ridge keeps the shared Solhaven kit). Windcrest's hill pictures lose their empty top rows like the others. The distant beacon's skyline spots follow the hill picture drawn, not the area. The Cairn Golem no longer hops over the Hero. The Wild Lynx is tawny. The Elder Cairn opens at Lv 12. The Beacon Charm is worn at the brow. Renumbered from v0.5.100.

## v0.5.103
- Map polish (issue #277): Pilgrim's Road 120 -> 104 tiles with 12 rams (some on the big mound), a tree and a planter. Sunny Pasture 124 -> 116, Meadow East 140 -> 128, both with a few more sheep and crows. Dirt Banks gets 3 more mobs and rock dressing on the shelves, and the Dirt Cave gets rocks and a beetle in the pit. The head-high slabs in Meadow West / Pasture are low mounds. Trees are out from under ledges, and the waystones, benches, lamps, banners and signposts in Solhaven, Cairn Ridge and Pilgrim's Road sit on flat steps clear of climbs and arches. The Sunlit Hollow nook is thinned. Arrivals and the Blood Meadow reach point follow the new widths. See docs/v0.5.103.md.

## v0.5.102
- Map polish (issue #276): stepped ground now reads as one solid mass in every kit. Fill and fill caps share one world phase, and caps sit only on exposed sides (per side, so a block at x 0 keeps its right cap and Dirt Cave's cliff has its edge), running the full exposed height with no notch. Raised steps stop their fill on the step below (less overdraw). On the meadow, Pasture, Dirt Banks and Whisperwood kits a raised step has no join under its grass: its strip and caps are drawn without their painted dirt, so the shared fill runs right up to the grass edge (no sliced pebbles, no faded band). The ground fades into the Dirt Banks river and Veil Glade bog beds, and the water's end caps fade in. Cairn Ridge draws with the Solhaven kit, exactly like Pilgrim's Road (limestone ledges kept). The unused `sunlit_ridge_kit` files stay in the repo but are no longer loaded. See docs/v0.5.102.md.

## v0.5.101
- Ram and hawk quests (issue #274): nine Solhaven quests became four. **Cloaks for the Pass**: 30 Heavy Fleece from Crag Rams for Kestrel's rack of cloaks. The reward is the Wayfarer's Coat (unique torso, any build), and the cloak rack stands by the gate afterwards. **Hides for the Forge** (Lv 11 after the welcome): defeat 25 Crag Rams and 25 Ridge Hawks, search Torin's stranded supply cart on Cairn Ridge, then bring back his pattern book. It opens the forge with one free piece (shown with "Free" ribbons) and 4 Metal Scrap, and the cart then stands by the forge. New forge recipe: Ramshorn Staff (Lv 11, INT). Burrs in the Fleece asks for 15 Burr Sprigs, and Hawks over the Ridge for 20 hawks at Lv 11 after the welcome. Rewards are scaled up. Cut: Gate-Ready, Torin's Forge Order, Clear the Pilgrim's Road, Straps for the Bellows, The Herb Ledges. Cairn Ridge has 8 rams and 8 hawks. In old saves, cut quests in progress disappear, and changed ones in progress are offered again. Finished quests and an open forge stay. See docs/v0.5.101.md.

## v0.5.99
- Forest map polish (issue #278): Whisperwood is 153 tiles (the dead end past the east portal is cut), its oaks moved out from under the boughs, the east stretch has oaks, ferns and stones, and two empty boughs got a Wisp and a sixth Moss Lurker. Veil Glade loses its three low boughs and the oak on the high bough. Briar Trail's bough oaks are small growth. The Forest Shrine is 72 tiles (was 96) with 9 Frost Moths (was 6), one chain at x 56 and lamps, ferns and stones around the Cold Altar. Whisperwood Camp's tent, oaks and mushrooms no longer overlap. See docs/v0.5.99.md.

## v0.5.96
- Hunter tree and small UI fixes (issue #273): Spot Weakness and Hunter's Spirit are standalone nodes (no prerequisite, no lines in; old ranks kept). No key prompts in starter quest text. No "Root" label on Hunter's Luck. One "Needs X" line for an unlearned prerequisite (no second "Learn X first"). Upgrade coin rows show only the icon and amount. Hide Boots no longer draws slow Leather Scrap as its first common (~90 -> ~49 kills to +3). See docs/v0.5.96.md.

## v0.5.95
- Zone-entry stutter fix (issue #272): the background warm-up of neighbouring zones caused the stutter right after arriving, with the Hero idle and little JS time. It sent each 1920x1080 backdrop (8.3 MB) to the GPU in one call every 250 ms and read each hill picture back to trim it. Big warmed pictures now go up in ~1 MB strips, one per frame (the largest upload in one frame drops from 2.07 to 0.26 Mpx). The empty top rows are cut off 15 far / near hill files (lossless, 7-39% less GPU memory per zone, no readback). The perf report gains zone-entry timing (ms per setup phase, the first 3 s after each entry) and per-frame draw calls, texture uploads, DOM mutations and heap drops. See docs/v0.5.95.md.

## v0.5.94
- Gear level and generated upgrade recipes (issue #258): every gear piece has an internal gear level (1-12). Upgrade costs are generated per piece from it: Copper, two commons, an uncommon from +3 on Lv 4+ gear, and Essence. Materials are hash-picked from monster drops at or below the gear level, and quantities follow a kill budget and real drop rates. Metal Scrap is never asked for, and the eight pieces that had no material row now need materials. Gear buy and sell prices come from the gear level (sell = half), with level-scaled magic, Unique and upgrade premiums; Briar Staff stays 1 Silver. Eleven low gear drops on Lv 5-8 mobs were swapped for fitting pieces at the same rate. Upgrade and forge windows show material icons and coins only. Review fixes: forged gear sells for at most half its forge Copper (no money loop), early upgrade costs at or above the old counts, capped lines scale down so they rise every step, armor uncommons vary (Earth Shard, Bone, Soul Shard, Thick Hide), aligned coin row, clean shop prices. See docs/v0.5.94.md.

## v0.5.93
- UI and skills batch (issues #259-#264): Soul Crush no longer shakes the screen. The Skills tab reads "Hunter Path". Spot Weakness / Hunter's Spirit say "Adds 30% → 40% of your INT / SPI modifier to melee attack", with the current bonus in small text. The Hunter tree has a gold root and solid, cased links that fork into the two branches. Conversations no longer move the camera; the dialogue box opens high on the screen when it would cover the speaker or the Hero. The Cold Altar tracker shows "Relight the altar in the Forest Shrine." once the seals and candle are in hand, and no objective names a key any more. No skill numbers changed. First written as v0.5.91; renumbered after main's v0.5.91 (#271). See docs/v0.5.93.md.

## v0.5.92
- Solhaven quests and dialogue (issue #257; fixes #254, #255, #256): every Solhaven quest now targets Crag Rams on Pilgrim's Road (Lv 10) or Crag Rams and Ridge Hawks on Cairn Ridge (Lv 11), with the tracker pointing there. New quest items Burr Sprig and Supple Ramhide; Burrs in the Fleece, Straps for the Bellows and The Herb Ledges replace Lyra's Spirit Reagents, Lamp-Post Repairs and Embers in the North (same line ids). Straps for the Bellows pays 600 XP / 80 copper and The Herb Ledges 800 XP / 90 copper. Talking to an NPC now always advances or turns in an accepted quest before offering a new one. Elder Orion meets the Hero for the first time on whichever of Carry the Warning East / Welcome to Solhaven comes first. Lyra's new greeting line, Orion knows the east arch is open, repeated stock lines varied. Unfinished changed quests in old saves are offered again; new characters skip that reset. See docs/v0.5.92.md.

## v0.5.91
- Performance tools (issue #266): Settings > Performance > Show performance (remembered; also `?perf=1` / `perf on`) shows a corner readout of fps, frame ms p50/p95 and JS ms p50/p95. Copy report adds version, GPU, buffer/CSS size, DPR, embedded, display rAF rate, unclamped max, JS ms, idle/unfocused time, battery, switches and per-zone fps. A/B switches while the readout is on: frame cap, half resolution, single-texture batching (reload). Cleanups: Solhaven/pilgrim decor warmed with the neighbour zones, evicted backdrops free their ImageBitmap, HUD bars ease by transform instead of relayout, held keys keep the idle throttle off, no Phaser AudioContext. See docs/v0.5.91.md.

## v0.5.90
- Balance (issue #251): Flame Cleave is now **Searing Slash**, a single-target fiery slash on the nearest enemy in front (same 180-220%, 18 MP, 2.6 s, 3 s burn; id `flame_cleave` kept so saves keep ranks, slots and quests), drawn as a bold fire slash across the target's body. Soul Crush 221/229.5/238/246.5/255% and 2.88 s cooldown. Spirit Attack = attack x0.6 + SPI (1.0 per point). Balance sim treats Searing Slash as single-target. See docs/v0.5.90.md.

## v0.5.89
- Skill trees and FX (issues #247, #248): Elementalist follows Chain Spark (Fire Bolt -> Chain Spark -> Elementalist). The Hunter tree is rooted at Hunter's Luck and splits into the Tracking line and Light Footed -> Spot Weakness -> Hunter's Spirit -> next tree; each node needs the previous one to train, learned ranks keep working. Earthbreaker no longer shakes the screen. Soul Drain's arc faces and stays in front of a left-facing Hero. No skill numbers changed. See docs/v0.5.89.md.

## v0.5.88
- UI fixes (issues #232, #235, #236, #227, #211): a Mana Shield hit floats the whole hit plus a small blue "N absorbed" (never "-0"; no shield chunk on the HP bar). Set gear shows "Nature Set ●○○" with numbered tier lines, grey until active. Stat rolls no longer tint item names; only Magic and Unique keep a colour. Skills window: Hunter connectors only on the Tracking chain, locked previews at the gate stat, no repeated gate text, inactive skills cannot be equipped. While talking, the camera lifts so the NPC stands above the dialogue box. See docs/v0.5.88.md.

## v0.5.87
- Gameplay fixes (issues #230, #231, #233, #234, #237): Frost Moths always drop a Shrine Wax Seal during The Cold Altar's gathering step (was 60%), with the objective, tracker ("Hunt in Forest Shrine" / "Hunt in Veil Glade") and Keeper lines naming the right mob. Shrine Wisps hover 7 units higher (puppet only). All seven Hunter nodes follow one cost curve, each tree with its own uncommons. A Quiet Nod hunts 15 Soul Silk Widows and 20 Briar Boars on the Briar Trail, with new story pages. Anything a shop sells is bought back at half its shop price by every vendor. See docs/v0.5.87.md.

## v0.5.86
- Light on the whole machine (issue #229): 60 fps cap on 120 Hz+ displays (even cadence; 60 Hz untouched) and 20 fps with CSS animations paused while the window or itch.io frame is unfocused and untouched. No camera background quad, no leftover fade quad, no drawn colliders; Veil Glade's MULTIPLY wash is folded into tints; light shafts fill only their shape. Overdraw Meadow East 5.1 -> 2.75, Briar Trail 6.4 -> 3.95, Veil Glade 7.35 -> 3.9, Alder Chapel 6.3 -> 3.85. Zone entry: TileSprites share fill patterns and keep no sprite-sized canvas, no pixel readbacks, neighbour zones (by portal) warm up off-thread while the Hero stands still. FX pipelines off (-179 MB); GL textures 440 -> 253 MB. HUD points badge pulses by opacity, not box-shadow. See docs/v0.5.86.md.

## v0.5.85
- Spirit scaling and Rage (issue #240): Spirit Attack = attack x0.6 + floor(SPI / 2) (was SPI x2). Rage's attack bonus applies to melee hits only (basic attacks, Power Strike, Earthbreaker, Flame Cleave), not to spells, Root Lash or Spirit skills. Elementalist / Nature's Blessing +8/10/12/14/16% (was 4-10%). The balance sim treats a mixed build with a wand or staff as a ranged caster. See docs/v0.5.85.md.

## v0.5.84
- Hybrid passives, Spirit Flow rework, attribute gates (issue #224). New Hunter passives: Light Footed (cooldowns by AGI), Spot Weakness and Hunter's Spirit (INT / SPI add to melee Attack). New always-on path passives: Elementalist (+4-10% elemental) and Nature's Blessing (+4-10% nature). Spirit Flow no longer gives MP per kill; it raises MP regen x1.5-1.9 and Spirit damage +15-20%. Path skills are gated by allocated points of their stat (early 5 / mid 10 / late 15), shown as green / red chips. An unmet gate keeps the ranks but turns the skill off. Chain Spark scales with INT. See docs/v0.5.84.md.

## v0.5.83
- Warrior / Root Lash rebalance (issue #222): Rage +10/12/14/16/18% attack (was 15-30%; -10% defense kept); Dig In +25/35/40/45/50% defense (was 15-30%; knockback resistance unchanged); Root Lash scales off Magic Attack at 110% (was 145% of Attack), +12% per rank from rank 2. Hide armor and Greatsword untouched. See docs/v0.5.83.md.

## v0.5.82
- Hand-posed hero climb (issue #214, refs #202, #124): `climb_2` / `climb_still_2` play on every rope, vine and chain, with the hands on the climb axis in both facings. The loop follows climb speed (1x at 120 units/s) and runs backwards going down. The hang pose shows when he stops. While climbing, the weapon is slung on his back, pinned to the torso. See docs/v0.5.82.md.

## v0.5.81
- Hero climbs on the main rig in side profile (issue #202), so worn gear and the weapon show. New `climb_1` / `climb_still_1` clips: body centred on the rope, vine or chain; hands swap between head height and belly; one knee up with the boot on the climbable, the other leg pushing down. The climber draws in front of vines. Veil Glade's multiply haze is a plain translucent veil under `?canvas`, where it hid the climber. Shrine and ruin climbs draw iron links. No ladder or root-ladder pieces are loaded or drawn. See docs/v0.5.81.md.

## v0.5.80
- Redrawn Solhaven NPCs (issue #208): Elder Orion, Lyra, Master Torin and Captain Kestrel are chibi cutout rigs (from `art/solhaven-npcs`) with new portraits; 150 px, shared feet line, they turn to the Hero while talking. Ids, names and dialogue unchanged. See docs/v0.5.80.md.

## v0.5.78
- Alder Chapel (issue #203): Shrine Camp shows as the Alder Chapel (id `shrine_camp` kept). Chapel, lantern post, votive shelf, flagstones and offering table replace the tent and campfire, with flickering candles and a swaying bell. The art loads only in this area. Redrawn Shrine Keeper rig and portraits; she stands by the chapel door facing west. The Cold Altar pages tell the chapel's lore with no key prompts. Lore docs added. See docs/v0.5.78.md.

## v0.5.77
- Lag root causes (issue #199): adaptive back buffer (shown size, max 1080p, 720p embedded; no depth/stencil), trimmed hill backdrops, lighter Veil Glade wash/motes, linear depth sort, shared mob-name textures, no hidden TileSprite colliders, lighter impact FX, idle-time saves, HUD on the game loop with contained bars and no drop-shadow filters. See docs/v0.5.77.md.

## v0.5.76
- Small fixes (issue #198): camp "Briar Trail" signpost removed; Frost Moth no longer drops Dust; Mire Toad throat overlay removed (it was left behind on death) and Wisp glow fades on rig deaths; no key prompts in dialogue; smaller coins on shop tiles; Cracked Bank Stone / Smoldering Scale are plain junk that sells for 5c at any vendor once their line has started or finished (old saves included); Briar Staff 1 Silver, Book of a Hero 2 Silver and one per shop, ever; three more Shrine Wisps on the Veil Glade's top boughs; Shrine Wisp Prayer Candle 10% -> 25%. See docs/v0.5.76.md.

## v0.5.75
- Rage, Dig In, Mana Shield redesign (issue #193): Rage +15/20/24/27/30% ATK and -10% DEF; Dig In +15/20/24/27/30% DEF and 30-70% less knockback; Mana Shield is a shield of 25/30/35/42/50% of max MP (30s). Max rank 5 for every skill (ranks 6-10 recipes removed, rank-10 rares moved to rank 5, old saves clamped). Dig In and Soul Drain now follow Rage. See docs/v0.5.75.md.

## v0.5.74
- The Cold Altar (issue #191): one 7-step Shrine Keeper quest (4 story beats) replaces The Cold Shrine; starts on reaching the Shrine Camp (Lv 7+). New quest-only Shrine Wax Seal (Frost Moth drop). Relighting the altar raises 3 Wraiths; Forest Shrine has no Wraiths before that. Veil Glade spawns Shrine Wisps instead of Wisps. See docs/v0.5.74.md.

## v0.5.73
- Hunting Bag (issue #185): reward for A Hunter's Start (finished saves get it on load). 1 slot, 10 extra material slots, popover with drag in / out, `n/10` badge, overflow when the bag is full, never sold. See docs/v0.5.73.md.

## v0.5.72
- Glowlight Mantle wears the existing moss-woven mantle torso art in the world and Character Sheet (was bare torso; the climb rig does not show worn gear); Whisperwood Wisps / Thornlings / Moss Lurkers spread to the east end; Veil Glade bog surface lowered (lift 12 -> 5). See docs/v0.5.72.md.

## v0.5.71
- A Light Worth Mending gets a 5 Prayer Candle step; Wren's Hunter Path dialogue rewritten, Spiritual Tracking live; Hunter training is instant (no timers); Drowned Hollow step 3 shows in the tracker; Antlers in the Mist locked to Lv 10 with 1,500 XP / 100c / 5 Nature Essence; Hollow Stag half HP during the quest. See docs/v0.5.71.md.

## v0.5.70
- UI pass #181: coin icons in every shop price (Book of a Hero = 1 Silver); bigger shop tiles; category filter tabs in Storage; Inventory grid exactly 35 slots; quest items droppable once their quest is done; set-bonus tiers on gear tooltips. See docs/v0.5.70.md.

## v0.5.69
- Balance (#182): Prayer Candle (renamed, id kept) 2% Wisp / 10% Shrine Wisp; Cracked Lantern 0.7%; junk drops under 10%; Glowlight Mantle 5 SPI; wands/staves INT 3-9; leather 3 STR, Vest 450c/4 DEF, Pants 300c/3 DEF; Lv 7+ death penalty 5% of level threshold; SPI MP regen diminishing. See docs/v0.5.69.md.

## v0.5.68
- 35-slot bag cap, pickup slot reservation and Stash -> Bag guard; shop multi-buy verified to respect the cap (gear and new stacks). See docs/v0.5.68.md.

## v0.5.67
- World rework #174: Stag's Hollow at the end of the Briar Trail; Shrine Camp between Veil Glade and Forest Shrine; Veil Glade = Wolves / Wisps / Mire Toads with the bog (lower water); Briar Trail = Spiders / Boars / Wraiths; Forest Shrine without Old Stumps, 2 Wraiths; Whisperwood Thornling / Wisp splits and a middle rope; quest text follows the moved mobs (Silk on the Briar, Drowned Hollow in the Veil Glade). See docs/v0.5.67.md.

## v0.5.66
- Balance: XP curve steeper from Lv 7 (4.5k / 7k / 12k, then 19k, 29k, 43k, 62k, 88k for Lv 10-14); A Hunter's Start now 20 Thornlings and 10 Moss Lurkers (text synced); Training Scroll 14% (1-2) on nine early mobs. See docs/v0.5.66.md.

## v0.5.65
- Gear Upgrade: equipped pieces show a compact `(E)` badge instead of `worn`.
- Shop Buy: `-1 [n] +1` quantity stepper (typed field, 1-99, capped by wallet and bag space); the button shows `Buy N (total c)`; resets to 1 on item change. Shop & Stash currency exchange is icon-only (`1000 [copper] → 1 [silver]` and back). See docs/v0.5.65.md.

## v0.5.64
- Bag is a fixed 35-slot grid with a used/35 counter; simultaneous pick-ups reserve slots so the bag can't pass 35; Stash -> Bag blocks at 35/35. See docs/v0.5.64.md.

## v0.5.63
- Mire Toad tongue is now a tapered, curved lash with outline, gloss and a droplet splash (cleans up if the toad dies). A hit while climbing now detaches the Hero with gravity and a small sideways nudge: no upward launch. See docs/v0.5.63.md.

## v0.5.62
- Perf pass #163: hit numbers are a baked bitmap font (zero canvas redraw / GPU upload per hit); mob HP bars share one Graphics (batch breaks); Whisperwood fog and light shafts cull off-screen; quest / drop / level-up saves go through `saveLater`; HUD skips unchanged regen class and caches hotbar slot elements. See docs/v0.5.62.md.

## v0.5.61
- Silver currency (1 Silver = 1,000 Copper) with Copper <-> Silver conversion in Shop and Stash.
- Book of a Hero (Bramble, 1,000c): confirmed attribute respec.
- Bag cap 40 -> 35.

## v0.5.60
- Journal icons (quest tiles, Copper, item rewards, Shrine pin) work again: they are inlined data URIs and were being prefixed with the site base path.
- Journal and Skill Tree: clicking the selected entry no longer deselects it.
- Journal shows only finished and current objectives; future steps stay hidden.
- Mist on the North Road: "Find Wren in the Whisperwood camp north of Meadow East."
- Ember in the Scale: no level / STR requirement; Flame Cleave is learned in the Skill Tree; reward is 3 Elemental Essence + 1 Fire Shard (plus XP / Copper).
- Dialogue no longer states levels ("Wow, you've gotten strong...").
- Ila's Exchange: click buttons to choose the material to give and to swap.
- Quest potion rewards raised to 5-10, Draughts from the Whisperwood chain on, HP / MP alternating.

## v0.5.59
- Holding a skill hotkey recasts it the moment it is ready (and castable), like holding F. Potions don't repeat.
- Console `tp` and `help` list areas as `id (Display Name)` from map_layout; `tp` also takes a display name (`tp dirt cave`, `tp pilgrims road`).

## v0.5.58
- Quest items (quest-only items and anything an active step wants) can't be dropped or sold. If Cinderback is down and the Live Ember is gone, Calden hands over a new one.
- Boss / named-mob respawn timers (Hollow Stag, Old Stump, Golden Sheep) are saved as wall-clock kill times: changing area or reloading no longer skips them.
- Save hardening: backup key `meadows.save.bak` before migrations, NaN / negative hp, mp, coins, xp fixed on load, orphan gear purged, `addItem` ignores qty <= 0, failed `localStorage` writes never crash autosave.
- Settings: Import save next to Export save, with validation.

## v0.5.57
- Perf pass from audit #147 (no art change): `setDepth` only when the depth changed; mob label / alert / HP bar hidden and not redrawn off-screen, HP bar redrawn only on change; idle mobs > 1.5 view-widths away sleep (no AI, body off) and wake inside 1.3; off-screen NPC puppets not posed; scratch reuse in `solve` / `sample` / `eventsBetween`, `drawOrder` cached per key, `nearbyDrops` once per frame, `declutterMobLabels` scratch rects; fireflies = one baked disc + one update loop instead of Circle + 2 tweens each.

## v0.5.56
- Economy pass (#146): Magic Bolt 4 MP, MP regen 1.0 + 0.2·SPI, smoother Lv 4-7 XP curve, Power Strike R1 160%, Lightning/Fire Shard second sources and higher rates, Leather Scrap on Mole/Crow, more Training Scrolls and Monster Essence on Lv 3-9 mobs. See `docs/v0.5.56.md`.

## v0.5.55
- World climbables: ropes by default, vines in Whisperwood, tinted-rope iron chains in shrines/ruins; 3 Dirt Banks West roots removed; vine depth pinned behind the Hero. See `docs/v0.5.55.md`.

## v0.5.54
- Fix for itch.io "Too many files in zip (1003 > 1000)": `dist/` is now 706 entries (677 files).
- The 174 chibi item icons are bundled into the JS as data URIs (`src/art/iconData.ts`, sources in `src/art/icons-chibi/`); the legacy `public/art/icons/` folder (123 unused files) is deleted.

## v0.5.53
- One cozy-RPG UI system: new `src/cozy.css` (loaded last) with shared parchment / wood / gold tokens. The `all: unset` button reset and the stretched green 9-slice pills are gone; one rounded (10px) button family: Primary (gold), Secondary (parchment), Danger (crimson), Disabled. Tabs share one parchment look.
- Nunito 500 / 600 bundled, so medium and semibold text no longer snaps to 700.
- NPC choices are warm rounded left-aligned cards; a soft veil dims the screen behind windows.
- Shop: Sell tiles keep price and stack count in opposite corners; the quantity slider is a `-` / count / `+` stepper.
- Menus share one minimum height; Storage tiles 58x58; keyboard hint footers removed.
- Skills: trained skills drag onto any hotbar slot. A second click on a selected tile / skill deselects it.

## v0.5.52
- Early-game dialogue and objectives: Pell's gift line, Mara's junk line (no Bones; she won't buy materials you need), plainer objectives (no keybinds), Path lore from Calden, "until you are strong enough" instead of a level number.
- Tamsin's Chat now explains STR, INT, AGI and SPI in one conversation; Calden's Power Strike line names Monster Essence and Training Scrolls only.
- Wool Before Winter: 12 Wool, no Fur. Rage (The Bargain of Rage) starts only after Power Strike rank 1.

## v0.5.51
- Lag pass 4: WebGL context no longer uses a 4x MSAA 1080p back buffer (`antialiasGL: false`) and asks for the high-performance GPU; HUD repaints at 20 Hz instead of every frame; `scripts/perf.mjs` reports JS time per frame. Software-GL frame time -20..24%; see `docs/v0.5.51.md`.

## v0.5.49
- Old Bone retired; Bone (Uncommon) drops 5-8% from Boar, Angry Bull, Moss Wolf and Briar Boar. Rank 5 recipes that used Feather / Wool now use Bone.
- Skills: Training Scrolls on every rank of every skill; Rank 1-2 cuts (Power Strike, Rage, Dig In, Magic Bolt, Mana Shield, Thorn Volley, Spirit Flow); locked skills no longer show costs; Chain Spark follows Fire Bolt and Root Lash sits after Thorn Volley.
- Combat: slower ranged mobs, monster stagger resistance, Accuracy / Evasion +1 per level with level-scaled mob stats.
- World: smaller Field Mice; Sunlit Hollow's oak moved to mid Meadow East with no marker or prompt; stronger Golden Sheep with gear + junk drops (5 min respawn).

## v0.5.47
- UI polish from Oded's playthrough: Skills window keeps one width before and after a Path; slimmer buttons and lighter body text; redundant control hints removed.
- Shop: wider frame with parchment tabs, full gear stats with a diff against the worn piece, yellow quest mark, nothing selected after a sale, quantity slider for stacks.
- Gear cards: no roll text; the green / red change sits beside the stat badge.
- Calden: "Upgrade Gear" is its own option in his menu (out of Skills); upgrade costs smoothed.
- Consumable quick slots start empty, can be dragged onto from the bag (and cleared by click); Jump is rebindable.

## v0.5.46
- Perf (issue #132, round 3): the Whisperwood / Veil fog, light shafts and glow were world-wide `Graphics` objects that Phaser re-triangulated every frame; they are now baked-ellipse/shaft images (culled off-screen). Meadow grass tufts redraw only on screen. The always-visible HUD no longer carries CSS `drop-shadow` filters or the infinite blended regen animation. See `docs/v0.5.46.md`.

## v0.5.45
- Perf (issue #132): puppets no longer rebuild bone order and a part->bone map every frame; mobs far off-screen are not posed or drawn. The 1920x1080 sky/hill backdrops (about half of all GPU texture memory) now load per area instead of all at boot: 91 -> 50 Mpx resident, faster boot. `scripts/perf.mjs` is a headless frame-time harness.

## v0.5.44
- Pilgrim's Ascent (ported from PR #120 onto current main): Solhaven's east arch opens to Pilgrim's Road (Lv 10-11), Cairn Ridge (Lv 11-12) and the hidden Weeping Grotto. Crag Ram (approved cleanup) and the animated Ridge Hawk (replaces the Amber Shrine Moth) as rigged mobs, Curled Horn Flake / Speckled Eggshell junk wired, quest arc (Clear the Pilgrim's Road, Hides for the Forge, Hawks over the Ridge, The Lantern Pool) and Torin's forge. See `docs/v0.5.44.md`.

## v0.5.43
- Ten sell-only junk drops, Forest Shrine altar (inspected for The Cold Shrine), Silk in the Veil, Carry the Warning East, Mire Toad Fiber fix, four Solhaven side quests (Cloaks for the Pass, Lamp-Post Repairs, Embers in the North, Quiet the Catacombs). Skeleton / Fire Imp / Stone Sentinel do not exist yet, so some items have no source and two hunts use stand-ins. See `docs/v0.5.43.md`.

## v0.5.42
- Unified icon-tab menu bar (C / I / K / J / Settings), rarity-outlined inventory with gear diff chips and Quest filter, paper-doll Hero sheet, skill rank pips + hotbar badges, Settings tab with save export. See `docs/v0.5.42.md`.

## v0.5.41: open-book journal and pinned tracker (Phase 2)
- Journal (`J`) is a two-page book: Active / Available / Completed tabs with counts, quests grouped by zone with status badges and a pin icon; right page has the giver portrait, story, objectives with live bars, Pin / Unpin and reward chips (rarity tint). Keys: Up/Down, Tab / Left / Right, `P`, `Esc` / `J`.
- HUD tracker shows at most 3 pinned quests (compact rows, `3/8 Wool`, "Ready — return to <NPC>"), `+N more (J)` footer. New quests auto-pin while there is room; unpins are remembered. Saved as `pins` / `unpinned` (old saves default to the first three).
- See `docs/v0.5.41.md`.

## v0.5.40: UI foundation and NPC dialogue (Phase 1)
- Bundled Fraunces + Nunito fonts, bigger type scale, primary / secondary / danger buttons, erase confirmation defaults to Cancel, HUD area name no longer clipped.
- Wide bottom dialogue box with portraits (36 painted, 12 NPCs x 3 expressions), typewriter with soft blips (no skipping mid-line), E / Space / Enter / click advance, Backspace back, Esc close; quest tracker hidden and the NPC faces the hero while talking.
- NPC choice menu (turn-in, quest, Chat, service), Quest Offer card (Accept / Not now), reward icons and Equip on the completion card.
- See `docs/v0.5.40.md`.

## v0.5.39
Materials, drops and recipes overhaul (issue #121). 22 crafting materials with `rarity` (9 common, 9 uncommon, 4 rare); Bark / Log / Root -> **Wood**, Wisp / Soul / Holy / Cursed Dust -> **Dust**, Earth Crystal -> Earth Shard; Ice Shard and Holy Essence removed; new Bone, Sharp Tooth, Thick Hide, Iron Ore, Rune Stone, Chieftain's Sigil, Diamond, Ancient Relic. Meadow Shrine is now the playable **Forest Shrine** east of the Veil Glade (Lv 8 Frost Moth, Wraith, 1-2 Old Stumps); Possessed Mouse, Night Stump, Dusk Wisp, Lantern Wisp removed. Drop tables reworked (Wood only on plant mobs, no Metal Scrap on animals, new uncommons). Root Lash and Spirit Flow move to the Magician: 7 + 7 skills. Ranks 1-5 of those 14 skills use the locked recipes; saves migrate old materials. Eight new items have no icon yet (see `docs/v0.5.39.md`).

## v0.5.37c
Solhaven v2 art wired: the five buildings, Spirit Fountain and Sanctuary Tree use the `*_v2.png` carved-sandstone sprites (v1 files kept). Hall and Apothecary rescaled, plaza and terrace dressing respaced, rooftop nook lowered to match the shorter Apothecary. See `docs/v0.5.37c.md`.

## v0.5.37
Sunfield and Solhaven. Meadow Town is now **Sunfield** on screen (id `meadow_town`, saves unchanged). New Lv 10+ city **Solhaven** east of Dirt Banks East: three terrace tiers, the eight painted buildings and props, Stash, fast travel stop, four sealed spoke arches, a rooftop nook. Orion, Torin, Lyra, Kestrel and the Shrine Keeper are rigged (no static NPC sprites left). Five Solhaven quests. See `docs/v0.5.37.md`.

## v0.5.36
Zone overhaul and secrets. Meadow West and Briar Trail rebuilt as multi-tier maps (hills, ledges, ladders / vines / ropes / roots); Hollow Oak and Ruined Arch landmarks; thick mossy bough ledges in Whisperwood, Briar Trail, Veil Glade. Two hidden zones with no portal ring (Up or E at the landmark): Sunlit Hollow (rare Golden Sheep) and Canopy Sanctum (Lantern Shrine). Three secret quests: Shrine in the Canopy (inspect), A Light Worth Mending (Cracked Lantern drop), A Quiet Nod (Antler Crown or Hunting / Meditation rank 2). See `docs/v0.5.36.md`.

## v0.5.35
Visual polish: grounded Wraiths, lower Wisps, props sunk into the grass, boss-shrine label, ladder top, mole spawns, shop/Paths/Pause/Passives UI. See `docs/v0.5.35.md`.

## v0.5.34
Rigged Bramble and the six forest / spirit mobs (no static PNG mobs left), v2 worn heads, v2 icons. Charred Glade is now the Veil Glade (Nature + Spirit, Lv7-10; old saves alias in); Ember Hound, Ash Golem, Bark Crawler, Cinder Wisp removed; Briar Trail and Glade run Moss Wolf, Briar Boar, Possessed Mouse, Soul Silk Widow, Lantern Wisp, Wraith. Soul Drain, Soul Crush, Spirit Flow (SPI). Hollow Stag has its own signposted room off the camp, 10 min respawn with a shrine timer, guaranteed Spirit Essence + 25-99 Copper, Antler Crown / Staghorn Blade, hybrid Magic Sword / Quarterstaff. Whisperwood spawns spread, camp Stash, Wren upgrades gear, passives "train". See `docs/v0.5.34.md`.

## v0.5.33
Zone-entry lag: every rig atlas loads once behind the title (Boot), the entry hold is 400 ms at most. Town Scroll (Mara + Bramble) travels to the nearest town/camp; Bramble sells Mara's consumables and the Briar Staff. Two-handers (Greatsword, Double Axe): smash only, swing x1.6, skill cooldowns x1.28; Double Axe is now a rare drop. Camp tent sits on the grass, soft shadows under big props, Meadow East props. Cinderback Lv6 / 480 HP / 68 ATK. Wisps hover 1.55 tiles. One essence family per monster; Earth Sprite stone 40%, Burrow Mole 30%. Spark Bug is now Cave Bug (Nature essence, no shards). Bare fists when unarmed. 40-slot bag. Earthbreaker FX in front, bigger and bolder, with ground cracks. Death respawns at the nearest town/camp. Selective weaknesses (no blanket Nature/Elemental mirror). Flame Cleave 180% / 18 MP / 2.6 s. See `docs/v0.5.33.md`.

## v0.5.32
Heartwood is now Log and Moss Fiber is Fiber (ids, icons, data, migration). New Charred Glade (Lv8-10) north of Whisperwood Camp with Ember Hound, Ash Golem and Cinder Wisp, ember ambience and its own music. Log, Metal Scrap and Leather Scrap fill the Briar Trail gaps; Fire Shard recipes restored on Flame Cleave / Fire Bolt / Rage. See `docs/v0.5.32.md`.

## v0.5.31
Materials consolidated into reusable families: Wood = Bark + Heartwood, Plants = Root + Moss Fiber, Stone = Stone, Earth = Earth Shard + Earth Crystal, new Metal Scrap. Twig, Branch, Log, Dry/Tough Root, Pebble, Clay, Stone Chunk, Earth Grit, Copper Nail, Toad Gland, Iron Ore, Fire Crystal and five junk misc removed; drops, recipes, exchange and quests moved over; old saves migrate. See `docs/v0.5.31.md`.

## v0.5.29
Whisperwood Camp (Wren moved here, Bramble sells the Leather set), Wren's three-step Hunting chain (Hunting tab hidden until it is done), Briar Trail with Moss Wolf / Bark Crawler / Briar Boar, Shrine Camp with two quests, free fast travel between town and the camps. See `docs/v0.5.29.md`.

## v0.5.28
Zone-entry hold until rigs are drawn, level-scaled monster HP/attack, Ember Beetle drops Cracked Bank Stone (1%), Whisperwood props seated, `slash_up_1` up-swing, soft blue Mana Shield glow, `(+N)` attribute text, Calden stone needs level 5 only, unique item icons and worn frames. See `docs/v0.5.28.md`.

## v0.5.27
- Climb step-off and Meadow East grove platform/rope fixes; help panel bottom-left with `H`; Magic Attack split from Weapon Attack; Oak Wand, Ember Wand, Elder Staff, Greatsword, Double Axe; per-class attack rates and in-hand sprites; skill materials -25%; gear upgrades use specific materials + Essence; Ila's Exchange at level 5 with Calden as the early guide. See `docs/v0.5.27.md`.

## v0.5.26
- Dash plays the `crouch` pose. WASD movement removed. Keybindings menu (Esc): basic attack, 3 attack skills, 2 buffs, 2 consumables, dash; saved separately. Bar is 7 slots. See `docs/v0.5.26.md`.

## v0.5.24
Console, quests, balance & ladders. Console `items` shows ids and `attr <str|agi|int|vit> <n>` sets a base attribute; Mara's slap lands with her line; low-level gear drops -0.25 points; Crow HP -15; Beyond the Pasture Gate hunts 5 Burrow Moles + 5 Earth Sprites; named foes attack +4; Ember Beetle Lv5 attack 32; second climbs on long ledges (Meadow East, Dirt Banks); Rage is flat (+3 atk / -2 def, +2 / -1 per rank); Calden's menu drops the Magician tab. See `docs/v0.5.24.md`.

## v0.5.21
Playtest fixes. Gear drops of level 1-5 mobs +0.5 points; quest marker scale divided by ZOOM; climbing Hero draws above the grass overhang; Dirt Banks water 8 px lower with animated end caps (`river_front_cap_{left,right}_f0..f3`, PNGs added separately) and a seamless middle run; no class locks on gear; smooth defense mitigation and a gradual level-difference damage factor.

## v0.5.20
Audio. One music loop per area (`music_<area>.ogg`, mp3 fallback), 1.5 s crossfade, no restart when you return within the fade; 25 SFX from files replace the synth tones (50 ms cap per sound). Starts on the first click/key. Menu (Esc) has Sound on/off and Music / Effects volume, saved under `meadows.audio.v1`. See `docs/v0.5.20.md`.

## v0.5.19
Audit UI fixes. Journal rows are plain list rows (the v0.5.16 rules lost to `.panel button:not(...)`; now scoped under `#p-journal`); an open reward card survives a reload (`pendingReward` in the save); Mara's gift card shows its own line; shop key hint no longer clipped; quest markers sit above the nameplate; classic help line. See `docs/v0.5.19.md`.

## v0.5.18
Combat feel & controls. No swing root (facing lock 260 ms); basic attack is a 3-hit chain (slash, slash, smash_v2 finisher, 1.8x knockback); no-expiry attack buffer and 150 ms skill buffer; Up no longer jumps, Up attack, air down-strike with bounce, Up/Down aims bolts 38 degrees; contact bumps keep the attack pose; Z attacks, Shift dashes (i-frames); `?combat=classic` for the old feel; Phaser delta smoothing fixed. No new art. See `docs/v0.5.18.md`.

## v0.5.17
Combat feel & movement. A hit during a mob's wind-up cancels its attack (immune after 3 chained cancels); attack timing jitter +-30% and odd pauses; Down crouches (new `crouch` clip, high shots pass over); Down + Jump drops through ledges; the Hero stands still for a ground swing; walk jitter fixed (camera follow no longer rounds the scroll); a tap of Up grabs a ladder; slash/smash picked at random. See `docs/v0.5.17.md`.

## v0.5.16
Menus & UI. One shared list selection (`src/ui/select.ts`): click or arrows select and stay selected, hover only shows a tooltip. Paths: selecting previews, a Train / Learn button trains. Shop: tiles select, Buy / Sell buttons act. Journal sections Available / In progress / Completed. Objectives larger with "Quests:" / "Farm list:" headers, placed under the hints box. Solid hints (arrows bold), readable hotbar key labels, Hero sheet width fix. See `docs/v0.5.16.md`.

## v0.5.15
Onboarding & title. Title menu and logo scaled for 1920x1080; one-time Welcome notice for new characters (existing saves skip it); bigger pulsing unspent-points badge on the HUD and Hero sheet; stat rows no longer shift on click, with clear hover/selected states and a visible + button. See `docs/v0.5.15.md`.

## v0.5.14
Playtest quick fixes. Quest markers, damage numbers and the enemy "!" are smaller; damage numbers rise above the mob; looted items keep their size on pickup; no screen shake on crits, Power Strike or Mara's slap; the climb "↑" is gone. Intro step 7 completes when points were already spent (stuck saves are freed on load). Practice post: hits under 15 damage are nullified ("Too weak"). Bargain of Rage step 2 reads "Reach the east end of Meadow East." Path of the Warrior needs 10 Twig; Wool Before Winter 8 Wool + 12 Fur. Shops open after the quest talk; shop items an active quest needs get a yellow "!". Field Mouse HP 55 -> 25, mouse fur 27% -> 20%, sheep fur removed, sheep wool 30% -> 50%. Console: `whatdrops <monster>`, `items [category]`. See `docs/v0.5.14.md`.

## v0.5.13
Gear upgrades (+1 to +5) at Calden: Copper + family materials, +1 weapon damage per level, +1 defense at +2 and +5, shown as "Meadow Blade +2". Gear `family` tags give Nature, Elemental and Spiritual synergies (2 and 3 piece tiers), listed on the Character sheet and tooltips. New tabs `gear_upgrades`, `gear_materials`, `gear_synergies`. Uniques untouched. See `docs/v0.5.13.md`.

## v0.5.12
Balance pass and the first ten Unique monster gear pieces. XP to next x2.5 from Lv4 (Lv4->5 1,440; Lv9->10 4,410). Magician MP costs -25-30% (Magic Bolt 6, Mana Shield 10, Thorn Volley 10, Fire Bolt 12, Chain Spark 15). Hollow Stag HP 1600 -> 900. Whisperwood regulars pay ~2x Copper and junk. Basic zone gear ~1 per 60-120 kills (Steel untouched). Meditation 1, 2, 3, 5, 7, 10, 14, 19, 25, 32 essence/hour. Uniques: Mole-Claw Knife, Bullhide Girdle, Sprite-Stone Staff, Ember Carapace, Spark-Touched Wand, Moss-Woven Mantle, Mire-Hide Boots, Wisp-Thread Cowl, Shrine-Light Charm, Antler Greatclub; amber "Unique" look; icons reused through `ICON_ALIAS`. See `docs/v0.5.12.md`.

## v0.5.11
The passive tree becomes two NPC-taught features with separate upgrade slots. **Meditation** (Ila): Nature and Elemental Meditation, 2, 3, 5, 7, 10, 14, 19, 25, 33, 44 essence/hour; rank 1 costs 5 essence and takes 5 min. **Hunting** (Wren, after "Mist on the North Road"): Nature/Elemental Tracking +4% category drop rate per rank, Hunter's Luck +2% per rank for a bonus drop roll. Old saves keep their ranks and unlock what they had. See `docs/v0.5.11.md`.

## v0.5.10
Grind feel, auto-loot (all drops), kill streak bonus, +Copper text and XP flash, UI polish (storage label, toast dedupe, `+N pts (C)`, controls F), eight-step intro, higher quest XP, hunt-first tracker with area hint, softer Lv4+ XP curve, fewer hits to kill, Meadow Dew 10 Copper, more early gear drops. See `docs/v0.5.10.md`.

## v0.5.9 (in-world prompt and exit labels)

The "E:" prompt is a small dark rounded tag with bold cream text at name-label size and an "E" key-cap; it sits just above the target's name label (NPC, Storage, Practice Post) so it no longer covers the body. Exit labels sit just above their portal instead of high in the sky. Write-up in `docs/v0.5.9.md`.

## v0.5.8 (painted title screen)

The title uses `public/art/title/title_bg.png` (cover, centred, static) and `title_logo.png` (42% wide, 6% from the top, soft fade-in) instead of the CSS hills and the "Meadows" heading. Compact parchment menu below the logo; `?notitle`, keys and the erase confirm unchanged. Write-up in `docs/v0.5.8.md`.

## v0.5.7 (Dirt Banks river ripple)

The river front uses the new `river_front_ripple_f0..f3` frames (surface line itself rises and dips). The sideways drift is removed so the tile phase stays aligned with the end caps. Old `river_front_f*` files kept. Write-up in `docs/v0.5.7.md`.

## v0.5.6 (Sunny Pasture and Whisperwood on the painted kits)

Sunny Pasture uses Meadow West's tiles, sky, far hills and portal with its own `pasture/near-hills.png`; props follow the kit's layout table with a per-prop surface height (`kitProps.ts`) and `farm_gate_v2`. Its two ledges snap to 640 px (same left edge). Whisperwood (`src/scenes/world/wood.ts`): moss ground, `branch_*` ledges, vines, East ropes, painted bog (bed + front), misty sky with `far-trees-v2` / `near-trees-v2`, and the slot-mapped forest props. Placeholder pixel tiles, decor, graphics climbs, the bog band and bog ripples are gone; every area is now a kit area. Dirt Banks river stones now rest on the walking line. Write-up in `docs/v0.5.6.md`.

## v0.5.5 (Dirt Banks on the painted kit, kit.ts underside fix)

Dirt Banks West and East are drawn from the painted `dirt_banks` kit (`src/scenes/world/banks.ts`): sandy/clay ground and shelves, `ledge_hop` for 3-tile platforms, root ladders, East's ropes, an animated painted river (bed, wave frames f0-f3 at 6 fps, lip). West uses the West sky with far-bluffs and near-banks; East uses `cave.jpg` with its tiles and props tinted `0xd8b4b0`. The old water band, graphics climbs, pixel decor and portals, the drawn cave ceiling and torches are gone. `platform_under_right` now sits at `x + w - 192*S` (it stuck 64 px past every Meadow West/East shelf). Geometry unchanged. Write-up in `docs/v0.5.5.md`.

## v0.5.4 (Practice post v3, death pose, Boar telegraph, mob spacing)

Meadow Town practice post is `practice_post_v3` with its hit wobble (mirrored from the right), moved to tile 35 (clear of the cottage). Death plays `death2` and holds, fully opaque, no regen glow or "+"; 1.5 s beat, 0.4 s fade, respawn. Boar: 0.4-0.5 s wind-up before every hit, no contact bumps, attack 17-29 (about 5-6 hits at level 5). Melee mobs stop at sprite contact. Write-up in `docs/v0.5.4.md`.

## v0.5.3 (First-session fixes)

WebGL world labels now match the `?canvas` size (v0.5.2 numbers). Title screen (Continue / New game) and a one-time control hint. Power Strike rank 1 costs 5 / 2 / 20; the twig errand drops a Twig per mouse. Tutorial shop pre-selects the Strawberry and ignores a stray Enter; Q step selects the Strawberry. Paths waits for the Quest Complete card, whose title fits; tracker stays put. Ladder grab 28 px with an "↑" cue. Copper and quest items auto-pick up; hit numbers sit beside mobs. Write-up in `docs/v0.5.3.md`.

## v0.4.9 (Gear visuals on the Hero; package version 0.5.3)

Every worn piece shows on the Hero, empty slots show the bare look (boxer shorts, no scarf). New Starter set (Bandana, vest, pants, boots, gloves; defense 0) worn from the start; older saves get it once in empty armour slots. Cloth, Linen, Trail, Leather (leather2 art) and Hide (hide2 art) show; sleeves follow the body slot; shins follow the legs x feet table. Leather/Hide items use the `leather2_*`/`hide2_*` icons. Art untouched.

## v0.5.2 (Hero motion, skill effects, label fixes)

Review round: crowded-name and "E:" overlap checks fixed (text boxes were ZOOM times too small), names/signs at ~1.6x, Power Strike more opaque, Earthbreaker wave ends at its hit range.

Town walk (`walk`, 78 px/s, 1.33x playback) and field run (`run_v2`, 111 px/s). Climbing uses the `_v3` clips, lifted near the bottom so the feet stay out of the ground. Power Strike, Earthbreaker, Root Lash and Flame Cleave play the painted `_v2` sheets. Jump ~25% lower (apex ~53 px) with the 2-tile hops lowered to 1.5 tiles. Crowded mob names no longer overlap; the "E:" prompt hides the label behind it. Write-up in `docs/v0.5.2.md`.

## v0.5.1 (UI layout and met/missing contrast)

Windows capped to the stage and above the skill bar (content scrolls), wider and roomier. Paths: tree left, 400 px detail panel right, cost lines name-left/count-right on one line. Every requirement or cost line (Paths, passives, shop price, journal, tracker) shares one look: green check and count when met, red cross and red-brown count when missing. Write-up in `docs/v0.5.1.md`.

## v0.5.0 (Feel and readability)

Walk shake fixed (the Hero was drawn one physics step behind the camera; camera pixel rounding removed). Walk and run 25% slower. Jump lower, but only to ~70 px (not 30%), the least that still clears 2-tile ledges. In-world text is 2.15x, bold, in the UI skin's rounded face with its brown edge. Drops half size. Spells leave and fly at the belt. Write-up in `docs/v0.5.0.md`.

## v0.4.8 (Hide gear shows on the hero)

Equipped Hide cap, vest, pants, boots and gloves show their `*_hide_*` swaps, same rules as Leather. Mixed sets show each slot's own set; pants and boots from different sets show the boots' set on the lower leg. Write-up in `docs/v0.4.8.md`.

## v0.4.7 (Leather gear shows on the hero)

Equipped Leather cap, vest, pants, boots and gloves now show on the Hero in every animation (pants + boots use the combined shin frames; the cap keeps blink and hurt). Unequip restores the base part; the outfit is read from the save every frame, so it shows from the first frame after load. Write-up in `docs/v0.4.7.md`.

## v0.4.6 (Chibi UI skin)

Every window, button, slot, bar, tab, scrollbar, dialog, toast and tooltip card now wears the parchment-and-honey-wood skin (`src/skin.css`, art in `public/art/ui-chibi/`). Paths nodes, banners, F2 menu and console unchanged. Write-up in `docs/v0.4.6.md`.

## v0.4.5 (Smash with a drawn smear)

The Hero's smash plays `smash_v2` (smear painted into the clip); the separate smash arc is gone. Damage, number, spark and dust land together on the clip's `hit` event. Slash unchanged. Write-up in `docs/v0.4.5.md`.

## v0.4.4 fix round 2: arcs drawn from the blade, impact on the drawn hit frame, bolts from the drawn tip

## v0.4.4 (Skills, combat effects, cast, chest)

Chibi skill and passive icons everywhere; painted `slash_arc`/`smash_arc`, `hit_spark` and `levelup_burst`, chibi mote and thorn; Magician bolts play the Hero's `cast` clip and appear at the sword tip on its `cast` event; the Town storage chest and Meadow East's straight-tiling v2 hills are the new art; F2 has FX preview buttons. Gameplay unchanged. Write-up in `docs/v0.4.4.md`.

## v0.4.3 (Hero moves, chibi mobs, Wren and icons)

The Hero now **jumps, falls and lands** with his own clips, climbs ladders and ropes **seen from behind** (`hero_climb`, moving and still), **alternates slash and smash** on basic attacks, **dies** with the death clip, **sits** (key **X**) and **cheers** when a quest completes. All 22 mobs and **Wren** are on chibi rigs; item icons and mob shots are the chibi art. **Rigs load per area** (plus quietly in the background), so startup carries less than before. The F2 clip viewer lists every character. Gameplay is unchanged. Write-up in `docs/v0.4.3.md`.

## v0.4.2: Town and West, new look
- Meadow West and Town drawn from their painted kits at native size; one kit renderer for all three Meadow areas.
- Fixed ground (no flat strip between grass and dirt) in West, Town and East; West and Town hills tile straight.
- Chibi props in Town (KIT.md layout, Town is now 47 tiles) and West (field set); West ledge is a thick platform with a ladder; ledge widths follow 128 + 256n px.

## v0.4.1 (debug menu)

**F2** opens a plain in-game debug menu (Esc or F2 closes; closed by default, no hint on screen). Tabs: **Areas** (teleport), **Mobs** (spawn any mob next to the Hero, "clear spawned"), **Quests** (any line, any step; earlier steps and dependency quests done), **Clips** (any character, any clip on loop at in-game size, prev/next). Gameplay is unchanged; the backtick console still works. Write-up in `docs/v0.4.1.md`.

## v0.4.0 (the new look, at full size)

The game now draws at **1920x1080** with a **160 px Hero**. The camera zooms the world 3.2x, so every gameplay number is unchanged and the world grows with the Hero (about 6.75 Hero heights top to bottom). The **Meadow East kit is native size** (a kit pixel is a screen pixel). The Hero, the five town NPCs and the six Meadow mobs are drawn by their **rigs and play their Studio clips** (the map of which clip plays when is `src/anim/clipMap.ts`). The UI is laid out on a 1920x1080 stage and the objectives panel moved to the top-right corner, off the field. Gaps: no jump or climb clips yet. Write-up in `docs/v0.4.0.md`.

## v0.3.2 (Meadow East from the tile kit: look test)

Meadow East is now drawn entirely from the painted tile kit (`art-direction/chibi/env/meadow-east/`) with the painted sky and two hill layers behind. Hills, terraces, ladders, ropes and portals are kit pieces; the front grass strip is drawn over characters and mobs. Gameplay, collision and spawns are unchanged, and every other map looks as before. Write-up in `docs/v0.3.2.md`.

## v0.3.1 (playtest fixes: west of town)

The town gets a **west side**: Meadow West moves left of town (mirrored, mice by the gate) and a new **Sunny Pasture** (3–5) lies beyond it; Pell stands at the west gate and new Heroes go west first. Meadow East loses the Old Stump and its bull pack: the Meadow Boar is now a single **Angry Bull** in the grove, and a new level 5 **Boar** holds the terraces. Mara slaps the Hero (18 HP) so the strawberry visibly heals; the chest steps are gone. The Paths window opens on the new Path after a Path quest with its first skill pulsing; objectives show count lines; a green **farm list**; affordable skills glow; ready quests show bold gold with ✓. Plain stat wording, 1.0 s hit invulnerability, mobs no longer spawn inside hills, and a drop-range pass (1–2 for level 1–3 mobs, 1–3 for 4+). Write-up in `docs/v0.3.1.md`.

## v0.3.0 (The Split Meadows and Whisperwood)

The Meadows split into **Meadow West** (flat starter field), hilly **Meadow East** (terraces with Meadow Boars, a raised grove with the Old Stump), **Dirt Banks West** (river, mud shelves, root ladders) and **Dirt Banks East** (a cave with galleries and Bank-Cracker's pit), with vertical levels: **Up/Down** climbs ladders, ropes and vines, **Down + Space** drops through a ledge. North of Meadow East opens the **Whisperwood** (5–10): Wren's camp, Wisps, Thornlings, Moss Lurkers, Mire Toads, a three-tier canopy, the bog and the **Hollow Stag** miniboss (charge, sweep, root stomp, phase 2). A five-quest chain from Pell and Wren, three new materials and the Hollow Antler trophy, and every Path skill's rank recipes rewritten to follow the map. Write-up in `docs/v0.3.0.md`.

## v0.2.9 (fixes before Whisperwood)

A new Hero starts with **Welcome to Meadow Town**, an eleven-step walk through town where each NPC teaches one thing for a tiny gift, then **Path of the Warrior** (Calden) and **Path of the Magician** (Tamsin). Path trees stay hidden until their quest is done, other quests appear gradually by level, NPCs never hand over quest materials, rewards are about a third of what they were, and every quest has new copy and ends on a completion banner and the rewards screen. Also: a **Back** button in conversations, magic scaling with **INT**, a journal that shows only startable quests, a gray side slash for the basic attack, drops down 25% with no stack above 3 per kill (Copper excepted), and buffs and attacks only in their own slots. Write-up in `docs/v0.2.9.md`.

## v0.2.8 (Magician Path)

A second Path: ranged and MP-hungry. **Magic Bolt → Mana Shield → Fire Bolt / Thorn Volley → Chain Spark**, with projectiles you can see in the air, family-coloured effects and damage that lands when they arrive (Chain Spark leaps between foes, Fire Bolt burns, Thorn Volley throws three thorns, Mana Shield wards you for a third less damage). A new town NPC, **Tamsin**, runs the tutorial (**The Quiet Spell**). The Magician tab of the Paths window (**K**, Tab to switch) is a full tree. Write-up in `docs/v0.2.8.md`.

## v0.2.7 (Paths)

The character is the **Hero**, who walks **Paths**. The Warrior Path is a visual skill tree (**K**): train a skill once you have the one before it in the chain, no level gate. Equip slots are now **attack 1–4, buff 5–6, potions Q / G**. Calden has a short tutorial quest (**The Hero's Paths**). Also: a class-neutral **Club** as the starting weapon, a slash for the basic attack, Pell's quest markers, Field Mouse 4 XP / Wool Sheep 8 XP, and **E** closes the NPC window it opened. Write-up in `docs/v0.2.7.md`.

## v0.2.6 (rewards, markers, tougher mobs, real recipes)

Playtest notes on v0.2.5: a quest **rewards screen**, gold `!` / `?` **markers** over quest NPCs, an **Objectives (L)** button in the journal, `3/8` **progress counts**, exact shop gear and gear bonuses on the character screen, lower Warrior HP (100 + 7/level), whole-number passive production (1/h at rank 1), faster mobs with longer reach, wide patrols with give-up-when-stuck and ledge jumping, **contact damage** (40%), no skill queue, Frost Moth out of the Dirt Banks, five junk items gone, **twice the XP per level from level 4**, an explicit recipe for every rank of every live skill and passive (10–40 per material, no Heartwood), weaknesses and immunities (Flame Cleave is Immune on elemental mobs), and Hot Edge that can actually be started. Animations: the normal attack is the overhead smash, Power Strike is a forward axe cut, Flame Cleave is a fire fan. Write-up in `docs/v0.2.6.md`; sheet patch `scripts/sheet-patches/v0.2.6.py`.

## v0.2.5 (feel, drops, quests, talk)

Playtest notes on v0.2.4: a satisfying slash (trail to the real hit range, damage on the impact frame, hit-stop, crit shake, sparks) and a distinct animation for each skill; drop-rate pass; Earthbreaker trains with Earth Shard and Clay; Dig In is a simple 1-minute +50% defense buff; Rage is gone from the character sheet unless it's actually on; Bank-Cracker shows up in the Dirt Banks during A Crack in the Dirt; slightly faster swings and shorter attacking-skill cooldowns; a few longer mob reaches; three new quests (Ila's tree, Mara's coat, Pell's banks) with multi-line dialogue. Write-up in `docs/v0.2.5.md`.

## v0.2.4 (The Dirt Path)

Pell's first job past the east pasture: **The Dirt Path**, plus two new regulars in the Dirt Banks.

1. **The Dirt Path (B-001).** After you spend a first passive point, the journal opens this short hunt. Talk to Pell, defeat 4 Crows at the east end of Sunny Pasture, take the dirt path into the Dirt Banks, then defeat 5 Burrow Moles and 3 Ember Beetles and return to Pell. Rewards: 120 XP, 25 Copper, Nature Essence ×8, Elemental Essence ×5, Meadow Dew ×2 — a taste, not a skipped rank. No skill is granted.
2. **Spark Bug and Frost Moth** now wander the Banks (east and west ends). They share the Banks' roots, grit and warm stones, each drop a unique extra (Spark Shell, Pale Wing), and their warrior gear is rare (~1 in 150–200 kills). Monster Essence is more common than Elemental Essence. The Meadow Shrine stays closed.

Write-up in `docs/v0.2.4-dirt-path.md`. Warrior only; Soul Guard, the Shrine, and infusion stay parked.

## v0.2.3 (playtest notes)

Twenty-one playtest fixes on v0.2.2: lighter basic knockback, mob movement speed restored (animation stays slow), inventory click-to-select with tabs and gear comparison, hidden sell prices and roll ranges, quest-gated skills stay hidden until discovered, Earthbreaker and Flame Cleave unlock training only, Power Strike costs 20 Monster Essence, a Short Sword in Mara's shop, flat +1 attack per 2 STR, Rage tint and Wild Apple replaced by Strawberry and Blueberry, a nicer on-screen quest tracker (L), lower skill MP costs, more copper from Crows and Dirt Banks, a practice post you can hit from melee range with real damage numbers, and a one-shot skill cooldown queue. Write-up in `docs/v0.2.3-fixes.md`.

## v0.2.2 (passive tree + Ila)

The third playable milestone of v0.2.

1. **Nature and Elemental trees (T).** Each has a production node (category essence only) and an efficiency node. Rank 1 produces 1.5 essence/hour on a steep 1.6× curve; rank 0 yields nothing. Production continues while you are away. One upgrade at a time, 10 minutes for rank 1 (then 16, and so on). Spiritual and Hunter's Luck stay parked.
2. **Ila's 10:1 bench** is open in Meadow Town. Common Nature materials (including Dry Root) become Nature Essence; Earth Grit and listed shards become Elemental Essence. Enter exchanges one batch of ten.
3. Write-up in `docs/v0.2.2-passives.md`.

## v0.2.1 (Warrior quests)

The second playable milestone of v0.2. Nature and Elemental **passive** trees follow in v0.2.2.

1. **Journal (J).** Four Warrior skill questlines: The Weight of a Swing (Power Strike at lv2), Blood Up (Rage at lv3), A Crack in the Dirt (Earthbreaker, from a Cracked Bank Stone), and Hot Edge (Flame Cleave, from a Smoldering Scale). A slim tracker sits on the HUD; Calden finishes talk and turn-in steps. Soul Guard / Shrine stay parked.
2. **Practice post** by Meadow Town's east gate: E to begin, then 3 basic **F** hits after the Twig turn-in grant Power Strike rank 1 and bind it to the hotbar. New characters start with potions only on 5 and 6 — skills are no longer known at rank 0.
3. **Named foes.** Wool-Shoulder, Bank-Cracker, and Cinderback spawn only on their hunt step and do not respawn. Cinderback always leaves a Live Ember (not a 100% drop-table roll, so droprate bonuses cannot multiply it).
4. **Root Lash and Dig In** (B-001) train at Calden once you meet the sheet gates (lv4+STR 6 / lv5+STR 7). Root Lash is a 145% line with knockback on non-bosses; Dig In is a 0.5s (+0.05s/rank) window of +100% defense and knockback immunity. Mixed recipes (Bark, Twig, and Earthbreaker's Twig override at r2) are live.
5. Full write-up in `docs/v0.2.1-quests.md`. Player-facing text in `docs/player-descs.md`.

## v0.2.0 (Dirt Banks)

The first playable milestone of the next Meadows area. Questlines, Root Lash / Dig In, and the Nature + Elemental passive trees follow in later v0.2 milestones.

1. **Dirt Banks is open.** The east portal in Sunny Pasture leads through to a dug-up stretch of bank (dirt ground, brown hills, rocks and clods). Burrow Moles, Earth Sprites and Ember Beetles hunt there (sheet spawn counts 6 / 4 / 4). The east path on to Meadow Shrine is still closed. Pell now points you at the dirt path.
2. **Shared materials plus Banks-weighted extras** (Pitch Book B-001, rates on the v0.1.3 rules): **Dry Root** (common Nature wood, sell 2, 10:1 essence — Mole 32%, Sprite 16%, Crow 12%, Sheep 10%) and **Tough Root** (uncommon, sell 5 — Mole 5%, Sprite 3%, Crow 2%). **Warm Stone** is sell-only junk (sell 70) on Ember Beetle 1.6%, Earth Sprite 1.0%, Frost Moth 0.8%.
3. **Stone Club**, a Warrior mid weapon a step above Meadow Blade: damage 15–18 (typical 16), ×1.15, STR 5, sell 80. Drops: Mole 0.24%, Sprite 0.16%, Crow 0.06%.
4. **Gear pools** on the new (and retuned) Banks mobs sit in the v0.1.3 band of about 1 piece per 150–200 kills: mole 0.56% (1/179), sprite 0.60% (1/167), beetle 0.62% (1/161). Crow's pool stays 0.67% after adding the club (hide cap/boots trimmed 0.08→0.07). Magic is still 1/12. Monster Essence stays more common than category essence. Full table in `docs/v0.2.0-dirt-banks.md`.
5. **Quest-start drops are live** (questlines themselves are the next milestone): **Cracked Bank Stone** (Mole 1.2%, Sprite 0.8%) and **Smoldering Scale** (Beetle 1.2%, Spark Bug 0.8%). Not sellable.
6. Dirt Banks mobs use `anim_speed` 0.5, `attack_min`/`attack_max` dice, and slightly distinct move speeds (mole 15, sprite 19, beetle 16).

## v0.1.3 (playtest notes)

1. **Gear is very rare:** about 1 piece per 150–200 kills per mob pool (mouse 0.54% / 1 in 185, sheep 0.66% / 1 in 152, crow 0.63% / 1 in 159). Individual entries are 0.06–0.18% (Crow's nine-item pool has to sit a touch under 0.1% on some mid weapons). Magic is still 1/12 of those already-rare drops. Full before/after in `docs/v0.1.3-drops.md`.

2. **Damage variance:** every player hit (basic and skills) rolls a 0.75–1.25× dice on top of the weapon's rolled instance damage, then crits (1.5×) on top of that. Monsters roll uniformly in `attack_min`–`attack_max` (≈0.75–1.25× their typical attack). Damage numbers visibly vary. Documented in `assumptions.DAMAGE` and `combat_formulas`.

3. **Slower movement and animation:** player speed 190 → 148 (≈−22%). Mobs another ≈28% slower (mouse 20, sheep 14, crow 27). Crow pebbles 120 px/s so the dodge ratio stays the same. Hero walk wobble is ~35% slower and follows actual move speed (mint sprig speeds it up). Attack FX are a bit slower but combat wind-ups and swing intervals are unchanged. Mob walk/idle/flap uses a per-monster `anim_speed` (Crow stays at 1, it looked fine; every other mob is 0.5, i.e. half the old frame rate).

4. **Subtler STR:** attack is `weapon × multiplier × (1 + main_stat × 1%)` instead of `(weapon + STR × 2) × multiplier`. At 6 STR a wooden sword is ≈11.7 attack (was 24). HP per STR is 2 (was 3). Weapon damage and skill ranks are the main damage sources. The skill preview no longer shows "150% → 150%" for an unlearned category skill — it spells out "Learn at 150%; further ranks +12% (162% at rank 2)".

5. **Drop audit:** Monster Essence is more common than category essence (36% 1–2 on every mob vs 16–20% 1–2 on themed mobs). That's a deliberate break from the original sheet draft (ME ~15%, Nature 20–30% before the v0.1.2 double), because ME fuels every basic rank and Oded wanted it the other way around; category essence is the main gate and should feel earned. Copper, common mats and scrolls stay frequent; uncommons low; rares very low. Nature and Elemental skill recipes no longer ask for Holy Dust / Soul Dust / Holy Essence — Earthbreaker uses Pebble and Heartwood, Flame Cleave uses Earth Shard and Fire Crystal. Table in `docs/v0.1.3-drops.md`.

6. **XP −28%:** every monster's XP ×0.72 (Field Mouse 10 → 7). The level curve is unchanged, so about 10 mice to reach level 2 (was 7).

7. **Flexible hotbar:** slots 1–6 each hold a skill or a consumable. Bind from the training window (K) or the inventory (I): select, then press the slot number (replaces whatever was there; already-bound entries swap). Icons and stack counts show on the bar. New saves (and migrated old ones) default 5 to Meadow Dew and 6 to Clear Dew. Q and G still fire slots 5 and 6.

## v0.1.2 (playtest notes)

1. **Knockback ×3:** basic 420 px/s, Power Strike 1080 px/s (hitstun and knockback resistance unchanged).
2. **Contact melee + one ranged mob:** melee mobs only hurt you on body contact (4px reach, swing must still touch). New sheet column `monsters.attack_type` (melee / ranged): the **Crow** is ranged. It keeps 150-230px away, telegraphs, and throws a slow (150 px/s) pebble at chest height. Jump over it or walk away.
3. **Mobs move 2.5× slower:** mouse 28, sheep 20, crow 38 px/s.
4. **Nicer badges:** loot/info toasts slide in with the item icon and quantity ("Copper ×3"). Level-up shows a centered "LEVEL UP!" banner with a burst, a light beam and sparks, plus a short synthesized chime (WebAudio, no files). Nothing blocks input.
5. **Lower jump:** 60% of the old height (≈73px). Pasture platforms moved down to 2 and 4 tiles so they stay reachable.
6. **Regen ÷4:** 0.5% max HP/s after 5s out of combat, × (1 + 0.02 × SPI).
7. **Inventory slots:** 24 bag slots you can rearrange (mouse drag, or M → arrows → Enter). Drop items on the ground (X / drag out). Stacks and valuables ask first. Dropped items are normal pickups (E).
8. **Storage chest** in Meadow Town: two-panel window (chest 30 slots | bag), keyboard and mouse, saved with the character.
9. **Drops:** every `drop_tables.drop_rate` doubled (relative rarity unchanged). Quantities now roll `min_qty`-`max_qty` weighted toward the low end: copper 1-4, essences 1-3, Monster Essence 1-2, common materials 1-3, uncommon 1-2, rares 1. The drop multiplier (console `droprate`) raises chance **and** quantity: above 1× it stretches `max_qty` by 50% per extra 1×, and chance above 100% becomes a bonus roll.
10. **Monster HP −50%** in the sheet (mouse 55, sheep 75, crow 95, ...).
11. **Less predictable mobs:** random wind-up per swing (250-600ms), random recover (150-450ms), 15% feints (telegraph, then hop back without striking), random hesitation before closing in again, and a random choice of back off / hop over / pause.
12. **Monster accuracy:** ≈77-79% against an equal-level player; −3.5% for each level you're above the mob; floor 40%.
13. **Subtler levels:** 3 ability points per level (was 5), +10 HP per level (was 16), +3 HP per STR (was 4), +2 MP per level (was 4). Skill ranks scale harder instead (v0.2).

14. **Pickup animation:** loot pops up, then flies to you (same bounce-y feel as a drop). The toast with the icon and quantity appears when it arrives.
15. **Gear instances and ranges:** gear no longer stacks. Each piece rolls `defense` / `weapon_damage` from the sheet's min/max when it drops or is bought, and those rolls are saved on the item. The preview shows the rolled value, the range, and a low / avg / high quality color. Materials, currency, consumables and junk still stack. Old saves are migrated (equipped and bag gear become mid-roll, non-magic instances).
16. **More Meadows gear, split pools:** each class has a Hide (Warrior) / Linen (Mage) / Trail (Rogue) armor set plus a mid weapon (Meadow Blade, Grove Staff, Bone Knife). Each mob has its own pool — e.g. mice drop gloves, sheep drop vests and pants, crows drop caps, boots and the mid weapons. Shop cloth is a weaker stepping-stone.
17. **Impactful full set:** at level 1 with 0 points, a mid-roll Meadows drop set (Meadow Blade 14×1.15 + Hide armor, defense 10) is **+45% attack** and takes **~56% less** from a Crow vs basic (Wooden Sword, no armor). Hide and the Blade need 3 STR. Steel stays ultra-rare and above this. Skill training is still the main power-up. Numbers are in `assumptions.ts` and on the gear tab.
18. **Magic gear:** about 1/12 of gear drops (and shop rolls) come out magic, with a plain prefix (Sturdy, Keen, Bright, Swift, Hearty, …) and 1–2 extra bonuses (STR/INT/AGI/SPI, accuracy, crit, HP/MP, regen) rolled from ranges. Blue name and a ✦ on the tile. Category infusion is later (Pitch Book B-003).
19. **Console `whodrops <item>`:** lists every monster (and area) that drops it, with chance and quantity range. Partial names work (`whodrops hide`). It is in `help` and does not mark the save as cheated.
20. **Reset actually starts a fresh character:** both console `reset` and Esc → New game used to be undone by the tab-close autosave, which wrote the old character back during reload. Reset now sets a wipe flag, clears every `meadows*` key, skips autosave, and reloads. The menu asks first; Enter or Y confirms, N or Esc cancels.
21. **Player-facing descriptions:** tooltips and NPC/quest blurbs show a short `desc` (flavor only) plus stats. Design notes live in a separate `notes` column and are never shown. New descs are listed in `docs/player-descs.md`.


## v0.2 (skill training)

- **Calden** trains skills (E), and **K** opens the same window anywhere. Keyboard-first tile UI, consistent with the shop: arrows, Enter to learn/train, 1-6 to bind a known skill (inventory 1-6 binds a consumable), Esc to close. Preview shows the next-rank effect and the material + essence + coin cost (have / need).
- **Warrior, all 5 sheet skills** (the sheet lists 5 per class, not 6):
  - Power Strike and Rage are known at rank 0. Training rank 1+ costs 30 Monster Essence, 5 Training Scrolls and 20 Copper (× 1.6 each further rank).
  - Earthbreaker (Nature, lv 3 + 5 STR): 150% AoE slam + stun. Flame Cleave (Elemental, lv 6 + 10 STR): 200% wide swing + 3s burn (35% of the hit as DoT). Soul Guard (Spiritual, lv 8 + 15 STR): a shield absorbing 18% of max HP for 20s.
  - Category skills are learned at rank 1 (base value) and auto-bind to the first empty hotbar slot; they scale from rank 2.
- **Rank scaling** (v0.1.2 numbers): basic +5% / rank, nature +12%, elemental +10%, spiritual +10%. Damage skills add that many percentage points of the attack multiplier; buffs and the shield grow as effect × (1 + N% × ranks).
- Rares (Heartwood, crystals, shards) are only required at ranks 5 and 10.
- Mage and Rogue skills exist as sheet data (costs, icons, unlocks) but are not playable yet — there is no class select.
- Passive-tree production and Ila's 10:1 essence exchange are still later.

Console: `rank <skill> [n]` sets a rank (cheat); `train <skill>` pays the real cost.


## v0.1.1

- **Keyboard menus:** every window (NPC dialogs, quest dialog, shop, inventory, stats, Esc menu, erase-save confirm) works with arrows + Enter + Esc + Tab.
- **Shop and inventory as tile grids** with item icons and a preview panel. The shop has Buy/Sell tabs. The inventory has an equipment row plus the bag.
- **Combat feel:**
  - Monsters approach to reach, wind up (a red flash plus a "!"), then strike, back off, hop over to your other side, or pause. They no longer park on you.
  - Attacks roll a hit chance and show MISS.
  - Hits knock monsters back with hitstun (sheep are heavy, mice are light). You get pushed a little when hit.
- **Out-of-combat HP regen:** after 5s without taking damage or attacking, you regain 2% max HP/s (Spirit speeds it up). A green glow and a pulsing HP bar show it.
- **Real pixel art** (CC0) replaces the colored boxes.
- **Test console** (`` ` ``); see below.

## What's in v0.1

- Meadow Town (safe hub): Mara's shop (buys and sells per the `npc_shop` rules), Pell (hint, plus the first starter quest "A First Step" as a one-time reward), Calden (skill trainer — E opens the training window, also available anywhere with K), and Ila (essence exchange, later). East gate to Sunny Pasture.
- Sunny Pasture: Field Mouse ×8, Wool Sheep ×5 and Crow ×3 (from `map_layout.spawn_counts`), with timed respawns (`monsters.respawn_s`). Passive mobs fight back once hit; aggressive mobs (Crow) aggro within 8 tiles. They leash at 20 tiles from spawn and walk home with HP reset. One-way platforms. The east path leads to the Dirt Banks (v0.2.0); Meadow Shrine further east is still closed.
- Warrior only. Real-time melee, single target, with damage numbers and crits.
  - Power Strike: 140% damage, 8 MP, 1s cooldown.
  - Rage: +15% damage dealt and +10% damage taken for 60s, 12 MP.
  - The skill numbers come from the `skills` tab.
- Combat math comes from `combat_formulas`: attack, damage with the minimum-damage rule, crit, attack interval, incoming damage minus armor, HP/MP by level and stats, and MP regen.
- Drops are rolled independently per `drop_tables` row. Drops appear on the ground, rare ones (<1%) pulse orange, and you pick them up with E.
- Inventory with coins, consumables (use buttons and hotkeys), gear equip/unequip, and stat requirements.
- XP curve comes from `xp_to_next_N` (the formula is used beyond level 10). Each level gives 5 ability points, full HP/MP and 1.5s of invulnerability.
- Death costs 5% of current-level XP progress (you can't lose a level). You respawn in town after 3s at full HP/MP and keep your items.
- localStorage save (`meadows.save.v1`): autosaves every 10s, on area change, level-up, shop actions and tab close. To start fresh: Esc → New game (erase save) → Enter or Y to confirm (N or Esc cancels). Console `reset` does the same without a confirm. Reset clears every `meadows*` key and blocks autosave / tab-close from writing the old character back.

**Not in v0.1:** Mage and Rogue, skill ranking, the passive tree, the essence exchange, the full quest chain, other Meadows areas, bosses, crafting, server and multiplayer, mobile controls.

