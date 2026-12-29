# Alder Chapel — staged art

Staged art only. Not integrated into the game and not pushed.
All base sprites are tightly cropped transparent PNGs, anchored bottom-center.
Intended scale: 1× ART (one art pixel = one screen pixel at 1920×1080). Do not reuse the tent's +8 Y offset.

| File | Pixels | Center x (tiles) | Depth | Notes |
|---|---|---|---|---|
| alder_chapel.png | 620×550 | 12.2 | 1.6 | Spans about x 9.17–15.23 |
| alder_flagstones.png | 250×46 | 11.7 | 1.7 | In front of the doorway; raise 11 screen px (3.44 world units) above standard decor base |
| alder_votive_shelf.png | 111×88 | 8.75 | 1.65 | West of chapel |
| alder_lantern_post.png | 117×200 | 7.1 | 1.6 | Mirror horizontally so lantern faces the chapel |
| alder_offering_table.png | 124×116 | 15.85 | 1.65 | East of chapel |

Remove the tent (x=11) and campfire (x=15) only in shrine_camp. Move the fern currently at x=8 to x=5.5.
Keep Mother Hester at x=19.

## Animation
Horizontal strips, 4 frames each. Overlay each strip on its intact parent, slightly above the parent's depth (parent + 0.001) and below characters.
Offsets below are the top-left of a frame relative to the top-left of its parent sprite, in art pixels.
No parent used with an animation is mirrored.

| File | Parent | Frame size | Offset (x, y) | Frame durations |
|---|---|---|---|---|
| alder_chapel_candles_strip.png | alder_chapel.png | 184×80 | 156, 288 | 150, 130, 170, 140 ms |
| alder_votive_shelf_candles_strip.png | alder_votive_shelf.png | 111×44 | 0, 0 | 150, 130, 170, 140 ms |
| alder_chapel_bell_strip.png | alder_chapel.png | 46×55 | 212, 105 | 700, 900, 700, 900 ms |

The base sprites already contain lit candles and the bell, so they also work without animation overlays.

## Previews
- mock_composite.png: new art pasted onto an in-game screenshot with the tent and campfire hidden in the running game; original foreground characters and grass restored.
- before_shrine_camp.png: original in-game screenshot from the same camera position.
- before_after.png: cropped comparison.
- animation_preview.gif: enlarged animation preview.
- layout.json: placement and animation metadata.
- work/: source generations and processing scripts; do not ship.
