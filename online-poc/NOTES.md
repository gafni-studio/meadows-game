# Combat test: notes

Throwaway. Lives only on the branch `claude/online-poc`, in this folder. Nothing outside the folder was changed. **Never merge it to `main`.**

## Run it on your Mac

Needs Node 22 or newer. From the repository folder, on this branch:

```
node online-poc/start.mjs
```

The first run installs packages. It then starts the server and opens two player windows side by side (Chrome, Edge or Brave). Click a window to control its Hero. **Ctrl+C** in the terminal stops everything.

| Key | Does |
| --- | --- |
| Arrows, Space, Shift | Move, jump, dash |
| F (with Up, or Down in the air) | Attack |
| **N** | Internet delay: off, 80, 150, 250 ms (this window only) |
| **L** | Lost messages: 0, 1, 2% (this window only) |

Delay is the full round trip, what games call ping. A real connection never skips a lost message: it resends it, and everything behind it waits. The switch does the same, so losses show up as short stalls.

## What is in it

- Meadow West with 7 Crag Rams and 2 Wool Sheep. The rams are borrowed from Pilgrim's Road, because Meadow West's own mobs are too mild to test combat. Both Heroes are level 11 with fitting gear.
- The three-hit chain, up attack, down strike, dash, jump and hit-stop. Real art, sounds, formulas, drop tables and XP.
- Everyone who hurts a mob gets full XP and their own drops.
- **Left out:** skills, climbing, ranged mobs, bosses, quests, gear drops, parties, saving.

## How combat feels at each delay

**I can't feel it, so the verdict is yours.** These are measurements from scripted players, drawn at 60 fps in two windows. There are only 1 to 14 swings per window in each row, so read them as rough.

| Delay | Your swing, spark, sound, hit-stop | Damage number appears | Mob visibly pushed back |
| --- | --- | --- | --- |
| Off | At once | ~20 ms | ~0.13 s |
| 80 ms | At once | ~0.10 s | ~0.20 s |
| 150 ms | At once | ~0.17 s | ~0.24 s |
| 250 ms | At once | ~0.3 s | Not measured cleanly; expect ~0.36 s |
| 150 ms + 2% lost | At once | ~0.17-0.30 s | ~0.30-0.45 s, with stalls up to ~0.33 s |

What to look for:

1. **The late push.** This is where I expect it to feel worst. The mob flinches at once but slides back late. If 150 ms feels soft, the fix is to start the push on your screen before the server confirms it. I left that out because you asked for mobs to run 0.1 s behind.
2. **Dodging.** A blow is judged against what your screen showed, not what the server saw. In a test with a 350 ms old view, a player who dashed away from every wind-up was hit by 0 of 27 blows. Without that rule it was 3 of 24. The cost: a hit on you shows up late by about the delay.
3. **Swings that hit nothing.** When your partner kills a mob first, you may still see it for a moment and get a spark with no number.

**Your verdict** (fill in): Off ___ / 80 ms ___ / 150 ms ___ / 250 ms ___ / 150 ms + 2% ___

## Easy

- **Formulas and data.** Damage, hit chance, drops, XP and gear stats ran on the server unchanged.
- **Drawing.** Heroes, mobs, terrain, sword trails and hit effects were reused by import.
- **Your own Hero.** With your computer in charge of your movement, it feels the same at any delay.
- **Basic cheat checks.** A teleport was refused, and 825 swings sent in 50 s were cut to the 73 the attack speed allows.

## Hard

- **Time.** Each player sees the mobs at a different moment. Most of the real work was judging every hit at the right one.
- **Interrupting a wind-up.** You can stagger a mob on your screen after the server has already let it strike. The server has to take that blow back.
- **Rules hidden in the input code.** A dash cancels attack recovery. The server didn't know and refused real hits until I told it. Expect more of these.
- **Mob friction is written per frame, not per second.** The server must run at 60 steps a second or mobs slide differently.
- **Two players, one mob.** The game never had to choose a target. Here a mob keeps its target for 3 s, then turns on whoever hits it.

## What had to be split or copied

| Current code | What happened |
| --- | --- |
| `Monster.ts` | Copied into `server/mob.ts` without drawing. Arcade physics replaced by a small version for walking mobs. Hopping, flying, ledge, ambush and ranged mobs are not done |
| Hits in `WorldScene` (`resolveSwing`, `monsterSwings`) | Copied and split: the server decides, the window shows the effect |
| Kills and drops in `WorldScene` (`onKill`) | Rewritten for several players. Quest drops, kill streak and boss timers left out |
| Hero input (`world/player.ts`, `trySwing`) | Copied, because it is tied to `WorldScene` and the save |
| `Game` object | Used only in the window. `Loot.ts` and `Passives.ts` pull it in on the server, harmless here but it must go |
| Timers | The game mixes the scene clock and `Date.now()`. Here everything uses the server's clock |
| `data/db.ts` | Loads its files in a way only Vite understands, so the server runs through Vite. A real server needs its own loader |

## Size of the full conversion

This test is about 1,200 lines and covers one zone, two kinds of mob and one attack. For comparison, the game is about 18,800 lines.

| Part | Size | Why |
| --- | --- | --- |
| Shared server base, used by solo play too | Medium | One world module that runs on a server or inside the app |
| Hero combat with all skills | Large | About 14 active skills, bolts, buffs, climbing, each needing "as you saw it" |
| Mobs and bosses | Large | 30 mobs, all movement kinds, ranged attacks, Hollow Stag, Elder Cairn |
| Quests, shops, upgrades, storage | Large | Rules mostly exist, but `Quests.ts` and the windows change the save directly |
| Accounts, database, characters | Medium | New, but ordinary work |
| Parties, towns, reconnecting | Medium | New |
| Desktop app | Small | Packaging |

My estimate is **12,000-18,000 lines written or reworked over 15-25 releases**, and **15-40 hours of my working time**. That is a judgment scaled from this test, not a measurement. Your playtesting of each release will take longer than my part and sets the calendar.

## Top risks

1. **The push-back feels soft at normal delays.** Judge this first; there is a known fix to try.
2. **Skills.** Only the basic attack is proven. Bolts and area skills are harder to judge fairly.
3. **Hidden rules** like the dash one, across thousands of lines of input, skill and quest code.
4. **Two versions of combat drifting apart**, unless solo and online run the same code from the start.
5. **Trust.** Your computer decides where your Hero stands, and a player can hold off a blow for up to a second by going quiet. Fine for co-op, not for PvP.
6. **Not tested:** a Mac, a real internet connection, or anyone's hands. All checks ran on a Linux machine with simulated delay.
