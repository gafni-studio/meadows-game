#!/usr/bin/env python3
"""Town storage chest (Dec 2026): closed and open states cut from one painted
source (art-direction/chibi/env/decor/src/storage-chest.jpg, closed left,
open right) into art-direction/chibi/env/decor/storage_chest_closed.png and
storage_chest_open.png. Both share one canvas size and the same bottom-centre
anchor, so swapping the state never moves the chest.
The grey background is un-blended (not keyed), so edges keep no grey fringe.
Run: python3 art-direction/chibi/tools/chest_cut.py
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
D = os.path.join(ROOT, 'art-direction', 'chibi', 'env', 'decor')
BODY_W = 104   # closed chest width at game size (hero 160 px, crate 67 px)


def main():
    src = np.array(Image.open(os.path.join(D, 'src', 'storage-chest.jpg')).convert('RGB')).astype(np.float32)
    H, W, _ = src.shape
    border = np.concatenate([src[:6].reshape(-1, 3), src[-6:].reshape(-1, 3), src[:, :6].reshape(-1, 3), src[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    dist = np.abs(src - bg).max(2)
    fg = nd.binary_opening(dist > 20, iterations=1)
    lab, n = nd.label(nd.binary_dilation(fg, iterations=12))
    objs = sorted([(np.where(lab == i + 1)[1].mean(), lab == i + 1) for i in range(n) if (fg & (lab == i + 1)).sum() > 5000], key=lambda o: o[0])
    assert len(objs) == 2, len(objs)
    cuts = []
    for _, region in objs:
        a = np.clip((dist - 8) / 26, 0, 1) * region
        solid = a > 0.5
        a[nd.binary_fill_holes(solid) & ~solid] = 1      # the inside of the chest is solid wood
        a[a < 0.05] = 0
        rgb = np.clip((src - (1 - a[..., None]) * bg) / np.maximum(a, 1e-3)[..., None], 0, 255)
        ys, xs = np.where(a > 0)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        # base centre: the middle of the lowest rows (the lid of the open chest leans, the base does not)
        low = a[y1 - 30:y1, x0:x1] > 0.5
        cols = np.where(low.any(0))[0]
        bx = x0 + cols.mean()
        cuts.append((np.dstack([rgb, a * 255])[y0:y1, x0:x1], bx - x0, x1 - x0, cols.max() - cols.min() + 1))
    base = cuts[0][3] * BODY_W / cuts[0][2]   # both states get the same base width, so the box never changes size
    ims = []
    for arr, bx, _, bw in cuts:
        s = base / bw
        im = Image.fromarray(arr.astype(np.uint8), 'RGBA')
        a = np.array(im).astype(np.float32); al = a[..., 3:] / 255
        pm = Image.fromarray(np.dstack([a[..., :3] * al, a[..., 3:]]).astype(np.uint8), 'RGBA')
        w, h = round(im.width * s), round(im.height * s)
        r = np.array(pm.resize((w, h), Image.LANCZOS)).astype(np.float32); al = r[..., 3:] / 255
        r[..., :3] = np.where(al > 0, r[..., :3] / np.maximum(al, 1e-3), 0)
        ims.append((Image.fromarray(np.clip(r, 0, 255).astype(np.uint8), 'RGBA'), bx * s))
    left = max(bx for _, bx in ims); right = max(im.width - bx for im, bx in ims)
    CW = int(np.ceil(2 * max(left, right))) + 2; CH = max(im.height for im, _ in ims) + 1
    for name, (im, bx) in zip(['storage_chest_closed', 'storage_chest_open'], ims):
        c = Image.new('RGBA', (CW, CH))
        c.alpha_composite(im, (int(round(CW / 2 - bx)), CH - im.height))
        c.save(os.path.join(D, name + '.png')); print(name, c.size)


if __name__ == '__main__':
    main()
