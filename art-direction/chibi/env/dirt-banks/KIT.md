# Dirt Banks kit (Dec 2026 art)

One kit for both halves: **Dirt Banks West** (sunny riverbank) and **Dirt Banks East** (cave). Grid and scale are the East/West ones (`../meadow-east/KIT.md`): 1 TILE = 32 world units = 102.4 kit px, hero 160 px, one kit px = one screen px, walking line = top row of `ground_top` / `platform_*` / `ledge_hop`, feet ~16-20 px below it. The tile names match `kit.ts`, so it can be added as a kit id (`dirt_banks`, prefix `banks`) with the same renderer.

## Pieces (`tiles/`)

| File | Size | Use |
|---|---|---|
| `ground_top` (+`_256`) | 512x96 | Sandy crust with dry grass tufts over clay. Tiles X. |
| `ground_fill` (+`_256`) | 512x512 | Layered clay with pebbles and roots. Tiles X and Y. |
| `ground_cap_left/right`, `ground_fill_cap_left/right` | 64x96, 64x512 | Block ends (East cave floor at 0-60 and 80-112, the pit walls). |
| `grass_front` (+`_256`) | 512x32 | Tufts drawn in front of feet, same x and phase as the top. |
| `platform_left`, `platform_mid` (+`_256`), `platform_right` | 64x96, 512x96, 64x96 | Thick shelf body (the 14-30 tile shelves). Same use as East. |
| `platform_under_left`, `platform_under_mid`, `platform_under_right` | 192x96, 256x96, 192x96 | Clay mass hanging under a shelf, tucked 16 px under the body; East anchors (`under_right` at x + w - 192). The clay fills only the top ~58 rows, so a hero walking under a 3-tile shelf stays clear of it. |
| `ledge_hop` | 308x64 | The 3-tile hops (West y 1.5 and East's plank ledges at y 4): one piece at the ledge's x and walking line. No underside. |
| `root_top`, `root_mid`, `root_bottom` | 128x128, 64x39, 128x112 | Root ladder (`kind: 'root'`). Ladder anchors: `root_top` centred on the climb x with its top 26 px (~8 world) above the upper walking line so the knot hooks the lip; `root_mid` tiled down (64 wide, centred; one rung per 39 px); `root_bottom` centred, ending ~19 px under the lower walking line. |
| ropes | — | East cave ropes reuse `../meadow-east/tiles/rope_*` with the East rope anchors. |
| `river_front` | 512x80 | River water, in front of characters. Tiles X. Foam line on top, body ~74% opaque, fades out over the bottom 30 px. Top at walking line - 28 px (the old band's groundY - 14). |
| `river_front_f0..f3` | 512x80 | Optional wave frames: the surface line rides a travelling ripple; loop f0-f3 at ~6 fps in place of `river_front`. |
| `river_front_cap_left/right` | 96x80 | Water ends fading in from nothing. |
| `river_lip` | 512x36 | Pebble bed drawn in front at the water's foot (top at walking line + 20), so the water ends on stones. |
| `river_bed` | 512x96 | Wet sand that replaces `ground_top` under the river; x phase = `ground_fill`'s (world x) so it runs on into the fill. |
| `river_bed_cap_left/right` | 128x96 | Crust-to-wet-sand crossfades at the river ends. |

## Backdrops (`parallax/`)

| File | Size | Use |
|---|---|---|
| `../meadow-west/parallax/sky.jpg` | 1920x1080 | West sky (reused; fixed to the camera). |
| `far-bluffs.png` | 1920x1080 | West far layer: hazy sandstone bluffs, scroll ~0.2, tiles straight. |
| `near-banks.png` | 1920x1080 | West near layer: sandy banks, willows and the river, scroll ~0.45, tiles straight. Hill line ~y 420; opaque from the river down. |
| `cave.jpg` | 1920x1080 | East: the whole backdrop (cave walls, crystals, glowworms), fixed to the camera in place of sky + hills. Toned toward plum so orange mobs, the hero's scarf and the spark bugs pop. |

**East tint.** Draw East's tiles, ledges and props with `setTint(0xd8b4b0)` so the sunlit clay sits in the cave light (the mock-up does this).

## Draw order

sky or cave (-30) > far (-20) > near (-10) > base ground and `river_bed` (1) > blocks (1.2) > props (1.5-1.6) > shelf undersides (1.9) > shelves, `ledge_hop` (2) > root ladders and ropes (2.2) > characters > `grass_front`, `river_front` and `river_lip` (10.5).

## Placement

- River `{x 7, w 98}` (West): base ground as usual, then `river_bed_cap_left` at x, `river_bed` from x+128 to x+w-128, `river_bed_cap_right` at x+w-128. Front: `river_front_cap_left` at x, `river_front` x+96 .. x+w-96, `river_front_cap_right` at x+w-96, `river_lip` x+64 .. x+w-64. No `grass_front` over the river.
- Platforms with w <= 3 use `ledge_hop`; wider ones the shelf pieces.
- Props: bottom-centre anchor, base 16 px below the walking line of their surface (y:3 or y:8 = that shelf, East y:4 = the cave floor), behind characters.

Slot mapping: `deco.rock` bank_rock, `deco.clod` clod, `deco.sign` signpost, `deco.bush` bush_round, `deco.tree_round` tree_round. Optional along the river: `reeds`, `river_stones`.

## Files and tools

- Sources: `src/` (kit-sheet, soil, root, river, hills-v2, far, cave) and `../decor/src/bank-props.jpg`.
- Tool: `../../tools/dirt_banks_kit.py` (cuts, cleans fringes and painted contours, tiles everything).
- Mock-up: `../../tools/dirt_banks_preview.py` with the real geometry of both areas -> `chibi/previews/dirt_banks_v2.png` (West start), `dirt_banks_v2_climb.png` (1920x1400: river, a 3-tile shelf, a root ladder and the upper shelf), `dirt_banks_v2_east.png` (cave floor, pit, plank hop, rope), `dirt_banks_v2_strip.jpg` (both maps, half size).
