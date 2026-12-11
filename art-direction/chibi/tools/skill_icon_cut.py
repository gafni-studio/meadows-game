#!/usr/bin/env python3
"""Chibi skill and passive icons (Dec 2026): cut every icon from the sheets in
art-direction/chibi/skills/ (grid order below) into
public/art/skills-chibi/<skill or passive node id>.png, 64x64, transparent,
centred with a small margin, the same frame as public/art/icons-chibi/.

The background is un-blended (not keyed), so soft edges and glows keep their
colour and pick up no grey fringe. The old pixel icons in public/art/icons/
(skill_<id>.png, passive_<id>.png) are left as they are.

Run: python3 art-direction/chibi/tools/skill_icon_cut.py
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(ROOT, 'art-direction', 'chibi', 'skills')
OUT = os.path.join(ROOT, 'public', 'art', 'skills-chibi')
SIZE, PAD = 64, 3
SHEETS = [
    ('skills-warrior.jpg', 2, 3, ['rage', 'power_strike', 'earthbreaker', 'flame_cleave', 'soul_guard', 'root_lash']),
    ('skills-mage.jpg', 2, 3, ['mana_shield', 'magic_bolt', None, 'fire_bolt', 'holy_light', 'chain_spark']),
    ('skills-rogue.jpg', 2, 3, ['dig_in', None, 'backstab', 'venom_strike', 'lightning_dash', None]),
    ('passives.jpg', 2, 3, ['nature_prod', 'elemental_prod', 'spiritual_prod', 'nature_eff_drops', 'elemental_eff_drops', 'spiritual_eff_drops']),
    ('passive-hunters-luck.jpg', 1, 1, ['hunters_luck']),
    # repainted singles (brighter, so they read on the dark UI); their sheet cells are skipped (None)
    ('thorn-volley.jpg', 1, 1, ['thorn_volley']),
    ('shadow-mark.jpg', 1, 1, ['shadow_mark']),
    ('stealth.jpg', 1, 1, ['stealth']),
]


def cut_sheet(path, R, C):
    src = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    H, W, _ = src.shape
    border = np.concatenate([src[:8].reshape(-1, 3), src[-8:].reshape(-1, 3), src[:, :8].reshape(-1, 3), src[:, -8:].reshape(-1, 3)])
    bg = np.median(border, 0)
    # the background has a faint vignette: compare against a heavily blurred background estimate
    dist = np.abs(src - bg).max(2)
    fg = dist > 22
    fg = nd.binary_opening(fg, iterations=1)
    lab, n = nd.label(nd.binary_dilation(fg, iterations=28))
    groups = []
    for i, sl in enumerate(nd.find_objects(lab)):
        m = (lab == i + 1) & fg
        if m.sum() < 400: continue
        ys, xs = np.where(m); groups.append([ys.mean(), xs.mean(), lab == i + 1])
    if len(groups) != R * C:
        raise SystemExit('%s: found %d groups, want %d' % (os.path.basename(path), len(groups), R * C))
    groups.sort(key=lambda g: g[0])
    grid = []
    for r in range(R):
        grid += sorted(groups[r * C:(r + 1) * C], key=lambda g: g[1])
    out = []
    for _, _, region in grid:
        a = np.clip((dist - 10) / 30, 0, 1) * region
        lab2, n2 = nd.label(a > 0.5)
        if n2 > 1:   # drop specks
            sizes = nd.sum(a > 0.5, lab2, range(1, n2 + 1))
            keep = nd.binary_dilation(np.isin(lab2, [j + 1 for j, s in enumerate(sizes) if s >= 25]), iterations=4)
            a = a * keep
        a[a < 0.06] = 0
        # a white core (a bolt's centre) is close to the grey: fill holes that are brighter than the background
        solid = a > 0.5
        holes = nd.binary_fill_holes(solid) & ~solid
        hl, hn = nd.label(holes)
        lum = src.mean(2)
        for j in range(1, hn + 1):
            h = hl == j
            if h.sum() < 60 or lum[h].mean() > bg.mean() + 1: a[h] = 1   # specks, or a bright core: keep solid
        safe = np.maximum(a, 1e-3)[..., None]
        rgb = np.clip((src - (1 - a[..., None]) * bg) / safe, 0, 255)   # un-blend the grey
        ys, xs = np.where(a > 0)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        rgba = np.dstack([rgb[y0:y1, x0:x1], a[y0:y1, x0:x1] * 255]).astype(np.uint8)
        out.append(Image.fromarray(rgba, 'RGBA'))
    return out


def fit(im):
    # resize premultiplied so transparent pixels never bleed colour
    a = np.array(im).astype(np.float32); al = a[..., 3:] / 255
    pm = Image.fromarray(np.dstack([a[..., :3] * al, a[..., 3:]]).astype(np.uint8), 'RGBA')
    s = (SIZE - 2 * PAD) / max(im.size)
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    r = np.array(pm.resize((w, h), Image.LANCZOS)).astype(np.float32)
    al = r[..., 3:] / 255
    rgb = np.where(al > 0, r[..., :3] / np.maximum(al, 1e-3), 0)
    small = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), r[..., 3:]]).astype(np.uint8), 'RGBA')
    o = Image.new('RGBA', (SIZE, SIZE))
    o.alpha_composite(small, ((SIZE - w) // 2, (SIZE - h) // 2))
    return o


def main():
    os.makedirs(OUT, exist_ok=True)
    made = []
    for sheet, R, C, ids in SHEETS:
        for iid, im in zip(ids, cut_sheet(os.path.join(SRC, sheet), R, C)):
            if iid is None: continue
            fit(im).save(os.path.join(OUT, iid + '.png')); made.append(iid)
    print('icons:', len(made))


if __name__ == '__main__':
    main()
