#!/usr/bin/env python3
"""Upper-arm sleeves per set (Dec 2026).  The rig part upperarm_f / upperarm_b is the upper-arm SLEEVE: the base frame is the
white starter shirt sleeve, so every non-starter body piece left a white sleeve showing.  These NEW frames give each set a sleeve
in its own material, same size and pivot as the base upper arm (the outline follows the base sleeve, so joints and overlaps stay):

  upperarm_f_<set>_vest, upperarm_b_<set>_vest     set = cloth, linen, trail, leather2, hide2, leather, hide
  upperarm_f_starter_vest, upperarm_b_starter_vest = byte copies of the base frames (the starter body IS the base white shirt)

  cloth     tan peasant smock sleeve: soft folds, rolled cuff with a stitch line
  linen     cream robe sleeve with the blue trim band at the elbow, like the robe's hem
  trail     moss-green jerkin sleeve with a darker folded cuff
  leather2  oxblood leather sleeve with a black strap + steel rivet near the shoulder, stitched cuff
  hide2     pelt sleeve with a cream fur cuff (matches the fur trim of the pelt vest)
  leather   tan leather sleeve with a darker folded cuff, stitched
  hide      reddish-brown pelt sleeve with a cream fur cuff

Run:  python3 art-direction/chibi/tools/hero_sleeves.py
"""
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import crop
import hero_sets_v2 as S
import hero_starter as ST
import hero_leather2 as L2
import hero_hide2 as H2
from hero_sets_v2 import Cv, R, comp, ramp_of

SETS = ('cloth', 'linen', 'trail', 'leather2', 'hide2', 'leather', 'hide')
INK = {'cloth': np.array([66., 44., 26.]), 'linen': np.array([92., 70., 50.]), 'trail': np.array([22., 26., 16.]),
       'leather2': L2.INK, 'hide2': H2.INK, 'leather': np.array([44., 24., 12.]), 'hide': np.array([50., 24., 16.])}
LEA_L = ramp_of([(0, (84, 46, 28)), (.25, (120, 70, 38)), (.5, (162, 104, 54)), (.75, (196, 140, 80)), (1, (226, 176, 108))])
PELT_H = ramp_of([(0, (92, 40, 26)), (.25, (130, 62, 36)), (.5, (166, 88, 50)), (.75, (196, 118, 70)), (1, (220, 150, 96))])

def shape(cv):
    """the sleeve silhouette: the base sleeve filled in, edges smoothed"""
    A = nd.binary_fill_holes(cv.A)
    return nd.gaussian_filter(A.astype(float), .7)

def cuff_band(cv, m, y0=58):
    return m * (cv.ys >= y0)

def make_sleeve(key, base, back):
    dk = -.12 if back else 0.0
    cv = Cv(base, (0, 0, 0, 0), INK[key]); cv.out[:] = 0
    m = shape(cv); hard = m > .5
    xs, ys = cv.xs, cv.ys
    cuff = cuff_band(cv, m, 58)
    if key == 'cloth':
        cv.paint(m, R['tunic'], t0=.55 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.1, seed=11, noise=.008, ink=INK[key])
        for pts in ([(14, 12), (11, 40)], [(28, 14), (26, 44)]):
            cv.line(pts, 1.1, .28, clip=hard)
        cv.paint(cuff, R['tunic'], t0=.62 + dk, bev=.3, depth=5, sigma=1.5, inkw=1.6, seed=12, noise=.006, ink=INK[key])
        cv.line([(2, 58), (40, 56)], 1.3, .7, clip=hard)
        cv.line([(4, 66), (36, 64)], 1.0, .35, clip=hard)
    elif key == 'linen':
        cv.paint(m, R['cream'], t0=.58 + dk, bev=.28, depth=10, sigma=2.6, inkw=2.1, seed=21, noise=.006, ink=INK[key])
        for pts in ([(16, 14), (14, 46)], [(30, 16), (28, 46)]):
            cv.line(pts, 1.0, .22, rgb=(170, 150, 120), clip=hard)
        band = cuff_band(cv, m, 60)
        cv.paint(band, R['cream'], t0=.62 + dk, bev=.28, depth=5, sigma=1.6, inkw=1.6, seed=22, noise=.004, ink=INK[key])
        cv.tone(cv.stroke([(1, 62), (40, 60)], 3.0) * hard, (78, 118, 162), .9)
    elif key == 'trail':
        cv.paint(m, R['moss'], t0=.5 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.1, seed=31, noise=.008, ink=INK[key])
        cv.line([(32, 14), (30, 52)], 1.1, .3, clip=hard)
        cv.paint(cuff, R['moss'], t0=.4 + dk, bev=.3, depth=5, sigma=1.5, inkw=1.6, seed=32, noise=.006, ink=INK[key])
        cv.line([(2, 58), (40, 56)], 1.4, .8, clip=hard)
    elif key == 'leather2':
        L2.lea(cv, m, L2.LEA, t0=.52 + dk, depth=9, seed=41, inkw=2.1)
        # shoulder strap
        st = cv.cpoly([(4, 22), (42, 20), (42, 30), (4, 32)], 3) * hard
        cv.paint(st, L2.BLK, t0=.5, bev=.3, depth=4, sigma=1.3, inkw=1.4, noise=.004, ink=L2.BINK)
        L2.rivet(cv, 24, 26, 1.7)
        cv.paint(cuff, L2.DEEP, t0=.52 + dk, bev=.3, depth=5, sigma=1.5, inkw=1.6, seed=42, noise=.006, ink=L2.INK)
        cv.line([(2, 58), (40, 56)], 1.4, .8, clip=hard)
        L2.seam(cv, [(6, 64), (34, 62)], hard, period=4.2)
    elif key == 'hide2':
        H2.fur(cv, m, H2.PELT, t0=.5 + dk, seed=51 + back, amp=.5, ang=95, n=int(m.sum() / 15), depth=9, bev=.28, inkw=2.1, shag=True)
        cm = H2.shaggy(cuff, 1.4, 53 + back) * (cv.ys >= 56)
        cm = np.maximum(cm, cuff) * hard
        cv.paint(cm, H2.TAN, t0=.58 + dk, bev=.32, depth=4, sigma=1.3, inkw=1.5, seed=52, noise=.02, ink=H2.TANINK)
        H2.strokes(cv, cm, H2.TAN, seed=54, ang=95, ranges=((0, .25), (.8, 1.0)), alpha=.5, n=int((cm > .5).sum() / 12))
    elif key == 'leather':
        cv.paint(m, LEA_L, t0=.5 + dk, bev=.3, depth=9, sigma=2.4, inkw=2.1, seed=61, noise=.01, ink=INK[key])
        cv.paint(cuff, LEA_L, t0=.4 + dk, bev=.3, depth=5, sigma=1.5, inkw=1.6, seed=62, noise=.008, ink=INK[key])
        cv.line([(2, 58), (40, 56)], 1.4, .75, clip=hard)
        ST.stitches(cv, [(6, 64), (34, 62)], hard, period=4.2)
    elif key == 'hide':
        H2.fur(cv, m, PELT_H, t0=.5 + dk, seed=71 + back, amp=.5, ang=95, n=int(m.sum() / 15), depth=9, bev=.28, inkw=2.1, shag=True)
        cm = H2.shaggy(cuff, 1.4, 73 + back) * (cv.ys >= 56)
        cm = np.maximum(cm, cuff) * hard
        cv.paint(cm, ST.FUR_R, t0=.6 + dk, bev=.32, depth=4, sigma=1.3, inkw=1.5, seed=72, noise=.02, ink=np.array([120., 92., 62.]))
    return cv

def build():
    atlas, af = ST.load(); F = {}
    for s_, back in (('f', False), ('b', True)):
        base = np.array(crop(atlas, af, 'upperarm_' + s_)).astype(float)
        cv = Cv(base, (0, 0, 0, 0), INK['cloth']); F['upperarm_%s_starter_vest' % s_] = (cv, 'upperarm_' + s_)
        for k in SETS:
            F['upperarm_%s_%s_vest' % (s_, k)] = (make_sleeve(k, base, back), 'upperarm_' + s_)
    return F

def run():
    F = build()
    for n, (cv, b) in F.items(): cv.pivot_same = lambda src: src['pivot']
    ST.pack(F, set(F), side=True)
    ST.add_swaps({'upperarm_f': [n for n in F if n.startswith('upperarm_f')], 'upperarm_b': [n for n in F if n.startswith('upperarm_b')]})
    return F

if __name__ == '__main__':
    F = run(); print('frames', len(F))
