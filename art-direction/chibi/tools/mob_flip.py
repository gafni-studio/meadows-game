#!/usr/bin/env python3
"""Flip-book mob rigs (Dec 2026) for every chibi mob sheet that has no rig yet.

Same rig format as rigs/mob_cut.py (a movable "body" bone that swaps between
whole-frame pictures, like the Crow's fly frames), but every drawn frame of the
sheet becomes a picture, so idle, move, attack, hit and death play the sheet's
own keyframes:
  body (= idle 1), body_idle_2, body_idle_3, body_move_1..4,
  body_windup, body_strike, body_recover, body_hurt, body_knock, body_dead
Pictures are lined up on one ground line and on the creature's core (thin
motion lines and projectiles don't shift it). Then base clips idle / move /
attack (with the "hit" event) / hit / death are written to
animations/<id>.json - only while that file is new (never once it is committed).

Run: python3 art-direction/chibi/tools/mob_flip.py [id ...]   (numpy, scipy, Pillow)
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'rigs'))
import mob_cut as mc  # noqa: E402  (load, frames, rgba, soften, trim)

# id -> sheet, float (bobs in the air), move frame ms
MOBS = {
    'burrow_mole': ('burrow-mole', False, 150), 'bank_cracker': ('bank-cracker', False, 160),
    'earth_sprite': ('earth-sprite', False, 150), 'ember_beetle': ('ember-beetle', False, 120),
    'cinderback': ('cinderback', False, 130), 'frost_moth': ('frost-moth', True, 110),
    'spark_bug': ('spark-bug', True, 100), 'shrine_wisp': ('shrine-wisp', True, 140),
    'dusk_wisp': ('dusk-wisp', True, 140), 'wisp': ('wisp', True, 140),
    'old_stump': ('old-stump', False, 180), 'night_stump': ('night-stump', False, 180),
    'thornling': ('thornling', False, 130), 'moss_lurker': ('moss-lurker', False, 180),
    'mire_toad': ('mire-toad', False, 150), 'hollow_stag': ('hollow-stag', False, 150),
}
PEEL = {'dusk_wisp': 10}
NAMES = lambda n_attack: {
    (0, 0): 'body', (0, 1): 'body_idle_2', (0, 2): 'body_idle_3',
    (1, 0): 'body_move_1', (1, 1): 'body_move_2', (1, 2): 'body_move_3', (1, 3): 'body_move_4',
    (2, 0): 'body_windup', (2, 1): 'body_strike', (2, n_attack - 1): 'body_recover',
    (3, 0): 'body_hurt', (3, 1): 'body_knock', (3, 2): 'body_dead'}


def core(mask):
    """Centre x and bottom y of the creature without thin effects."""
    op = nd.binary_opening(mask, iterations=5)
    if op.sum() < 500: op = mask
    lab, n = nd.label(op)
    if n > 1:
        sizes = nd.sum(op, lab, range(1, n + 1)); op = lab == int(np.argmax(sizes)) + 1
    ys, xs = np.where(op)
    return float(xs.mean()), int(ys.max())


def build(mid, sheet):
    src, raw, fg = mc.load(sheet)
    figs = mc.frames(raw)
    n_att = sum(1 for k in figs if k[0] == 2)
    names = NAMES(n_att)
    parts = {}
    base_cx = base_bottom = None
    for rc in [(0, 0)] + [k for k in names if k != (0, 0)]:
        mask, bb = figs[rc]
        a = mc.rgba(src, mask & fg, bb)
        if mid in PEEL:   # a soft pale glow drawn round the outline reads as a halo in game: peel it off
            m = a[..., 3] > 0
            lum = a[..., :3].astype(int).mean(2)
            for _ in range(PEEL[mid]):
                edge = m & ~nd.binary_erosion(m)
                cut = edge & (lum > 135)
                if not cut.any(): break
                m &= ~cut
            a[~m] = 0
        img, (ox, oy) = mc.trim(mc.soften(a))
        cx, bottom = core(a[..., 3] > 0)
        if rc == (0, 0):
            base_cx, base_bottom = cx, bottom
            top = int(np.where((a[..., 3] > 0).any(1))[0].min())
            H = bottom - top
            pivot_rest = (cx, bottom - H * 0.45)    # body bone: a bit below the middle
        # this picture's pivot: the same place relative to its core and ground
        px = pivot_rest[0] - base_cx + cx - ox
        py = pivot_rest[1] - base_bottom + bottom - oy
        parts[names[rc]] = (img, (px, py))
    root = (pivot_rest[0], base_bottom)
    out = os.path.join(ROOT, 'rigs', mid)
    os.makedirs(out, exist_ok=True)
    AW = 256
    while True:
        x = y = shelf = 0; place = {}
        for n in sorted(parts, key=lambda q: -parts[q][0].size[1]):
            w, h = parts[n][0].size
            if x + w + 2 > AW: x, y, shelf = 0, y + shelf + 2, 0
            place[n] = (x, y); x += w + 2; shelf = max(shelf, h)
        if y + shelf <= AW: break
        AW *= 2
    atlas = Image.new('RGBA', (AW, AW)); fr = {}
    for n, (img, (px, py)) in parts.items():
        ax, ay = place[n]; atlas.paste(img, (ax, ay)); w, h = img.size
        fr[n] = {'frame': {'x': ax, 'y': ay, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                 'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h},
                 'pivot': {'x': round(px / w, 4), 'y': round(py / h, 4)}}
    atlas.save(os.path.join(out, 'atlas.png'))
    json.dump({'frames': fr, 'meta': {'image': 'atlas.png', 'size': {'w': AW, 'h': AW}, 'scale': 1}},
              open(os.path.join(out, 'atlas.json'), 'w'), indent=1)
    pt = lambda p: [round(float(v), 2) for v in p]
    rig = {'id': mid, 'name': mid.replace('_', ' ').title(), 'atlas': 'atlas.png', 'frames': 'atlas.json', 'height': H,
           'bones': {'root': {'at': pt(root)},
                     'body': {'parent': 'root', 'at': pt(pivot_rest), 'tip': pt((pivot_rest[0], base_bottom - H + 8)), 'kind': 'move'}},
           'parts': [{'name': 'body', 'bone': 'body'}],
           'swaps': {'body': [n for n in parts if n != 'body']}}
    json.dump(rig, open(os.path.join(out, 'rig.json'), 'w'), indent=1)
    # rest check: every picture on one ground line
    W = sum(p[0].size[0] + 8 for p in parts.values()) + 8
    Hc = max(p[0].size[1] for p in parts.values()) + 40
    check = Image.new('RGBA', (W, Hc), (236, 240, 232, 255)); x = 8
    for n, (img, (px, py)) in parts.items():
        check.alpha_composite(img, (x, int(round(Hc - 10 - (base_bottom - pivot_rest[1]) - py)))); x += img.size[0] + 8
    check.save(os.path.join(out, 'rest.png'))
    return rig


def clips(mid, H, fly, mv):
    s = H / 140.0
    def k(ms, pic=None, x=0, y=0, a=0, ease='hold', event=None):
        pose = {'a': {'body': a}, 'x': {'body': [round(x * s, 1), round(y * s, 1)]}}
        if pic: pose['swap'] = {'body': pic}
        d = {'ms': ms, 'ease': ease, 'pose': pose}
        if event: d['event'] = event
        return d
    b = -3 if fly else 0
    idle = [k(520, None, 0, 0), k(520, 'body_idle_2', 0, b), k(520, 'body_idle_3', 0, 0), k(520, 'body_idle_2', 0, b)]
    if mid == 'mire_toad':   # idle 3 is a blink
        idle = [k(900, None), k(700, 'body_idle_2'), k(140, 'body_idle_3'), k(700, 'body_idle_2')]
    if mid == 'moss_lurker':  # idle 1 is the sleeping mound; it only breathes
        idle = [k(1400, None, 0, 0, 0, 'smooth'), k(1400, None, 0, 1.5, 0, 'smooth')]
    move = [k(mv, 'body_move_%d' % i, 0, (-4 if fly and i % 2 else (-2 if i % 2 else 0))) for i in (1, 2, 3, 4)]
    attack = [k(200, None), k(240, 'body_windup', -6, 0, -3), k(260, 'body_strike', 10, 0, 0, 'hold', 'hit'),
              k(240, 'body_recover', 3, 0), k(1, None)]
    hit = [k(260, 'body_hurt', -10, 0, -4), k(160, 'body_hurt', -4, 0), k(1, None)]
    death = [k(220, 'body_hurt', -10, 0, -4), k(300, 'body_knock', -16, -2 if fly else 0), k(500, 'body_dead', -20, 0), k(1, 'body_dead', -20, 0)]
    return {'asset': mid, 'version': 1, 'clips': {
        'idle': {'loop': True, 'keys': idle}, 'move': {'loop': True, 'keys': move},
        'attack': {'loop': False, 'keys': attack}, 'hit': {'loop': False, 'keys': hit},
        'death': {'loop': False, 'keys': death}}}


if __name__ == '__main__':
    for mid in sys.argv[1:] or MOBS:
        sheet, fly, mv = MOBS[mid]
        rig = build(mid, sheet)
        f = os.path.join(ROOT, 'animations', mid + '.json')
        tracked = os.system('git -C "%s" ls-files --error-unmatch "%s" >/dev/null 2>&1' % (ROOT, f)) == 0
        if not tracked:   # never touch a committed animation file
            with open(f, 'w') as fh: fh.write(json.dumps(clips(mid, rig['height'], fly, mv), indent=1) + '\n')
        print(mid, 'height', rig['height'], 'pictures', len(rig['swaps']['body']) + 1)
