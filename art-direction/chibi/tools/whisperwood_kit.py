#!/usr/bin/env python3
"""Whisperwood painted kit (Dec 2026).

Sources (image-generated in the Town/West/Pasture style; flat grey or white backgrounds):
  env/whisperwood/src/kit-sheet.jpg      mossy branch, moss ground strip, bog water strip
  env/whisperwood/src/soil.jpg           forest soil texture
  env/whisperwood/src/vine.jpg           hanging vine (left) and rope (right; unused, East rope is reused)
  env/whisperwood/src/trees-near.jpg     mid-distance misty forest (white above)
  env/whisperwood/src/sky.jpg            misty forest sky
  env/decor/src/forest-props.jpg         old tree (regraded darker), fern, mushrooms, dead tree, reeds
Writes new files only (env/whisperwood/tiles, env/whisperwood/parallax, env/decor) plus decor/farm_gate_v2.png
(farm_gate.png with its grey rivets repainted warm iron-brown).
Backgrounds are un-blended, not just keyed, so edges carry no grey or white fringe.
Run: python3 art-direction/chibi/tools/whisperwood_kit.py
"""
import os, sys, colorsys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(__file__))
import hills_v2

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ENV = os.path.join(ROOT, 'art-direction', 'chibi', 'env')
WW = os.path.join(ENV, 'whisperwood')
T = os.path.join(WW, 'tiles'); PX = os.path.join(WW, 'parallax'); SRC = os.path.join(WW, 'src')
DEC = os.path.join(ENV, 'decor')
TMP = '/workspace/scratch-art/ww'
for d in (T, PX): os.makedirs(d, exist_ok=True)


def save(arr, path):
    assert not os.path.exists(path) or '--force' in sys.argv, path + ' exists'
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA' if arr.shape[2] == 4 else 'RGB').save(path)
    print(os.path.relpath(path, ENV), arr.shape[1], 'x', arr.shape[0])


def load(p): return np.array(Image.open(p).convert('RGB')).astype(np.float32)


def unblend(src, bg, a):
    a = np.clip(a, 0, 1)
    rgb = np.clip((src - (1 - a[..., None]) * bg) / np.maximum(a, 1e-3)[..., None], 0, 255)
    return np.dstack([np.where(a[..., None] > 0, rgb, 0), a * 255])


def resize(arr, size):
    """Premultiplied Lanczos resize of an RGBA float array."""
    al = arr[..., 3:] / 255
    pm = np.dstack([arr[..., :3] * al, arr[..., 3:]]).astype(np.float32)
    r = np.dstack([np.array(Image.fromarray(pm[..., c]).resize(size, Image.LANCZOS)) for c in range(4)])
    r[..., 3] = np.clip(r[..., 3], 0, 255); al = r[..., 3:] / 255
    r[..., :3] = np.where(al > 0.004, r[..., :3] / np.maximum(al, 1e-3), 0)
    return np.clip(r, 0, 255)


def objects(path, thr=18, min_area=1500, dil=10):
    src = load(path)
    border = np.concatenate([src[:6].reshape(-1, 3), src[-6:].reshape(-1, 3), src[:, :6].reshape(-1, 3), src[:, -6:].reshape(-1, 3)])
    bg = np.median(border, 0)
    dist = np.abs(src - bg).max(2)
    fg = nd.binary_opening(dist > thr, iterations=1)
    lab, n = nd.label(nd.binary_dilation(fg, iterations=dil))
    regs = [lab == i + 1 for i in range(n) if (fg & (lab == i + 1)).sum() > min_area]
    out = []
    for region in regs:
        a = np.clip((dist - 7) / 24, 0, 1) * region
        solid = a > 0.5
        holes, hn = nd.label(nd.binary_fill_holes(solid) & ~solid)
        for h in range(1, hn + 1):
            m = holes == h
            if np.median(dist[m]) > 16: a[m] = 1
        a[a < 0.04] = 0
        arr = unblend(src, bg, a)
        ys, xs = np.where(a > 0.04)
        out.append(dict(arr=arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1], cx=xs.mean(), cy=ys.mean()))
    return out


def periodic_x(arr, w, ov, start):
    """Cut [start, start+w) and ease its last ov columns into the columns just before start, so it repeats."""
    t = arr[:, start:start + w].copy()
    for i in range(ov):
        k = (i + 1) / ov; k = k * k * (3 - 2 * k)
        t[:, w - ov + i] = t[:, w - ov + i] * (1 - k) + arr[:, start - ov + i] * k
    return t


def periodic_y(arr, h, ov, start):
    t = arr[start:start + h].copy()
    for i in range(ov):
        k = (i + 1) / ov; k = k * k * (3 - 2 * k)
        t[h - ov + i] = t[h - ov + i] * (1 - k) + arr[start - ov + i] * k
    return t


# ---------------------------------------------------------------- soil
def soil_tex():
    s = load(os.path.join(SRC, 'soil.jpg'))
    s = np.array(Image.fromarray(s.astype(np.uint8)).resize((600, 600), Image.LANCZOS)).astype(np.float32)
    s = s * 0.9                                               # a touch darker so the moss pops, still readable
    a = np.dstack([s, np.full(s.shape[:2], 255.0)])
    a = periodic_x(a, 512, 80, 84)
    a = periodic_y(a, 512, 80, 84)
    return a                                                  # 512x512, tiles both ways


def bog_bed(soil):
    b = soil[512 - 96:].copy()
    b[..., :3] = b[..., :3] * np.array([0.62, 0.72, 0.62])     # wet, greener mud under the water
    g = np.linspace(1.25, 1.0, 14)[:, None, None]
    b[:14, :, :3] *= g                                       # a wet sheen on the top rows
    return b


# ---------------------------------------------------------------- kit sheet
def kit():
    objs = sorted(objects(os.path.join(SRC, 'kit-sheet.jpg')), key=lambda o: o['cy'])
    assert len(objs) == 3, len(objs)
    branch, ground, bog = [o['arr'] for o in objs]
    soil = soil_tex()
    save(soil, os.path.join(T, 'ground_fill.png'))
    save(soil[:, :256].copy(), os.path.join(T, 'ground_fill_256.png'))

    # moss band: rows where the strip is green
    rgb = ground[..., :3]; al = ground[..., 3]
    green = ((rgb[..., 1] - rgb[..., 0]) > 18) & (al > 128)
    rows = green.mean(1)
    moss_bot = int(np.where(rows > 0.5)[0].max())
    s = 40 / moss_bot
    band = resize(ground[:moss_bot + 8], (int(ground.shape[1] * s), int((moss_bot + 8) * s)))
    bh = band.shape[0]
    fade = np.clip((bh - 1 - np.arange(bh)) / 7, 0, 1)        # feather the moss foot into the soil
    band[..., 3] *= np.where(np.arange(bh) > 38, fade, 1)[:, None]
    tile = periodic_x(band, 512, 96, (band.shape[1] - 512) // 2)
    top = soil[512 - 96:].copy()
    shade = np.ones(96); shade[30:56] = 0.62 + 0.38 * np.linspace(0, 1, 26) ** 1.4
    top[..., :3] *= shade[:, None, None]                     # contact shade under the moss lip (warm, not grey)
    al = tile[..., 3:] / 255
    top[:bh, :, :3] = top[:bh, :, :3] * (1 - al) + tile[..., :3] * al
    top[:bh, :, 3] = np.maximum(top[:bh, :, 3] * 0, tile[..., 3])
    top[bh:, :, 3] = 255
    top[:bh, :, 3] = np.where(np.arange(bh)[:, None] >= 20, 255, tile[..., 3])
    save(top, os.path.join(T, 'ground_top.png'))
    save(top[:, :256].copy(), os.path.join(T, 'ground_top_256.png'))

    # front moss tips (in front of feet): the band's upper rows, lowered 8 px, fading out at the bottom
    fr = np.zeros((32, 512, 4), np.float32)
    seg = tile[:24].copy()
    seg[..., 3] *= np.clip((23 - np.arange(24)) / 6, 0, 1)[:, None]
    fr[8:32] = seg
    save(fr, os.path.join(T, 'grass_front.png'))
    save(fr[:, :256].copy(), os.path.join(T, 'grass_front_256.png'))

    # caps: rounded soil face, moss overhang
    yy, xx = np.mgrid[0:96, 0:64]
    face = np.where(yy < 36, 62 - np.clip(6 - yy, 0, 6) * 0.0, 54 - 16 * (np.clip(yy - 36, 0, None) / 60.0) ** 1.3)
    face = np.where(yy < 36, 60, face)
    m = np.clip(face - xx, 0, 2) / 2
    rshade = np.clip((xx - (face - 14)) / 14, 0, 1)
    for side in ('right', 'left'):
        c = top[:, 448:512].copy() if side == 'right' else top[:, 0:64].copy()
        mm = m if side == 'right' else m[:, ::-1]
        sh = rshade if side == 'right' else rshade[:, ::-1]
        c[..., :3] *= (1 - 0.28 * sh * (yy >= 36))[..., None]
        c[..., 3] = np.minimum(c[..., 3], mm * 255)
        save(c, os.path.join(T, 'ground_cap_%s.png' % side))
    yy2, xx2 = np.mgrid[0:512, 0:64]
    face2 = 38 + 3 * np.sin(yy2 / 23.0) + 2 * np.sin(yy2 / 9.0)
    m2 = np.clip(face2 - xx2, 0, 2) / 2
    sh2 = np.clip((xx2 - (face2 - 12)) / 12, 0, 1)
    for side in ('right', 'left'):
        c = soil[:, 448:512].copy() if side == 'right' else soil[:, 0:64].copy()
        mm = m2 if side == 'right' else m2[:, ::-1]; sh = sh2 if side == 'right' else sh2[:, ::-1]
        c[..., :3] *= (1 - 0.28 * sh)[..., None]
        c[..., 3] = mm * 255
        save(c, os.path.join(T, 'ground_fill_cap_%s.png' % side))

    # branch ledge: 64 px tall, top row = walking line
    s = 64 / branch.shape[0]
    b = resize(branch, (int(branch.shape[1] * s), 64))
    save(periodic_x(b, 256, 64, 64 + 140), os.path.join(T, 'branch_mid.png'))
    save(b[:, :64].copy(), os.path.join(T, 'branch_left.png'))
    save(b[:, -64:].copy(), os.path.join(T, 'branch_right.png'))

    # bog: translucent water band drawn in front of characters + wet mud bed under it
    s = 80 / bog.shape[0]
    w = resize(bog, (int(bog.shape[1] * s), 80))
    w = periodic_x(w, 512, 96, (w.shape[1] - 512) // 2)
    a = np.full(80, 0.80); a[:6] = 1.0                        # surface line opaque, body lets wading feet show a little
    w[..., 3] = np.minimum(w[..., 3], a[:, None] * 255)
    save(w, os.path.join(T, 'bog_front.png'))
    save(bog_bed(soil), os.path.join(T, 'bog_bed.png'))


# ---------------------------------------------------------------- vine
def vine():
    objs = sorted(objects(os.path.join(SRC, 'vine.jpg')), key=lambda o: o['cx'])
    v = objs[0]['arr']
    s = 58 / v.shape[1]
    v = resize(v, (58, int(v.shape[0] * s)))
    c = np.zeros((v.shape[0], 64, 4), np.float32); c[:, 3:61] = v
    H = c.shape[0]
    save(c[:128].copy(), os.path.join(T, 'vine_top.png'))
    save(periodic_y(c, 128, 40, 128), os.path.join(T, 'vine_mid.png'))
    save(c[H - 96:].copy(), os.path.join(T, 'vine_bottom.png'))


# ---------------------------------------------------------------- parallax
def sky():
    s = Image.open(os.path.join(SRC, 'sky.jpg')).convert('RGB').resize((1920, 1080), Image.LANCZOS)
    p = os.path.join(PX, 'sky.jpg'); assert not os.path.exists(p) or '--force' in sys.argv
    s.save(p, quality=92); print('whisperwood/parallax/sky.jpg 1920 x 1080')


def trees():
    src = load(os.path.join(SRC, 'trees-near.jpg'))
    H, W, _ = src.shape
    bg = np.array([255.0, 255.0, 255.0])
    dist = np.abs(src - bg).max(2)
    a = np.clip((dist - 4) / 70, 0, 1)                       # pale mist goes soft into the sky
    lab, _ = nd.label(dist < 40)
    skyc = np.isin(lab, np.unique(lab[0][dist[0] < 40]))
    a = np.where(skyc, a, 1.0)                               # only the region touching the top is keyed
    a = np.maximum(a, (np.arange(H) > H * 0.62)[:, None] * 1.0)
    arr = unblend(src, bg, a)
    arr = resize(arr, (1920, 1080))
    tmp = os.path.join(TMP, 'near-keyed.png')
    Image.fromarray(arr.astype(np.uint8), 'RGBA').save(tmp)
    near = np.array(hills_v2.make(tmp, 700, 200)).astype(np.float32)
    save(near, os.path.join(PX, 'near-trees.png'))
    # far layer: the same painting, shifted, raised and washed into the mist, so the two layers never line up
    far = np.roll(near, 700, axis=1)
    mist = np.array([196, 222, 210], np.float32)
    far[..., :3] = far[..., :3] * 0.42 + mist * 0.58
    far = np.roll(far, -110, axis=0); far[-110:] = far[-111]
    far[..., 3] = np.where(np.arange(1080)[:, None] > 700, 255, far[..., 3])
    save(far, os.path.join(PX, 'far-trees.png'))


# ---------------------------------------------------------------- props
PROPS = [('oak_dark', 470), ('fern', 92), ('mushrooms', 74), ('dead_tree', 300), ('reeds', 124)]


def props():
    objs = sorted(objects(os.path.join(DEC, 'src', 'forest-props.jpg')), key=lambda o: o['cx'])
    assert len(objs) == 5, len(objs)
    for (name, h), o in zip(PROPS, objs):
        arr = o['arr']
        if name == 'oak_dark':                               # deeper, cooler forest greens; trunk a little darker
            rgb = arr[..., :3] / 255
            hsv = np.array([colorsys.rgb_to_hsv(*p) for p in rgb.reshape(-1, 3)]).reshape(rgb.shape)
            leaf = (hsv[..., 0] > 0.14) & (hsv[..., 0] < 0.45) & (hsv[..., 1] > 0.25)
            hsv[..., 0] = np.where(leaf, hsv[..., 0] + 0.045, hsv[..., 0])
            hsv[..., 2] = np.where(leaf, hsv[..., 2] * 0.66, hsv[..., 2] * 0.82)
            hsv[..., 1] = np.where(leaf, np.minimum(hsv[..., 1] * 1.08, 1), hsv[..., 1])
            out = np.array([colorsys.hsv_to_rgb(*p) for p in hsv.reshape(-1, 3)]).reshape(rgb.shape)
            arr = np.dstack([out * 255, arr[..., 3]])
        s = h / arr.shape[0]; w = max(1, round(arr.shape[1] * s))
        r = resize(arr, (w, h))
        low = r[-12:, :, 3] > 128; cols = np.where(low.any(0))[0]
        bx = cols.mean() if len(cols) else w / 2
        half = int(np.ceil(max(bx, w - bx))) + 1
        c = np.zeros((h, 2 * half, 4), np.float32); ox = int(round(half - bx)); c[:, ox:ox + w] = r
        save(c, os.path.join(DEC, name + '.png'))


def gate_v2():
    g = np.array(Image.open(os.path.join(DEC, 'farm_gate.png')).convert('RGBA')).astype(np.float32)
    rgb = g[..., :3]; mx = rgb.max(2); mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    grey = (sat < 0.22) & (g[..., 3] > 10)
    grey = nd.binary_dilation(grey, iterations=1) & (sat < 0.32) & (g[..., 3] > 10)
    v = mx / 255
    iron = np.array([96, 58, 34], np.float32) / 255          # dark warm iron-brown, light kept from the original value
    hi = np.array([196, 140, 84], np.float32) / 255
    t = np.clip((v - 0.35) / 0.5, 0, 1)[..., None]
    col = (iron * (1 - t) + hi * t) * 255
    g[..., :3] = np.where(grey[..., None], col, rgb)
    save(g, os.path.join(DEC, 'farm_gate_v2.png'))
    print('  rivet px repainted', int(grey.sum()))


if __name__ == '__main__' and 'v2' not in sys.argv and 'fix' not in sys.argv:
    what = sys.argv[1:] or ['kit', 'vine', 'sky', 'trees', 'props', 'gate']
    if 'kit' in what: kit()
    if 'vine' in what: vine()
    if 'sky' in what: sky()
    if 'trees' in what: trees()
    if 'props' in what: props()
    if 'gate' in what: gate_v2()


# ---------------------------------------------------------------- parallax v2 (trunk row + misty far forest)
def _key_white(src, lo=4, span=60):
    bg = np.array([255.0, 255.0, 255.0])
    dist = np.abs(src - bg).max(2)
    return unblend(src, bg, np.clip((dist - lo) / span, 0, 1))


def _cyc_join(segs, ov):
    """Join segments end to end, cross-fading ov columns at every joint, including the wrap-around."""
    k = (np.arange(ov) + 0.5) / ov; k = (k * k * (3 - 2 * k))[None, :, None]
    def pm(a): b = a.copy(); b[..., :3] *= b[..., 3:] / 255; return b
    segs = [pm(s) for s in segs]
    parts = []
    for i, s in enumerate(segs):
        prev = segs[i - 1]
        parts.append(prev[:, -ov:] * (1 - k) + s[:, :ov] * k)
        parts.append(s[:, ov:-ov])
    out = np.concatenate(parts, 1); al = out[..., 3:]
    out[..., :3] = np.where(al > 0.5, out[..., :3] * 255 / np.maximum(al, 1e-3), 0)
    return out


def trees_v2():
    near = load(os.path.join(SRC, 'trees-near-v2.jpg'))          # 1280x720, six trunks fading into white mist
    near = _key_white(near)
    near[int(near.shape[0] * 0.8):, :, 3] = 255                  # undergrowth floor fully opaque
    ov = 60
    a = near[:, 175 - ov // 2:1115 + ov // 2]                    # gap-centre to gap-centre: 4 trunks
    b = near[:, 385 - ov // 2:635 + ov // 2][:, ::-1]            # one more trunk, mirrored so it does not read as a repeat
    row = _cyc_join([a, b], ov)
    row = resize(row, (1920, 1080))
    yy = np.arange(1080, dtype=np.float32)
    k = np.clip((yy - 250) / 380, 0, 1); k = k * k * (3 - 2 * k)
    row[..., 3] *= k[:, None]                                    # trunks dissolve upward into the mist (no cut tops)
    row[..., :3] *= 0.86                                         # a little deeper than the playfield moss so the path reads in front
    save(row, os.path.join(PX, 'near-trees-v2.png'))
    far = _key_white(load(os.path.join(SRC, 'trees-far-v2.jpg')), 3, 45)
    far[int(far.shape[0] * 0.82):, :, 3] = 255
    tmp = os.path.join(TMP, 'far2-keyed.png')
    Image.fromarray(resize(far, (1920, 1080)).astype(np.uint8), 'RGBA').save(tmp)
    save(np.array(hills_v2.make(tmp, 700, 220)).astype(np.float32), os.path.join(PX, 'far-trees-v2.png'))


def gate_v3():
    """farm_gate_v2: farm_gate.png with the small grey rivets painted out (filled from the surrounding wood)."""
    g = np.array(Image.open(os.path.join(DEC, 'farm_gate.png')).convert('RGBA')).astype(np.float32)
    rgb = g[..., :3]; mx = rgb.max(2); mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    riv = (sat < 0.30) & (g[..., 3] > 10)
    riv = nd.binary_dilation(riv, iterations=2) & (g[..., 3] > 200)
    known = ~riv & (g[..., 3] > 200)
    out = rgb.copy(); w = known.astype(np.float32)
    acc = out * w[..., None]
    for _ in range(12):                                          # grow wood colour into the holes
        num = nd.uniform_filter(acc, size=(3, 3, 1)); den = nd.uniform_filter(w, size=3)
        fill = (den > 0.05) & ~known
        out[fill] = num[fill] / den[fill][:, None]
        known = known | fill; w = known.astype(np.float32); acc = out * w[..., None]
    g[..., :3] = np.where(riv[..., None], out, rgb)
    save(g, os.path.join(DEC, 'farm_gate_v2.png'))
    print('  rivet px painted out', int(riv.sum()))


if __name__ == '__main__' and 'v2' in sys.argv:
    trees_v2(); gate_v3()



# ---------------------------------------------------------------- pass 2 fixes (run: whisperwood_kit.py fix --force)
def _decontam(a, solid=250):
    """Edge pixels take the colour of the nearest solid pixel: no grey or white fringe from the source background."""
    inner = a[..., 3] >= solid
    _, (iy, ix) = nd.distance_transform_edt(~inner, return_indices=True)
    edge = ~inner & (a[..., 3] > 0)
    a[edge, :3] = a[iy[edge], ix[edge], :3]
    return a


def _soften_outline(a, px=3, k=0.55):
    """Lift the painted dark contour on the silhouette edge toward the colour just inside it (no outlines)."""
    solid = a[..., 3] > 128
    d = nd.distance_transform_edt(solid)
    rim = solid & (d <= px)
    deep = solid & (d > px) & (d <= px + 4)
    _, (iy, ix) = nd.distance_transform_edt(~deep, return_indices=True)
    lum = a[..., :3].mean(2); ilum = a[iy, ix, :3].mean(2)
    dark = rim & (lum < ilum * 0.8)
    a[dark, :3] = a[dark, :3] * (1 - k) + a[iy[dark], ix[dark], :3] * k
    return a


def fix():
    for n in ('branch_left', 'branch_mid', 'branch_right'):
        p = os.path.join(T, n + '.png')                          # reads the first-cut piece kept in scratch, so reruns do not stack
        a = np.array(Image.open(os.path.join(TMP, 'wip_backup', 'whisperwood', 'tiles', n + '.png')).convert('RGBA')).astype(np.float32)
        a = _soften_outline(_decontam(a))
        save(a, p)
    # bog water: murkier teal-green body, warm-green surface sheen, fades into the bed instead of ending in a hard line
    src = np.array(Image.open(os.path.join(TMP, 'wip_backup', 'whisperwood', 'tiles', 'bog_front.png')).convert('RGBA')).astype(np.float32)
    w = src.copy()
    w[..., :3] *= np.array([0.56, 0.70, 0.60])
    w[:5, :, :3] = w[:5, :, :3] * 0.4 + np.array([176, 206, 150]) * 0.6
    al = np.full(80, 0.80); al[:5] = 1.0
    al[52:] = 0.80 * (1 - np.linspace(0, 1, 28) ** 1.2)
    w[..., 3] = np.minimum(src[..., 3], al[:, None] * 255)
    save(w, os.path.join(T, 'bog_front.png'))
    ramp = np.linspace(0, 1, 96); ramp = ramp * ramp * (3 - 2 * ramp)
    l = w[:, :96].copy(); l[..., 3] *= ramp[None, :]; save(l, os.path.join(T, 'bog_front_cap_left.png'))
    r = w[:, -96:].copy(); r[..., 3] *= ramp[::-1][None, :]; save(r, os.path.join(T, 'bog_front_cap_right.png'))
    soil = np.array(Image.open(os.path.join(T, 'ground_fill.png')).convert('RGBA')).astype(np.float32)
    bed = soil[512 - 96:].copy()                                 # the rows just above ground_fill row 0, so the bed continues into the fill
    t = np.ones(96); t[48:] = 1 - np.linspace(0, 1, 48) ** 1.3   # wet green-brown tint, easing back to plain soil at the bottom
    tint = 1 - (1 - np.array([0.62, 0.72, 0.62]))[None, :] * t[:, None]
    bed[..., :3] *= tint[:, None, :]
    bed[:14, :, :3] *= np.linspace(1.25, 1.0, 14)[:, None, None]
    save(bed, os.path.join(T, 'bog_bed.png'))
    top = np.array(Image.open(os.path.join(T, 'ground_top.png')).convert('RGBA')).astype(np.float32)
    k = np.linspace(0, 1, 128); k = (k * k * (3 - 2 * k))[None, :, None]
    def blend(g, b, kk):
        ga = g[..., 3:] / 255; ba = b[..., 3:] / 255
        a_ = ga * (1 - kk) + ba * kk
        rgb = (g[..., :3] * ga * (1 - kk) + b[..., :3] * ba * kk) / np.maximum(a_, 1e-3)
        return np.dstack([rgb, a_[..., 0] * 255])
    save(blend(top[:, :128], bed[:, :128], k), os.path.join(T, 'bog_bed_cap_left.png'))
    save(blend(bed[:, -128:], top[:, -128:], k), os.path.join(T, 'bog_bed_cap_right.png'))


if __name__ == '__main__' and 'fix' in sys.argv:
    fix()

