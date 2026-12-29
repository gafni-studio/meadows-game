# Meadows lore

This folder is the single source of truth for Meadows world lore. Read it before you write a quest, an NPC line, a sign, an item description or a new area.

The player never reads these files in the game. They piece the world together from small quests, ordinary NPC lines, item text and the look of a place. These files hold the full picture behind those pieces, so new work stays consistent.

Start with **[world.md](world.md)**: the history, the forces at work, the map and the main arc.

## What counts as canon

- Text that is in the game: `data/quest_dialogue.json`, `data/skill_quests.json`, `data/npcs.json`, `data/items.json`, `data/monsters.json`, the greetings in `src/systems/Quests.ts` (`greeting()`), the arch text in `src/systems/solhaven.ts` and the altar toasts in `Quests.ts` (`inspectAltar`).
- Lore Oded has approved, recorded in these files. Approved work that is not in the game yet is marked **(approved, not yet built)**.
- Anything marked **Open** or **not decided** is not canon. Don't answer it in writing. Ask on the issue.
- Later decisions override older notes. When a release changes the lore, update the files here in the same PR.

## Reveal rules

1. **Never in-your-face.** Lore lives in a place, an item description, or a short line from an NPC. A frost-cracked stone in the roots says more than a paragraph about wards.
2. **One small fact per quest or interaction.** Each quest step, greeting or shop line reveals at most one new piece. Routine lines (shop talk, a greeting, a turn-in) are good places for it. No lore dumps, history lectures or recaps.
3. **NPCs know only their own piece.** Wren reads tracks and weather. The Shrine Keeper knows the chapel and the altar. Orion knows the old stories. Nobody knows the whole picture.
4. **Story-driven, non-technical dialogue.** No level numbers, stat names, drop rates, "quest", "zone" or "spawn" in story lines. Mechanics go in objectives and tooltips. Tutorial givers (Calden, Tamsin, Ila, Wren's Hunter lesson) may name mechanics, briefly.
5. **Each area has its own local story** that feeds the wider mystery. Solve the local trouble; leave the deep cause open.
6. **Leave the mystery open.** An answer should raise the next question ("Something deeper in."). Resolve an open thread only when a spec says so.
7. **Keep the voices.** Short lines, one thought per page, each NPC in their own voice (see their files).
8. **Towns have proper names.** No "the village" or "the city" as a name.
9. **Quest items are quest-only.** Anything a quest asks the player to collect is a dedicated quest-only item that fits its source.

## Index

### Zones (`zones/`)

| Region | Zones |
| --- | --- |
| Meadows | [Sunfield](zones/sunfield.md), [Meadow West](zones/meadow-west.md), [Sunny Pasture](zones/sunny-pasture.md), [Meadow East](zones/meadow-east.md), [Sunlit Hollow](zones/sunlit-hollow.md), [Dirt Banks](zones/dirt-banks.md), [Dirt Cave](zones/dirt-cave.md) |
| Whisperwood | [Whisperwood](zones/whisperwood.md), [Whisperwood Camp](zones/whisperwood-camp.md), [Veil Glade](zones/veil-glade.md), [Alder Chapel](zones/alder-chapel.md), [Forest Shrine](zones/forest-shrine.md), [Briar Trail](zones/briar-trail.md), [Canopy Sanctum](zones/canopy-sanctum.md), [Stag's Hollow](zones/stags-hollow.md) |
| Solhaven | [Solhaven](zones/solhaven.md), [Pilgrim's Road](zones/pilgrims-road.md), [Cairn Ridge](zones/cairn-ridge.md), [Weeping Grotto](zones/weeping-grotto.md), [Highland Sanctum](zones/highland-sanctum.md)\*, [Sunken Catacombs](zones/sunken-catacombs.md)\*, [Skybridge Terrace](zones/skybridge-terrace.md)\*, [Windcrest Ruins](zones/windcrest-ruins.md) |
| West of the Meadows | [Billy's Homestead](zones/billys-homestead.md)\*, [Old Quarry](zones/old-quarry.md)\* |

\* sealed, or approved and not yet built.

### NPCs (`npcs/`)

- **Sunfield:** [Pell](npcs/pell.md), [Mara](npcs/mara.md), [Calden](npcs/calden.md), [Ila](npcs/ila.md), [Tamsin](npcs/tamsin.md)
- **Whisperwood:** [Wren](npcs/wren.md), [Bramble](npcs/bramble.md), [Shrine Keeper](npcs/shrine-keeper.md)
- **Solhaven:** [Elder Orion](npcs/elder-orion.md), [Master Torin](npcs/master-torin.md), [Lyra](npcs/lyra.md), [Captain Kestrel](npcs/captain-kestrel.md), [Keeper Tomas](npcs/keeper-tomas.md)
- **Elsewhere:** [Billy](npcs/billy.md)\*
- **Guardian:** [the Hollow Stag](npcs/hollow-stag.md)
- **Creatures and named beasts:** [creatures.md](creatures.md)

### Quests (`quests/`)

- **Sunfield:** [Welcome to Sunfield](quests/welcome-to-sunfield.md), [Path of the Warrior](quests/path-of-the-warrior.md), [Path of the Magician](quests/path-of-the-magician.md), [Wool Before Winter](quests/wool-before-winter.md), [Beyond the Pasture Gate](quests/beyond-the-pasture-gate.md), [The Bargain of Rage](quests/the-bargain-of-rage.md), [Roots That Grow](quests/roots-that-grow.md), [What the Banks Hide](quests/what-the-banks-hide.md), [The Cracked Stone](quests/the-cracked-stone.md), [Ember in the Scale](quests/ember-in-the-scale.md), [Into the Dirt Cave](quests/into-the-dirt-cave.md)
- **Whisperwood (Wren):** [Mist on the North Road](quests/mist-on-the-north-road.md), [Lanterns That Wander](quests/lanterns-that-wander.md), [What Waits in the Branches](quests/what-waits-in-the-branches.md), [The Drowned Hollow](quests/the-drowned-hollow.md), [Antlers in the Mist](quests/antlers-in-the-mist.md), [A Hunter's Start](quests/a-hunters-start.md)
- **Whisperwood (others):** [Silk on the Briar](quests/silk-on-the-briar.md), [Lights at the Shrine](quests/lights-at-the-shrine.md), [A Word for Bramble](quests/a-word-for-bramble.md), [The Cold Altar](quests/the-cold-altar.md), [Carry the Warning East](quests/carry-the-warning-east.md)
- **Hidden:** [The Shrine in the Canopy](quests/the-shrine-in-the-canopy.md), [A Light Worth Mending](quests/a-light-worth-mending.md), [A Quiet Nod](quests/a-quiet-nod.md), [The Nook Above the Roofs](quests/the-nook-above-the-roofs.md), [The Lantern Pool](quests/the-lantern-pool.md)
- **Solhaven:** [Welcome to Solhaven](quests/welcome-to-solhaven.md), [Torin's Forge Order](quests/torins-forge-order.md), [Burrs in the Fleece](quests/burrs-in-the-fleece.md), [Gate-Ready](quests/gate-ready.md), [Cloaks for the Pass](quests/cloaks-for-the-pass.md), [Straps for the Bellows](quests/straps-for-the-bellows.md), [The Herb Ledges](quests/the-herb-ledges.md), [Quiet the Catacombs](quests/quiet-the-catacombs.md)\*
- **Pilgrim's Ascent:** [Clear the Pilgrim's Road](quests/clear-the-pilgrims-road.md), [Hides for the Forge](quests/hides-for-the-forge.md), [Hawks over the Ridge](quests/hawks-over-the-ridge.md)
- **Billy's arc\*:** [Rescue Billy](quests/rescue-billy.md), [Billy's Revenge](quests/billys-revenge.md), [Billy's Final Wish](quests/billys-final-wish.md)
- **Windcrest arc (Keeper Tomas):** [The Cold Watch](quests/the-cold-watch.md), [Stones That Remember](quests/stones-that-remember.md), [The Elder Cairn](quests/the-elder-cairn.md)

## Open threads

What the player can know so far, next to what is true behind it. **Open** means: not decided, don't fill it in.

| Thread | What the player knows | Hidden truth |
| --- | --- | --- |
| The older civilization | Old shrines, carved stones, beacons, relics that "hum softly". | They built wards and deep vaults to keep wild magic calm. **Open:** who they were, why they vanished. |
| Why the seals weaken | Beasts bolder, wisps closer, stones stirring, goblins pushed up. | The ancient seals are weakening and wild magic leaks upward. **Open:** why, and why now. |
| Why the Hollow Stag woke | "The old stories call it the Keeper. It's supposed to sleep." | It was the Forest Shrine's guardian. **Open:** whether the cold altar woke it. |
| Why the Forest Shrine went cold | The altar is cold; a frost-cracked ward stone lies in its roots. | The chapel family mended it each autumn with wax seals. **Open:** why the mending stopped, why it went cold. |
| The darker magic at the altar | Relighting drew Wraiths. "The ward was never only cracked." | Darker magic was drawn to the shrine and stays. **Open:** what it is. |
| What Orion knows | "It is what I feared." | Orion keeps copies of the chapel's records, which never name the guardian. **Open:** what he knows and will reveal. |
| What calls the wisps | "Something's calling them. Something deeper in." | Wild magic draws spirits out of old places. **Open:** what calls these ones. |
| Who tends the lantern shrines | Offerings "for a long time"; "something in the canopy has noticed you". | **Open.** |
| Solhaven's sealed arches | Old bells behind the north arch, a cold draught from the vault, a bridge still being built. | Highland Sanctum and Sunken Catacombs are approved (see their files). **Open:** why they were sealed; Skybridge Terrace entirely. |
| The Highland bells | Old bells ring behind the north arch. | The keepers left; wind swings the cracked bells. **Open:** why they started ringing again; who the bell-keepers were and their fate. Proposed only: a broken clapper Torin helps restore. |
| The Sunken Catacombs | A cold draught under the stone door. | Crypts beneath the city, with relics of the older civilization. **Open:** their specific history. |
| The northern ruins | Embers drift down from them onto Lyra's shelves (one chat line). | **Open:** which place this is (Fire Imps are agreed for Highland Sanctum). |
| Billy's cousin | (not built) | A Solhaven resident. **Open:** who, and the second reward. |

## Adding lore

Every new zone, NPC or quest gets its own file here in the same PR (see `CLAUDE.md`). Copy the shape of a neighboring file: background, history, who or what is there and why, what the player learns vs. the hidden truth, related links. Update the index and the open threads above when a thread moves.
