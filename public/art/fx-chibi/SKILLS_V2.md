# Skill FX v2: Power Strike, Earthbreaker, Root Lash, Flame Cleave

These replace the four code-drawn skill effects that looked bad in the playtest (a flat axe, thin brown lines, roots you could barely see, and a flat cartoon flame cone). They use the same rules as `FX.md`: painted, transparent, at game size with a Hero about 154 px tall, one row of equal frames, facing **right** (flip them for left).

**Placement.** Each frame is drawn so its **pivot is the Hero's feet**: his x position and the ground line. Every hit point sits at **belt height, about 55–65 px above the ground**, so small mobs like Crow, Thornling and Mire Toad are hit through the body and the effect doesn't pass over them. Don't lift these effects to chest height. Draw them in front of the Hero and the mobs, except where a note below says otherwise.

| File | Frames | Frame size | Pivot (Hero's feet) | fps | Hit lands |
|---|---|---|---|---|---|
| `power_strike_v2.png` | 6 | 320×240 | (90, 228) | 20 (50 ms) | frame 3 |
| `earthbreaker_v2.png` | 8 | 448×220 | (70, 200); the ground is at y 200 | 18 (55 ms) | frame 3 next to him; farther targets as the wave reaches them (up to frame 5) |
| `root_lash_v2.png` | 7 | 448×200 | (70, 190); the ground is at y 190 | 18 (55 ms) | frame 3 |
| `flame_cleave_v2.png` | 7 | 448×260 | (90, 245) | 20 (50 ms) | frame 3 for the arc; the ground fire burns farther targets as it reaches them (frames 2–6) |

Frames are counted from 1, left to right.

## Power Strike
A short, thick warm smear swings down in front of him. A bright cream-and-orange burst with flying flecks marks the contact point, about 140 px in front of his feet and 64 px up. Frame 3 is the fullest burst and should match the moment the hit lands; the hitstop and shake already in the game fit here. Frames 4–6 fade out. Play it with his heavy attack swing.

## Earthbreaker
Frame 1 is the slam: a warm flash at his feet, and cracks begin with an amber glow. In frames 2–3 the cracks race about 310 px forward along the ground. Rock chunks then burst up in sequence from near to far, while a low dust wall rolls forward on the ground. By frame 8 the cracks and dust have faded out. The rocks fly up to about 100 px, so they cover small mobs and big ones too. The cracks are drawn on the ground line: draw this effect behind the mobs but in front of the ground, so the rocks are seen around the mob's legs.

## Root Lash
Three bark-brown roots with green leaves break out of the ground just in front of him, at 25–80 px. They whip forward and reach full length at frame 3, ending at about 270–300 px in front at belt height. A small green-white snap marks each tip at frames 3–4, and that's the hit. In frames 5–7 the roots sink back and loose leaves fall. The upper root arcs up to head height on its way out and then comes down onto the target.

## Flame Cleave (retired in v0.5.90)
v0.5.90 (issue #251): the skill is now Searing Slash, a single-target hit. This sheet is no longer loaded; the game plays `slash_arc.png` recoloured to fire (`searing_slash` in `src/systems/fxChibi.ts`), tilted into a diagonal cut over the one target.

A wide fire arc swings from behind his head, down through the front, to belt height. It has a white-hot edge, an orange body, soft flame licks on its rim and an orange glow. The fullest arc is frame 3. A low fire wash runs along the ground about 60 px further each frame, from 60 px up to about 360 px in front, so a target farther away burns a frame or two later. Embers drift up and out over frames 2–7.

## Weak spots
- The flame licks on Flame Cleave's rim are fairly regular.
- The roots read a little like branches.
- Both are fine at game speed; a later polish pass could fix them.

The four sheets are made by `art-direction/chibi/tools/skills_v2.py`. The previews over a game screenshot are `art-direction/chibi/previews/skills_v2.png` (all frames) and `skills_v2.gif` (played at the speeds above).
