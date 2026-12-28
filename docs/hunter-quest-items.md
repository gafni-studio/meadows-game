# Hunter tree, quest-only items, Ila's swap, ground drops (issue #143, version not bumped)

- **Hunter tree:** Meditation and the `T` window are gone. Hunter is the last tab of Skills (`K`), opens after Wren's hunt (`ql_hunt_3`): Nature Tracking, Elemental Tracking, Hunter's Luck (timed passives, one at a time), plus a dashed "New tree · Lv 15" slot (`Passives.NEXT_TREE_LEVEL`). Wren's menu: Hunter + Upgrade Gear. Saves: `migratePassives` drops Meditation ranks and the essence clock, refunds a running Meditation upgrade, keeps Hunter ranks (idempotent).
- **Ila:** the material-to-essence rows are gone (`data/exchange.json` is empty). Her bench swaps 10 of one common material for 1 of any other common one (`Exchange.swap`). *Roots That Grow* now asks for one swap.
- **Quest-only items:** 18 new items (`items.json`, table in `systems/quests/items.ts`). Each drops from the step's mobs only while the step is active and the bag holds fewer than needed. Every `COLLECT` entry now uses them. Left as they were because they are not materials: Warm Grain, Live Ember, Wrapped Silk Parcel, Cracked Bank Stone, Smoldering Scale, Cracked Lantern.
- **Ground drops:** gear and quest items no longer auto-pick up; they wait for `E` and sit in a soft glow (white gear, blue magic, amber unique, gold quest item).
- **Copper:** early quests 30-50, Lv 7-10 about 40-80, rising to 95 at Lv 11+.
- **Balance:** Crow HP 80 -> 75 (= Wool Sheep); *Mist on the North Road* opens at Lv 6.
- **Gaps:** the 18 icons are copies of the material icons they replace (art needed). Not checked by eye: Hunter tab, Exchange window, glow. Cinderback's Live Ember and the Stag's Tine still go straight to the bag.
