# Meadow Town kit (v0.4.2 art)

Town street: packed sandy dirt with embedded rounded stones, with the same painted grass edge as East along the top (one tuft band over the street, no flat strip). Same grid and rules as Meadow East (`../meadow-east/KIT.md`): 1 TILE = 32 px, hero 160 px, 1920×1080, walking line = top row of `ground_top`, feet ~16–20 px below it, `grass_front` in front of feet.

## Files

| File | Size | Tiles | Notes |
|---|---|---|---|
| `ground_top.png` | 512×96 | X | Grass edge (~28–34 px band) over packed-dirt street. Contact shade under the lip. |
| `ground_top_256.png` | 256×96 | X | Shorter run. |
| `ground_fill.png` | 512×64 | X, Y | Street texture continuing down. Place flush under `ground_top`. |
| `ground_fill_256.png` | 256×64 | X, Y | Shorter run. |
| `ground_cap_left/right.png` | 64×96 | — | East caps (grass overhang, rounded dirt face). Use only at world ends if needed. |
| `ground_fill_cap_left/right.png` | 64×64 | — | Dirt end caps. |
| `grass_front.png`, `grass_front_256.png` | 512/256×32 | X | Front tuft tips, in phase with `ground_top`. |
| `portal.png`, `portal_master.png` | 128×192 | — | East portal, unchanged. West and east gates. |
| `shade_contact.png` | 64×16 | — | East contact shade. |

Town is flat: no platforms, ladders or ropes.

## Parallax (unique to Town)

| File | Size | Use |
|---|---|---|
| `parallax/sky.jpg` | 1920×1080 | Fixed to camera. Warm, slightly hazy late-morning sky. |
| `parallax/far-hills.png` | 1920×1080 | Lavender hazy distant band. Scroll ~0.2. |
| `parallax/near-hills.png` | 1920×1080 | Rolling hills with a distant village (windmill, church, lanes). Scroll ~0.45. |

Tile hill layers sideways **straight, without mirroring**. Each layer's right edge continues into its left edge.

## Layout target (4800 px = 150 tiles)

Uncrowded. Suggested centers, x in px:

| x | Item |
|---|---|
| 70 | West portal |
| 250 | Fence (west gate) |
| 300 | **Pell** (west gate) |
| 380 | Signpost |
| 640 | Cottage red |
| 1040 | Lamp post |
| 1130 | **Mara** |
| 1240 | Shop (goods) + crate, barrel |
| 1800 | Well |
| 1900 | **Calden** |
| 2150 | Round tree |
| 2420 | Fence |
| 2700 | Cottage blue |
| 3100 | **Ila** |
| 3220 | Market stall + barrel |
| 3500 | Lamp post |
| 3720 | Blossom tree |
| 4080 | Cottage thatch |
| 4250 | **Tamsin** |
| 4520 | Signpost |
| 4620 | Fence |
| 4730 | East portal |

`proof.jpg`: 1920×1080 view of the west gate (x 0–1920) with Pell, Mara, the hero and Calden.
