#!/usr/bin/env python3
"""Previews for practice_post_v3 (+ hit wobble) and the hero death2 clip. Writes previews/practice_post.png/.gif and
previews/hero_death2.png/.gif.  Run: python3 art-direction/chibi/tools/practice_post_death2_preview.py"""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_art_preview2 as P
ROOT = rc.ROOT
PREV = os.path.join(ROOT, 'art-direction/chibi/previews')
DEC = os.path.join(ROOT, 'art-direction/chibi/env/decor')
TXT = (60, 40, 20, 255)

def town_bg(W, H, ground):
    sky = Image.open(os.path.join(ROOT, 'public/art/town/sky.jpg')).convert('RGBA').resize((1920, 1080))
    bg = sky.crop((0, 1080 - H - 200, W, 1080 - 200)) if W <= 1920 else sky.resize((W, int(W * 1080 / 1920))).crop((0, 0, W, H))
    top = Image.open(os.path.join(ROOT, 'public/art/town/ground_top.png')).convert('RGBA')
    x = 0
    while x < W:
        bg.alpha_composite(top, (x, ground - 14)); x += top.width
    return bg

def hero(r, clip, t, sw, h=160):
    return r.render(P.wear(rc.sample(r.clips[clip], t), sw), h=h, canvas=(260, 220), feet=(130, 200))

def practice():
    names = ['practice_post_v3', 'practice_post_v3_hit1', 'practice_post_v3_hit2', 'practice_post_v3_hit3']
    fr = [Image.open(os.path.join(DEC, n + '.png')).convert('RGBA') for n in names]
    old = Image.open(os.path.join(DEC, 'practice_post.png')).convert('RGBA')
    r = rc.Rig('hero'); LK = dict(P.looks()); st = LK['starter (Bandana)']
    hI = hero(r, 'idle_v2', 0, st)
    W, H, G = 1000, 330, 290
    bg = town_bg(W, H, G)
    d = ImageDraw.Draw(bg)
    bg.alpha_composite(old, (40, G + 16 - old.height)); d.text((40, 8), 'old practice_post', fill=TXT)
    xs = [170, 320, 470, 620]
    for x, im, n in zip(xs, fr, ['v3 idle', 'v3 hit1', 'v3 hit2', 'v3 hit3']):
        bg.alpha_composite(im, (x, G + 16 - im.height)); d.text((x + im.width // 2 - 18, 8), n, fill=TXT)
    bg.alpha_composite(hI, (770, G - 200)); d.text((820, 8), 'hero 160 px', fill=TXT)
    bg.convert('RGB').save(os.path.join(PREV, 'practice_post.png'))
    # gif: hero slashes, post wobbles: idle, hit1 70ms, hit2 90ms, hit3 80ms, idle
    W, H, G = 420, 300, 262
    seq = [(0, 600)] + [(1, 70), (2, 90), (3, 80), (0, 500)]
    seq = seq + [(1, 70), (2, 90), (3, 80), (0, 600)]
    frames, dur = [], []
    sl = r.clips['slash']; Ls = rc.length(sl)
    t_acc = 0
    for idx, ms in seq:
        for k in range(max(1, ms // 35)):
            bg = town_bg(W, H, G)
            bg.alpha_composite(fr[idx], (250 - fr[idx].width // 2, G + 16 - fr[idx].height))
            # hero swings during the first ~300 ms after each idle period
            tt = t_acc
            if 500 <= tt < 500 + Ls: hp = rc.sample(sl, tt - 500)
            elif 1340 <= tt < 1340 + Ls: hp = rc.sample(sl, tt - 1340)
            else: hp = rc.sample(r.clips['idle_v2'], tt)
            him = r.render(P.wear(hp, st), h=160, canvas=(260, 220), feet=(130, 200))
            bg.alpha_composite(him, (60 - 40, G - 200))
            frames.append(bg.convert('RGB')); dur.append(35)
            t_acc += 35
    frames[0].save(os.path.join(PREV, 'practice_post.gif'), save_all=True, append_images=frames[1:], duration=dur, loop=0)

def death2():
    r = rc.Rig('hero'); LK = dict(P.looks())
    looks = [('starter gear', LK['starter (Bandana)']), ('bare', LK['bare'])]
    c = r.clips['death2']; L = rc.length(c)
    old = r.clips['death']; Lo = rc.length(old)
    ts = [0, 150, 300, 420, 530, 640, 750, 870, L]
    cw, ch, ft = 300, 200, (190, 175)
    BG = (206, 228, 190, 255)
    rows = []
    for nm, sw in looks:
        rows.append((f'death2 - {nm}', [P.wear(rc.sample(c, t), sw) for t in ts]))
    rows.append(('old death (for comparison) - starter', [P.wear(rc.sample(old, Lo * i / (len(ts) - 1)), looks[0][1]) for i in range(len(ts))]))
    # final pose across all sets
    sheet = Image.new('RGB', (cw * len(ts), ch * (len(rows) + 1)), BG[:3])
    for j, (nm, poses) in enumerate(rows):
        for i, p in enumerate(poses):
            t = rc.tile(r, p, 170, (cw, ch), ft, BG).convert('RGB')
            if i == 0: ImageDraw.Draw(t).text((6, 4), nm, fill=TXT)
            if j == 0: ImageDraw.Draw(t).text((cw - 60, 4), f'{int(ts[i])} ms', fill=TXT)
            sheet.paste(t, (i * cw, j * ch))
    allsets = list(LK.items())
    y = ch * len(rows)
    w2 = cw * len(ts) // len(allsets)
    for i, (nm, sw) in enumerate(allsets):
        t = rc.tile(r, P.wear(rc.sample(c, L), sw), 170, (w2, ch), (w2 // 2 + 55, 175), BG).convert('RGB')
        ImageDraw.Draw(t).text((6, 4), 'death2 end - ' + nm, fill=TXT)
        sheet.paste(t, (i * w2, y))
    sheet.save(os.path.join(PREV, 'hero_death2.png'))
    # gif: starter | bare, old death then death2, opaque; plus a faded copy of old death to show the in-game 0.3 alpha
    tw, th = 300, 210
    frames = []
    def frame(t_old, t_new):
        row = Image.new('RGB', (tw * 3, th + 24), BG[:3])
        cols = [('old death, starter', P.wear(rc.sample(old, t_old), looks[0][1])),
                ('death2, starter', P.wear(rc.sample(c, t_new), looks[0][1])),
                ('death2, bare', P.wear(rc.sample(c, t_new), looks[1][1]))]
        for i, (nm, p) in enumerate(cols):
            t = rc.tile(r, p, 170, (tw, th), (190, 185), BG).convert('RGB')
            row.paste(t, (i * tw, 24)); ImageDraw.Draw(row).text((i * tw + 6, 5), nm, fill=TXT)
        return row
    steps = 40
    for k in range(steps):
        u = k / (steps - 1)
        frames.append(frame(Lo * u, L * u))
    frames += [frames[-1]] * 25
    frames[0].save(os.path.join(PREV, 'hero_death2.gif'), save_all=True, append_images=frames[1:], duration=40, loop=0)

if __name__ == '__main__':
    practice(); death2(); print('ok')
