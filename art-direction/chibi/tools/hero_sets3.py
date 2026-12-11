#!/usr/bin/env python3
"""Hero Cloth, Linen and Trail armor sets (Dec 2026): rig part swaps for the chibi hero, built like hero_leather.py / hero_hide.py.

One swap per item, every frame the SAME size and pivot as the base part it replaces. Base parts, Leather/Hide frames,
other frames and clips are never touched: only new atlas frames + new names in rig.json 'swaps' are added, packed below
every existing frame.  Swap names follow the ITEM names in data/gear.json  (<part>_<set>_<item>):

  set     cap        body            legs         feet                     hands
  cloth   cloth_cap  cloth_tunic     cloth_pants  cloth_shoes              cloth_gloves
  linen   linen_cap  linen_vest      linen_pants  linen_boots (sandals)    linen_gloves (fingerless)
  trail   trail_cap  trail_vest      trail_pants  trail_boots              trail_gloves

  head            head_<set>_<cap>  (+ _blink, _hurt)
  vest            vest_<set>_<tunic|vest>
  thigh_f/_b      thigh_f_<set>_pants,  thigh_b_<set>_pants
  shin_f/_b       shin_f_<set>_pants, shin_f_<set>_<shoes|boots>, shin_f_<set>_pants_<shoes|boots>   (+ _b)
  forearm_f/_b    forearm_f_<set>_gloves, forearm_b_<set>_gloves

Run (idempotent for new names):  python3 art-direction/chibi/tools/hero_sets3.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
import hero_leather as L
from hero_leather import ROOT, RIG, PREV, crop, volume, smooth, lum, draw_ss, over, SHIN_SPLIT
import hero_hide as H

def ramp_of(stops):
    def f(t):
        t = np.clip(t, 0, 1)
        out = np.zeros(t.shape + (3,))
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            m = (t >= t0) & (t <= t1)
            u = ((t - t0) / (t1 - t0))[..., None]
            out = np.where(m[..., None], np.array(c0) + (np.array(c1) - np.array(c0)) * u, out)
        return out
    return f

class Set:
    def __init__(s, key, cap, body, feet, ramp, ink, **kw):
        s.key, s.cap, s.body, s.feet = key, cap, body, feet
        s.ramp = ramp_of(ramp); s.ink = np.array(ink, float)
        s.__dict__.update(kw)

ARM = 90          # unused spacer

CLOTH = Set('cloth', 'cap', 'tunic', 'shoes',
            [(0.00, (106, 82, 50)), (0.25, (152, 120, 74)), (0.50, (188, 154, 100)), (0.75, (214, 184, 128)), (1.00, (234, 210, 156))],
            (96, 74, 48), seam=(124, 100, 68), tone=(222, 198, 150))
LINEN = Set('linen', 'cap', 'vest', 'boots',
            [(0.00, (116, 118, 134)), (0.25, (170, 168, 172)), (0.50, (226, 220, 204)), (0.75, (242, 237, 222)), (1.00, (254, 251, 240))],
            (112, 98, 84), seam=(172, 166, 160), tone=(236, 228, 206))
TRAIL = Set('trail', 'cap', 'vest', 'boots',
            [(0.00, (34, 52, 28)), (0.25, (58, 82, 38)), (0.50, (92, 118, 54)), (0.75, (128, 152, 76)), (1.00, (164, 184, 104))],
            (26, 38, 20), seam=(40, 58, 28), tone=(100, 124, 58))
SETS = [CLOTH, LINEN, TRAIL]
BRASS = np.array([214, 172, 84], float)
STRAP = np.array([142, 98, 58], float)      # brown leather / sash / cork

def fabric(S, src, region, darker=0.0, bevel=1.0, detail=0.8, tint_edge=2.3, seed=5, grain=0.018):
    a = src[..., 3] / 255.0; rgb = src[..., :3].astype(float); Lm = lum(rgb)
    A = a > 0.5
    D = nd.distance_transform_edt(A)
    w = smooth((D - (tint_edge - 0.6)) / 1.6) * region * smooth((Lm - 26) / 14)
    core = region & (D > tint_edge)
    vol = volume(core | (w > 0.5)) if core.any() else np.zeros_like(Lm)
    wm = nd.gaussian_filter(Lm * core, 5) / np.maximum(nd.gaussian_filter(core.astype(float), 5), 1e-3)
    det = np.clip((Lm - wm) / 55.0, -0.6, 0.6)
    t = 0.52 + 0.28 * bevel * vol + detail * 0.5 * det - darker
    rng = np.random.default_rng(seed); n = nd.gaussian_filter(rng.standard_normal(Lm.shape), 0.9)
    t = t + grain * n / (n.std() + 1e-6)
    col = S.ramp(t)
    # inside the region the set's own warm ink replaces the base's near-black outline
    inside = np.where(region[..., None], col * w[..., None] + S.ink * (1 - w[..., None]), rgb)
    return inside, w

def finish(S, out, src, alpha=None):
    res = np.zeros(src.shape, float)
    res[..., :3] = np.clip(out, 0, 255)
    res[..., 3] = src[..., 3] if alpha is None else alpha
    m = res[..., 3] < 1
    res[m, :3] = S.ink
    return Image.fromarray(res.astype(np.uint8), 'RGBA')

def blend(out, rgb, amt):
    a = np.clip(amt, 0, 1)[..., None]
    return out * (1 - a) + np.array(rgb, float) * a

def ink_line(out, mask, S, amt=0.9):
    return blend(out, S.ink, mask * amt)

def poly(size, pts, ss=4):
    def f(d, k): d.polygon([(x * k, y * k) for x, y in pts], fill=(255, 255, 255, 255))
    return draw_ss(size, f, ss)[..., 3] / 255.0

def stroke(size, pts, width, ss=4, closed=False):
    def f(d, k): d.line([(x * k, y * k) for x, y in pts], fill=(255, 255, 255, 255), width=max(1, int(width * k)), joint='curve')
    return draw_ss(size, f, ss)[..., 3] / 255.0

def disc(size, x, y, r, ss=4):
    def f(d, k): d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=(255, 255, 255, 255))
    return draw_ss(size, f, ss)[..., 3] / 255.0

def colour_mask(out, m, rgb, outline_ink=None, outline=1.0):
    """paint soft mask m with flat colour rgb; optional thin ink ring"""
    if outline_ink is not None:
        ring = np.clip(nd.gaussian_filter(m, outline * 0.7) , 0, 1)
        ring = np.clip(ring - m * 0.0, 0, 1) * (1 - m) * 0 + np.clip(nd.maximum_filter(m, size=int(2 * outline + 1)) - m, 0, 1)
        out = blend(out, outline_ink, ring * 0.95)
    return blend(out, rgb, m)

def grid(shape):
    h, w = shape
    return np.mgrid[0:h, 0:w]

# ================= vest / tunic =================
def vest_masks(src):
    rgb = src[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h, w_ = src.shape[:2]
    ys, xs = grid((h, w_))
    orange = (r > 150) & (g < 140) & (b < 80) & (r - b > 110)
    cream = (r > 150) & (g > 130) & (b > 100) & ~orange
    shirt = cream & (xs > 44) & (xs < 76) & (ys > 44) & (ys < 100)
    belt = (xs > 44) & (xs < 76) & (ys >= 96) & (ys < 118)
    A = src[..., 3] > 128
    return dict(orange=orange, cream=cream, shirt=shirt, belt=belt, A=A, xs=xs, ys=ys, h=h, w=w_)

def make_vest(S, src):
    m = vest_masks(src); xs, ys, A, h, w_ = m['xs'], m['ys'], m['A'], m['h'], m['w']
    size = (w_, h)
    body = A & ~m['orange'] & ~m['cream'] & ~m['belt']
    if S.key == 'cloth':
        # closed plain tunic: the shirt front is covered too, only the cream sleeve bit stays base
        reg = body | nd.binary_dilation(m['shirt'], iterations=1) | (m['belt'] & A)
        out, w = fabric(S, src, reg, detail=0.6, bevel=0.9)
        D = nd.distance_transform_edt(A)
        bm_ = m['belt'] & A & (D > 1.0)
        out[bm_] = S.ramp(np.full(ys.shape, 0.5) + 0.12 * (xs / 100.0 - 0.5))[bm_]
        # keyhole neck: a short slit with two tiny ties
        slit = stroke(size, [(60, 47), (60, 60)], 1.5) * (D > 2)
        out = blend(out, S.ink, slit * 0.85)
        for y in (50, 56):
            out = blend(out, (150, 122, 84), stroke(size, [(57, y), (63, y)], 1.0) * (D > 2) * 0.9)
        # soft hem folds + a plain rope tie at the waist (replaces the belt)
        rope = stroke(size, [(44, 102), (60, 104.5), (76, 102)], 3.0) * (D > 1.5) * m['belt']
        out = blend(out, S.ink, np.clip(nd.maximum_filter(rope, size=3), 0, 1) * 0.9 * (1 - rope))
        out = blend(out, (176, 146, 104), rope)
        # side-seam stitch (very light)
        for x in (36, 84):
            out = blend(out, S.seam, stroke(size, [(x, 62), (x - (2 if x < 60 else -2), 112)], 1.0) * (D > 3) * 0.55)
        # hem slits
        for x in (34, 86):
            out = blend(out, S.ink, stroke(size, [(x, 109), (x, 121)], 1.2) * (D > 1.0) * 0.8)
        return finish(S, out, src)
    if S.key == 'linen':
        # wrap robe: the front opens into an overlapping lapel, tied with a brown sash
        reg = body | (A & m['shirt']) | (A & m['belt'])
        out, w = fabric(S, src, reg, detail=0.6, bevel=0.9)
        D = nd.distance_transform_edt(A)
        bm_ = m['belt'] & A & (D > 1.0)
        out[bm_] = S.ramp(np.full(ys.shape, 0.5) + 0.12 * (xs / 100.0 - 0.5))[bm_]
        # inner lapel crossing from the left shoulder to the right waist, deeper shade underneath
        lap = poly(size, [(46, 46), (56, 46), (80, 98), (68, 98)]) * (D > 1.2)
        under = poly(size, [(56, 46), (76, 46), (82, 98), (80, 98)]) * (D > 1.2)
        out = blend(out, S.ramp(np.full(ys.shape, 0.2)), under * 0.55)
        out = blend(out, S.ink, np.clip(stroke(size, [(55, 46), (79, 97)], 1.5) , 0, 1) * (D > 1.5) * 0.9)
        # sash across the waist + knot with two tails
        band = poly(size, [(10, 98), (96, 98), (96, 106), (10, 106)]) * A * (D > 1.2)
        bsh = np.clip(volume(band > 0.5, depth=5, sigma=1.2), -1, 1)
        sash = S.ramp(np.full(ys.shape, 0.5))  # unused
        sc = np.array(STRAP)[None, None, :] * (1 + 0.22 * bsh[..., None])
        out = blend(out, S.ink, np.clip(nd.maximum_filter(band, size=3) - band, 0, 1) * 0.95)
        out = out * (1 - band[..., None]) + sc * band[..., None]
        for (pts) in ([(58, 106), (53, 122)], [(62, 106), (68, 122)]):
            tail = stroke(size, pts, 4.2) * A
            out = blend(out, S.ink, np.clip(nd.maximum_filter(tail, size=3) - tail, 0, 1) * 0.95)
            out = out * (1 - tail[..., None]) + (STRAP * 0.92) * tail[..., None]
        knot = disc(size, 62, 102, 5.0) * A
        out = blend(out, S.ink, np.clip(nd.maximum_filter(knot, size=3) - knot, 0, 1) * 0.95)
        out = out * (1 - knot[..., None]) + (STRAP * 1.08) * knot[..., None]
        # soft fold lines down the skirt
        for x in (38, 78):
            out = blend(out, S.seam, stroke(size, [(x, 110), (x + 1, 122)], 1.0) * (D > 2) * 0.7)
        return finish(S, out, src)
    # trail: olive vest with button front + two flap pockets
    reg = body | (A & m['shirt']) | (A & m['belt'])
    out, w = fabric(S, src, reg, detail=0.7, bevel=1.0)
    D = nd.distance_transform_edt(A)
    # darker collar-lining V at the top of the placket
    vee = poly(size, [(48, 46), (72, 46), (60, 62)]) * (D > 1.5)
    out = blend(out, S.ramp(np.full(ys.shape, 0.18)), vee * 0.9)
    out = blend(out, S.ink, np.clip(stroke(size, [(60, 62), (60, 108)], 1.3) * (D > 1.2), 0, 1) * 0.55)
    # buttons down the placket
    for y in (68, 79, 90, 101):
        b = disc(size, 60, y, 2.7)
        out = blend(out, S.ink, np.clip(nd.maximum_filter(b, size=3) - b, 0, 1) * 0.95)
        out = out * (1 - b[..., None]) + np.array([150, 108, 62]) * b[..., None]
        hl = disc(size, 59.2, y - 0.9, 0.9)
        out = blend(out, (214, 176, 118), hl * 0.8)
    # patch pockets with a flap, on both front panels (the left one is mostly hidden by the arm)
    for (x0, x1) in ((30, 47), (73, 90)):
        pk = poly(size, [(x0, 84), (x1, 84), (x1, 104), (x0, 104)]) * (D > 2.5)
        flap = poly(size, [(x0, 84), (x1, 84), (x1, 91), ((x0 + x1) / 2, 94), (x0, 91)]) * (D > 2.5)
        out = blend(out, S.ink, np.clip(nd.maximum_filter(pk, size=3) - pk, 0, 1) * 0.8)
        out = blend(out, S.ramp(np.full(ys.shape, 0.58)), pk * 0.5)
        out = blend(out, S.ramp(np.full(ys.shape, 0.66)), flap * 0.8)
        out = blend(out, S.ink, np.clip(nd.maximum_filter(flap, size=3) - flap, 0, 1) * pk * 0.85)
        out = blend(out, (150, 108, 62), disc(size, (x0 + x1) / 2, 90, 1.6) * (D > 2.5))
    # a thin dark belt keeps the base look of the hero's waist
    return finish(S, out, src)

# ================= legs =================
def make_thigh(S, src, back):
    A = src[..., 3] > 128; h, w_ = A.shape; size = (w_, h)
    out, w = fabric(S, src, A, darker=0.14 if back else 0.0, bevel=1.1, seed=4 if not back else 5)
    D = nd.distance_transform_edt(A)
    if S.key == 'cloth':
        out = blend(out, S.seam, stroke(size, [(w_ * 0.5, 2), (w_ * 0.5 + 1, h - 2)], 1.0) * (D > 2.5) * 0.35)
    elif S.key == 'linen':
        # light horizontal wrap folds
        for y in (18, 36, 54):
            out = blend(out, S.seam, stroke(size, [(5, y), (w_ - 5, y + 2)], 1.0) * (D > 2.5) * (0.5 if not back else 0.3))
    else:
        # cargo pocket with a flap + button on the visible side
        px0, px1 = 12, 36
        pk = poly(size, [(px0, 22), (px1, 22), (px1, 52), (px0, 52)]) * (D > 3)
        flap = poly(size, [(px0, 22), (px1, 22), (px1, 31), ((px0 + px1) / 2, 34), (px0, 31)]) * (D > 3)
        k = 0.4 if back else 1.0
        out = blend(out, S.ink, np.clip(nd.maximum_filter(pk, size=3) - pk, 0, 1) * 0.8 * k)
        out = blend(out, S.ramp(np.full((h, w_), 0.55)), pk * 0.45 * k)
        out = blend(out, S.ramp(np.full((h, w_), 0.70)), flap * 0.8 * k)
        out = blend(out, S.ink, np.clip(nd.maximum_filter(flap, size=3) - flap, 0, 1) * pk * 0.85 * k)
        out = blend(out, (150, 108, 62), disc(size, (px0 + px1) / 2, 28, 1.7) * (D > 3) * k)
    return finish(S, out, src)

def foot_masks(A):
    h, w_ = A.shape
    ys, xs = grid((h, w_))
    collar = np.where(xs <= 22, 76.0, 76.0 - (xs - 22) * (10.0 / 14.0))
    shoe = A & (ys >= SHIN_SPLIT) & ((ys >= collar) | (xs >= 37))
    shaft = A & (ys >= SHIN_SPLIT) & ~shoe
    return shoe, shaft, xs, ys

def skin_tone():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    hd = np.array(crop(atlas, af, 'head')).astype(float)
    r, g, b, a = hd[..., 0], hd[..., 1], hd[..., 2], hd[..., 3]
    m = (a > 250) & (r > 225) & (g > 185) & (g < 225) & (b > 140) & (b < 190)
    return np.median(hd[m][:, :3], axis=0)

def make_shin(S, src, back, pants, feet):
    A = src[..., 3] > 128; h, w_ = A.shape; size = (w_, h)
    out = src[..., :3].astype(float)
    dk = 0.14 if back else 0.0
    D = nd.distance_transform_edt(A)
    shoe, shaft, xs, ys = foot_masks(A)
    if pants:
        reg = A.copy(); reg[SHIN_SPLIT:] = False
        out, _ = fabric(S, src, reg, darker=dk + 0.04, bevel=1.1, seed=6)
        if S.key == 'cloth':
            # rolled hem
            hem = A & (ys >= SHIN_SPLIT - 7) & (ys < SHIN_SPLIT)
            out = blend(out, S.ramp(np.full((h, w_), 0.66 - dk)), nd.gaussian_filter(hem.astype(float), 0.5) * (D > 1.0) * 0.8)
            out = blend(out, S.seam, stroke(size, [(2, SHIN_SPLIT - 7), (w_ - 2, SHIN_SPLIT - 7)], 1.0) * (D > 1.2) * 0.8)
        elif S.key == 'linen':
            for y in (12, 28):
                out = blend(out, S.seam, stroke(size, [(5, y), (w_ - 5, y + 2)], 1.0) * (D > 2.5) * 0.5)
            hem = A & (ys >= SHIN_SPLIT - 6) & (ys < SHIN_SPLIT)
            out = blend(out, S.seam, stroke(size, [(2, SHIN_SPLIT - 6), (w_ - 2, SHIN_SPLIT - 6)], 1.0) * (D > 1.2) * 0.8)
        else:
            # drawstring cuff: ankle strap + cargo stitch
            out = blend(out, S.ramp(np.full((h, w_), 0.30)), stroke(size, [(2, SHIN_SPLIT - 6), (w_ - 2, SHIN_SPLIT - 6)], 2.4) * (D > 1.0) * 0.8)
    if feet:
        reg = A.copy(); reg[:SHIN_SPLIT] = False
        if S.key == 'cloth':
            # soft slip-on shoes over pale knit socks
            o, w = fabric(S, src, shoe, darker=dk + 0.18, bevel=1.1, seed=8)
            sock, _ = fabric(S, src, shaft, darker=dk - 0.32, bevel=0.9, seed=9, detail=0.3)
            out = np.where(shoe[..., None], o, np.where(shaft[..., None], sock, out)) if pants else np.where(shoe[..., None], o, np.where(shaft[..., None], sock, out))
            # the old cuff band row -> a simple ribbed sock top
            for y in range(SHIN_SPLIT + 2, SHIN_SPLIT + 14, 3):
                out = blend(out, S.seam, stroke(size, [(2, y), (w_ - 14, y)], 1.0) * (D > 1.0) * shaft * 0.5)
            # sole line + shoe mouth + a little tongue seam
            mouth = stroke(size, [(3, 77.5), (22, 76.5), (36, 67.5)], 2.2) * (D > 1.0) * shoe
            out = blend(out, S.ink, mouth * 0.9)
            sole = A & (ys >= h - 7) & shoe
            out = blend(out, (150, 118, 80), nd.gaussian_filter(sole.astype(float), 0.5) * 0.9 * (D > 0.9))
            out = blend(out, S.ink, stroke(size, [(2, h - 7.5), (50, h - 7.5)], 1.0) * (D > 0.9) * shoe * 0.9)
        elif S.key == 'linen':
            skin = skin_tone()
            # leg wraps on the shaft (diagonal cream bands), bare foot in a strap sandal
            wr, _ = fabric(S, src, shaft, darker=dk, bevel=1.0, seed=8, detail=0.3)
            out = np.where(shaft[..., None], wr, out)
            for y0 in range(SHIN_SPLIT - 2, 80, 7):
                band = stroke(size, [(0, y0 + 6), (w_ - 14, y0 - 1)], 1.3) * shaft * (D > 0.9)
                out = blend(out, S.seam, band * 0.75)
            out = blend(out, S.ink, stroke(size, [(2, SHIN_SPLIT + 0.5), (w_ - 14, SHIN_SPLIT + 0.5)], 1.1) * shaft * (D > 0.9) * 0.7)
            # bare foot
            fv = volume(shoe & (D > 1.5), depth=7, sigma=1.4)
            sk = np.array(skin)[None, None, :] * (1 + 0.10 * np.clip(fv, -1, 1)[..., None] - 0.10 * dk)
            wf = smooth((D - 1.0) / 1.2) * shoe
            out = np.where(shoe[..., None], sk * wf[..., None] + S.ink * (1 - wf[..., None]), out)
            # cork sole + cream straps
            sole = A & (ys >= h - 8) & shoe
            out = blend(out, S.ink, nd.gaussian_filter(sole.astype(float), 0.4) * (D > 0.0) * 0.9)
            out = blend(out, (178, 132, 84), nd.gaussian_filter(sole.astype(float), 0.4) * (D > 1.3) * 0.95)
            for (pts, wd) in (([(28, 82), (43, 70)], 5.0), ([(44, 83), (47, 80)], 3.5), ([(2, 76), (34, 74)], 4.0)):
                st = stroke(size, pts, wd) 
                st = st * (D > 0.8)
                out = blend(out, S.ink, np.clip(nd.maximum_filter(st, size=3) - st, 0, 1) * A * 0.9)
                out = out * (1 - st[..., None]) + np.array([240, 232, 210]) * st[..., None]
        else:
            o, w = fabric(S, src, shoe | shaft, darker=dk - 0.02, bevel=1.1, seed=8)
            out = np.where(reg[..., None], o, out)
            cuff = A & (ys >= SHIN_SPLIT) & (ys < 58)
            out = blend(out, S.ramp(np.full((h, w_), 0.30)), nd.gaussian_filter(cuff.astype(float), 0.5) * (D > 1.0) * 0.55)
            out = blend(out, S.ink, stroke(size, [(2, 57.5), (w_ - 14, 57.5)], 1.0) * (D > 1.0) * shaft * 0.8)
            # laces up the front of the shaft
            for k_, y in enumerate(range(60, 76, 4)):
                out = blend(out, (222, 204, 158), stroke(size, [(27, y), (36, y + 3)], 1.2) * (D > 1.0) * 0.95)
                out = blend(out, (222, 204, 158), stroke(size, [(36, y), (27, y + 3)], 1.2) * (D > 1.0) * 0.95)
            # dark rubber sole + toe cap
            sole = A & (ys >= h - 8) & shoe
            out = blend(out, S.ink, nd.gaussian_filter(sole.astype(float), 0.4) * (D > 0.0) * 0.95)
            out = blend(out, (62, 44, 30), nd.gaussian_filter(sole.astype(float), 0.4) * (D > 1.3) * 0.95)
            toe = A & (xs >= 41) & (ys >= SHIN_SPLIT + 22)
            out = blend(out, S.ramp(np.full((h, w_), 0.36)), nd.gaussian_filter(toe.astype(float), 0.8) * (D > 1.6) * 0.5)
    return finish(S, out, src)

# ================= hands =================
def make_glove(S, src, back):
    A = src[..., 3] > 128; h, w_ = A.shape; size = (w_, h)
    ys, xs = grid((h, w_))
    out, w = fabric(S, src, A, darker=0.12 if back else 0.0, bevel=1.1, seed=11 if back else 10)
    D = nd.distance_transform_edt(A)
    cuff = A & (ys < 16)
    if S.key == 'cloth':
        out = blend(out, S.ramp(np.full((h, w_), 0.64 - (0.1 if back else 0))), nd.gaussian_filter(cuff.astype(float), 0.5) * (D > 1.0) * 0.8)
        out = blend(out, S.seam, stroke(size, [(5, 16.5), (38, 16.5)], 1.0) * (D > 1.2) * 0.8)
    elif S.key == 'linen':
        skin = skin_tone()
        # fingerless: the lower fingers show bare skin, a light wrap crosses the knuckles
        fing = A & (ys >= 38) & (xs <= 38)
        fv = volume(fing & (D > 1.2), depth=5, sigma=1.2)
        sk = np.array(skin)[None, None, :] * (1 + 0.10 * np.clip(fv, -1, 1)[..., None] - (0.08 if back else 0))
        wf = smooth((D - 0.9) / 1.2) * fing
        out = np.where(fing[..., None], sk * wf[..., None] + S.ink * (1 - wf[..., None]), out)
        out = blend(out, S.ink, stroke(size, [(8, 37.5), (36, 38.5)], 1.2) * (D > 1.0) * 0.9)
        out = blend(out, S.seam, stroke(size, [(6, 17), (38, 17)], 1.0) * (D > 1.2) * 0.8)
        out = blend(out, S.seam, stroke(size, [(8, 30), (36, 32)], 1.0) * (D > 1.2) * 0.6)
    else:
        out = blend(out, S.ramp(np.full((h, w_), 0.26)), nd.gaussian_filter(cuff.astype(float), 0.5) * (D > 1.0) * 0.8)
        out = blend(out, S.ink, stroke(size, [(5, 16), (38, 16)], 1.0) * (D > 1.2) * 0.8)
        out = blend(out, (150, 108, 62), stroke(size, [(18, 6), (24, 6)], 2.0) * (D > 1.5) * 0.9)   # strap tab
        for (x, y) in ((14, 33), (21, 36), (28, 33), (19, 28), (25, 29)):
            out = blend(out, S.ramp(np.full((h, w_), 0.12)), disc(size, x, y, 1.15) * (D > 1.8) * 0.85)    # grip dots
    return finish(S, out, src)

# ================= caps =================
def head_shape(heads, rim_pts, ball=(82, 66, 80)):
    h, w_ = heads['head'].size[1], heads['head'].size[0]
    ys, xs = grid((h, w_)); ys = ys.astype(float); xs = xs.astype(float)
    px = np.array([p[0] for p in rim_pts], float); py = np.array([p[1] for p in rim_pts], float)
    order = np.argsort(px)
    rim_y = np.interp(xs, px[order], py[order], left=py[order][0], right=py[order][-1])
    above = ys < rim_y
    hair = np.zeros((h, w_), bool)
    for im in heads.values(): hair |= np.array(im)[..., 3] > 128
    return hair, rim_y, above, xs, ys

def make_cap(S, heads):
    h, w_ = heads['head'].size[1], heads['head'].size[0]; size = (w_, h)
    if S.key == 'linen':
        rim_pts = [(150, 56), (126, 50), (100, 52), (72, 62), (46, 80), (26, 108), (8, 134)]
    elif S.key == 'trail':
        rim_pts = [(150, 55), (128, 51), (100, 52), (70, 60), (42, 76), (22, 96), (10, 108)]
    else:
        rim_pts = [(150, 56), (128, 52), (100, 53), (70, 61), (42, 77), (22, 97), (10, 108)]
    hair, rim_y, above, xs, ys = head_shape(heads, rim_pts)
    dome = nd.binary_erosion(hair, iterations=2)
    dome = nd.gaussian_filter(dome.astype(float), 5) > 0.52
    ball = (xs - 82) ** 2 + (ys - 66) ** 2 < 80 ** 2
    cap = dome & above & (xs > 6) & ball
    extra = np.zeros_like(cap)
    if S.key == 'linen':
        # hood: covers the hair on the crown and the back of the head, opening runs down in front of the ear to the nape
        hoodpoly = poly(size, [(152, 56), (128, 49), (96, 53), (72, 62), (60, 80), (55, 104), (58, 128), (46, 142), (14, 136), (-2, 100), (-2, 20), (152, -2)], ss=4) > 0.5
        grown = nd.gaussian_filter(nd.binary_dilation(hair, iterations=3).astype(float), 3) > 0.5
        cap = hoodpoly & grown & (xs > 1)
        cap = cap | (dome & above & (xs > 6) & ball)
    if S.key == 'cloth':
        # slouchy tip flopping behind the crown
        extra = poly(size, [(40, 34), (70, 22), (80, 40), (44, 66), (6, 78), (2, 70), (14, 52)], ss=4) > 0.5
        extra = nd.binary_opening(extra | (cap & (xs < 70)), iterations=1)
        cap = cap | (extra & (ys < rim_y + 2))
    cap = nd.binary_opening(cap, iterations=2)
    cap = nd.gaussian_filter(cap.astype(float), 1.2) > 0.5
    D = nd.distance_transform_edt(cap)
    band_h = {'cloth': 11, 'linen': 0, 'trail': 8}[S.key]
    band = cap & ((rim_y - ys) < band_h) if band_h else np.zeros_like(cap)
    vol = volume(cap, depth=11, sigma=2.6)
    t = 0.52 + 0.28 * vol
    rng = np.random.default_rng(11); n = nd.gaussian_filter(rng.standard_normal((h, w_)), 0.9)
    t = t + 0.018 * n / n.std()
    if S.key == 'cloth': t = np.where(band, t + 0.06, t)
    if S.key == 'trail': t = np.where(band, t - 0.10, t)
    col = S.ramp(t)
    # ink: silhouette ring in the set's warm ink
    inkw = smooth((2.4 - D) / 1.3) * cap
    col = col * (1 - inkw[..., None]) + S.ink * inkw[..., None]
    if S.key == 'cloth':
        # folded cuff: ribbed lines + the rim line
        rim = np.clip(1 - np.abs((rim_y - ys) - 0.0) / 1.4, 0, 1) * cap
        top = np.clip(1 - np.abs((rim_y - ys) - band_h) / 1.0, 0, 1) * cap
        col = blend(col, S.ink, rim * 0.85 + top * 0.6)
        ribs = (np.sin(xs * 2 * math.pi / 5.0) > 0.55) & band & (D > 2.2)
        col = blend(col, S.seam, ribs * 0.35)
        # soft crease where the tip folds over
        col = blend(col, S.seam, stroke(size, [(70, 30), (46, 56), (24, 70)], 1.2) * cap * (D > 3) * 0.5)
    elif S.key == 'linen':
        # hood: dark opening edge along the face side, light seam down the middle
        edge = np.zeros((h, w_))
        inner = np.clip((rim_y - ys) / 8.0, 0, 1) * 0  # none
        facing = np.clip(1 - nd.distance_transform_edt(~nd.binary_erosion(cap, iterations=1) | (xs < 62)) / 1.0, 0, 1) * 0
        edgeband = cap & (D < 7) & (xs > 50) & (ys > 48)
        col = blend(col, S.ramp(np.full((h, w_), 0.28)), nd.gaussian_filter(edgeband.astype(float), 1.5) * 0.45)
        col = blend(col, S.ink, edge * 0.9)
        col = blend(col, S.ramp(np.full((h, w_), 0.25)), np.clip((ys - 88) / 40.0, 0, 1) * cap * 0.5)
        col = blend(col, S.seam, stroke(size, [(104, 14), (74, 36), (46, 74), (30, 128)], 1.3) * cap * (D > 3) * 0.8)
        col = blend(col, S.seam, stroke(size, [(70, 52), (40, 96)], 1.0) * cap * (D > 3) * 0.45)
    else:
        rim = np.clip(1 - np.abs((rim_y - ys) - 0.0) / 1.4, 0, 1) * cap
        col = blend(col, S.ink, rim * 0.85)
        col = blend(col, (150, 108, 62), stroke(size, [(60, rim_y[60, 60] - 3 if False else 54), (110, 51)], 1.6) * cap * band * 0.0)
        # panel seams
        for (ex, ey, bend) in [(136, 50, 10), (62, 62, -4)]:
            pts = []
            for k in range(21):
                u = k / 20; pts.append((98 + (ex - 98) * u - bend * math.sin(u * math.pi), 22 + (ey - 22) * u))
            col = blend(col, S.ink, stroke(size, pts, 1.6) * cap * (D > 3) * (ys < rim_y - band_h) * 0.55)
        col = blend(col, (150, 108, 62), disc(size, 98, 22, 3.6) * (D > 2))
        col = blend(col, S.ink, np.clip(nd.maximum_filter(disc(size, 98, 22, 3.6), size=3) - disc(size, 98, 22, 3.6), 0, 1) * 0.8)
    alpha = np.where(cap, 255.0, nd.gaussian_filter(cap.astype(float), 0.7) * 255 * (D > 0))
    capim = Image.fromarray(np.clip(np.dstack([col, alpha]), 0, 255).astype(np.uint8), 'RGBA')
    extras = Image.new('RGBA', capim.size)
    if S.key == 'trail':
        # short peak over the forehead
        vis = poly(size, [(112, 49), (146, 47), (158, 55), (156, 62), (142, 66), (112, 58)]) > 0.5
        Dv = nd.distance_transform_edt(vis)
        vv = volume(vis, depth=5, sigma=1.4)
        vc = S.ramp(0.46 + 0.28 * vv)
        vk = smooth((1.8 - Dv) / 1.0) * vis
        vc = vc * (1 - vk[..., None]) + S.ink * vk[..., None]
        vi = Image.fromarray(np.clip(np.dstack([vc, vis * 255.0]), 0, 255).astype(np.uint8), 'RGBA')
        extras.alpha_composite(vi)
        # feather tucked in the band
        def feather(d, ss):
            pts = [(86, 52), (70, 40), (50, 28), (26, 20)]
            d.line([(x * ss, y * ss) for x, y in pts], fill=(120, 84, 48, 255), width=int(1.4 * ss))
            vane = [(86, 54), (72, 46), (54, 36), (30, 27), (16, 22), (24, 15), (48, 18), (68, 28), (84, 44)]
            d.polygon([(x * ss, y * ss) for x, y in vane], fill=(214, 176, 118, 255), outline=(120, 84, 48, 255))
            d.line([(x * ss, y * ss) for x, y in pts], fill=(140, 96, 54, 255), width=int(1.3 * ss))
            for (a, b) in (((70, 40), (62, 28)), ((56, 31), (48, 20)), ((40, 24), (34, 15))):
                d.line([(a[0] * ss, a[1] * ss), (b[0] * ss, b[1] * ss)], fill=(176, 130, 78, 255), width=int(1.0 * ss))
        fl = draw_ss(size, feather)
        extras.alpha_composite(Image.fromarray(np.clip(fl, 0, 255).astype(np.uint8), 'RGBA'))
    res = {}
    gone = above & ~cap & (ys < rim_y - 4)
    for name, im in heads.items():
        arr = np.array(im); arr[gone, 3] = 0
        o = Image.fromarray(arr, 'RGBA'); o.alpha_composite(capim); o.alpha_composite(extras); res[name] = o
    return res

# ================= build =================
def build_frames():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    g = lambda n: np.array(crop(atlas, af, n))
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    for S in SETS:
        k = S.key
        capped = make_cap(S, heads)
        F['head_%s_cap' % k] = (capped['head'], 'head')
        F['head_%s_cap_blink' % k] = (capped['head_blink'], 'head_blink')
        F['head_%s_cap_hurt' % k] = (capped['head_hurt'], 'head_hurt')
        F['vest_%s_%s' % (k, S.body)] = (make_vest(S, g('vest')), 'vest')
        for s, back in (('f', False), ('b', True)):
            F['thigh_%s_%s_pants' % (s, k)] = (make_thigh(S, g('thigh_' + s), back), 'thigh_' + s)
            sh = g('shin_' + s)
            F['shin_%s_%s_pants' % (s, k)] = (make_shin(S, sh, back, True, False), 'shin_' + s)
            F['shin_%s_%s_%s' % (s, k, S.feet)] = (make_shin(S, sh, back, False, True), 'shin_' + s)
            F['shin_%s_%s_pants_%s' % (s, k, S.feet)] = (make_shin(S, sh, back, True, True), 'shin_' + s)
            F['forearm_%s_%s_gloves' % (s, k)] = (make_glove(S, g('forearm_' + s), back), 'forearm_' + s)
    return atlas, af, F

def pack():
    atlas, af, F = build_frames()
    new = {n: v for n, v in F.items() if n not in af['frames']}     # never overwrite an existing frame
    skipped = [n for n in F if n in af['frames']]
    bottom = max(v['frame']['y'] + v['frame']['h'] for v in af['frames'].values())
    x, y, rowh = 0, bottom + 6, 0
    pos = {}
    for name, (im, base) in new.items():
        w_, h_ = im.size
        if x + w_ > atlas.width: x, y, rowh = 0, y + rowh + 6, 0
        pos[name] = (x, y); x += w_ + 6; rowh = max(rowh, h_)
    need = y + rowh + 4
    if new and atlas.height < need:
        big = Image.new('RGBA', (atlas.width, need)); big.paste(atlas, (0, 0)); atlas = big
    for name, (im, base) in new.items():
        x, y = pos[name]; w_, h_ = im.size
        atlas.paste(Image.new('RGBA', (w_, h_)), (x, y)); atlas.alpha_composite(im, (x, y))
        pv = af['frames'][base]['pivot']
        af['frames'][name] = {'frame': {'x': x, 'y': y, 'w': w_, 'h': h_}, 'rotated': False, 'trimmed': False,
                              'spriteSourceSize': {'x': 0, 'y': 0, 'w': w_, 'h': h_}, 'sourceSize': {'w': w_, 'h': h_},
                              'pivot': dict(pv)}
    if new:
        af['meta']['size'] = {'w': atlas.width, 'h': atlas.height}
        atlas.save(os.path.join(RIG, 'atlas.png'))
        json.dump(af, open(os.path.join(RIG, 'atlas.json'), 'w'), indent=1)
        rig = json.load(open(os.path.join(RIG, 'rig.json')))
        sw = rig.setdefault('swaps', {})
        for name, (im, base) in new.items():
            part = base.replace('_blink', '').replace('_hurt', '')
            lst = sw.setdefault(part, [])
            if name not in lst: lst.append(name)
        json.dump(rig, open(os.path.join(RIG, 'rig.json'), 'w'), indent=1)
    return F, skipped

def full(S):
    k = S.key
    return {'head': 'head_%s_cap' % k, 'vest': 'vest_%s_%s' % (k, S.body),
            'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k,
            'shin_f': 'shin_f_%s_pants_%s' % (k, S.feet), 'shin_b': 'shin_b_%s_pants_%s' % (k, S.feet),
            'forearm_f': 'forearm_f_%s_gloves' % k, 'forearm_b': 'forearm_b_%s_gloves' % k}

def items_of(S):
    k = S.key
    return [('%s %s' % (k, 'cap'), {'head': 'head_%s_cap' % k}),
            ('%s %s' % (k, S.body), {'vest': 'vest_%s_%s' % (k, S.body)}),
            ('%s pants' % k, {'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k, 'shin_f': 'shin_f_%s_pants' % k, 'shin_b': 'shin_b_%s_pants' % k}),
            ('%s %s' % (k, S.feet), {'shin_f': 'shin_f_%s_%s' % (k, S.feet), 'shin_b': 'shin_b_%s_%s' % (k, S.feet)}),
            ('%s gloves' % k, {'forearm_f': 'forearm_f_%s_gloves' % k, 'forearm_b': 'forearm_b_%s_gloves' % k}),
            ('full %s' % k, full(S))]

def preview():
    import render_clip as rc
    r = rc.Rig('hero')
    os.makedirs(PREV, exist_ok=True)
    bg = (206, 228, 190, 255); INK_TXT = (60, 40, 20, 255)
    def wear(pose, sw):
        p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p
    rest = {'a': {}}
    cv = (300, 330); ft = (150, 315)
    def label(im, text, x, y): ImageDraw.Draw(im).text((x + 10, y + 8), text, fill=INK_TXT)
    # per set items
    for S in SETS:
        items = [('base', {})] + items_of(S)
        sheet = Image.new('RGBA', (cv[0] * 4, cv[1] * 2), bg)
        for i, (nm, sw) in enumerate(items):
            x, y = (i % 4) * cv[0], (i // 4) * cv[1]
            sheet.paste(rc.tile(r, wear(rest, sw), 300, cv, ft, bg), (x, y)); label(sheet, nm, x, y)
        for j, nm in enumerate(('head_%s_cap_blink' % S.key, 'head_%s_cap_hurt' % S.key)):
            t = rc.tile(r, wear(rest, {'head': nm}), 300, cv, ft, bg)
            sheet.paste(t.crop((60, 0, 240, 165)), (3 * cv[0] + j * 120, cv[1] + 160))
        label(sheet, 'blink / hurt', 3 * cv[0], cv[1])
        sheet.convert('RGB').save(os.path.join(PREV, '%s_items.png' % S.key))
    # side by side: base + leather + hide + 3 new  (idle)
    HID = H.HIDE_FULL; LEA = L.LEATHER_FULL
    row = [('base', {}), ('cloth', full(CLOTH)), ('linen', full(LINEN)), ('trail', full(TRAIL)), ('leather', LEA), ('hide', HID)]
    sheet = Image.new('RGBA', (cv[0] * len(row), cv[1]), bg)
    for i, (nm, sw) in enumerate(row):
        sheet.paste(rc.tile(r, wear(rest, sw), 300, cv, ft, bg), (i * cv[0], 0)); label(sheet, nm, i * cv[0], 0)
    sheet.convert('RGB').save(os.path.join(PREV, 'hero_sets.png'))
    # game scale strip (hero ~ 1/3 size) so differences can be judged small
    small = Image.new('RGBA', (170 * len(row), 190), bg)
    for i, (nm, sw) in enumerate(row):
        small.paste(rc.tile(r, wear(rest, sw), 120, (170, 190), (85, 180), bg), (i * 170, 0))
    small.convert('RGB').save(os.path.join(PREV, 'hero_sets_small.png'))
    # walking gif: each full set side by side
    c = r.clips['walk']; Ln = rc.length(c) or 1
    tcv = (240, 230); tft = (110, 205)
    sets = [('cloth', full(CLOTH)), ('linen', full(LINEN)), ('trail', full(TRAIL))]
    frames = []
    for t in range(0, int(Ln * 2), 40):
        f = Image.new('RGBA', (tcv[0] * len(sets), tcv[1]), bg)
        for i, (nm, sw) in enumerate(sets):
            f.paste(rc.tile(r, wear(rc.sample(c, t % Ln), sw), 200, tcv, tft, bg), (i * tcv[0], 0))
        frames.append(f.convert('RGB'))
    frames[0].save(os.path.join(PREV, 'hero_sets.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0, optimize=False)
    # clip sheet for checks (idle, walk, slash) of the three new sets
    names = ['idle', 'walk', 'slash']
    rows = []
    for S in SETS:
        for cl in names:
            c = r.clips[cl]; Ln = rc.length(c) or 1; n = 6
            ts = [Ln * i / n for i in range(n)] if c['loop'] else [Ln * i / (n - 1) for i in range(n)]
            rw = Image.new('RGBA', (tcv[0] * n, tcv[1]), bg)
            for i, t in enumerate(ts):
                rw.paste(rc.tile(r, wear(rc.sample(c, t), full(S)), 200, tcv, tft, bg), (i * tcv[0], 0))
            label(rw, '%s: %s' % (S.key, cl), 0, 0); rows.append(rw)
    big = Image.new('RGBA', (rows[0].width, sum(x.height for x in rows)), bg); y = 0
    for rw in rows: big.paste(rw, (0, y)); y += rw.height
    big.convert('RGB').save('/tmp/hero_sets_clips.png')

if __name__ == '__main__':
    F, skipped = pack()
    for k in F: print('frame', k, '(exists, skipped)' if k in skipped else '')
    if '--preview' in sys.argv: preview(); print('previews written')
