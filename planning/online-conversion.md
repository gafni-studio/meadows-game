# Meadows online: conversion plan

**Status: draft for Oded's approval. No game code changes until approved.**
The overall plan. Each step gets its own release spec; step 1 is `planning/v0.6.0.md`.

## Goal

Turn the whole of Meadows into an online game, played through a desktop app.

- **Everything is online:** every zone, fight, quest, shop and character. No offline mode.
- **Desktop app only** for players, on Mac and Windows, and later on Steam. A browser may still be used for development and automated checks.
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

## What decides what

| Your computer | The server |
| --- | --- |
| Drawing, sound, menus, key bindings | Mobs, damage, deaths, respawns |
| Your own movement, shown instantly | Checking that the movement was possible |
| Attack animation and effects, shown instantly | Whether it hit, for how much, and what dropped |
| | XP, skills, items, money, quests, shops, upgrades |

The app never tells the server "I gained this item". It says "I attacked" or "I want to buy this", and the server decides.

## Technology

- **Game:** stays on Phaser and TypeScript, packaged with Electron.
- **Server:** Node and TypeScript, using Colyseus (an open-source multiplayer framework built around rooms). It shares the rules in `src/systems` and the tables in `data/`, so each rule exists once.
- **Characters:** a Postgres database, hosted, with automatic daily backups.
- **Two choices that keep growth possible:** characters live in the database, never only on the game server; and nothing may assume there is just one copy of a town.
- **Not now:** several servers, load balancing, automatic scaling.

Engine check: if the 30-player test in step 1 runs badly and can't be fixed, we reconsider the engine then, while little has been converted.

## Steps

### Step 1: Foundation (`v0.6.0`)
Desktop app, sign-in, character creation, and Sunfield shared with other players. Full spec in `planning/v0.6.0.md`.
**Done when:** two people on different computers can create characters, meet in Sunfield, quit, and come back where they left.

### Step 2: Combat in one zone
Mobs, attacks, skills, loot, XP, death and a basic party move to the server, in one zone.
- **Zone:** Oded's choice. Suggestion: Meadow West. It is next to Sunfield and suits new characters.
- **Main risk:** dashes, knockback and hit-stop must feel as good as today with normal internet delay. Hit-stop becomes a visual effect on your own screen and never pauses the world.

### Checkpoint: continue or stop
Play it with a few friends, then answer:
1. Does combat feel as good as the current game?
2. Is it more fun together than alone?
3. Is it still fun alone?

If 1 or 3 is no, fix that before going on. If 2 is no, stop: the current game is untouched.

### Step 3: All zones and bosses
The rest of the zones, then the special encounters one by one: Golden Sheep, Old Stump, the Cold Altar ambush, Hollow Stag, Elder Cairn. Bosses get party scaling.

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

- The itch.io game stays live and unchanged. Online work happens on a separate `online` branch, because every push to `main` goes to itch.io.
- **Paused:** new zones, quests, bosses, skills and balance changes.
- **Can continue:** art, animations, music and lore.
- **Fixed on `main`:** serious bugs only, as v0.5.x, then copied to `online`.
- Zone layouts and art do not change in the conversion, including the frozen older zones.
- **Everyone starts fresh online.** Browser saves can be edited, so they can't be imported.

## What has to change in the code

| Today | Online |
| --- | --- |
| Mob AI lives inside Phaser sprites (`Monster.ts`, `entities/mobs/`) | Split: behavior on the server, drawing in the app |
| One global `Game` object holds "the player", used in 37 files | The server handles many players; the app keeps one "own Hero" plus others |
| `WorldScene` resolves hits and drops | The server does, using the same formulas |
| Saves in `localStorage`, old-save migrations | The database. Versioned characters, no old browser migrations |
| Cooldowns, buffs and timers use the computer's clock | The server's clock |
| The Hero's worn-gear look is cached once for a single Hero | Each visible player has their own |
| The app slows down when its window loses focus | It may draw less, but must stay connected and up to date |
| The backtick console and F2 menu change the save directly | Admin-only commands, checked by the server |

## Risks

1. **Combat feel under delay.** Tackled in step 2, before converting anything else.
2. **Upkeep.** A live game needs someone to notice when it's down. Keep one server, automatic backups and a simple crash alert.
3. **Cheating.** The server decides rewards from day one. Trading stays out until the economy is stable.
4. **Empty world.** Town copies open only when needed, and everything works solo.
5. **Duplicate or lost items.** Anything that changes items or money is saved as one complete action or not at all.
6. **Public code.** See the first decision below.

## Left out on purpose

PvP, open-world crowds, auction house, free trading, open public chat, guilds, subscriptions.

## Decisions for Oded

| Decision | Recommendation | Needed by |
| --- | --- | --- |
| The GitHub repository is public. Anyone can read or copy the code, including the future server | Make it private before server code is added. First check that the GitHub Pages Studio and the automated builds still work on your plan, as private repositories have different limits | Before step 1 |
| Where the server and database run | One small rented server near your testers, and a managed database. Compare prices when step 1 is nearly done; building doesn't depend on it | Online test in step 1 |
| Which zone to convert first | Meadow West | Step 2 |
| What to do with the browser game after launch | Decide after the closed test: retire it or keep it as a demo | Step 6 |
| Apple developer account and Windows signing | Wait. Friends can accept a security warning | Step 6 |

Before outside testers join, we also need a short privacy notice and a way to delete an account and its data.
