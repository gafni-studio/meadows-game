#!/usr/bin/env python3
"""Previews for the Starter set, the scarf-free necklines and Hide2 (Dec 2026).

  hero_starter.png        starter (orange scarf) | bare (nothing equipped) | cloth | linen | trail | leather | hide | hide2
                          colour row, greyscale row; every look except 'starter' has NO scarf
  hero_starter_neck.png   the same eight looks, shoulders and head, large
  hero_starter_clips.png  the eight looks in idle_1 / walk / run / slash / smash / cast / jump / hit
  hero_hide2_items.png    hide2 piece by piece (cap, vest, pants, boots, gloves, full) + blink / hurt

Run after hero_starter.py and hero_hide2.py:  python3 art-direction/chibi/tools/hero_starter_preview.py
"""
import json, os, sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_leather as L, hero_hide as H, hero_sets_v2 as S
from hero_leather import PREV

BG = (206, 228, 190, 255); TXT = (60, 40, 20, 255)
NOSCARF = {'scarf': 'scarf_none', 'scarf_tail': 'scarf_tail_none'}
VEST_NS = {'cloth': 'vest_cloth_tunic_noscarf', 'linen': 'vest_linen_vest_noscarf', 'trail': 'vest_trail_vest_noscarf',
           'leather': 'vest_leather_vest_noscarf', 'hide': 'vest_hide_vest_noscarf', 'hide2': 'vest_hide2_vest_noscarf'}

def looks(r):
    out = []
    out.append(('starter + scarf', {}))
    out.append(('bare', dict(NOSCARF, vest='vest_starter_vest_noscarf')))
    for k in ('cloth', 'linen', 'trail'):
        sw = dict(S.full(k)); sw['vest'] = VEST_NS[k]; sw.update(NOSCARF); out.append((k, sw))
    sw = dict(L.LEATHER_FULL); sw['vest'] = VEST_NS['leather']; sw.update(NOSCARF); out.append(('leather', sw))
    sw = dict(H.HIDE_FULL); sw['vest'] = VEST_NS['hide']; sw.update(NOSCARF); out.append(('hide', sw))
    if 'head_hide2_cap' in r.frames:
        import hero_hide2 as H2
        out.append(('hide2', dict(H2.HIDE2_FULL)))
    return out

def wear(pose, sw):
    p = json.loads(json.dumps(pose)); p['swap'] = dict(p.get('swap', {})); p['swap'].update(sw); return p

def label(im, text, x, y): ImageDraw.Draw(im).text((x + 8, y + 6), text, fill=TXT)

def at(r, clip, f=.35):
    c = r.clips[clip]; Ln = rc.length(c) or 1
    return rc.sample(c, Ln * f)

def main():
    r = rc.Rig('hero'); LK = looks(r); n = len(LK)
    idle = rc.sample(r.clips['idle_1'], 0)
    # --- overview
    cw, ch = 240, 290; ft = (120, 276)
    sheet = Image.new('RGBA', (cw * n, ch), BG)
    for i, (nm, sw) in enumerate(LK):
        sheet.paste(rc.tile(r, wear(idle, sw), 250, (cw, ch), ft, BG), (i * cw, 0)); label(sheet, nm, i * cw, 0)
    grey = sheet.convert('L').convert('RGBA')
    both = Image.new('RGB', (cw * n, ch * 2)); both.paste(sheet.convert('RGB'), (0, 0)); both.paste(grey.convert('RGB'), (0, ch))
    both.save(os.path.join(PREV, 'hero_starter.png'))
    # --- necklines, large
    nw, nh = 330, 350; cols = 4
    rows = (n + cols - 1) // cols
    big = Image.new('RGB', (nw * cols, nh * rows))
    for i, (nm, sw) in enumerate(LK):
        t = rc.tile(r, wear(idle, sw), 620, (600, 760), (300, 700), BG).crop((120, 30, 120 + nw, 30 + nh))
        label(t, nm, 0, 0); big.paste(t.convert('RGB'), ((i % cols) * nw, (i // cols) * nh))
    big.save(os.path.join(PREV, 'hero_starter_neck.png'))
    # --- clips
    clips = [c for c in ('idle_1', 'walk', 'run', 'slash', 'smash', 'cast', 'jump', 'hit') if c in r.clips]
    tw, th = 150, 170
    cs = Image.new('RGB', (tw * n, th * len(clips)))
    for j, cl in enumerate(clips):
        for i, (nm, sw) in enumerate(LK):
            t = rc.tile(r, wear(at(r, cl), sw), 150, (tw, th), (75, 160), BG)
            if i == 0: label(t, cl, 0, 0)
            cs.paste(t.convert('RGB'), (i * tw, j * th))
    cs.save(os.path.join(PREV, 'hero_starter_clips.png'))
    # --- hide2 pieces
    if 'head_hide2_cap' in r.frames:
        import hero_hide2 as H2
        items = [('base', {}), ('hide2 cap (+mantle)', {'head': 'head_hide2_cap', 'scarf': 'scarf_hide2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_starter_vest_noscarf'}),
                 ('hide2 vest', dict(NOSCARF, vest='vest_hide2_vest_noscarf')),
                 ('hide2 pants', dict(NOSCARF, vest='vest_starter_vest_noscarf', thigh_f='thigh_f_hide2_pants', thigh_b='thigh_b_hide2_pants', shin_f='shin_f_hide2_pants', shin_b='shin_b_hide2_pants')),
                 ('hide2 boots', dict(NOSCARF, vest='vest_starter_vest_noscarf', shin_f='shin_f_hide2_boots', shin_b='shin_b_hide2_boots')),
                 ('hide2 gloves', dict(NOSCARF, vest='vest_starter_vest_noscarf', forearm_f='forearm_f_hide2_gloves', forearm_b='forearm_b_hide2_gloves')),
                 ('full hide2', dict(H2.HIDE2_FULL))]
        cvs = (300, 340); f2 = (150, 325)
        sh = Image.new('RGBA', (cvs[0] * 4, cvs[1] * 2), BG)
        for i, (nm, sw) in enumerate(items):
            sh.paste(rc.tile(r, wear(idle, sw), 300, cvs, f2, BG), ((i % 4) * cvs[0], (i // 4) * cvs[1])); label(sh, nm, (i % 4) * cvs[0], (i // 4) * cvs[1])
        for j, nm in enumerate(('head_hide2_cap_blink', 'head_hide2_cap_hurt')):
            t = rc.tile(r, wear(idle, {'head': nm, 'scarf': 'scarf_hide2_cap', 'scarf_tail': 'scarf_tail_none', 'vest': 'vest_starter_vest_noscarf'}), 300, cvs, f2, BG)
            sh.paste(t.crop((30, 0, 280, 170)), (3 * cvs[0] + 25, cvs[1] + j * 170))
        sh.convert('RGB').save(os.path.join(PREV, 'hero_hide2_items.png'))
    # --- equivalence: starter (noscarf vest + scarf parts) vs the old baked look
    import numpy as np
    base = np.array(r.render(idle, h=300, canvas=(300, 340), feet=(150, 325)))
    sw = {'vest': 'vest_starter_vest_noscarf'}
    new = np.array(r.render(wear(idle, sw), h=300, canvas=(300, 340), feet=(150, 325)))
    d = np.abs(base.astype(int) - new.astype(int)).sum(2) > 60
    print('starter vs old base look: differing pixels', int(d.sum()), 'of', int((base[..., 3] > 0).sum()))

if __name__ == '__main__':
    main()
