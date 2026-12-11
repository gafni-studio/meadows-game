#!/usr/bin/env python3
"""Chibi projectiles (Dec 2026): the separate projectile drawn on a mob sheet's
attack row (the extra figure between strike and recover) cut to
public/art/fx-chibi/<mob id>_shot.png, facing right like the sheet.

Run: python3 art-direction/chibi/tools/fx_cut.py
"""
import os, sys
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'rigs'))
import mob_cut as mc  # noqa: E402

SHOTS = {'crow': 'crow', 'frost_moth': 'frost-moth', 'shrine_wisp': 'shrine-wisp', 'dusk_wisp': 'dusk-wisp',
         'wisp': 'wisp', 'mire_toad': 'mire-toad', 'thornling': 'thornling'}

def main():
    out = os.path.join(ROOT, 'public', 'art', 'fx-chibi'); os.makedirs(out, exist_ok=True)
    from scipy import ndimage as nd
    for mid, sheet in SHOTS.items():
        src, raw, fg = mc.load(sheet)
        lab, n = nd.label(raw)
        # the projectile: the biggest small figure on the attack row that is not a mob frame
        cands = []
        for i, sl in enumerate(nd.find_objects(lab)):
            m = lab == i + 1
            size = int(m.sum()); cy = (sl[0].start + sl[0].stop) / 2
            if abs(cy - mc.ROW_Y[2]) < 100 and size > 150: cands.append((size, m, sl))
        cands.sort(key=lambda c: -c[0])
        rest = cands[3:]   # the three biggest are windup, strike, recover
        if not rest: print(mid, 'no projectile'); continue
        _, m, sl = rest[0]
        m = m & ~(nd.binary_dilation(~m) & (src.mean(2) > 200))   # pale JPEG rim
        bb = (sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)
        img, _ = mc.trim(mc.soften(mc.rgba(src, m & fg, bb)))
        img.save(os.path.join(out, mid + '_shot.png')); print(mid, img.size)

if __name__ == '__main__':
    main()
