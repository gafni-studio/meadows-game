#!/usr/bin/env python3
"""Hero Leather2 armor set (Dec 2026): a redesign of Leather with its own silhouette -- the BRIGAND / SCOUT.
Live Leather is NOT touched; these are NEW frames under the set name 'leather2' (same item names: cap, vest, pants, boots, gloves).

  leather2 = oxblood-brown (cordovan) leather with black straps, steel rivets and brass buckles; teal goggle glass.
    cap     close-fitting aviator helmet: tall seamed dome, hanging ear flap, a strap band round the brow and a pair of
            brass goggles pushed up on the front of the dome (hair no longer shows on top).  The cap also owns the SHOULDER
            PAULDRON + stand collar, drawn on the rig part 'scarf' as scarf_leather2_cap
    vest    fitted jerkin with front lacing, crossed bandolier strap and sternum buckle, black belt with brass buckle and a
            belt pouch, and a skirt of rounded leather tabs (pteruges) hanging to mid-thigh
    pants   close-cut dark breeches with a thigh strap + buckle and a stitched knee patch
    boots   knee-high riding boots, folded cuff, two brass-buckled straps
    gloves  long gauntlets: flared cuff with a strap + buckle, steel knuckle studs

  frames (new):
    head_leather2_cap, head_leather2_cap_blink, head_leather2_cap_hurt
    scarf_leather2_cap                       (pauldron + collar; shown on part 'scarf' when the leather2 cap is worn)
    vest_leather2_vest_noscarf               (the neckline is covered by the collar; no baked-scarf version)
    thigh_f_leather2_pants, thigh_b_leather2_pants
    shin_f_leather2_pants, shin_f_leather2_boots, shin_f_leather2_pants_boots   (+ shin_b_ ...)
    forearm_f_leather2_gloves, forearm_b_leather2_gloves

Run:  python3 art-direction/chibi/tools/hero_leather2.py [--test]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import RIG, PREV, crop
import hero_sets_v2 as S
import hero_starter as ST
from hero_sets_v2 import Cv, R, comp, curve, ramp_of, skin_ramp, masks_head, BRASS
from hero_hide2 import strokes, sd

LEA = ramp_of([(0, (44, 20, 16)), (.28, (92, 40, 28)), (.55, (134, 66, 42)), (.8, (172, 100, 60)), (1, (208, 138, 88))])
DEEP = ramp_of([(0, (28, 14, 14)), (.3, (58, 30, 26)), (.6, (92, 52, 40)), (1, (128, 78, 58))])      # breeches / boots: darker
BLK = ramp_of([(0, (12, 12, 16)), (.5, (40, 38, 46)), (1, (88, 84, 98))])
STEEL = ramp_of([(0, (70, 78, 92)), (.5, (150, 162, 178)), (1, (232, 240, 248))])
GLASS = ramp_of([(0, (24, 82, 96)), (.5, (70, 168, 176)), (1, (176, 236, 232))])
BR = ramp_of([(0, (120, 86, 36)), (.5, (214, 172, 84)), (1, (250, 232, 164))])
INK = np.array([30., 14., 12.])
BINK = np.array([10., 10., 14.])
STITCH = (232, 196, 144)

def lea(cv, m, ramp=LEA, t0=.52, depth=9, bev=.3, seed=1, inkw=2.2, ink=INK, wear=True, out=None, noise=.012):
    cv.paint(m, ramp, t0=t0, bev=bev, depth=depth, sigma=2.2, inkw=inkw, seed=seed, noise=noise, ink=ink, out=out)
    if wear:
        strokes(cv, m, ramp, seed=seed + 7, n=int((m > .5).sum() / 40), length=(3, 6), ang=60, spread=40, ranges=((0, .2), (.85, 1.0)), alpha=.28, w=.9)

def rivet(cv, x, y, r=1.7, out=None):
    cv.paint(cv.disc(x, y, r), STEEL, t0=.55, inkw=.7, depth=1.6, sigma=.5, noise=0, ink=BINK, out=out)

def buckle(cv, x, y, w=8, h=9, out=None, ang=0):
    fr = cv.ell(x, y, w / 2, h / 2, ang) - cv.ell(x, y, w / 2 - 2.0, h / 2 - 2.0, ang)
    cv.paint(np.clip(fr, 0, 1), BR, t0=.55, inkw=.9, depth=2, sigma=.6, noise=0, ink=np.array([70., 46., 18.]), out=out)
    cv.paint(cv.stroke([(x - w / 2 + 1, y), (x + 1, y)], 1.4), BR, t0=.6, inkw=.5, depth=1, sigma=.5, noise=0, ink=np.array([70., 46., 18.]), out=out)

def seam(cv, pts, mask, period=4.6, rgb=STITCH, a=.9, out=None):
    ST.stitches(cv, pts, mask, period=period, rgb=rgb, a=a)

# ================================================================= HEAD
LAST_OV = None
HEM = [(160, 66), (132, 64), (106, 70), (92, 82), (80, 90), (58, 92), (36, 98), (16, 106), (-2, 104)]

def hem_y(xs):
    pts = sorted(curve(HEM, 8))
    px = np.array([p[0] for p in pts]); py = np.array([p[1] for p in pts])
    order = np.argsort(px); return np.interp(xs, px[order], py[order])

def make_heads(heads):
    arrs = {n: np.array(im).astype(float) for n, im in heads.items()}
    union = np.zeros(arrs['head'].shape[:2], bool)
    for a_ in arrs.values(): union |= masks_head(a_.astype(np.uint8))[0]
    pad = (10, 14, 8, 10)
    cv = Cv(np.dstack([np.zeros(union.shape + (3,)), union * 255.0]), pad, INK)
    cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    hy = hem_y(xs)
    dome = cv.ell(82, 64, 79, 62) > .5
    shell = dome & (ys < hy) & (xs < 164)
    shell = nd.gaussian_filter(nd.binary_opening(shell, iterations=2).astype(float), 1.3) > .5
    ov = np.zeros((cv.H, cv.W, 4))
    # ear flap (hangs from the hem, covers the ear)
    flap = cv.cpoly([(34, 90), (84, 90), (88, 112), (80, 134), (62, 142), (44, 136), (34, 116)], 8)
    lea(cv, flap, LEA, t0=.46, depth=8, seed=3, out=ov)
    fh = flap > .5
    cv.paint(cv.stroke([(40, 124), (50, 136), (62, 138), (74, 130), (82, 116)], 3.4) * fh, BLK, t0=.5, inkw=1.2, depth=1.5, sigma=.6, noise=0, ink=BINK, out=ov)
    rivet(cv, 60, 112, 2.6, out=ov)
    # dome
    sh = nd.gaussian_filter(shell.astype(float), .8)
    lea(cv, sh, LEA, t0=.52, depth=16, bev=.34, seed=5, inkw=2.4, out=ov)
    hs = shell
    # panel seams from the crown + stitches
    for pts in ([(80, 2), (66, 30), (52, 60), (46, 90)], [(80, 2), (98, 28), (112, 52), (118, 66)], [(80, 2), (80, 40), (82, 70)]):
        cv.paint(cv.stroke(pts, 1.6) * hs, DEEP, t0=.3, inkw=.4, depth=1, sigma=.5, noise=0, ink=INK, out=ov)
        seam(cv, [(p[0] + 2, p[1]) for p in pts], hs)
    cv.paint(cv.disc(80, 6, 3.4) * hs, BR, t0=.6, inkw=1.0, depth=2, sigma=.6, noise=0, ink=np.array([70., 46., 18.]), out=ov)
    # brow strap band following the hem
    band_pts = [(p[0], p[1] - 9) for p in HEM[:6]]
    band = cv.stroke(band_pts, 10.5, n=8) * hs
    cv.paint(band, BLK, t0=.5, bev=.3, depth=4, sigma=1.4, inkw=1.5, seed=6, noise=.004, ink=BINK, out=ov)
    cv.paint(cv.stroke([(p[0], p[1] - 12) for p in HEM[:5]], 1.0) * (band > .5), BLK, t0=.95, inkw=.2, depth=.6, noise=0, out=ov)
    # goggles pushed up on the dome front
    lx, ly = 124, 44
    cv.paint(cv.ell(lx + 3, ly, 22, 22, 0), BLK, t0=.5, inkw=1.6, depth=4, sigma=1.4, noise=.004, ink=BINK, out=ov)      # rubber surround
    rim = cv.ell(lx + 3, ly, 17.5, 17.5)
    cv.paint(rim, BR, t0=.55, bev=.3, depth=4, sigma=1.2, inkw=1.2, seed=8, noise=0, ink=np.array([70., 46., 18.]), out=ov)
    glass = cv.ell(lx + 3, ly, 12.5, 12.5)
    cv.paint(glass, GLASS, t0=.45, bev=.35, depth=9, sigma=2.2, inkw=1.2, seed=9, noise=0, ink=np.array([16., 48., 56.]), out=ov)
    cv.tone(cv.stroke([(lx - 4, ly - 5), (lx + 2, ly - 9), (lx + 9, ly - 8)], 2.0) * (glass > .5), (240, 252, 248), .85, out=ov)
    cv.tone(cv.disc(lx + 12, ly + 6, 2.0) * (glass > .5), (220, 248, 242), .6, out=ov)
    rivet(cv, lx + 3, ly - 19.5, 1.7, out=ov); rivet(cv, lx + 3, ly + 19.5, 1.7, out=ov)
    # outputs
    global LAST_OV
    LAST_OV = (cv, ov)
    res = {}
    hairs = {n: masks_head(a_.astype(np.uint8))[1] for n, a_ in arrs.items()}
    for name, a_ in arrs.items():
        c2 = Cv(a_, pad, INK)
        hair = np.zeros(c2.A.shape, bool); hair[cv.t:cv.t + cv.h0, cv.l:cv.l + cv.w0] = hairs[name]
        c2.out[((ys < hy + 1) | (ys < 40)) & (xs < 168), 3] = 0          # nothing of the base head above the cap line (no hair spikes / outline specks)
        comp(c2.out, ov[..., :3], ov[..., 3] / 255.0)
        res[name] = c2
    return res

# ================================================================= PAULDRON + COLLAR (rig part 'scarf')
MOFF = (24, 8)
def make_mantle():
    W_, H_ = 140, 80
    cv = Cv(np.zeros((H_, W_, 4)), (0, 0, 0, 0), INK)
    cv.l, cv.t = MOFF; cv.xs = cv.xs - MOFF[0]; cv.ys = cv.ys - MOFF[1]
    xs, ys = cv.xs, cv.ys
    # stand collar round the neck
    collar = cv.cpoly([(34, 6), (46, -2), (70, -2), (82, 8), (84, 24), (70, 30), (50, 30), (36, 24)], 6)
    hole = cv.ell(58, 3, 17, 7)
    lea(cv, collar * (1 - hole * .0), BLK, t0=.5, depth=8, seed=11, inkw=2.0, ink=BINK, wear=False, noise=.004)
    chard = collar > .5
    cv.paint(cv.stroke([(36, 24), (50, 29), (70, 29), (82, 24)], 3.0) * chard, LEA, t0=.5, inkw=1.2, depth=2, sigma=.8, noise=.004, ink=INK)
    cv.paint(cv.ell(58, 4, 16, 6.5) * chard, skin_ramp(), t0=.4, inkw=1.3, depth=3, sigma=1.2, noise=0, ink=np.array([96., 56., 36.]))
    buckle(cv, 76, 18, 7, 8)
    # pauldron: one rounded shoulder dome over a segmented lame, black piping, steel rivets
    lame = cv.cpoly([(-2, 42), (46, 42), (46, 54), (38, 60), (22, 62), (6, 60), (-2, 54)], 6)
    lea(cv, lame, DEEP, t0=.56, depth=6, seed=22, inkw=2.2, wear=False)
    lh = lame > .5
    for x in (10, 22, 34):
        cv.paint(cv.stroke([(x, 44), (x + 1, 61)], 1.3) * lh, LEA, t0=.25, inkw=.3, depth=1, noise=0, ink=INK)
    cv.paint(cv.stroke([(0, 58), (22, 61), (44, 57)], 2.4) * lh, BLK, t0=.5, inkw=.6, depth=1.2, noise=0, ink=BINK)
    dome = cv.cpoly([(-4, 44), (-3, 28), (8, 17), (26, 15), (40, 24), (47, 38), (45, 46), (20, 49), (0, 48)], 7)
    lea(cv, dome, LEA, t0=.6, depth=11, bev=.34, seed=21, inkw=2.3, wear=True)
    dh = dome > .5
    cv.paint(cv.stroke([(-2, 44), (22, 49), (46, 44)], 3.6) * dh, BLK, t0=.5, bev=.3, depth=2, sigma=1, inkw=.7, noise=0, ink=BINK)
    seam(cv, [(4, 31), (16, 24), (32, 26), (41, 36)], dh, period=4.2)
    for (x, y) in ((6, 40), (24, 42), (40, 38)): rivet(cv, x, y, 1.7)
    cv.paint(cv.disc(24, 21, 2.4) * dh, BR, t0=.6, inkw=.8, depth=1.6, noise=0, ink=np.array([70., 46., 18.]))
    return cv

# ================================================================= VEST (jerkin + tabs)
def make_vest(base):
    F = ST.scarf_footprint(base)
    pad = (8, 0, 8, 10)
    cv = Cv(base, pad, INK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    body = cv.cpoly([(34, 0), (76, 0), (88, 10), (97, 24), (99, 44), (97, 70), (94, 96), (94, 108), (8, 108), (4, 96), (4, 70), (6, 44), (10, 24), (20, 10)], 6)
    lea(cv, body, LEA, t0=.5, depth=14, bev=.32, seed=41, inkw=2.3)
    hard = body > .5
    # darker side panels + centre lacing placket
    cv.tone(cv.cpoly([(4, 40), (26, 40), (24, 108), (4, 108)], 4) * hard, (60, 28, 22), .28)
    cv.tone(cv.cpoly([(80, 40), (98, 40), (98, 108), (82, 108)], 4) * hard, (60, 28, 22), .22)
    pl = cv.cpoly([(54, 4), (68, 4), (68, 100), (54, 100)], 3) * hard
    cv.paint(pl, DEEP, t0=.4, bev=.2, depth=3, sigma=1.2, inkw=1.2, noise=.004, ink=INK)
    for y in range(12, 96, 11):
        cv.paint(cv.disc(57, y, 1.6), BR, t0=.5, inkw=.6, depth=1.2, noise=0, ink=np.array([70., 46., 18.])); cv.paint(cv.disc(65, y, 1.6), BR, t0=.5, inkw=.6, depth=1.2, noise=0, ink=np.array([70., 46., 18.]))
        cv.paint(cv.stroke([(57, y), (65, y + 6)], 1.2) * (pl > .5), CORD_R if False else BLK, t0=.8, inkw=.3, depth=.5, noise=0, ink=BINK)
    # shoulder seams
    seam(cv, [(18, 24), (30, 30), (40, 44)], hard); seam(cv, [(92, 24), (82, 30), (74, 44)], hard)
    # bandolier strap, upper-left shoulder to lower-right hip, with pouch loops + buckle
    strap = cv.stroke([(14, 22), (40, 44), (70, 72), (96, 98)], 10.0, n=8) * hard
    cv.paint(strap, BLK, t0=.5, bev=.3, depth=4, sigma=1.4, inkw=1.4, seed=43, noise=.004, ink=BINK)
    for t in (.3, .55, .8):
        x, y = 14 + 82 * t, 22 + 76 * t
        cv.paint(cv.disc(x, y, 1.7) * (strap > .5), STEEL, t0=.55, inkw=.5, depth=1.5, noise=0, ink=BINK)
    buckle(cv, 44, 48, 9, 10, ang=40)
    # belt + brass buckle + belt pouch
    belt = cv.cpoly([(4, 96), (96, 94), (96, 108), (4, 110)], 3) * hard
    cv.paint(belt, BLK, t0=.5, bev=.3, depth=5, sigma=1.4, inkw=1.6, seed=44, noise=.004, ink=BINK)
    cv.paint(cv.cpoly([(54, 94), (70, 94), (70, 109), (54, 109)], 2) * (belt > .5), BR, t0=.55, bev=.3, depth=3, sigma=1, inkw=1.4, noise=0, ink=np.array([70., 46., 18.]))
    cv.paint(cv.cpoly([(58, 98), (66, 98), (66, 105), (58, 105)], 2) * (belt > .5), BLK, t0=.4, inkw=1.0, depth=2, noise=0, ink=BINK)
    # tabs (pteruges): rounded flaps hanging from the belt, back row first
    tabs_back, tabs_front = [], []
    for k, x0 in enumerate(range(2, 98, 12)):
        L_ = 126 + (3 if k % 2 else 0) - (2 if x0 > 80 else 0)
        tab = cv.cpoly([(x0, 106), (x0 + 12, 106), (x0 + 12.5, L_ - 5), (x0 + 6, L_ + 1), (x0 - .5, L_ - 5)], 4)
        (tabs_back if k % 2 else tabs_front).append((tab, x0, L_))
    for grp, sd_ in ((tabs_back, 51), (tabs_front, 61)):
        for tab, x0, L_ in grp:
            lea(cv, tab, LEA, t0=.5 - (.05 if grp is tabs_back else 0), depth=6, seed=sd_ + int(x0), inkw=2.0, wear=False)
            th = tab > .5
            cv.paint(cv.stroke([(x0 + 2, L_ - 4), (x0 + 6, L_ - 1), (x0 + 10, L_ - 4)], 1.5) * th, DEEP, t0=.3, inkw=.3, depth=1, noise=0, ink=INK)
            cv.paint(cv.disc(x0 + 6, 113, 1.4) * th, STEEL, t0=.55, inkw=.5, depth=1.2, noise=0, ink=BINK)
    # belt over tabs again (tabs hang under the belt)
    cv.paint(belt, BLK, t0=.5, bev=.3, depth=5, sigma=1.4, inkw=1.6, seed=44, noise=.004, ink=BINK)
    cv.paint(cv.cpoly([(54, 94), (70, 94), (70, 109), (54, 109)], 2) * (belt > .5), BR, t0=.55, bev=.3, depth=3, sigma=1, inkw=1.4, noise=0, ink=np.array([70., 46., 18.]))
    cv.paint(cv.cpoly([(58, 98), (66, 98), (66, 105), (58, 105)], 2) * (belt > .5), BLK, t0=.4, inkw=1.0, depth=2, noise=0, ink=BINK)
    pouch = cv.cpoly([(76, 100), (92, 100), (93, 118), (84, 122), (75, 118)], 4)
    lea(cv, pouch, DEEP, t0=.55, depth=5, seed=47, inkw=1.9, wear=False)
    cv.paint(cv.cpoly([(75, 100), (93, 100), (93, 108), (84, 113), (75, 108)], 3), LEA, t0=.5, bev=.3, depth=3, sigma=1, inkw=1.6, noise=.004, ink=INK)
    buckle(cv, 84, 113, 4.5, 4.5)
    return cv

# ================================================================= LEGS / FEET / HANDS
def make_thigh(base, back):
    dk = -.1 if back else 0.0
    cv = Cv(base, (3, 0, 4, 2), INK); cv.out[:] = 0
    m = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=1).astype(float), .8)
    lea(cv, m, DEEP, t0=.5 + dk, depth=10, seed=61 + back, inkw=2.1, wear=True)
    hard = m > .5
    seam(cv, [(8, 4), (7, 30), (8, 54), (9, 70)] if back else [(40, 4), (42, 30), (41, 54), (40, 70)], hard, period=4.4)
    strap = cv.cpoly([(2, 40), (46, 38), (46, 50), (2, 52)], 3) * hard
    cv.paint(strap, BLK, t0=.5, bev=.3, depth=4, sigma=1.3, inkw=1.4, noise=.004, ink=BINK)
    buckle(cv, 33, 45, 7.5, 9)
    patch = cv.cpoly([(10, 60), (36, 59), (38, 70), (22, 76), (8, 70)], 4) * hard
    cv.paint(patch, LEA, t0=.46 + dk, bev=.3, depth=5, sigma=1.4, inkw=1.4, noise=.01, ink=INK)
    seam(cv, [(13, 63), (22, 61), (34, 63), (35, 69), (22, 73), (12, 68)], patch > .5, period=3.8)
    return cv

SPLIT = 44
def make_shin(base, back, pants, feet):
    """upper layer (leather2 breeches or the base trouser) first, then the lower layer (leather2 boot or the base boot) over it"""
    dk = -.1 if back else 0.0
    cv = Cv(base, (8, 0, 6, 0), INK)
    xs, ys = cv.xs, cv.ys; A = cv.A
    base_layer = cv.base.copy()
    # ---- upper
    cv.out[:] = 0
    if pants:
        leg = cv.cpoly([(3, 0), (46, 0), (46, 40), (44, 56), (4, 56), (2, 40)], 4)
        leg = np.maximum(leg, nd.gaussian_filter((A & (ys < SPLIT + 2)).astype(float), .7)) * (ys < 56)
        lea(cv, leg, DEEP, t0=.52 + dk, depth=9, seed=75 + back, inkw=2.1, wear=True)
        hard = leg > .5
        seam(cv, [(8, 2), (7, 20), (8, 40)] if back else [(40, 2), (42, 20), (41, 40)], hard, period=4.4)
    else:
        tr = base_layer.copy(); tr[ys >= SPLIT, 3] = 0
        comp(cv.out, tr[..., :3], tr[..., 3] / 255.0)
    upper = cv.out.copy()
    # ---- lower
    cv.out[:] = 0
    if feet:
        sole_foot = nd.gaussian_filter((A & (ys >= 54)).astype(float), .7)
        shaft = cv.cpoly([(4, 30), (46, 30), (49, 44), (47, 62), (45, 70), (5, 70), (3, 44)], 5)
        boot = np.maximum(sole_foot, shaft)
        lea(cv, boot, DEEP, t0=.52 + dk, depth=9, seed=71 + back, inkw=2.1, wear=True)
        hard = boot > .5
        cuff = cv.cpoly([(-2, 22), (6, 18), (44, 18), (52, 22), (52, 36), (46, 40), (4, 40), (-2, 36)], 5)
        lea(cv, cuff, LEA, t0=.54 + dk, depth=7, seed=72 + back, inkw=2.0, wear=False)
        seam(cv, [(4, 36), (26, 38), (48, 35)], cuff > .5, period=4.2)
        for y in (48, 60):
            st = cv.cpoly([(2, y - 4), (49, y - 5), (49, y + 3), (2, y + 4)], 3) * hard
            cv.paint(st, BLK, t0=.5, bev=.3, depth=3, sigma=1, inkw=1.3, noise=.004, ink=BINK)
            buckle(cv, 38, y, 7, 8)
        sole = hard * (ys >= 86)
        cv.tone(nd.gaussian_filter(sole.astype(float), .5), (22, 12, 12), .9)
        cv.tone(cv.stroke([(8, 76), (30, 74), (46, 78)], 2.2) * hard, (12, 12, 16), .8)
    else:
        bl = base_layer.copy(); bl[ys < SPLIT, 3] = 0
        comp(cv.out, bl[..., :3], bl[..., 3] / 255.0)
    lower = cv.out.copy()
    cv.out[:] = upper
    comp(cv.out, lower[..., :3], lower[..., 3] / 255.0)
    return cv

def make_glove(base, back):
    dk = -.1 if back else 0.0
    cv = Cv(base, (7, 5, 7, 2), INK)
    xs, ys = cv.xs, cv.ys
    hand = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=1).astype(float), .8)
    cv.out[:] = 0
    lea(cv, hand, LEA, t0=.5 + dk, depth=8, seed=81 + back, inkw=2.0, wear=True)
    hard = hand > .5
    # steel knuckle studs
    for (x, y) in ((16, 40), (23, 40), (30, 42)):
        rivet(cv, x, y, 1.4)
    cuff = cv.cpoly([(-8, 8), (6, 2), (38, 2), (52, 8), (50, 26), (40, 31), (6, 31), (-8, 26)], 5)
    lea(cv, cuff, DEEP, t0=.52 + dk, depth=6, seed=82 + back, inkw=2.0, wear=False)
    st = cv.cpoly([(-4, 14), (48, 12), (48, 22), (-4, 24)], 3) * (cuff > .5)
    cv.paint(st, BLK, t0=.5, bev=.3, depth=3, sigma=1, inkw=1.2, noise=.004, ink=BINK)
    buckle(cv, 38, 17.5, 6.5, 8)
    return cv

# ================================================================= build + pack
def build():
    atlas, af = ST.load()
    g = lambda n: np.array(crop(atlas, af, n)).astype(float)
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    hs = make_heads(heads)
    for n, sfx in (('head', ''), ('head_blink', '_blink'), ('head_hurt', '_hurt')):
        F['head_leather2_cap' + sfx] = (hs[n], n)
    F['vest_leather2_vest_noscarf'] = (make_vest(g('vest')), 'vest')
    for s_, back in (('f', False), ('b', True)):
        F['thigh_%s_leather2_pants' % s_] = (make_thigh(g('thigh_' + s_), back), 'thigh_' + s_)
        for nm, pa, fe in (('pants', True, False), ('boots', False, True), ('pants_boots', True, True)):
            F['shin_%s_leather2_%s' % (s_, nm)] = (make_shin(g('shin_' + s_), back, pa, fe), 'shin_' + s_)
        F['forearm_%s_leather2_gloves' % s_] = (make_glove(g('forearm_' + s_), back), 'forearm_' + s_)
    return atlas, af, F

LEATHER2_FULL = {'head': 'head_leather2_cap', 'scarf': 'scarf_leather2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_leather2_vest_noscarf',
                 'thigh_f': 'thigh_f_leather2_pants', 'thigh_b': 'thigh_b_leather2_pants',
                 'shin_f': 'shin_f_leather2_pants_boots', 'shin_b': 'shin_b_leather2_pants_boots',
                 'forearm_f': 'forearm_f_leather2_gloves', 'forearm_b': 'forearm_b_leather2_gloves'}

def full_set():
    atlas, af, F = build()
    mant = make_mantle()
    vp = af['frames']['vest']['pivot']; vf = af['frames']['vest']['frame']
    mpv = {'x': round((vp['x'] * vf['w'] + MOFF[0]) / mant.W, 4), 'y': round((vp['y'] * vf['h'] + MOFF[1]) / mant.H, 4)}
    F['scarf_leather2_cap'] = (mant, 'scarf')
    return atlas, af, F, mpv

def inject(r, F, mpv=None):
    for n, (cv, base) in F.items():
        r.cache[n] = cv.image()
        pv = mpv if n.startswith('scarf_') else cv.pivot(r.frames[base]['pivot'])
        r.frames[n] = {'frame': {'w': cv.W, 'h': cv.H}, 'pivot': pv}

def run():
    atlas, af, F, mpv = full_set()
    for n, (cv, b) in F.items(): cv.pivot_same = (lambda cv_: (lambda src: cv_.pivot(src['pivot'])))(cv)
    F['scarf_leather2_cap'][0].pivot_same = lambda src: mpv
    ST.pack(F, set(F), side=True)
    swaps = {}
    for n in F:
        if n.startswith('head'): part = 'head'
        elif n.startswith('vest'): part = 'vest'
        elif n.startswith('scarf'): part = 'scarf'
        else: part = n.rsplit('_leather2', 1)[0]
        swaps.setdefault(part, []).append(n)
    ST.add_swaps(swaps)
    return F

if __name__ == '__main__':
    if '--test' in sys.argv:
        sys.path.insert(0, '/workspace/meadows-sets-scratch')
        from ph import *
        atlas, af, F, mpv = full_set(); r = rc.Rig('hero'); inject(r, F, mpv)
        sel = sys.argv[sys.argv.index('--test') + 1:]
        tiles = [render(r, LEATHER2_FULL, c, t) for c, t in (('idle_v2', 0), ('walk_v2', 150), ('run_v2', 100), ('slash', 140))]
        s = Image.new('RGB', (480 * 4, 640)); [s.paste(t, (i * 480, 0)) for i, t in enumerate(tiles)]; s.save('/workspace/meadows-sets-scratch/l2_test.png')
        big = render(r, LEATHER2_FULL, 'idle_v2', 0, h=1100, canvas=(800, 1100), feet=(400, 1060))
        big.save('/workspace/meadows-sets-scratch/l2_big.png')
        print('ok')
    else:
        F = run(); print('frames', len(F))
