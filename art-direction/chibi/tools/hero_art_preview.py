#!/usr/bin/env python3
"""Previews for the Bare look, Leather2 and the Bandana starter (Dec 2026), all in previews/:

  hero_bare.png / hero_bare.gif                bare hero: big idle + idle_v2 / walk_v2 / run_v2 / slash (gif plays all four)
  hero_bare_parts.png                          every bare frame, 4x
  hero_leather2.png / hero_leather2.gif        leather2 full set, big idle + the same four clips
  hero_leather2_items.png                      leather2 piece by piece (cap + pauldron, vest, pants, boots, gloves, full) + blink / hurt
  hero_starter_bandana.png                     starter set with the Bandana (idle / walk / run), piece strip, colour + grey
  hero_bare_mixed.png                          one slot worn, the rest bare: boots only / trousers only for every set
  hero_sets_lineup.png                         bare, starter, cloth, linen, trail, leather2, hide2: idle row, walk_v2 row, run_v2 row, slash row

Run after hero_bare.py, hero_leather2.py (and hero_hide2.py, hero_starter.py already in the atlas):  python3 art-direction/chibi/tools/hero_art_preview.py
"""
import json, os, sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_sets_v2 as S
import hero_bare as B, hero_leather2 as L2, hero_hide2 as H2, hero_starter as ST
from hero_leather import PREV

BG = (206, 228, 190, 255); TXT = (60, 40, 20, 255)
NOSCARF = {'scarf': 'scarf_none', 'scarf_tail': 'scarf_tail_none'}
VEST_NS = {'cloth': 'vest_cloth_tunic_noscarf', 'linen': 'vest_linen_vest_noscarf', 'trail': 'vest_trail_vest_noscarf'}

def looks():
    L = [('bare', dict(B.BARE_FULL)), ('starter (Bandana)', {'vest': 'vest_starter_vest_noscarf'})]
    for k in ('cloth', 'linen', 'trail'):
        sw = dict(S.full(k)); sw['vest'] = VEST_NS[k]; sw.update(NOSCARF); L.append((k, sw))
    L.append(('leather2', dict(L2.LEATHER2_FULL))); L.append(('hide2', dict(H2.HIDE2_FULL)))
    return L

def rig():
    return rc.Rig('hero')

def wear(pose, sw):
    p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p

def label(im, text, x=0, y=0): ImageDraw.Draw(im).text((x + 8, y + 6), text, fill=TXT)

def at(r, clip, f):
    c = r.clips[clip]; Ln = rc.length(c) or 1
    return rc.sample(c, Ln * f)

CLIPS = (('idle_v2', .0), ('walk_v2', .2), ('run_v2', .3), ('slash', .4))

def clip_strip(r, sw, name, h=300, canvas=(300, 340), feet=(150, 320)):
    s = Image.new('RGB', (canvas[0] * len(CLIPS), canvas[1]))
    for i, (cl, f) in enumerate(CLIPS):
        t = rc.tile(r, wear(at(r, cl, f), sw), h, canvas, feet, BG); label(t, name + '  ' + cl); s.paste(t.convert('RGB'), (i * canvas[0], 0))
    return s

def gif(r, sw, path, h=260, canvas=(260, 300), feet=(130, 282)):
    frames = []
    for k in range(30):
        row = Image.new('RGB', (canvas[0] * len(CLIPS), canvas[1]))
        for i, (cl, f) in enumerate(CLIPS):
            c = r.clips[cl]; Ln = rc.length(c) or 1
            t = (k * 45) % Ln if c['loop'] else min(k * 45, Ln)
            row.paste(rc.tile(r, wear(rc.sample(c, t), sw), h, canvas, feet, BG).convert('RGB'), (i * canvas[0], 0))
        frames.append(row)
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=45, loop=0)

def big_plus_strip(r, sw, name, path):
    big = rc.tile(r, wear(rc.sample(r.clips['idle_v2'], 0), sw), 640, (420, 700), (210, 670), BG).convert('RGB')
    strip = clip_strip(r, sw, name, h=330, canvas=(330, 380), feet=(165, 360))
    out = Image.new('RGB', (max(strip.width, 420), 700 + strip.height), (206, 228, 190)); out.paste(big, (0, 0)); out.paste(strip, (0, 700))
    out.save(path)

def mixed(r):
    sets = [('starter', 'boots'), ('leather', 'boots'), ('hide', 'boots'), ('hide2', 'boots'), ('cloth', 'shoes'), ('linen', 'boots'), ('trail', 'boots'), ('leather2', 'boots')]
    pose = rc.sample(r.clips['idle_v2'], 0)
    def mk(sw, label_):
        p = wear(pose, dict(B.BARE_FULL)); p['swap'].update(sw)
        t = rc.tile(r, p, 700, (420, 520), (210, 500), BG).convert('RGB').crop((40, 250, 400, 520)); ImageDraw.Draw(t).text((6, 2), label_, fill=TXT); return t
    s = Image.new('RGB', (360 * 4, 270 * 4))
    for i, (k, bn) in enumerate(sets):
        a = mk({'shin_f': 'shin_f_%s_%s_barelegs' % (k, bn), 'shin_b': 'shin_b_%s_%s_barelegs' % (k, bn)}, k + ': boots only, rest bare')
        pk = {'thigh_f': 'thigh_f', 'thigh_b': 'thigh_b'} if k == 'starter' else {'thigh_f': 'thigh_f_%s_pants' % k, 'thigh_b': 'thigh_b_%s_pants' % k}
        pk.update({'vest': 'vest_bare_belted', 'shin_f': 'shin_f_%s_pants_barefoot' % k, 'shin_b': 'shin_b_%s_pants_barefoot' % k})
        b = mk(pk, k + ': trousers only, rest bare')
        s.paste(a, ((i % 4) * 360, (i // 4) * 540)); s.paste(b, ((i % 4) * 360, (i // 4) * 540 + 270))
    return s

def main():
    r = rig(); LK = dict(looks())
    mixed(r).save(os.path.join(PREV, 'hero_bare_mixed.png'))
    # bare
    big_plus_strip(r, LK['bare'], 'bare', os.path.join(PREV, 'hero_bare.png'))
    gif(r, LK['bare'], os.path.join(PREV, 'hero_bare.gif'))
    F = B.build(); names = list(F)
    K = 3; ims = [F[n][0].image() for n in names]
    cw = max(i.width for i in ims) * K + 8; ch = max(i.height for i in ims) * K + 18
    sh = Image.new('RGB', (cw * 6, ch * 2), BG[:3])
    for i, (n, im) in enumerate(zip(names, ims)):
        t = Image.new('RGBA', (cw, ch), BG); t.alpha_composite(im.resize((im.width * K, im.height * K), Image.NEAREST), (4, 16)); ImageDraw.Draw(t).text((4, 2), n, fill=TXT)
        sh.paste(t.convert('RGB'), ((i % 6) * cw, (i // 6) * ch))
    sh.save(os.path.join(PREV, 'hero_bare_parts.png'))
    # leather2
    big_plus_strip(r, LK['leather2'], 'leather2', os.path.join(PREV, 'hero_leather2.png'))
    gif(r, LK['leather2'], os.path.join(PREV, 'hero_leather2.gif'))
    idle = rc.sample(r.clips['idle_v2'], 0)
    base_ns = dict(NOSCARF, vest='vest_starter_vest_noscarf')
    items = [('base (starter)', {}),
             ('leather2 cap + pauldron', {'head': 'head_leather2_cap', 'scarf': 'scarf_leather2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_starter_vest_noscarf'}),
             ('leather2 vest', dict(base_ns, vest='vest_leather2_vest_noscarf')),
             ('leather2 pants', dict(base_ns, thigh_f='thigh_f_leather2_pants', thigh_b='thigh_b_leather2_pants', shin_f='shin_f_leather2_pants', shin_b='shin_b_leather2_pants')),
             ('leather2 boots', dict(base_ns, shin_f='shin_f_leather2_boots', shin_b='shin_b_leather2_boots')),
             ('leather2 gloves', dict(base_ns, forearm_f='forearm_f_leather2_gloves', forearm_b='forearm_b_leather2_gloves')),
             ('full leather2', LK['leather2'])]
    cvs = (300, 340); f2 = (150, 325)
    sh = Image.new('RGBA', (cvs[0] * 4, cvs[1] * 2), BG)
    for i, (nm, sw) in enumerate(items):
        sh.paste(rc.tile(r, wear(idle, sw), 300, cvs, f2, BG), ((i % 4) * cvs[0], (i // 4) * cvs[1])); label(sh, nm, (i % 4) * cvs[0], (i // 4) * cvs[1])
    for j, nm in enumerate(('head_leather2_cap_blink', 'head_leather2_cap_hurt')):
        t = rc.tile(r, wear(idle, {'head': nm, 'scarf': 'scarf_leather2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_starter_vest_noscarf'}), 300, cvs, f2, BG)
        sh.paste(t.crop((20, 0, 290, 170)), (3 * cvs[0] + 15, cvs[1] + j * 170))
    sh.convert('RGB').save(os.path.join(PREV, 'hero_leather2_items.png'))
    # starter with the bandana
    st = LK['starter (Bandana)']
    cols = []
    for cl, f in (('idle_v2', 0), ('walk_v2', .2), ('run_v2', .3), ('slash', .4)):
        cols.append(rc.tile(r, wear(at(r, cl, f), st), 330, (330, 380), (165, 360), BG).convert('RGB'))
    row = Image.new('RGB', (330 * 4, 380 + 200)); [row.paste(c, (i * 330, 0)) for i, c in enumerate(cols)]
    ico = ['starter_bandana', 'starter_vest', 'starter_pants', 'starter_boots', 'starter_gloves']
    strip = Image.new('RGBA', (330 * 4, 200), BG)
    for i, n in enumerate(ico):
        im = Image.open(os.path.join(os.path.dirname(PREV), '..', '..', 'public', 'art', 'icons-chibi', n + '.png')).convert('RGBA').resize((128, 128), Image.LANCZOS)
        strip.alpha_composite(im, (40 + i * 250, 20)); ImageDraw.Draw(strip).text((40 + i * 250, 156), n, fill=TXT)
    row.paste(strip.convert('RGB'), (0, 380))
    grey = row.convert('L').convert('RGB')
    both = Image.new('RGB', (row.width, row.height * 2)); both.paste(row, (0, 0)); both.paste(grey, (0, row.height))
    both.save(os.path.join(PREV, 'hero_starter_bandana.png'))
    # lineup
    LKS = looks(); n = len(LKS)
    cw, chh = 230, 270; ft = (115, 252)
    rows = (('idle_v2', 0), ('walk_v2', .2), ('run_v2', .3), ('slash', .4))
    sheet = Image.new('RGB', (cw * n, chh * len(rows)))
    for j, (cl, f) in enumerate(rows):
        for i, (nm, sw) in enumerate(LKS):
            t = rc.tile(r, wear(at(r, cl, f), sw), 250, (cw, chh), ft, BG)
            if j == 0: label(t, nm)
            sheet.paste(t.convert('RGB'), (i * cw, j * chh))
    sheet.save(os.path.join(PREV, 'hero_sets_lineup.png'))
    print('previews written')

if __name__ == '__main__':
    main()
