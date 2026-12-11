#!/usr/bin/env python3
"""Hero basic motion v2 (Dec 2026): calm, simple idle / walk / climb clips that replace the glitchy ones.

Adds NEW clips only (existing clips, rigs and atlases are never touched):
  animations/hero.json        idle_v2, walk_v2
  animations/hero_climb.json  climb_ladder_v2, climb_ladder_still_v2, climb_rope_v2, climb_rope_still_v2

How the hero clips are built: every key is solved with 2-bone IK (same maths as src/anim/rig.ts solveIk) so the
feet sit exactly on the ground:
  idle_v2  1440 ms  slow breath (hips sink 2 rig px, chest and head sway a hair), both feet pinned, sword steady.
  walk_v2   704 ms  classic contact / down / passing / up cycle, 16 keys. The planted foot moves back at the
           ground speed (tuned for 111 screen px/s at HERO_HEIGHT 160, i.e. the v0.5.0 move speed, clip speed 1),
           so it never slides; the swing foot lifts in a soft arc. Arms swing opposite the legs; the sword arm swings
           less and the sword counter-rotates so the blade stays calm.
Climb clips reuse the existing back-view drawings, held per key, with a small smooth body rise per reach.

Run (idempotent):  python3 art-direction/chibi/tools/hero_basic_v2.py [--preview]
"""
import json, math, os, sys, copy
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc  # noqa: E402
ROOT = rc.ROOT
PREV = os.path.join(ROOT, 'art-direction', 'chibi', 'previews')
HERO_H = 160.0
SPEED = 111.0                     # screen px/s the walk is tuned for (v0.5.0: 148 x 0.75)

R = rc.Rig('hero')
RIG = R.rig
SCALE = HERO_H / RIG['height']    # screen px per rig px
V_RIG = SPEED / SCALE             # rig px / s
ORDER = ["forearm_b", "upperarm_b", "scarf_tail", "shin_b", "thigh_b", "shin_f", "thigh_f", "vest", "sword",
         "forearm_f", "upperarm_f", "scarf", "head"]
CHAINS = {c['upper']: c for c in RIG['ik']}
D2R = math.pi / 180

def unwrap(d, near):
    while d - near > 180: d -= 360
    while d - near < -180: d += 360
    return d

def solve_ik(pose, upper, target):
    ch = CHAINS[upper]; up = RIG['bones'][ch['upper']]; lo = RIG['bones'][ch['lower']]; tip = lo['tip']
    L1 = math.hypot(lo['at'][0]-up['at'][0], lo['at'][1]-up['at'][1]); L2 = math.hypot(tip[0]-lo['at'][0], tip[1]-lo['at'][1])
    w = rc.solve(RIG, pose); Jx, Jy, _ = w[ch['upper']]
    d = min(max(math.hypot(target[0]-Jx, target[1]-Jy), abs(L1-L2)+.01), L1+L2-.01)
    phi = math.atan2(target[1]-Jy, target[0]-Jx)
    A = math.acos(min(1, max(-1, (L1*L1+d*d-L2*L2)/(2*L1*d))))
    parentR = w[up['parent']][2] if up.get('parent') else 0
    restUp = math.atan2(lo['at'][1]-up['at'][1], lo['at'][0]-up['at'][0])
    restLo = math.atan2(tip[1]-lo['at'][1], tip[0]-lo['at'][0])
    side = ch['bend']
    t1 = phi - side*A
    kx, ky = Jx+L1*math.cos(t1), Jy+L1*math.sin(t1)
    t2 = math.atan2(target[1]-ky, target[0]-kx)
    pose['a'][ch['upper']] = unwrap((t1-restUp-parentR)/D2R, pose['a'].get(ch['upper'], 0))
    pose['a'][ch['lower']] = unwrap((t2-restLo-(t1-restUp))/D2R, pose['a'].get(ch['lower'], 0))
    return d >= L1+L2-.02          # True = leg fully stretched (clamped)

def carry(w, bone, pt):
    x, y, r = w[bone]; b = RIG['bones'][bone]['at']
    dx, dy = pt[0]-b[0], pt[1]-b[1]
    return x+dx*math.cos(r)-dy*math.sin(r), y+dx*math.sin(r)+dy*math.cos(r)

def sole_points(part):
    """Lowest opaque pixel per column of the shin picture, in rig px at rest."""
    a = np.array(R.img(part)); f = R.frames[part]; h, wd = a.shape[:2]
    pvx, pvy = f['pivot']['x']*wd, f['pivot']['y']*h
    bone = RIG['bones'][[p['bone'] for p in RIG['parts'] if p['name'] == part][0]]['at']
    pts = []
    for x in range(0, wd, 2):
        ys = np.nonzero(a[:, x, 3] > 128)[0]
        if len(ys) and ys.max() > h*0.7: pts.append((bone[0]+x-pvx, bone[1]+ys.max()-pvy))
    return pts
SOLE = {'hip_f': ('knee_f', sole_points('shin_f')), 'hip_b': ('knee_b', sole_points('shin_b'))}

def ankle(w, hip):
    lo = CHAINS[hip]['lower']; return w[lo][0], w[lo][1]    # knee tip == shin bone origin? no: use tip
def ankle_tip(w, hip):
    lo = CHAINS[hip]['lower']; return carry(w, lo, RIG['bones'][lo]['tip'])

def sole_low(w, hip):
    bone, pts = SOLE[hip]
    ws = [carry(w, bone, p) for p in pts]
    i = max(range(len(ws)), key=lambda j: ws[j][1]); return ws[i]

def place_foot(pose, hip, x, ground_y):
    """Ankle at x, lowered/raised until the lowest sole point sits at ground_y."""
    w = rc.solve(RIG, pose); ax, ay = ankle_tip(w, hip)
    ty = ay
    for _ in range(6):
        solve_ik(pose, hip, (x, ty)); w = rc.solve(RIG, pose)
        low = sole_low(w, hip)[1]; ty += ground_y - low
    return solve_ik(pose, hip, (x, ty))

REST = {'a': {}}
W0 = rc.solve(RIG, REST)
REST_SOLE = max(sole_low(W0, 'hip_f')[1], sole_low(W0, 'hip_b')[1])
# the shipped clips (idle_1, slash, smash, jump...) all plant the soles ~10-14 rig px below the root, so v2 matches
# that (no pop up/down when idle hands over to an attack)
GROUND = 10.0

def key(ms, pose, ease='smooth'):
    p = copy.deepcopy(pose); p['order'] = ORDER
    p['a'] = {k: round(v, 2) for k, v in p['a'].items()}
    if 'x' in p: p['x'] = {k: [round(v[0], 2), round(v[1], 2)] for k, v in p['x'].items()}
    return {'ms': ms, 'ease': ease, 'pose': p}

# ---------------- idle ----------------
IDLE_BASE = {'a': {'head': -2.0, 'torso': 0.5, 'shoulder_f': 2.0, 'elbow_f': -16.0, 'sword': 138.0,
                   'shoulder_b': -18.0, 'elbow_b': 22.0}, 'x': {'hips': [-4.6, 20.0]}}
def idle_feet():
    p = copy.deepcopy(IDLE_BASE)
    w = rc.solve(RIG, p)
    hf = w['hip_f'][0]; hb = w['hip_b'][0]
    return {'hip_f': hf+6, 'hip_b': hb-10}   # a relaxed stance: front foot a touch forward, back foot a touch back

def make_idle(n=8, T=1440):
    feet = idle_feet(); keys = []
    for i in range(n):
        ph = 2*math.pi*i/n; b = (1-math.cos(ph))/2          # 0 at start, 1 at mid (breath in = chest up)
        p = copy.deepcopy(IDLE_BASE)
        p['x']['hips'][1] += 2.0*(1-b) - 1.0                  # hips sink a hair on the out-breath
        p['a']['torso'] += -0.8*b
        p['a']['head'] += 0.5*b - 0.3*math.sin(ph)            # a touch of lag
        p['a']['shoulder_b'] += 1.6*b
        p['a']['elbow_b'] += -1.2*b
        p['a']['shoulder_f'] += 1.0*b
        p['a']['sword'] -= 1.0*b                               # cancels the arm so the blade stays put
        for hip, x in feet.items(): place_foot(p, hip, x, GROUND)
        keys.append(key(T//n, p))
    return {'loop': True, 'keys': keys}

# ---------------- walk ----------------
def make_walk(n=16, T=704, lift=15.0, drop=24.0, bob=3.0):
    S = V_RIG*T/1000/2                       # stride: distance the body travels in half a cycle
    w0 = rc.solve(RIG, {'a': {}})
    keys = []; stretched = 0
    for i in range(n):
        t = i/n
        p = {'a': {'torso': 3.0, 'head': -2.5}, 'x': {'hips': [-2.0, 0]}}
        # hips: lowest at contact (t=0, .5), highest at passing (.25, .75)
        p['x']['hips'][1] = drop + bob*math.cos(4*math.pi*t)
        p['a']['torso'] += 0.6*math.cos(4*math.pi*t)
        p['a']['head'] += -0.6*math.cos(4*math.pi*(t-0.04))
        p['a']['hips'] = 0.0
        sw = math.sin(2*math.pi*t)            # +1 quarter cycle: front leg (f) forward
        p['a']['shoulder_b'] = -18 + 16*math.cos(2*math.pi*t)      # back arm forward when the front leg is back
        p['a']['elbow_b'] = 22 + 8*max(0, math.cos(2*math.pi*t))
        p['a']['shoulder_f'] = 2 - 9*math.cos(2*math.pi*t)
        p['a']['elbow_f'] = -16 - 4*max(0, -math.cos(2*math.pi*t))
        p['a']['sword'] = 123 - (p['a']['shoulder_f']-2)*0.8 - (p['a']['elbow_f']+16)*0.8
        for hip, ph0 in (('hip_f', 0.0), ('hip_b', 0.5)):
            u = (t + ph0) % 1                  # u in [0,.5): stance (front at u=0 -> back at .5); [.5,1): swing
            cx = w0[hip][0] - 3
            if u < .5:
                x = cx + S/2 - S*(u/.5); g = GROUND
            else:
                s = (u-.5)/.5; sm = s*s*(3-2*s)
                x = cx - S/2 + 2*S*sm - S*s
                g = GROUND - lift*math.sin(math.pi*s)**1.3
            stretched += place_foot(p, hip, x, g)
        keys.append(key(T//n, p))
    return {'loop': True, 'keys': keys}, S, stretched

# ---------------- climb ----------------
def climb_clips():
    K = lambda ms, frame, dy=0.0, dx=0.0, a=0.0, ease='smooth': {'ms': ms, 'ease': ease, 'pose': {
        'a': ({'body': a} if a else {}), 'x': {'body': [round(dx, 2), round(dy, 2)]}, **({'swap': {'body': frame}} if frame else {})}}
    # hair centroids (rel. pivot): ladder_1 -2.7, ladder_3 +4.5 -> pull both toward the middle so the head barely sways
    L1x, L3x = 1.8, -2.4
    ladder = {'loop': True, 'keys': [
        K(150, 'body_ladder_1', 0.0, L1x),  K(150, 'body_ladder_1', -5.0, L1x),     # reach + pull up
        K(150, 'body_ladder_3', -1.0, L3x), K(150, 'body_ladder_3', -6.0, L3x)]}
    ladder_still = {'loop': True, 'keys': [K(800, 'body_ladder_1', 0.0, L1x), K(800, 'body_ladder_1', -1.5, L1x)]}
    # rope: tucked (rope_1) hands sit 9 px higher than stretched (rope_2) -> lower rope_1 so the grip stays put
    rope = {'loop': True, 'keys': [
        K(170, 'body_rope_2', 0.0), K(170, 'body_rope_2', -4.0),       # hang, then pull up
        K(170, 'body_rope_1', 5.0), K(170, 'body_rope_1', 2.0)]}          # knees up, legs push
    rope_still = {'loop': True, 'keys': [K(800, 'body_rope_2', 0.0), K(800, 'body_rope_2', -1.5)]}
    return {'climb_ladder_v2': ladder, 'climb_ladder_still_v2': ladder_still, 'climb_rope_v2': rope, 'climb_rope_still_v2': rope_still}

def save(path, new):
    f = json.load(open(path)); f['clips'].update(new)
    json.dump(f, open(path, 'w'), indent=1); open(path, 'a').write('\n')

# ---------------- checks ----------------
def foot_drift(clip, step=8, v=None):
    v = V_RIG if v is None else v
    """Max horizontal drift (screen px) of a planted foot against the moving ground, and max vertical error."""
    L = rc.length(clip); worst = 0; vmax = 0
    for hip in ('hip_f', 'hip_b'):
        seg = []
        for t in range(0, L, step):
            w = rc.solve(RIG, rc.sample(clip, t)); x, y = ankle_tip(w, hip); low = sole_low(w, hip)[1]
            if abs(low - GROUND) < 1.5: seg.append((t, x + v*t/1000))
            else:
                if len(seg) > 3: worst = max(worst, max(s[1] for s in seg) - min(s[1] for s in seg))
                seg = []
            vmax = max(vmax, low - GROUND)
        if len(seg) > 3: worst = max(worst, max(s[1] for s in seg) - min(s[1] for s in seg))
    return worst*SCALE, vmax*SCALE

def jitter(rig, clip, part_bone, step=10):
    """Largest frame-to-frame jump of a bone (screen px) vs. its neighbours' average: catches pops."""
    L = rc.length(clip); pts = []
    for t in range(0, 2*L, step):
        w = rc.solve(rig, rc.sample(clip, t)); pts.append(w[part_bone][:2])
    pts = np.array(pts); acc = np.abs(pts[2:] - 2*pts[1:-1] + pts[:-2]).max()
    return acc * (HERO_H/rig['height'])

OUTFITS = {
    'base': {},
    **{s: {'head': f'head_{s}_cap', 'vest': f'vest_{s}_{"tunic" if s == "cloth" else "vest"}', 'thigh_f': f'thigh_f_{s}_pants',
           'thigh_b': f'thigh_b_{s}_pants', 'shin_f': f'shin_f_{s}_pants_{"shoes" if s == "cloth" else "boots"}',
           'shin_b': f'shin_b_{s}_pants_{"shoes" if s == "cloth" else "boots"}',
           'forearm_f': f'forearm_f_{s}_gloves', 'forearm_b': f'forearm_b_{s}_gloves'} for s in ('leather', 'hide', 'cloth', 'linen', 'trail')},
}

def with_swap(pose, sw):
    p = dict(pose); p['swap'] = {**sw, **pose.get('swap', {})}; return p

def tile(rig, pose, h, canvas, feet, bg=(206, 228, 190, 255), ticks=None):
    im = Image.new('RGBA', canvas, bg); d = ImageDraw.Draw(im)
    d.line([(0, feet[1]), (canvas[0], feet[1])], fill=(110, 140, 90, 255), width=2)
    if ticks is not None:
        for k in range(-2, canvas[0]//40+3):
            x = (k*40 - ticks) % (canvas[0]+80) - 40
            d.line([(x, feet[1]), (x, feet[1]+8)], fill=(90, 120, 70, 255), width=2)
    im.alpha_composite(rig.render(pose, h=h, canvas=canvas, feet=feet))
    return im

def preview():
    os.makedirs(PREV, exist_ok=True)
    C = rc.Rig('hero_climb')
    hero_old, hero_new = rc.Rig('hero'), rc.Rig('hero')
    H = 200; cv = (260, 250); ft = (120, 232); ccv = (260, 250); cft = (130, 236)
    rows = [('idle', hero_old, 'idle_1', hero_new, 'idle_v2', cv, ft, None, None),
            ('walk', hero_old, 'walk', hero_new, 'walk_v2', cv, ft, 148.0, SPEED),
            ('ladder', C, 'climb_ladder', C, 'climb_ladder_v2', ccv, cft, None, None),
            ('rope', C, 'climb_rope', C, 'climb_rope_v2', ccv, cft, None, None)]
    # contact sheet: new clips, 8 evenly spaced frames each (+ walk_v2 in the 5 outfits)
    sheet_rows = []
    def strip(rig, clip, n, canvas, feet, sw=None, label=''):
        c = rig.clips[clip]; L = rc.length(c)
        ims = [tile(rig, with_swap(rc.sample(c, L*i/n), sw or {}), H, canvas, feet) for i in range(n)]
        s = Image.new('RGBA', (canvas[0]*n, canvas[1]+18), (240, 236, 220, 255))
        for i, im in enumerate(ims): s.paste(im, (i*canvas[0], 18))
        ImageDraw.Draw(s).text((6, 3), f'{label or clip}  ({L} ms)', fill=(60, 40, 20, 255))
        return s
    sheet_rows.append(strip(hero_new, 'idle_v2', 8, cv, ft))
    sheet_rows.append(strip(hero_new, 'walk_v2', 8, cv, ft))
    for nm in ('leather', 'hide', 'cloth', 'linen', 'trail'):
        sheet_rows.append(strip(hero_new, 'walk_v2', 8, cv, ft, OUTFITS[nm], f'walk_v2 + full {nm}'))
    for cl in ('climb_ladder_v2', 'climb_ladder_still_v2', 'climb_rope_v2', 'climb_rope_still_v2'):
        sheet_rows.append(strip(C, cl, 8, ccv, cft))
    W = max(r.width for r in sheet_rows); Ht = sum(r.height for r in sheet_rows)
    sheet = Image.new('RGBA', (W, Ht), (240, 236, 220, 255)); y = 0
    for r in sheet_rows: sheet.paste(r, (0, y)); y += r.height
    sheet.convert('RGB').save(os.path.join(PREV, 'hero_basic_v2.png'))
    # gif: old | new per row, 40 ms steps, ground ticks scroll at the move speed for the walk row
    frames = []
    total = 2400
    for t in range(0, total, 40):
        g = Image.new('RGBA', (cv[0]*2 + 90, sum(r[5][1] for r in rows)), (240, 236, 220, 255)); d = ImageDraw.Draw(g); y = 0
        for (nm, ro, co, rn, cn, can, fe, vo, vn) in rows:
            for j, (rg, cl, v) in enumerate(((ro, co, vo), (rn, cn, vn))):
                c = rg.clips[cl]; p = rc.sample(c, t % rc.length(c))
                tk = (v*t/1000*(H/HERO_H)) if v else None
                g.paste(tile(rg, p, H, can, fe, ticks=tk), (90 + j*can[0], y))
            d.text((6, y+can[1]//2), nm, fill=(60, 40, 20, 255))
            y += can[1]
        d.text((90+6, 4), 'OLD', fill=(120, 30, 20, 255)); d.text((90+cv[0]+6, 4), 'NEW (v2)', fill=(20, 90, 30, 255))
        frames.append(g.convert('RGB').quantize(colors=255))
    frames[0].save(os.path.join(PREV, 'hero_basic_v2.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0)

if __name__ == '__main__':
    idle = make_idle(); walk, S, st = make_walk()
    save(os.path.join(ROOT, 'animations', 'hero.json'), {'idle_v2': idle, 'walk_v2': walk})
    save(os.path.join(ROOT, 'animations', 'hero_climb.json'), climb_clips())
    print('ground', round(GROUND, 1), 'stride rig px', round(S, 1), 'stretched keys', st)
    for nm, c, v in (('idle_v2', idle, 0.0), ('walk_v2', walk, None)):
        print(nm, rc.length(c), 'ms; foot drift/lift (screen px)', [round(float(q), 2) for q in foot_drift(c, v=v)],
              'hips/head/hands jitter', [round(float(jitter(RIG, c, b)), 3) for b in ('hips', 'head', 'elbow_f', 'elbow_b')])
    if '--preview' in sys.argv:
        R.clips = json.load(open(os.path.join(ROOT, 'animations', 'hero.json')))['clips']
        preview(); print('previews written')
