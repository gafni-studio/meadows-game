#!/usr/bin/env python3
"""Skill FX v2 (Dec 2026): painted replacements for Power Strike, Earthbreaker, Root Lash and
Flame Cleave. New files only (public/art/fx-chibi/*_v2.png); the old code-drawn effects stay.
Notes, pivots and timing: public/art/fx-chibi/SKILLS_V2.md.
Everything faces right (flip for left), one row of equal frames, at game size (Hero ~154 px tall).
Run: python3 art-direction/chibi/tools/skills_v2.py
"""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from fx_chibi_2 import crescent, star, SS, ss, grid, sheet, WHITE

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'art', 'fx-chibi')
S = SS


def canvas(W, H): return Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))


def finish(im):
    return im.convert('RGBa').resize((im.width // S, im.height // S), Image.LANCZOS).convert('RGBA')


def arr(rgb, a):
    return Image.fromarray((np.clip(np.dstack([rgb, a]), 0, 1) * 255).astype(np.uint8), 'RGBA')


def C(c): return tuple(int(v * 255) if isinstance(v, float) else v for v in c)


def poly(im, pts, col, alpha=1.0, blur=0.0):
    col = C(col)
    L = Image.new('RGBA', im.size, col + (0,))
    ImageDraw.Draw(L).polygon([(x * S, y * S) for x, y in pts], fill=col + (int(255 * alpha),))
    if blur: L = L.filter(ImageFilter.GaussianBlur(blur * S))
    im.alpha_composite(L)


def dots(im, pts, col, blur=0.0):
    """pts: (x, y, r, alpha)."""
    col = C(col)
    L = Image.new('RGBA', im.size, col + (0,)); d = ImageDraw.Draw(L)
    for x, y, r, a in pts:
        if r <= 0 or a <= 0: continue
        d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=col + (int(255 * min(1, a)),))
    if blur: L = L.filter(ImageFilter.GaussianBlur(blur * S))
    im.alpha_composite(L)


def glow(im, cx, cy, rx, ry, col, alpha):
    W, H = im.width // S, im.height // S
    x, y = grid(W, H)
    d = np.hypot((x - cx) / rx, (y - cy) / ry)
    a = alpha * (1 - ss(0, 1, d)) ** 1.6
    im.alpha_composite(arr(np.ones(a.shape + (3,)) * np.array(col), a))


def stroke(pts, widths):
    """Tapered ribbon polygon around a centre line."""
    P = np.array(pts, float); n = len(P)
    T = np.gradient(P, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-6)
    N = np.stack([-T[:, 1], T[:, 0]], 1)
    w = np.array(widths, float)[:, None] / 2
    return [tuple(p) for p in (P + N * w)] + [tuple(p) for p in (P - N * w)[::-1]]


def bez(p0, p1, p2, p3, n=40, t1=1.0):
    t = np.linspace(0, t1, n)[:, None]
    p0, p1, p2, p3 = map(np.array, (p0, p1, p2, p3))
    return list(map(tuple, (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3))


def ember_field(im, seed, n, x0, x1, y0, y1, t, cols=((1.0, 0.86, 0.42), (1.0, 0.55, 0.14))):
    r = np.random.default_rng(seed)
    for i in range(n):
        x = r.uniform(x0, x1) + r.uniform(-6, 18) * t; y = r.uniform(y0, y1) - r.uniform(20, 55) * t
        rr = r.uniform(1.6, 3.4) * (1 - 0.5 * t); a = (1 - t) ** 0.8 * r.uniform(0.7, 1)
        dots(im, [(x, y, rr * 2.4, a * 0.35)], cols[1], blur=1.6)
        dots(im, [(x, y, rr, a)], cols[0])


# --------------------------------------------------------------------------- Power Strike
def power_strike():
    """Heavy forward cut: a short, thick warm smear in front of the Hero at belt-chest height and a
    bright impact burst at the blade tip. 320x240 per frame, Hero's feet at (90, 228)."""
    W, H = 320, 240
    hx, hy = 232, 164          # contact point: ~62 px above the feet, 132 px in front
    keys = [(-80, 50, 30, .9), (-25, 105, 62, 1), (25, 150, 70, 1), (45, 130, 48, .75), (52, 90, 24, .42), (55, 55, 10, .18)]
    burst = [0, .55, 1.0, .85, .55, .25]
    out = []
    for i, (head, tail, th, al) in enumerate(keys):
        im = canvas(W, H)
        if i in (1, 2, 3):   # warm air pushed ahead of the blade
            glow(im, 175, 160, 110, 52, (1.0, 0.62, 0.22), 0.28 * al)
        rgb, a = crescent(W, H, 100, 156, 132, 80, head, tail, th, al, (1.0, 0.99, 0.90), (1.0, 0.52, 0.10), 31 + i)
        im.alpha_composite(arr(np.ones(a.shape + (3,)) * np.array((1.0, 0.50, 0.10)), np.clip(a * 1.1, 0, 1)).filter(ImageFilter.GaussianBlur(4 * S)))
        im.alpha_composite(arr(rgb, a))
        b = burst[i]
        if b:
            glow(im, hx, hy, 84 * (0.6 + .5 * b), 66 * (0.6 + .5 * b), (1.0, 0.55, 0.14), 0.7 * b)
            srgb, sa = star(W, H, hx, hy, 10, 40 + 44 * min(b, 1) + 12 * (i > 2), 10 * b + 2.5, 8 + 9 * i, WHITE, (1.0, 0.62, 0.18), min(1, b * 1.1), 13)
            im.alpha_composite(arr(srgb, sa))
            r = np.random.default_rng(40)
            fl = []
            for j in range(9):
                ang = r.uniform(-1.3, 1.3); d = (20 + 26 * i) * r.uniform(.7, 1.2)
                fl.append((hx + math.cos(ang) * d * 1.3, hy + math.sin(ang) * d, (5.5 - .6 * i) * r.uniform(.7, 1.2), b))
            if i >= 2: dots(im, fl, (1.0, 0.84, 0.45))
        out.append(finish(im))
    return sheet(out)


# --------------------------------------------------------------------------- Earthbreaker
ROCK_D, ROCK_M, ROCK_L = (0.43, 0.30, 0.20), (0.62, 0.46, 0.31), (0.80, 0.66, 0.48)
DUST, DUST_L = (0.86, 0.75, 0.57), (0.96, 0.90, 0.76)
AMBER = (1.0, 0.70, 0.26)


def rock(im, cx, cy, r, rot, seed, alpha=1.0):
    rr = np.random.default_rng(seed); n = 7
    ang = np.sort(rr.uniform(0, 2 * math.pi, n)) + rot
    rad = r * rr.uniform(.72, 1.1, n)
    pts = [(cx + math.cos(a) * d, cy + math.sin(a) * d * .85) for a, d in zip(ang, rad)]
    poly(im, pts, ROCK_D, alpha, blur=.35)
    top = [(cx + (x - cx) * .78 - r * .12, cy + (y - cy) * .7 - r * .2) for x, y in pts]
    poly(im, top, ROCK_M, alpha, blur=.35)
    hi = [(cx + (x - cx) * .38 - r * .3, cy + (y - cy) * .32 - r * .38) for x, y in pts]
    poly(im, hi, ROCK_L, alpha * .9, blur=.5)


def crack_paths(seed, x0, x1, gy):
    """Jagged cracks running forward along the ground from x0, with a few short branches."""
    r = np.random.default_rng(seed); paths = []
    for k, (dy0, ex) in enumerate([(0, x1), (-3, x1 - 60), (3, x1 - 110)]):
        pts = [(x0, gy + dy0)]; x, y = x0, gy + dy0
        while x < ex:
            x += r.uniform(14, 26); y = gy + dy0 * 2 + r.uniform(-4.5, 4.5) * (1 + k * .3)
            pts.append((x, y))
        paths.append(pts)
        for j in range(2, len(pts) - 1, 3):   # branches
            bx, by = pts[j]; s = -1 if r.random() < .5 else 1
            paths.append([(bx, by), (bx + r.uniform(8, 14), by + s * r.uniform(5, 8)), (bx + r.uniform(16, 26), by + s * r.uniform(8, 13))])
    return paths


def draw_crack(im, pts, grow, width, glow_a):
    """grow: 0..1 how far along the crack is drawn."""
    n = max(2, int(len(pts) * grow + .999))
    P = pts[:n]
    if grow < 1 and n >= 2:
        f = len(pts) * grow - (n - 1)
        if 0 < f < 1:
            (ax, ay), (bx, by) = pts[n - 2], pts[n - 1]
            P = pts[:n - 1] + [(ax + (bx - ax) * f, ay + (by - ay) * f)]
    if len(P) < 2: return
    ws = [width * (1 - .75 * i / (len(pts) - 1)) for i in range(len(P))]
    if glow_a > 0: poly(im, stroke(P, [w * 3.2 for w in ws]), AMBER, glow_a * .45, blur=2.2)
    poly(im, stroke(P, ws), (0.30, 0.19, 0.11), 1, blur=.3)
    if glow_a > 0: poly(im, stroke(P, [w * .45 for w in ws]), (1.0, 0.86, 0.50), glow_a, blur=.3)


def earthbreaker():
    """Ground slam: cracks race forward along the ground with an amber glow, rock chunks burst up in a
    wave, dust rolls out low. 448x220 per frame, Hero's feet at (70, 200); ground line y = 200."""
    W, H, gy = 448, 220, 200
    cracks = crack_paths(5, 92, 380, gy)
    r = np.random.default_rng(9)
    # rocks: (x where they burst, launch frame, vx, vy, size)
    rocks = [(x, 1 + (x - 110) / 95, r.uniform(-.4, 1.2), r.uniform(-44, -30) * (1.05 - (x - 110) / 600), r.uniform(11, 18))
             for x in np.linspace(118, 372, 9)]
    grow = [.18, .55, 1, 1, 1, 1, 1, 1]
    glo = [.6, 1, 1, .85, .6, .38, .2, .06]
    crack_a = [1, 1, 1, 1, 1, .8, .5, .2]
    out = []
    for i in range(8):
        im = canvas(W, H)
        # impact flash at the slam point
        if i <= 2: glow(im, 100, gy - 6, 90 - 14 * i, 34, (1.0, 0.80, 0.42), [.85, .65, .35][i])
        # cracks
        cl = canvas(W, H)
        for k, pth in enumerate(cracks): draw_crack(cl, pth, grow[i], 9 if k < 3 else 4.5, glo[i])
        if crack_a[i] < 1:
            a = np.array(cl); a[..., 3] = (a[..., 3] * crack_a[i]).astype(np.uint8); cl = Image.fromarray(a)
        im.alpha_composite(cl)
        # shockwave: a low dust wall that rolls forward along the ground
        wx = 100 + 290 * min(1, (i + .3) / 4.2); wa = [.5, .85, .95, .85, .65, .4, .2, .06][i]
        for j in range(7):
            px = wx - j * 22; hh = (44 - j * 4.2) * (0.75 + .25 * math.sin(j * 1.7 + i))
            if px < 96: continue
            dots(im, [(px, gy - hh * .4, hh * .95, wa * .8 * (1 - j * .1))], DUST, blur=3.0)
            dots(im, [(px + 4, gy - hh * .6, hh * .5, wa * .6 * (1 - j * .12))], DUST_L, blur=2.0)
        # rocks bursting up in sequence
        for k, (x, f0, vx, vy, sz) in enumerate(rocks):
            t = i - f0
            if t < -0.5: continue
            t = max(t, 0)
            y = gy - 4 + vy * t * 1.4 + 13 * t * t
            if y > gy + 2 and t > 0.4: continue
            a = 1 if t < 2.4 else max(0, 1 - (t - 2.4) / 1.2)
            if t < .3: dots(im, [(x, gy - 6, sz * 1.6, .8)], DUST, blur=1.2)
            rock(im, x + vx * t * 6, min(y, gy - 3), sz * (1 if t > .2 else .65), t * .9 * (1 if k % 2 else -1), 100 + k, a)
            # small pebbles
            for q in range(2):
                dots(im, [(x + (q * 2 - 1) * (8 + 9 * t), min(gy - 2, gy - 8 + vy * t * 1.1 + 15 * t * t), 3.6, a)], ROCK_M)
        out.append(finish(im))
    return sheet(out)


# --------------------------------------------------------------------------- Root Lash
BARK_D, BARK_M, BARK_L = (0.33, 0.22, 0.12), (0.50, 0.36, 0.19), (0.68, 0.56, 0.30)
LEAF_D, LEAF_L = (0.30, 0.55, 0.18), (0.58, 0.80, 0.30)


def leaf(im, x, y, ang, L, alpha=1.0):
    ca, sa = math.cos(ang), math.sin(ang)
    pts = []
    for t in np.linspace(0, 1, 9):
        pts.append((t * L, L * .34 * math.sin(math.pi * t) ** .8))
    pts += [(t * L, -L * .34 * math.sin(math.pi * t) ** .8) for t in np.linspace(1, 0, 9)]
    R = lambda p: (x + p[0] * ca - p[1] * sa, y + p[0] * sa + p[1] * ca)
    poly(im, [R(p) for p in pts], LEAF_D, alpha, blur=.3)
    poly(im, [R(p) for p in pts if p[1] <= 0] + [R((L * .9, 0)), R((L * .1, 0))], LEAF_L, alpha * .9, blur=.4)


def root(im, path, grow, base_w, alpha, leaves, seed):
    n = max(2, int(len(path) * grow))
    P = path[:n]
    ws = [base_w * (1 - .85 * (j / (len(path) - 1)) ** .9) for j in range(n)]
    ws[-1] *= .5
    poly(im, stroke(P, ws), BARK_D, alpha, blur=.3)
    up = [(x - .0, y - w * .14) for (x, y), w in zip(P, ws)]
    poly(im, stroke(up, [w * .62 for w in ws]), BARK_M, alpha, blur=.35)
    hi = [(x, y - w * .26) for (x, y), w in zip(P, ws)]
    poly(im, stroke(hi, [w * .2 for w in ws]), BARK_L, alpha * .85, blur=.4)
    r = np.random.default_rng(seed)
    for (fr, side) in leaves:
        j = int(fr * (len(path) - 1))
        if j < n - 1:
            x, y = path[j]; x2, y2 = path[min(j + 1, len(path) - 1)]
            a = math.atan2(y2 - y, x2 - x) + side * r.uniform(.7, 1.1)
            leaf(im, x, y, a, 19 + r.uniform(-3, 4), alpha)
    return P[-1]


def root_lash():
    """Roots whip out of the ground in front of the Hero and lash forward at belt height
    (~55-70 px above the ground), then sink back with falling leaves. 448x200 per frame,
    Hero's feet at (70, 190); ground line y = 190."""
    W, H, gy = 448, 200, 190
    # three roots: emerge point, control points, tip (belt height ~ gy-62)
    roots = [
        (bez((112, gy + 4), (125, gy - 70), (250, gy - 95), (372, gy - 64), 48), 24, [(.3, 1), (.5, -1), (.68, 1), (.85, -1)], 1),
        (bez((150, gy + 4), (165, gy - 40), (250, gy - 30), (338, gy - 40), 44), 18, [(.4, -1), (.65, 1), (.85, -1)], 2),
        (bez((96, gy + 4), (106, gy - 52), (175, gy - 90), (262, gy - 88), 40), 14, [(.45, 1), (.75, -1)], 3),
    ]
    grow = [.22, .62, 1, 1, .9, .62, .3]
    alpha = [1, 1, 1, 1, .9, .7, .4]
    out = []
    for i in range(7):
        im = canvas(W, H)
        # dirt burst where they break the ground
        da = [.9, .8, .55, .35, .2, .1, .05][i]
        for x in (96, 112, 150):
            dots(im, [(x + dx * (1 + i * .5), gy - 6 - abs(dx) * .2 - i * 3, 11 - abs(dx) * .15, da) for dx in (-12, -4, 6, 14)], (0.55, 0.41, 0.27), blur=1.0)
        tips = []
        for k, (path, w, lv, sd) in enumerate(roots):
            g = grow[i] if k != 2 else max(0, grow[i] - .12 if i < 3 else grow[i])
            if g < .05: continue
            # the whip: tip snaps a little past and back
            if i in (2, 3):
                snap = [0, 0, 6, -3][i] * (1 if k != 1 else .6)
                path = [(x, y + snap * (j / len(path)) ** 2) for j, (x, y) in enumerate(path)]
            tips.append(root(im, path, g, w, alpha[i], lv, sd + i))
        # crack of the lash at the tip
        if i in (2, 3):
            for (tx, ty) in tips[:2]:
                glow(im, tx + 6, ty, 30, 22, (0.80, 0.95, 0.50), .45 if i == 2 else .25)
                srgb, sa = star(W, H, tx + 6, ty, 6, 18 if i == 2 else 24, 3, 20, (0.97, 1.0, 0.86), (0.62, 0.86, 0.32), .9 if i == 2 else .5, 4)
                im.alpha_composite(arr(srgb, sa))
        # loose leaves fluttering off
        if i >= 3:
            r = np.random.default_rng(77)
            for q in range(6):
                lx = r.uniform(180, 380) + (i - 3) * r.uniform(4, 10); ly = gy - r.uniform(50, 100) + (i - 3) * r.uniform(8, 16)
                leaf(im, lx, ly, r.uniform(0, 6.28) + i * .7, 15, max(0, 1 - (i - 3) * .22))
        out.append(finish(im))
    return sheet(out)


# --------------------------------------------------------------------------- Flame Cleave
def flame_tongues(im, cx, cy, rx, ry, head, tail, length, alpha, seed, t):
    """Small flame licks rising off the outer rim of the arc."""
    r = np.random.default_rng(seed)
    for j in range(10):
        u = r.uniform(.04, .8)
        th = math.radians(head - u * tail)
        x, y = cx + rx * math.cos(th), cy + ry * math.sin(th)
        L = length * (1 - u) * r.uniform(.4, 1.3)
        if L < 3: continue
        bend = r.uniform(-.3, .3) + t * .5
        tip = (x - 4 - L * .25 + L * bend * .3, y - L)
        pts = stroke(bez((x, y), (x - 2, y - L * .4), (tip[0] + 3, tip[1] + L * .3), tip, 12), [L * .42 * (1 - k / 11) ** .7 + .5 for k in range(12)])
        poly(im, pts, (1.0, 0.42, 0.08), alpha * .8, blur=1.1)
        pts2 = stroke(bez((x, y), (x - 1, y - L * .3), (tip[0] + 2, tip[1] + L * .45), (tip[0] + 1, tip[1] + L * .35), 10), [L * .22 * (1 - k / 9) + .3 for k in range(10)])
        poly(im, pts2, (1.0, 0.85, 0.40), alpha * .9, blur=.7)


def flame_cleave():
    """A wide fiery sword arc in front of the Hero (belt to head height, never far above it), flame
    licks on its rim, a low fire wash along the ground ahead and embers. 448x260 per frame,
    Hero's feet at (90, 245)."""
    W, H = 448, 260
    cx, cy, rx, ry = 100, 172, 228, 96
    keys = [(-75, 55, 34, .9), (-20, 115, 72, 1), (32, 160, 84, 1), (52, 150, 62, .9), (58, 110, 36, .6), (60, 75, 16, .32), (60, 40, 6, .12)]
    out = []
    for i, (head, tail, th, al) in enumerate(keys):
        im = canvas(W, H)
        glow(im, 230, 186, 200, 76, (1.0, 0.42, 0.08), .42 * al)
        rgb, a = crescent(W, H, cx, cy, rx, ry, head, tail, th, al, (1.0, 0.96, 0.72), (1.0, 0.36, 0.06), 51 + i)
        base = arr(rgb, a)
        soft = arr(np.ones(a.shape + (3,)) * np.array((1.0, 0.30, 0.05)), np.clip(a * .9, 0, 1)).filter(ImageFilter.GaussianBlur(5 * S))
        im.alpha_composite(soft)
        im.alpha_composite(base)
        flame_tongues(im, cx, cy, rx, ry, head, tail, 34 * al, al, 60 + i, i / 6)
        # low fire wash along the ground in front (the part that reaches small mobs)
        if 1 <= i <= 5:
            fa = [0, .55, .9, .8, .55, .3][i]; fx = 150 + 60 * i
            rq = np.random.default_rng(90 + i)
            for q in range(7):
                x = fx - q * 26 + rq.uniform(-6, 6)
                if x < 150: continue
                h = (34 - q * 3.2) * rq.uniform(.55, 1.15)
                pts = stroke(bez((x - 8, 244), (x - 4, 244 - h * .5), (x + 2, 244 - h * .8), (x - 3, 244 - h), 10), [h * .55 * (1 - k / 9) ** .6 + .5 for k in range(10)])
                poly(im, pts, (1.0, 0.45, 0.10), fa * (1 - q * .08), blur=1.4)
                pts = stroke(bez((x - 6, 244), (x - 3, 244 - h * .4), (x, 244 - h * .55), (x - 2, 244 - h * .62), 8), [h * .3 * (1 - k / 7) + .4 for k in range(8)])
                poly(im, pts, (1.0, 0.86, 0.45), fa * (1 - q * .08), blur=.9)
        if i >= 1:
            ember_field(im, 70, 26, 170, 400, 120, 240, min(1, (i - 1) / 5))
        out.append(finish(im))
    return sheet(out)


def main():
    for name, fn in [('power_strike_v2', power_strike), ('earthbreaker_v2', earthbreaker), ('root_lash_v2', root_lash), ('flame_cleave_v2', flame_cleave)]:
        p = os.path.join(OUT, name + '.png')
        assert not os.path.exists(p) or os.environ.get('SKV2_REBUILD'), p
        im = fn(); im.save(p, optimize=True); print(name, im.size)


if __name__ == '__main__':
    main()
