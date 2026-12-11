#!/usr/bin/env python3
"""Hero Leather armor set (Dec 2026): rig part swaps for the chibi hero.

One swap per Leather item, painted in the chibi hero's own style (thin dark ink edge, painted
volume, warm browns) and cut to the SAME size and pivot as the base part it replaces, so
a swap can never shift or gap at a joint. Base parts, frames and clips are never touched;
only new atlas frames + new names in rig.json 'swaps' are added.

  item              part (swap)            frame name
  leather_cap       head                   head_leather_cap  (+ _blink, _hurt: the same cap over the blink / hurt face)
  leather_vest      vest                   vest_leather_vest
  leather_pants     thigh_f, thigh_b       thigh_f_leather_pants, thigh_b_leather_pants
                    shin_f,  shin_b        shin_f_leather_pants, shin_b_leather_pants     (boots stay base)
  leather_boots     shin_f,  shin_b        shin_f_leather_boots, shin_b_leather_boots     (pants stay base)
  pants + boots     shin_f,  shin_b        shin_f_leather_pants_boots, shin_b_leather_pants_boots
  leather_gloves    forearm_f, forearm_b   forearm_f_leather_gloves, forearm_b_leather_gloves

The shin picture holds the lower trouser leg AND the boot, so it comes in three Leather versions.

Run (idempotent):  python3 art-direction/chibi/tools/hero_leather.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
RIG = os.path.join(ROOT, 'rigs', 'hero')
PREV = os.path.join(ROOT, 'art-direction', 'chibi', 'previews')
sys.path.insert(0, os.path.dirname(__file__))

# ---- Leather palette: warm browns, lighter and more golden than the hero's dark base outfit ----
RAMP = [(0.00, (84, 46, 28)), (0.25, (120, 70, 38)), (0.50, (162, 104, 54)),
        (0.75, (198, 140, 80)), (1.00, (226, 176, 112))]
INK = np.array([44, 24, 12], float)
STITCH = np.array([240, 214, 154], float)
STITCH_SH = np.array([92, 52, 26], float)
BRASS = np.array([222, 176, 84], float)

def ramp(t):
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,))
    for (t0, c0), (t1, c1) in zip(RAMP, RAMP[1:]):
        m = (t >= t0) & (t <= t1)
        u = ((t - t0) / (t1 - t0))[..., None]
        out = np.where(m[..., None], np.array(c0) + (np.array(c1) - np.array(c0)) * u, out)
    return out

def smooth(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

def lum(rgb): return rgb @ np.array([0.3, 0.59, 0.11])

def crop(atlas, af, name):
    f = af['frames'][name]['frame']
    return atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])).convert('RGBA')

def volume(mask, depth=9.0, sigma=2.2):
    """Painted roundness: light from the upper front (the hero faces right)."""
    D = nd.distance_transform_edt(mask)
    Hh = nd.gaussian_filter(np.minimum(D, depth), sigma)
    gy, gx = np.gradient(Hh)
    nx, ny = -gx, -gy                                    # outward-facing slope
    L = np.array([0.45, -0.89])
    return np.clip((nx * L[0] + ny * L[1]) * 2.2, -1, 1) + 0.25 * np.clip(D / depth, 0, 1)

def dashes(mask, inset, period=8.0, on=0.55, width=0.85):
    """Dashed stitch line running along the region edge, 'inset' px inside it."""
    D = nd.distance_transform_edt(mask)
    ys, xs = np.mgrid[0:mask.shape[0], 0:mask.shape[1]]
    cy, cx = nd.center_of_mass(mask)
    ang = np.arctan2(ys - cy, xs - cx)
    rr = max(8.0, float(np.sqrt(mask.sum() / math.pi)))
    ph = ((ang * rr) % period) / period
    line = np.clip(1 - np.abs(D - inset) / width, 0, 1)
    return line * (ph < on)

def leather_fill(src, region, darker=0.0, detail=0.9, bevel=1.0, grain=True, tint_edge=2.3):
    """Recolour 'region' (bool mask of recolourable source pixels) as Leather; returns new float RGBA."""
    a = src[..., 3] / 255.0
    rgb = src[..., :3].astype(float)
    L = lum(rgb)
    A = a > 0.5
    D = nd.distance_transform_edt(A)
    w = smooth((D - (tint_edge - 0.6)) / 1.6) * region * smooth((L - 26) / 14)
    # volume of this region only (so a boot is rounded on its own, not as part of the whole leg)
    core = region & (D > tint_edge)
    vol = volume(core | (w > 0.5)) if core.any() else np.zeros_like(L)
    # fold / crease detail carried over from the base painting
    wm = nd.gaussian_filter(L * core, 5) / np.maximum(nd.gaussian_filter(core.astype(float), 5), 1e-3)
    det = np.clip((L - wm) / 55.0, -0.6, 0.6)
    ys = np.mgrid[0:src.shape[0], 0:src.shape[1]][0]
    t = 0.50 + 0.30 * bevel * vol + detail * 0.55 * det - darker
    if grain:
        rng = np.random.default_rng(7)
        n = nd.gaussian_filter(rng.standard_normal(L.shape), 0.9)
        t += 0.02 * n / (n.std() + 1e-6)
    col = ramp(t)
    out = rgb * (1 - w[..., None]) + col * w[..., None]
    return out, w

def stitch_over(out, mask, inset, strength=0.95, **kw):
    d = dashes(mask, inset, **kw)
    sh = np.roll(d, 1, axis=0) * (1 - d)
    out = out * (1 - 0.55 * sh[..., None]) + STITCH_SH * 0.55 * sh[..., None]
    out = out * (1 - strength * d[..., None]) + STITCH * strength * d[..., None]
    return out

def finish(out, src):
    res = np.zeros(src.shape, float)
    res[..., :3] = np.clip(out, 0, 255)
    res[..., 3] = src[..., 3]
    # transparent pixels keep a defined warm colour so scaling never fringes grey
    m = res[..., 3] < 1
    res[m, :3] = INK
    return Image.fromarray(res.astype(np.uint8), 'RGBA')

def draw_ss(size, fn, ss=4):
    """Draw shapes at ss x resolution with fn(ImageDraw, ss), return float RGBA array downsampled."""
    im = Image.new('RGBA', (size[0] * ss, size[1] * ss))
    fn(ImageDraw.Draw(im), ss)
    return np.array(im.resize(size, Image.LANCZOS)).astype(float)

def over(out, layer):
    a = layer[..., 3:4] / 255.0
    return out * (1 - a) + layer[..., :3] * a, a[..., 0]

# ======================= parts =======================
def make_vest(src):
    rgb = src[..., :3].astype(int); L = lum(rgb.astype(float))
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h, w_ = L.shape
    xs = np.arange(w_)[None, :].repeat(h, 0); ys = np.arange(h)[:, None].repeat(w_, 1)
    orange = (r > 150) & (g < 140) & (b < 80) & (r - b > 110)
    cream = (r > 150) & (g > 130) & (b > 100) & ~orange
    shirt = cream & (xs > 44) & (xs < 76) & (ys > 44) & (ys < 100)      # the open front
    belt = (xs > 44) & (xs < 76) & (ys >= 96) & (ys < 118)
    body = (src[..., 3] > 128) & ~orange & ~cream & ~belt
    out, w = leather_fill(src, body, detail=0.9)
    A = src[..., 3] > 128
    # the front opening becomes a darker leather lining with a laced closure
    lining = nd.binary_erosion(shirt, iterations=1)
    D = nd.distance_transform_edt(A)
    t = 0.30 + 0.08 * np.clip(nd.gaussian_filter(lining.astype(float), 2), 0, 1) + 0.05 * (1 - ys / h)
    col = ramp(t)
    out[lining] = col[lining]
    # lacing: criss-cross cream laces down the opening + eyelets
    def laces(d, ss):
        x0, x1, y0, y1 = 49, 71, 48, 94
        n = 5; step = (y1 - y0) / n
        for i in range(n):
            ya, yb = y0 + i * step, y0 + (i + 1) * step
            d.line([(x0 * ss, ya * ss), (x1 * ss, yb * ss)], fill=(*STITCH.astype(int), 255), width=int(2.0 * ss))
            d.line([(x1 * ss, ya * ss), (x0 * ss, yb * ss)], fill=(*STITCH.astype(int), 255), width=int(2.0 * ss))
        for i in range(n + 1):
            y = y0 + i * step
            for x in (x0, x1):
                d.ellipse([(x - 2.2) * ss, (y - 2.2) * ss, (x + 2.2) * ss, (y + 2.2) * ss], fill=(*BRASS.astype(int), 255), outline=(*INK.astype(int), 255), width=int(0.8 * ss))
    lay = draw_ss((w_, h), laces)
    lay[..., 3] *= (lining | nd.binary_dilation(lining, iterations=2)).astype(float)
    out, _ = over(out, lay)
    # stitch lines: along the outer panels' edges, and beside the opening
    panels = body & (D > 2)
    left = panels & (xs < 46); right = panels & (xs > 74)
    out = stitch_over(out, nd.binary_opening(left, iterations=1), 5.5)
    out = stitch_over(out, nd.binary_opening(right, iterations=1), 5.5)
    # shoulder strap rivets on the front panel top corners
    def rivets(d, ss):
        for (x, y) in [(33, 58), (86, 58), (24, 104), (92, 104)]:
            d.ellipse([(x - 2.2) * ss, (y - 2.2) * ss, (x + 2.2) * ss, (y + 2.2) * ss], fill=(*BRASS.astype(int), 255), outline=(*INK.astype(int), 255), width=int(0.8 * ss))
    lay = draw_ss((w_, h), rivets)
    lay[..., 3] *= (body & (D > 3)).astype(float)
    out, _ = over(out, lay)
    return finish(out, src)

def pants_region(src, y_end=None):
    rgb = src[..., :3].astype(float); L = lum(rgb)
    reg = (src[..., 3] > 128)
    if y_end is not None:
        reg = reg.copy(); reg[y_end:] = False
    return reg

def make_thigh(src, back):
    reg = pants_region(src)
    out, w = leather_fill(src, reg, darker=0.22 if back else 0.08, bevel=1.1)
    A = src[..., 3] > 128
    h, w_ = A.shape
    # side seam + stitch dashes down the front edge
    out = stitch_over(out, nd.binary_erosion(A, iterations=1), 6.0, strength=0.85 if not back else 0.65)
    return finish(out, src)

SHIN_SPLIT = 44          # rows 0..43 trouser leg, 44.. boot (cuff band + boot)

def make_shin(src, back, pants, boots):
    out = src[..., :3].astype(float)
    A = src[..., 3] > 128
    h, w_ = A.shape
    dk = 0.14 if back else 0.0
    pk = dk + 0.08
    if pants:
        reg = A.copy(); reg[SHIN_SPLIT:] = False
        o, _ = leather_fill(src, reg, darker=pk, bevel=1.1)
        out = o
        pm = np.zeros_like(A); pm[:SHIN_SPLIT] = A[:SHIN_SPLIT]
        out = stitch_over(out, nd.binary_erosion(pm, iterations=1), 6.0, strength=0.85 if not back else 0.65)
    if boots:
        reg = A.copy(); reg[:SHIN_SPLIT] = False
        o, w = leather_fill(src, reg, darker=dk - 0.06, bevel=1.1)
        out = np.where(reg[..., None], o, out) if pants else o
        # the cuff band (rows 44..58) is a darker folded strap; the boot below is honey leather
        ys = np.arange(h)[:, None].repeat(w_, 1); xs = np.arange(w_)[None, :].repeat(h, 0)
        cuff = reg & (ys < 59) & (w > 0.3)
        out[cuff] = out[cuff] * 0.80 + np.array([70, 38, 20]) * 0.20
        # buckle on the strap
        def buckle(d, ss):
            x, y0, y1 = 20, 46.5, 56.5
            d.rounded_rectangle([(x - 3.6) * ss, y0 * ss, (x + 3.6) * ss, y1 * ss], radius=1.5 * ss, fill=(*BRASS.astype(int), 255), outline=(*INK.astype(int), 255), width=int(0.9 * ss))
            d.rectangle([(x - 1.6) * ss, (y0 + 2.6) * ss, (x + 1.6) * ss, (y1 - 2.6) * ss], fill=(60, 34, 18, 255))
        lay = draw_ss((w_, h), buckle)
        lay[..., 3] *= (cuff | nd.binary_dilation(cuff, iterations=1)).astype(float)
        out, _ = over(out, lay)
        # stitches on the boot body and a toe-cap seam
        bm = reg & (ys >= 60)
        out = stitch_over(out, nd.binary_erosion(bm, iterations=1), 5.0, strength=0.85 if not back else 0.65)
    return finish(out, src)

def make_glove(src, back):
    A = src[..., 3] > 128
    h, w_ = A.shape
    out, w = leather_fill(src, A, darker=0.14 if back else 0.0, bevel=1.1)
    ys = np.arange(h)[:, None].repeat(w_, 1); xs = np.arange(w_)[None, :].repeat(h, 0)
    # a darker folded cuff at the wrist (top of the picture) with a stitched seam under it
    cuff = A & (ys < 16) & (w > 0.3)
    out[cuff] = out[cuff] * 0.82 + np.array([70, 38, 20]) * 0.18
    def knuckles(d, ss):
        for x in (15, 22, 29):
            d.line([(x * ss, 30 * ss), (x * ss, 40 * ss)], fill=(*STITCH.astype(int), 235), width=int(1.4 * ss))
        d.line([(9 * ss, 17.5 * ss), (36 * ss, 17.5 * ss)], fill=(*STITCH.astype(int), 235), width=int(1.4 * ss))
    lay = draw_ss((w_, h), knuckles)
    lay[..., 3] *= (A & (nd.distance_transform_edt(A) > 3.2)).astype(float) * (0.85 if not back else 0.6)
    out, _ = over(out, lay)
    return finish(out, src)

def make_cap(heads):
    """heads: dict name -> RGBA image (158x150). Returns dict of capped heads."""
    h, w_ = heads['head'].size[1], heads['head'].size[0]
    ys = np.arange(h)[:, None].repeat(w_, 1).astype(float); xs = np.arange(w_)[None, :].repeat(h, 0).astype(float)
    # rim: a curve from the forehead (front, right) sweeping back and down over the ear
    pts = [(150, 55), (128, 51), (100, 52), (70, 60), (42, 76), (22, 96), (10, 108)]
    px = np.array([p[0] for p in pts], float); py = np.array([p[1] for p in pts], float)
    order = np.argsort(px)
    rim_y = np.interp(xs, px[order], py[order], left=108, right=55)
    above = ys < rim_y
    hair = np.zeros((h, w_), bool)
    for im in heads.values():
        hair |= np.array(im)[..., 3] > 128
    dome = nd.binary_erosion(hair, iterations=2)
    dome = nd.gaussian_filter(dome.astype(float), 5) > 0.52          # round off every hair spike
    ball = (xs - 82) ** 2 + (ys - 66) ** 2 < 80 ** 2
    cap = dome & above & (xs > 6) & ball
    cap = nd.binary_opening(cap, iterations=2)
    cap = nd.gaussian_filter(cap.astype(float), 1.2) > 0.5
    A = nd.gaussian_filter(cap.astype(float), 0.7)
    D = nd.distance_transform_edt(cap)
    band = cap & ((rim_y - ys) < 9)                                 # folded rim band
    crown = cap & ~band
    # shading
    vol = volume(cap, depth=11, sigma=2.6)
    t = 0.52 + 0.30 * vol
    t = np.where(band, t - 0.10, t)
    rng = np.random.default_rng(11); n = nd.gaussian_filter(rng.standard_normal((h, w_)), 0.9)
    t = t + 0.02 * n / n.std()
    # rim top edge highlight
    edge = np.clip(1 - np.abs((rim_y - ys) - 9) / 1.1, 0, 1) * cap
    col = ramp(t)
    col = col * (1 - 0.5 * edge[..., None]) + np.array([232, 188, 120]) * 0.5 * edge[..., None]
    # ink: outer silhouette + under the rim
    inkw = smooth((2.6 - D) / 1.4) * cap
    rimline = np.clip(1 - np.abs((rim_y - ys) - 0.0) / 1.5, 0, 1) * cap
    col = col * (1 - np.clip(inkw + 0.9 * rimline, 0, 1)[..., None]) + INK * np.clip(inkw + 0.9 * rimline, 0, 1)[..., None]
    # stitches: along rim band centre and crown seams
    mid = np.clip(1 - np.abs((rim_y - ys) - 4.6) / 0.8, 0, 1) * cap
    ph = ((xs * 0.95 + ys * 0.35) % 7.0) / 7.0
    st = mid * (ph < 0.58)
    col = col * (1 - 0.95 * st[..., None]) + STITCH * 0.95 * st[..., None]
    # two crown seams from the top button to the rim (curved), drawn with a darker groove + stitch
    def seams(d, ss):
        cx, cy = 98, 22
        for (ex, ey, bend) in [(136, 50, 10), (62, 62, -4)]:
            pts_ = []
            for k in range(21):
                u = k / 20
                x = cx + (ex - cx) * u + bend * math.sin(u * math.pi) * (-1)
                y = cy + (ey - cy) * u
                pts_.append((x * ss, y * ss))
            d.line(pts_, fill=(*INK.astype(int), 150), width=int(1.8 * ss))
    lay = draw_ss((w_, h), seams)
    lay[..., 3] *= (crown & (D > 3)).astype(float)
    col, _ = over(col, lay)
    def button(d, ss):
        x, y = 98, 22
        d.ellipse([(x - 4.2) * ss, (y - 4.2) * ss, (x + 4.2) * ss, (y + 4.2) * ss], fill=(*BRASS.astype(int), 255), outline=(*INK.astype(int), 255), width=int(1.1 * ss))
        d.ellipse([(x - 2.2) * ss, (y - 2.6) * ss, (x + 0.2) * ss, (y - 0.4) * ss], fill=(246, 222, 150, 255))
    lay = draw_ss((w_, h), button); lay[..., 3] *= (D > 2).astype(float)
    col, _ = over(col, lay)
    capl = np.dstack([col, A * 255]); capl[..., 3] = np.where(cap, 255, A * 255 * (D > 0))
    capim = Image.fromarray(np.clip(capl, 0, 255).astype(np.uint8), 'RGBA')
    res = {}
    gone = above & ~cap & (ys < rim_y - 4)                    # hair spikes above the cap are tucked under it
    for name, im in heads.items():
        arr = np.array(im); arr[gone, 3] = 0
        o = Image.fromarray(arr, 'RGBA'); o.alpha_composite(capim); res[name] = o
    return res

# ======================= build =======================
def build_frames():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    # always cut from the ORIGINAL base parts (never from a previous run's output)
    g = lambda n: np.array(crop(atlas, af, n))
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    capped = make_cap(heads)
    F['head_leather_cap'] = (capped['head'], 'head')
    F['head_leather_cap_blink'] = (capped['head_blink'], 'head_blink')
    F['head_leather_cap_hurt'] = (capped['head_hurt'], 'head_hurt')
    F['vest_leather_vest'] = (make_vest(g('vest')), 'vest')
    for s, back in (('f', False), ('b', True)):
        F['thigh_%s_leather_pants' % s] = (make_thigh(g('thigh_' + s), back), 'thigh_' + s)
        sh = g('shin_' + s)
        F['shin_%s_leather_pants' % s] = (make_shin(sh, back, True, False), 'shin_' + s)
        F['shin_%s_leather_boots' % s] = (make_shin(sh, back, False, True), 'shin_' + s)
        F['shin_%s_leather_pants_boots' % s] = (make_shin(sh, back, True, True), 'shin_' + s)
        F['forearm_%s_leather_gloves' % s] = (make_glove(g('forearm_' + s), back), 'forearm_' + s)
    return atlas, af, F

def pack():
    atlas, af, F = build_frames()
    AH = 1216
    if atlas.height < AH:
        big = Image.new('RGBA', (atlas.width, AH)); big.paste(atlas, (0, 0)); atlas = big
    x, y, rowh = 0, 776, 0
    for name, (im, base) in F.items():
        w_, h_ = im.size
        if x + w_ > atlas.width: x, y, rowh = 0, y + rowh + 6, 0
        atlas.paste(Image.new('RGBA', (w_, h_)), (x, y)); atlas.alpha_composite(im, (x, y))
        pv = af['frames'][base]['pivot']
        af['frames'][name] = {'frame': {'x': x, 'y': y, 'w': w_, 'h': h_}, 'rotated': False, 'trimmed': False,
                              'spriteSourceSize': {'x': 0, 'y': 0, 'w': w_, 'h': h_}, 'sourceSize': {'w': w_, 'h': h_},
                              'pivot': dict(pv)}
        x += w_ + 6; rowh = max(rowh, h_)
    af['meta']['size'] = {'w': atlas.width, 'h': atlas.height}
    atlas.save(os.path.join(RIG, 'atlas.png'))
    json.dump(af, open(os.path.join(RIG, 'atlas.json'), 'w'), indent=1)
    rig = json.load(open(os.path.join(RIG, 'rig.json')))
    sw = rig.setdefault('swaps', {})
    for name, (im, base) in F.items():
        part = base.replace('_blink', '').replace('_hurt', '')
        lst = sw.setdefault(part, [])
        if name not in lst: lst.append(name)
    json.dump(rig, open(os.path.join(RIG, 'rig.json'), 'w'), indent=1)
    return F

LEATHER_FULL = {'head': 'head_leather_cap', 'vest': 'vest_leather_vest',
                'thigh_f': 'thigh_f_leather_pants', 'thigh_b': 'thigh_b_leather_pants',
                'shin_f': 'shin_f_leather_pants_boots', 'shin_b': 'shin_b_leather_pants_boots',
                'forearm_f': 'forearm_f_leather_gloves', 'forearm_b': 'forearm_b_leather_gloves'}

def preview():
    import render_clip as rc
    r = rc.Rig('hero')
    os.makedirs(PREV, exist_ok=True)
    bg = (206, 228, 190, 255)
    def wear(pose, sw):
        p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p
    # 1) rest: base vs full Leather vs each single item (big)
    rest = {'a': {}}
    items = [('base', {}), ('cap', {'head': 'head_leather_cap'}), ('vest', {'vest': 'vest_leather_vest'}),
             ('pants', {'thigh_f': 'thigh_f_leather_pants', 'thigh_b': 'thigh_b_leather_pants', 'shin_f': 'shin_f_leather_pants', 'shin_b': 'shin_b_leather_pants'}),
             ('boots', {'shin_f': 'shin_f_leather_boots', 'shin_b': 'shin_b_leather_boots'}),
             ('gloves', {'forearm_f': 'forearm_f_leather_gloves', 'forearm_b': 'forearm_b_leather_gloves'}),
             ('FULL', LEATHER_FULL)]
    cv = (300, 330); ft = (150, 315)
    tiles = [rc.tile(r, wear(rest, sw), 300, cv, ft, bg) for _, sw in items]
    sheet = Image.new('RGBA', (cv[0] * 4, cv[1] * 2), bg)
    for i, t in enumerate(tiles): sheet.paste(t, ((i % 4) * cv[0], (i // 4) * cv[1]))
    sheet.convert('RGB').save(os.path.join(PREV, 'hero_leather_items.png'))
    # 2) clips: idle, walk, slash - base on top row, Leather below; contact sheet + gif of the Leather hero
    rows = []; gif_frames = None; names = ['idle', 'walk', 'slash']
    tcv = (240, 230); tft = (110, 205)
    allrows = []
    gifs = {}
    for cl in names:
        c = r.clips[cl]; L = rc.length(c) or 1
        n = 6
        ts = [L * i / n for i in range(n)] if c['loop'] else [L * i / (n - 1) for i in range(n)]
        row = Image.new('RGBA', (tcv[0] * n, tcv[1]), bg)
        for i, t in enumerate(ts):
            row.paste(rc.tile(r, wear(rc.sample(c, t), LEATHER_FULL), 200, tcv, tft, bg), (i * tcv[0], 0))
        allrows.append(row)
        reps = 2 if c['loop'] else 1
        fr = [rc.tile(r, wear(rc.sample(c, (t % L) if c['loop'] else min(t, L)), LEATHER_FULL), 200, tcv, tft, bg).convert('RGB')
              for t in range(0, int(L * reps) + 40, 40)]
        if not c['loop']: fr += [fr[-1]] * 8
        gifs[cl] = fr
    sheet2 = Image.new('RGBA', (allrows[0].width, sum(rw.height for rw in allrows)), bg)
    y = 0
    for rw in allrows: sheet2.paste(rw, (0, y)); y += rw.height
    sheet2.convert('RGB').save(os.path.join(PREV, 'hero_leather_clips.png'))
    # main preview: base | FULL at rest, then clip sheet below -> hero_leather.png
    top = Image.new('RGBA', (sheet2.width, cv[1]), bg)
    big = [rc.tile(r, wear(rest, sw), 300, cv, ft, bg) for sw in ({}, LEATHER_FULL)]
    for i, t in enumerate(big): top.paste(t, (i * cv[0], 0))
    # labels
    d = ImageDraw.Draw(top); d.text((10, 8), 'base', fill=(60, 40, 20, 255)); d.text((cv[0] + 10, 8), 'full Leather', fill=(60, 40, 20, 255))
    main = Image.new('RGBA', (sheet2.width, top.height + sheet2.height), bg)
    main.paste(top, (0, 0)); main.paste(sheet2, (0, top.height))
    main.convert('RGB').save(os.path.join(PREV, 'hero_leather.png'))
    seq = gifs['idle'] + gifs['walk'] + gifs['slash']
    seq[0].save(os.path.join(PREV, 'hero_leather.gif'), save_all=True, append_images=seq[1:], duration=40, loop=0, optimize=False)

if __name__ == '__main__':
    F = pack()
    for k in F: print('frame', k)
    if '--preview' in sys.argv: preview(); print('previews written')
