#!/usr/bin/env python3
"""Hero Cloth, Linen and Trail armor sets, v2 (Dec 2026): redrawn so each set reads by SILHOUETTE, not palette.

  cloth  peasant:  knotted headband (hair shows), loose smock tunic to mid-thigh with rope belt + patch, baggy
                   trousers rolled up to mid-shin, foot wraps with ankle ties, bare hands in palm wraps
  linen  pilgrim:  deep hood with a drape over the shoulders, long A-line robe to the knee with sash + trimmed hem,
                   loose trousers over the ankle, strap sandals, wide bell sleeves over bare hands
  trail  ranger:   wide-brim feathered hat, short jerkin with scalloped hem, back cape + bunched hood, baldric,
                   belt pouches, thigh pouch, tall knee boots with folded cuff, leather bracers

Same swap NAMES as v1 (hero_sets3.py), so planning/v0.4.9.md stays valid.  Frames may be LARGER than the base part
(padding around it) so new shapes can leave the base outline; each frame's pivot is recomputed so the base part's
pivot pixel stays put (the game and render_clip.py both place parts by per-frame pivot).  Only the frames of these
three sets are rewritten: they are removed from the atlas and packed again below every other frame.  Base parts,
Leather/Hide frames, rig.json and animations are never touched.

Run:  python3 art-direction/chibi/tools/hero_sets_v2.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
import hero_leather as L
from hero_leather import RIG, PREV, crop, volume, smooth, lum
import hero_hide as H
from hero_sets3 import ramp_of, poly as _poly, stroke as _stroke, disc as _disc, skin_tone

SET_NAMES = ('cloth', 'linen', 'trail')

# ----------------------------------------------------------------- palette
R = {
    'tunic':  ramp_of([(0, (112, 84, 52)), (.3, (160, 126, 80)), (.55, (196, 164, 112)), (.8, (222, 196, 144)), (1, (240, 220, 172))]),
    'cpants': ramp_of([(0, (62, 42, 28)), (.3, (92, 64, 42)), (.55, (122, 88, 58)), (.8, (150, 114, 78)), (1, (176, 140, 100))]),
    'rope':   ramp_of([(0, (120, 90, 50)), (.5, (196, 160, 98)), (1, (236, 210, 150))]),
    'brick':  ramp_of([(0, (104, 46, 32)), (.4, (160, 78, 54)), (.7, (196, 108, 76)), (1, (226, 146, 110))]),
    'cream':  ramp_of([(0, (150, 128, 100)), (.3, (200, 184, 156)), (.55, (234, 224, 202)), (.8, (246, 240, 224)), (1, (255, 252, 242))]),
    'blue':   ramp_of([(0, (34, 56, 92)), (.4, (60, 96, 140)), (.7, (90, 132, 176)), (1, (140, 178, 212))]),
    'moss':   ramp_of([(0, (40, 52, 26)), (.3, (66, 82, 40)), (.55, (96, 112, 56)), (.8, (126, 140, 76)), (1, (156, 168, 100))]),
    'forest': ramp_of([(0, (18, 40, 30)), (.3, (30, 62, 44)), (.55, (46, 88, 60)), (.8, (66, 112, 76)), (1, (96, 140, 98))]),
    'lth':    ramp_of([(0, (52, 32, 18)), (.3, (86, 54, 30)), (.55, (122, 80, 44)), (.8, (156, 108, 62)), (1, (190, 140, 86))]),
    'tpants': ramp_of([(0, (36, 34, 22)), (.35, (58, 54, 34)), (.65, (84, 78, 50)), (1, (116, 108, 72))]),
    'felt':   ramp_of([(0, (34, 46, 30)), (.3, (54, 70, 42)), (.55, (78, 96, 58)), (.8, (104, 122, 76)), (1, (134, 150, 98))]),
    'base':   ramp_of([(0, (34, 26, 22)), (.4, (52, 42, 36)), (.7, (70, 58, 48)), (1, (92, 78, 64))]),
}
INK = {'cloth': np.array([66, 44, 26.]), 'linen': np.array([92, 70, 50.]), 'trail': np.array([22, 26, 16.])}
BINK = np.array([30, 20, 14.])
BRASS = np.array([214, 172, 84.])

def skin_ramp():
    s = np.array(skin_tone(), float)
    return ramp_of([(0, tuple(s * [0.74, 0.62, 0.56])), (.35, tuple(s * [0.9, 0.82, 0.78])), (.6, tuple(s)), (1, tuple(np.minimum(s * [1.04, 1.08, 1.12], 255)))])

def curve(pts, n=10):
    """Catmull-Rom through pts"""
    P = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = map(np.array, (P[i - 1], P[i], P[i + 1], P[i + 2]))
        for k in range(n):
            u = k / n
            out.append(tuple(.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)))
    out.append(tuple(pts[-1]))
    return out

def comp(out, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    A0 = out[..., 3:4] / 255.0
    Ao = a + A0 * (1 - a)
    rgbo = (rgb * a + out[..., :3] * A0 * (1 - a)) / np.maximum(Ao, 1e-6)
    out[..., :3] = np.where(Ao > 0, rgbo, out[..., :3]); out[..., 3:4] = Ao * 255

class Cv:
    """a base part on a padded canvas; all drawing coordinates are BASE-frame pixels"""
    def __init__(s, base, pad=(0, 0, 0, 0), ink=BINK):
        l, t, r, b = pad; h, w = base.shape[:2]
        s.l, s.t, s.w0, s.h0 = l, t, w, h
        s.W, s.H = w + l + r, h + t + b; s.size = (s.W, s.H)
        s.base = np.zeros((s.H, s.W, 4)); s.base[t:t + h, l:l + w] = base
        s.out = s.base.copy()
        yy, xx = np.mgrid[0:s.H, 0:s.W]; s.ys, s.xs = yy - t, xx - l
        s.A = s.base[..., 3] > 128
        s.ink = ink
    def tp(s, pts): return [(x + s.l, y + s.t) for x, y in pts]
    def poly(s, pts): return _poly(s.size, s.tp(pts))
    def cpoly(s, pts, n=8): return _poly(s.size, s.tp(curve(pts + [pts[0]], n)))
    def stroke(s, pts, w, n=6): return _stroke(s.size, s.tp(curve(pts, n) if len(pts) > 2 else pts), w)
    def disc(s, x, y, r): return _disc(s.size, x + s.l, y + s.t, r)
    def ell(s, cx, cy, rx, ry, ang=0.0):
        c, sn = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        pts = [(cx + rx * math.cos(u) * c - ry * math.sin(u) * sn, cy + rx * math.cos(u) * sn + ry * math.sin(u) * c) for u in np.linspace(0, 2 * math.pi, 64)]
        return s.poly(pts)
    def paint(s, m, ramp, t0=.52, bev=.28, depth=8, sigma=2.0, inkw=2.2, seed=1, noise=.015, ink=None, out=None, tmul=None):
        out = s.out if out is None else out
        m = np.clip(m, 0, 1); hard = m > 0.5
        if not hard.any(): return
        vol = volume(hard, depth, sigma)
        rng = np.random.default_rng(seed); n = nd.gaussian_filter(rng.standard_normal(m.shape), 0.9); n /= n.std() + 1e-6
        t = t0 + bev * vol + noise * n
        if tmul is not None: t = t + tmul
        col = ramp(t)
        D = nd.distance_transform_edt(hard)
        k = np.clip((inkw + 0.5 - D) / 1.0, 0, 1)
        ik = s.ink if ink is None else ink
        col = col * (1 - k[..., None]) + ik * k[..., None]
        comp(out, col, m)
    def tone(s, m, rgb, a=1.0, out=None):
        """recolour inside what is already drawn (alpha unchanged)"""
        out = s.out if out is None else out
        aa = np.clip(m * a, 0, 1)[..., None] * (out[..., 3:4] > 0)
        out[..., :3] = out[..., :3] * (1 - aa) + np.array(rgb, float) * aa
    def line(s, pts, w, a=0.9, rgb=None, clip=None, n=6):
        m = s.stroke(pts, w, n)
        if clip is not None: m = m * clip
        s.tone(m, s.ink if rgb is None else rgb, a)
    def ring(s, m, w=1.0):
        h = m > 0.5
        return np.clip(nd.maximum_filter(m, size=int(2 * w + 1)) - m, 0, 1)
    def image(s, out=None):
        out = s.out if out is None else out
        res = out.copy(); res[res[..., 3] < 1, :3] = s.ink
        return Image.fromarray(np.clip(res, 0, 255).astype(np.uint8), 'RGBA')
    def pivot(s, pv):
        return {'x': round((pv['x'] * s.w0 + s.l) / s.W, 4), 'y': round((pv['y'] * s.h0 + s.t) / s.H, 4)}

def masks_head(arr):
    a = arr[..., 3] > 128; rgb = arr[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hair = a & (lum(rgb.astype(float)) > 150) & (np.abs(r - b) < 45) & ~((r > 225) & (g < 215) & (b < 195) & (r - b > 40))
    return a, hair

# ================================================================= HEAD
def head_overlay(key, heads):
    """returns (pad, overlay painter(cv) -> None, hide(cv) -> mask of base pixels to remove)"""
    pass

def make_heads(key, heads):
    arrs = {n: np.array(im).astype(float) for n, im in heads.items()}
    union = np.zeros(arrs['head'].shape[:2], bool); hairu = union.copy()
    for a_ in arrs.values():
        A, hr = masks_head(a_.astype(np.uint8)); union |= A; hairu |= hr
    ink = INK[key]
    if key == 'cloth':
        pad = (16, 0, 2, 0)
    elif key == 'linen':
        pad = (12, 8, 8, 32)
    else:
        pad = (30, 0, 40, 0)
    cv = Cv(np.dstack([np.zeros(union.shape + (3,)), union * 255.0]), pad, ink)
    ov = np.zeros((cv.H, cv.W, 4))
    xs, ys = cv.xs, cv.ys
    Ahead = cv.A
    dome = nd.gaussian_filter(nd.binary_dilation(Ahead, iterations=1).astype(float), 3.0) > 0.45
    gone = np.zeros((cv.H, cv.W), bool)
    if key == 'cloth':
        # knotted headband: tails first (behind), then the band clipped to the head, then the knot
        for pts, w_ in (([(22, 94), (8, 104), (-4, 118), (-10, 126)], 7.5), ([(24, 96), (16, 110), (12, 124), (14, 134)], 7.0)):
            m = cv.stroke(pts, w_)
            m = np.maximum(m, cv.disc(*pts[-1], w_ / 2 - .5) * 0)
            cv.paint(m, R['brick'], t0=.46, inkw=1.6, depth=3, sigma=1, out=ov, seed=3)
        band_c = [(160, 54), (132, 52), (104, 55), (74, 63), (46, 76), (22, 92)]
        band = cv.stroke(band_c, 13.0)
        bandin = band * (nd.binary_dilation(dome, iterations=2))
        cv.paint(bandin, R['brick'], t0=.56, bev=.32, depth=5, sigma=1.4, inkw=1.9, out=ov, seed=4)
        cv.tone(cv.stroke([(156, 54), (104, 56), (48, 76)], 1.0) * (bandin > .5), (232, 160, 124), .55, out=ov)
        k = cv.ell(23, 93, 8.5, 7.0, -25)
        cv.paint(k, R['brick'], t0=.5, inkw=1.7, depth=4, sigma=1.2, out=ov, seed=5)
        cv.tone(cv.stroke([(19, 90), (27, 97)], 1.0), ink, .7, out=ov)
    elif key == 'linen':
        # deep hood: a smooth shell around the skull, opening at the face, short drape behind the neck
        opening = [(170, 40), (146, 50), (118, 58), (96, 72), (84, 94), (82, 120), (90, 144), (98, 162)]
        oc = curve(opening, 8)
        oy = np.array([p[1] for p in oc]); ox = np.array([p[0] for p in oc])
        cut_x = np.interp(ys, oy, ox, left=999, right=ox[-1])
        behind = xs < cut_x
        shell_ = cv.ell(82, 74, 82, 74) > .5
        drape = cv.cpoly([(14, 100), (28, 134), (50, 150), (72, 156), (66, 165), (38, 162), (16, 148), (6, 124)], 8) > .5
        tip = cv.cpoly([(36, 10), (8, 8), (-8, 26), (-2, 44), (16, 30)], 8) > .5
        hood = (shell_ | drape) & (behind | ((ys < 46) & (xs < 168)))
        hood = nd.gaussian_filter(nd.binary_opening(hood, iterations=2).astype(float), 1.4)
        H_ = hood > .5
        cv.paint(hood, R['cream'], t0=.56, bev=.30, depth=14, sigma=3.5, inkw=2.3, out=ov, seed=6)
        # rolled rim along the face opening with a blue trim, and a soft fold or two
        rim = cv.stroke([(p[0] - 5, p[1] - (2 if p[1] < 70 else 0)) for p in opening], 10.0) * H_
        cv.paint(rim, R['cream'], t0=.66, bev=.3, depth=4, sigma=1.4, inkw=1.6, out=ov, seed=60)
        cv.tone(cv.stroke([(p[0] - 2, p[1] - (1 if p[1] < 70 else 0)) for p in opening], 2.4) * H_, (78, 118, 162), .95, out=ov)
        for pts in ([(96, 30), (66, 52), (50, 88)], [(40, 30), (24, 66), (26, 100)], [(30, 132), (52, 158)]):
            cv.tone(cv.stroke(pts, 1.3) * H_ * (rim < .3), (190, 170, 140), .7, out=ov)
        cov = ov[..., 3] > 100
        gone = cv.A & cov
        gone &= ~((xs >= cut_x) & (ys > 52))
        gone |= cv.A & (ys < 50)          # stray hair spikes above the hood edge
    else:
        # wide-brim ranger hat with a feather; the crown is as wide as the skull so it sits ON the head
        ang = 6.0
        crown = cv.cpoly([(16, 80), (16, 52), (30, 26), (60, 14), (86, 22), (112, 14), (140, 26), (154, 52), (158, 78)], 10)
        brim = cv.ell(86, 78, 108, 13, ang)
        fe = cv.cpoly([(36, 64), (16, 42), (0, 18), (-8, 4), (2, 12), (16, 34), (38, 58)], 8)
        cv.paint(fe, ramp_of([(0, (150, 70, 40)), (.5, (214, 120, 64)), (1, (244, 196, 140))]), t0=.6, inkw=1.4, depth=3, sigma=1, out=ov, seed=7)
        cv.tone(cv.stroke([(36, 62), (12, 34), (-6, 8)], 1.0), (110, 50, 28), .8, out=ov)
        cv.tone(cv.stroke([(-2, 10), (8, 22)], 3.0) * (fe > .5), (248, 232, 200), .8, out=ov)
        cv.paint(crown, R['felt'], t0=.54, bev=.32, depth=12, sigma=3, inkw=2.3, out=ov, seed=8)
        cv.tone(cv.stroke([(86, 22), (84, 46)], 1.6) * (crown > .5), (40, 52, 30), .55, out=ov)
        bl = lambda x: 78 + (x - 86) * math.tan(math.radians(ang))
        band = crown * ((ys > bl(xs) - 14) & (ys < bl(xs) + 2))
        cv.paint(band, R['lth'], t0=.42, bev=.25, depth=4, sigma=1.2, inkw=1.5, out=ov, seed=9)
        cv.paint(cv.ell(128, bl(128) - 7, 3.6, 4.4), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=1, out=ov)
        cv.paint(brim, R['felt'], t0=.44, bev=.36, depth=5, sigma=1.4, inkw=2.1, out=ov, seed=10)
        top = cv.ell(86, 74, 100, 8, ang) * (brim > .5) * (crown < .5)
        cv.tone(top, (134, 150, 98), .35, out=ov)
        cv.tone(cv.ell(86, 82, 104, 7, ang) * (brim > .5) * (cv.ell(86, 74, 102, 10, ang) < .5), (30, 40, 26), .5, out=ov)
        cov = ov[..., 3] > 100
        gone = cv.A & (cov | (ys < bl(xs) - 2))
    res = {}
    for name, a_ in arrs.items():
        c2 = Cv(a_, pad, ink)
        c2.out[gone & (c2.out[..., 3] > 0), 3] = 0
        if key == 'linen':
            pass
        comp(c2.out, ov[..., :3], ov[..., 3] / 255.0)
        res[name] = (c2.image(), c2)
    return res

# ================================================================= TORSO
def vest_scarf(arr):
    rgb = arr[..., :3].astype(int); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h, w = arr.shape[:2]; ys = np.mgrid[0:h, 0:w][0]
    orange = (r > 150) & (g < 150) & (b < 90) & (r - b > 90)
    sc = nd.binary_closing(orange & (ys < 52), iterations=2)
    sc = nd.binary_fill_holes(sc)
    sc = nd.binary_dilation(sc, iterations=2) & (arr[..., 3] > 0) & (ys < 54)
    return sc

def make_vest(key, base):
    sc0 = vest_scarf(base)
    ink = INK[key]
    pad = {'cloth': (5, 0, 6, 20), 'linen': (10, 0, 12, 40), 'trail': (26, 0, 8, 6)}[key]
    cv = Cv(base, pad, ink)
    scarf = np.zeros((cv.H, cv.W), bool); scarf[cv.t:cv.t + cv.h0, cv.l:cv.l + cv.w0] = sc0
    scarf_layer = cv.base.copy(); scarf_layer[~scarf, 3] = 0
    cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    body = nd.gaussian_filter(cv.A.astype(float), .6)
    if key == 'cloth':
        skirt = cv.cpoly([(1, 92), (100, 92), (103, 118), (106, 141), (82, 143), (56, 140), (30, 143), (-3, 141), (-1, 118)], 6)
        shape = np.maximum(body, skirt)
        shape = nd.gaussian_filter((shape > .5).astype(float), 1.0)
        cv.paint(shape, R['tunic'], t0=.54, bev=.30, depth=12, sigma=3, inkw=2.2, seed=11)
        # soft folds in the skirt and a side slit
        for pts in ([(28, 112), (26, 140)], [(52, 114), (54, 138)], [(80, 112), (84, 140)]):
            cv.line(pts, 1.2, .35, clip=(shape > .5))
        cv.line([(12, 128), (11, 141)], 1.4, .8, clip=(shape > .5))
        # patch with stitches
        pt = cv.poly([(16, 116), (32, 114), (34, 130), (18, 132)])
        cv.paint(pt * (shape > .5), ramp_of([(0, (110, 70, 44)), (.5, (160, 108, 70)), (1, (206, 156, 110))]), t0=.55, inkw=1.3, depth=3, sigma=1, seed=12)
        ph = (((xs + ys) % 4) < 2) & (cv.ring(cv.poly([(19, 118), (30, 116.5), (31.5, 127.5), (20.5, 129)]), 1) > .4)
        cv.tone(ph.astype(float), (236, 210, 160), .8)
        # shoulder seam line (dropped sleeve)
        cv.line([(16, 36), (8, 64)], 1.2, .55, clip=(shape > .5))
        # rope belt + knot + dangling ends
        rope = cv.stroke([(0, 100), (40, 103), (70, 103), (101, 99)], 5.0) * (shape > .5)
        cv.paint(rope, R['rope'], t0=.56, inkw=1.2, depth=2.5, sigma=.8, seed=13)
        tw = rope * (((xs * 1.0 - ys * 1.3) % 5) < 1.2)
        cv.tone(tw, (130, 98, 56), .6)
        for pts in ([(70, 105), (68, 118), (66, 128)], [(75, 105), (78, 116), (80, 124)]):
            cv.paint(cv.stroke(pts, 3.6), R['rope'], t0=.55, inkw=1.0, depth=2, sigma=.7, seed=14)
            cv.paint(cv.disc(pts[-1][0], pts[-1][1] + 1, 2.4), R['rope'], t0=.7, inkw=.9, depth=2, sigma=.7)
        cv.paint(cv.ell(72, 103, 5.5, 4.5), R['rope'], t0=.6, inkw=1.3, depth=3, sigma=1, seed=15)
    elif key == 'linen':
        skirt = cv.cpoly([(1, 86), (100, 86), (104, 112), (111, 162), (84, 165), (52, 163), (20, 165), (-8, 162), (-3, 112)], 6)
        shape = np.maximum(body, skirt)
        shape = nd.gaussian_filter((shape > .5).astype(float), 1.0)
        cv.paint(shape, R['cream'], t0=.54, bev=.28, depth=14, sigma=3.5, inkw=2.3, seed=21, tmul=-np.clip((ys - 120) / 160.0, 0, .2))
        S = shape > .5
        # wrap front: overlapping panel edge from the neck to the hem
        edge = [(56, 42), (70, 70), (82, 104), (88, 140), (92, 164)]
        right = xs > np.interp(ys, [p[1] for p in curve(edge)], [p[0] for p in curve(edge)])
        cv.tone(right * S * 1.0, (214, 200, 174), .35)
        cv.line(edge, 1.8, .9, clip=S)
        cv.line([(p[0] - 3, p[1]) for p in edge], 1.0, .35, rgb=(255, 252, 242), clip=S)
        # hem trim band (blue) following the hem
        hem = cv.cpoly([(-8, 150), (20, 153), (52, 151), (84, 153), (111, 150), (112, 166), (-9, 166)], 6) * S
        cv.paint(hem, R['blue'], t0=.55, inkw=1.4, depth=3, sigma=1, seed=22)
        dots = hem * ((((xs + 2) % 8) < 2.5) & (np.abs(ys - (157 + 0 * xs)) < 1.6))
        cv.tone(dots, (240, 232, 210), .9)
        # folds down the skirt
        for pts in ([(14, 116), (8, 150)], [(40, 118), (38, 150)], [(66, 116), (70, 150)]):
            cv.line(pts, 1.2, .3, rgb=(170, 150, 120), clip=S)
        # wide sash + knot + long tails
        sash = cv.cpoly([(-2, 94), (50, 97), (102, 92), (102, 106), (50, 110), (-2, 108)], 4) * S
        cv.paint(sash, R['blue'], t0=.5, inkw=1.5, depth=4, sigma=1.2, seed=23)
        cv.line([(0, 101), (50, 104), (100, 99)], 1.0, .35, rgb=(140, 178, 212), clip=sash > .5)
        for pts, w_ in (([(84, 106), (82, 124), (80, 146)], 6.0), ([(90, 106), (94, 122), (96, 140)], 5.5)):
            cv.paint(cv.stroke(pts, w_), R['blue'], t0=.48, inkw=1.3, depth=3, sigma=1, seed=24)
        cv.paint(cv.ell(87, 101, 6.5, 5.5), R['blue'], t0=.6, inkw=1.4, depth=3, sigma=1, seed=25)
    else:
        # cape behind (left), with a leaf-cut hem and a bunched hood at the back of the neck
        hem = [(-24, 118), (-16, 126), (-8, 119), (0, 128), (8, 120), (16, 126), (22, 116)]
        cape = cv.poly(curve([(24, 30), (8, 36), (-6, 58), (-16, 86), (-24, 118)], 6) + hem + curve([(22, 116), (24, 80), (26, 40)], 6))
        cv.paint(cape, R['forest'], t0=.5, bev=.3, depth=9, sigma=2.5, inkw=2.2, seed=31)
        for pts in ([(10, 46), (-4, 80), (-12, 112)], [(18, 50), (10, 90), (6, 118)]):
            cv.line(pts, 1.2, .5, clip=cape > .5)
        hood = cv.cpoly([(30, 20), (12, 22), (0, 34), (4, 50), (20, 54), (34, 44)], 8)
        cv.paint(hood, R['forest'], t0=.56, bev=.34, depth=6, sigma=1.8, inkw=2.0, seed=32)
        cv.line([(26, 26), (12, 34), (10, 46)], 1.2, .6, clip=hood > .5)
        # jerkin: the base torso with a scalloped hem
        tabs = cv.poly([(2, 108), (100, 108), (100, 118)] + [(100 - 12.5 * i - (6 if j else 0), 126 if j else 118) for i in range(8) for j in (0, 1)][1:] + [(2, 118)])
        top = body * (ys < 112)
        shape = np.maximum(top, tabs * (cv.A | (ys < 130)))
        shape = nd.gaussian_filter((shape > .5).astype(float), .8)
        cv.paint(shape, R['moss'], t0=.52, bev=.30, depth=12, sigma=3, inkw=2.2, seed=33)
        S = shape > .5
        cv.line([(64, 46), (66, 108)], 1.4, .55, clip=S)
        for y in (60, 74, 88):
            cv.line([(61, y), (69, y + 2)], 1.4, .8, rgb=(150, 108, 62), clip=S)
        # baldric strap over the chest with a buckle
        bal = cv.stroke([(86, 40), (60, 72), (26, 106)], 6.0) * S
        cv.paint(bal, R['lth'], t0=.5, inkw=1.3, depth=3, sigma=1, seed=34)
        cv.paint(cv.poly([(52, 76), (60, 70), (66, 77), (58, 83)]), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]) + 0 * t[..., None], inkw=1.2, depth=2, sigma=.8)
        # belt + pouches (front pouch sticks out past the hip)
        belt = cv.poly([(0, 100), (101, 98), (101, 107), (0, 109)]) * S
        cv.paint(belt, R['lth'], t0=.42, inkw=1.3, depth=3, sigma=1, seed=35)
        for (x0, x1, y0, y1) in ((84, 104, 102, 122), (34, 50, 102, 118)):
            pk = cv.cpoly([(x0, y0), (x1, y0), (x1 + 1, y1 - 3), (x1 - 3, y1), (x0 + 3, y1), (x0 - 1, y1 - 3)], 4)
            cv.paint(pk, R['lth'], t0=.56, bev=.3, inkw=1.6, depth=4, sigma=1.2, seed=36)
            fl = cv.cpoly([(x0, y0), (x1, y0), (x1, y0 + 6), ((x0 + x1) / 2, y0 + 9), (x0, y0 + 6)], 3)
            cv.paint(fl, R['lth'], t0=.66, inkw=1.3, depth=3, sigma=1, seed=37)
            cv.paint(cv.disc((x0 + x1) / 2, y0 + 6, 1.8), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=.8, depth=2, sigma=.6)
        cv.paint(cv.poly([(70, 98), (78, 98), (78, 108), (70, 108)]), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=1.2, depth=2, sigma=.6)
    comp(cv.out, scarf_layer[..., :3], scarf_layer[..., 3] / 255.0)
    return cv

# ================================================================= LEGS
def make_thigh(key, base, back):
    ink = INK[key]
    dk = -0.12 if back else 0.0
    if key == 'cloth':
        cv = Cv(base, (3, 0, 3, 0), ink)
        m = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=2).astype(float) * (cv.ys > -1), 1.0)
        m[:cv.t + 6] = nd.gaussian_filter(cv.A.astype(float), .8)[:cv.t + 6]
        cv.out[:] = 0
        cv.paint(m, R['cpants'], t0=.52 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.1, seed=41)
        S = m > .5
        cv.line([(24, 6), (26, 70)], 1.1, .35, clip=S)
        cv.line([(8, 40), (20, 48)], 1.1, .35, clip=S)
        if not back:
            pt = cv.cpoly([(22, 50), (40, 48), (42, 66), (24, 68)], 3)
            cv.paint(pt * S, R['tunic'], t0=.5, inkw=1.2, depth=3, sigma=1, seed=42)
            ph = (((cv.xs + cv.ys) % 4) < 2) * cv.ring(cv.cpoly([(25, 52.5), (38, 51), (39.5, 63.5), (26.5, 65)], 3), 1)
            cv.tone(ph, (96, 66, 40), .7)
    elif key == 'linen':
        cv = Cv(base, (2, 0, 2, 0), ink)
        m = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=1).astype(float), .9)
        cv.out[:] = 0
        cv.paint(m, R['cream'], t0=.5 + dk, bev=.28, depth=9, sigma=2.4, inkw=2.1, seed=43)
        for pts in ([(10, 30), (16, 60)], [(30, 20), (34, 66)]):
            cv.line(pts, 1.1, .3, rgb=(170, 150, 120), clip=m > .5)
    else:
        cv = Cv(base, (0, 0, 6 if not back else 0, 0), ink)
        m = nd.gaussian_filter(cv.A.astype(float), .7)
        cv.out[:] = 0
        cv.paint(m, R['tpants'], t0=.52 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.1, seed=44)
        cv.line([(36, 8), (40, 70)], 1.2, .45, clip=m > .5)
        if not back:
            st = cv.poly([(0, 38), (47, 34), (47, 39), (0, 43)]) * (m > .5)
            cv.paint(st, R['lth'], t0=.42, inkw=1.0, depth=2, sigma=.8, seed=45)
            pk = cv.cpoly([(30, 30), (49, 30), (51, 50), (32, 52)], 3)
            cv.paint(pk, R['lth'], t0=.58, bev=.3, inkw=1.5, depth=4, sigma=1.1, seed=46)
            cv.paint(cv.cpoly([(30, 30), (49, 30), (49, 36), (40, 39), (31, 36)], 3), R['lth'], t0=.68, inkw=1.2, depth=3, sigma=.9, seed=47)
            cv.paint(cv.disc(40, 36, 1.6), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=.7, depth=2, sigma=.6)
    return cv

SPLIT = 44
def make_shin(key, base, back, pants, feet):
    ink = INK[key]
    dk = -0.12 if back else 0.0
    pad = {'cloth': (3, 0, 3, 0), 'linen': (4, 0, 4, 0), 'trail': (4, 0, 3, 0)}[key]
    cv = Cv(base, pad, ink)
    xs, ys = cv.xs, cv.ys
    A = cv.A
    SK = skin_ramp()
    base_layer = cv.base.copy()
    cv.out[:] = 0
    # leg column (straight continuation of the trouser leg) and the base foot
    leg_col = cv.cpoly([(3, 4), (8, 0), (38, 0), (43, 4), (43, 40), (41, 80), (9, 80), (5, 40)], 4)
    leg_col = np.maximum(leg_col, nd.gaussian_filter((A & (ys < SPLIT)).astype(float), .7))
    foot = cv.cpoly([(8, 66), (34, 62), (44, 70), (53, 78), (55, 86), (52, 91), (6, 91), (4, 80)], 6)
    def base_boot():
        bl = base_layer.copy(); bl[ys < SPLIT, 3] = 0
        comp(cv.out, bl[..., :3], bl[..., 3] / 255.0)
    def base_trouser(y1):
        m = leg_col * (ys < y1) + leg_col * 0
        m = m * smooth((y1 + .5 - ys) / 1.5)
        cv.paint(m, R['base'], t0=.5 + dk, bev=.25, depth=8, sigma=2, inkw=2.0, seed=50, ink=BINK)
    # ---------------- feet
    if key == 'trail' and feet:
        # tall knee boots with a folded cuff
        boot = np.maximum(nd.gaussian_filter((A & (ys > 8)).astype(float), .8), cv.cpoly([(2, 8), (44, 8), (44, 60), (6, 60)], 3))
        cv.paint(boot, R['lth'], t0=.5 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.2, seed=51)
        S = boot > .5
        cuff = cv.cpoly([(-3, 2), (8, -1), (40, -1), (47, 3), (46, 16), (0, 17)], 4)
        cv.paint(cuff, R['lth'], t0=.62 + dk, bev=.32, depth=5, sigma=1.5, inkw=2.0, seed=52)
        for y in (34, 50):
            cv.line([(30, y), (40, y + 4)], 1.4, .95, rgb=(226, 206, 160), clip=S)
            cv.line([(40, y), (30, y + 4)], 1.4, .95, rgb=(226, 206, 160), clip=S)
        for y in (22, 42, 62):
            pass
        for y in (26, 58):
            cv.paint(cv.poly([(4, y), (44, y - 1), (44, y + 4), (4, y + 5)]) * S, R['lth'], t0=.3 + dk, inkw=1.0, depth=2, sigma=.7, seed=53)
            cv.paint(cv.poly([(12, y - 1), (18, y - 1), (18, y + 5), (12, y + 5)]), lambda t: BRASS * (0.8 + 0.35 * np.clip(t, 0, 1)[..., None]), inkw=1, depth=2, sigma=.6)
        sole = S & (ys >= 85)
        cv.tone(nd.gaussian_filter(sole.astype(float), .5), (40, 26, 18), .9)
        cv.line([(4, 84.5), (54, 84.5)], 1.0, .9, clip=S)
        return cv
    if feet and key == 'cloth':
        y_leg = 70
    elif feet and key == 'linen':
        y_leg = 66
    else:
        y_leg = None
    # ---------------- legs (above the foot)
    if pants:
        if key == 'cloth':
            pm = nd.gaussian_filter((nd.binary_dilation(leg_col > .5, iterations=2) & (ys < 30)).astype(float), .8)
            if feet or True:
                # bare calf below the roll
                calf = cv.cpoly([(8, 26), (38, 26), (37, 56), (34, 74), (12, 74), (9, 56)], 4) * ((ys < SPLIT + 2) if not feet else 1)
                cv.paint(calf, SK, t0=.5 + dk, bev=.25, depth=7, sigma=2, inkw=1.9, seed=54)
            cv.paint(pm, R['cpants'], t0=.52 + dk, bev=.3, depth=8, sigma=2.2, inkw=2.0, seed=55)
            roll = cv.cpoly([(1, 22), (45, 22), (46, 33), (0, 33)], 3)
            cv.paint(roll, R['cpants'], t0=.64 + dk, bev=.3, depth=4, sigma=1.2, inkw=1.8, seed=56)
            cv.line([(2, 27.5), (44, 27.5)], 1.0, .5, clip=roll > .5)
        elif key == 'linen':
            yb = 64 if not feet else 70
            pm = cv.cpoly([(2, 4), (8, 0), (38, 0), (44, 4), (46, 40), (48, yb), (0, yb), (2, 40)], 4)
            cv.paint(pm, R['cream'], t0=.5 + dk, bev=.28, depth=8, sigma=2.2, inkw=2.0, seed=57)
            cv.line([(0, yb - 5), (48, yb - 5)], 1.0, .5, rgb=(170, 150, 120), clip=pm > .5)
            cv.line([(14, 10), (10, yb - 8)], 1.0, .3, rgb=(170, 150, 120), clip=pm > .5)
            cv.line([(32, 14), (38, yb - 8)], 1.0, .3, rgb=(170, 150, 120), clip=pm > .5)
        else:
            pm = leg_col * (ys < SPLIT + 3)
            cv.paint(pm, R['tpants'], t0=.52 + dk, bev=.3, depth=8, sigma=2.2, inkw=2.0, seed=58)
            cv.line([(36, 2), (38, SPLIT)], 1.2, .45, clip=pm > .5)
    # ---------------- feet that are not tall boots
    if not feet:
        # base boots below; for linen the trouser covers the boot shaft
        tmp = cv.out.copy(); cv.out[:] = 0
        base_boot()
        comp(cv.out, tmp[..., :3], tmp[..., 3] / 255.0)
        return cv
    tmp = cv.out.copy(); cv.out[:] = 0
    if key == 'cloth':
        if not pants:
            base_trouser(y_leg)
        # ankle (skin under the ties when bare) handled by the calf above; wrapped foot
        fw = cv.cpoly([(8, 64), (34, 62), (42, 68), (53, 78), (55, 86), (52, 91), (6, 91), (5, 78)], 6)
        cv.paint(fw, R['tunic'], t0=.48 + dk, bev=.3, depth=7, sigma=2, inkw=2.0, seed=59)
        S = fw > .5
        for k_ in range(5):
            x0 = 6 + k_ * 10
            cv.line([(x0, 92), (x0 + 12, 62)], 1.1, .5, clip=S)
        cv.tone(nd.gaussian_filter((S & (ys >= 86)).astype(float), .5), (120, 92, 58), .8)
        tmp2 = cv.out.copy()
        cv.out[:] = 0
        comp(cv.out, tmp2[..., :3], tmp2[..., 3] / 255.0)
        comp(cv.out, tmp[..., :3], tmp[..., 3] / 255.0)
        # criss-cross ties up the ankle (over the leg / calf)
        for y in (46, 54, 62):
            cv.paint(cv.stroke([(9, y + 6), (38, y)], 2.6) * (cv.out[..., 3] > 128), R['rope'], t0=.55, inkw=.8, depth=1.5, sigma=.6, seed=60)
            cv.paint(cv.stroke([(9, y), (38, y + 6)], 2.6) * (cv.out[..., 3] > 128), R['rope'], t0=.6, inkw=.8, depth=1.5, sigma=.6, seed=61)
        return cv
    # linen sandals
    if not pants:
        base_trouser(y_leg)
    ank = cv.cpoly([(12, 56), (36, 56), (36, 70), (44, 74), (53, 80), (54, 86), (8, 86), (10, 70)], 6)
    cv.paint(ank, SK, t0=.52 + dk, bev=.28, depth=6, sigma=1.8, inkw=1.9, seed=62)
    sole = cv.cpoly([(5, 85), (54, 85), (56, 88), (53, 91), (6, 91), (4, 88)], 3)
    cv.paint(sole, R['lth'], t0=.55, inkw=1.4, depth=2, sigma=.7, seed=63)
    for pts, w_ in (([(30, 85), (44, 72)], 3.6), ([(46, 85), (50, 79)], 3.0), ([(10, 74), (38, 72)], 3.4)):
        cv.paint(cv.stroke(pts, w_) * (ank > .5), R['lth'], t0=.5, inkw=.9, depth=1.5, sigma=.6, seed=64)
    comp(cv.out, tmp[..., :3], tmp[..., 3] / 255.0)
    return cv

# ================================================================= HANDS
def make_glove(key, base, back):
    ink = INK[key]
    dk = -0.12 if back else 0.0
    SK = skin_ramp()
    pad = {'cloth': (2, 2, 2, 2), 'linen': (8, 6, 10, 4), 'trail': (3, 3, 3, 2)}[key]
    cv = Cv(base, pad, ink)
    xs, ys = cv.xs, cv.ys
    hand = nd.gaussian_filter(cv.A.astype(float), .7)
    cv.out[:] = 0
    if key == 'cloth':
        cv.paint(hand, SK, t0=.52 + dk, bev=.28, depth=7, sigma=2, inkw=2.0, seed=70, ink=np.array([96, 56, 36.]))
        wrap = hand * (cv.poly([(-4, 18), (40, 10), (44, 34), (0, 40)]) > .5)
        cv.paint(wrap, R['tunic'], t0=.56 + dk, bev=.28, depth=4, sigma=1.2, inkw=1.6, seed=71)
        for k_ in range(4):
            cv.line([(-2, 22 + k_ * 5), (44, 14 + k_ * 5)], 1.0, .45, clip=wrap > .5)
    elif key == 'linen':
        cv.paint(hand, SK, t0=.52 + dk, bev=.28, depth=7, sigma=2, inkw=2.0, seed=72, ink=np.array([96, 56, 36.]))
        sl = cv.cpoly([(2, 0), (24, -4), (40, 8), (50, 24), (44, 32), (28, 34), (8, 36), (-6, 30), (-4, 14)], 6)
        cv.paint(sl, R['cream'], t0=.54 + dk, bev=.3, depth=7, sigma=2, inkw=2.1, seed=73)
        S = sl > .5
        cv.paint(cv.stroke([(-5, 30), (8, 35), (28, 33), (45, 30), (49, 23)], 4.2) * S, R['blue'], t0=.55, inkw=1.0, depth=2, sigma=.7, seed=74)
        cv.line([(10, 6), (14, 30)], 1.1, .35, rgb=(170, 150, 120), clip=S)
        cv.line([(26, 4), (34, 28)], 1.1, .35, rgb=(170, 150, 120), clip=S)
    else:
        cv.paint(hand, R['tpants'], t0=.48 + dk, bev=.3, depth=7, sigma=2, inkw=2.0, seed=75)
        br = cv.cpoly([(-2, 0), (24, -3), (40, 10), (42, 28), (28, 34), (2, 32), (-4, 16)], 5)
        br = br * (np.maximum(hand, cv.cpoly([(-2, 0), (24, -3), (42, 12), (42, 30), (0, 32)], 4)) > .5)
        cv.paint(br, R['lth'], t0=.52 + dk, bev=.32, depth=6, sigma=1.8, inkw=2.0, seed=76)
        S = br > .5
        for (a_, b_) in (((-2, 12), (40, 8)), ((-2, 24), (42, 20))):
            cv.paint(cv.stroke([a_, b_], 3.2) * S, R['lth'], t0=.28 + dk, inkw=.8, depth=1.5, sigma=.5, seed=77)
        cv.line([(2, 4), (30, 0)], 1.0, .6, rgb=(196, 150, 96), clip=S)
    return cv

# ================================================================= build + pack
FEET = {'cloth': 'shoes', 'linen': 'boots', 'trail': 'boots'}
BODY = {'cloth': 'tunic', 'linen': 'vest', 'trail': 'vest'}

def build_frames():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    g = lambda n: np.array(crop(atlas, af, n)).astype(float)
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    for k in SET_NAMES:
        hs = make_heads(k, heads)
        for n, sfx in (('head', ''), ('head_blink', '_blink'), ('head_hurt', '_hurt')):
            F['head_%s_cap%s' % (k, sfx)] = (hs[n][1], n)
        F['vest_%s_%s' % (k, BODY[k])] = (make_vest(k, g('vest')), 'vest')
        for s, back in (('f', False), ('b', True)):
            F['thigh_%s_%s_pants' % (s, k)] = (make_thigh(k, g('thigh_' + s), back), 'thigh_' + s)
            sh = g('shin_' + s)
            F['shin_%s_%s_pants' % (s, k)] = (make_shin(k, sh, back, True, False), 'shin_' + s)
            F['shin_%s_%s_%s' % (s, k, FEET[k])] = (make_shin(k, sh, back, False, True), 'shin_' + s)
            F['shin_%s_%s_pants_%s' % (s, k, FEET[k])] = (make_shin(k, sh, back, True, True), 'shin_' + s)
            F['forearm_%s_%s_gloves' % (s, k)] = (make_glove(k, g('forearm_' + s), back), 'forearm_' + s)
    return atlas, af, F

def mine(name):
    return any(('_%s_' % k) in name for k in SET_NAMES)

def pack(F, atlas, af):
    rig = json.load(open(os.path.join(RIG, 'rig.json')))
    allswaps = {n for lst in rig.get('swaps', {}).values() for n in lst}
    missing = [n for n in F if n not in allswaps]
    assert not missing, 'swap names must already exist in rig.json: %s' % missing
    keep = {n: v for n, v in af['frames'].items() if not mine(n)}
    old = [n for n in af['frames'] if mine(n)]
    for n in old:   # clear the old pixels
        f = af['frames'][n]['frame']
        atlas.paste(Image.new('RGBA', (f['w'], f['h'])), (f['x'], f['y']))
    bottom = max(v['frame']['y'] + v['frame']['h'] for v in keep.values())
    x, y, rowh = 0, bottom + 6, 0
    pos = {}
    for name, (cv, base) in F.items():
        w_, h_ = cv.W, cv.H
        if x + w_ > atlas.width: x, y, rowh = 0, y + rowh + 6, 0
        pos[name] = (x, y); x += w_ + 6; rowh = max(rowh, h_)
    need = y + rowh + 4
    big = Image.new('RGBA', (atlas.width, need)); big.paste(atlas.crop((0, 0, atlas.width, min(atlas.height, need))), (0, 0)); atlas = big
    frames = dict(keep)
    for name, (cv, base) in F.items():
        x, y = pos[name]
        atlas.paste(Image.new('RGBA', (cv.W, cv.H)), (x, y)); atlas.alpha_composite(cv.image(), (x, y))
        frames[name] = {'frame': {'x': x, 'y': y, 'w': cv.W, 'h': cv.H}, 'rotated': False, 'trimmed': False,
                        'spriteSourceSize': {'x': 0, 'y': 0, 'w': cv.W, 'h': cv.H}, 'sourceSize': {'w': cv.W, 'h': cv.H},
                        'pivot': cv.pivot(af['frames'][base]['pivot'])}
    # keep the original key order: existing names stay where they were
    order = list(af['frames'].keys()) + [n for n in frames if n not in af['frames']]
    af['frames'] = {n: frames[n] for n in order if n in frames}
    af['meta']['size'] = {'w': atlas.width, 'h': atlas.height}
    atlas.save(os.path.join(RIG, 'atlas.png'))
    json.dump(af, open(os.path.join(RIG, 'atlas.json'), 'w'), indent=1)

def full(k):
    return {'head': 'head_%s_cap' % k, 'vest': 'vest_%s_%s' % (k, BODY[k]),
            'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k,
            'shin_f': 'shin_f_%s_pants_%s' % (k, FEET[k]), 'shin_b': 'shin_b_%s_pants_%s' % (k, FEET[k]),
            'forearm_f': 'forearm_f_%s_gloves' % k, 'forearm_b': 'forearm_b_%s_gloves' % k}

def items_of(k):
    return [('%s cap' % k, {'head': 'head_%s_cap' % k}),
            ('%s %s' % (k, BODY[k]), {'vest': 'vest_%s_%s' % (k, BODY[k])}),
            ('%s pants' % k, {'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k, 'shin_f': 'shin_f_%s_pants' % k, 'shin_b': 'shin_b_%s_pants' % k}),
            ('%s %s' % (k, FEET[k]), {'shin_f': 'shin_f_%s_%s' % (k, FEET[k]), 'shin_b': 'shin_b_%s_%s' % (k, FEET[k])}),
            ('%s gloves' % k, {'forearm_f': 'forearm_f_%s_gloves' % k, 'forearm_b': 'forearm_b_%s_gloves' % k}),
            ('full %s' % k, full(k))]

def preview(out_dir=PREV, extra=False):
    import render_clip as rc
    r = rc.Rig('hero')
    os.makedirs(out_dir, exist_ok=True)
    bg = (206, 228, 190, 255); INK_TXT = (60, 40, 20, 255)
    def wear(pose, sw):
        p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p
    idle = rc.sample(r.clips['idle_1'], 0) if 'idle_1' in r.clips else {'a': {}}
    cv_ = (300, 340); ft = (150, 325)
    def label(im, text, x, y): ImageDraw.Draw(im).text((x + 10, y + 8), text, fill=INK_TXT)
    for k in SET_NAMES:
        items = [('base', {})] + items_of(k)
        sheet = Image.new('RGBA', (cv_[0] * 4, cv_[1] * 2), bg)
        for i, (nm, sw) in enumerate(items):
            x, y = (i % 4) * cv_[0], (i // 4) * cv_[1]
            sheet.paste(rc.tile(r, wear(idle, sw), 300, cv_, ft, bg), (x, y)); label(sheet, nm, x, y)
        for j, nm in enumerate(('head_%s_cap_blink' % k, 'head_%s_cap_hurt' % k)):
            t = rc.tile(r, wear(idle, {'head': nm}), 300, cv_, ft, bg)
            sheet.paste(t.crop((50, 0, 250, 175)), (3 * cv_[0] + j * 150 - 50 if j else 3 * cv_[0] - 50 + 0, cv_[1] + 150))
        label(sheet, 'blink / hurt', 3 * cv_[0], cv_[1])
        sheet.convert('RGB').save(os.path.join(out_dir, '%s_items_v2.png' % k))
    row = [('base', {}), ('cloth', full('cloth')), ('linen', full('linen')), ('trail', full('trail')), ('leather', L.LEATHER_FULL), ('hide', H.HIDE_FULL)]
    sheet = Image.new('RGBA', (cv_[0] * len(row), cv_[1]), bg)
    for i, (nm, sw) in enumerate(row):
        sheet.paste(rc.tile(r, wear(idle, sw), 300, cv_, ft, bg), (i * cv_[0], 0)); label(sheet, nm, i * cv_[0], 0)
    sheet.convert('RGB').save(os.path.join(out_dir, 'hero_sets_v2.png'))
    sheet.convert('L').convert('RGB').save(os.path.join(out_dir, 'hero_sets_v2_grey.png'))
    # in-game size strip (colour over grey)
    small = Image.new('RGBA', (110 * len(row), 260), bg)
    for i, (nm, sw) in enumerate(row):
        t = rc.tile(r, wear(idle, sw), 100, (110, 130), (55, 122), bg)
        small.paste(t, (i * 110, 0)); small.paste(t.convert('L').convert('RGBA'), (i * 110, 130))
    small.convert('RGB').save(os.path.join(out_dir, 'hero_sets_v2_small.png'))
    c = r.clips['walk']; Ln = rc.length(c) or 1
    tcv = (220, 240); tft = (105, 225)
    frames = []
    for t in range(0, int(Ln * 2), 40):
        f = Image.new('RGBA', (tcv[0] * len(row), tcv[1]), bg)
        for i, (nm, sw) in enumerate(row):
            f.paste(rc.tile(r, wear(rc.sample(c, t % Ln), sw), 200, tcv, tft, bg), (i * tcv[0], 0))
        frames.append(f.convert('RGB'))
    frames[0].save(os.path.join(out_dir, 'hero_sets_v2.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0)
    if extra:
        names = [n for n in ('idle_1', 'walk', 'slash', 'smash', 'cast', 'jump') if n in r.clips]
        for k in SET_NAMES:
            rows = []
            for cl in names:
                c = r.clips[cl]; Ln = rc.length(c) or 1; n = 8
                ts = [Ln * i / n for i in range(n)] if c['loop'] else [Ln * i / (n - 1) for i in range(n)]
                rw = Image.new('RGBA', (tcv[0] * n, tcv[1]), bg)
                for i, t in enumerate(ts):
                    rw.paste(rc.tile(r, wear(rc.sample(c, t), full(k)), 200, tcv, tft, bg), (i * tcv[0], 0))
                label(rw, '%s: %s' % (k, cl), 0, 0); rows.append(rw)
            big = Image.new('RGBA', (rows[0].width, sum(x.height for x in rows)), bg); y = 0
            for rw in rows: big.paste(rw, (0, y)); y += rw.height
            big.convert('RGB').save('/workspace/meadows-sets-scratch/clips_%s.png' % k)

if __name__ == '__main__':
    atlas, af, F = build_frames()
    pack(F, atlas, af)
    print('frames', len(F))
    if '--preview' in sys.argv: preview(extra='--clips' in sys.argv); print('previews written')
