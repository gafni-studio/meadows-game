#!/usr/bin/env python3
"""Bare look v2 shorts (Dec 2026): the v1 bare shorts (vest_bare + thigh_*_bare) read as a diaper in run / jump -- a fat rolled
waistband and puffy legs that bulge past the hips.  v2 draws fitted BOXER SHORTS: a flat thin elastic waistband, a straight hip,
narrow straight legs with a plain hem, one soft fold.  NEW frames only; vest_bare / thigh_*_bare stay as they are.

  vest_bare_v2              bare torso (same as vest_bare) + the boxer waistband and hip
  thigh_f_bare_v2, thigh_b_bare_v2   bare thigh + the straight boxer leg

Run:  python3 art-direction/chibi/tools/hero_bare_v2.py
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import crop
import hero_starter as ST
import hero_bare as B
from hero_sets_v2 import Cv, comp, ramp_of, skin_ramp

SK = skin_ramp(); SKINK = B.SKINK
BOX = ramp_of([(0, (62, 92, 138)), (.35, (104, 140, 186)), (.65, (150, 184, 218)), (1, (206, 226, 242))])
BAND = ramp_of([(0, (52, 78, 122)), (.5, (84, 118, 168)), (1, (146, 178, 212))])
SINK = B.SINK
FOLD = (60, 90, 140)

def make_vest(base):
    cv = Cv(base, (0, 0, 0, 0), SKINK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    torso = cv.cpoly([(44, -2), (70, -2), (71, 8), (80, 15), (87, 26), (88, 44), (86, 70), (84, 92), (82, 104), (30, 104), (21, 92), (21, 70), (21, 44), (24, 28), (32, 17), (42, 8)], 6)
    B.skin_paint(cv, torso, t0=.5, depth=12, sigma=3, seed=5)
    hard = torso > .5
    cv.line([(46, 15), (53, 19), (62, 19), (69, 15)], 1.1, .22, rgb=(120, 70, 50), clip=hard)
    cv.line([(58, 44), (68, 49), (80, 46)], 1.2, .24, rgb=(120, 70, 50), clip=hard)
    cv.line([(66, 60), (70, 76), (68, 90)], 1.1, .16, rgb=(120, 70, 50), clip=hard)
    cv.tone(cv.disc(65, 79, 1.5), (128, 76, 56), .6)
    # fitted boxers: straight hip, barely wider than the torso, ending flat
    hip = cv.cpoly([(22, 90), (86, 90), (87, 104), (87, 114), (84, 117), (24, 117), (21, 114), (21, 104)], 3) * (ys > 88)
    cv.paint(hip, BOX, t0=.5, bev=.28, depth=8, sigma=2.4, inkw=2.3, seed=6, noise=.005, ink=SINK)
    band = cv.cpoly([(22, 86), (86, 86), (86, 95), (22, 95)], 2)
    cv.paint(band, BAND, t0=.55, bev=.25, depth=4, sigma=1.3, inkw=1.9, seed=7, noise=.004, ink=SINK)
    # thin lighter stripe along the band, a small label tab, one fold
    cv.line([(24, 90.5), (84, 90.5)], 1.0, .35, rgb=(206, 226, 242), clip=band > .5)
    cv.line([(36, 112), (37, 100)], 1.0, .22, rgb=FOLD, clip=hip > .5)
    cv.line([(70, 114), (71, 100)], 1.0, .22, rgb=FOLD, clip=hip > .5)
    return cv

def make_thigh(base, back):
    dk = -.14 if back else 0.0
    cv = Cv(base, (4, 3, 4, 2), SKINK); cv.out[:] = 0
    xs, ys = cv.xs, cv.ys
    leg = nd.gaussian_filter(nd.binary_erosion(cv.A, iterations=1).astype(float), 1.0)
    leg *= (ys < 74)
    B.skin_paint(cv, leg, dk=dk, depth=9, sigma=2.2, seed=31 + back)
    # straight boxer leg: follows the thigh, a little wider, flat hem
    sh = cv.cpoly([(-1, -2), (47, -2), (48, 18), (48, 30), (47, 37), (23, 38), (-1, 37), (-2, 30), (-2, 18)], 2) * (ys < 39)
    cv.paint(sh, BOX, t0=.5 + dk, bev=.3, depth=8, sigma=2.4, inkw=2.3, seed=33 + back, noise=.005, ink=SINK)
    hard = sh > .5
    cv.line([(1, 33), (46, 33)], 1.0, .3, rgb=FOLD, clip=hard)      # hem stitch
    cv.line([(14, 8), (15, 30)], 1.0, .2, rgb=FOLD, clip=hard)
    return cv

def build():
    atlas, af = ST.load()
    g = lambda n: np.array(crop(atlas, af, n)).astype(float)
    F = {'vest_bare_v2': (make_vest(g('vest')), 'vest')}
    for s_, back in (('f', False), ('b', True)):
        F['thigh_%s_bare_v2' % s_] = (make_thigh(g('thigh_' + s_), back), 'thigh_' + s_)
    return F

BARE_V2 = dict(B.BARE_FULL, vest='vest_bare_v2', thigh_f='thigh_f_bare_v2', thigh_b='thigh_b_bare_v2')

def run():
    F = build()
    for n, (cv, b) in F.items(): cv.pivot_same = (lambda cv_: (lambda src: cv_.pivot(src['pivot'])))(cv)
    ST.pack(F, set(F), side=True)
    ST.add_swaps({'vest': ['vest_bare_v2'], 'thigh_f': ['thigh_f_bare_v2'], 'thigh_b': ['thigh_b_bare_v2']})
    return F

if __name__ == '__main__':
    F = run(); print('frames', len(F))
