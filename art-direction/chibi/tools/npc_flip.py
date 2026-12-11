#!/usr/bin/env python3
"""Flip-book NPC rig (Dec 2026) for an NPC that has a chibi pose sheet but no
cut rig yet (Wren). Same format as the mob flip-books: a "body" bone that swaps
between whole-frame pictures from the 3x3 pose sheet, lined up on the boots.
Clips idle and talk go to animations/<id>.json while that file is new.

Run: python3 art-direction/chibi/tools/npc_flip.py [id ...]
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'rigs'))
import mob_cut as mc  # noqa: E402

# (row, col) on the sheet -> picture name; 'body' is the standing frame
NPCS = {'wren': {'sheet': 'wren', 'name': 'Wren (NPC)', 'pics': {
    (0, 1): 'body', (0, 0): 'body_arms_crossed', (0, 2): 'body_look', (1, 0): 'body_point', (1, 2): 'body_look_down',
    (2, 0): 'body_wave', (2, 1): 'body_think'}}}


def load(sheet):
    src = np.array(Image.open(os.path.join(ROOT, 'art-direction', 'chibi', 'npcs', sheet + '.jpg')).convert('RGB')).astype(np.int32)
    ch = src.max(2) - src.min(2); lum = src.mean(2)
    lab, _ = nd.label((ch < 14) & (lum > 225))
    fg = lab != lab[0, 0]
    fg = nd.binary_opening(fg, iterations=1); fg = nd.binary_fill_holes(fg)
    # background closed in by the drawing (inside the bow): big pale pockets go
    pk, pn = nd.label(fg & (ch < 14) & (lum > 225))
    if pn:
        sizes = nd.sum(fg, pk, range(1, pn + 1))
        fg &= ~np.isin(pk, [i + 1 for i, s in enumerate(sizes) if s > 150])
    raw = fg.copy()
    fg &= ~((ch < 8) & (lum > 150) & (lum < 236))
    fg = nd.binary_opening(fg, iterations=1)
    for _ in range(2):
        edge = fg & ~nd.binary_erosion(fg)
        fg &= ~(edge & (lum > 110) & (ch < 30))
    return src, raw, fg


def build(nid, spec):
    src, raw, fg = load(spec['sheet'])
    lab, n = nd.label(raw)
    H = src.shape[0]
    figs = {}
    objs = [(sl, lab == i + 1) for i, sl in enumerate(nd.find_objects(lab)) if (lab[sl] == i + 1).sum() > 4000]
    for r in range(3):
        row = sorted([o for o in objs if int(((o[0][0].start + o[0][0].stop) / 2) // (H / 3)) == r], key=lambda o: o[0][1].start)
        for c, (sl, m) in enumerate(row):
            figs[(r, c)] = (m, (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    parts = {}
    for rc, name in spec['pics'].items():
        m, bb = figs[rc]
        a = mc.rgba(src, m & fg, bb)
        img, (ox, oy) = mc.trim(mc.soften(a))
        mm = a[..., 3] > 0
        ys = np.where(mm.any(1))[0]; bottom, top = int(ys.max()), int(ys.min())
        boots = mm.copy(); boots[:bottom - (bottom - top) // 8] = False
        cx = float(np.where(boots)[1].mean())
        if name == 'body':
            base = (cx, bottom, bottom - top)
        parts[name] = (img, cx - ox, bottom - oy)
    cx0, b0, Hh = base
    at = (cx0, b0 - Hh * 0.45)
    out = os.path.join(ROOT, 'rigs', nid); os.makedirs(out, exist_ok=True)
    AW = 256
    while True:
        x = y = shelf = 0; place = {}
        for nme in sorted(parts, key=lambda q: -parts[q][0].size[1]):
            w, h = parts[nme][0].size
            if x + w + 2 > AW: x, y, shelf = 0, y + shelf + 2, 0
            place[nme] = (x, y); x += w + 2; shelf = max(shelf, h)
        if y + shelf <= AW: break
        AW *= 2
    atlas = Image.new('RGBA', (AW, AW)); fr = {}
    for nme, (img, fx, fb) in parts.items():
        px, py = fx, fb - (b0 - at[1])
        ax, ay = place[nme]; atlas.paste(img, (ax, ay)); w, h = img.size
        fr[nme] = {'frame': {'x': ax, 'y': ay, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                   'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h},
                   'pivot': {'x': round(px / w, 4), 'y': round(py / h, 4)}}
    atlas.save(os.path.join(out, 'atlas.png'))
    json.dump({'frames': fr, 'meta': {'image': 'atlas.png', 'size': {'w': AW, 'h': AW}, 'scale': 1}}, open(os.path.join(out, 'atlas.json'), 'w'), indent=1)
    pt = lambda p: [round(float(v), 2) for v in p]
    rig = {'id': nid, 'name': spec['name'], 'atlas': 'atlas.png', 'frames': 'atlas.json', 'height': Hh,
           'bones': {'root': {'at': pt((cx0, b0))}, 'body': {'parent': 'root', 'at': pt(at), 'tip': pt((cx0, b0 - Hh + 8)), 'kind': 'move'}},
           'parts': [{'name': 'body', 'bone': 'body'}], 'swaps': {'body': [q for q in parts if q != 'body']}}
    json.dump(rig, open(os.path.join(out, 'rig.json'), 'w'), indent=1)
    W = sum(p[0].size[0] + 8 for p in parts.values()) + 8
    check = Image.new('RGBA', (W, Hh + 60), (236, 240, 232, 255)); x = 8
    for nme, (img, fx, fb) in parts.items():
        check.alpha_composite(img, (x, int(Hh + 40 - fb))); x += img.size[0] + 8
    check.save(os.path.join(out, 'rest.png'))
    return rig


def clips(nid):
    def k(ms, pic=None, y=0):
        p = {'a': {}, 'x': {'body': [0, y]}}
        if pic: p['swap'] = {'body': pic}
        return {'ms': ms, 'ease': 'hold', 'pose': p}
    return {'asset': nid, 'version': 1, 'clips': {
        'idle': {'loop': True, 'keys': [k(1800), k(1400, 'body_arms_crossed'), k(1600), k(1000, 'body_look')]},
        'talk': {'loop': True, 'keys': [k(700, 'body_point'), k(350), k(650, 'body_wave'), k(500), k(800, 'body_think'), k(400)]}}}


if __name__ == '__main__':
    for nid in sys.argv[1:] or NPCS:
        rig = build(nid, NPCS[nid])
        f = os.path.join(ROOT, 'animations', nid + '.json')
        tracked = os.system('git -C "%s" ls-files --error-unmatch "%s" >/dev/null 2>&1' % (ROOT, f)) == 0
        if not tracked:
            with open(f, 'w') as fh: fh.write(json.dumps(clips(nid), indent=1) + '\n')
        print(nid, 'height', rig['height'], 'pictures', len(rig['swaps']['body']) + 1)
