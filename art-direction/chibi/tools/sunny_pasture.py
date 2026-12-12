#!/usr/bin/env python3
"""Sunny Pasture painted art (Dec 2026).

Sources (painted, image-generated in the Town/West decor style, on flat backgrounds):
  env/sunny-pasture/src/near-hills-src2.jpg  farmland hills with a pond and stream, flat sky above
  env/decor/src/pasture-props-a.jpg          old oak, haystack, hay bale, scarecrow
  env/decor/src/pasture-props-b.jpg          camp tent, campfire, farm gate, water trough
Writes (new files only):
  env/sunny-pasture/parallax/near-hills.png  1920x1080, keyed sky, tiles straight (hills_v2 method)
  env/decor/<prop>.png                       bottom-centre anchored props at game size (hero 160 px)
The flat background is un-blended (not just keyed), so edges keep no grey or blue fringe.
Run: python3 art-direction/chibi/tools/sunny_pasture.py
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(__file__))
import hills_v2

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ENV = os.path.join(ROOT, 'art-direction', 'chibi', 'env')
SP = os.path.join(ENV, 'sunny-pasture')
DEC = os.path.join(ENV, 'decor')
TMP = '/workspace/scratch-art/sunny'

# name, target height in game px (hero = 160)
SHEET_A = [('oak_old', 460), ('haystack', 205), ('hay_bale', 100), ('scarecrow', 200)]
SHEET_B = [('camp_tent', 230), ('campfire', 92), ('farm_gate', 120), ('water_trough', 76)]


def unblend(src, bg, a):
    a = np.clip(a, 0, 1)
    rgb = np.clip((src - (1 - a[..., None]) * bg) / np.maximum(a, 1e-3)[..., None], 0, 255)
    return np.dstack([np.where(a[..., None] > 0, rgb, 0), a * 255])


def resize_pm(arr, size):
    al = arr[..., 3:] / 255
    pm = np.dstack([arr[..., :3] * al, arr[..., 3:]]).astype(np.float32)
    chans = [np.array(Image.fromarray(pm[..., c]).resize(size, Image.LANCZOS)) for c in range(4)]
    r = np.dstack(chans); r[..., 3] = np.clip(r[..., 3], 0, 255); al = r[..., 3:] / 255
    r[..., :3] = np.where(al > 0.004, r[..., :3] / np.maximum(al, 1e-3), 0)
    return np.clip(r, 0, 255)


def hills():
    src = np.array(Image.open(os.path.join(SP, 'src', 'near-hills-src2.jpg')).convert('RGB')).astype(np.float32)
    H, W, _ = src.shape
    bg = np.median(src[:40].reshape(-1, 3), 0)
    dist = np.abs(src - bg).max(2)
    near = dist < 34
    lab, _ = nd.label(near)
    sky = np.isin(lab, np.unique(lab[0][near[0]]))      # only sky connected to the top edge (the pond stays)
    a = np.ones((H, W), np.float32)
    edge = nd.binary_dilation(sky, iterations=3)
    soft = np.clip((dist - 6) / 100, 0, 1)        # hills sit ~110-160 from the sky colour
    a[edge] = soft[edge]
    a[sky & (dist < 6)] = 0
    a = np.clip((a - 0.2) / 0.8, 0, 1)                   # choke the soft edge a little
    arr = unblend(src, bg, a)
    # edge colour from the nearest solid pixel, so no blue sky line rides on the ridge
    part = (a > 0) & (a < 0.98)
    _, (iy, ix) = nd.distance_transform_edt(a < 0.98, return_indices=True)
    arr[part, :3] = src[iy[part], ix[part]]
    # Game view: the base walking line is at screen y 872 and the low hills raise it to ~770, so the
    # pond and fields must sit between the ridge (~540) and ~840. The source's hill band (ridge .. pond)
    # is squashed vertically to fit; its plain meadow foot is stretched under it.
    ridge_src = np.median(np.argmax(a > 0.5, 0))
    foot = int(H * 0.83)                                 # first row of the plain meadow in the source
    RIDGE, POND = 540, 845
    ky = (POND - RIDGE) / (foot - ridge_src)
    top_h = int(round(foot * ky))
    topp = resize_pm(arr[:foot], (1920, top_h))
    low = resize_pm(arr[foot - 4:], (1920, 1080))
    out = np.zeros((1080, 1920, 4), np.float32)
    y0 = int(round(RIDGE - ridge_src * ky))
    out[POND - 20:] = low[:1080 - (POND - 20)]
    tp = topp[max(0, -y0):]; ys = max(0, y0)
    n = min(len(tp), POND - ys)
    out[ys:ys + n] = tp[:n]
    for i in range(20):                                   # blend the join
        t = i / 19; y = POND - 20 + i
        if ys <= y < ys + len(tp): out[y] = tp[y - ys] * (1 - t) + low[i] * t
    shift = y0
    tmp = os.path.join(TMP, 'near-hills-keyed.png')
    Image.fromarray(out.astype(np.uint8), 'RGBA').save(tmp)
    im = hills_v2.make(tmp, 700, 200)
    os.makedirs(os.path.join(SP, 'parallax'), exist_ok=True)
    im.save(os.path.join(SP, 'parallax', 'near-hills.png')); print('near-hills.png', im.size, 'shift', shift)


def cut_sheet(path, specs):
    src = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    H, W, _ = src.shape
    border = np.concatenate([src[:6].reshape(-1, 3), src[-6:].reshape(-1, 3), src[:, :6].reshape(-1, 3), src[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    dist = np.abs(src - bg).max(2)
    fg = nd.binary_opening(dist > 18, iterations=1)
    lab, n = nd.label(nd.binary_dilation(fg, iterations=10))
    objs = sorted([(np.where(lab == i + 1)[1].mean(), lab == i + 1) for i in range(n) if (fg & (lab == i + 1)).sum() > 1500], key=lambda o: o[0])
    assert len(objs) == len(specs), (path, len(objs))
    for (name, tgt), (_, region) in zip(specs, objs):
        a = np.clip((dist - 7) / 24, 0, 1) * region
        solid = a > 0.5
        holes, hn = nd.label(nd.binary_fill_holes(solid) & ~solid)
        for h in range(1, hn + 1):                     # enclosed bits that are not background colour are paint
            m = holes == h
            if np.median(dist[m]) > 16: a[m] = 1
        a[a < 0.04] = 0
        arr = unblend(src, bg, a)
        ys, xs = np.where(a > 0.04)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        arr = arr[y0:y1, x0:x1]
        s = tgt / (y1 - y0)
        w, h = max(1, round((x1 - x0) * s)), tgt
        r = resize_pm(arr, (w, h))
        low = r[-12:, :, 3] > 128                      # base centre from the lowest rows
        cols = np.where(low.any(0))[0]
        bx = cols.mean() if len(cols) else w / 2
        half = int(np.ceil(max(bx, w - bx))) + 1
        c = np.zeros((h, 2 * half, 4), np.float32)
        ox = int(round(half - bx)); c[:, ox:ox + w] = r
        out = os.path.join(DEC, name + '.png')
        assert not os.path.exists(out) or '--force' in sys.argv, out + ' exists'
        Image.fromarray(c.astype(np.uint8), 'RGBA').save(out); print(name, (2 * half, h))


if __name__ == '__main__':
    hills()
    cut_sheet(os.path.join(DEC, 'src', 'pasture-props-a.jpg'), SHEET_A)
    cut_sheet(os.path.join(DEC, 'src', 'pasture-props-b.jpg'), SHEET_B)
