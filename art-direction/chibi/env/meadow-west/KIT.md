# Meadow West kit (v0.4.2 art)

Flat starter field. Same grass/dirt family and piece set as Meadow East (`../meadow-east/KIT.md`), regraded sunnier and softer: grass is lighter and more yellow-green, dirt is lighter, sandier and lower contrast. Grid, anchors, draw order and placement rules are identical to East. 1 TILE = 32 px, hero 160 px, 1920×1080.

## What changed vs East

| Piece | Status |
|---|---|
| `ground_top`, `ground_top_256`, `ground_fill`, `ground_fill_256`, caps, fill caps | Same painted grass edge as East (one tuft band over the dirt, no flat strip), in West greens over lighter sandy dirt |
| `platform_*` | West platform top and caps. Width = 128 + 256·n px, as East |
| `platform_under_*` | West undersides (thick earth, tapered ends, roots), as East |
| `oneway_left/mid/right` | Thin one-way ledges in West greens. Not used for the low ledge. |
| `grass_front`, `grass_front_256` | Front tuft tips in West greens, in phase with `ground_top` |
| `ladder_*`, `rope_*` | Reused from East unchanged (warm wood/rope fits the lighter dirt) |
| `portal`, `portal_master` | Reused from East unchanged |
| `shade_contact` | East shade, regraded grass-tinted |

**Low ledge.** The West low ledge is a full thick platform (platform top + underside), like the East terrace, not a thin slab. It is 640 px wide in the proof, with a ladder on its left end.

## Parallax (unique to West)

| File | Size | Use |
|---|---|---|
| `parallax/sky.jpg` | 1920×1080 | Fixed to camera (`scrollFactor 0`). Bright sunny sky, sun glow upper left. |
| `parallax/far-hills.png` | 1920×1080 | Pale, hazy cream/peach distant band. Scroll ~0.2. |
| `parallax/near-hills.png` | 1920×1080 | Sunny rolling pasture with hay bales, fences and hedgerows. Scroll ~0.45. |

Tile the hill layers sideways **straight, without mirroring**. Each layer's right edge continues into its left edge.

## Decor

Use `../decor/` props. Suggested West set: trees, bushes, fences, signposts, flowers, rocks, and both portals. See `../decor/KIT.md` for behind/front layers.

`proof.jpg`: 1920×1080 West proof with decor, the thick low ledge + ladder, sheep on the ledge, hero, field mouse and both portals.
