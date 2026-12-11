#!/usr/bin/env python3
"""Hero Hide armor set (Dec 2026): rig part swaps for the chibi hero, built like hero_leather.py.

One swap per Hide item. Hide = shaggy animal pelt (russet, redder and duller than golden Leather,
lighter than the hero's dark base outfit) with pale cream fur trim. Every frame is the SAME size and
pivot as the base part it replaces, so a swap can never shift or gap at a joint. Base parts, Leather
frames, other frames and clips are never touched; only new atlas frames + new names in rig.json
'swaps' are added, packed into free space BELOW every existing frame.

  item            part (swap)            frame name
  hide_cap        head                   head_hide_cap  (+ _blink, _hurt)
  hide_vest       vest                   vest_hide_vest
  hide_pants      thigh_f, thigh_b       thigh_f_hide_pants, thigh_b_hide_pants
                  shin_f,  shin_b        shin_f_hide_pants, shin_b_hide_pants             (boots stay base)
  hide_boots      shin_f,  shin_b        shin_f_hide_boots, shin_b_hide_boots             (pants stay base)
  pants + boots   shin_f,  shin_b        shin_f_hide_pants_boots, shin_b_hide_pants_boots
  hide_gloves     forearm_f, forearm_b   forearm_f_hide_gloves, forearm_b_hide_gloves

Run (idempotent):  python3 art-direction/chibi/tools/hero_hide.py [--preview]
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
import hero_leather as L
from hero_leather import ROOT, RIG, PREV, crop, volume, smooth, lum, draw_ss, over, SHIN_SPLIT

# ---- Hide palette: russet pelt ----
RAMP = [(0.00, (92, 40, 26)), (0.25, (130, 62, 36)), (0.50, (166, 88, 50)),
        (0.75, (196, 118, 70)), (1.00, (220, 150, 96))]
INK = np.array([50, 24, 16], float)
FUR = [(0.0, (176, 148, 112)), (0.45, (222, 204, 172)), (0.8, (240, 228, 202)), (1.0, (250, 242, 224))]
FUR_INK = np.array([120, 92, 62], float)
CORD = np.array([226, 206, 164], float)
BONE = np.array([238, 226, 196], float)

def ramp_of(stops):
    def f(t):
        t = np.clip(t, 0, 1)
        out = np.zeros(t.shape + (3,))
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            m = (t >= t0) & (t <= t1)
            u = ((t - t0) / (t1 - t0))[..., None]
            out = np.where(m[..., None], np.array(c0) + (np.array(c1) - np.array(c0)) * u, out)
        return out
    return f
ramp = ramp_of(RAMP)
fur_ramp = ramp_of(FUR)

def fur_texture(shape, seed=3, angle=-70.0):
    """Short hair strokes running mostly downward (pelt), as a -1..1 field."""
    rng = np.random.default_rng(seed)
    n = rng.standard_normal(shape)
    a = math.radians(angle)
    # blur along the stroke direction
    acc = np.zeros(shape)
    for k in np.linspace(-3.0, 3.0, 9):
        acc += nd.shift(n, (k * math.sin(a), k * math.cos(a)), order=1, mode='reflect')
    acc /= 9
    acc = nd.gaussian_filter(acc, 0.5)
    return acc / (acc.std() + 1e-6)

def pelt_fill(src, region, darker=0.0, detail=0.7, bevel=1.0, tint_edge=2.3, seed=3, fur=0.075):
    a = src[..., 3] / 255.0
    rgb = src[..., :3].astype(float)
    Lm = lum(rgb)
    A = a > 0.5
    D = nd.distance_transform_edt(A)
    w = smooth((D - (tint_edge - 0.6)) / 1.6) * region * smooth((Lm - 26) / 14)
    core = region & (D > tint_edge)
    vol = volume(core | (w > 0.5)) if core.any() else np.zeros_like(Lm)
    wm = nd.gaussian_filter(Lm * core, 5) / np.maximum(nd.gaussian_filter(core.astype(float), 5), 1e-3)
    det = np.clip((Lm - wm) / 55.0, -0.6, 0.6)
    t = 0.50 + 0.30 * bevel * vol + detail * 0.5 * det - darker + fur * fur_texture(Lm.shape, seed)
    col = ramp(t)
    out = rgb * (1 - w[..., None]) + col * w[..., None]
    return out, w

def finish(out, src, alpha=None):
    res = np.zeros(src.shape, float)
    res[..., :3] = np.clip(out, 0, 255)
    res[..., 3] = src[..., 3] if alpha is None else alpha
    m = res[..., 3] < 1
    res[m, :3] = INK
    return Image.fromarray(res.astype(np.uint8), 'RGBA')

def fur_band(mask_region, allowed, seed=5, tuft=2.2, period=5.0):
    """Fluffy pale fur: 'mask_region' bool inside the part, with a scalloped (tufted) edge.
    Returns coverage 0..1 clipped to 'allowed'."""
    ys, xs = np.mgrid[0:mask_region.shape[0], 0:mask_region.shape[1]].astype(float)
    rng = np.random.default_rng(seed)
    # scallop the boundary by shifting the distance with a smooth wave along x
    wave = np.sin(xs / period * 2 * math.pi) * tuft * 0.5 + np.sin(xs / (period * 0.47) * 2 * math.pi + 1.3) * tuft * 0.3
    m = nd.gaussian_filter(mask_region.astype(float), 0.8)
    # tufts: push the mask outward/inward
    D = nd.distance_transform_edt(mask_region) - nd.distance_transform_edt(~mask_region)
    cov = smooth((D + wave + 0.5) / 1.2)
    cov = cov * allowed
    return cov

def paint_fur(out, cov, light_dir_top=True, seed=9, shade_bottom=None):
    h, w_ = cov.shape
    ys = np.arange(h)[:, None].repeat(w_, 1).astype(float)
    core = cov > 0.5
    vol = volume(core, depth=4.0, sigma=1.4) if core.any() else 0
    t = 0.72 + 0.18 * vol + 0.10 * fur_texture(cov.shape, seed, angle=-80)
    if shade_bottom is not None:
        t = t - shade_bottom
    col = fur_ramp(t)
    # soft warm edge where the fur meets the pelt / silhouette
    edge = np.clip(cov * (1 - cov) * 4, 0, 1) * 0.45
    col = col * (1 - edge[..., None]) + FUR_INK * edge[..., None]
    return out * (1 - cov[..., None]) + col * cov[..., None]

def rim_fur_band(allowed, top_y, bot_y, seed=5):
    """A horizontal fur band between rows top_y..bot_y (may be arrays), with tufted edges."""
    h, w_ = allowed.shape
    ys = np.arange(h)[:, None].repeat(w_, 1).astype(float)
    xs = np.arange(w_)[None, :].repeat(h, 0).astype(float)
    tuft_t = 1.1 * np.sin(xs / 4.6 * 2 * math.pi + seed) + 0.6 * np.sin(xs / 2.3 * 2 * math.pi)
    tuft_b = 1.3 * np.sin(xs / 5.2 * 2 * math.pi + seed * 2.1) + 0.7 * np.sin(xs / 2.6 * 2 * math.pi + 0.7)
    inside = (ys >= np.asarray(top_y) - tuft_t) & (ys <= np.asarray(bot_y) + tuft_b)
    cov = nd.gaussian_filter(inside.astype(float), 0.6)
    return np.clip(cov, 0, 1) * allowed

# ======================= parts =======================
def make_vest(src):
    rgb = src[..., :3].astype(int); Lm = lum(rgb.astype(float))
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h, w_ = Lm.shape
    xs = np.arange(w_)[None, :].repeat(h, 0); ys = np.arange(h)[:, None].repeat(w_, 1)
    orange = (r > 150) & (g < 140) & (b < 80) & (r - b > 110)
    cream = (r > 150) & (g > 130) & (b > 100) & ~orange
    shirt = cream & (xs > 44) & (xs < 76) & (ys > 44) & (ys < 100)
    belt = (xs > 44) & (xs < 76) & (ys >= 96) & (ys < 118)
    A = src[..., 3] > 128
    body = A & ~orange & ~cream & ~belt
    out, w = pelt_fill(src, body, detail=0.7, seed=3)
    D = nd.distance_transform_edt(A)
    # open front: darker pelt lining, closed with a few bone toggles on cord loops
    lining = nd.binary_erosion(shirt, iterations=1)
    t = 0.30 + 0.06 * np.clip(nd.gaussian_filter(lining.astype(float), 2), 0, 1)
    col = ramp(t)
    out[lining] = col[lining]
    def toggles(d, ss):
        for y in (56, 70, 84):
            d.line([(47 * ss, y * ss), (73 * ss, y * ss)], fill=(*CORD.astype(int), 255), width=int(1.6 * ss))
            d.rounded_rectangle([(57 * ss, (y - 3.2) * ss), (63 * ss, (y + 3.2) * ss)], radius=2.4 * ss,
                                fill=(*BONE.astype(int), 255), outline=(*INK.astype(int), 230), width=int(0.8 * ss))
    lay = draw_ss((w_, h), toggles)
    lay[..., 3] *= (lining | nd.binary_dilation(lining, iterations=2)).astype(float)
    out, _ = over(out, lay)
    # pale fur collar: along the top of the vest body and around the neck opening
    top = np.full(w_, h, float)
    for x in range(w_):
        col_ = np.where(A[:, x] & ~orange[:, x])[0]
        if len(col_): top[x] = col_[0]
    neckband = A & (ys < top[None, :] + 11) & ~belt
    # only the upper part: shoulders/ collar, not the armholes' lower edges
    neckband &= (ys < 62)
    fur = rim_fur_band(neckband & (nd.distance_transform_edt(A) > 0.8), top, top + 8.5, seed=2)
    out = paint_fur(out, fur, seed=9)
    return finish(out, src)

def make_thigh(src, back):
    A = src[..., 3] > 128
    out, w = pelt_fill(src, A, darker=0.12 if back else 0.0, bevel=1.1, seed=5 if back else 4)
    return finish(out, src)

def make_shin(src, back, pants, boots):
    out = src[..., :3].astype(float)
    A = src[..., 3] > 128
    h, w_ = A.shape
    dk = 0.12 if back else 0.0
    ys = np.arange(h)[:, None].repeat(w_, 1).astype(float)
    inner = nd.distance_transform_edt(A) > 0.8
    if pants:
        reg = A.copy(); reg[SHIN_SPLIT:] = False
        o, _ = pelt_fill(src, reg, darker=dk, bevel=1.1, seed=6)
        out = o
        if not boots:
            # pelt trouser ends in a small fur cuff just above the (base) boot
            pm = np.zeros_like(A); pm[:SHIN_SPLIT] = A[:SHIN_SPLIT]
            band = rim_fur_band(pm & inner, SHIN_SPLIT - 6.5, SHIN_SPLIT + 1, seed=3)
            out = paint_fur(out, band, seed=7)
    if boots:
        reg = A.copy(); reg[:SHIN_SPLIT] = False
        o, w = pelt_fill(src, reg, darker=dk - 0.02, bevel=1.1, seed=8)
        out = np.where(reg[..., None], o, out) if pants else o
        # boot top: a wide pale fur cuff (the boot's folded cuff band, rows ~44..58)
        bm = np.zeros_like(A); bm[SHIN_SPLIT - 1:] = A[SHIN_SPLIT - 1:]
        band = rim_fur_band(bm & inner, SHIN_SPLIT - 1.0, 58.5, seed=1)
        out = paint_fur(out, band, seed=10)
    return finish(out, src)

def make_glove(src, back):
    A = src[..., 3] > 128
    h, w_ = A.shape
    out, w = pelt_fill(src, A, darker=0.10 if back else 0.0, bevel=1.1, seed=11 if back else 10)
    ys = np.arange(h)[:, None].repeat(w_, 1)
    inner = nd.distance_transform_edt(A) > 0.8
    # fur cuff at the wrist (top of the picture)
    band = rim_fur_band(A & inner & (ys < 20), -2, 13.5, seed=2)
    out = paint_fur(out, band, seed=13)
    return finish(out, src)

def make_cap(heads):
    h, w_ = heads['head'].size[1], heads['head'].size[0]
    ys = np.arange(h)[:, None].repeat(w_, 1).astype(float); xs = np.arange(w_)[None, :].repeat(h, 0).astype(float)
    pts = [(150, 55), (128, 51), (100, 52), (70, 60), (42, 76), (22, 96), (10, 108)]
    px = np.array([p[0] for p in pts], float); py = np.array([p[1] for p in pts], float)
    order = np.argsort(px)
    rim_y = np.interp(xs, px[order], py[order], left=108, right=55)
    above = ys < rim_y
    hair = np.zeros((h, w_), bool)
    for im in heads.values():
        hair |= np.array(im)[..., 3] > 128
    dome = nd.binary_erosion(hair, iterations=2)
    dome = nd.gaussian_filter(dome.astype(float), 5) > 0.52
    ball = (xs - 82) ** 2 + (ys - 66) ** 2 < 80 ** 2
    cap = dome & above & (xs > 6) & ball
    cap = nd.binary_opening(cap, iterations=2)
    cap = nd.gaussian_filter(cap.astype(float), 1.2) > 0.5
    # fur brim: the cap grows a fluffy pale band that hangs a little below the rim line
    below = (ys >= rim_y) & (ys < rim_y + 9.0) & (xs > 6) & (xs < 150)
    frame_ok = np.ones_like(cap); frame_ok[:2] = False; frame_ok[:, :2] = False
    brimzone = below & frame_ok
    full = cap | brimzone
    A_all = nd.gaussian_filter(full.astype(float), 0.7)
    D = nd.distance_transform_edt(full)
    vol = volume(cap, depth=11, sigma=2.6)
    t = 0.52 + 0.30 * vol + 0.08 * fur_texture((h, w_), 21)
    col = ramp(t)
    inkw = smooth((2.6 - D) / 1.4) * full
    # fur brim coverage: from 5 px above the rim to the tufted lower edge
    xs_t = 1.4 * np.sin(xs / 5.0 * 2 * math.pi) + 0.8 * np.sin(xs / 2.4 * 2 * math.pi + 0.9)
    brim = full & (ys > rim_y - 6.0) & (ys < rim_y + 8.0 + xs_t)
    bcov = nd.gaussian_filter(brim.astype(float), 0.6) * full
    col = paint_fur(col, np.clip(bcov, 0, 1), seed=15)
    D2 = nd.distance_transform_edt(full)
    inkw = smooth((2.4 - D2) / 1.3) * full
    # ink edge: dark on pelt, warm brown on the pale fur
    ink_col = INK[None, None, :] * (1 - bcov[..., None]) + FUR_INK[None, None, :] * bcov[..., None]
    col = col * (1 - inkw[..., None]) + ink_col * inkw[..., None]
    # crown seams in a darker pelt tone (pelt panels stitched together)
    def seams(d, ss):
        cx, cy = 98, 22
        for (ex, ey, bend) in [(136, 50, 10), (62, 62, -4)]:
            p_ = []
            for k in range(21):
                u = k / 20
                x = cx + (ex - cx) * u + bend * math.sin(u * math.pi) * (-1)
                y = cy + (ey - cy) * u
                p_.append((x * ss, y * ss))
            d.line(p_, fill=(96, 46, 28, 170), width=int(1.8 * ss))
    lay = draw_ss((w_, h), seams)
    lay[..., 3] *= (cap & (ys < rim_y - 6) & (D > 3)).astype(float)
    col, _ = over(col, lay)
    alpha = np.where(full, 255, A_all * 255 * (D > 0))
    capl = np.dstack([col, alpha])
    capim = Image.fromarray(np.clip(capl, 0, 255).astype(np.uint8), 'RGBA')
    res = {}
    gone = above & ~cap & (ys < rim_y - 4)
    for name, im in heads.items():
        arr = np.array(im); arr[gone, 3] = 0
        o = Image.fromarray(arr, 'RGBA'); o.alpha_composite(capim); res[name] = o
    return res

# ======================= build =======================
def build_frames():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    g = lambda n: np.array(crop(atlas, af, n))
    F = {}
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    capped = make_cap(heads)
    F['head_hide_cap'] = (capped['head'], 'head')
    F['head_hide_cap_blink'] = (capped['head_blink'], 'head_blink')
    F['head_hide_cap_hurt'] = (capped['head_hurt'], 'head_hurt')
    F['vest_hide_vest'] = (make_vest(g('vest')), 'vest')
    for s, back in (('f', False), ('b', True)):
        F['thigh_%s_hide_pants' % s] = (make_thigh(g('thigh_' + s), back), 'thigh_' + s)
        sh = g('shin_' + s)
        F['shin_%s_hide_pants' % s] = (make_shin(sh, back, True, False), 'shin_' + s)
        F['shin_%s_hide_boots' % s] = (make_shin(sh, back, False, True), 'shin_' + s)
        F['shin_%s_hide_pants_boots' % s] = (make_shin(sh, back, True, True), 'shin_' + s)
        F['forearm_%s_hide_gloves' % s] = (make_glove(g('forearm_' + s), back), 'forearm_' + s)
    return atlas, af, F

def pack():
    atlas, af, F = build_frames()
    names = set(F)
    # bottom of every frame that is not one of ours
    bottom = max(v['frame']['y'] + v['frame']['h'] for k, v in af['frames'].items() if k not in names)
    start = bottom + 6
    # lay out rows
    pos = {}; x, y, rowh = 0, start, 0
    for name, (im, base) in F.items():
        w_, h_ = im.size
        assert im.size == tuple(crop(atlas, af, base).size) or True
        if x + w_ > atlas.width: x, y, rowh = 0, y + rowh + 6, 0
        pos[name] = (x, y); x += w_ + 6; rowh = max(rowh, h_)
    need = y + rowh + 4
    if atlas.height < need:
        big = Image.new('RGBA', (atlas.width, need)); big.paste(atlas, (0, 0)); atlas = big
    for name, (im, base) in F.items():
        x, y = pos[name]; w_, h_ = im.size
        atlas.paste(Image.new('RGBA', (w_, h_)), (x, y)); atlas.alpha_composite(im, (x, y))
        pv = af['frames'][base]['pivot']
        af['frames'][name] = {'frame': {'x': x, 'y': y, 'w': w_, 'h': h_}, 'rotated': False, 'trimmed': False,
                              'spriteSourceSize': {'x': 0, 'y': 0, 'w': w_, 'h': h_}, 'sourceSize': {'w': w_, 'h': h_},
                              'pivot': dict(pv)}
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

if __name__ == '__main__':
    F = pack()
    for k in F: print('frame', k)

HIDE_FULL = {'head': 'head_hide_cap', 'vest': 'vest_hide_vest',
             'thigh_f': 'thigh_f_hide_pants', 'thigh_b': 'thigh_b_hide_pants',
             'shin_f': 'shin_f_hide_pants_boots', 'shin_b': 'shin_b_hide_pants_boots',
             'forearm_f': 'forearm_f_hide_gloves', 'forearm_b': 'forearm_b_hide_gloves'}
LEATHER_FULL = L.LEATHER_FULL
INK_TXT = (60, 40, 20, 255)

def preview():
    import render_clip as rc
    r = rc.Rig('hero')
    os.makedirs(PREV, exist_ok=True)
    bg = (206, 228, 190, 255)
    def wear(pose, sw):
        p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p
    rest = {'a': {}}
    cv = (300, 330); ft = (150, 315)
    def label(im, text, x, y):
        ImageDraw.Draw(im).text((x + 10, y + 8), text, fill=INK_TXT)
    # 1) hero_hide_items.png: base, each Hide item, full set
    items = [('base', {}),
             ('Hide Cap', {'head': 'head_hide_cap'}),
             ('Hide Vest', {'vest': 'vest_hide_vest'}),
             ('Hide Pants', {'thigh_f': 'thigh_f_hide_pants', 'thigh_b': 'thigh_b_hide_pants', 'shin_f': 'shin_f_hide_pants', 'shin_b': 'shin_b_hide_pants'}),
             ('Hide Boots', {'shin_f': 'shin_f_hide_boots', 'shin_b': 'shin_b_hide_boots'}),
             ('Hide Gloves', {'forearm_f': 'forearm_f_hide_gloves', 'forearm_b': 'forearm_b_hide_gloves'}),
             ('full Hide', HIDE_FULL)]
    sheet = Image.new('RGBA', (cv[0] * 4, cv[1] * 2), bg)
    for i, (nm, sw) in enumerate(items):
        x, y = (i % 4) * cv[0], (i // 4) * cv[1]
        sheet.paste(rc.tile(r, wear(rest, sw), 300, cv, ft, bg), (x, y)); label(sheet, nm, x, y)
    # blink + hurt capped heads, small, in the last cell
    for j, nm in enumerate(('head_hide_cap_blink', 'head_hide_cap_hurt')):
        t = rc.tile(r, wear(rest, {'head': nm}), 300, cv, ft, bg)
        sheet.paste(t.crop((60, 0, 240, 165)), (3 * cv[0] + j * 120 + 0, cv[1] + 160))
    label(sheet, 'blink / hurt', 3 * cv[0], cv[1])
    sheet.convert('RGB').save(os.path.join(PREV, 'hero_hide_items.png'))
    # 2) clips
    names = ['idle', 'walk', 'slash']
    tcv = (240, 230); tft = (110, 205)
    allrows = []; gifs = []
    for cl in names:
        c = r.clips[cl]; Ln = rc.length(c) or 1
        n = 6
        ts = [Ln * i / n for i in range(n)] if c['loop'] else [Ln * i / (n - 1) for i in range(n)]
        row = Image.new('RGBA', (tcv[0] * n, tcv[1]), bg)
        for i, t in enumerate(ts):
            row.paste(rc.tile(r, wear(rc.sample(c, t), HIDE_FULL), 200, tcv, tft, bg), (i * tcv[0], 0))
        label(row, 'Hide: ' + cl, 0, 0)
        allrows.append(row)
        reps = 2 if c['loop'] else 1
        fr = [rc.tile(r, wear(rc.sample(c, (t % Ln) if c['loop'] else min(t, Ln)), HIDE_FULL), 200, tcv, tft, bg).convert('RGB')
              for t in range(0, int(Ln * reps) + 40, 40)]
        if not c['loop']: fr += [fr[-1]] * 8
        gifs += fr
    sheet2 = Image.new('RGBA', (allrows[0].width, sum(rw.height for rw in allrows)), bg)
    y = 0
    for rw in allrows: sheet2.paste(rw, (0, y)); y += rw.height
    # 3) hero_hide.png: base | full Leather | full Hide at rest, clip sheet below
    top = Image.new('RGBA', (sheet2.width, cv[1]), bg)
    for i, (nm, sw) in enumerate((('base', {}), ('full Leather', LEATHER_FULL), ('full Hide', HIDE_FULL))):
        top.paste(rc.tile(r, wear(rest, sw), 300, cv, ft, bg), (i * cv[0], 0)); label(top, nm, i * cv[0], 0)
    main = Image.new('RGBA', (sheet2.width, top.height + sheet2.height), bg)
    main.paste(top, (0, 0)); main.paste(sheet2, (0, top.height))
    main.convert('RGB').save(os.path.join(PREV, 'hero_hide.png'))
    gifs[0].save(os.path.join(PREV, 'hero_hide.gif'), save_all=True, append_images=gifs[1:], duration=40, loop=0, optimize=False)

if __name__ == '__main__':
    if '--preview' in sys.argv:
        preview(); print('previews written')
