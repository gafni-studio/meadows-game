# Chibi decor props (v0.4.1 art)

Standalone painted props for Meadow Town, Meadow West and Meadow East. Transparent PNG, alpha keyed from the background only (interiors stay opaque), edges despilled. Light from the upper left, matching the meadow backdrops. No gray drop shadows; use the area's `shade_contact` (grass-tinted) under a base if a contact shade is wanted.

Scale reference: hero 160 px tall. Cottages are ~440 px tall (~2.75× hero).

Anchor: **bottom-center**. Sit the base ~14–18 px below the walking line so it stands in the grass, and draw the area's `grass_front` after it so the front lip overlaps the base.

## Props

| File | Size (px) | Layer |
|---|---|---|
| `cottage_red.png` | 456×440 | Behind characters |
| `cottage_blue.png` | 439×440 | Behind characters |
| `cottage_thatch.png` | 449×440 | Behind characters |
| `shop_goods.png` | 213×240 | Behind characters (goods shop) |
| `shop_market.png` | 247×250 | Behind characters (market stall) |
| `well.png` | 184×230 | Behind characters |
| `practice_post.png` | 111×190 | Behind characters |
| `tree_round.png` | 402×420 | Behind characters |
| `tree_tall.png` | 169×500 | Behind characters |
| `tree_blossom.png` | 386×410 | Behind characters |
| `lamp_post.png` | 95×230 | Behind characters |
| `signpost.png` | 88×130 | Behind characters |
| `fence.png` | 187×96 | Behind characters (repeat side by side for runs) |
| `bush_round.png` | 113×90 | Behind characters |
| `bush_berries.png` | 117×92 | Behind characters |
| `crate.png` | 67×64 | Behind characters |
| `barrel.png` | 58×72 | Behind characters |
| `rock_large.png` | 115×76 | Behind characters. Warm stone with grass tufts at its base; canvas bottom sits on the ground. |
| `rocks_small.png` | 81×46 | Behind characters. Same treatment. |
| `flowers_white.png` | 54×46 | In front of characters (optional foreground tuft) or behind; either works |
| `flowers_pink.png` | 61×52 | In front of characters (optional foreground tuft) or behind; either works |

All solid props are drawn **behind** characters so NPCs and the hero can stand in front of doors, stalls and trees. Only the small flower clumps are meant to be usable as a foreground layer in front of characters (depth above characters, like `grass_front`). Nothing else should cover characters.

Draw order: parallax → ground tiles → decor behind → characters → `grass_front` → flowers used as foreground.

## Proofs

- `proof.jpg`: all props at game size next to the 160 px hero.
- Area proofs with decor: `../meadow-town/proof.jpg`, `../meadow-west/proof.jpg`, and `proof-east-with-decor.jpg` (Meadow East kit + decor).
