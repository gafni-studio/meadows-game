# Meadow West kit (v0.4.1 art)

Flat starter field. Same grass/dirt family and piece set as Meadow East (`../meadow-east/KIT.md`), regraded sunnier and softer: grass is lighter and more yellow-green, dirt is lighter, sandier and lower contrast. Grid, anchors, draw order and placement rules are identical to East. 1 TILE = 32 px, hero 160 px, 1920×1080.

## What changed vs East

| Piece | Status |
|---|---|
| `ground_top`, `ground_top_256`, `ground_fill`, `ground_fill_256`, caps, fill caps | East art, regraded |
| `platform_*` | Aliases of the West ground top/caps (same as East) |
| `platform_under_*` | East undersides, regraded |
| `oneway_left/mid/right` | **Low ledge pieces.** East one-way ledges, regraded. A low ledge sits 3 tiles (96 px) above the ground line. |
| `grass_front`, `grass_front_256` | East front grass, regraded to West greens |
| `ladder_*`, `rope_*` | Reused from East unchanged (warm wood/rope fits the lighter dirt) |
| `portal`, `portal_master` | Reused from East unchanged |
| `shade_contact` | East shade, regraded grass-tinted |

## Parallax (unique to West)

| File | Size | Use |
|---|---|---|
| `parallax/sky.jpg` | 1920×1080 | Fixed to camera (`scrollFactor 0`). Bright sunny sky, sun glow upper left. |
| `parallax/far-hills.png` | 1920×1080 | Pale, hazy cream/peach distant band. Scroll ~0.2. |
| `parallax/near-hills.png` | 1920×1080 | Sunny rolling pasture with hay bales, fences and hedgerows. Scroll ~0.45. |

Tile the hill layers sideways with every other copy mirrored, exactly as `eastParallax` does for East. Both edges were brightness-corrected so the mirror joins have no line or notch.

## Decor

Use `../decor/` props. Suggested West set: trees, bushes, fences, signposts, flowers, rocks, and both portals. See `../decor/KIT.md` for behind/front layers.

`proof.jpg`: 1920×1080 West proof with decor, low ledge + ladder, sheep on the ledge, hero, field mouse and both portals.
