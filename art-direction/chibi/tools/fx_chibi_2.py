#!/usr/bin/env python3
"""Chibi combat FX, batch 2 (Dec 2026): painted soft effects that replace the
old pixel fx (public/art/fx/sword.png, mote.png, thorn.png) and the slash arc /
level-up burst that are drawn in code. Written to public/art/fx-chibi/; the
old files are left as they are. Frame sizes and pivots: public/art/fx-chibi/FX.md.

Everything is painted procedurally (supersampled, soft alpha, no outline):
a cream-white leading rim fading into a pale tint, with brushed streaks
along the stroke.
Run: python3 art-direction/chibi/tools/fx_chibi_2.py
"""
import os, math
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'art', 'fx-chibi')
SS = 3
rng = np.random.default_rng(7)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def grid(w, h):
    y, x = np.mgrid[0:h * SS, 0:w * SS].astype(np.float32)
    return (x + .5) / SS, (y + .5) / SS


def to_img(rgb, a):
    """rgb (H,W,3) 0..1 straight colour, a (H,W) 0..1 at SS scale -> downsampled RGBA."""
    pm = np.dstack([rgb * a[..., None], a])
    H, W = a.shape
    pm = pm.reshape(H // SS, SS, W // SS, SS, 4).mean((1, 3))
    al = pm[..., 3:]
    col = np.where(al > 1e-4, pm[..., :3] / np.maximum(al, 1e-4), 0)
    return Image.fromarray((np.clip(np.dstack([col, al]), 0, 1) * 255).astype(np.uint8), 'RGBA')


def streaks(v, freq, amt, seed):
    r = np.random.default_rng(seed)
    out = np.zeros_like(v)
    for f, ph in zip(freq, r.uniform(0, 6.28, len(freq))):
        out += np.sin(v * f + ph)
    return 1 - amt * (0.5 + 0.5 * out / len(freq))


def crescent(w, h, cx, cy, rx, ry, head, tail, thick, alpha, rim, tint, seed, flip=False):
    """An arc stroke along an ellipse. Angles in degrees, image coords (y down, +angle = clockwise).
    head: the leading tip, tail: how many degrees behind it the stroke reaches, thick: px at the widest."""
    x, y = grid(w, h)
    dx, dy = (x - cx) / rx, (y - cy) / ry
    rho = np.hypot(dx, dy); th = np.degrees(np.arctan2(dy, dx))
    u = (head - th) / tail                       # 0 at the head, 1 at the tail end
    u = np.where(u < -0.5, u + 360 / tail, u)
    tr = np.arctan2(dy, dx)
    r_px = (1 - rho) * np.hypot(rx * np.cos(tr), ry * np.sin(tr))   # px inward from the rim
    along = ss(0, 0.06, u) * (1 - ss(0.0, 1.0, u)) ** 0.7     # rounded head, long thin tail
    t_here = thick * along
    inside = (r_px > -1.2) & (u >= 0) & (u <= 1)
    edge_out = ss(-1.2, 0.6, r_px)                # soft outer rim
    edge_in = 1 - ss(t_here * 0.35, t_here + 0.8, r_px)
    a = edge_out * edge_in * inside * alpha
    a *= streaks(r_px, [0.9, 1.7, 2.9], 0.3, seed) * ss(0, 0.5, t_here)
    a *= 0.55 + 0.45 * (1 - ss(0, 1, u))          # the tail fades
    k = np.clip(r_px / np.maximum(t_here, 1e-3), 0, 1)[..., None]
    rgb = np.array(rim) * (1 - k) + np.array(tint) * k
    return rgb, np.clip(a, 0, 1)


def over(base, top):
    (c0, a0), (c1, a1) = base, top
    a = a1 + a0 * (1 - a1)
    c = (c1 * a1[..., None] + c0 * (a0 * (1 - a1))[..., None]) / np.maximum(a, 1e-5)[..., None]
    return c, a


def blob(w, h, pts, col):
    x, y = grid(w, h); a = np.zeros_like(x)
    for (px, py, r, al) in pts:
        d = np.hypot(x - px, y - py)
        a = np.maximum(a, al * (1 - ss(r * 0.45, r, d)))
    return np.ones(x.shape + (3,)) * np.array(col), a


def star(w, h, cx, cy, n, length, width, rot, col_core, col_tip, alpha, seed):
    x, y = grid(w, h); dx, dy = x - cx, y - cy
    r = np.hypot(dx, dy); th = np.arctan2(dy, dx) - math.radians(rot)
    rr = np.random.default_rng(seed); lens = length * rr.uniform(0.7, 1.15, n)
    a = np.zeros_like(x); kk = np.zeros_like(x)
    for i in range(n):
        ang = 2 * math.pi * i / n
        d = np.angle(np.exp(1j * (th - ang)))
        L = lens[i] * (1 if i % 2 == 0 else 0.62)
        half = width * np.clip(1 - r / L, 0, 1)            # tapered ray
        ray = (1 - ss(half * 0.4, half + 0.7, np.abs(d) * r)) * (r < L)
        a = np.maximum(a, ray); kk = np.maximum(kk, ray * np.clip(r / L, 0, 1))
    core = 1 - ss(width * 0.9, width * 1.9, r)
    a = np.maximum(a, core) * alpha
    k = np.clip(kk * (1 - core), 0, 1)[..., None]
    return np.array(col_core) * (1 - k) + np.array(col_tip) * k, a


def sheet(frames):
    w = sum(f.width for f in frames); h = frames[0].height
    s = Image.new('RGBA', (w, h))
    for i, f in enumerate(frames): s.alpha_composite(f, (i * f.width, 0))
    return s


CREAM, WHITE = (1.0, 0.98, 0.92), (1.0, 1.0, 0.98)
SILVER, GOLD = (0.78, 0.88, 0.97), (1.0, 0.86, 0.55)


def slash():
    """Fast attack (hero 'slash'): a flat horizontal crescent swung from behind the Hero, round the
    front and back toward him on the near side, facing right. 320x200 per frame."""
    W, H = 320, 200
    keys = [(-70, 50, 16, .85), (-10, 110, 28, 1), (55, 165, 32, 1), (95, 175, 24, .75), (105, 130, 12, .35)]
    out = []
    for i, (head, tail, th, al) in enumerate(keys):
        c = crescent(W, H, 128, 110, 168, 56, head, tail, th, al, WHITE, SILVER, 11 + i)
        out.append(to_img(*c))
    return sheet(out)


def smash():
    """Heavy attack (hero 'smash'): an overhead arc chopped down into the ground, with a dust puff. 320x320 per frame."""
    W, H = 320, 320
    keys = [(-110, 50, 16, .85), (-55, 110, 30, 1), (10, 165, 36, 1), (62, 190, 30, .85), (70, 150, 18, .55), (72, 110, 9, .25)]
    dust = [None, None, None, (0.6, 0.8), (1.0, 0.6), (1.3, 0.3)]
    out = []
    for i, (head, tail, th, al) in enumerate(keys):
        c = crescent(W, H, 124, 206, 124, 110, head, tail, th, al, WHITE, GOLD, 21 + i)
        if dust[i]:
            s, da = dust[i]
            pts = [(184 + dx * s, 302 + dy * s, r * (0.7 + 0.3 * s) * 1.4, da) for dx, dy, r in
                   [(-34, -6, 16), (-12, -14, 20), (12, -10, 18), (34, -4, 14), (0, -2, 22)]]
            c = over(c, blob(W, H, pts, (0.90, 0.82, 0.66)))
            pts2 = [(184 + dx * s, 298 + dy * s, r * (0.7 + 0.3 * s), da * 0.8) for dx, dy, r in [(-20, -16, 10), (18, -18, 9)]]
            c = over(c, blob(W, H, pts2, (0.98, 0.94, 0.84)))
        out.append(to_img(*c))
    return sheet(out)


def hit_spark():
    """Hit spark: a quick star burst with flecks, 96x96 per frame, centre pivot."""
    W = H = 96
    keys = [(14, 5, .95), (30, 6, 1), (40, 5, .9), (42, 3.5, .6), (40, 2.2, .3)]
    out = []
    for i, (L, wd, al) in enumerate(keys):
        c = star(W, H, 48, 48, 8, L, wd, 12 + i * 4, WHITE, (1.0, 0.80, 0.42), al, 5)
        if i >= 1:
            fl = []
            for j in range(7):
                ang = 2 * math.pi * j / 7 + .4; d = 18 + i * 8
                fl.append((48 + math.cos(ang) * d, 48 + math.sin(ang) * d, 4.2 - i * .6, al))
            c = over(c, blob(W, H, fl, (1.0, 0.90, 0.62)))
        out.append(to_img(*c))
    return sheet(out)


def levelup():
    """Level-up burst at the Hero's feet: a ground ring, a column of warm light and rising sparkles.
    256x320 per frame, pivot bottom centre (128, 300) = the feet."""
    W, H = 256, 320; fx, fy = 128, 300
    n = 8; out = []
    sp = [(rng.uniform(-70, 70), rng.uniform(0, 1), rng.uniform(5, 9)) for _ in range(9)]
    for i in range(n):
        t = i / (n - 1)
        x, y = grid(W, H)
        # ground ring: a soft gold band on an ellipse
        R = 26 + 100 * (1 - (1 - t) ** 2)
        d = np.hypot((x - fx) / R, (y - fy) / (R * 0.26))
        band = (1 - ss(0.0, 0.16, np.abs(d - 1))) * (1 - t) ** 1.2
        ring = (np.ones(x.shape + (3,)) * np.array((1.0, 0.86, 0.45)), band * 0.9)
        # light column: soft-sided, brightest at the base, rises then fades
        top = fy - 40 - 230 * min(1, t * 2.2)
        colw = 36 * (1 - 0.4 * t)
        side = 1 - ss(colw * 0.3, colw, np.abs(x - fx))
        vert = ss(top - 30, top + 60, y) * (1 - ss(fy - 6, fy + 10, y))
        bright = 0.55 * (1 - ss(0.45, 1.0, t)) * (0.5 + 0.5 * ss(top, fy, y))
        col = (np.ones(x.shape + (3,)) * np.array((1.0, 0.95, 0.74)), side * vert * bright)
        c = over(col, ring)
        # sparkles rising
        for j, (sx, ph, sz) in enumerate(sp):
            life = (t * 1.4 - ph * 0.5)
            if 0 < life < 1:
                py = fy - 30 - life * 220; al = math.sin(life * math.pi)
                c = over(c, star(W, H, fx + sx, py, 4, sz * 1.6, sz * .32, 45 * (j % 2), WHITE, (1.0, 0.85, 0.40), al, j))
        out.append(to_img(*c))
    return sheet(out)


def mote():
    """Wisp mote: a small pale-cyan orb, painted shading, a tight soft edge (no wide glow). 32x32."""
    W = H = 32; x, y = grid(W, H); cx = cy = 16
    r = np.hypot(x - cx, y - cy)
    a = 1 - ss(8.5, 12.5, r)
    lx, ly = (x - cx + 3) / 9, (y - cy + 3) / 9
    light = np.clip(1 - np.hypot(lx, ly), 0, 1)
    body = np.array((0.62, 0.86, 0.98)); hi = np.array((0.97, 1.0, 1.0)); shade = np.array((0.44, 0.70, 0.90))
    k = light[..., None]
    rgb = shade * (1 - k) + body * k
    spec = (1 - ss(1.2, 3.4, np.hypot(x - cx + 3.5, y - cy + 3.5)))[..., None]
    rgb = rgb * (1 - spec) + hi * spec
    return to_img(rgb, a)


def thorn():
    """Thorn Volley thorn: a curved green barb pointing right, lit from above. 48x20."""
    W, H = 48, 20; x, y = grid(W, H)
    t = np.clip((x - 3) / 42, 0, 1)                 # 0 base .. 1 tip
    mid = 10 + 3.2 * (t - 0.5) ** 2 * 4 - 3.0 * t   # gentle upward curve toward the tip
    half = 5.6 * (1 - t) ** 0.85 + 0.25
    v = (y - mid) / np.maximum(half, 1e-3)          # -1 top .. 1 bottom
    base_round = ss(0, 0.06, t)
    a = (1 - ss(0.82, 1.08, np.abs(v))) * (x > 2) * (x < 46) * np.where(t < 0.06, ss(-1.0, -0.2, -np.abs(v) - (0.06 - t) * 14 + 1), 1)
    top = np.array((0.80, 0.93, 0.46)); midc = np.array((0.47, 0.75, 0.25)); bot = np.array((0.24, 0.48, 0.16))
    k = np.clip((v + 1) / 2, 0, 1)[..., None]
    rgb = np.where(k < 0.4, top * (1 - k / 0.4) + midc * (k / 0.4), midc * (1 - (k - 0.4) / 0.6) + bot * ((k - 0.4) / 0.6))
    woody = (1 - ss(0.08, 0.22, t))[..., None]       # brown base
    rgb = rgb * (1 - woody) + np.array((0.52, 0.36, 0.20)) * woody
    hl = ((1 - ss(0.15, 0.4, np.abs(v + 0.45))) * ss(0.2, 0.4, t) * (1 - ss(0.75, 0.95, t)))[..., None] * 0.5
    rgb = rgb * (1 - hl) + np.array((0.95, 1.0, 0.80)) * hl
    return to_img(rgb, a * base_round + a * (1 - base_round) * 0.9)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, fn in [('slash_arc', slash), ('smash_arc', smash), ('hit_spark', hit_spark), ('levelup_burst', levelup),
                     ('mote', mote), ('thorn', thorn)]:
        im = fn(); im.save(os.path.join(OUT, name + '.png')); print(name, im.size)


if __name__ == '__main__':
    main()
