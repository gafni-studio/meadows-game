# Hero death2 clip (art notes for the developer)

New clip `death2` in `animations/hero.json` (all existing clips unchanged, no new atlas frames, atlas still 1024x3736).
Built from the rig parts, so every gear swap (starter, bare, cloth, linen, trail, leather2, hide2, leather, hide) applies as in the other clips.

- Length about 1030 ms, `loop: false`; the last key holds the knocked-out pose.
- 0-400 ms: recoil and knees buckle (same start as the old `death`). About 640 ms: lands on his back. Then a small bounce and settle; from about 870 ms he lies still.
- End pose: on his back, head to the left (he faces right), eyes closed (`head_hurt`, mapped to each set's hurt head by the outfit code), near knee bent up, far arm flopped out, club dropped on the ground beside his head.
- Why the old death reads badly in game: `WorldScene` sets `player.setAlpha(... Game.dead ? 0.3 : 1)`, and the puppet copies the host alpha, so the corpse is drawn at 30% opacity. The green glow and '+' beside him are the HP-regen effect in `src/scenes/world/player.ts`. Keep the hero opaque while dead and stop the regen glow while `Game.dead`.
- Preview: `previews/hero_death2.png/.gif` (starter and bare, old death for comparison, end pose in every set). Tool: `tools/practice_post_death2_preview.py`.
