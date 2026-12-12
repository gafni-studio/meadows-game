# Sunny Pasture kit (Dec 2026 art)

Far-west pasture, levels 3-5. It reuses the **Meadow West** tiles, sky and far hills unchanged (same sunny grass and sandy dirt, so the walk from West into the pasture is seamless) and adds its own near hills and farm props. Grid, anchors, draw order and placement rules are the East/West ones (`../meadow-east/KIT.md`): 1 TILE = 32 world units = 102.4 kit px, hero 160 px, 1920x1080, walking line = top row of `ground_top`, feet ~16-20 px below it, `grass_front` in front of feet.

## Pieces

| Piece | Source |
|---|---|
| Sky | `../meadow-west/parallax/sky.jpg` (fixed to camera) |
| Far hills | `../meadow-west/parallax/far-hills.png` (scroll ~0.2) |
| Near hills | **`parallax/near-hills.png`** 1920x1080 (scroll ~0.45). Sunny farmland: wheat and meadow patchwork, a red barn and silo, hedgerows, hay bales, a pond with a stream. Tiles sideways straight, no mirroring. Ridge at y ~540; the pond and fields sit above y ~845 so they show over the low hills (walking line 872 at rest, 770 on the 1-tile hills). |
| Ground, hills (blocks), ledges | `../meadow-west/tiles/` (`ground_*`, `platform_*`, `platform_under_*`, `grass_front*`) |
| Portal | `../meadow-west/tiles/portal.png` (same as Town/East) |
| Props | `../decor/` (see the pasture section there) |

There are no ladders, ropes or water in the area geometry; the pond and stream live in the near hills.

## Ledges

The two one-way ledges are thick West platforms (top + underside), like the West low ledge. Kit platform width must be **128 + 256·n px**; the area's 7- and 6-tile ledges are 717 and 614 px, which cuts a stone at the right cap. The mock-up uses **6.25 tiles (640 px)** for both.
The underside's right end (`platform_under_right`, 192 px) belongs at **x + w - 192**; drawn at x + w - 128 (as kit.ts does now) it sticks out 64 px past the ledge.

## Layout (x in tiles, h = height of the surface it stands on)

Bottom-centre anchor, base 16 kit px below the walking line of that surface, drawn behind characters (depth 1.6), `grass_front` after.

| x | Prop | h | | x | Prop | h |
|---|---|---|---|---|---|---|
| 2.6 | rock_large | 0 | | 52.6 | water_trough | 0 |
| 4.3 | fence | 0 | | 57.8 | flowers_pink | 0.5 |
| 6.1 | farm_gate | 0 | | 62.5 | hay_bale | 1 |
| 7.9 | fence | 0 | | 66 | oak_old | 1 |
| 10.5 | haystack | 0 | | 71 | haystack | 1 |
| 12.4 | bush_round | 0 | | 76 | flowers_pink | 0.5 |
| 16.5 | flowers_pink | 0.5 | | 80 | bush_round | 0 |
| 21.5 | scarecrow | 1 | | 90 | rocks_small | 0 |
| 24 | tree_tall | 1 | | 100 | tree_round | 0.5 |
| 27.3 | hay_bale | 1 | | 104.5 | hay_bale | 0.5 |
| 31.5 | flowers_white | 0.5 | | 108 | flowers_white | 0.5 |
| 36 | bush_berries | 0 | | 112.2, 114 | fence ×2 | 0 |
| 38.2 | flowers_white | 0 | | 116.2 | flowers_pink | 0 |
| 48.3, 50.1 | fence ×2 | 0 | | 118 | signpost | 0 |

Portal at x 122 (bottom-centre on the base ground).

## Files and tools

- Source painting: `src/near-hills-src2.jpg`.
- Tool: `../../tools/sunny_pasture.py` (keys the flat sky with un-blending, squashes the hill band to fit the visible strip, tiles it with the `hills_v2` method, cuts the props).
- Mock-up: `../../tools/sunny_pasture_preview.py` emulates `kit.ts` with the real area geometry -> `chibi/previews/sunny_pasture_v2.png` (1920x1080 view), `sunny_pasture_v2_strip.jpg` (whole map, half size), `sunny_pasture_v2_camp.png` (tent and campfire with Wren).
