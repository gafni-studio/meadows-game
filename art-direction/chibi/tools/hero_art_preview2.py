#!/usr/bin/env python3
"""Previews for the upper-arm sleeves and the bare v2 boxer shorts (Dec 2026), in previews/:
  hero_sets_lineup.png       bare v2, starter, cloth, linen, trail, leather2, hide2, leather, hide -- idle_v2 / walk_v2 / run_v2 / slash rows
  hero_sets_lineup.gif       the same nine looks animated through idle_v2, walk_v2, run_v2, slash
  hero_sleeves.png           each look with its set sleeve, shoulders and arms large (idle + slash)
  hero_bare_v2.png           bare v2 vs bare v1: big idle + idle_v2 / walk_v2 / run_v2 / jump / slash
Run:  python3 art-direction/chibi/tools/hero_art_preview2.py
"""
import json, os, sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_sets_v2 as S
import hero_bare as B, hero_bare_v2 as B2, hero_leather2 as L2, hero_hide2 as H2
from hero_leather import PREV

BG = (206, 228, 190, 255); TXT = (60, 40, 20, 255)
NOSCARF = {'scarf': 'scarf_none', 'scarf_tail': 'scarf_tail_none'}

def sleeves(st):
    return {'upperarm_f': 'upperarm_f_%s_vest' % st, 'upperarm_b': 'upperarm_b_%s_vest' % st}

def looks():
    L = [('bare', dict(B2.BARE_V2)), ('starter (Bandana)', dict({'vest': 'vest_starter_vest_noscarf'}, **sleeves('starter')))]
    for k, vest in (('cloth', 'vest_cloth_tunic_noscarf'), ('linen', 'vest_linen_vest_noscarf'), ('trail', 'vest_trail_vest_noscarf')):
        sw = dict(S.full(k)); sw['vest'] = vest; sw.update(NOSCARF); sw.update(sleeves(k)); L.append((k, sw))
    sw = dict(L2.LEATHER2_FULL); sw.update(sleeves('leather2')); L.append(('leather2', sw))
    sw = dict(H2.HIDE2_FULL); sw.update(sleeves('hide2')); L.append(('hide2', sw))
    for k in ('leather', 'hide'):
        sw = {'head': 'head_%s_cap' % k, 'vest': 'vest_%s_vest_noscarf' % k, 'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k,
              'shin_f': 'shin_f_%s_pants_boots' % k, 'shin_b': 'shin_b_%s_pants_boots' % k, 'forearm_f': 'forearm_f_%s_gloves' % k, 'forearm_b': 'forearm_b_%s_gloves' % k}
        sw.update(NOSCARF); sw.update(sleeves(k)); L.append((k, sw))
    return L

def wear(pose, sw):
    p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p

def label(im, text, x=0, y=0): ImageDraw.Draw(im).text((x + 8, y + 6), text, fill=TXT)

def at(r, clip, f):
    c = r.clips[clip]; Ln = rc.length(c) or 1
    return rc.sample(c, Ln * f)

def main():
    r = rc.Rig('hero'); LK = looks(); n = len(LK)
    # lineup
    cw, chh = 230, 270; ft = (115, 252)
    rows = (('idle_v2', 0), ('walk_v2', .2), ('run_v2', .3), ('slash', .4))
    sheet = Image.new('RGB', (cw * n, chh * len(rows)))
    for j, (cl, f) in enumerate(rows):
        for i, (nm, sw) in enumerate(LK):
            t = rc.tile(r, wear(at(r, cl, f), sw), 250, (cw, chh), ft, BG)
            if j == 0: label(t, nm)
            sheet.paste(t.convert('RGB'), (i * cw, j * chh))
    sheet.save(os.path.join(PREV, 'hero_sets_lineup.png'))
    # lineup gif
    tw, th = 170, 200
    frames = []
    seq = []
    for cl in ('idle_v2', 'walk_v2', 'run_v2', 'slash'):
        Ln = rc.length(r.clips[cl]) or 1
        steps = 16
        for k in range(steps):
            seq.append((cl, Ln * k / steps if r.clips[cl]['loop'] else Ln * k / (steps - 1)))
    for cl, tt in seq:
        row = Image.new('RGB', (tw * n, th + 22), BG[:3])
        for i, (nm, sw) in enumerate(LK):
            t = rc.tile(r, wear(rc.sample(r.clips[cl], tt), sw), 185, (tw, th), (85, 186), BG).convert('RGB')
            ImageDraw.Draw(row).text((i * tw + 6, 4), nm, fill=TXT); row.paste(t, (i * tw, 22))
        ImageDraw.Draw(row).text((n * tw - 70, 4), cl, fill=TXT)
        frames.append(row)
    frames[0].save(os.path.join(PREV, 'hero_sets_lineup.gif'), save_all=True, append_images=frames[1:], duration=60, loop=0)
    # sleeves close-up
    cw2, ch2 = 300, 330
    sh = Image.new('RGB', (cw2 * n, ch2 * 2))
    for j, (cl, f) in enumerate((('idle_v2', 0), ('slash', .45))):
        for i, (nm, sw) in enumerate(LK):
            t = rc.tile(r, wear(at(r, cl, f), sw), 820, (700, 800), (350, 770), BG).convert('RGB').crop((200, 230, 200 + cw2, 230 + ch2))
            if j == 0: label(t, nm)
            sh.paste(t, (i * cw2, j * ch2))
    sh.save(os.path.join(PREV, 'hero_sleeves.png'))
    # bare v2 vs v1
    poses = [('idle_v2', 0), ('walk_v2', .2), ('run_v2', .3), ('jump', .5), ('slash', .4)]
    big = 440
    out = Image.new('RGB', (big + 360 * len(poses), 720), BG[:3])
    for j, (nm, sw) in enumerate((('bare v2 (boxer shorts)', B2.BARE_V2), ('bare v1 (old shorts)', B.BARE_FULL))):
        y0 = j * 360
        if True:
            pass
    # build as two rows of clips plus a big idle at left
    out = Image.new('RGB', (440 + 360 * len(poses), 2 * 400), BG[:3])
    for j, (nm, sw) in enumerate((('bare v2 (boxer shorts)', B2.BARE_V2), ('bare v1 (old shorts)', B.BARE_FULL))):
        b = rc.tile(r, wear(rc.sample(r.clips['idle_v2'], 0), sw), 330, (440, 400), (220, 385), BG).convert('RGB'); label(b, nm)
        out.paste(b, (0, j * 400))
        for i, (cl, f) in enumerate(poses):
            t = rc.tile(r, wear(at(r, cl, f), sw), 330, (360, 400), (180, 385), BG).convert('RGB'); label(t, cl)
            out.paste(t, (440 + i * 360, j * 400))
    out.save(os.path.join(PREV, 'hero_bare_v2.png'))
    print('previews written')

if __name__ == '__main__':
    main()
