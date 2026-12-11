#!/usr/bin/env python3
"""Meadow East hills that tile straight (Dec 2026).

The v0.4.1 East far-hills.png / near-hills.png do not join end to start (the
ridge at the right edge sits ~100 px higher than at the left edge), so they
were mirrored. This writes new layers next to them, the old files untouched:
  parallax/far-hills-v2.png, parallax/near-hills-v2.png  (1920x1080)
For each layer:
 1) the last stretch of columns is eased down/up so the ridge meets the
    ridge height of the first column,
 2) a smooth per-column colour gain so the right edge's colour matches the left,
 3) the right tail is cross-faded (premultiplied) into the left head, and the
    result is scaled back to 1920 wide.
Run: python3 art-direction/chibi/tools/hills_v2.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
P = os.path.join(ROOT, 'art-direction', 'chibi', 'env', 'meadow-east', 'parallax')


def ss(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def ridge(al):
    top = np.argmax(al > 128, 0).astype(np.float32)
    k = 31; pad = np.pad(top, k // 2, mode='edge')
    return np.convolve(pad, np.ones(k) / k, mode='valid')


def col_mean(a):
    al = a[..., 3] > 128; w = a.shape[1]
    m = np.array([a[al[:, x], x, :3].mean(0) if al[:, x].any() else [np.nan] * 3 for x in range(w)], np.float32)
    for c in range(3):
        v = m[:, c]; ok = ~np.isnan(v); m[:, c] = np.interp(np.arange(w), np.arange(w)[ok], v[ok])
    return m


def make(src, ramp, ov):
    a = np.array(Image.open(src).convert('RGBA')).astype(np.float32)
    h, w = a.shape[:2]
    # 1) ease the ridge of the tail to the head's ridge height (shift columns, sub-pixel)
    r = ridge(a[..., 3])
    target = r[ov:ov + 40].mean()      # what the tail must meet after the cross-fade
    tail = r[w - 40:].mean()
    xs = np.arange(w)
    d = (target - tail) * ss((xs - (w - ramp)) / (ramp - ov))
    ys = np.arange(h, dtype=np.float32)
    pm = a.copy(); pm[..., :3] *= pm[..., 3:4] / 255
    out = pm.copy()
    for x in range(w - ramp, w):
        if abs(d[x]) < 0.01: continue
        sy = ys - d[x]
        for c in range(4):
            out[:, x, c] = np.interp(sy, ys, pm[:, x, c], left=pm[0, x, c], right=pm[-1, x, c])
    # 2) colour gain toward the head colour
    un = out.copy(); al = un[..., 3:4]
    un[..., :3] = np.where(al > 0, un[..., :3] * 255 / np.maximum(al, 1), 0)
    m = col_mean(un)
    gain_end = m[:60].mean(0) / np.maximum(m[-60:].mean(0), 1)
    g = 1 + (gain_end - 1)[None, :] * ss((xs - (w - ramp)) / ramp)[:, None]
    out[..., :3] *= g[None, :, :]
    # 3) cross-fade the tail into the head
    res = out[:, :w - ov].copy()
    for i in range(ov):
        t = ss(i / (ov - 1))
        res[:, i] = out[:, w - ov + i] * (1 - t) + out[:, i] * t
    al = res[..., 3:4]
    res[..., :3] = np.where(al > 0, res[..., :3] * 255 / np.maximum(al, 1), 0)
    im = Image.fromarray(np.clip(res, 0, 255).astype(np.uint8), 'RGBA')
    return im.resize((w, h), Image.LANCZOS)


if __name__ == '__main__':
    for name, ramp, ov in [('far-hills', 700, 220), ('near-hills', 700, 200)]:
        im = make(os.path.join(P, name + '.png'), ramp, ov)
        im.save(os.path.join(P, name + '-v2.png')); print(name + '-v2.png', im.size)
