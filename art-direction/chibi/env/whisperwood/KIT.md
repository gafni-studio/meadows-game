# Whisperwood kit (Dec 2026 art)

Misty old forest, levels 5-8. Replaces the pixel placeholders (moss tiles, graphics vines/ropes, bog band, flat hill rows, pixel props). Grid and scale are the East/West ones (`../meadow-east/KIT.md`): 1 TILE = 32 world units = 102.4 kit px, hero 160 px, one kit px = one screen px. Walking line = top row of `ground_top` / `branch_*`, feet ~16-20 px below it.

## Pieces

| File | Size | Use |
|---|---|---|
| `parallax/sky.jpg` | 1920x1080 | Misty sky with sun rays. Fixed to the camera (does not tile). |
| `parallax/far-trees-v2.png` | 1920x1080 | Pale fogged conifers, scroll ~0.2. Tiles sideways straight. Trees sit at y ~440-760, opaque floor from y ~885. |
| `parallax/near-trees-v2.png` | 1920x1080 | Row of huge mossy trunks that dissolve upward into the mist (alpha ramps in from y 250 to 630), scroll ~0.45. Tiles straight. Mossy floor from y ~860. |
| `tiles/ground_top` (+`_256`) | 512x96 | Moss lip over forest soil. Tiles X. |
| `tiles/ground_fill` (+`_256`) | 512x512 | Forest soil with roots. Tiles X and Y. |
| `tiles/ground_cap_left/right`, `ground_fill_cap_left/right` | 64x96, 64x512 | Rounded block ends, same use as East. |
| `tiles/grass_front` (+`_256`) | 512x32 | Moss tips drawn in front of feet, same x and phase as `ground_top`. |
| `tiles/branch_left`, `branch_mid`, `branch_right` | 64x64, 256x64, 64x64 | Mossy log ledge for the one-way platforms. Top row = walking line. Thin, so no underside pieces. `branch_mid` tiles X. |
| `tiles/vine_top`, `vine_mid`, `vine_bottom` | 64x128, 64x128, 64x96 | Vine climb. Knot wraps the upper ledge: top piece's top at the upper walking line - 20 px (~6 world). `vine_mid` tiles Y, centred on the climb x; bottom piece ends ~19 px under the lower walking line. |
| ropes | — | Reuse `../meadow-east/tiles/rope_*` with the East rope anchors. |
| `tiles/bog_bed` | 512x96 | Wet soil that replaces `ground_top` over a bog span. Same x phase as `ground_fill` (world x), so it runs on into the fill below. |
| `tiles/bog_bed_cap_left/right` | 128x96 | Moss-to-bog crossfade at the two ends of the bed. |
| `tiles/bog_front` | 512x80 | Murky water, drawn in front of characters. Tiles X. Surface line at the top, body ~80% opaque, fades out over the bottom 28 px. Top at walking line - 28 px (= the old band's groundY - 14 world). |
| `tiles/bog_front_cap_left/right` | 96x80 | Water ends that fade in from nothing. |
| Portal | — | `../meadow-west/tiles/portal.png` (same as Town/East). |
| Props | — | `../decor/` (forest section there), plus `camp_tent`, `campfire`, `signpost`. |

## Draw order

sky (-30) > far-trees (-20) > near-trees (-10) > base ground and `bog_bed` (1) > block (1.2) > props (1.5-1.6) > branch ledges (2) > vines/ropes (2.2) > characters > `grass_front` and `bog_front` (10.5).

## Placement

- Block `{x 0, w 110, h 1}`: ground run with a right cap only (x = 0 is the world edge).
- Bog `{x 112, w 38}`: base ground as usual, then `bog_bed_cap_left` at x, `bog_bed` from x+128 to x+w-128, `bog_bed_cap_right` at x+w-128. Front: `bog_front_cap_left` at x, `bog_front` x+96 .. x+w-96, `bog_front_cap_right` at x+w-96. No `grass_front` over the bog.
- Ledges: `branch_left` at x, `branch_mid` from x+64 to x+w-64 (phase x+64), `branch_right` at x+w-64, all at the platform walking line (groundY - y·TILE - FEET). Any width works.
- Props: bottom-centre anchor, base 16 kit px below the walking line of the surface they stand on (y:1 = block top, y:9 = that ledge), behind characters.

Slot mapping: `deco.tent` camp_tent, `deco.campfire` campfire, `deco.sign` signpost, `deco.old_tree` oak_dark, `deco.fern` fern, `deco.mushroom` mushrooms, `deco.reeds` reeds, `deco.dead_tree` dead_tree.

## Files and tools

- Sources: `src/kit-sheet.jpg` (branch, moss strip, bog strip), `src/soil.jpg`, `src/vine.jpg`, `src/sky.jpg`, `src/trees-near-v2.jpg`, `src/trees-far-v2.jpg`, `../decor/src/forest-props.jpg`.
- Tool: `../../tools/whisperwood_kit.py` (cuts and tiles everything; `v2` = parallax and farm gate, `fix` = branch fringe/outline clean-up and the bog pieces).
- Mock-up: `../../tools/whisperwood_preview.py` with the real area geometry -> `chibi/previews/whisperwood_v2.png` (camp), `whisperwood_v2_tiers.png` (camera raised over the ledges), `whisperwood_v2_bog.png`, `whisperwood_v2_strip.jpg` (whole map, half size).
