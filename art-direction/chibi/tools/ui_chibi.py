#!/usr/bin/env python3
"""Chibi UI skin (Dec 2026): builds every PNG in public/art/ui-chibi/.

Parchment and honey-wood pieces, light from the top left. Shapes are drawn at 4x, lit from a
height field (rounded beams, recessed wells, enamel buttons) and reduced, so edges are clean.
Wood grain and parchment mottling are painted textures (art-direction/chibi/ui/tex_wood.jpg,
tex_parchment.jpg), made seamless along the stretch direction of each piece.

Run: python3 art-direction/chibi/tools/ui_chibi.py
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC = os.path.join(ROOT, 'art-direction', 'chibi', 'ui')
OUT = os.path.join(ROOT, 'public', 'art', 'ui-chibi')
S = 4
L = np.array([-0.55, -0.62, 0.56]); L = L / np.linalg.norm(L)   # light from the top left

WOOD_D = np.array([116, 62, 26.]); WOOD_L = np.array([240, 172, 88.])

def lum_tex(name):
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    a = np.asarray(im).astype(float)
    return a

_WOOD = lum_tex('tex_wood.jpg'); _PARCH = lum_tex('tex_parchment.jpg')

def seamless(a, axis, n):
    """crop n samples along axis and cross-fade the ends so the result tiles along that axis"""
    a = np.moveaxis(a, axis, 0)
    n = min(n, a.shape[0] // 2 - 1)
    first, second = a[:n], a[n:2 * n]
    w = (np.arange(n) / n).reshape(-1, *([1] * (a.ndim - 1)))
    out = first * w + second * (1 - w)
    return np.moveaxis(out, 0, axis)

def wood_field(w, h, period, vertical=False, seed=0, plank_h=22):
    """wood grain 0..1 at S scale; grain runs along x (along y if vertical) and tiles with 'period' logical px"""
    rng = np.random.RandomState(seed)
    plank = _WOOD[135:250, :, :].mean(2)
    plank = (plank - plank.min()) / (plank.max() - plank.min())
    img = Image.fromarray((plank * 255).astype(np.uint8))
    sc = plank_h * S / img.height
    img = img.resize((int(img.width * sc), plank_h * S), Image.BICUBIC)
    p = np.asarray(img).astype(float) / 255
    p = nd.gaussian_filter(p, (0.5 * S / 4, 1.2 * S))
    per = int(period * S)
    while p.shape[1] < 2 * per + 4: p = np.tile(p, (1, 2))
    p = seamless(p, 1, per)
    across, along = (w, h) if vertical else (h, w)
    rows = (rng.randint(0, p.shape[0]) + np.arange(across * S)) % p.shape[0]
    cols = (rng.randint(0, per) + np.arange(along * S)) % per
    out = p[rows][:, cols]
    if vertical: out = out.T
    return (out - 0.5) * 2.3 + 0.5

def wood_rgb(f, tint=1.0, warm=0.0):
    c = WOOD_D[None, None] + (WOOD_L - WOOD_D)[None, None] * f[..., None]
    c = c * tint
    c[..., 0] *= 1 + warm; c[..., 2] *= 1 - warm
    return c

def parch_field(w, h, seed=0, px=None, py=None):
    """parchment colours, S-scale, tileable when px/py given (logical period)"""
    a = _PARCH
    rng = np.random.RandomState(seed)
    sz = 380
    ox, oy = rng.randint(0, 1024 - 2 * sz - 1), rng.randint(0, 1024 - 2 * sz - 1)
    c = a[oy:oy + 2 * sz, ox:ox + 2 * sz]
    c = seamless(seamless(c, 0, sz), 1, sz)
    im = Image.fromarray(c.astype(np.uint8)).resize((int(w * S) if px is None else px * S, int(h * S) if py is None else py * S), Image.BICUBIC)
    c = np.asarray(im).astype(float)
    if px is None and py is None:
        pass
    # lift and warm slightly
    c = c * 1.045 + np.array([4, 2, -2])
    return np.clip(c, 0, 255)

class Cv:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.rgb = np.zeros((h * S, w * S, 3)); self.a = np.zeros((h * S, w * S))
    def put(self, mask, rgb, alpha=1.0):
        m = (mask * alpha)[..., None]
        a0 = self.a[..., None]
        oa = m + a0 * (1 - m)
        self.rgb = np.where(oa > 1e-6, (rgb * m + self.rgb * a0 * (1 - m)) / np.maximum(oa, 1e-6), 0)
        self.a = oa[..., 0]
    def image(self):
        out = np.dstack([np.clip(self.rgb, 0, 255), self.a * 255]).astype(np.uint8)
        im = Image.fromarray(out, 'RGBA')
        # premultiplied-style reduce so no dark fringes
        arr = np.asarray(im).astype(float)
        al = arr[..., 3:4] / 255
        pm = arr[..., :3] * al
        pmi = Image.fromarray(np.dstack([pm, arr[..., 3:4]]).astype(np.uint8), 'RGBA')
        sm = np.asarray(pmi.resize((self.w, self.h), Image.BOX)).astype(float)
        a2 = sm[..., 3:4] / 255
        rgb = np.where(a2 > 0.004, sm[..., :3] / np.maximum(a2, 0.004), 0)
        return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), sm[..., 3:4]]).astype(np.uint8), 'RGBA')

def mk(w, h, fn):
    im = Image.new('L', (w * S, h * S), 0); d = ImageDraw.Draw(im); fn(d)
    return np.asarray(im).astype(float) / 255

def rr(x0, y0, x1, y1, r, w=None):
    def f(d): d.rounded_rectangle([x0 * S, y0 * S, x1 * S - 1, y1 * S - 1], radius=r * S, fill=255)
    return f

def rr_corners(x0, y0, x1, y1, r, corners):
    def f(d): d.rounded_rectangle([x0 * S, y0 * S, x1 * S - 1, y1 * S - 1], radius=r * S, fill=255, corners=corners)
    return f

def ell(cx, cy, rx, ry):
    def f(d): d.ellipse([(cx - rx) * S, (cy - ry) * S, (cx + rx) * S - 1, (cy + ry) * S - 1], fill=255)
    return f

def union(*ms):
    out = ms[0].copy()
    for m in ms[1:]: out = np.maximum(out, m)
    return out

def height_normals(mask, bevel, invert=False, soft=0.55):
    m = mask > 0.5
    d = nd.distance_transform_edt(m) / S
    hg = np.clip(d / bevel, 0, 1)
    hg = np.sin(hg * np.pi / 2)
    hg = nd.gaussian_filter(hg, soft * S)
    z = hg * bevel * S * 0.9 * (-1 if invert else 1)
    gy, gx = np.gradient(z)
    n = np.dstack([-gx, -gy, np.ones_like(z)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n, d

def shade(mask, base, bevel, k=1.5, spec=0.35, rim=0.55, rimcol=(112, 62, 28), rimw=1.5, invert=False, ao=0.0):
    """lit colour for a shape: base is (H,W,3) or a tuple"""
    if isinstance(base, tuple):
        base = np.ones(mask.shape + (3,)) * np.array(base, float)
    n, d = height_normals(mask, bevel, invert)
    dot = (n * L).sum(2)
    lit = dot - L[2]
    col = base * (1 + k * lit[..., None])
    hi = np.clip(lit - 0.22, 0, 1)[..., None] ** 1.3 * spec * 1.6
    col = col + np.array([255, 236, 190.]) * hi
    # shadow side rim: warm brown, strongest on the lower-right, nearly gone on the upper-left
    sh = np.clip(n[..., 0] * 0.62 + n[..., 1] * 0.78, 0, 1) if not invert else np.clip(-n[..., 0] * 0.62 - n[..., 1] * 0.78, 0, 1)
    prox = np.exp(-np.maximum(d - 0.3, 0) / rimw)
    ra = (rim * (0.18 + 0.82 * sh) * prox)[..., None]
    col = col * (1 - ra) + np.array(rimcol, float) * ra
    return np.clip(col, 0, 255)

def inner_shadow(cv, region, caster, off=(2, 3), blur=3.0, amt=0.38, col=(96, 58, 28)):
    """cast the shadow of 'caster' (frame) onto 'region' (what lies under it), light from the top left"""
    sh = np.roll(np.roll(caster, int(off[1] * S), 0), int(off[0] * S), 1)
    sh = nd.gaussian_filter(sh, blur * S / 2)
    a = np.clip(sh * amt, 0, 1) * region
    cv.put(a, np.ones(region.shape + (3,)) * np.array(col, float))

def px_period(w, inset):  # periodic length of the stretchable middle
    return w - 2 * inset

def save(im, name, folder=OUT):
    os.makedirs(folder, exist_ok=True)
    im.save(os.path.join(folder, name))
    return im

# ---------- shared bits ----------
def mitre_tex(w, h, per_x, per_y, seed=0, plank_h=22):
    fh = wood_field(w, h, per_x, False, seed, plank_h); fv = wood_field(w, h, per_y, True, seed + 7, plank_h)
    yy, xx = np.mgrid[0:h * S, 0:w * S]
    dx = np.minimum(xx, w * S - 1 - xx); dy = np.minimum(yy, h * S - 1 - yy)
    t = np.clip((dx - dy) / (2.0 * S) * 0.5 + 0.5, 0, 1)
    return fh * t + fv * (1 - t)

def parch_tile(w, h, px, py, seed=1, tone=1.0, ox=0, oy=0):
    c = parch_field(px, py, seed=seed, px=px, py=py)
    iy = ((np.arange(h * S) - oy * S) % (py * S)); ix = ((np.arange(w * S) - ox * S) % (px * S))
    return np.clip(c[iy][:, ix] * tone, 0, 255)

def ring_pt(cv, cx, cy, r, col=(216, 170, 84), sock=True, bevel=None):
    if sock:
        cv.put(mk(cv.w, cv.h, ell(cx + 0.5, cy + 0.9, r + 0.9, r + 0.9)), np.ones((cv.h * S, cv.w * S, 3)) * np.array([84, 46, 22.]), 0.55)
    m = mk(cv.w, cv.h, ell(cx, cy, r, r))
    cv.put(m, shade(m, col, bevel or r * 0.9, k=1.9, spec=0.75, rim=0.5))

def panel(name, w, h, inset, frame, r, tint=1.0, stud=0, ptone=1.0, seed=3, plank_h=22, warm=0.0, folder=OUT, save_it=True):
    cv = Cv(w, h)
    mw, mh = w - 2 * inset, h - 2 * inset
    outer = mk(w, h, rr(0, 0, w, h, r))
    hole = mk(w, h, rr(frame, frame, w - frame, h - frame, max(r - frame, 2) + 2))
    ring = outer * (1 - hole)
    under = mk(w, h, rr(frame - 3, frame - 3, w - frame + 3, h - frame + 3, max(r - frame, 2) + 3))
    pa = parch_tile(w, h, mw, mh, seed=seed, tone=ptone, ox=inset, oy=inset)
    cv.put(under, pa)
    inner_shadow(cv, under * (1 - ring), ring, off=(1.4, 2.2), blur=3.2, amt=0.30)
    f = mitre_tex(w, h, mw, mh, seed, plank_h)
    base = wood_rgb(f, tint, warm)
    cv.put(ring, shade(ring, base, min(frame / 3.0, 5.0), k=0.9, spec=0.5, rim=0.32, rimcol=(112, 62, 28), rimw=1.2))
    if stud:
        o = frame * 0.8
        for cx, cy in [(o, o), (w - o, o), (o, h - o), (w - o, h - o)]:
            ring_pt(cv, cx, cy, stud)
    im = cv.image()
    if save_it: save(im, name, folder)
    return im

def cut(im, box, name):
    save(im.crop(box), name)

# ---------- window ----------
def build_window():
    im = panel('window_panel.png', 128, 128, 32, 14, 18, stud=6.2, ptone=1.0, seed=3)
    for n, b in [('tl', (0, 0, 32, 32)), ('tr', (96, 0, 128, 32)), ('bl', (0, 96, 32, 128)), ('br', (96, 96, 128, 128))]:
        cut(im, b, 'window_corner_%s.png' % n)
    cut(im, (32, 0, 96, 32), 'window_edge_top.png'); cut(im, (32, 96, 96, 128), 'window_edge_bottom.png')
    cut(im, (0, 32, 32, 96), 'window_edge_left.png'); cut(im, (96, 32, 128, 96), 'window_edge_right.png')
    cv = Cv(64, 64)
    cv.put(np.ones((64 * S, 64 * S)), parch_tile(64, 64, 64, 64, seed=3))
    save(cv.image().convert('RGB'), 'window_fill.png')

# ---------- leaves ----------
def leaf_mask(w, h, bx, by, length, width, ang, flip=False):
    pts = []; n = 28
    up = [(t * length, math.sin(math.pi * t) ** 0.8 * width / 2 * (1 - 0.25 * t)) for t in [i / n for i in range(n + 1)]]
    lo = [(x, -y) for x, y in reversed(up)]
    a = math.radians(ang)
    for x, y in up + lo:
        if flip: x = -x
        ax = -a if flip else a
        pts.append(((bx + x * math.cos(ax) - y * math.sin(ax)) * S, (by + x * math.sin(ax) + y * math.cos(ax)) * S))
    im = Image.new('L', (w * S, h * S), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.asarray(im).astype(float) / 255, (bx, by, a, length, flip)

def draw_leaf(cv, bx, by, length, width, ang, flip=False, col=(96, 164, 62)):
    m, (bx, by, a, length, flip) = leaf_mask(cv.w, cv.h, bx, by, length, width, ang, flip)
    yy, xx = np.mgrid[0:cv.h * S, 0:cv.w * S]
    grad = 1 + 0.18 * (1 - yy / (cv.h * S))[..., None]
    cv.put(m, shade(m, np.ones(m.shape + (3,)) * np.array(col) * grad, width * 0.45, k=1.5, spec=0.5, rim=0.55, rimcol=(40, 78, 30), rimw=1.3))
    # midrib
    ax = -a if flip else a
    sgn = -1 if flip else 1
    x0, y0 = bx, by
    x1, y1 = bx + sgn * length * 0.88 * math.cos(ax), by + length * 0.88 * math.sin(ax)
    im = Image.new('L', (cv.w * S, cv.h * S), 0); ImageDraw.Draw(im).line([(x0 * S, y0 * S), (x1 * S, y1 * S)], fill=255, width=int(0.9 * S))
    rib = np.asarray(im).astype(float) / 255 * m
    cv.put(rib, np.ones(m.shape + (3,)) * np.array([176, 220, 120.]), 0.55)

# ---------- title bar ----------
def build_title():
    w, h, inset = 192, 64, 36
    cv = Cv(w, h)
    y0 = 12
    outer = mk(w, h, rr(0, y0, w, h - 1, 14))
    plaque = mk(w, h, rr(inset - 2, y0 + 7, w - inset + 2, h - 8, 7))
    ring = outer * (1 - plaque)
    f = mitre_tex(w, h, w - 2 * inset, 40, 11, 20)
    cv.put(ring, shade(ring, wood_rgb(f, 1.0), 6.2, k=1.0, spec=0.4, rim=0.35, rimw=1.3))
    pa = parch_tile(w, h, w - 2 * inset, 40, seed=5, tone=1.03, ox=inset)
    pm = mk(w, h, rr(inset, y0 + 9, w - inset, h - 10, 5))
    cv.put(plaque, shade(plaque, pa, 3.5, k=0.8, spec=0.0, rim=0.3, invert=True))
    inner_shadow(cv, pm, ring, off=(1.2, 2.0), blur=2.2, amt=0.3)
    cy = y0 + (h - 1 - y0) / 2
    for cx in (17, w - 17):
        ring_pt(cv, cx, cy + 4, 5.6)
    for flip in (False, True):
        bx = 30 if not flip else w - 30
        sg = -1 if flip else 1
        draw_leaf(cv, bx, 24, 27, 13, -148, flip, col=(88, 156, 56))
        draw_leaf(cv, bx - sg * 1, 24, 23, 12, -98, flip, col=(116, 180, 68))
    save(cv.image(), 'title_bar.png')

# ---------- buttons ----------
FACE = {'green': (118, 178, 74), 'wood': (238, 204, 138), 'red': (224, 92, 66)}
RIMC = {'green': (56, 104, 44), 'wood': (150, 96, 44), 'red': (128, 40, 32)}

def button(variant, state, w=96, h=44):
    cv = Cv(w, h)
    outer = mk(w, h, rr(0, 0, w, h, 13))
    f = mitre_tex(w, h, w - 32, h - 28, 21, 18)
    cv.put(outer, shade(outer, wood_rgb(f, 0.93), 5.0, k=1.1, spec=0.35, rim=0.4))
    top, bot = (3, 37) if state != 'pressed' else (6, 40)
    face = mk(w, h, rr(4, top, w - 4, bot, 9.5))
    # soft contact shadow of the face on the wood base
    cv.put(np.roll(nd.gaussian_filter(face, 1.2 * S), int(1.5 * S), 0) * outer, np.ones(face.shape + (3,)) * np.array([84, 46, 22.]), 0.5 if state != 'pressed' else 0.25)
    base = np.array(FACE[variant], float)
    k = {'normal': 1.0, 'hover': 1.1, 'pressed': 0.88}[state]
    yy = np.mgrid[0:h * S, 0:w * S][0] / (h * S)
    col = base[None, None] * k * (1.12 - 0.3 * yy)[..., None]
    if state == 'hover': col = col + np.array([14, 12, 6.])
    sh = shade(face, col, 7.0, k=0.9, spec=0.35, rim=0.45, rimcol=RIMC[variant], rimw=2.0, invert=(state == 'pressed'))
    cv.put(face, sh)
    gl = mk(w, h, rr(11, top + 3, w - 11, top + 9, 3))
    gl = nd.gaussian_filter(gl, 0.7 * S)
    cv.put(gl * face, np.ones(gl.shape + (3,)) * np.array([255, 250, 224.]), 0.20 if state != 'pressed' else 0.08)
    save(cv.image(), 'btn_%s_%s.png' % (variant, state))

def build_buttons():
    for v in FACE:
        for s in ('normal', 'hover', 'pressed'): button(v, s)

def close_btn(state, d=36):
    cv = Cv(d, d)
    c = d / 2.
    outer = mk(d, d, ell(c, c, c, c))
    f = mitre_tex(d, d, 60, 60, 31, 16)
    cv.put(outer, shade(outer, wood_rgb(f, 0.95), 4.5, k=1.5, spec=0.45, rim=0.65))
    off = 1.5 if state == 'pressed' else 0
    face = mk(d, d, ell(c, c + off, c - 4.2, c - 4.2))
    base = np.array((226, 84, 62.)) * {'normal': 1.0, 'hover': 1.1, 'pressed': 0.86}[state]
    if state == 'hover': base = base + np.array([12, 14, 8.])
    cv.put(face, shade(face, tuple(base), 6.5, k=1.2, spec=0.55, rim=0.55, rimcol=(128, 40, 32), rimw=1.8, invert=(state == 'pressed')))
    for (dx, dy, col, al) in [(0.9, 1.3, (120, 30, 24.), 0.55), (0, 0, (255, 244, 214.), 1.0)]:
        im = Image.new('L', (d * S, d * S), 0); dr = ImageDraw.Draw(im)
        a = 5.0
        for sx, sy in [(-1, -1), (-1, 1)]:
            dr.line([((c + dx + sx * a) * S, (c + off + dy + sy * a) * S), ((c + dx - sx * a) * S, (c + off + dy - sy * a) * S)], fill=255, width=int(3.4 * S))
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = (c + dx + sx * a) * S, (c + off + dy + sy * a) * S; r = 1.7 * S
                dr.ellipse([x - r, y - r, x + r, y + r], fill=255)
        m = np.asarray(im).astype(float) / 255
        cv.put(m * face, np.ones(m.shape + (3,)) * np.array(col), al)
    save(cv.image(), 'close_%s.png' % state)

# ---------- slots ----------
def slot(state, w=64, h=64):
    sel = state == 'selected'
    cv = Cv(w, h)
    fr = 8 if sel else 7
    outer = mk(w, h, rr(0, 0, w, h, 11))
    well = mk(w, h, rr(fr, fr, w - fr, h - fr, 5.5))
    ring = outer * (1 - well)
    f = mitre_tex(w, h, w - 28, h - 28, 41, 16)
    if sel:
        gd, gl = np.array([196, 126, 28.]), np.array([255, 228, 120.])
        base = gd[None, None] + (gl - gd)[None, None] * f[..., None]
    else:
        base = wood_rgb(f, {'normal': 0.94, 'hover': 1.08}[state], 0.0)
        if state == 'hover': base = base + np.array([10, 8, 0.])
    pa = parch_tile(w, h, w - 28, h - 28, seed=9, ox=14, oy=14, tone={'normal': 0.9, 'hover': 0.95, 'selected': 1.06}[state])
    under = mk(w, h, rr(fr - 2, fr - 2, w - fr + 2, h - fr + 2, 6))
    cv.put(under, pa)
    cv.put(well, shade(well, pa, 3.2, k=0.7, spec=0.0, rim=0.0, invert=True))
    inner_shadow(cv, well, ring, off=(1.2, 1.8), blur=2.6, amt=0.34)
    cv.put(ring, shade(ring, base, fr / 2.0, k=1.1, spec=0.45 if sel else 0.35, rim=0.4, rimcol=(130, 70, 20) if sel else (112, 62, 28)))
    if sel:
        for cx, cy in [(5.4, 5.4), (w - 5.4, 5.4), (5.4, h - 5.4), (w - 5.4, h - 5.4)]:
            ring_pt(cv, cx, cy, 2.6, col=(255, 240, 170), sock=False)
    save(cv.image(), 'slot_%s.png' % state)

# ---------- bars ----------
def bar_frame(w=128, h=26):
    cv = Cv(w, h)
    outer = mk(w, h, rr(0, 0, w, h, 13))
    well = mk(w, h, rr(5, 5, w - 5, h - 5, 8))
    ring = outer * (1 - well)
    f = mitre_tex(w, h, w - 28, 40, 51, 16)
    yy = np.mgrid[0:h * S, 0:w * S][0] / (h * S)
    wellcol = np.ones((h * S, w * S, 3)) * np.array([88, 52, 30.]) * (1.1 - 0.35 * yy)[..., None]
    cv.put(well, shade(well, wellcol, 4.0, k=1.0, spec=0.25, rim=0.0, invert=True))
    inner_shadow(cv, well, ring, off=(0.8, 1.6), blur=2.0, amt=0.45, col=(40, 22, 12))
    cv.put(ring, shade(ring, wood_rgb(f, 0.98), 4.0, k=1.1, spec=0.4, rim=0.4))
    save(cv.image(), 'bar_frame.png')

BARC = {'hp': ((238, 92, 78), (150, 40, 38)), 'mp': ((88, 152, 238), (36, 70, 150)), 'xp': ((248, 204, 72), (168, 112, 24))}
def bar_fill(kind, w=48, h=16):
    cv = Cv(w, h)
    m = mk(w, h, rr(0, 0, w, h, 8))
    base, rimc = BARC[kind]
    yy = np.mgrid[0:h * S, 0:w * S][0] / (h * S)
    col = np.ones((h * S, w * S, 3)) * np.array(base, float) * (1.16 - 0.34 * yy)[..., None]
    cv.put(m, shade(m, col, 6.5, k=1.0, spec=0.35, rim=0.6, rimcol=rimc, rimw=2.0))
    gl = mk(w, h, rr(5, 2.2, w - 5, 5.6, 1.7)); gl = nd.gaussian_filter(gl, 0.6 * S)
    cv.put(gl * m, np.ones(gl.shape + (3,)) * np.array([255, 250, 230.]), 0.42)
    save(cv.image(), 'bar_fill_%s.png' % kind)

def glyph(kind, cx, cy, sc):
    pts = []
    if kind == 'hp':
        for i in range(64):
            t = i / 64 * 2 * math.pi
            x = 16 * math.sin(t) ** 3; y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
            pts.append((cx + x * sc / 17, cy + y * sc / 17 + 0.5))
    elif kind == 'mp':
        for i in range(0, 41):
            t = i / 40
            ang = math.pi * t
            r = 0.9 * math.sin(ang) ** 0.9
            pts.append((cx + math.sin(ang) * r * sc * 0.62, cy + (-math.cos(ang) * 0.55 + 0.1) * sc * 0.9 - (1 - t) * 0))
        pts = [(cx, cy - sc * 0.95)]
        for i in range(0, 25):
            a = math.pi * 1.0 * i / 24
            pts.append((cx + math.sin(a) * sc * 0.62 * (1 if True else 1), cy - sc * 0.15 + (1 - math.cos(a)) * sc * 0.0 + (math.cos(a) * -0.0)))
        pts = []
        for i in range(0, 61):
            a = 2 * math.pi * i / 60
            # teardrop: pointed top, round bottom
            x = math.sin(a) * (1 - math.cos(a)) / 2 * 1.05
            y = -math.cos(a) * 0.9
            pts.append((cx + x * sc * 1.15, cy + y * sc * 0.95 + 0.9))
    else:
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5; r = 1.0 if i % 2 == 0 else 0.45
            pts.append((cx + math.cos(a) * r * sc * 0.98, cy + math.sin(a) * r * sc * 0.98 + 0.5))
    return pts

def bar_icon(kind, d=28):
    cv = Cv(d, d); c = d / 2.
    outer = mk(d, d, ell(c, c, c, c))
    f = mitre_tex(d, d, 60, 60, 61, 16)
    cv.put(outer, shade(outer, wood_rgb(f, 0.95), 4.0, k=1.5, spec=0.45, rim=0.65))
    face = mk(d, d, ell(c, c, c - 3.2, c - 3.2))
    base, rimc = BARC[kind]
    yy = np.mgrid[0:d * S, 0:d * S][0] / (d * S)
    col = np.ones((d * S, d * S, 3)) * np.array(base, float) * (1.14 - 0.3 * yy)[..., None]
    cv.put(face, shade(face, col, 5.5, k=1.1, spec=0.5, rim=0.55, rimcol=rimc, rimw=1.8))
    for (dx, dy, colr, al) in [(0.4, 0.9, rimc, 0.55), (0, 0, (255, 246, 222), 1.0)]:
        im = Image.new('L', (d * S, d * S), 0)
        ImageDraw.Draw(im).polygon([((x + dx) * S, (y + dy) * S) for x, y in glyph(kind, c, c, 6.6)], fill=255)
        m = np.asarray(im).astype(float) / 255
        cv.put(m * face, np.ones(m.shape + (3,)) * np.array(colr, float), al)
    save(cv.image(), 'bar_icon_%s.png' % kind)

# ---------- tooltip, dialog ----------
def build_tooltip():
    panel('tooltip_panel.png', 64, 64, 16, 5, 11, tint=0.9, stud=0, ptone=1.04, seed=21, plank_h=14)

def build_dialog():
    panel('dialog_box.png', 96, 96, 30, 10, 17, tint=0.84, stud=4.2, ptone=1.04, seed=33, plank_h=18, warm=0.03)
    panel('dialog_name.png', 96, 34, 16, 5, 12, tint=0.86, stud=0, ptone=0.98, seed=35, plank_h=14, warm=0.03)
    # tail: a wood-framed parchment point that overlaps the bottom edge of the box (its top 10 px cover the frame)
    w, h = 34, 40
    cv = Cv(w, h)
    om = Image.new('L', (w * S, h * S), 0)
    ImageDraw.Draw(om).polygon([(0, -30 * S), (w * S, -30 * S), (w * S, 0), (3 * S, (h - 1) * S), (0, (h - 14) * S)], fill=255)
    outer = nd.gaussian_filter(np.asarray(om).astype(float) / 255, 0.35 * S)
    fp = nd.binary_erosion(outer > 0.5, structure=nd.generate_binary_structure(2, 1), iterations=int(6 * S), border_value=1).astype(float)
    ring = outer * (1 - fp)
    pa = parch_tile(w, h, 64, 64, seed=33, tone=1.04)
    cv.put(fp, pa)
    f = mitre_tex(w, h, 60, 60, 36, 18)
    cv.put(ring, shade(ring, wood_rgb(f, 0.84, 0.03), 3.6, k=1.0, spec=0.35, rim=0.35))
    save(cv.image(), 'dialog_tail.png')
    # next arrow
    cv = Cv(16, 14)
    m = Image.new('L', (16 * S, 14 * S), 0); ImageDraw.Draw(m).polygon([(2 * S, 1.5 * S), (14 * S, 1.5 * S), (8 * S, 12.5 * S)], fill=255)
    m = nd.gaussian_filter(np.asarray(m).astype(float) / 255, 0.5 * S)
    cv.put(m, shade(m, (240, 176, 46), 3.4, k=1.5, spec=0.55, rim=0.6, rimcol=(150, 84, 20)))
    save(cv.image(), 'dialog_next.png')

# ---------- tabs ----------
def tab(state, w=64, h=36):
    cv = Cv(w, h)
    c = (True, True, False, False)
    outer = mk(w, h, rr_corners(0, 0, w, h + 12, 11, c))
    outer[h * S:, :] = 0
    f = mitre_tex(w, h, w - 28, h - 12, 71, 16)
    if state == 'normal':
        cv.put(outer, shade(outer, wood_rgb(f, 0.8), 5.0, k=1.5, spec=0.3, rim=0.6))
    else:
        face = mk(w, h, rr_corners(4, 4, w - 4, h + 12, 8, c)); face[h * S:, :] = 0
        ring = outer * (1 - face)
        pa = parch_tile(w, h, w - 28, h - 12, seed=41, tone=1.05, ox=14, oy=12)
        cv.put(face, shade(face, pa, 3.0, k=0.5, spec=0.0, rim=0.0, invert=True))
        inner_shadow(cv, face, ring, off=(1.2, 1.8), blur=2.2, amt=0.4)
        cv.put(ring, shade(ring, wood_rgb(f, 1.02), 2.6, k=1.5, spec=0.5, rim=0.6))
    save(cv.image(), 'tab_%s.png' % state)

# ---------- scrollbar, divider ----------
def scroll_track(w=14, h=64):
    cv = Cv(w, h)
    m = mk(w, h, rr(0, 0, w, h, 7))
    yy, xx = np.mgrid[0:h * S, 0:w * S]
    col = np.ones((h * S, w * S, 3)) * np.array([112, 70, 40.])
    cv.put(m, shade(m, col, 3.6, k=1.2, spec=0.3, rim=0.0, invert=True))
    inner_shadow(cv, m, np.maximum(0, 1 - m), off=(0.6, 0.8), blur=1.4, amt=0.0)
    save(cv.image(), 'scroll_track.png')

def scroll_thumb(state, w=14, h=48):
    cv = Cv(w, h)
    m = mk(w, h, rr(0.5, 0.5, w - 0.5, h - 0.5, 6.5))
    f = mitre_tex(w, h, 40, 40, 81, 14)
    base = wood_rgb(f, 1.0 if state == 'normal' else 1.14)
    if state == 'hover': base = base + np.array([16, 10, 0.])
    cv.put(m, shade(m, base, 4.2, k=1.7, spec=0.6, rim=0.65))
    save(cv.image(), 'scroll_thumb%s.png' % ('' if state == 'normal' else '_hover'))

def divider(w=128, h=10):
    cv = Cv(w, h)
    m = mk(w, h, rr(0, 2.5, w, 7.5, 2.5))
    pa = np.ones((h * S, w * S, 3)) * np.array([196, 146, 88.])
    cv.put(m, shade(m, pa, 2.5, k=1.3, spec=0.5, rim=0.35, rimcol=(120, 74, 36), invert=True))
    for cx in (3.5, w - 3.5):
        mm = mk(w, h, ell(cx, 5, 3.3, 3.3))
        cv.put(mm, shade(mm, (216, 170, 84), 3.0, k=1.8, spec=0.7, rim=0.5))
    save(cv.image(), 'divider.png')

def main():
    build_window(); build_title(); build_buttons()
    for s in ('normal', 'hover', 'pressed'): close_btn(s)
    for s in ('normal', 'hover', 'selected'): slot(s)
    bar_frame()
    for k in BARC: bar_fill(k); bar_icon(k)
    build_tooltip(); build_dialog()
    for s in ('normal', 'selected'): tab(s)
    scroll_track(); scroll_thumb('normal'); scroll_thumb('hover'); divider()

if __name__ == '__main__':
    main()
