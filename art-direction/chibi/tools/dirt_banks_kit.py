#!/usr/bin/env python3
"""Dirt Banks painted kit (Dec 2026), shared by Dirt Banks West (riverbank) and East (cave).

Sources (image-generated in the Town/West/Whisperwood style; flat grey or white backgrounds), env/dirt-banks/src/:
  kit-sheet.jpg   three clay strips (thin ground strip, thicker rooty shelf, plain ledge)
  soil.jpg        clay soil texture            root.jpg     root ladder
  river.jpg       side-view river strip        hills-v2.jpg riverbank hills (white above)
  far.jpg         hazy bluffs (white above)    cave.jpg     cave backdrop for Dirt Banks East
  ../../decor/src/bank-props.jpg   clod, bank rock, river stones
Writes new files only (env/dirt-banks/tiles, env/dirt-banks/parallax, env/decor).
Run: python3 art-direction/chibi/tools/dirt_banks_kit.py
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(__file__))
import hills_v2
from whisperwood_kit import objects, unblend, resize, periodic_x, periodic_y, load, _key_white, _decontam, _soften_outline, ENV

DB = os.path.join(ENV, 'dirt-banks')
T = os.path.join(DB, 'tiles'); PX = os.path.join(DB, 'parallax'); SRC = os.path.join(DB, 'src')
DEC = os.path.join(ENV, 'decor')
TMP = '/workspace/scratch-art/db'
for d in (T, PX): os.makedirs(d, exist_ok=True)


def save(arr, path):
    assert not os.path.exists(path) or '--force' in sys.argv, path + ' exists'
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA' if arr.shape[2] == 4 else 'RGB').save(path)
    print(os.path.relpath(path, ENV), arr.shape[1], 'x', arr.shape[0])


def clean(a): return _soften_outline(_decontam(a), px=3, k=0.6)


def ss(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def soil_tex():
    s = load(os.path.join(SRC, 'soil.jpg'))
    s = np.array(Image.fromarray(s.astype(np.uint8)).resize((640, 640), Image.LANCZOS)).astype(np.float32)
    s = s * np.array([0.80, 0.76, 0.74])                          # deeper clay so the sandy top and the hero read in front of it
    a = np.dstack([s, np.full(s.shape[:2], 255.0)])
    a = periodic_x(a, 512, 96, 100)
    return periodic_y(a, 512, 96, 100)


def band_rows(strip):
    """Rows of the strip's sandy crust (light yellow) and where the clay body starts."""
    rgb = strip[..., :3]; al = strip[..., 3]
    lum = rgb.mean(2); sandy = (lum > 150) & (al > 128)
    rows = sandy.mean(1)
    return int(np.where(rows > 0.4)[0].max())


def kit():
    objs = sorted(objects(os.path.join(SRC, 'kit-sheet.jpg')), key=lambda o: o['cy'])
    assert len(objs) == 3, len(objs)
    thin, thick, plain = [clean(o['arr']) for o in objs]
    soil = soil_tex()
    save(soil, os.path.join(T, 'ground_fill.png')); save(soil[:, :256].copy(), os.path.join(T, 'ground_fill_256.png'))

    # ground top: the thin strip's sandy crust + grass tufts over clay, 512x96, walking line = row ~10
    sb = band_rows(thin)
    s = 34 / (sb + 1)
    band = resize(thin[:sb + 10], (int(thin.shape[1] * s), int((sb + 10) * s)))
    bh = band.shape[0]
    band[..., 3] *= np.where(np.arange(bh) > bh - 7, np.clip((bh - 1 - np.arange(bh)) / 6, 0, 1), 1)[:, None]
    tile = periodic_x(band, 512, 96, (band.shape[1] - 512) // 2)
    top = soil[512 - 96:].copy()
    shade = np.ones(96); shade[bh - 8:bh + 18] = 0.66 + 0.34 * np.linspace(0, 1, 26) ** 1.4
    top[..., :3] *= shade[:, None, None]
    al = tile[..., 3:] / 255
    top[:bh, :, :3] = top[:bh, :, :3] * (1 - al) + tile[..., :3] * al
    solid_from = int(np.where((tile[..., 3] > 200).mean(1) > 0.97)[0].min())
    top[:bh, :, 3] = np.where(np.arange(bh)[:, None] >= solid_from, 255, tile[..., 3])
    save(top, os.path.join(T, 'ground_top.png')); save(top[:, :256].copy(), os.path.join(T, 'ground_top_256.png'))
    fr = np.zeros((32, 512, 4), np.float32)
    seg = tile[:solid_from + 6].copy(); n = seg.shape[0]
    seg[..., 3] *= np.clip((n - 1 - np.arange(n)) / 5, 0, 1)[:, None]
    tuft = (seg[..., 3] > 0) & (np.arange(n)[:, None] < solid_from)  # only the tufts and crumbs above the crust go in front
    seg[..., 3] *= np.where(np.arange(n)[:, None] < solid_from + 2, 1, 0.0)
    fr[8:8 + n] = seg[:24] if n > 24 else np.pad(seg, ((0, 0), (0, 0), (0, 0)))[:24]
    save(fr, os.path.join(T, 'grass_front.png')); save(fr[:, :256].copy(), os.path.join(T, 'grass_front_256.png'))

    yy, xx = np.mgrid[0:96, 0:64]
    face = np.where(yy < 30, 60, 54 - 16 * (np.clip(yy - 30, 0, None) / 66.0) ** 1.3)
    m = np.clip(face - xx, 0, 2) / 2; rsh = np.clip((xx - (face - 14)) / 14, 0, 1)
    for side in ('right', 'left'):
        c = top[:, 448:512].copy() if side == 'right' else top[:, 0:64].copy()
        mm = m if side == 'right' else m[:, ::-1]; sh = rsh if side == 'right' else rsh[:, ::-1]
        c[..., :3] *= (1 - 0.28 * sh * (yy >= 30))[..., None]
        c[..., 3] = np.minimum(c[..., 3], mm * 255)
        save(c, os.path.join(T, 'ground_cap_%s.png' % side))
    yy2, xx2 = np.mgrid[0:512, 0:64]
    face2 = 38 + 3 * np.sin(yy2 / 23.0) + 2 * np.sin(yy2 / 9.0)
    m2 = np.clip(face2 - xx2, 0, 2) / 2; sh2 = np.clip((xx2 - (face2 - 12)) / 12, 0, 1)
    for side in ('right', 'left'):
        c = soil[:, 448:512].copy() if side == 'right' else soil[:, 0:64].copy()
        mm = m2 if side == 'right' else m2[:, ::-1]; sh = sh2 if side == 'right' else sh2[:, ::-1]
        c[..., :3] *= (1 - 0.28 * sh)[..., None]; c[..., 3] = mm * 255
        save(c, os.path.join(T, 'ground_fill_cap_%s.png' % side))

    # thick shelf (kit.ts platform pieces): the rooty strip at 96 px + a clay underside tucked under it
    s = 96 / thick.shape[0]
    b = resize(thick, (int(thick.shape[1] * s), 96))
    save(periodic_x(b, 512, 96, 220), os.path.join(T, 'platform_mid.png'))
    save(periodic_x(b, 256, 64, 220), os.path.join(T, 'platform_mid_256.png'))
    save(b[:, :64].copy(), os.path.join(T, 'platform_left.png')); save(b[:, -64:].copy(), os.path.join(T, 'platform_right.png'))
    # underside: 96 tall canvas, clay mass only in the top ~58 rows (the shelf must stay clear of a hero walking under it)
    under = soil[100:196].copy()
    under[..., :3] *= np.linspace(0.85, 0.62, 96)[:, None, None]
    def lobe(w, x0, phase):
        xs = np.arange(w)
        return 50 + 6 * np.sin((xs + phase) / 37.0) + 3 * np.sin((xs + phase) / 13.0)
    yy = np.arange(96)[:, None]
    um = under[:, :256].copy(); bot = lobe(256, 0, 0)
    bot = bot + (lobe(256, 0, 256 * 0) - bot) * 0  # periodic: 37 and 13 px waves are not 256-periodic, so blend ends
    k = ss(np.arange(256) / 255.0)
    bot = 50 + 6 * np.sin(2 * np.pi * np.arange(256) / 256 * 3) + 3 * np.sin(2 * np.pi * np.arange(256) / 256 * 8)
    um[..., 3] = np.clip(bot[None, :] - yy, 0, 2) / 2 * 255
    save(um, os.path.join(T, 'platform_under_mid.png'))
    for side in ('left', 'right'):
        u = under[:, :192].copy() if side == 'left' else under[:, 64:256].copy()
        xs = np.arange(192)
        tip = ss(xs / 150.0) if side == 'left' else ss((191 - xs) / 150.0)       # tapers to the shelf end
        bb = 50 + 6 * np.sin(2 * np.pi * (xs if side == 'left' else xs + 64) / 256 * 3) + 3 * np.sin(2 * np.pi * (xs if side == 'left' else xs + 64) / 256 * 8)
        bb = 8 + (bb - 8) * tip
        u[..., 3] = np.clip(bb[None, :] - yy, 0, 2) / 2 * 255
        if side == 'left': u[:, :40, 3] *= ss(np.arange(40) / 39.0)[None, :]
        else: u[:, -40:, 3] *= ss((39 - np.arange(40)) / 39.0)[None, :]
        save(u, os.path.join(T, 'platform_under_%s.png' % side))

    # thin hop ledge: one 3-tile piece (308x64) from the plain strip's two ends
    s = 64 / plain.shape[0]
    p = resize(plain, (int(plain.shape[1] * s), 64))
    L = p[:, :166]; R = p[:, -166:]
    led = np.zeros((64, 308, 4), np.float32); led[:, :142] = L[:, :142]; led[:, 166:] = R[:, 24:]
    for i in range(24):
        t = ss((i + 0.5) / 24); led[:, 142 + i] = L[:, 142 + i] * (1 - t) + R[:, i] * t
    save(led, os.path.join(T, 'ledge_hop.png'))


def root():
    o = max(objects(os.path.join(SRC, 'root.jpg')), key=lambda o: o['arr'].shape[0])
    a = clean(o['arr'])
    H0 = a.shape[0]
    body = a[int(H0 * 0.35):int(H0 * 0.65), :, 3] > 160
    cols = np.where(body.mean(0) > 0.3)[0]                       # the two rails, ignoring stray leaves
    bw = cols.max() - cols.min() + 1; cx = (cols.max() + cols.min()) / 2
    s = 54 / bw                                                  # rails ~54 px apart outside to outside, like the East ladder
    a = resize(a, (int(a.shape[1] * s), int(H0 * s)))
    cx *= s; H = a.shape[0]
    print('  root ladder', a.shape[1], 'x', H)
    def crop(arr, w):
        c = np.zeros((arr.shape[0], w, 4), np.float32)
        x0 = int(round(cx - w / 2)); src0 = max(0, x0); dst0 = src0 - x0
        n = min(arr.shape[1] - src0, w - dst0); c[:, dst0:dst0 + n] = arr[:, src0:src0 + n]
        return c
    mid = a[int(H * 0.3):int(H * 0.7)]
    prof = (mid[..., :3].mean(2) * (mid[..., 3] / 255))[:, int(cx) - 12:int(cx) + 12].mean(1); prof = prof - prof.mean()
    ac = np.correlate(prof, prof, 'full')[len(prof) - 1:]
    per = int(np.argmax(ac[24:110]) + 24)
    print('  rung period', per)
    save(crop(a[:128], 128), os.path.join(T, 'root_top.png'))
    save(crop(periodic_y(a, per, min(20, per // 2), int(H * 0.45)), 64), os.path.join(T, 'root_mid.png'))
    save(crop(a[H - 112:], 128), os.path.join(T, 'root_bottom.png'))


def river():
    o = max(objects(os.path.join(SRC, 'river.jpg')), key=lambda o: o['arr'].shape[1])
    r = o['arr']
    s = 96 / r.shape[0]
    r = resize(r, (int(r.shape[1] * s), 96))
    r = periodic_x(r, 512, 96, (r.shape[1] - 512) // 2)
    w = r[:80].copy()
    w[..., :3] *= np.array([0.86, 0.98, 1.04])
    w[:5, :, :3] = w[:5, :, :3] * 0.35 + np.array([214, 244, 236]) * 0.65   # bright foam line, not grey
    al = np.full(80, 0.74); al[:5] = 1.0; al[50:] = 0.74 * (1 - np.linspace(0, 1, 30) ** 1.2)
    w[..., 3] = np.minimum(w[..., 3], al[:, None] * 255)
    save(w, os.path.join(T, 'river_front.png'))
    # wave frames: the surface rows ride a travelling sine (2 waves per tile), 4 frames loop
    xs = np.arange(512)
    for f in range(4):
        fr = w.copy()
        off = 2.2 * np.sin(2 * np.pi * (xs / 256.0 - f / 4.0))
        for x in range(512):
            col = w[:18, x]
            ys = np.arange(18) - off[x]
            for c in range(4): fr[:18, x, c] = np.interp(ys, np.arange(18), col[:, c], left=0 if c == 3 else col[0, c], right=col[-1, c])
        save(fr, os.path.join(T, 'river_front_f%d.png' % f))
    ramp = ss(np.linspace(0, 1, 96))
    l = w[:, :96].copy(); l[..., 3] *= ramp[None]; save(l, os.path.join(T, 'river_front_cap_left.png'))
    rr = w[:, -96:].copy(); rr[..., 3] *= ramp[::-1][None]; save(rr, os.path.join(T, 'river_front_cap_right.png'))
    # front lip: the strip's pebble bed, drawn in front at the water's foot so the water ends on stones, not a line
    lip = r[60:96].copy(); n = lip.shape[0]
    lip[..., 3] *= ss(np.arange(n) / 12.0)[:, None]
    save(lip, os.path.join(T, 'river_lip.png'))
    # bed under the water: wet sand over the clay, same phase as ground_fill
    soil = np.array(Image.open(os.path.join(T, 'ground_fill.png')).convert('RGBA')).astype(np.float32)
    bed = soil[512 - 96:].copy()
    t = np.ones(96); t[48:] = 1 - np.linspace(0, 1, 48) ** 1.3
    bed[..., :3] *= (1 - (1 - np.array([0.70, 0.74, 0.78]))[None, :] * t[:, None])[:, None, :]
    save(bed, os.path.join(T, 'river_bed.png'))
    top = np.array(Image.open(os.path.join(T, 'ground_top.png')).convert('RGBA')).astype(np.float32)
    k = ss(np.linspace(0, 1, 128))[None, :, None]
    def blend(g, b, kk):
        ga = g[..., 3:] / 255; ba = b[..., 3:] / 255; a_ = ga * (1 - kk) + ba * kk
        return np.dstack([(g[..., :3] * ga * (1 - kk) + b[..., :3] * ba * kk) / np.maximum(a_, 1e-3), a_[..., 0] * 255])
    save(blend(top[:, :128], bed[:, :128], k), os.path.join(T, 'river_bed_cap_left.png'))
    save(blend(bed[:, -128:], top[:, -128:], k), os.path.join(T, 'river_bed_cap_right.png'))


def parallax():
    near = _key_white(load(os.path.join(SRC, 'hills-v2.jpg')), 4, 50)
    near = resize(near, (1920, 1080))
    rows = (near[..., 3] > 240).mean(1)
    last = int(np.where(rows[540:] > 0.97)[0].max() + 540) - 4        # foot of the river band
    base = near[last - 12:last].mean(0)                              # the river runs on down under the ground:
    for y in range(last, 1080):                                       # its last rows, smoothed sideways more and more (no streaks)
        sg = min(80.0, 3.0 + (y - last) * 1.5)
        near[y, :, :3] = nd.gaussian_filter1d(base[:, :3], sg, axis=0, mode='wrap') * (1 - 0.15 * min(1, (y - last) / 120))
    near[last:, :, 3] = 255
    tmp = os.path.join(TMP, 'hills-keyed.png'); Image.fromarray(near.astype(np.uint8), 'RGBA').save(tmp)
    save(np.array(hills_v2.make(tmp, 600, 200)).astype(np.float32), os.path.join(PX, 'near-banks.png'))
    far = _key_white(load(os.path.join(SRC, 'far.jpg')), 3, 40)
    far[int(far.shape[0] * 0.85):, :, 3] = 255
    tmp = os.path.join(TMP, 'far-keyed.png'); Image.fromarray(resize(far, (1920, 1080)).astype(np.uint8), 'RGBA').save(tmp)
    save(np.array(hills_v2.make(tmp, 700, 220)).astype(np.float32), os.path.join(PX, 'far-bluffs.png'))
    c = load(os.path.join(SRC, 'cave.jpg'))
    c = np.array(Image.fromarray(c.astype(np.uint8)).resize((1920, 1080), Image.LANCZOS)).astype(np.float32)
    lum = c.mean(2, keepdims=True)
    c = (c * 0.7 + lum * 0.3) * np.array([0.80, 0.70, 0.80])     # less orange, toward plum, so the hero's orange scarf and the mobs pop
    p = os.path.join(PX, 'cave.jpg'); assert not os.path.exists(p) or '--force' in sys.argv
    Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save(p, quality=92); print('dirt-banks/parallax/cave.jpg 1920 x 1080')


PROPS = [('clod', 72), ('bank_rock', 104), ('river_stones', 52)]


def props():
    objs = sorted(objects(os.path.join(DEC, 'src', 'bank-props.jpg')), key=lambda o: o['cx'])
    assert len(objs) == 3, len(objs)
    for (name, h), o in zip(PROPS, objs):
        arr = clean(o['arr'])
        s = h / arr.shape[0]; w = max(1, round(arr.shape[1] * s))
        r = resize(arr, (w, h))
        low = r[-12:, :, 3] > 128; cols = np.where(low.any(0))[0]
        bx = cols.mean() if len(cols) else w / 2
        half = int(np.ceil(max(bx, w - bx))) + 1
        c = np.zeros((h, 2 * half, 4), np.float32); ox = int(round(half - bx)); c[:, ox:ox + w] = r
        save(c, os.path.join(DEC, name + '.png'))


if __name__ == '__main__':
    what = [a for a in sys.argv[1:] if not a.startswith('--')] or ['kit', 'root', 'river', 'parallax', 'props']
    if 'kit' in what: kit()
    if 'root' in what: root()
    if 'river' in what: river()
    if 'parallax' in what: parallax()
    if 'props' in what: props()
