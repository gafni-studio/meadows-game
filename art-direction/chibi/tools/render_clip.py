#!/usr/bin/env python3
"""Preview renderer for Meadows rig clips (rigs/<id>/ + animations/<id>.json).

Mirrors src/anim/rig.ts solve()/drawOrder() and src/anim/clip.ts sample() so a
clip can be checked as a contact sheet or GIF without the game. Spring bones
are left at rest.

  python3 art-direction/chibi/tools/render_clip.py <rig> <clip>... [--file CLIPS.json] [--h 160] [--out DIR]
"""
import json, math, os, argparse
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
EASE = {'linear': lambda u: u, 'easeIn': lambda u: u*u, 'easeOut': lambda u: 1-(1-u)**2,
        'easeInOut': lambda u: 2*u*u if u < .5 else 1-(-2*u+2)**2/2, 'hold': lambda u: 0}

def cr(p0, p1, p2, p3, u):
    return .5*(2*p1+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u)

def length(c):
    n = len(c['keys']); return sum(k['ms'] for i, k in enumerate(c['keys']) if c['loop'] or i < n-1)

def sample(c, t):
    ks = c['keys']; n = len(ks)
    if n == 1: return ks[0]['pose']
    L = length(c)
    if L <= 0: return ks[0]['pose']
    t = (t % L) if c['loop'] else min(max(t, 0), L)
    starts = []; s = 0
    for k in ks: starts.append(s); s += k['ms']
    i = n-1
    while i > 0 and starts[i] > t: i -= 1
    if not c['loop'] and i == n-1: return ks[-1]['pose']
    at = lambda j: ks[(j+n) % n] if c['loop'] else ks[min(max(j, 0), n-1)]
    k1, k2, k0, k3 = at(i), at(i+1), at(i-1), at(i+2)
    u = min(1, (t-starts[i])/k1['ms']) if k1['ms'] > 0 else 1
    def mix(g):
        if k1['ease'] == 'smooth': return cr(g(k0['pose']), g(k1['pose']), g(k2['pose']), g(k3['pose']), u)
        return g(k1['pose'])+(g(k2['pose'])-g(k1['pose']))*EASE[k1['ease']](u)
    bones = set(); moves = set()
    for k in (k0, k1, k2, k3):
        bones |= set(k['pose']['a']); moves |= set(k['pose'].get('x', {}))
    out = {'a': {b: mix(lambda p, b=b: p['a'].get(b, 0)) for b in bones}}
    if moves:
        out['x'] = {b: [mix(lambda p, b=b: p.get('x', {}).get(b, [0, 0])[0]), mix(lambda p, b=b: p.get('x', {}).get(b, [0, 0])[1])] for b in moves}
    for f in ('order', 'swap'):
        if f in k1['pose']: out[f] = k1['pose'][f]
    return out

def order_bones(rig):
    out = []
    def visit(n):
        if n in out: return
        p = rig['bones'][n].get('parent')
        if p: visit(p)
        out.append(n)
    for n in rig['bones']: visit(n)
    return out

def solve(rig, pose):
    w = {}
    for n in order_bones(rig):
        b = rig['bones'][n]; ang = math.radians(pose['a'].get(n, 0)); off = pose.get('x', {}).get(n, [0, 0])
        if not b.get('parent'): w[n] = (off[0], off[1], ang); continue
        pb = rig['bones'][b['parent']]; px, py_, pr = w[b['parent']]
        lx = b['at'][0]-pb['at'][0]+off[0]; ly = b['at'][1]-pb['at'][1]+off[1]
        c, s = math.cos(pr), math.sin(pr)
        w[n] = (px+lx*c-ly*s, py_+lx*s+ly*c, pr+ang)
    return w

def draw_order(rig, pose):
    names = [p['name'] for p in rig['parts']]
    o = pose.get('order')
    if o:
        known = [n for i, n in enumerate(o) if n in names and o.index(n) == i]
        for n in names:
            if n in known: continue
            before = next((m for m in reversed(names[:names.index(n)]) if m in known), None)
            known.insert(known.index(before)+1 if before else 0, n)
        return known
    return names

class Rig:
    def __init__(self, rid, clips_file=None):
        d = os.path.join(ROOT, 'rigs', rid)
        self.rig = json.load(open(os.path.join(d, 'rig.json')))
        self.atlas = Image.open(os.path.join(d, 'atlas.png')).convert('RGBA')
        self.frames = json.load(open(os.path.join(d, 'atlas.json')))['frames']
        cf = clips_file or os.path.join(ROOT, 'animations', rid+'.json')
        self.clips = json.load(open(cf))['clips'] if os.path.exists(cf) else {}
        self.cache = {}
    def img(self, name):
        if name not in self.cache:
            f = self.frames[name]['frame']
            self.cache[name] = self.atlas.crop((f['x'], f['y'], f['x']+f['w'], f['y']+f['h']))
        return self.cache[name]
    def render(self, pose, h=160, ss=2, canvas=(360, 300), feet=(120, 250)):
        """Root at feet on a transparent canvas, the rig scaled to h px tall."""
        s = h/self.rig['height']*ss
        W, H = canvas[0]*ss, canvas[1]*ss
        out = Image.new('RGBA', (W, H))
        w = solve(self.rig, pose)
        bones = {p['name']: p['bone'] for p in self.rig['parts']}
        for name in draw_order(self.rig, pose):
            fr = pose.get('swap', {}).get(name, name)
            if fr not in self.frames: fr = name
            im = self.img(fr)
            if im.width <= 2: continue
            pv = self.frames[fr]['pivot']
            x, y, r = w[bones[name]]
            sw, sh = max(1, round(im.width*s)), max(1, round(im.height*s))
            im2 = im.resize((sw, sh), Image.LANCZOS)
            pvx, pvy = pv['x']*sw, pv['y']*sh
            R = int(math.hypot(max(pvx, sw-pvx), max(pvy, sh-pvy)))+2
            pad = Image.new('RGBA', (2*R, 2*R))
            pad.paste(im2, (int(round(R-pvx)), int(round(R-pvy))))
            rot = pad.rotate(-math.degrees(r), resample=Image.BICUBIC)
            cx, cy = feet[0]*ss+x*s, feet[1]*ss+y*s
            out.alpha_composite(rot, (int(round(cx-R)), int(round(cy-R))))
        return out.resize(canvas, Image.LANCZOS)

def tile(r, pose, h, canvas, feet, bg):
    im = Image.new('RGBA', canvas, bg)
    ImageDraw.Draw(im).line([(0, feet[1]), (canvas[0], feet[1])], fill=(120, 150, 100, 255), width=1)
    im.alpha_composite(r.render(pose, h=h, canvas=canvas, feet=feet))
    return im

def contact(r, clip, h=160, n=None, bg=(206, 228, 190, 255), canvas=(300, 260), feet=(130, 230)):
    c = r.clips[clip]; L = length(c) or 1
    n = n or min(12, max(len(c['keys'])*2, 6))
    ts = [L*i/n for i in range(n)] if c['loop'] else [L*i/(n-1) for i in range(n)]
    tiles = [tile(r, sample(c, t), h, canvas, feet, bg) for t in ts]
    cols = min(n, 6)
    sheet = Image.new('RGBA', (canvas[0]*cols, canvas[1]*math.ceil(n/cols)), bg)
    for i, im in enumerate(tiles): sheet.paste(im, ((i % cols)*canvas[0], (i//cols)*canvas[1]))
    step = 60
    reps = 2 if c['loop'] else 1
    frames = [tile(r, sample(c, min(t, L) if not c['loop'] else t), h, canvas, feet, bg).convert('RGB')
              for t in range(0, int(L*reps)+step, step)]
    if not c['loop']: frames += [frames[-1]]*10
    return sheet, frames

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('rig'); ap.add_argument('clips', nargs='+')
    ap.add_argument('--file'); ap.add_argument('--h', type=int, default=160); ap.add_argument('--out', default='.')
    ap.add_argument('--canvas', default='300x260'); ap.add_argument('--feet', default='130x230')
    a = ap.parse_args()
    cv = tuple(int(v) for v in a.canvas.split('x')); ft = tuple(int(v) for v in a.feet.split('x'))
    r = Rig(a.rig, a.file); os.makedirs(a.out, exist_ok=True)
    for cl in a.clips:
        sheet, frames = contact(r, cl, h=a.h, canvas=cv, feet=ft)
        sheet.convert('RGB').save(os.path.join(a.out, a.rig+'_'+cl+'.png'))
        frames[0].save(os.path.join(a.out, a.rig+'_'+cl+'.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0)
        print('wrote', a.rig, cl)
