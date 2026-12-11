# Chibi combat FX

Painted soft effects at game size (1920×1080, 160 px Hero). Transparent PNG, no outlines, no halo rings. Everything faces **right**; flip for left. Sheets are one row of equal frames, left to right.

| File | Frames | Frame size | Pivot (in a frame) | Use |
|---|---|---|---|---|
| `slash_arc.png` | 5 | 320×200 | swing centre (128, 110) at the Hero's chest; his feet at (128, 190) | Fast attack, with the Hero's `slash` clip. ~45 ms a frame; frame 3 (fullest arc) lands on the clip's hit event. The near (lower) half of the arc reads best in front of the Hero. |
| `smash_arc.png` | 6 | 320×320 | swing centre (124, 206); Hero's feet at (118, 306) | Heavy attack, with `smash`. ~50 ms a frame; frame 4 is the moment the blade meets the ground (dust puff, hit event). Warm gold, so the two hits read apart. |
| `hit_spark.png` | 5 | 96×96 | centre | On every hit, at the contact point. ~35 ms a frame. Cream core, warm tips. |
| `levelup_burst.png` | 8 | 256×320 | Hero's feet at (128, 300) | Level up: ground ring, a column of warm light and rising sparkles. ~80 ms a frame, behind the Hero except the sparkles (which can be in front). |
| `mote.png` | 1 | 32×32 | centre | Wisp mote / neutral orb (replaces `fx/mote.png`). |
| `thorn.png` | 1 | 48×20 | centre, tip to the right | Thorn Volley thorn (replaces `fx/thorn.png`). Rotate along the flight. |
| `<mob>_shot.png` | 1 | varies | centre | Mob projectiles (batch 1). |

The Hero's held sword is part of his rig, so the old `fx/sword.png` has no new version. Made by `art-direction/chibi/tools/fx_chibi_2.py`; contact sheet: `art-direction/chibi/previews/fx_chibi_2.png`.
