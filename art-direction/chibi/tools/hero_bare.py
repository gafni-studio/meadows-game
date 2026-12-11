#!/usr/bin/env python3
"""Hero BARE look (Dec 2026): what the hero shows when NOTHING is equipped: bare skin, plain pale-blue cotton shorts,
bare feet, bare arms and hands, bare head (the hair), NO bandana.  All frames are NEW names (nothing existing is touched).

  head_bare, head_bare_blink, head_bare_hurt   byte-identical copies of head, head_blink, head_hurt (the base head is already hair only)
  vest_bare                 bare torso: neck, shoulders, chest, belly, waistband + hip of the shorts   (same size + pivot as vest)
  vest_bare_belted          bare torso + a plain brown belt, NO shorts: for 'vest slot empty, legs slot worn'
  upperarm_f_bare, upperarm_b_bare   bare upper arms (the base upper arm is a white shirt sleeve; the rig had NO upperarm swap
                                    before, rig.json gets a new 'upperarm_f' / 'upperarm_b' swaps list)
  thigh_f_bare, thigh_b_bare         bare thighs with the shorts leg on the top half
  shin_f_bare, shin_b_bare           bare shin and bare foot
  forearm_f_bare, forearm_b_bare     bare forearm and fist (holds the sword exactly where the glove did)

Show scarf_none + scarf_tail_none with it (no bandana).

Run:  python3 art-direction/chibi/tools/hero_bare.py
"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import RIG, PREV, crop
import hero_sets_v2 as S
import hero_starter as ST
from hero_sets_v2 import Cv, R, comp, curve, ramp_of, skin_ramp

SK = skin_ramp()
SKINK = np.array([50., 28., 20.])
SHORTS = ramp_of([(0, (70, 100, 146)), (.35, (112, 150, 194)), (.65, (156, 190, 222)), (1, (214, 232, 246))])
BAND = ramp_of([(0, (52, 78, 122)), (.5, (84, 118, 168)), (1, (150, 182, 216))])
SINK = np.array([34., 52., 86.])

def g(atlas, af, n): return np.array(crop(atlas, af, n)).astype(float)

def skin_paint(cv, m, t0=.5, dk=0.0, depth=10, sigma=2.4, seed=1, inkw=2.6):
    cv.paint(m, SK, t0=t0 + dk, bev=.42, depth=depth, sigma=sigma, inkw=inkw, seed=seed, noise=.006, ink=SKINK)

# ------------------------------------------------------------------ torso + shorts hip
def make_vest(base, belted=False):
    cv = Cv(base, (0, 0, 0, 0), SKINK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    torso = cv.cpoly([(44, -2), (70, -2), (71, 8), (80, 15), (87, 26), (88, 44), (86, 70), (84, 92), (82, 104), (30, 104), (21, 92), (21, 70), (21, 44), (24, 28), (32, 17), (42, 8)], 6)
    skin_paint(cv, torso, t0=.5, depth=12, sigma=3, seed=5)
    hard = torso > .5
    cv.line([(46, 15), (53, 19), (62, 19), (69, 15)], 1.1, .22, rgb=(120, 70, 50), clip=hard)
    cv.line([(58, 44), (68, 49), (80, 46)], 1.2, .24, rgb=(120, 70, 50), clip=hard)
    cv.line([(66, 60), (70, 76), (68, 90)], 1.1, .16, rgb=(120, 70, 50), clip=hard)
    cv.tone(cv.disc(65, 79, 1.5), (128, 76, 56), .6)
    if belted:
        # vest slot empty but legs slot worn: a plain brown belt closes the torso above the trousers, no shorts
        belt = cv.cpoly([(20, 92), (88, 92), (88, 106), (20, 106)], 3)
        BELT = ramp_of([(0, (40, 24, 16)), (.5, (96, 62, 38)), (1, (156, 108, 66))])
        cv.paint(belt, BELT, t0=.5, bev=.3, depth=5, sigma=1.4, inkw=2.2, seed=9, noise=.01, ink=np.array([30., 18., 12.]))
        cv.paint(cv.cpoly([(60, 92), (74, 92), (74, 106), (60, 106)], 2), ramp_of([(0, (120, 86, 36)), (.5, (214, 172, 84)), (1, (250, 232, 164))]), t0=.55, inkw=1.4, depth=3, sigma=1, noise=0, ink=np.array([70., 46., 18.]))
        cv.paint(cv.cpoly([(64, 96), (70, 96), (70, 102), (64, 102)], 2), BELT, t0=.3, inkw=.8, depth=1, noise=0, ink=np.array([30., 18., 12.]))
        return cv
    # shorts: waistband flush with the torso, body flaring over the hips
    hip = cv.cpoly([(21, 96), (87, 96), (88, 108), (89, 117), (74, 122), (34, 122), (18, 117), (19, 108)], 6) * (ys > 94)
    cv.paint(hip, SHORTS, t0=.5, bev=.34, depth=9, sigma=2.6, inkw=2.6, seed=6, noise=.006, ink=SINK)
    band = cv.cpoly([(20, 88), (87, 88), (87, 101), (20, 101)], 3)
    cv.paint(band, BAND, t0=.55, bev=.3, depth=5, sigma=1.6, inkw=2.2, seed=7, noise=.005, ink=SINK)
    cv.line([(36, 94), (46, 95)], 1.0, .35, rgb=(214, 232, 246), clip=band > .5)
    cv.paint(cv.ell(70, 96, 3.0, 3.0), BAND, t0=.7, inkw=1.2, depth=2, sigma=.8, seed=8, noise=0, ink=SINK)
    cv.line([(70, 99), (74, 110)], 1.3, .6, rgb=(214, 232, 246), clip=hip > .5)
    cv.line([(34, 118), (36, 108)], 1.0, .3, rgb=(60, 90, 140), clip=hip > .5)
    cv.line([(54, 121), (54, 108)], 1.0, .3, rgb=(60, 90, 140), clip=hip > .5)
    return cv

# ------------------------------------------------------------------ arms
def make_upperarm(base, back):
    dk = -.14 if back else 0.0
    cv = Cv(base, (0, 0, 0, 0), SKINK); cv.out[:] = 0
    m = nd.gaussian_filter(nd.binary_erosion(cv.A, iterations=2).astype(float), 1.2)
    skin_paint(cv, m, dk=dk, depth=8, sigma=2.2, seed=11 + back)
    hard = m > .5
    cv.line([(18, 38), (22, 52)], 1.0, .2, rgb=(120, 70, 50), clip=hard)
    return cv

def make_forearm(base, back):
    dk = -.14 if back else 0.0
    cv = Cv(base, (0, 0, 0, 0), SKINK); cv.out[:] = 0
    A = nd.binary_opening(cv.A, iterations=2)
    lab, n = nd.label(A)
    if n > 1: A = lab == (1 + int(np.argmax(nd.sum(A, lab, range(1, n + 1)))))
    tube = cv.cpoly([(8, 4), (27, 4), (28, 28), (6, 28)], 4) > .5
    A = (A & (cv.ys >= 24)) | tube
    m = nd.gaussian_filter(nd.binary_closing(A, iterations=2).astype(float), .8)
    skin_paint(cv, m, dk=dk, depth=8, sigma=2.0, seed=21 + back, inkw=2.6)
    hard = m > .5
    cv.line([(8, 24), (26, 26)], 1.0, .25, rgb=(120, 70, 50), clip=hard)
    for pts in ([(10, 41), (26, 42)], [(10, 47), (25, 48)], [(11, 53), (22, 54)]):
        cv.line(pts, 1.1, .55, rgb=(104, 60, 42), clip=hard)
    cv.line([(30, 26), (36, 33), (35, 42)], 1.1, .55, rgb=(104, 60, 42), clip=hard)
    return cv

# ------------------------------------------------------------------ legs
def make_thigh(base, back):
    dk = -.14 if back else 0.0
    cv = Cv(base, (4, 3, 4, 2), SKINK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    leg = nd.gaussian_filter(nd.binary_erosion(cv.A, iterations=1).astype(float), 1.0)
    leg *= (ys < 74)
    skin_paint(cv, leg, dk=dk, depth=9, sigma=2.2, seed=31 + back)
    sh = cv.cpoly([(-1, -1), (46, -1), (48, 20), (48, 34), (45, 46), (22, 50), (1, 46), (-2, 34), (-2, 20)], 5) * (ys < 50)
    cv.paint(sh, SHORTS, t0=.5 + dk, bev=.34, depth=8, sigma=2.4, inkw=2.4, seed=33 + back, noise=.006, ink=SINK)
    hardsh = sh > .5
    cv.line([(8, 38), (22, 44), (38, 38)], 1.0, .35, rgb=(60, 90, 140), clip=hardsh)
    cv.line([(14, 8), (16, 24)], 1.0, .25, rgb=(60, 90, 140), clip=hardsh)
    return cv

def make_shin(base, back):
    dk = -.14 if back else 0.0
    cv = Cv(base, (3, 0, 3, 4), SKINK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    legm = cv.cpoly([(3, -2), (43, -2), (41, 22), (38, 46), (36, 62), (10, 64), (8, 46), (5, 22)], 6)
    foot = cv.cpoly([(6, 66), (30, 60), (40, 66), (49, 76), (54, 84), (52, 89), (46, 91), (6, 91), (2, 84)], 6)
    m = np.maximum(legm, foot)
    skin_paint(cv, m, dk=dk, depth=8, sigma=2.0, seed=41 + back, inkw=2.4)
    hard = m > .5
    for x0, x1 in ((42, 41), (46, 46), (50, 51)):
        cv.line([(x0, 82), (x1, 90)], 1.0, .4, rgb=(104, 60, 42), clip=hard)
    cv.line([(18, 56), (22, 58)], 1.0, .25, rgb=(120, 70, 50), clip=hard)
    return cv

def build():
    atlas, af = ST.load()
    F = {}
    for n, sfx in (('head', ''), ('head_blink', '_blink'), ('head_hurt', '_hurt')):
        im = crop(atlas, af, n)
        cv = Cv(np.array(im).astype(float), (0, 0, 0, 0), SKINK); cv.out = cv.base.copy()
        F['head_bare' + sfx] = (cv, n)
    F['vest_bare'] = (make_vest(g(atlas, af, 'vest')), 'vest')
    F['vest_bare_belted'] = (make_vest(g(atlas, af, 'vest'), belted=True), 'vest')
    for s_, back in (('f', False), ('b', True)):
        F['upperarm_%s_bare' % s_] = (make_upperarm(g(atlas, af, 'upperarm_' + s_), back), 'upperarm_' + s_)
        F['forearm_%s_bare' % s_] = (make_forearm(g(atlas, af, 'forearm_' + s_), back), 'forearm_' + s_)
        F['thigh_%s_bare' % s_] = (make_thigh(g(atlas, af, 'thigh_' + s_), back), 'thigh_' + s_)
        F['shin_%s_bare' % s_] = (make_shin(g(atlas, af, 'shin_' + s_), back), 'shin_' + s_)
    return F

BARE_FULL = {'head': 'head_bare', 'scarf': 'scarf_none', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_bare',
             'upperarm_f': 'upperarm_f_bare', 'upperarm_b': 'upperarm_b_bare', 'forearm_f': 'forearm_f_bare', 'forearm_b': 'forearm_b_bare',
             'thigh_f': 'thigh_f_bare', 'thigh_b': 'thigh_b_bare', 'shin_f': 'shin_f_bare', 'shin_b': 'shin_b_bare'}

def inject(r, F):
    for n, (cv, base) in F.items():
        r.cache[n] = cv.image()
        r.frames[n] = {'frame': {'w': cv.W, 'h': cv.H}, 'pivot': cv.pivot(r.frames[base]['pivot'])}

def run():
    F = build()
    for n, (cv, b) in F.items(): cv.pivot_same = (lambda cv_: (lambda src: cv_.pivot(src['pivot'])))(cv)
    ST.pack(F, set(F), side=True)
    adds = {}
    for n in F:
        part = n.split('_bare')[0]
        adds.setdefault(part, []).append(n)
    ST.add_swaps(adds)
    return F

if __name__ == '__main__':
    if '--test' in sys.argv:
        import render_clip as rc
        from PIL import ImageDraw
        F = build(); r = rc.Rig('hero'); inject(r, F)
        bg = (206, 228, 190, 255)
        poses = [rc.sample(r.clips['idle_1'], 0), rc.sample(r.clips['walk_v2'], 200), rc.sample(r.clips['slash'], 120) if 'slash' in r.clips else rc.sample(r.clips['idle_1'], 400)]
        tiles = []
        for p in poses:
            p = json.loads(json.dumps(p)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(BARE_FULL)
            tiles.append(rc.tile(r, p, 560, (560, 620), (280, 590), bg))
        sheet = Image.new('RGB', (560 * len(tiles), 620)); [sheet.paste(t.convert('RGB'), (i * 560, 0)) for i, t in enumerate(tiles)]
        sheet.save('/workspace/meadows-sets-scratch/bare_test.png')
        print('ok', list(F))
    else:
        F = run(); print('frames', len(F))
