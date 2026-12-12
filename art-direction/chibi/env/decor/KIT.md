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
| `storage_chest_closed.png` | 134×132 | Behind characters. Meadow Town storage chest, closed. |
| `storage_chest_open.png` | 134×132 | Behind characters. The same chest, lid open. Same canvas and anchor as the closed state, so swapping the two never moves the box. |

All solid props are drawn **behind** characters so NPCs and the hero can stand in front of doors, stalls and trees. Only the small flower clumps are meant to be usable as a foreground layer in front of characters (depth above characters, like `grass_front`). Nothing else should cover characters.

Draw order: parallax → ground tiles → decor behind → characters → `grass_front` → flowers used as foreground.

## Proofs

- `proof.jpg`: all props at game size next to the 160 px hero.
- Area proofs with decor: `../meadow-town/proof.jpg`, `../meadow-west/proof.jpg`, and `proof-east-with-decor.jpg` (Meadow East kit + decor).

## Storage chest (Meadow Town)

- Two states, `storage_chest_closed.png` and `storage_chest_open.png`, one canvas size (134×132) with the box base at the bottom centre. The box itself is 104 px wide and about 95 px tall closed (a little bigger than the crate, under the hero's shoulder); the open lid swings back and up into the empty top of the canvas.
- Place it like the other props: bottom-centre anchor, base ~14–18 px below the walking line, `grass_front` drawn after it. Show the open state while the storage window is open, the closed state otherwise.
- Source painting: `src/storage-chest.jpg` (closed left, open right), cut by `chibi/tools/chest_cut.py`. Proof: `proof-storage-chest.jpg` (Town ground, next to the barrel, the crate and the 160 px hero).

## Practice post v2 (tutorial training dummy)

- `practice_post_v2.png` (idle) and `practice_post_v2_hit1.png`, `practice_post_v2_hit2.png`, `practice_post_v2_hit3.png` (hit wobble). All 147x186, same canvas, bottom-centre anchor; the foot stays planted, the top leans away from the hero (to the right; mirror the sprite if the hero hits from the right).
- 184 px tall, a little above the 160 px hero, same warm wood and rope as the old `practice_post.png`, with a painted target on the chest. Transparent, no outline or halo.
- Place like the other props (base ~14-18 px below the walking line, `grass_front` after it). Note: in Town the old post at x 3930 sits behind the thatch cottage (x 4080, drawn later), which is why only its label was visible; the post needs a spot clear of the cottage.
- Wobble on each counted hit: idle -> hit1 (70 ms) -> hit2 (90 ms) -> hit3 (80 ms) -> idle.
- Copies: `public/art/decor/practice_post_v2*.png`. Tool: `chibi/tools/practice_post_v2.py`. Preview: `chibi/previews/practice_post.png/.gif`.
