#!/usr/bin/env python3
"""Hero 'smash_v2' (Dec 2026): the smash with its swing smear painted INTO the clip.

The smear is not a separate game effect any more. Two extra pictures of the sword
(sword_smear_a: long and strong, sword_smear_b: short and faint) hold the blade
plus a soft warm streak trailing behind it. They ride the existing 'swaps' of the
sword part, so the streak is welded to the blade and can never drift off it.

smash_v2 = a copy of 'smash' (same poses, same total time, same 'hit' event on the
impact key). Only the downswing (60 ms before impact) is cut in two 30 ms halves:
first half shows smear A, second half smear B, the impact key shows the plain sword.

Only ever ADDS: existing atlas frames, rig parts and clips are never touched.
Run (idempotent):  python3 art-direction/chibi/tools/hero_smash_v2.py [--preview]
"""
import json, math, os, sys, copy
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
RIG = os.path.join(ROOT, 'rigs', 'hero')
CLIPS = os.path.join(ROOT, 'animations', 'hero.json')
sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc  # noqa: E402

CW, CH = 240, 240            # smear frame canvas
PIVOT_PX = (206, 198)         # where the sword's own pivot (30,182) lands: offset (176,16)
OFF = (PIVOT_PX[0] - 30, PIVOT_PX[1] - 182)
SS = 3

def smear(theta_max, peak, r_out=190, r_in0=72, seed=1):
    """Warm crescent that trails the blade (blade points up from the pivot; the swing goes clockwise,
    so the trail lies on the left, curving back). Returns an RGBA float image (premult-safe colours)."""
    W, H = CW*SS, CH*SS
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float64)
    dx = xs/SS - PIVOT_PX[0]; dy = ys/SS - PIVOT_PX[1]
    r = np.hypot(dx, dy)
    th = np.degrees(np.arctan2(-dx, -dy))        # 0 = straight up along the blade, + = counter-clockwise (behind)
    t = th/theta_max
    inside = (t > 0) & (t < 1)
    tc = np.clip(t, 0, 1)
    rin = r_in0 + (r_out - 34 - r_in0)*tc**0.85     # inner edge moves out -> tapered tail
    rout = r_out + 6 - 14*tc
    soft = 7.0 + 10*tc
    edge = np.clip((r - rin)/soft, 0, 1)*np.clip((rout - r)/soft, 0, 1)
    edge = edge*edge*(3 - 2*edge)
    # strong right behind the blade, thinning to nothing at the tail; fast start so no hard cut at the blade
    along = np.clip(th/2.0, 0, 1)*(1 - tc)**0.85
    # brush strands: smooth noise across the radius (strands run along the arc)
    rng = np.random.default_rng(seed)
    n = rng.random(64); n = np.convolve(np.r_[n, n[:3]], np.ones(4)/4, 'same')[:64]
    ridx = np.clip((r/3.2).astype(int), 0, 63)
    strands = 0.88 + 0.16*(n[ridx] - n.mean())/(n.std()+1e-6)
    strands = np.clip(strands, 0.7, 1.1)
    # a little more weight toward the blade tip (that part moves fastest)
    radial = 0.6 + 0.4*np.clip((r - 70)/120, 0, 1)
    a = peak*edge*along*strands*radial*inside
    a = np.clip(a, 0, 1)
    # colour: cream near the blade -> amber -> warm orange at tail / outer rim
    k1 = np.clip(tc*1.3, 0, 1)
    k2 = np.clip((r - r_in0)/(r_out - r_in0), 0, 1)
    c0 = np.array([255, 238, 160.]); c1 = np.array([255, 196, 72.]); c2 = np.array([240, 138, 42.])
    mix = np.clip(0.55*k1 + 0.45*k2**1.5, 0, 1)[..., None]
    col = np.where(mix < .5, c0 + (c1 - c0)*(mix/.5), c1 + (c2 - c1)*((mix - .5)/.5))
    rgba = np.dstack([col, a*255])
    im = Image.fromarray(rgba.astype(np.uint8), 'RGBA')
    im = im.filter(ImageFilter.GaussianBlur(SS*1.2))
    # blur only softens alpha; keep the colour field defined everywhere (no grey fringe)
    arr = np.array(im).astype(np.float64); arr[..., :3] = np.clip(col, 0, 255)
    im = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    return im.resize((CW, CH), Image.LANCZOS)

def build_frames():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    sword = atlas.crop((0, 0, 64, 219))
    out = {}
    for name, (tm, pk, sd) in {'sword_smear_a': (70, 0.85, 3), 'sword_smear_b': (46, 0.7, 5)}.items():
        base = smear(tm, pk, seed=sd)
        base.alpha_composite(sword, OFF)       # blade on top of its own smear
        out[name] = base
    return out

def pack():
    atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
    af = json.load(open(os.path.join(RIG, 'atlas.json')))
    frames = build_frames()
    need_h = 512 + CH + 16
    AH = 1024 if need_h > 768 else 768
    if atlas.height < AH:
        big = Image.new('RGBA', (atlas.width, AH)); big.paste(atlas, (0, 0)); atlas = big
    slots = {'sword_smear_a': (0, 520), 'sword_smear_b': (256, 520)}
    for name, im in frames.items():
        x, y = slots[name]
        atlas.paste(Image.new('RGBA', (CW, CH)), (x, y))
        atlas.alpha_composite(im, (x, y))
        af['frames'][name] = {'frame': {'x': x, 'y': y, 'w': CW, 'h': CH}, 'rotated': False, 'trimmed': False,
                              'spriteSourceSize': {'x': 0, 'y': 0, 'w': CW, 'h': CH}, 'sourceSize': {'w': CW, 'h': CH},
                              'pivot': {'x': round(PIVOT_PX[0]/CW, 4), 'y': round(PIVOT_PX[1]/CH, 4)}}
    af['meta']['size'] = {'w': atlas.width, 'h': atlas.height}
    atlas.save(os.path.join(RIG, 'atlas.png'))
    json.dump(af, open(os.path.join(RIG, 'atlas.json'), 'w'), indent=1)
    rig = json.load(open(os.path.join(RIG, 'rig.json')))
    rig.setdefault('swaps', {})['sword'] = ['sword_smear_a', 'sword_smear_b']
    json.dump(rig, open(os.path.join(RIG, 'rig.json'), 'w'), indent=1)
    return atlas

def make_clip():
    f = json.load(open(CLIPS))
    src = f['clips']['smash']
    ks = copy.deepcopy(src['keys'])
    # keys: 0 90ms, 1 80ms, 2 60ms (downswing), 3 120ms event hit (impact) ...
    i = next(j for j, k in enumerate(ks) if k.get('event') == 'hit') - 1
    assert ks[i]['ms'] == 60, ks[i]['ms']
    a_pose, b_pose, hit_pose = ks[i]['pose'], None, ks[i+1]['pose']
    # pose half way along the original ease-out (u = .5 -> .75 of the way)
    c1 = {'loop': False, 'keys': [{'ms': 60, 'ease': 'easeOut', 'pose': a_pose}, {'ms': 1, 'ease': 'linear', 'pose': hit_pose}]}
    mid = copy.deepcopy(rc.sample(c1, 30))
    mid['order'] = a_pose['order']
    a1 = copy.deepcopy(a_pose); a1['swap'] = {'sword': 'sword_smear_a'}
    b1 = mid; b1['swap'] = {'sword': 'sword_smear_b'}
    ks[i:i+1] = [{'ms': 30, 'ease': 'linear', 'pose': a1}, {'ms': 30, 'ease': 'linear', 'pose': b1}]
    f['clips']['smash_v2'] = {'loop': False, 'keys': ks}
    json.dump(f, open(CLIPS, 'w'), indent=1); open(CLIPS, 'a').write('\n')
    return f['clips']['smash_v2']

if __name__ == '__main__':
    pack(); c = make_clip()
    t = 0
    for k in c['keys']:
        print(t, 'ms', k['ease'], k.get('event', ''), k['pose'].get('swap', ''))
        t += k['ms']
