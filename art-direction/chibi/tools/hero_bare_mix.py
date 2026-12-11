#!/usr/bin/env python3
"""Mixed bare states (Dec 2026): a worn boot with BARE legs, and worn trousers with BARE feet, for every set (new frames only).

The existing '<set>_boots' shin frames show the starter trouser above the boot and the '<set>_pants' shin frames show the starter
boot under the trouser, so unequipping just ONE of the two slots would still show starter gear.  These frames fix that:

  shin_<f|b>_<set>_<boots>_barelegs   the boot / shoe / sandal over the bare leg   (set = starter, leather, hide, hide2, cloth, linen, trail, leather2)
  shin_<f|b>_<set>_pants_barefoot     the trouser leg over a bare shin and bare foot

Built mechanically from the existing frames: every pixel of a '<set>_boots' / '<set>_pants' frame that differs from the base shin
frame is the set's own art and is kept; unchanged base pixels (the starter trouser / starter boot) are dropped and the bare
shin (shin_<f|b>_bare) is put under it.   Run (after hero_bare.py, hero_leather2.py):  python3 art-direction/chibi/tools/hero_bare_mix.py
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import crop
import hero_starter as ST
from hero_sets_v2 import comp, skin_ramp

BOOTS = {'leather': 'boots', 'hide': 'boots', 'hide2': 'boots', 'cloth': 'shoes', 'linen': 'boots', 'trail': 'boots', 'leather2': 'boots'}
INK = np.array([34., 22., 16.])

class Fr:
    def __init__(self, atlas, af, name):
        self.name = name; f = af['frames'][name]
        self.a = np.array(crop(atlas, af, name)).astype(float)
        self.h, self.w = self.a.shape[:2]
        self.px = (f['pivot']['x'] * self.w, f['pivot']['y'] * self.h)

def shifted(src, dst):
    """src pixels on a canvas of dst's size, aligned by pivot"""
    ox = int(round(dst.px[0] - src.px[0])); oy = int(round(dst.px[1] - src.px[1]))
    out = np.zeros((dst.h, dst.w, 4))
    y0, y1 = max(0, oy), min(dst.h, oy + src.h); x0, x1 = max(0, ox), min(dst.w, ox + src.w)
    out[y0:y1, x0:x1] = src.a[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
    return out

def own_pixels(frame, base, zone):
    """pixels of 'frame' that are the set's own art.  zone='upper': only the rows above the boot (base trouser rows) are tested against
    the base shin (a boots frame = base trouser + new boot); zone='lower': only the rows of the base boot are tested (a pants frame =
    new trouser + base boot).  Tolerant to a 1 px alignment error."""
    a = frame.a; same = np.zeros(a.shape[:2], bool)
    ox0 = int(round(frame.px[0] - base.px[0])); oy0 = int(round(frame.px[1] - base.px[1]))
    ys = np.mgrid[0:frame.h, 0:frame.w][0]
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            b = np.zeros((frame.h, frame.w, 4))
            ox, oy = ox0 + dx, oy0 + dy
            y0, y1 = max(0, oy), min(frame.h, oy + base.h); x0, x1 = max(0, ox), min(frame.w, ox + base.w)
            b[y0:y1, x0:x1] = base.a[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
            same |= (np.abs(a[..., :3] - b[..., :3]).max(2) <= 6) & (np.abs(a[..., 3] - b[..., 3]) <= 10) & (b[..., 3] > 0)
    split = 44 + oy0
    same &= (ys < split) if zone == 'upper' else (ys >= split)
    keep = (a[..., 3] > 0) & ~same
    keep = nd.binary_opening(keep, iterations=1) | (keep & nd.binary_dilation(nd.binary_opening(keep, iterations=1), iterations=2))
    lab, n = nd.label(keep, structure=np.ones((3, 3)))
    if n:
        sizes = nd.sum(keep, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= .01 * sizes.max()])
    layer = a.copy(); layer[~keep, 3] = 0
    return layer

def regen_with_skin_trouser(key, back, atlas, af, side):
    """cloth shoes / linen sandals extend the base trouser column down to the ankle (R['base']); here that column is painted as bare skin"""
    import hero_sets_v2 as S
    r0, b0 = S.R['base'], S.BINK
    S.R['base'] = skin_ramp(); S.BINK = np.array([50., 28., 20.])
    try:
        base = np.array(crop(atlas, af, 'shin_' + side)).astype(float)
        cv = S.make_shin(key, base, back, False, True)
    finally:
        S.R['base'], S.BINK = r0, b0
    return cv.image()

def over(bottom, top):
    out = bottom.copy(); comp(out, top[..., :3], top[..., 3] / 255.0); return out

def to_img(a): return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')

def build():
    atlas, af = ST.load(); F = {}
    for s in 'fb':
        base = Fr(atlas, af, 'shin_' + s); bare = Fr(atlas, af, 'shin_%s_bare' % s)
        ys = np.mgrid[0:base.h, 0:base.w][0]
        bs = shifted(bare, base)
        boot = base.a.copy(); boot[ys < 44, 3] = 0
        leg = bs.copy(); leg[ys >= 66, 3] = 0
        F['shin_%s_starter_boots_barelegs' % s] = (to_img(over(leg, boot)), 'shin_' + s)
        tro = base.a.copy(); tro[ys >= 46, 3] = 0
        tro[(tro[..., 3] > 0) & (ys == 45), :3] = INK                  # hem line
        F['shin_%s_starter_pants_barefoot' % s] = (to_img(over(bs, tro)), 'shin_' + s)
        for st, bn in BOOTS.items():
            fb = Fr(atlas, af, 'shin_%s_%s_%s' % (s, st, bn)); fp = Fr(atlas, af, 'shin_%s_%s_pants' % (s, st))
            bsb = shifted(bare, fb); ysb = np.mgrid[0:fb.h, 0:fb.w][0]
            ankle = int(round(66 + (fb.px[1] - base.px[1])))
            legb = bsb.copy(); legb[ysb >= ankle, 3] = 0
            if st in ('cloth', 'linen'):
                F['shin_%s_%s_%s_barelegs' % (s, st, bn)] = (regen_with_skin_trouser(st, s == 'b', atlas, af, s), 'shin_%s_%s_%s' % (s, st, bn))
            else:
                F['shin_%s_%s_%s_barelegs' % (s, st, bn)] = (to_img(over(legb, own_pixels(fb, base, 'upper'))), 'shin_%s_%s_%s' % (s, st, bn))
            F['shin_%s_%s_pants_barefoot' % (s, st)] = (to_img(over(shifted(bare, fp), own_pixels(fp, base, 'lower'))), 'shin_%s_%s_pants' % (s, st))
    return atlas, af, F

class PlainFrame:                            # lets ST.pack place a plain image
    def __init__(self, im, src_pivot):
        self.W, self.H = im.size; self._im = im; self.pivot_same = lambda src, p=src_pivot: p
    def image(self): return self._im

def run():
    atlas, af, F = build()
    FF = {n: (PlainFrame(im, af['frames'][src]['pivot']), src) for n, (im, src) in F.items()}
    ST.pack(FF, set(FF), side=True)
    ST.add_swaps({'shin_f': [n for n in FF if n.startswith('shin_f')], 'shin_b': [n for n in FF if n.startswith('shin_b')]})
    return F

if __name__ == '__main__':
    F = run(); print('frames', len(F))
