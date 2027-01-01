# Meadows online: conversion plan

**Status: revised after Oded's first review; waiting for approval. Step 0 is built and waiting for Oded to play it.**
The overall plan. Each step gets its own release spec; step 1 is `planning/v0.6.0.md` and starts only after step 0 passes.

## Goal

Turn the whole of Meadows into an online game, played through a desktop app.

- **The whole game works online:** every zone, fight, quest and shop.
- **The whole game also works solo, offline.** The app runs the same game logic on the player's own computer, so solo play never depends on our server or their connection.
- **Desktop app** on Mac and Windows, and later on Steam. **The browser build stays on itch.io as a demo**, because that is how people find the game.
- **Shared towns, small-group combat.** Players meet in towns and hunt alone or in parties of up to 4. No PvP.
- **Sized for one developer.** Plan for 10-20 players online at once. Growing to hundreds should be an extension, not a rewrite.
- **Fun alone.** With 10-20 players at peak, there will be hours with one or two online. Every zone and boss must work solo.

## How the world works

| Place | Who is there |
| --- | --- |
| **Shared towns:** Sunfield, Solhaven, Whisperwood Camp, Alder Chapel | Everyone, up to a cap per copy (30 to start). A second copy opens only when the first is full |
| **Hunting zones:** the other 16 areas | A private copy for one player or their party (1-4) |

Rules for private copies:

- **Who opens it:** the first party member to enter. The rest of the party joins the same copy.
- **Story state:** some places change with quests (the Cold Altar, the Windcrest shelter and beacon, the stranded cart). A copy shows the progress of the player who opened it. Guests can help, but only advance quest steps they are on themselves.
- **Locked gates:** each player must meet the requirement (Solhaven's Lv 10 gate, for example).
- **Closing:** an empty copy stays for 5 minutes, so a dropped player can return to it.
- **Loot:** personal. Each player gets their own drops, which others cannot see or take.
- **Long boss timers** (Golden Sheep, Old Stump, Hollow Stag, Elder Cairn): stay with each character. The boss appears if the opener's timer is ready. A party member still on their own timer can fight, but gets no loot.

## Solo and online

One version of the game logic, run in two places:

| | Solo | Online |
| --- | --- | --- |
| Who runs the logic | The app itself (or the browser, for the demo) | Our server |
| Needs internet | No | Yes |
| Characters | Saved on the player's computer | Saved in our database |
| Towns | Just you and the NPCs | Other players |

- **Solo and online characters are separate.** A save on someone's own computer can be edited, so a solo character can never move online.
- **Existing saves:** they can come into solo, through the save export the game already has. Online, everyone starts fresh.
- **Playing alone online** also works, in a private copy of each zone. That still needs the connection.
- **No second version of any rule.** If solo and online ever need different code for the same fight, something has gone wrong.

## What decides what

"Game logic" is our server when online, and the app itself when solo.

| The player's screen | The game logic |
| --- | --- |
| Drawing, sound, menus, key bindings | Mobs, damage, deaths, respawns |
| Your own movement, shown instantly | Checking that the movement was possible |
| Attack animation and effects, shown instantly | Whether it hit, for how much, and what dropped |
| | XP, skills, items, money, quests, shops, upgrades |

The screen never says "I gained this item". It says "I attacked" or "I want to buy this", and the game logic decides.

**Hits are judged by what the player saw.** Online, the mobs on your screen are slightly in the past. Your swing counts if it hit on your screen, and a blow misses if you dodged it on your screen. Step 0 showed this matters.

## Technology

- **Game:** stays on Phaser and TypeScript, packaged with Electron.
- **Game logic:** one TypeScript module with no drawing in it, using the rules in `src/systems` and the tables in `data/`. It runs inside the server and inside the app.
- **Server:** Node with Colyseus (an open-source multiplayer framework built around rooms).
- **Characters:** a Postgres database, hosted, with automatic daily backups.
- **Two choices that keep growth possible:** characters live in the database, never only on the game server; and nothing may assume there is just one copy of a town.
- **Not now:** several servers, load balancing, automatic scaling.

Engine check: if the 30-player test in step 1 runs badly and can't be fixed, we reconsider the engine then, while little has been converted.

## Steps

### Step 0: Combat proof of concept
**Question:** does combat still feel good when the server decides everything?

A throwaway test on its own branch, `claude/online-poc`: one zone, two players, the same rams, and a switch for internet delay. Run `node online-poc/start.mjs` on that branch. Results so far are in `online-poc/NOTES.md`.

**Built. Waiting for Oded to play it.** It passes if:
1. At **80 ms**, fighting feels as good as the current game.
2. At **150 ms**, it is still fun, even if you notice the delay.
3. At **250 ms**, it is playable, not good.

If only the late push-back bothers you, we try the known fix (starting the push on your screen before the server confirms it) before deciding. If combat fails even with that, stop here.

**After it passes:** the repository goes private, and step 1 starts. The proof of concept is never merged; its lessons are.

### Step 1: Foundation (`v0.6.0`)
Desktop app, sign-in, character creation, Sunfield shared with other players, and the same Sunfield solo with no connection. Full spec in `planning/v0.6.0.md`.
**Done when:** two people on different computers can create characters, meet in Sunfield, quit, and come back where they left.

### Step 2: Combat in one zone
Mobs, attacks, loot, XP, death and a basic party, done properly in one zone, solo and online from the same code.
- **Zone:** Meadow West. It is next to Sunfield and suits new characters.
- **Includes the first skills:** Power Strike and Magic Bolt. Step 0 only proved the basic attack, and bolts are harder.
- **Main risk:** small rules buried in today's input code. Step 0 already found one (a dash cancels attack recovery).

### Checkpoint: continue or stop
Play it with a few friends, then answer:
1. Does combat feel as good as the current game?
2. Is it more fun together than alone?
3. Is it still fun alone?

If 1 or 3 is no, fix that before going on. If 2 is no, stop. The current game is untouched, and a solo desktop version is still possible.

### Step 3: All zones and bosses
The rest of the zones and skills, then the special encounters one by one: Golden Sheep, Old Stump, the Cold Altar ambush, Hollow Stag, Elder Cairn. Bosses get party scaling.

### Step 4: Quests and economy
All quests, dialogue rewards, shops, exchange, storage, upgrades, the forge, training and fast travel. Saved by the server.

### Step 5: Parties and polish
Party invites and friends, shared quest credit, emotes, preset phrases, party chat, smoother reconnecting, cheat checks. Full character looks (see below).

### Step 6: Closed test, then Steam
A few dozen testers first. **Do they come back the next week?** Then Steam sign-in, the store page, Steam Playtest and Early Access.

## Characters

- **No class choice.** Everyone is the Hero and picks Paths while playing.
- **Step 1:** unique name, 3 character slots, and a name color.
- **Later:** hair, faces, skin tones and body options.
- **Why no clothing colors in step 1:** the Hero's scarf only shows with the Starter Bandana, and the vest is replaced by worn gear. Any color on them would vanish with the first new item.
- **What full looks will cost:** the head is one picture with hair and face together, drawn for every cap in normal, blinking and hurt versions. New hair or faces means new art for each of those; skin tones also affect bare arms and legs. Climbing needs no separate art, because it already uses the main Hero.

## The current game while this is built

The itch.io game stays live, and content keeps coming. Online work happens on a separate `online` branch, because every push to `main` goes to itch.io.

| On `main` | |
| --- | --- |
| **Keep going** | Zones, quests, NPCs, dialogue, items, gear, recipes, drops, balance numbers, art, animations, music, lore, and mobs or bosses that use existing movement and attack types |
| **Paused** | Changes to how combat is resolved, to saving, and to the player model (stats, bag and equipment structure, how skills work) |
| **Allowed, but costs twice** | Content that needs its own new code, such as a boss with a new kind of attack. Add it to a port list so the cost is visible |

- `main` is merged into `online` after every release, so the two never drift far apart.
- Zone layouts and art do not change in the conversion, including the frozen older zones.
- **The itch.io build** stays the full game until solo runs on the new logic. Then it becomes the demo. How much it includes is decided before Steam.

## What can be shared from `src/systems`

Checked by following each file's imports, and partly by running them on a server in step 0.

**Share as they are**
- **Combat and character:** `Combat`, `combatFeel`, `Player`, `Gear`, `weaponClass`, `Bar`
- **Economy:** `currency`, `shop`, `Upgrade`, `upgradeRecipe`, `Forge`
- **World and quest rules:** `solhaven`, `windcrest`, `travel`, `pins`, `quests/state`, `quests/maps`, `quests/items`, `quests/wants`, `quests/greetings`
- **Old saves, solo only:** `migrateMaterials`, `quests/migrate`

**Share after a small fix**

| File | Fix |
| --- | --- |
| `Passives`, `Exchange` | Stop using the global `Game` object; take the player as input |
| `Loot`, `Skills`, `Farm` | Clean themselves, but import files that use `Game`. Fixed once those are |
| `Streak` | Keeps one kill streak for everyone; it must belong to a player |

**Must be split**

| File | Into |
| --- | --- |
| `Quests` (941 lines, 46 uses of `Game`) | Quest rules, and messages, sounds and toasts |
| `GameState` | The player's game state, and screen state such as open menus |
| `Save` | Loading and checking a character, and where it is stored (computer or database) |
| `Cheats`, `quests/debug` | Solo and development only; admin commands online |

**Stay in the app:** `CombatFx`, `fxChibi`, `spiritFx`, `Controls`, `Keybinds`, `Sfx`, `Perf`, `perfSignals`, `consoleInfo`

**Outside `src/systems`, the biggest work**

| Today | Needed |
| --- | --- |
| `entities/Monster.ts` and `entities/mobs/` | Split behavior from drawing |
| `WorldScene.ts`, `scenes/world/player.ts`, `projectiles.ts` | Hits, kills, drops and movement rules move to the game logic |
| `scenes/world/coldAltar.ts`, `windcrest.ts` | Event rules move to the game logic |
| `data/db.ts` | Needs a way to load the tables outside Vite |
| Mob friction, written per frame | Run the game logic at a fixed 60 steps a second |
| Scene clock and `Date.now()` mixed for timers | One clock, owned by the game logic |
| One player's gear look cached for the whole scene | One per visible player |

## Running the server

Everything here is sized for one developer and 10-20 players.

**Cost: about $30 a month**

| Item | Rough monthly price |
| --- | --- |
| One small server, 2 GB | $12 |
| Managed database, smallest plan, daily backups included | $15 |
| Server backups, crash alerts | $0-5 |

Based on DigitalOcean's prices in late 2026. Sources disagreed on the server price, so check before ordering. Nothing is needed until the first test with friends. Steam's fee, Apple's developer account and GitHub are extra.

**Backups**
- The database provider keeps daily backups. The server itself holds nothing worth keeping.
- Once a week, an automatic copy goes somewhere outside that provider.
- Try a restore before the friends' test, and again before Steam. An untested backup doesn't count.

**Crash alerts**
- The server restarts itself after a crash.
- A free uptime service checks it every few minutes and messages your phone if it is down.
- Errors are written to a log with no personal data, kept for 14 days. No dashboards.

**Server updates**
1. Build and test automatically, then deploy with one command.
2. Players see *"Meadows restarts in 5 minutes"*, then again at 1 minute.
3. The server saves everyone, restarts, and the app reconnects by itself. Expect about a minute offline.
4. If the app is too old, it says *"Please update Meadows to play online."* Solo keeps working.
5. Undo: one command returns to the previous version. Database changes must always work with the version before, so undo is safe.

Update at a quiet hour, and not right before you go to bed.

**Privacy notice**
- One plain page, linked from the title screen and the itch.io or Steam page, ready before anyone outside joins.
- We store an account number (later the Steam ID), character names and progress, and sign-in times. IP addresses appear only in the 14-day logs. No email, no real names, no ads, no tracking.
- Have someone qualified read it before the public launch. I can draft it, but this is not legal advice.

**Account deletion**
- **Delete my account** in Settings, confirmed by typing DELETE.
- Characters go at once and can be restored for 30 days in case of a mistake. After that they are erased, and they leave the backups as those expire.
- Someone who can't sign in can ask by a contact address on the privacy page.

## Risks

1. **Combat feel under delay.** Step 0 answers this before anything else is built.
2. **Skills.** Step 0 only proved the basic attack. Step 2 includes a bolt for this reason.
3. **Solo and online drifting apart.** Prevented by having one game logic and testing both in every release.
4. **Content outrunning the port.** `main` merges into `online` after every release, and the port list shows the debt.
5. **Upkeep.** One server, automatic backups, one alert.
6. **Cheating.** The server decides rewards from day one. Trading stays out until the economy is stable.
7. **Empty world.** Town copies open only when needed, and everything works alone.
8. **Duplicate or lost items.** Anything that changes items or money is saved as one complete action or not at all.

## Size

A rough judgment from step 0, not a measurement: **12,000-18,000 lines written or reworked over 15-25 releases**. Claude's part is about 15-40 working hours. Oded's playtesting of each release will take longer than that and sets the calendar.

## Left out on purpose

PvP, open-world crowds, auction house, free trading, open public chat, guilds, subscriptions.

## Decisions for Oded

| Decision | Recommendation | Needed by |
| --- | --- | --- |
| Does combat pass step 0? | Play it at every delay setting | Before step 1 |
| Separate solo and online characters | Yes. It is the only safe way to have both | Before step 1 |
| The GitHub plan, now that the repository goes private after step 0 | As far as we know, GitHub's free plan does not publish Pages from a private repository, so the Animation Studio site would need a paid plan. Private repositories also have a monthly limit on automated build minutes. Check both on GitHub's pricing page | Before going private |
| Where the server and database run | One small server near your testers and a managed database, about $30 a month. Order when step 1 is nearly done | Online test in step 1 |
| How much of the game the itch.io demo includes | Through Whisperwood, perhaps. Decide after the closed test | Step 6 |
| Apple developer account and Windows signing | Wait. Friends can accept a security warning | Step 6 |
