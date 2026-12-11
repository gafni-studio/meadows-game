# Hero: Bare look, Leather2 set, Bandana (art notes for the developer)

Art only. Nothing in `src/` was touched. Every frame/icon below is a NEW name; no existing frame, clip or icon was changed
(checked: all 110 old atlas frames have identical position, pivot and pixels).
Tools: `tools/hero_bare.py`, `tools/hero_leather2.py`, `tools/hero_bare_mix.py`, `tools/leather2_icons.py`, `tools/hero_art_preview.py`
(`tools/hero_starter.py` got an optional `side=True` for `pack()`, see "Atlas").

Previews (`art-direction/chibi/previews/`): `hero_bare.png/.gif`, `hero_bare_parts.png`, `hero_bare_mixed.png`, `hero_leather2.png/.gif`,
`hero_leather2_items.png`, `hero_starter_bandana.png`, `hero_sets_lineup.png`, `icons_leather2_hide2.png`.

## Atlas
Frames live in `rigs/hero/atlas.png` + `atlas.json`, swap lists in `rigs/hero/rig.json` `swaps` (new names only appended).
The new frames are packed in a **second column** (x >= 512), so the atlas is now **1024 x 3736** (was 512 x 3736). Packing them
below would have made it 5056 px tall, over the 4096 max texture size of many phones. Old frames did not move.

## Hide2 (confirmed complete)
All Hide2 frames exist in the atlas and in `rig.json` swaps: `head_hide2_cap` (+`_blink`, `_hurt`), `scarf_hide2_cap` (the fur mantle),
`vest_hide2_vest_noscarf`, `thigh_f/b_hide2_pants`, `shin_f/b_hide2_pants`, `_boots`, `_pants_boots`, `forearm_f/b_hide2_gloves`.
Oded: use Hide2 as "Hide" (swap names stay `*_hide2_*`). New icons: `public/art/icons-chibi/hide2_{cap,vest,pants,boots,gloves}.png`.

## New frames

### Bare (nothing equipped) - 13
`head_bare`, `head_bare_blink`, `head_bare_hurt`, `vest_bare`, `upperarm_f_bare`, `forearm_f_bare`, `thigh_f_bare`, `shin_f_bare`, `upperarm_b_bare`, `forearm_b_bare`, `thigh_b_bare`, `shin_b_bare`, `vest_bare_belted`

- `head_bare`, `head_bare_blink`, `head_bare_hurt` are byte-identical copies of `head`, `head_blink`, `head_hurt` (the base head is already hair only).
- Look: bare skin, plain light-blue cotton shorts (waistband, drawstring knot), bare feet, bare arms and hands, hair. No bandana.
- `vest_bare` includes the shorts waistband and hips. `vest_bare_belted` is the torso + a plain brown belt and NO shorts: use it when the body slot is
  empty but trousers are worn (otherwise the blue shorts would show over the trousers).
- `upperarm_f_bare`, `upperarm_b_bare`: the rig had NO swap list for the upper arms (the base upper arm is a white shirt sleeve, part of the starter shirt).
  `rig.json` now has `swaps.upperarm_f` / `swaps.upperarm_b` with these two names. The game must apply swaps to those two parts (it may only handle the others).

### Mixed bare states - 32
`shin_f_starter_boots_barelegs`, `shin_f_starter_pants_barefoot`, `shin_f_leather_boots_barelegs`, `shin_f_leather_pants_barefoot`, `shin_f_hide_boots_barelegs`, `shin_f_hide_pants_barefoot`, `shin_f_hide2_boots_barelegs`, `shin_f_hide2_pants_barefoot`, `shin_f_cloth_shoes_barelegs`, `shin_f_cloth_pants_barefoot`, `shin_f_linen_boots_barelegs`, `shin_f_linen_pants_barefoot`, `shin_f_trail_boots_barelegs`, `shin_f_trail_pants_barefoot`, `shin_f_leather2_boots_barelegs`, `shin_f_leather2_pants_barefoot`, `shin_b_starter_boots_barelegs`, `shin_b_starter_pants_barefoot`, `shin_b_leather_boots_barelegs`, `shin_b_leather_pants_barefoot`, `shin_b_hide_boots_barelegs`, `shin_b_hide_pants_barefoot`, `shin_b_hide2_boots_barelegs`, `shin_b_hide2_pants_barefoot`, `shin_b_cloth_shoes_barelegs`, `shin_b_cloth_pants_barefoot`, `shin_b_linen_boots_barelegs`, `shin_b_linen_pants_barefoot`, `shin_b_trail_boots_barelegs`, `shin_b_trail_pants_barefoot`, `shin_b_leather2_boots_barelegs`, `shin_b_leather2_pants_barefoot`

The existing `<set>_boots` frames show the starter trouser above the boot and the existing `<set>_pants` frames show the starter boot under the
trouser, so unequipping only one of legs / feet would show starter gear. `*_barelegs` = that boot/shoe/sandal over a bare leg; `*_pants_barefoot` = that trouser over a bare foot.
Sets: starter, leather, hide, hide2, cloth (`_shoes_`), linen, trail, leather2.

### Leather2 - 15
`head_leather2_cap`, `head_leather2_cap_blink`, `head_leather2_cap_hurt`, `vest_leather2_vest_noscarf`, `thigh_f_leather2_pants`, `shin_f_leather2_pants`, `shin_f_leather2_boots`, `shin_f_leather2_pants_boots`, `forearm_f_leather2_gloves`, `thigh_b_leather2_pants`, `shin_b_leather2_pants`, `shin_b_leather2_boots`, `shin_b_leather2_pants_boots`, `forearm_b_leather2_gloves`, `scarf_leather2_cap`

Leather2 = the Brigand / Scout: oxblood leather, black straps, steel rivets, brass buckles. Aviator cap (tall seamed dome, ear flap, brow strap, brass goggles pushed up),
shoulder pauldron + stand collar (rig part `scarf`, frame `scarf_leather2_cap`), jerkin with lacing + bandolier + belt pouch + hanging leather tabs, breeches with thigh strap and knee patch,
knee-high buckled boots with a folded cuff, gauntlets with strap. Frames are larger than the base part where needed (head, vest, thigh, shin, glove) with their own pivots, like Hide2.
Item names mirror Leather: cap, vest, pants, boots, gloves.

### Icons (64x64, public/art/icons-chibi/)
`leather2_cap`, `leather2_vest`, `leather2_pants`, `leather2_boots`, `leather2_gloves`, `hide2_cap`, `hide2_vest`, `hide2_pants`, `hide2_boots`, `hide2_gloves`, `starter_bandana`
(`starter_bandana.png` is a byte copy of `starter_cap.png`; `starter_cap.png` stays). No frame name ever encoded `starter_cap`: the starter frames are `vest_starter_vest_noscarf`,
`shin_*_starter_*` and the base parts, so only the icon needed a Bandana name.

## Slot rules (what to show)
"default" = no swap, the base part. A swap value equal to the part name also means default.
Starter = Bandana + starter_vest + starter_pants + starter_boots + starter_gloves = the default look.

| slot | item | part -> frame |
|---|---|---|
| head | none | `head`: `head_bare`(+`_blink`/`_hurt`); `scarf`: `scarf_none`; `scarf_tail`: `scarf_tail_none` |
| head | **starter_bandana** | `head`, `scarf`, `scarf_tail` = defaults. **The scarf parts are only shown for starter_bandana.** |
| head | hide2_cap | `head_hide2_cap`(+`_blink`/`_hurt`); `scarf`: `scarf_hide2_cap`; `scarf_tail`: `scarf_tail_none` |
| head | leather2_cap | `head_leather2_cap`(+`_blink`/`_hurt`); `scarf`: `scarf_leather2_cap`; `scarf_tail`: `scarf_tail_none` |
| head | any other cap | `head_<set>_cap`(+`_blink`/`_hurt`); `scarf`: `scarf_none`; `scarf_tail`: `scarf_tail_none` |
| body | none, legs empty | `vest`: `vest_bare`; `upperarm_f`/`upperarm_b`: `upperarm_f_bare`/`upperarm_b_bare` |
| body | none, legs worn | `vest`: `vest_bare_belted`; upper arms: `*_bare` |
| body | starter_vest | `vest`: `vest_starter_vest_noscarf`; upper arms default |
| body | any set body piece | `vest`: **always the `_noscarf` variant** (`vest_<set>_<tunic or vest>_noscarf`); upper arms default (white sleeves) |
| legs | none | `thigh_f`/`thigh_b`: `thigh_f_bare`/`thigh_b_bare`; shin: see the feet table |
| legs | starter_pants | thigh default; shin: see the feet table |
| legs | set pants | `thigh_f`/`thigh_b`: `thigh_<f/b>_<set>_pants`; shin: see the feet table |
| hands | none | `forearm_f`/`forearm_b`: `forearm_f_bare`/`forearm_b_bare` |
| hands | starter_gloves | default |
| hands | set gloves | `forearm_<f/b>_<set>_gloves` |

Shin frames (`shin_f` and `shin_b`; replace `<s>` by f or b; `<boots>` is `shoes` for cloth, otherwise `boots`):

| legs \ feet | none | starter_boots | set boots (same set as the pants) | set boots (other set / starter pants) |
|---|---|---|---|---|
| none | `shin_<s>_bare` | `shin_<s>_starter_boots_barelegs` | `shin_<s>_<set>_<boots>_barelegs` | `shin_<s>_<set>_<boots>_barelegs` |
| starter_pants | `shin_<s>_starter_pants_barefoot` | default | `shin_<s>_<set>_<boots>` (existing) | `shin_<s>_<set>_<boots>` (existing) |
| set pants | `shin_<s>_<set>_pants_barefoot` | `shin_<s>_<set>_pants` (existing) | `shin_<s>_<set>_pants_<boots>` (existing) | **no frame**, see weak spots |

Always: `scarf_tail` is `scarf_tail_none` unless the bandana is worn. Vests are always a `_noscarf` variant (the scarf, when shown, is its own part drawn on top).

## Honest weak spots
- Upper arms: sleeves can only be bare or the white starter-shirt sleeve; no set draws its own sleeves. A worn Leather2 jerkin therefore has white sleeves under the pauldron.
- Pants of set A with boots of set B (or set pants + starter boots / set boots + starter pants where the sets differ) have no combined frame; only same-set `pants_<boots>` exists. Pick a rule (e.g. show the boots frame of B) or ask for combo frames.
- The pauldron is drawn on the `scarf` part, so it follows the torso, not the arm; during big arm swings (slash, smash) the arm slides under it. Looks fine in all checked clips.
- Bare shorts are the same flat light blue in every pose; in run/jump the hips can read a little diaper-like. Bare chest is simple (no anatomy beyond a collarbone, a chest line and a navel).
- Bare upper/forearm and mixed frames were checked in idle_v2, walk_v2, run_v2, slash, smash_v2, cast, jump, fall, land, hit, death, sit, cheer, combo. NOT checked: the climb rig (`rigs/hero_climb`, whole drawings) which has no bare / Leather2 / Bandana variants (known, deferred).
- `*_barelegs` / `*_pants_barefoot` for leather, hide, hide2, trail, leather2 are extracted from the existing frames by pixel comparison, so a few edge pixels may carry a faint dark rim from the old trouser; cloth and linen were re-drawn properly.
- Leather2 cap is about 8% bigger than the head silhouette (like Hide2's hood); the hair only shows as a fringe under the brow strap and at the nape. Leather2 and the old Leather share a warm brown family but differ in silhouette (flat beret vs goggled helmet) and colour (redder, black straps).
- Icons: leather2/hide2 pants and gloves icons are cut from the in-game frames (flat side view), so they are less "laid out" than the older hand-composed icons.
