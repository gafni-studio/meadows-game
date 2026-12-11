#!/usr/bin/env python3
"""Hero Hide2 armor set (Dec 2026): a redesign of Hide so it no longer reads as Leather.  Hide itself is live and is NOT touched;
these are NEW frames under the set name 'hide2' (same item names as hide: cap, vest, pants, boots, gloves).

  hide2 = beast-pelt hunter: dark chestnut shaggy fur with cream tufted trim and bone toggles.
    cap     pelt hood with two pointed ears + fur ruff round the face; the hood also owns the fur MANTLE over the shoulders
            (the mantle is drawn on the rig part 'scarf', which sits above the upper arms, as scarf_hide2_cap)
    vest    sleeveless pelt vest with a cream fur chest panel, cord lacing + bone toggles, rope belt, ragged hem
    pants   shaggy pelt trousers with a tufted cream seam along the outer leg and cord lashings
    boots   mid-calf pelt boots with a big flared cream fur cuff
    gloves  pelt mitts with fluffy flared fur cuffs

  frames (new):
    head_hide2_cap, head_hide2_cap_blink, head_hide2_cap_hurt
    scarf_hide2_cap                       (the mantle; shown on part 'scarf' when the hide2 cap is worn)
    vest_hide2_vest_noscarf               (neckline for the mantle; there is no baked-scarf version)
    thigh_f_hide2_pants, thigh_b_hide2_pants
    shin_f_hide2_pants, shin_f_hide2_boots, shin_f_hide2_pants_boots   (+ shin_b_ ...)
    forearm_f_hide2_gloves, forearm_b_hide2_gloves

Run:  python3 art-direction/chibi/tools/hero_hide2.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import RIG, PREV, crop
import hero_sets_v2 as S
import hero_starter as ST
from hero_sets_v2 import Cv, R, comp, curve, ramp_of, skin_ramp, masks_head

PELT = ramp_of([(0, (44, 27, 18)), (.3, (76, 49, 30)), (.55, (110, 72, 42)), (.8, (144, 100, 58)), (1, (180, 134, 84))])
TAN = ramp_of([(0, (150, 118, 82)), (.45, (206, 178, 136)), (.8, (234, 216, 180)), (1, (250, 240, 214))])
INK = np.array([38, 22, 14.])
TANINK = np.array([110, 80, 52.])
BONE = np.array([238, 228, 200.])
CORD = np.array([218, 194, 146.])
SKINK = np.array([96, 56, 36.])

def sd(hard):
    return nd.distance_transform_edt(hard) - nd.distance_transform_edt(~hard)

def shaggy(m, amp=1.6, seed=1, sigma=1.7, stretch=(1.0, 1.0)):
    """ragged, tufted edge: move the boundary by smooth noise"""
    hard = m > .5
    rng = np.random.default_rng(seed)
    n = nd.gaussian_filter(rng.standard_normal(m.shape), (sigma * stretch[0], sigma * stretch[1])); n /= n.std() + 1e-6
    h2 = (sd(hard) + amp * n) > 0
    return nd.gaussian_filter(h2.astype(float), .55)

def strokes(cv, mask, ramp, seed=1, n=None, length=(4, 8), ang=100.0, spread=25.0, ranges=((0, .3), (.7, 1.0)), alpha=.55, w=1.0):
    """short hair strokes inside mask, lighter or darker than the fill"""
    hard = mask > .5
    ys, xs = np.where(hard)
    if len(ys) == 0: return
    rng = np.random.default_rng(seed)
    n = n or int(len(ys) / 11)
    SSx = 3
    lay = Image.new('RGBA', (cv.W * SSx, cv.H * SSx))
    d = ImageDraw.Draw(lay)
    for _ in range(n):
        i = rng.integers(len(ys)); x, y = xs[i] + rng.uniform(-.5, .5), ys[i] + rng.uniform(-.5, .5)
        a = math.radians(ang + rng.uniform(-spread, spread)); L = rng.uniform(*length)
        lo, hi = ranges[rng.integers(len(ranges))]
        col = ramp(np.array([rng.uniform(lo, hi)]))[0]
        d.line([(x * SSx, y * SSx), ((x + math.cos(a) * L) * SSx, (y + math.sin(a) * L) * SSx)], fill=(int(col[0]), int(col[1]), int(col[2]), 255), width=max(1, int(w * SSx)))
    lay = np.array(lay.resize((cv.W, cv.H), Image.LANCZOS)).astype(float)
    comp(cv.out, lay[..., :3], lay[..., 3] / 255.0 * alpha * np.clip(mask, 0, 1))

def fur(cv, m, ramp=PELT, t0=.52, seed=1, amp=1.6, ink=INK, ang=100, n=None, rng_=((0, .3), (.72, 1.0)), depth=7, bev=.28, inkw=2.0, al=.42, shag=True):
    mm = shaggy(m, amp, seed) if shag else m
    cv.paint(mm, ramp, t0=t0, bev=bev, depth=depth, sigma=2.0, inkw=inkw, seed=seed, noise=.01, ink=ink)
    strokes(cv, mm, ramp, seed=seed + 1, ang=ang, ranges=rng_, alpha=al, n=n)
    return mm

def tuft_row(cv, pts, w, seed=3, ramp=TAN, clip=None, size=(3.0, 5.0)):
    """a row of overlapping fur tufts along a curve (cream fur trim)"""
    c = curve(pts, 12); rng = np.random.default_rng(seed)
    m = cv.stroke(pts, w)
    for (x, y) in c[::2]:
        m = np.maximum(m, cv.disc(x + rng.uniform(-.6, .6), y + rng.uniform(-.6, .6), rng.uniform(*size)))
    return np.clip(m, 0, 1) * (1 if clip is None else clip)

def bone(cv, x, y, ang=0, L=9, W_=3.0, out=None):
    a = math.radians(ang); c, s = math.cos(a), math.sin(a)
    p0, p1 = (x - c * L / 2, y - s * L / 2), (x + c * L / 2, y + s * L / 2)
    m = cv.stroke([p0, p1], W_)
    for p in (p0, p1):
        for k in (-1, 1):
            m = np.maximum(m, cv.disc(p[0] - s * k * W_ * .55, p[1] + c * k * W_ * .55, W_ * .62))
    cv.paint(m, ramp_of([(0, (170, 150, 118)), (.5, (232, 220, 190)), (1, (252, 246, 228))]), t0=.6, inkw=1.0, depth=2, sigma=.7, ink=np.array([96, 70, 44.]), noise=0, out=out)

# ================================================================= HEAD (hood)
OPEN = [(166, 40), (152, 50), (130, 56), (110, 64), (98, 80), (92, 98), (88, 116), (90, 134)]

def make_heads(heads):
    arrs = {n: np.array(im).astype(float) for n, im in heads.items()}
    union = np.zeros(arrs['head'].shape[:2], bool)
    for a_ in arrs.values(): union |= masks_head(a_.astype(np.uint8))[0]
    pad = (10, 34, 8, 0)
    cv = Cv(np.dstack([np.zeros(union.shape + (3,)), union * 255.0]), pad, INK)
    cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    oc = curve(OPEN, 8)
    oy = np.array([p[1] for p in oc]); ox = np.array([p[0] for p in oc])
    cut_x = np.interp(ys, oy, ox, left=999, right=ox[-1])
    behind = (xs < cut_x) | (ys < 44)
    hem = 120 + (xs - 6) * 0.10                     # back edge of the hood (sits above the nape)
    region = (ys < hem) & behind & (xs < 168)
    head = nd.binary_dilation(cv.A, iterations=3)
    shell = nd.binary_fill_holes(head & region)
    shell |= nd.binary_dilation(shell, iterations=1) & region
    shell = nd.gaussian_filter(nd.binary_opening(shell, iterations=2).astype(float), 1.5) > .5
    # rounded crown so the hood reads as a fitted pelt cap, not a copy of the hair
    crown = cv.ell(80, 70, 76, 60) > .5
    shell = (shell | (crown & region & (ys < 90) & (xs > 4))) & region
    ov = np.zeros((cv.H, cv.W, 4))
    # ears (behind the hood), with an inner ear in cream fur
    for tri_o, tri_i in (([(28, 30), (34, -30), (76, 10)], [(38, 14), (42, -10), (62, 8)]),
                         ([(86, 8), (122, -32), (142, 32)], [(98, 10), (120, -10), (130, 20)])):
        em = cv.cpoly(tri_o, 6) * 1.0
        fur_ = shaggy(em, 1.0, 11)
        cv.paint(fur_, PELT, t0=.5, bev=.3, depth=5, sigma=1.5, inkw=2.0, seed=12, noise=.01, ink=INK, out=ov)
        im_ = cv.cpoly(tri_i, 6) * (fur_ > .5)
        cv.paint(im_, TAN, t0=.56, bev=.3, depth=3, sigma=1.1, inkw=1.2, seed=13, noise=.02, ink=TANINK, out=ov)
    sh = shell.astype(float)
    # hood body
    fur(cv, sh, PELT, t0=.5, seed=21, amp=1.2, ang=118, n=int(sh.sum() / 9), depth=14, bev=.3, inkw=2.2, shag=True)
    return cv, ov, shell, arrs, union

def head_frames(heads):
    cv, ov, shell, arrs, union = make_heads(heads)
    # we need the hood body once (cv.out holds it); build every variant from its own base
    out = {}
    hood = cv.out.copy()
    # open-face fur ruff along the opening
    ruff = tuft_row(cv, [(p[0] - 1, p[1]) for p in OPEN[1:]], 11.0, seed=5, size=(4.4, 6.4)) * (shell | nd.binary_dilation(shell, iterations=5)) 
    ruff_t = np.zeros((cv.H, cv.W, 4))
    cv.paint(ruff, TAN, t0=.6, bev=.32, depth=5, sigma=1.5, inkw=1.5, seed=22, noise=.02, ink=TANINK, out=ruff_t)
    # darker pelt stripe on the crown + bone pin at the side
    bonepin = np.zeros((cv.H, cv.W, 4))
    bone(cv, 40, 72, -25, L=20, W_=5.0, out=bonepin)
    cord = np.zeros((cv.H, cv.W, 4))
    cv.paint(cv.stroke([(33, 66), (30, 80), (34, 92)], 1.8), ramp_of([(0, (150, 120, 80)), (1, (226, 204, 156))]), t0=.6, inkw=.8, depth=1.5, sigma=.6, noise=0, out=cord)
    for name, a_ in arrs.items():
        c2 = Cv(a_, (10, 34, 8, 0), INK)
        gone = cv.A & ((cv.out[..., 3] > 60) | (ov[..., 3] > 60))
        c2.out[gone, 3] = 0
        c2.out[(c2.ys < 40) & (c2.out[..., 3] > 0) & (c2.xs < 150) & (c2.ys < 30), 3] = 0
        comp(c2.out, ov[..., :3], ov[..., 3] / 255.0)
        comp(c2.out, hood[..., :3], hood[..., 3] / 255.0)
        comp(c2.out, bonepin[..., :3], bonepin[..., 3] / 255.0)
        comp(c2.out, cord[..., :3], cord[..., 3] / 255.0)
        comp(c2.out, ruff_t[..., :3], ruff_t[..., 3] / 255.0)
        out[name] = c2
    return out


# ================================================================= MANTLE (rig part 'scarf')
MOFF = (24, 8)                    # mantle canvas origin in vest coordinates
def make_mantle():
    W_, H_ = 140, 80
    cv = Cv(np.zeros((H_, W_, 4)), (0, 0, 0, 0), INK)
    cv.l, cv.t = MOFF; cv.xs = cv.xs - MOFF[0]; cv.ys = cv.ys - MOFF[1]
    xs, ys = cv.xs, cv.ys
    body = cv.cpoly([(26, 6), (82, 6), (96, 16), (108, 32), (110, 50), (72, 58), (36, 60), (0, 56), (-14, 44), (-14, 28), (0, 16)], 8)
    hole = cv.ell(56, 14, 15, 8.5)
    body = body * (1 - hole)
    # hem fur (cream) band along the bottom, scalloped
    hemline = 40 + 6 * np.sin(xs / 7.0) + 3 * np.sin(xs / 3.1 + 1)
    # tufts hanging off the hem
    rng = np.random.default_rng(31)
    tufts = np.zeros_like(body)
    for x in range(-12, 108, 7):
        yb = 54 - (6 if x < 10 else 0) + (3 if 30 < x < 70 else 0) - (8 if x > 90 else 0) + rng.uniform(-2, 2)
        tufts = np.maximum(tufts, cv.cpoly([(x - 4, yb - 8), (x + 4, yb - 8), (x + rng.uniform(-1.5, 1.5), yb + rng.uniform(5, 9))], 3))
    body = np.maximum(body, tufts * (cv.poly([(-14, 30), (110, 30), (110, 80), (-14, 80)]) > .5))
    fur(cv, body, PELT, t0=.5, seed=41, amp=1.3, ang=100, n=int(body.sum() / 8), depth=14, bev=.3, inkw=2.2, shag=True)
    hard = shaggy(body, 1.7, 41) > .5
    # cream fur lower band
    band = hard * ((ys > hemline + 6) | (ys > 44)) * (ys > 36)
    bandm = shaggy(band.astype(float), 1.8, 43) * hard
    cv.paint(bandm, TAN, t0=.58, bev=.3, depth=5, sigma=1.4, inkw=1.6, seed=44, noise=.02, ink=TANINK)
    strokes(cv, bandm, TAN, seed=45, ang=100, ranges=((0, .25), (.8, 1.0)), alpha=.5, n=int(bandm.sum() / 12))
    # neck ruff: cream ring round the opening
    ring = (cv.ell(56, 14, 19.5, 11.5) - cv.ell(56, 14, 14, 7.5)) * (ys > 3)
    cv.paint(shaggy(ring, 1.0, 46), TAN, t0=.6, bev=.32, depth=4, sigma=1.3, inkw=1.5, seed=47, noise=.02, ink=TANINK)
    # bone toggles + cord across the chest opening
    cv.paint(cv.stroke([(70, 30), (84, 36)], 1.6), ramp_of([(0, (150, 120, 80)), (1, (226, 204, 156))]), t0=.6, inkw=.8, depth=1.5, sigma=.6, noise=0)
    bone(cv, 77, 33, 25, L=15, W_=4.2)
    # darker shaggy shoulder line for volume
    cv.tone(cv.stroke([(-4, 30), (20, 22), (44, 24)], 1.2) * hard, (50, 30, 20), .35)
    return cv

def mantle_pivot(cv, vest_pivot_px):
    return {'x': round((vest_pivot_px[0] + MOFF[0]) / cv.W, 4), 'y': round((vest_pivot_px[1] + MOFF[1]) / cv.H, 4)}

# ================================================================= VEST (scarf-free neckline)
def make_vest(base):
    F = ST.scarf_footprint(base)
    pad = (8, 0, 8, 10)
    cv = Cv(base, pad, INK)
    cv.out[:] = 0
    h0, w0 = base.shape[:2]
    big = lambda a: np.pad(a, ((pad[1], pad[3]), (pad[0], pad[2])))
    Fb = big(F); Fd = nd.binary_dilation(Fb, iterations=5)
    A = cv.A & ~big(nd.binary_dilation(F, iterations=4))
    xs, ys = cv.xs, cv.ys
    # sleeveless pelt vest body: the base torso outline, with a ragged lengthened hem
    hemz = cv.cpoly([(2, 100), (100, 100), (103, 124), (96, 128), (88, 120), (80, 129), (70, 121), (62, 130), (52, 122), (44, 130), (34, 122), (26, 129), (16, 121), (8, 128), (0, 122)], 3)
    body = np.maximum(nd.gaussian_filter(A.astype(float), .7), hemz * (ys > 98))
    Y = ST.yoke_shape(cv, 0) * Fd
    Y = nd.gaussian_filter(nd.binary_opening(Y > .5, iterations=2).astype(float), 1.4)
    full = np.maximum(body, Y)
    fur(cv, full, PELT, t0=.46, seed=51, amp=.7, ang=100, n=int(full.sum() / 9), depth=12, bev=.28, inkw=2.2, shag=True)
    hard = full > .5
    # cream fur chest panel with cord lacing + bone toggles
    panel = cv.cpoly([(46, 38), (64, 38), (70, 70), (68, 108), (50, 108), (48, 70)], 8) * hard
    pm = shaggy(panel, 1.3, 52) * hard
    cv.paint(pm, TAN, t0=.52, bev=.3, depth=5, sigma=1.4, inkw=1.7, seed=53, noise=.02, ink=TANINK)
    strokes(cv, pm, TAN, seed=54, ang=95, ranges=((0, .25), (.8, 1.0)), alpha=.5, n=int(pm.sum() / 12))
    for y in (52, 66, 80, 94):
        cv.paint(cv.stroke([(47, y), (68, y + 5)], 1.6) * hard, ramp_of([(0, (120, 90, 56)), (1, (200, 170, 120))]), t0=.6, inkw=.7, depth=1.2, sigma=.5, noise=0)
        cv.paint(cv.stroke([(68, y), (47, y + 5)], 1.6) * hard, ramp_of([(0, (120, 90, 56)), (1, (200, 170, 120))]), t0=.6, inkw=.7, depth=1.2, sigma=.5, noise=0)
    for y in (58, 86):
        bone(cv, 58, y + 2, 90, L=10, W_=3.2)
    # rope belt with a big bone toggle
    belt = cv.poly([(2, 102), (101, 100), (101, 110), (2, 112)]) * hard
    cv.paint(belt, ramp_of([(0, (96, 70, 42)), (.5, (176, 142, 92)), (1, (226, 198, 146))]), t0=.52, inkw=1.4, depth=3, sigma=1, seed=55, noise=.01, ink=INK)
    cv.tone(belt * (((xs * 1.0 - ys * 1.3) % 5) < 1.2), (110, 82, 50), .55)
    bone(cv, 60, 106, 70, L=15, W_=4.4)
    # neckline: skin V under the mantle, cream fur edges
    Ym = Y > .5
    vee = cv.cpoly([(40, 3), (70, 3), (68, 20), (60, 44), (54, 47), (47, 44), (40, 22)], 6) * Ym
    cv.paint(vee, skin_ramp(), t0=.42, bev=.2, depth=5, sigma=1.5, inkw=1.6, seed=56, noise=.004, ink=SKINK)
    for pts in ([(41, 5), (40, 21), (47, 40), (53, 46)], [(69, 5), (68, 19), (61, 38), (56, 46)]):
        m = ST.fur_edge(cv, pts, 5.4, Ym, seed=7)
        cv.paint(m, TAN, t0=.6, bev=.3, depth=3, sigma=1, inkw=1.3, seed=57, noise=.02, ink=TANINK)
    return cv

# ================================================================= LEGS / FEET / HANDS
def base_mask(cv, it=1):
    return nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=it).astype(float), .8)

def make_thigh(base, back):
    dk = -0.12 if back else 0.0
    cv = Cv(base, (3, 0, 4, 2), INK)
    m = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=1).astype(float), .8)
    cv.out[:] = 0
    mm = fur(cv, m, PELT, t0=.5 + dk, seed=61 + back, amp=.6, ang=95, n=int(m.sum() / 15), depth=10, bev=.28, inkw=2.1, shag=True)
    hard = mm > .5
    # a tufted cream seam down the outside of the leg
    if not back:
        seam = tuft_row(cv, [(40, 6), (42, 30), (41, 54), (40, 72)], 4.2, seed=62, size=(2.0, 3.2)) * hard
    else:
        seam = tuft_row(cv, [(8, 6), (6, 30), (7, 54), (8, 72)], 4.0, seed=63, size=(2.0, 3.0)) * hard
    cv.paint(seam, TAN, t0=.58 + dk, bev=.3, depth=3, sigma=1, inkw=1.2, seed=64, noise=.02, ink=TANINK)
    # a bone toggle at the knee strap
    cv.paint(cv.poly([(4, 56), (44, 54), (44, 60), (4, 62)]) * hard, ramp_of([(0, (96, 70, 42)), (.5, (176, 142, 92)), (1, (226, 198, 146))]), t0=.5 + dk, inkw=1.0, depth=2, sigma=.7, noise=0)
    bone(cv, 26, 58, 90, L=9, W_=3.0)
    return cv

SPLIT = 44
def make_shin(base, back, pants, feet):
    dk = -0.12 if back else 0.0
    pad = (8, 0, 6, 0)
    cv = Cv(base, pad, INK)
    xs, ys = cv.xs, cv.ys
    A = cv.A
    base_layer = cv.base.copy()
    cv.out[:] = 0
    # --- lower part (boot) or the base boot
    if feet:
        sole_foot = nd.gaussian_filter((A & (ys >= 52)).astype(float), .7)
        # mid-calf pelt boot: column from the cuff down, plus the base foot
        col = cv.cpoly([(2, 40), (46, 40), (47, 60), (46, 66), (4, 66)], 3)
        boot = np.maximum(sole_foot, col)
        mm = fur(cv, boot, PELT, t0=.5 + dk, seed=71 + back, amp=.55, ang=95, n=int(boot.sum() / 15), depth=9, bev=.28, inkw=2.1, shag=True)
        hard = mm > .5
        # cord lashing + bone toggle over the instep
        for (y0, y1) in ((68, 74), (76, 82)):
            cv.paint(cv.stroke([(8, y0), (40, y1)], 2.4) * hard, ramp_of([(0, (120, 90, 56)), (1, (214, 186, 136))]), t0=.6, inkw=.8, depth=1.5, sigma=.6, noise=0)
        bone(cv, 38, 76, 60, L=9, W_=3.0)
        sole = hard * (ys >= 86)
        cv.tone(nd.gaussian_filter(sole.astype(float), .5), (40, 26, 18), .9)
        # big flared fur cuff
        cuff = cv.cpoly([(-7, 40), (6, 35), (40, 35), (54, 40), (54, 56), (46, 60), (6, 61), (-7, 56)], 5)
        cm = shaggy(cuff, 2.0, 72 + back)
        cv.paint(cm, TAN, t0=.58 + dk, bev=.32, depth=7, sigma=1.8, inkw=1.8, seed=73, noise=.02, ink=TANINK)
        strokes(cv, cm, TAN, seed=74, ang=95, ranges=((0, .25), (.8, 1.0)), alpha=.55, n=int(cm.sum() / 10))
    else:
        bl = base_layer.copy(); bl[ys < SPLIT, 3] = 0
        comp(cv.out, bl[..., :3], bl[..., 3] / 255.0)
    # --- trouser leg above (pelt) or the base trouser
    if pants:
        leg = cv.cpoly([(3, 0), (46, 0), (46, 40), (44, 52), (4, 52), (2, 40)], 4)
        leg = np.maximum(leg, nd.gaussian_filter((A & (ys < SPLIT + 2)).astype(float), .7)) * (ys < (50 if feet else SPLIT + 4))
        tmp = cv.out.copy(); cv.out[:] = 0
        mm = fur(cv, leg, PELT, t0=.5 + dk, seed=75 + back, amp=.55, ang=95, n=int(leg.sum() / 15), depth=9, bev=.28, inkw=2.1, shag=True)
        hard = mm > .5
        for y in (22, 29, 36):
            cv.paint(cv.stroke([(4, y + 5), (46, y - 1)], 2.6) * hard, ramp_of([(0, (120, 90, 56)), (1, (214, 186, 136))]), t0=.6, inkw=.8, depth=1.5, sigma=.6, noise=0)
        lower = cv.out.copy(); cv.out[:] = tmp
        comp(cv.out, lower[..., :3], lower[..., 3] / 255.0)
    else:
        tr = base_layer.copy(); tr[ys >= SPLIT, 3] = 0
        comp(cv.out, tr[..., :3], tr[..., 3] / 255.0)
    return cv

def make_glove(base, back):
    dk = -0.12 if back else 0.0
    cv = Cv(base, (7, 5, 7, 2), INK)
    xs, ys = cv.xs, cv.ys
    hand = nd.gaussian_filter(nd.binary_dilation(cv.A, iterations=1).astype(float), .8)
    cv.out[:] = 0
    mm = fur(cv, hand, PELT, t0=.5 + dk, seed=81 + back, amp=.5, ang=95, n=int(hand.sum() / 15), depth=8, bev=.28, inkw=2.0, shag=True)
    hard = mm > .5
    for y in (36, 44):
        cv.paint(cv.stroke([(2, y + 3), (40, y - 2)], 2.2) * hard, ramp_of([(0, (120, 90, 56)), (1, (214, 186, 136))]), t0=.6, inkw=.7, depth=1.2, sigma=.5, noise=0)
    cuff = cv.cpoly([(-7, 10), (6, 4), (38, 3), (50, 9), (50, 24), (40, 29), (6, 30), (-7, 24)], 5)
    cm = shaggy(cuff, 1.8, 82 + back)
    cv.paint(cm, TAN, t0=.58 + dk, bev=.32, depth=6, sigma=1.6, inkw=1.7, seed=83, noise=.02, ink=TANINK)
    strokes(cv, cm, TAN, seed=84, ang=90, ranges=((0, .25), (.8, 1.0)), alpha=.55, n=int(cm.sum() / 10))
    return cv

# ================================================================= build + pack
def build():
    atlas, af = ST.load()
    g = lambda n: np.array(crop(atlas, af, n)).astype(float)
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    hs = head_frames(heads)
    for n, sfx in (('head', ''), ('head_blink', '_blink'), ('head_hurt', '_hurt')):
        F['head_hide2_cap' + sfx] = (hs[n], n)
    F['vest_hide2_vest_noscarf'] = (make_vest(g('vest')), 'vest')
    for s_, back in (('f', False), ('b', True)):
        F['thigh_%s_hide2_pants' % s_] = (make_thigh(g('thigh_' + s_), back), 'thigh_' + s_)
        for nm, pa, fe in (('pants', True, False), ('boots', False, True), ('pants_boots', True, True)):
            F['shin_%s_hide2_%s' % (s_, nm)] = (make_shin(g('shin_' + s_), back, pa, fe), 'shin_' + s_)
        F['forearm_%s_hide2_gloves' % s_] = (make_glove(g('forearm_' + s_), back), 'forearm_' + s_)
    return atlas, af, F

HIDE2_FULL = {'head': 'head_hide2_cap', 'scarf': 'scarf_hide2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_hide2_vest_noscarf',
              'thigh_f': 'thigh_f_hide2_pants', 'thigh_b': 'thigh_b_hide2_pants',
              'shin_f': 'shin_f_hide2_pants_boots', 'shin_b': 'shin_b_hide2_pants_boots',
              'forearm_f': 'forearm_f_hide2_gloves', 'forearm_b': 'forearm_b_hide2_gloves'}

def run():
    atlas, af, F = build()
    for n, (cv, b) in F.items(): cv.pivot_same = (lambda cv_, b_: (lambda src: cv_.pivot(src['pivot'])))(cv, b)
    mant = make_mantle()
    vp = af['frames']['vest']['pivot']; vf = af['frames']['vest']['frame']
    mpv = mantle_pivot(mant, (vp['x'] * vf['w'], vp['y'] * vf['h']))
    F['scarf_hide2_cap'] = (mant, 'scarf')
    mant.pivot_same = lambda src: mpv
    ST.pack(F, set(F))
    swaps = {}
    for n in F:
        part = 'scarf' if n.startswith('scarf_') else n.split('_hide2')[0] if n.startswith(('head', 'vest')) else None
        if n.startswith('head'): part = 'head'
        elif n.startswith('vest'): part = 'vest'
        elif n.startswith('scarf'): part = 'scarf'
        else: part = n.rsplit('_hide2', 1)[0]
        swaps.setdefault(part, []).append(n)
    ST.add_swaps(swaps)
    return F

if __name__ == '__main__':
    F = run(); print('frames', len(F))
