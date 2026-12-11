#!/usr/bin/env python3
"""Hero starter set + scarf-free necklines (Dec 2026).

The orange neck scarf is now the STARTER head-slot item ("Bandana").  It is made of the rig parts scarf + scarf_tail
AND a copy baked into every vest frame (the cowl in the top 50 px of the vest).  To show a hero WITHOUT the scarf
(any other head item, or no head item) this tool adds:

  * scarf_none, scarf_tail_none   2x2 transparent swap frames (the renderer and the game skip them)
  * <vest frame>_noscarf          one scarf-free vest per existing vest frame: the cowl is removed and a shoulder
                                  yoke + neckline is painted in the set's own material (same size + pivot as the source)
      vest_starter_vest_noscarf   = the base look (white shirt collar, brown vest), no scarf
      vest_leather_vest_noscarf, vest_hide_vest_noscarf, vest_cloth_tunic_noscarf, vest_linen_vest_noscarf,
      vest_trail_vest_noscarf

The yoke is drawn INSIDE the old scarf footprint, so showing the scarf parts on top of a _noscarf vest looks exactly
like the old baked-scarf vest.  Existing frames are never touched.

Run:  python3 art-direction/chibi/tools/hero_starter.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import RIG, PREV, crop, lum
import hero_sets_v2 as S
from hero_sets_v2 import Cv, R, comp, curve, ramp_of, skin_ramp

OWNED_SUFFIX = '_noscarf'
FUR_R = ramp_of([(0, (176, 148, 112)), (.45, (222, 204, 172)), (.8, (240, 228, 202)), (1, (250, 242, 224))])
LEATHER_R = ramp_of([(0, (84, 46, 28)), (.25, (120, 70, 38)), (.5, (162, 104, 54)), (.75, (196, 140, 80)), (1, (226, 176, 108))])
PELT_R = ramp_of([(0, (92, 40, 26)), (.25, (130, 62, 36)), (.5, (166, 88, 50)), (.75, (196, 118, 70)), (1, (220, 150, 96))])
BROWN_R = ramp_of([(0, (40, 26, 18)), (.35, (74, 48, 30)), (.65, (110, 72, 42)), (1, (146, 100, 62))])
BASE_INK = np.array([40, 24, 16.])

# (source frame, output frame, style, left pad of the source frame)
VESTS = [
    ('vest',              'vest_starter_vest_noscarf', 'base',    0),
    ('vest_leather_vest', 'vest_leather_vest_noscarf', 'leather', 0),
    ('vest_hide_vest',    'vest_hide_vest_noscarf',    'hide',    0),
    ('vest_cloth_tunic',  'vest_cloth_tunic_noscarf',  'cloth',   5),
    ('vest_linen_vest',   'vest_linen_vest_noscarf',   'linen',   10),
    ('vest_trail_vest',   'vest_trail_vest_noscarf',   'trail',   26),
]

def orange_mask(arr):
    rgb = arr[..., :3].astype(int); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (arr[..., 3] > 128) & (r > 150) & (g < 150) & (b < 90) & (r - b > 90)

def scarf_footprint(arr):
    o = orange_mask(arr)
    ys = np.mgrid[0:o.shape[0], 0:o.shape[1]][0]
    o &= ys < 56
    f = nd.binary_fill_holes(nd.binary_closing(o, iterations=2))
    return f

def yoke_shape(cv, off):
    """the shoulder yoke in base-vest coordinates: narrow at the neck, full width at the chest"""
    pts = [(34, 3), (74, 3), (82, 12), (92, 24), (98, 40), (98, 58), (54, 62), (10, 58), (10, 40), (14, 24), (26, 12)]
    return cv.cpoly(pts, 8)


def stitches(cv, pts, mask, period=5.0, rgb=(240, 214, 154), a=.9):
    pts = curve(pts, 8); out = np.zeros(cv.size[::-1])
    acc = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0); acc += d
        if int(acc / period) != int((acc - d) / period) and (int(acc / period) % 2 == 0):
            out = np.maximum(out, cv.disc((x0 + x1) / 2, (y0 + y1) / 2, 1.0))
    cv.tone(out * mask, rgb, a)

def fur_edge(cv, pts, w, mask_clip, seed=3):
    """a tufted pale fur strip along a curve"""
    c = curve(pts, 10); m = np.zeros(cv.size[::-1])
    rng = np.random.default_rng(seed)
    base = cv.stroke(pts, w)
    for (x, y) in c[::2]:
        m = np.maximum(m, cv.disc(x + rng.uniform(-.4, .4), y + rng.uniform(-.5, .5), w * .5 + rng.uniform(.2, .9)))
    m = np.maximum(m, base)
    return np.clip(m, 0, 1) * mask_clip

def paint_neck(cv, style, Y, Ym):
    SK = skin_ramp()
    skink = np.array([96, 56, 36.])
    if style in ('base', 'leather', 'hide'):
        if style == 'base':
            cv.paint(Y, R['cream'], t0=.58, bev=.26, depth=9, sigma=2.5, inkw=2.0, seed=101, noise=.006, ink=np.array([70, 50, 36.]))
        elif style == 'leather':
            cv.paint(Y, LEATHER_R, t0=.5, bev=.26, depth=9, sigma=2.5, inkw=2.0, seed=101, noise=.01, ink=np.array([44, 24, 12.]))
        else:
            cv.paint(Y, PELT_R, t0=.5, bev=.26, depth=9, sigma=2.5, inkw=2.0, seed=101, noise=.02, ink=np.array([50, 24, 16.]))
        vee = cv.cpoly([(40, 3), (70, 3), (68, 20), (60, 44), (54, 47), (47, 44), (40, 22)], 6) * Ym
        cv.paint(vee, SK, t0=.42, bev=.2, depth=5, sigma=1.5, inkw=1.6, seed=102, noise=.004, ink=skink)
        if style == 'base':
            for pts in ([(41, 5), (40, 21), (47, 40), (53, 46)], [(69, 5), (68, 19), (61, 38), (56, 46)]):
                cv.paint(cv.stroke(pts, 4.4) * Ym, R['cream'], t0=.68, bev=.2, depth=3, sigma=1, inkw=1.5, seed=103, noise=.004, ink=np.array([70, 50, 36.]))
        elif style == 'leather':
            # tan leather collar flaps with stitching, cream shirt peeking inside
            for pts in ([(41, 5), (40, 21), (47, 40), (53, 46)], [(69, 5), (68, 19), (61, 38), (56, 46)]):
                cv.paint(cv.stroke([(p[0] + (2 if p[0] < 55 else -2), p[1]) for p in pts], 3.0) * Ym, R['cream'], t0=.6, inkw=1.2, depth=2, sigma=.8, noise=.004, ink=np.array([70, 50, 36.]))
                cv.paint(cv.stroke(pts, 4.6) * Ym, LEATHER_R, t0=.66, bev=.2, depth=3, sigma=1, inkw=1.5, seed=103, noise=.006, ink=np.array([44, 24, 12.]))
            stitches(cv, [(24, 34), (36, 30), (48, 36)], Ym); stitches(cv, [(86, 36), (78, 30), (66, 36)], Ym)
        else:
            for pts in ([(41, 5), (40, 21), (47, 40), (53, 46)], [(69, 5), (68, 19), (61, 38), (56, 46)]):
                m = fur_edge(cv, pts, 5.2, Ym, seed=7)
                cv.paint(m, FUR_R, t0=.6, bev=.3, depth=3, sigma=1, inkw=1.3, seed=104, noise=.02, ink=np.array([120, 92, 62.]))
        for pts in ([(26, 20), (22, 38)], [(84, 22), (86, 40)]):
            cv.line(pts, 1.1, .3, rgb=(150, 120, 100), clip=Ym)
    elif style == 'cloth':
        cv.paint(Y, R['tunic'], t0=.55, bev=.28, depth=10, sigma=2.8, inkw=2.1, seed=111, noise=.008, ink=np.array([66, 44, 26.]))
        u = cv.cpoly([(41, 3), (69, 3), (68, 14), (62, 24), (54, 27), (46, 24), (40, 14)], 6) * Ym
        cv.paint(u, SK, t0=.42, bev=.2, depth=4, sigma=1.3, inkw=1.6, seed=112, noise=.004, ink=skink)
        hem = cv.stroke([(40, 6), (40, 16), (46, 25), (54, 28), (62, 25), (68, 16), (68, 6)], 3.6) * Ym
        cv.paint(hem, R['tunic'], t0=.7, bev=.2, depth=2.5, sigma=1, inkw=1.3, seed=113, noise=.004, ink=np.array([66, 44, 26.]))
        # rope lacing at the throat
        for (x, y) in ((50, 31), (58, 31), (50, 38), (58, 38)):
            cv.tone(cv.disc(x, y, 1.1), (96, 66, 40), .9)
        cv.paint(cv.stroke([(50, 31), (58, 38)], 1.6) * Ym, R['rope'], t0=.6, inkw=.6, depth=1, sigma=.5)
        cv.paint(cv.stroke([(58, 31), (50, 38)], 1.6) * Ym, R['rope'], t0=.6, inkw=.6, depth=1, sigma=.5)
        for pts in ([(26, 24), (22, 40)], [(84, 26), (86, 42)]):
            cv.line(pts, 1.1, .35, clip=Ym)
    elif style == 'linen':
        cv.paint(Y, R['cream'], t0=.6, bev=.26, depth=10, sigma=2.8, inkw=2.1, seed=121, noise=.006, ink=np.array([92, 70, 50.]))
        vee = cv.cpoly([(41, 3), (69, 3), (66, 16), (59, 38), (55, 42), (51, 38), (43, 18)], 6) * Ym
        cv.paint(vee, SK, t0=.42, bev=.2, depth=4, sigma=1.3, inkw=1.6, seed=122, noise=.004, ink=skink)
        for pts in ([(41, 4), (43, 18), (51, 38), (55, 43)], [(69, 4), (66, 16), (59, 38), (55, 43)]):
            cv.paint(cv.stroke(pts, 4.0) * Ym, R['blue'], t0=.52, bev=.22, depth=2.5, sigma=1, inkw=1.3, seed=123, noise=.004, ink=np.array([34, 56, 92.]))
        cv.tone(cv.stroke([(44, 8), (47, 24)], 1.0) * Ym * 0, (255, 255, 255), 0)
        for pts in ([(26, 22), (22, 40)], [(84, 24), (86, 42)]):
            cv.line(pts, 1.1, .3, rgb=(170, 150, 120), clip=Ym)
    else:  # trail
        cv.paint(Y, R['moss'], t0=.5, bev=.28, depth=10, sigma=2.8, inkw=2.1, seed=131, noise=.008, ink=np.array([22, 26, 16.]))
        vee = cv.cpoly([(42, 3), (68, 3), (66, 16), (60, 36), (55, 40), (50, 36), (44, 16)], 6) * Ym
        cv.paint(vee, SK, t0=.38, bev=.2, depth=4, sigma=1.3, inkw=1.6, seed=132, noise=.004, ink=skink)
        # standing collar: two peaked flaps
        for pts in ([(40, 2), (40, 12), (44, 22), (50, 36)], [(70, 2), (68, 12), (65, 20), (60, 34)]):
            cv.paint(cv.stroke(pts, 6.4) * Ym, R['moss'], t0=.68, bev=.28, depth=3.5, sigma=1.2, inkw=1.6, seed=133, noise=.006, ink=np.array([22, 26, 16.]))
        cv.paint(cv.ell(55, 40, 3.4, 3.0), lambda t: S.BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=1.0, depth=2, sigma=.6)
        for pts in ([(26, 22), (22, 40)], [(84, 24), (86, 42)]):
            cv.line(pts, 1.1, .45, clip=Ym)

def make_noscarf(src_arr, style, off):
    arr = src_arr.copy()
    cv = Cv(arr, (0, 0, 0, 0), BASE_INK)
    cv.l = off; cv.xs = cv.xs - off         # drawing coordinates are base-vest coordinates
    F = scarf_footprint(arr)
    Fd = nd.binary_dilation(F, iterations=4)
    # remove the cowl from the vest (alpha off), keep everything else
    cv.out[Fd, 3] = 0
    xs, ys = cv.xs, cv.ys
    cv.out[(cv.ys < 60) & (cv.out[..., 3] < 140), 3] = 0     # faint scarf fringe
    cv.out[cv.ys < 26, 3] = 0                                # any trim above the shoulders
    Y = yoke_shape(cv, off) * (nd.binary_dilation(F, iterations=5))
    Y = nd.gaussian_filter(nd.binary_opening(Y > .5, iterations=2).astype(float), 1.4)
    Ym = Y > .5
    paint_neck(cv, style, Y, Ym)
    # drop stray ink specks left outside the yoke
    lab, n = nd.label(cv.out[..., 3] > 0)
    sizes = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
    for i, sz in enumerate(sizes):
        if sz < 120: cv.out[lab == i + 1, 3] = 0
    cv.out[cv.out[..., 3] > 0, 3] = np.maximum(cv.out[cv.out[..., 3] > 0, 3], 0)
    return cv

def load():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    return atlas, af

def build_vests(only=None):
    atlas, af = load(); F = {}
    for src, out, style, off in VESTS:
        if only and style not in only: continue
        arr = np.array(crop(atlas, af, src)).astype(float)
        F[out] = (make_noscarf(arr, style, off), src)
    return F

def inject(r, F):
    """put new frames in a render_clip.Rig without touching the atlas file"""
    for n, (cv, base) in F.items():
        r.cache[n] = cv.image()
        r.frames[n] = {'frame': {'w': cv.W, 'h': cv.H}, 'pivot': r.frames[base]['pivot']}



# ================================================================= pack + rig + preview
BLANKS = ('scarf_none', 'scarf_tail_none')

def pack(F, owned, blanks=(), side=False):
    """Append F (name -> (Cv, source frame)) to the hero atlas. Frames named in 'owned' are removed first (idempotent
    re-runs); nothing else is touched.  Default: below every other frame.
    side=True: into a SECOND COLUMN to the right of the original 512 px wide atlas (x >= 512, the atlas becomes 1024 px wide), so the
    atlas stays under 4096 px tall (the old way grew it to 5056 px, over the WebGL max texture size of many phones)."""
    atlas, af = load()
    for n in owned:
        if n in af['frames']:
            f = af['frames'][n]['frame']
            atlas.paste(Image.new('RGBA', (f['w'], f['h'])), (f['x'], f['y']))
    keep = {n: v for n, v in af['frames'].items() if n not in owned}
    items = [(n, cv.W, cv.H, cv.image(), cv.pivot_same(af['frames'][b]) if hasattr(cv, 'pivot_same') else af['frames'][b]['pivot'], None) for n, (cv, b) in F.items()]
    items += [(n, 2, 2, Image.new('RGBA', (2, 2)), {'x': 0, 'y': 0}, None) for n in blanks]
    COL = 512
    if side:
        left = [v for v in keep.values() if v['frame']['x'] < COL]
        right = [v for v in keep.values() if v['frame']['x'] >= COL]
        x_lo, x_hi = COL, COL * 2
        y0 = max([v['frame']['y'] + v['frame']['h'] for v in right] + [0]) + (6 if right else 0)
    else:
        x_lo, x_hi = 0, atlas.width
        y0 = max(v['frame']['y'] + v['frame']['h'] for v in keep.values()) + 6
    x, y, rowh = x_lo, y0, 0
    pos = {}
    for n, w_, h_, im, pv, _ in items:
        if x + w_ > x_hi: x, y, rowh = x_lo, y + rowh + 6, 0
        pos[n] = (x, y); x += w_ + 6; rowh = max(rowh, h_)
    keep_bottom = max(v['frame']['y'] + v['frame']['h'] for v in keep.values())
    need = max(y + rowh + 4, keep_bottom + 4)
    W_ = max(atlas.width, x_hi)
    big = Image.new('RGBA', (W_, need))
    big.paste(atlas.crop((0, 0, atlas.width, min(atlas.height, need))), (0, 0)); atlas = big
    frames = dict(keep)
    for n, w_, h_, im, pv, _ in items:
        x, y = pos[n]
        atlas.paste(Image.new('RGBA', (w_, h_)), (x, y)); atlas.alpha_composite(im, (x, y))
        frames[n] = {'frame': {'x': x, 'y': y, 'w': w_, 'h': h_}, 'rotated': False, 'trimmed': False,
                     'spriteSourceSize': {'x': 0, 'y': 0, 'w': w_, 'h': h_}, 'sourceSize': {'w': w_, 'h': h_}, 'pivot': pv}
    order = list(af['frames'].keys()) + [n for n in frames if n not in af['frames']]
    af['frames'] = {n: frames[n] for n in order if n in frames}
    af['meta']['size'] = {'w': atlas.width, 'h': atlas.height}
    atlas.save(os.path.join(RIG, 'atlas.png'))
    json.dump(af, open(os.path.join(RIG, 'atlas.json'), 'w'), indent=1)

def add_swaps(adds):
    """adds: part -> [frame names]; appended to rig.json 'swaps' (existing names stay where they are)"""
    p = os.path.join(RIG, 'rig.json')
    rig = json.load(open(p)); sw = rig.setdefault('swaps', {})
    for part, names in adds.items():
        cur = sw.setdefault(part, [])
        for n in names:
            if n not in cur: cur.append(n)
    json.dump(rig, open(p, 'w'), indent=1)

def same_pivot(F):
    """frames here keep the size and pivot of their source frame"""
    atlas, af = load()
    for n, (cv, b) in F.items():
        assert (cv.W, cv.H) == (af['frames'][b]['frame']['w'], af['frames'][b]['frame']['h']), n
    return F

def run():
    F = same_pivot(build_vests())
    # same-size frames: reuse the source pivot
    for n, (cv, b) in F.items(): cv.pivot_same = lambda src: src['pivot']
    pack(F, set(F) | set(BLANKS), BLANKS)
    add_swaps({'vest': list(F), 'scarf': ['scarf_none'], 'scarf_tail': ['scarf_tail_none']})
    return F

if __name__ == '__main__' and '--test' not in sys.argv:
    F = run(); print('frames', len(F), '+ 2 blanks')


if __name__ == '__main__' and '--test' in sys.argv:
    import render_clip as rc
    F = build_vests(only=set(sys.argv[sys.argv.index('--test') + 1:]) or None)
    r = rc.Rig('hero'); inject(r, F)
    blank = Image.new('RGBA', (2, 2))
    for n in ('scarf_none', 'scarf_tail_none'): r.cache[n] = blank; r.frames[n] = {'frame': {'w': 2, 'h': 2}, 'pivot': {'x': 0, 'y': 0}}
    pose = rc.sample(r.clips['idle_1'], 0)
    bg = (206, 228, 190, 255); tiles = []
    for n in F:
        p = json.loads(json.dumps(pose)); p['swap'] = {'vest': n, 'scarf': 'scarf_none', 'scarf_tail': 'scarf_tail_none'}
        im = rc.tile(r, p, 620, (600, 700), (300, 640), bg).crop((110, 150, 490, 460)); tiles.append(im)
        print(n)
    sheet = Image.new('RGBA', (380 * len(tiles), 310)); [sheet.paste(t, (i * 380, 0)) for i, t in enumerate(tiles)]
    sheet.convert('RGB').save('/workspace/meadows-sets-scratch/neck_test.png')
