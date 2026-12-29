# Meadows lore canon

This is the single source of truth for Meadows world lore. Read it before writing a quest, an NPC line, a sign or a new area.

The player never reads this document in the game. They piece it together from small quests, NPC lines, item text and the look of a place. This file is the full picture behind those pieces, so new work stays consistent.

**What counts as canon:** text that is in the game (`data/quest_dialogue.json`, `data/skill_quests.json`, `data/npcs.json`, `data/items.json`, `data/monsters.json`, greetings in `src/systems/Quests.ts`, arch and altar text), plus lore Oded has approved and recorded here. If something is marked *not decided*, don't fill it in. Ask on the issue.

---

## Reveal rules

1. **Show, don't tell.** Lore lives in a place, an item description or a short NPC line. A frost-cracked stone in the roots says more than a paragraph about the ward.
2. **One small fact per quest or interaction.** Each quest step or greeting reveals at most one new piece. Never write a lore dump, a history lecture or a recap.
3. **NPCs know only what they would know.** Wren reads tracks and weather. The Shrine Keeper knows the chapel and the altar. Orion knows the old stories. Nobody knows the whole picture.
4. **No technical text in dialogue.** Don't put level numbers, stat names, drop rates, "quest", "zone" or "spawn" in story lines. Mechanics go in objectives and tooltips. (Tutorial givers like Calden, Tamsin, Ila and Wren's Hunter lesson are the only exceptions, and they keep it short.)
5. **Leave the mystery open.** An answer should raise the next question ("Something deeper in."). Only resolve an open thread when a spec says to.
6. **Keep the voices.** Lines are short, one thought per page, in each NPC's own voice (see the NPCs below).

---

## The world at a glance

- **Meadows** is the starting world: warm, easygoing farm country around the town of **Sunfield**. East of the Meadows lies the old terraced city of **Solhaven**. North lies the misty forest of **Whisperwood**.
- **Essence.** "Everything in the Meadows carries a little of where it came from": Nature, Elemental, Spiritual, or Basic for plain blows. A creature that falls leaves some of that behind as essence, and "essence is how a skill takes root".
- **Paths.** Sunfield was raised by people who each chose a Path. A Hero walks one too: the **Warrior** (Calden), the **Magician** (Tamsin) and the **Hunter** (Wren, who teaches how to read the wood and find more of what it gives).
- **Warmth and cold.** This is the setting's main motif. Good, settled places hold a little warmth: beetle shells, warm grain, the old altar that kept the forest fog "warm and gentle", the lit lanterns of Solhaven. What is wrong is cold: the wisps ("cold, even in the hand"), the Hollow Stag's tine ("still cold"), the Frost Moths, the Wraiths.
- **Lanterns and offerings.** Small lantern shrines are hidden in the Canopy Sanctum, on a Solhaven rooftop and in the Weeping Grotto. Someone has been leaving offerings at them "for a long time".
- **Two Keepers.** In the old stories the **Hollow Stag** is called "the Keeper". The **Shrine Keeper** is a person. Writers must never mix them up in a line. The shared name is deliberate, so leave it ambiguous.

---

## Meadows

### Sunfield (the Meadows village)
**What it is:** a small, safe hub town with a west gate and an east gate. Heroes start here and come back here when they fall.
**History:** Sunfield "has traded in odds and ends since before the well was dug". It was raised by people who chose a Path: Nature, Elemental, Warrior.
**NPCs:**
- **Pell** (at the west gate): the warm greeter who knows every road. He worries quietly ("I'll be here, pretending not to worry") and always sends someone. Wren and Orion both tease him about that. He sent the Hero north to find out whether "the road's still a road".
- **Mara** (the shop): practical and wry, and she counts. She buys junk and sells supplies. Winter is "three months off", so she wants wool.
- **Calden** (trainer, Warrior Path): gruff and patient. "A swing is a conversation." He cares about an honest blow. He knows the Banks: the cracked stone, Bank-Cracker, the Ember Beetles' fire.
- **Ila** (the essence bench): calm, and talks in growing things. She trades only common things, because "the rare ones you have to earn". She won't teach until the Hero has "seen a little more of the world".
- **Tamsin** (by the well, Magician Path): dreamy and exact. She counts under her breath ("it helps") and can mend light with a little spellwork.

### Meadow West, Sunny Pasture and Meadow East
**What they are:** grassy hills outside the gates. Meadow West has mice in the grain, sheep and a few crows. Sunny Pasture lies past it to the west, with "same grass, rougher company": boars. Meadow East is hill country with crows, sheep, boars on the terraces and an Angry Bull in the grove.
**Creatures:** ordinary farm and field animals. They leave you alone unless you hit them. The **Wool-Shoulder** is a stubborn sheep at the far end of the east meadow that "wears the fleece of three". Calden uses it to teach the bargain of Rage.
**Places:** behind the grove in Meadow East, a road runs north into the Whisperwood. Traders used it once. "Lately, just mist."

### Sunlit Hollow (hidden)
A sunny hidden meadow behind the **Hollow Oak** in Meadow East. It has no marker and no prompt. A shy **Golden Sheep** lives there, "a coat like honey… worth the chase". Nobody mentions it. It is found, not told.

### Dirt Banks
**What it is:** a riverbank east of Meadow East, with mud shelves and high banks tied together with root ladders.
**Creatures:** **Burrow Moles** dig under the meadow and turn up stones. **Earth Sprites** are small elementals of "magical earth energy, not ordinary stone". Pell sums it up: "wood and stone, and a little magic in the sprites".
**Lore:** the Banks "keep things under the loose earth". Among them is a pale **cracked stone** that "wants to break more than itself". **Bank-Cracker**, a heavy, pale mole "the color of cracked stone", splits the earth with its shoulders in the pit under the cave.

### Dirt Cave
**What it is:** the cave past the river, with a floor, upper galleries reached by rope and a lower pit. Its east end leads to Solhaven's gate.
**Creatures:** **Ember Beetles** "keep a little warmth" and fire in their scales. **Cave Bugs** snap with static. **Cinderback** lives on the upper gallery "where the dirt holds a little fire". Its shell still glows. The cave also holds glowing cave crystals.
**Mystery (minor):** where the cave's warmth comes from is never explained.

---

## Whisperwood

### Whisperwood (forest)
**What it is:** a misty forest north of Meadow East, with shafts of light through the fog, fireflies and trees "old enough to walk on". The old trade road runs through it.
**Creatures and why:**
- **Wisps** are soft lights that lead travelers off the road. "They didn't used to come this close", and they are cold in the hand. "Wisps don't gather like this unless something's calling them. Something deeper in."
- **Thornlings** are twiggy imps that hop and throw barbs. **Moss Lurkers** are "a mound of moss… that is not moss". They pull down Wren's rope lines. "They were guarding something, up there. Or someone told them to."
- Wren puts it plainly: "Everything here started when the Keeper woke."

### Whisperwood Camp
**What it is:** a safe camp east of the forest, with a tent, a fire and a stall. The trail branches here: north to the Veil Glade, east along the Briar Trail.
**NPCs:**
- **Wren**, the woodwarden: quiet, watchful and practical, and talks in tracks and weather. Wren found the great hoofprints, named the Hollow, and keeps the Stag's Tine at camp "so the wood remembers". Wren teaches the Hunter Path and knows of the keeper and the cold altar to the east.
- **Bramble**, the trader: leathers, road supplies and a dry joke ("the road is shorter going downhill"). Bramble can mend a cracked lantern with "a little wire, a little patience". Bramble is on friendly terms with the Shrine Keeper, who sends for lamp oil.

### Veil Glade
**What it is:** a bog and glade north of the camp, the way to the Alder Chapel.
**Creatures and why:**
- **Mire Toads** sit in the bog. The Hollow Stag's hoofprints come out of this bog.
- **Wolves** are lean and quick, and they have grown bold on the trail.
- **Shrine Wisps** are faint lights that linger near the old shrine. **They carry travelers' candles**: the Prayer Candles left at the chapel, burned down to stubs. (Approved canon.)

### Alder Chapel (now "Shrine Camp")
*Approved canon. The area is still called Shrine Camp in the game, and its art and code will change in a later PR. Use "Alder Chapel" in new writing once that lands.*

**What it is:** a small, open-fronted chapel of fieldstone and timber between the Veil Glade and the Forest Shrine. It has a bronze bell and shelves of candles. Woodcutters warmed their hands there.
**History:**
- The **Shrine Keeper's family** has tended the chapel, and the older altar east of it in the Forest Shrine, for generations.
- **Every autumn** the chapel's ring was pressed into warm wax to mend the old altar stones. These are the **Shrine Wax Seals** ("a lump of old shrine wax, pressed with a ring").
- The altar's roots once carried warmth under the chapel floor.
- The chapel's old records **never name the guardian**. **Elder Orion** in Solhaven keeps copies of them.

**NPC: the Shrine Keeper.** Quiet and dutiful: "The shrine keeps its own counsel. I keep the path." The Keeper can send travelers back along roads they have walked, and cannot leave the shrine. The Keeper asked the Hero to relight the altar, blames themself for what followed ("I should not have asked you to light it"), and sent the warning east to Orion.

### Forest Shrine
**What it is:** the old mossy altar in the trees east of the chapel. It "once kept Whisperwood's fog warm and gentle".
**History:** the altar has gone cold. A **ward stone**, cracked by frost, lies tucked in its roots. With wax and a flame it can be mended and lit.
**Creatures and why:**
- **Frost Moths** drift out of the trees to the cold altar, "restless, as if they were lost". They carry the old Shrine Wax Seals out of the cold.
- **Wraiths** are "a cold shape in the mist with no one inside it". When the altar is relit it flares, an inscription reads **"Guardian: the Hollow Stag"**, and Wraiths come for the altar. From then on they haunt the shrine.
**What it means:** "Then the ward was never only cracked." Relighting the altar "has drawn something darker to the shrine". Afterwards the altar "burns low and steady. The ward stone stays cracked."

### Briar Trail
**What it is:** an overgrown trail east of the camp, hung with silk. It ends at a ring of dead trees, Stag's Hollow. The camp sign reads *"Briar Trail / Stag's Hollow beyond"*.
**Creatures:** **Soul Silk Widows** are pale spiders that spin threads of soul silk and are "not shy". **Briar Boars** are boars "grown through with briars". **Wraiths** drift here too.
**Places:** a **Ruined Arch** off the trail leads to the hidden Canopy Sanctum.

### Canopy Sanctum (hidden)
Two tiers of boughs above the trail, rich with Shrine Wisps, and a dark **Lantern Shrine**. Wisp glimmer lights it, and then "something in the canopy has noticed you" and leaves a circlet of pale wire. Who or what that is has *not been decided*.

### Stag's Hollow
**What it is:** a ring of dead trees at the far end of the Briar Trail. It is the Hollow Stag's own ground.
**The Hollow Stag:** "the Keeper of the Whisperwood: a tall stag hollow through the ribs, lit by moss-light". In the old stories it sleeps. It woke, and "the wood bends around it: the wisps, the lurkers, the mist". When it falls the mist lifts. It returns, and a small shrine at the entrance of the Hollow marks when. Its tine stays cold. Wren won't ask the Hero to hate it, "just to end it".

---

## Solhaven and the east

### Solhaven
**What it is:** Meadows' first large city, east of the Dirt Cave. Its gate is barred and padlocked until a Hero has "grown strong" enough. The city climbs three tiers of stone terraces, "built in terraces so that every lantern could see the next". It has a Council Hall, a market, a forge, an apothecary and a spirit fountain.
**History:** "Solhaven's walls are old, and so are its stories." **Four old arches** ring the city. The roads behind three of them are sealed, and "the wardens will open them in their time":
- **Pilgrim's Ascent** (east): open. It leads to Pilgrim's Road.
- **Highland Sanctum** (north): barred. "Old bells ring behind it."
- **Sunken Catacombs**: a stone door. "A cold draught slips under" it.
- **Skybridge Terrace**: "the bridge beyond this arch is still being built."

**NPCs:**
- **Elder Orion**, Council Elder and Lorekeeper: keeps the Council Hall and "the city's old stories". He keeps copies of the Alder Chapel's records. When the Keeper's warning reaches him (the altar flared, the wraiths came), he says: "It is what I feared."
- **Master Torin**, the smith: "Gear tells the truth about its owner." He mends the city's old lamp fittings and forges Pilgrim's gear.
- **Lyra**, apothecary and arcane merchant: "Draughts, scrolls, and anything that glows." She is bright and quick. Embers drift down "from the northern ruins" and scorch her shelves.
- **Captain Kestrel**, Gatewarden and Bounty Captain: keeps the west gate and "a list of roads". Kestrel sizes up newcomers and outfits travelers bound for the cold **highland pass**.
**Places:** the eastern lamps flicker on their old fittings. A small **rooftop nook** above the terraces holds a lantern where "somebody has been leaving offerings… for a long time".

### Pilgrim's Road
**What it is:** the road east of the Pilgrim's Ascent arch, over three stone mounds with waystones. Pilgrims cross it.
**Creatures:** **Crag Rams**, broad rams "of the pilgrim road", have claimed it and charge anyone who walks by. Their wool and hide are good.

### Cairn Ridge
**What it is:** a breezy limestone ridge further east, with cairns and ruins on the overlooks. It is the pilgrims' high path.
**Creatures:** Crag Rams, and **Ridge Hawks** that circle low over the cairns and stoop on walkers until "the pilgrims turn back".
**Places:** an **Overlook Arch** on the high overlook leads to the hidden Weeping Grotto.

### Weeping Grotto (hidden)
A mossy cistern with a **lantern pool**. When it is offered a Pale Wick ("a wick that never quite goes out"), the pool brightens "warm as a lantern" and gives up the **Grotto Relic**, "a small amber relic… it hums softly". Who built the cistern has *not been decided*.

---

## Open threads

What the player can know so far, and what is true behind it. **Not decided** means: don't answer it in writing. Ask Oded.

| Thread | What the player knows | Hidden truth (canon so far) |
| --- | --- | --- |
| **Why the Hollow Stag woke** | The old stories say the Keeper sleeps. It doesn't. "Everything here started when the Keeper woke." | The Forest Shrine's altar names it as guardian. The altar went cold and its ward stone is cracked. Whether the cold altar woke it, and what cracked the ward, is **not decided**. |
| **The guardian's name** | After the relight, the altar reads "Guardian: the Hollow Stag". | The chapel's old records never name the guardian. Orion keeps copies. Why they are silent is **not decided**. |
| **What calls the wisps** | Wisps come closer than they used to. "Something's calling them. Something deeper in." | The Veil Glade wisps carry travelers' candles from the chapel. What draws them is **not decided**. |
| **The darker thing at the altar** | Relighting the altar drew Wraiths. "The ward was never only cracked." | Orion "feared" this. What he fears is **not decided**. |
| **The cold altar** | It once kept the fog warm. Now it is cold, and the Frost Moths gather at it, lost. | The chapel family mended its stones with ring-pressed wax every autumn, and its roots carried warmth under the chapel floor. Why the mending stopped is **not decided**. |
| **Who tends the lantern shrines** | Offerings left "for a long time". Something in the canopy "has noticed you". | **Not decided.** |
| **Solhaven's sealed arches** | Old bells behind the north arch, a cold draught from the catacombs, a bridge still being built. | **Not decided**, beyond "the wardens will open them in their time". |
| **The northern ruins** | Embers drift down from them onto Lyra's shelves. | **Not decided.** |

When a release resolves or adds a thread, update this table and the region above in the same PR.
