#!/usr/bin/env python3
"""Hero back-view climb rig (rigs/hero_climb/) from art-direction/chibi/style/hero-climb-back.jpg.

The side-view Hero rig can't turn its back, so climbing uses a small flip-book
rig in the mob format: one body picture (ladder frame 2) that swaps to the
other frames (body_ladder_1, body_ladder_3, body_rope_1, body_rope_2). Every
picture is lined up on the head, so the head stays put while arms and legs
change. Display it at the Hero's height (160 px = rig.height, head top to feet
of the base frame).

Sheet: top row ladder 1-3 (left hand up / both at head / right hand up),
bottom row rope 1-2 (arms up knees up / pulled up legs straight).
Run: python3 art-direction/chibi/tools/climb_cut.py
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SHEET = os.path.join(ROOT, 'art-direction', 'chibi', 'style', 'hero-climb-back.jpg')
OUT = os.path.join(ROOT, 'rigs', 'hero_climb')
NAMES = {(0, 0): 'body_ladder_1', (0, 1): 'body', (0, 2): 'body_ladder_3', (1, 0): 'body_rope_1', (1, 1): 'body_rope_2'}

def load():
    src = np.array(Image.open(SHEET).convert('RGB')).astype(np.int32)
    ch = src.max(2) - src.min(2); lum = src.mean(2)
    lab, _ = nd.label((ch < 16) & (lum > 222))
    fg = lab != lab[0, 0]
    fg = nd.binary_opening(fg, iterations=1)
    fg = nd.binary_fill_holes(fg)
    for _ in range(2):   # pale JPEG fringe on the outline
        edge = fg & ~nd.binary_erosion(fg)
        fg &= ~(edge & (lum > 150) & (ch < 30))
    return src, ch, lum, fg

def main():
    src, ch, lum, fg = load()
    lab, n = nd.label(fg)
    objs = []
    for i, sl in enumerate(nd.find_objects(lab)):
        m = lab[sl] == i + 1
        if m.sum() < 3000: continue
        objs.append((sl, lab == i + 1))
    H = src.shape[0]
    rows = {0: [], 1: []}
    for sl, m in objs:
        cy = (sl[0].start + sl[0].stop) / 2
        rows[0 if cy < H / 2 else 1].append((sl[1].start, sl, m))
    figs = {}
    for r in rows:
        for c, (_, sl, m) in enumerate(sorted(rows[r], key=lambda o: o[0])):
            figs[(r, c)] = (sl, m)
    assert set(figs) == set(NAMES), figs.keys()
    pics = {}
    for rc, (sl, m) in figs.items():
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        mm = m[y0:y1, x0:x1]
        a = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
        a[mm, :3] = src[y0:y1, x0:x1][mm]; a[mm, 3] = 255
        im = Image.fromarray(a)
        al = im.getchannel('A')
        im.putalpha(Image.fromarray(np.minimum(np.array(al.filter(ImageFilter.GaussianBlur(0.5))), np.array(al))))
        # the hair: the biggest near-white blob inside the figure
        white = mm & (lum[y0:y1, x0:x1] > 205) & (ch[y0:y1, x0:x1] < 30)
        wl, wn = nd.label(white)
        sizes = nd.sum(white, wl, range(1, wn + 1))
        hair = wl == (int(np.argmax(sizes)) + 1)
        ys, xs = np.where(hair)
        pics[NAMES[rc]] = (im, (float(xs.mean()), float(ys.min())), mm)
    base, (hx, ht), bm = pics['body']
    bottom = int(np.where(bm.any(1))[0].max())
    root = (hx, bottom); at = (hx, bottom - 110)
    os.makedirs(OUT, exist_ok=True)
    parts = {}
    for name, (im, (px, pt), _) in pics.items():
        parts[name] = (im, (px + (at[0] - hx), pt + (at[1] - ht)))
    # atlas
    AW = 512
    while True:
        x = y = shelf = 0; place = {}
        for nme in sorted(parts, key=lambda q: -parts[q][0].size[1]):
            w, h = parts[nme][0].size
            if x + w + 2 > AW: x, y, shelf = 0, y + shelf + 2, 0
            place[nme] = (x, y); x += w + 2; shelf = max(shelf, h)
        if y + shelf <= AW: break
        AW *= 2
    atlas = Image.new('RGBA', (AW, AW)); fr = {}
    for nme, (im, (px, py)) in parts.items():
        ax, ay = place[nme]; atlas.paste(im, (ax, ay)); w, h = im.size
        fr[nme] = {'frame': {'x': ax, 'y': ay, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                   'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h},
                   'pivot': {'x': round(px / w, 4), 'y': round(py / h, 4)}}
    atlas.save(os.path.join(OUT, 'atlas.png'))
    json.dump({'frames': fr, 'meta': {'image': 'atlas.png', 'size': {'w': AW, 'h': AW}, 'scale': 1}},
              open(os.path.join(OUT, 'atlas.json'), 'w'), indent=1)
    rnd = lambda p: [round(float(v), 2) for v in p]
    rig = {'id': 'hero_climb', 'name': 'Hero (climbing, back view)', 'atlas': 'atlas.png', 'frames': 'atlas.json',
           'height': bottom - ht,
           'bones': {'root': {'at': rnd(root)}, 'body': {'parent': 'root', 'at': rnd(at), 'tip': rnd((hx, ht + 10)), 'kind': 'move'}},
           'parts': [{'name': 'body', 'bone': 'body'}],
           'swaps': {'body': [n for n in NAMES.values() if n != 'body']}}
    json.dump(rig, open(os.path.join(OUT, 'rig.json'), 'w'), indent=1)
    # rest check: every picture as placed on the rig, side by side
    W = sum(p[0].size[0] + 10 for p in parts.values())
    check = Image.new('RGBA', (W, base.size[1] + 120), (236, 240, 232, 255)); x = 0
    for nme, (im, (px, py)) in parts.items():
        check.alpha_composite(im, (x, int(round(60 + (at[1] - (bottom - base.size[1] + 1)) - py + 0)))); x += im.size[0] + 10
    check.save(os.path.join(OUT, 'rest.png'))
    print('hero_climb', 'height', rig['height'], 'atlas', AW, list(parts))

if __name__ == '__main__':
    main()
