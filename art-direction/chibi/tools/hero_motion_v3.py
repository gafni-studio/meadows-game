#!/usr/bin/env python3
"""Hero motion v3 (Dec 2026), from Oded's notes on the v2 previews.

Adds NEW clips and NEW climb drawings only (existing clips and atlas frames are never touched):
  animations/hero.json        run_v2   basic chibi run for outside town, tuned for 111 screen px/s (v0.5.0 move speed)
  rigs/hero_climb/atlas.*     body_ladder_v3_1, body_ladder_v3_2 (hands close, near head width, alternating reach)
                              body_rope_v3_1 (hang), body_rope_v3_2 (pull, elbows out; legs straight, no knee tuck)
  rigs/hero_climb/rig.json    the four new names appended to swaps.body (parts and order untouched)
  animations/hero_climb.json  climb_ladder_v3, climb_ladder_still_v3, climb_rope_v3, climb_rope_still_v3
Also measures the speed at which the OLD walk clip (kept in town) has no foot slide.

run_v2: 16 keys, every foot placed with 2-bone IK. Each foot is planted for 34% of the cycle and moves back at the
ground speed (no slide); both feet are off the ground twice per cycle (flight). Hips are lowest at mid-stance and
highest in flight; torso leans forward; arms pump bent, opposite the legs (far arm wider, sword arm smaller) and the
sword keeps one world angle so the blade stays steady.

Climb drawings: generated in the climb sheet's style (sources in art-direction/chibi/style/hero-climb-v3/), keyed off
magenta, scaled so the hair matches the old frames' hair width and pivoted on the hair like climb_cut.py, so the head
stays put across swaps. Packed into free atlas space below the existing frames (old frames keep their rects).

Run (idempotent):  python3 art-direction/chibi/tools/hero_motion_v3.py [--preview]
"""
import json, math, os, sys, copy
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc  # noqa: E402
import hero_basic_v2 as hb  # noqa: E402  (IK, foot placement, checks; its main is not run)

ROOT = rc.ROOT
PREV = os.path.join(ROOT, 'art-direction', 'chibi', 'previews')
SRC = os.path.join(ROOT, 'art-direction', 'chibi', 'style', 'hero-climb-v3')
CLIMB = os.path.join(ROOT, 'rigs', 'hero_climb')
RIG = hb.RIG
SCALE = hb.SCALE                  # screen px per hero rig px (HERO_HEIGHT 160)
RUN_SPEED = 111.0                 # screen px/s
V_RUN = RUN_SPEED / SCALE
GROUND = hb.GROUND

# ---------------- run ----------------
def arm_target(w, upper, theta_deg, r):
    sx, sy, _ = w[upper]; t = math.radians(theta_deg)
    return sx + r*math.sin(t), sy + r*math.cos(t)

SWORD_WORLD = 58.0                # blade angle held through the run (deg, like the walk carry)

SWING = [  # (s, x offset, lift) along the swing: from push-off behind -> heel kicks up -> knee drives forward -> contact
    (0.00, 0.0, 0.0), (0.22, -22.0, 0.70), (0.50, 4.0, 1.0), (0.74, 24.0, 0.75), (0.90, 16.0, 0.28), (1.00, 0.0, 0.0)]

def make_run(n=16, T=576, duty=0.36, lift=30.0, base=24.0, bob=4.0):
    St = V_RUN*duty*T/1000          # distance a planted foot travels back
    w0 = rc.solve(RIG, {'a': {}}); keys = []; stretched = 0
    for i in range(n):
        t = i/n
        p = {'a': {'torso': 12.0, 'head': -8.0, 'hips': 0.0}, 'x': {'hips': [3.0, 0.0]}}
        # lowest at mid-stance of either foot (t = duty/2, .5 + duty/2), highest in flight
        ph = 4*math.pi*(t - duty/2)
        p['x']['hips'][1] = base + bob*math.cos(ph)
        p['a']['torso'] += 1.2*math.cos(ph)
        p['a']['head'] += -1.0*math.cos(ph - 0.5)
        for hip, ph0 in (('hip_f', 0.0), ('hip_b', 0.5)):
            u = (t + ph0) % 1
            cx = w0[hip][0] + 4
            if u < duty:                                   # planted: contact ahead -> push-off behind
                x = cx + St/2 - St*(u/duty); g = GROUND
            else:                                          # swing: heel kicks up behind, knee drives forward
                s = (u - duty)/(1 - duty); sm = s*s*(3 - 2*s)
                ss = [q[0] for q in SWING]
                x = cx - St/2 + St*sm + float(np.interp(s, ss, [q[1] for q in SWING]))
                g = GROUND - lift*float(np.interp(s, ss, [q[2] for q in SWING]))
            stretched += hb.place_foot(p, hip, x, g)
        # arms: c = +1 when the near leg (f) is forward. far arm forward with the near leg.
        c = math.cos(2*math.pi*t)
        w = rc.solve(RIG, p)
        hb.solve_ik(p, 'shoulder_b', arm_target(w, 'shoulder_b', -8 + 36*c, 63 - 5*c))
        hb.solve_ik(p, 'shoulder_f', arm_target(w, 'shoulder_f', 4 - 16*c, 62))
        w = rc.solve(RIG, p)
        p['a']['sword'] = hb.unwrap(SWORD_WORLD - math.degrees(w['elbow_f'][2]), 60)
        keys.append(hb.key(T//n, p))
    return {'loop': True, 'keys': keys}, St, stretched

# ---------------- old walk: speed with no slide ----------------
def walk_speed_slide(clip, step=5):
    """Ground speed (screen px/s at playback 1) that minimises total sliding of whichever foot is down
    (a foot counts as down while within 3 rig px of the lowest sole), and the slide left per cycle (screen px)."""
    L = rc.length(clip); tr = {h: [] for h in ('hip_f', 'hip_b')}
    for t in range(0, L + step, step):
        w = rc.solve(RIG, rc.sample(clip, t))
        for h in tr: tr[h].append(hb.sole_low(w, h))
    best = None
    for v in np.arange(5, 200, 0.5):                      # screen px/s
        vr = v/SCALE/1000*step; tot = 0
        for h in tr:
            for i in range(len(tr[h]) - 1):
                yl = max(tr['hip_f'][i][1], tr['hip_b'][i][1])
                if tr[h][i][1] > yl - 3: tot += abs(tr[h][i+1][0] - tr[h][i][0] + vr)
        if best is None or tot < best[1]: best = (v, tot)
    return best[0], best[1]*SCALE

def walk_stride(clip, step=5):
    """Classic stride measure: each foot sweeps back over its range once per step; body travels 2 sweeps a cycle."""
    L = rc.length(clip); rngs = []
    for h in ('hip_f', 'hip_b'):
        xs = [hb.sole_low(rc.solve(RIG, rc.sample(clip, t)), h)[0] for t in range(0, L, step)]
        rngs.append(max(xs) - min(xs))
    sweep = float(np.mean(rngs)); return sweep*SCALE, 2*sweep/L*1000*SCALE

def slide_at(clip, v, step=5):
    L = rc.length(clip); tr = {h: [] for h in ('hip_f', 'hip_b')}
    for t in range(0, L + step, step):
        w = rc.solve(RIG, rc.sample(clip, t))
        for h in tr: tr[h].append(hb.sole_low(w, h))
    vr = v/SCALE/1000*step; tot = 0
    for h in tr:
        for i in range(len(tr[h]) - 1):
            yl = max(tr['hip_f'][i][1], tr['hip_b'][i][1])
            if tr[h][i][1] > yl - 3: tot += abs(tr[h][i+1][0] - tr[h][i][0] + vr)
    return tot*SCALE

def walk_speed(clip, step=5):
    """Fit the ground speed (screen px/s at playback 1) that best cancels the support foot's motion."""
    L = rc.length(clip); rows = []
    for t in range(0, L, step):
        w = rc.solve(RIG, rc.sample(clip, t))
        f = {h: hb.sole_low(w, h) for h in ('hip_f', 'hip_b')}
        sup = max(f, key=lambda h: f[h][1]); rows.append((t, sup, f[sup][0]))
    num = den = 0.0; segs = []
    cur = [rows[0]]
    for r in rows[1:]:
        if r[1] == cur[-1][1]: cur.append(r)
        else: segs.append(cur); cur = [r]
    segs.append(cur)
    for s in segs:
        if len(s) < 4: continue
        ts = np.array([q[0] for q in s], float); xs = np.array([q[2] for q in s], float)
        a = np.polyfit(ts, xs, 1)[0]; num += -a*len(s); den += len(s)
    v_rig = num/den*1000                                   # rig px/s
    # drift left over at that speed, per support segment
    drift = max((max(q[2] + v_rig*q[0]/1000 for q in s) - min(q[2] + v_rig*q[0]/1000 for q in s)) for s in segs if len(s) >= 4)
    return v_rig*SCALE, drift*SCALE

# ---------------- climb drawings ----------------
def key_magenta(path, pick=None):
    im = Image.open(path).convert('RGB')
    a = np.array(im).astype(np.float32)
    bgm = (a[:4, :, :].reshape(-1, 3).mean(0) + a[-4:, :, :].reshape(-1, 3).mean(0))/2
    s = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    sbg = min(bgm[0], bgm[2]) - bgm[1]
    al = np.clip((sbg*0.82 - s)/(sbg*0.55), 0, 1)
    fg = al > 0.5
    lab, n = nd.label(fg); sz = nd.sum(fg, lab, range(1, n+1))
    figs = [i + 1 for i in range(n) if sz[i] > 0.2*sz.max()]
    figs.sort(key=lambda i: np.where(lab == i)[1].mean())
    big = figs[{None: 0, 'left': 0, 'right': -1}[pick]] if pick or len(figs) == 1 else max(figs, key=lambda i: sz[i-1])
    keep = nd.binary_dilation(lab == big, iterations=2)
    al = al*keep
    au = np.maximum(al, 1e-3)[..., None]
    rgb = np.clip((a - (1 - au)*bgm)/au, 0, 255)
    # magenta spill on the soft edge: pull it to the outline colour
    edge = (al > 0) & (al < 0.95)
    rgb[edge] = np.minimum(rgb[edge], rgb[edge][:, [1]]*0 + np.array([90, 70, 60]) + (rgb[edge] - [90, 70, 60])*al[edge][:, None])
    out = np.dstack([rgb, al*255]).astype(np.uint8)
    out[al < 0.06] = 0
    ys, xs = np.where(al > 0.06)
    return Image.fromarray(out).crop((xs.min()-2, ys.min()-2, xs.max()+3, ys.max()+3))

def head_h(im):
    """Hair top to scarf top (px): the head size, used to scale new drawings to the old ones."""
    a = np.array(im).astype(int); r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    ys = np.where((al > 200) & (r > 180) & (g > 60) & (g < 140) & (b < 70))[0]
    return float(np.percentile(ys, 1)) - hair_of(im)[1]

def hair_of(im):
    a = np.array(im).astype(np.int32); rgb = a[..., :3]; al = a[..., 3]
    ch = rgb.max(2) - rgb.min(2); lum = rgb.mean(2)
    white = (al > 200) & (lum > 215) & (ch < 22)
    wl, wn = nd.label(white); sizes = nd.sum(white, wl, range(1, wn+1))
    hair = wl == (int(np.argmax(sizes)) + 1)
    ys, xs = np.where(hair)
    return float(xs.mean()), float(ys.min()), float(np.percentile(xs, 98) - np.percentile(xs, 2))

NEW = {   # name: (source file, crop box or None)
    'body_ladder_v3_1': ('ladder_a.jpg', 'left'),
    'body_ladder_v3_2': ('ladder_b.jpg', None),
    'body_rope_v3_1':   ('rope_hang.jpg', None),
    'body_rope_v3_2':   ('rope_pull.jpg', 'right'),
}

def build_climb():
    atlas = Image.open(os.path.join(CLIMB, 'atlas.png')).convert('RGBA')
    meta = json.load(open(os.path.join(CLIMB, 'atlas.json'))); fr = meta['frames']
    rig = json.load(open(os.path.join(CLIMB, 'rig.json')))
    old = ['body_ladder_1', 'body_ladder_3', 'body_rope_1', 'body_rope_2']
    def crop(n):
        f = fr[n]['frame']; return atlas.crop((f['x'], f['y'], f['x']+f['w'], f['y']+f['h']))
    ref_h = 0.94*float(np.mean([head_h(crop(n)) for n in old]))    # new bodies run a bit longer: head 6% smaller
    # pivot sits (0, dy) below the hair top, same for all old frames (climb_cut.py)
    dys = [fr[n]['pivot']['y']*fr[n]['frame']['h'] - hair_of(crop(n))[1] for n in old]
    dy = float(np.median(dys))
    # free shelf under the existing frames (old rects are left exactly where they are)
    used = max(f['frame']['y'] + f['frame']['h'] for k, f in fr.items() if k not in NEW)
    x = 0; y = used + 4; shelf = 0; info = {}
    for name, (src, box) in NEW.items():
        im = key_magenta(os.path.join(SRC, src), box)
        k = ref_h / head_h(im)
        im = im.resize((round(im.width*k), round(im.height*k)), Image.LANCZOS)
        al = im.getchannel('A'); im.putalpha(al.point(lambda v: 0 if v < 10 else v))
        hx, ht, hw = hair_of(im)
        if x + im.width + 2 > atlas.width: x, y, shelf = 0, y + shelf + 2, 0
        assert y + im.height <= atlas.height, 'atlas full'
        atlas.paste(Image.new('RGBA', im.size), (x, y)); atlas.paste(im, (x, y))
        fr[name] = {'frame': {'x': x, 'y': y, 'w': im.width, 'h': im.height}, 'rotated': False, 'trimmed': False,
                    'spriteSourceSize': {'x': 0, 'y': 0, 'w': im.width, 'h': im.height}, 'sourceSize': {'w': im.width, 'h': im.height},
                    'pivot': {'x': round(hx/im.width, 4), 'y': round((ht + dy)/im.height, 4)}}
        info[name] = (round(k, 3), im.size)
        x += im.width + 2; shelf = max(shelf, im.height)
    atlas.save(os.path.join(CLIMB, 'atlas.png'))
    json.dump(meta, open(os.path.join(CLIMB, 'atlas.json'), 'w'), indent=1)
    for n in NEW:
        if n not in rig['swaps']['body']: rig['swaps']['body'].append(n)
    json.dump(rig, open(os.path.join(CLIMB, 'rig.json'), 'w'), indent=1); open(os.path.join(CLIMB, 'rig.json'), 'a').write('\n')
    return info

def hands_top(name):
    """Top of the gloves in rig px above the pivot (to keep the grip still across swaps)."""
    C = rc.Rig('hero_climb'); im = C.img(name); f = C.frames[name]
    a = np.array(im); ys = np.where(a[..., 3].max(1) > 128)[0]
    return f['pivot']['y']*im.height - ys.min()

def climb_clips():
    K = lambda ms, frame, dy=0.0, dx=0.0: {'ms': ms, 'ease': 'smooth', 'pose': {
        'a': {}, 'x': {'body': [round(dx, 2), round(dy, 2)]}, 'swap': {'body': frame}}}
    ladder = {'loop': True, 'keys': [K(180, 'body_ladder_v3_1', 0.0), K(180, 'body_ladder_v3_1', -3.0),
                                     K(180, 'body_ladder_v3_2', 0.0), K(180, 'body_ladder_v3_2', -3.0)]}
    ladder_still = {'loop': True, 'keys': [K(800, 'body_ladder_v3_1', 0.0), K(800, 'body_ladder_v3_1', -1.5)]}
    d = hands_top('body_rope_v3_1') - hands_top('body_rope_v3_2')   # hang hands sit d higher than pull hands
    a = round(min(d*0.3, 6.0), 2)                                    # pull lifts the body part of the way
    rope = {'loop': True, 'keys': [K(200, 'body_rope_v3_1', 0.0), K(200, 'body_rope_v3_1', -1.0),
                                   K(200, 'body_rope_v3_2', -a), K(200, 'body_rope_v3_2', -a + 1.0)]}
    rope_still = {'loop': True, 'keys': [K(800, 'body_rope_v3_1', 0.0), K(800, 'body_rope_v3_1', -1.5)]}
    return {'climb_ladder_v3': ladder, 'climb_ladder_still_v3': ladder_still,
            'climb_rope_v3': rope, 'climb_rope_still_v3': rope_still}, d

# ---------------- previews ----------------
def tile(rig, pose, h, canvas, feet, ticks=None, ground=True):
    im = Image.new('RGBA', canvas, (206, 228, 190, 255)); d = ImageDraw.Draw(im)
    if ground:
        d.line([(0, feet[1]), (canvas[0], feet[1])], fill=(110, 140, 90, 255), width=2)
    if ticks is not None:
        for k in range(-2, canvas[0]//40 + 3):
            x = (k*40 - ticks) % (canvas[0] + 80) - 40
            d.line([(x, feet[1]), (x, feet[1] + 8)], fill=(90, 120, 70, 255), width=2)
    im.alpha_composite(rig.render(pose, h=h, canvas=canvas, feet=feet))
    return im

def preview(town_speed, town_rate):
    H = 200; k = H/160.0
    hero = rc.Rig('hero'); C = rc.Rig('hero_climb')
    cv = (280, 250); ft = (130, 232); ccv = (240, 330); cft = (120, 270)
    rows = [  # label, rig, clip, playback rate, ground speed (screen px/s at H=160)
        ('town walk (old)', hero, 'walk', town_rate, town_speed, cv, ft),
        ('run_v2', hero, 'run_v2', 1.0, RUN_SPEED, cv, ft)]
    pairs = [('ladder', C, 'climb_ladder_v2', C, 'climb_ladder_v3'), ('rope', C, 'climb_rope_v2', C, 'climb_rope_v3')]
    frames = []
    for t in range(0, 2400, 40):
        g = Image.new('RGBA', (110 + cv[0]*2, cv[1] + ccv[1]*2 + 24), (240, 236, 220, 255)); d = ImageDraw.Draw(g)
        for j, (lab, rg, cl, rate, v, can, fe) in enumerate(rows):
            c = rg.clips[cl]; p = rc.sample(c, (t*rate) % rc.length(c))
            g.paste(tile(rg, p, H, can, fe, ticks=v*t/1000*k), (110 + j*can[0], 24))
            d.text((110 + j*can[0] + 6, 6), f'{lab}  {v:.0f} px/s  x{rate:.2f}', fill=(60, 40, 20, 255))
        d.text((6, 24 + cv[1]//2), 'move', fill=(60, 40, 20, 255))
        y = 24 + cv[1]
        for (lab, ro, co, rn, cn) in pairs:
            for j, (rg, cl) in enumerate(((ro, co), (rn, cn))):
                c = rg.clips[cl]; p = rc.sample(c, t % rc.length(c))
                g.paste(tile(rg, p, H, ccv, cft, ground=False), (110 + j*cv[0], y))
            d.text((6, y + ccv[1]//2), f'{lab}\nOLD | NEW', fill=(60, 40, 20, 255))
            y += ccv[1]
        frames.append(g.convert('RGB').quantize(colors=255))
    frames[0].save(os.path.join(PREV, 'hero_motion_v3.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0)
    # contact sheet
    def strip(rig, clip, n, canvas, feet, label, ground=True):
        c = rig.clips[clip]; L = rc.length(c)
        s = Image.new('RGBA', (canvas[0]*n, canvas[1] + 18), (240, 236, 220, 255))
        for i in range(n): s.paste(tile(rig, rc.sample(c, L*i/n), H, canvas, feet, ground=ground), (i*canvas[0], 18))
        ImageDraw.Draw(s).text((6, 3), f'{label}  ({L} ms)', fill=(60, 40, 20, 255)); return s
    sr = [strip(hero, 'run_v2', 8, (220, 250), (100, 232), 'run_v2 (111 px/s)'),
          strip(hero, 'walk', 8, (220, 250), (100, 232), f'walk (old, town: {town_speed:.0f} px/s at x{town_rate:.2f})')]
    for cl in ('climb_ladder_v3', 'climb_ladder_still_v3', 'climb_rope_v3', 'climb_rope_still_v3'):
        sr.append(strip(C, cl, 8, (200, 330), (100, 270), cl, ground=False))
    # the four new drawings next to the old ones, as placed on the rig
    pics = Image.new('RGBA', (200*8, 348), (240, 236, 220, 255)); dd = ImageDraw.Draw(pics)
    for i, n in enumerate(['body_ladder_1', 'body_ladder_3', 'body_ladder_v3_1', 'body_ladder_v3_2',
                           'body_rope_1', 'body_rope_2', 'body_rope_v3_1', 'body_rope_v3_2']):
        pics.paste(tile(C, {'a': {}, 'swap': {'body': n}}, H, (200, 330), (100, 270), ground=False), (i*200, 18))
        dd.text((i*200 + 4, 3), n, fill=(60, 40, 20, 255))
    sr.append(pics)
    W = max(r.width for r in sr); sheet = Image.new('RGBA', (W, sum(r.height for r in sr)), (240, 236, 220, 255)); y = 0
    for r in sr: sheet.paste(r, (0, y)); y += r.height
    sheet.convert('RGB').save(os.path.join(PREV, 'hero_motion_v3.png'))

def save(path, new):
    f = json.load(open(path)); f['clips'].update(new)
    json.dump(f, open(path, 'w'), indent=1); open(path, 'a').write('\n')

TOWN_SPEED = 78.0

if __name__ == '__main__':
    run, St, st = make_run()
    save(os.path.join(ROOT, 'animations', 'hero.json'), {'run_v2': run})
    info = build_climb()
    clips, d = climb_clips()
    save(os.path.join(ROOT, 'animations', 'hero_climb.json'), clips)
    hero = rc.Rig('hero')
    v_fit, dr = walk_speed(hero.clips['walk'])
    v_slide, left = walk_speed_slide(hero.clips['walk'])
    sweep, v_walk = walk_stride(hero.clips['walk'])
    rate = TOWN_SPEED / v_walk
    print('old walk: stride sweep %.1f screen px -> no-slide speed %.1f px/s at x1; min-slide speed %.1f (slide left %.1f px/cycle); support-fit %.1f'
          % (sweep, v_walk, v_slide, left, v_fit))
    for vv in (v_walk, v_slide):
        print('   foot slide per cycle at %.0f px/s: %.1f px' % (vv, slide_at(hero.clips['walk'], vv)))
    print('run_v2', rc.length(run), 'ms; planted travel rig px', round(St, 1), 'stretched keys', st,
          'foot drift/lift (screen px)', [round(float(q), 2) for q in hb.foot_drift(run, v=V_RUN)],
          'jitter hips/head/hands', [round(float(hb.jitter(RIG, run, b)), 3) for b in ('hips', 'head', 'elbow_f', 'elbow_b')])
    print('old walk: no-slide speed at x1 = %.1f screen px/s (left-over drift %.1f px); town %.0f px/s -> playback x%.2f'
          % (v_walk, dr, TOWN_SPEED, rate))
    print('climb drawings', info, 'rope hands gap', round(d, 1))
    if '--preview' in sys.argv:
        preview(TOWN_SPEED, rate); print('previews written')
