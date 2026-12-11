#!/usr/bin/env python3
"""Chibi item icons (Dec 2026): cut every item from the item sheets
(art-direction/chibi/items/, grid order in items/index.md) into
public/art/icons-chibi/<item id>.png, 64x64, transparent, centred with a small
margin. The old 18 px icons in public/art/icons/ are left as they are.

Run: python3 art-direction/chibi/tools/icon_cut.py
"""
import json, os, re
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ITEMS = os.path.join(ROOT, 'art-direction', 'chibi', 'items')
OUT = os.path.join(ROOT, 'public', 'art', 'icons-chibi')
SIZE, PAD = 64, 3
POCKETS = {'tarnished_ring', 'silver_thread'}


def sheets():
    rows = []
    for line in open(os.path.join(ITEMS, 'index.md')):
        m = re.match(r"\|\s*\x60([^\x60]+)\x60\s*\|\s*(\d+)×(\d+)\s*\|\s*(.+?)\s*\|\s*$", line)
        if m:
            names = [n.strip() for n in re.split(r'[,·]', m.group(4)) if n.strip()]
            rows.append((m.group(1), int(m.group(2)), int(m.group(3)), names))
    return rows


def mask_of(src):
    ch = src.max(2) - src.min(2); lum = src.mean(2)
    lab, _ = nd.label((ch < 14) & (lum > 222))
    fg = lab != lab[0, 0]
    fg = nd.binary_opening(fg, iterations=1)
    fg = nd.binary_fill_holes(fg)
    fg &= ~((ch < 8) & (lum > 150) & (lum < 236))   # soft grey ground shadows
    fg = nd.binary_opening(fg, iterations=1)
    for _ in range(2):
        edge = fg & ~nd.binary_erosion(fg)
        fg &= ~(edge & (lum > 110) & (ch < 30))
    return fg


def main():
    ids = {r['name'].lower(): r['id'] for r in json.load(open(os.path.join(ROOT, 'data', 'items.json')))['rows']}
    os.makedirs(OUT, exist_ok=True)
    made, missing, peeled = [], [], []
    for sheet, R, C, names in sheets():
        src = np.array(Image.open(os.path.join(ITEMS, sheet)).convert('RGB')).astype(np.int32)
        fg = mask_of(src)
        big = nd.binary_dilation(fg, iterations=10)   # pieces of one item belong together
        lab, n = nd.label(big)
        objs = []
        for i, sl in enumerate(nd.find_objects(lab)):
            m = (lab == i + 1) & fg
            if m.sum() < 900: continue
            ys, xs = np.where(m)
            objs.append((ys.mean(), xs.mean(), m))
        objs.sort(key=lambda o: o[0])
        if len(objs) != R * C:
            print('!!', sheet, 'found', len(objs), 'want', R * C); continue
        grid = []
        for r in range(R):
            grid += sorted(objs[r * C:(r + 1) * C], key=lambda o: o[1])
        for name, (_, _, m) in zip(names, grid):
            iid = ids.get(name.lower())
            if not iid: missing.append(name); continue
            lum = src.mean(2)
            edge = m & ~nd.binary_erosion(m)
            if lum[edge].mean() > 185:   # a pale glow disc behind the item reads as a halo: peel it
                for _ in range(40):
                    edge = m & ~nd.binary_erosion(m)
                    cut = edge & (lum > 195)
                    if not cut.any(): break
                    m = m & ~cut
                m = nd.binary_opening(m, iterations=1)
                peeled.append(iid)
            if iid in POCKETS:   # background seen through a ring or a coil
                pk, pn = nd.label(m & (src.max(2) - src.min(2) < 14) & (lum > 222))
                if pn:
                    sizes = nd.sum(m, pk, range(1, pn + 1))
                    m = m & ~np.isin(pk, [i + 1 for i, s in enumerate(sizes) if s > 60])
            ys, xs = np.where(m)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            a = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
            mm = m[y0:y1, x0:x1]
            a[mm, :3] = src[y0:y1, x0:x1][mm]; a[mm, 3] = 255
            im = Image.fromarray(a)
            al = im.getchannel('A')
            im.putalpha(Image.fromarray(np.minimum(np.array(al.filter(ImageFilter.GaussianBlur(0.6))), np.array(al))))
            s = (SIZE - 2 * PAD) / max(im.size)
            im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
            out = Image.new('RGBA', (SIZE, SIZE))
            out.alpha_composite(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
            out.save(os.path.join(OUT, iid + '.png'))
            made.append(iid)
    have = set(ids.values())
    print('peeled glow:', peeled)
    print('icons:', len(made), '| names not in items.json:', missing, '| items without a chibi icon:', sorted(have - set(made)))


if __name__ == '__main__':
    main()
