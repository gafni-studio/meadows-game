# Chibi UI skin: parchment and honey wood

Art only, not wired into the game yet. Everything is 1 pixel = 1 stage pixel on the 1920x1080 UI stage, so nothing needs scaling. Light comes from the top left everywhere: wood is lit on its top and left edges and shaded warm brown on the bottom and right, wells are recessed (shadow on the top and left inside), enamel buttons and bar fills are glossy tubes. No uniform outlines, no grey, no halos. The pieces carry no outer drop shadow; a soft warm shadow about 3 px right and 6 px down under windows and tooltips is a design choice (the mock uses one).

Look in the mock: `art-direction/chibi/previews/ui_chibi_mock.png`. Rebuild everything with `art-direction/chibi/tools/ui_chibi.py` (the mock with `ui_mock.py`); wood grain and parchment come from `art-direction/chibi/ui/`.

## Palette (for text and small decorations drawn on top)
| Use | Colour |
| --- | --- |
| Ink on parchment (titles, body) | #543218 |
| Secondary ink (types, hints) | #845C34 |
| Coins and level numbers | #A8681C |
| Good / healing / bonuses | #3A782C |
| Warning / cannot | #B8402E |
| Light text on wood, enamel, bar fills | #FFF4D6 with a thin dark-brown edge (#603818) |
| Parchment | #F6E6B8 (mottled) |
| Honey wood | #7C3E1A (shade) to #F0AC58 (light) |

The old UI is light text on near-black. On parchment every text colour flips to the dark inks above; only text on wood, enamel buttons and bar fills stays cream.

## How to read the slicing
- **9-slice insets** are given as left / top / right / bottom in pixels. Corners are never stretched. The middle slices have no features along the stretch direction, and their grain and mottling repeat exactly at the middle length, so they can be stretched or tiled with no visible seam.
- **3-slice** pieces stretch only horizontally; height is fixed.
- Sizes are width x height.

## Window
| File | Size | Insets | Purpose |
| --- | --- | --- | --- |
| `window_panel.png` | 128x128 | 32 / 32 / 32 / 32 | Whole window, parchment inside a 14 px carved wood frame with brass studs in the four corners. The inner edge of the frame is already shaded where it falls on the parchment (about 8 px). Content area starts 16 px in from every edge. |
| `window_corner_tl/tr/bl/br.png` | 32x32 each | not stretched | The four corners of the panel, for building a window out of loose pieces. |
| `window_edge_top/bottom.png` | 64x32 | tile or stretch along x | Top and bottom edges. |
| `window_edge_left/right.png` | 32x64 | tile or stretch along y | Left and right edges. |
| `window_fill.png` | 64x64 | tiles in both directions | Plain parchment for any inner area (sub-panels, list backgrounds). Opaque. |
| `title_bar.png` | 192x64 | 36 / 0 / 36 / 0 (3-slice) | Wooden banner with a parchment plaque and a leaf sprig on each end, sitting centred on the top frame and poking about 36 px above the window. The plaque is 33 px tall (y 21 to 54) and the text goes in the middle section, inked in #543218. The banner can be any width from about 150 px. |
| `close_normal/hover/pressed.png` | 36x36 | none | Round red enamel button in a wood ring with a cream X. Sits on the window's top-right corner, overlapping the frame by about 12 px. Pressed sinks 1.5 px. |
| `divider.png` | 128x10 | 8 / 0 / 8 / 0 (3-slice) | Carved groove with brass beads on the ends, for separating sections inside a window or tooltip. |

## Buttons
All 96x44, 9-slice 16 / 14 / 16 / 14, any width of about 70 px or more, height 40 to 48. The face sits on a thicker wood base; pressed lowers the face 3 px into the base and darkens it. Label centre: 19 px from the top when normal or hover, 22 px when pressed. Label colour is cream with a dark edge on green and red, and dark ink on wood.
| File | Purpose | Replaces |
| --- | --- | --- |
| `btn_green_normal/hover/pressed.png` | Main or confirming action (Accept, Eat, Buy, Learn, Close) | the green `.panel button` |
| `btn_wood_normal/hover/pressed.png` | Neutral or secondary (Sell, Sort, Not now, Back, item preview actions) | the small `.pv-btns` buttons and the unselected `.tabs` look |
| `btn_red_normal/hover/pressed.png` | Destructive (Drop, Delete, Leave) | `.danger` buttons |

## Slots (items, skills, equipment, hotbar)
All 64x64, 9-slice 14 / 14 / 14 / 14, usable from about 40 px to 80 px square. Wood frame 7 px, recessed parchment well inside. Icon goes in the well at about two thirds of the slot size, quantity bottom-right in cream with a dark-brown edge, hotkey top-left in pale gold.
| File | Purpose | Replaces |
| --- | --- | --- |
| `slot_normal.png` | Default item, skill, equipment and hotbar slot; empty slots use it with no icon | `.tile`, `.slot`, `.eq-slot` borders |
| `slot_hover.png` | Pointer over a slot; slightly lighter wood and well | hover (none today) |
| `slot_selected.png` | Selected or held slot: gold frame, brighter well, four small brass brads | `.sel` yellow outline and `.tile.held` |
Type colours on tiles (consumable red, gear blue, and so on) are no longer needed; use a small coloured corner mark or the item name colour instead.

## Bars
| File | Size | Insets | Purpose |
| --- | --- | --- | --- |
| `bar_frame.png` | 128x26 | 14 / 0 / 14 / 0 (3-slice) | Capsule of wood around a dark recessed well. The well is 16 px tall and starts 5 px in from every edge. Any width of about 60 px or more. |
| `bar_fill_hp.png`, `_mp`, `_xp` | 48x16 | 8 / 0 / 8 / 0 (3-slice) | Glossy tube fill: coral red, sky blue, honey yellow. 16 px tall, placed 5 px in from the frame's left and top. Both ends are rounded, so a partly full bar has a rounded tip; keep at least 16 px wide. |
| `bar_icon_hp/mp/xp.png` | 28x28 | none | Round badge (heart, drop, star) that sits at the left end of its bar, overlapping the frame slightly. |
Numbers on the bar are cream with a dark-brown edge. Replaces `.bar`, `.hp`, `.mp`, `.xp` and their gradients. The green regen glow on HP should become a soft green tint on the fill, not an outer glow.

## Tooltip and detail cards
| File | Size | Insets | Purpose |
| --- | --- | --- | --- |
| `tooltip_panel.png` | 64x64 | 16 / 16 / 16 / 16 | Light parchment card with a thin 5 px wood rim. Use for hover tooltips, the item and skill detail card inside windows, toasts and the objectives tracker (all four are boxes of the same weight). Content margin 16 px. |

## NPC dialog
| File | Size | Insets | Purpose |
| --- | --- | --- | --- |
| `dialog_box.png` | 96x96 | 30 / 30 / 30 / 30 | Speech box: warmer, slightly darker walnut frame (10 px) with small brass studs, parchment inside. Content margin 20 px. |
| `dialog_name.png` | 96x34 | 16 / 16 / 16 / 16 | Small name plate that sits on the top-left edge of the dialog box, overlapping it by about 22 px. |
| `dialog_tail.png` | 34x40 | none | Pointer toward the speaker. Place so its top 10 px cover the box's bottom frame, with the tip pointing down toward the NPC. The wood on its two sides continues the frame. |
| `dialog_next.png` | 16x14 | none | Small gold "more" arrow for the top-right (or bottom-right) of the text. Can bob 2 px. |
Replaces the plain `#p-dialog` panel and the page counter line.

## Tabs and scrollbars
| File | Size | Insets | Purpose |
| --- | --- | --- | --- |
| `tab_normal.png` | 64x36 | 14 / 12 / 14 / 6 | Unselected tab: dark wood, rounded top corners, flat bottom. Label cream. Sits above the content with a 4 px gap between tabs. |
| `tab_selected.png` | 64x36 | 14 / 12 / 14 / 6 | Selected tab: parchment face in a wood rim, open at the bottom so it reads as part of the page. Label dark ink. |
| `scroll_track.png` | 14x64 | 0 / 7 / 0 / 7 | Recessed wooden groove. |
| `scroll_thumb.png`, `scroll_thumb_hover.png` | 14x48 | 0 / 7 / 0 / 7 | Rounded honey-wood handle; hover is lighter. Minimum thumb height 20 px. |

## What it replaces (current UI)
Today there is no pixel-art chrome at all: every frame is flat CSS (dark brown gradients, 2-3 px gold-brown borders, black translucent boxes). Only the old item icons are pixel art. The skin replaces:
- HUD box (area, level, buffs, coins) with HP, MP and XP bars: `window_panel` small, `bar_*`.
- Hotbar groups and their slots: `slot_*` in a `window_panel` strip.
- Toasts: `tooltip_panel`.
- Every window (inventory, stats, shop, storage, skills and Paths, journal, passives, exchange, drop, pause, confirm, rewards): `window_panel` + `title_bar` + `close_*`.
- Window buttons and the journal's Objectives button: `btn_*`; the "x" buttons: `close_*`.
- Tabs, including the bag tabs: `tab_*`.
- Bag, equipment, storage, shop and skill tiles, the equipment bar and the hotbar slots: `slot_*`.
- Item and skill detail cards (the preview pane, the only thing that works as a tooltip today): `tooltip_panel`. The game has no hover tooltips other than the browser's native one on the objectives close button.
- Objectives tracker: `tooltip_panel`.
- NPC dialog and the quest rewards screen: `dialog_*` (rewards can use `window_panel`).
- Section lines inside windows: `divider`.
- Scrollable areas (windows, the Paths tree, the bag): `scroll_*`. They use the browser's own scrollbars now.
- Not covered: the Paths tree nodes (they keep their family colours; `slot_*` can frame the node icon), the big level-up and quest-complete banners, the F2 debug menu and the console (developer tools, leave plain).
- There is no chat box in the game, so none was made.

## Known gaps
- The parchment is one flat tone with soft mottling; text-heavy windows read well, but a second, slightly darker parchment for list rows would help.
- No disabled button state (use the wood button at half opacity for now).
- The glossy enamel on buttons and bar fills is a touch more rendered than the hand-painted icons.
