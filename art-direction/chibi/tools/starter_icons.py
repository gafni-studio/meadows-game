#!/usr/bin/env python3
"""Item icons for the Starter set (Dec 2026): public/art/icons-chibi/starter_<item>.png, 64x64 transparent, same
size/margin as the other chibi gear icons (icon_cut.py).  They are cut from the hero's own base parts so each icon
IS what the hero wears at the start:

  starter_cap     Bandana: the orange neck scarf (rig parts scarf + scarf_tail)
  starter_vest    brown vest over the white shirt (base vest, scarf-free neckline)
  starter_pants   dark trousers (base thigh + shin trouser leg)
  starter_boots   brown boots (base shin foot), a pair
  starter_gloves  dark brown gloves (base forearm hand), a pair

Run:  python3 art-direction/chibi/tools/starter_icons.py   (also writes previews/starter_items.png)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import ROOT, RIG, PREV, crop

OUT = os.path.join(ROOT, 'public', 'art', 'icons-chibi')
SIZE, PAD = 64, 3
atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
af = json.load(open(os.path.join(RIG, 'atlas.json')))
fr = lambda n: crop(atlas, af, n)

def paste_c(canvas, im, cx, cy, k=1.0, rot=0.0, flip=False):
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
    if rot: im = im.rotate(rot, resample=Image.BICUBIC, expand=True)
    canvas.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

def finish(canvas):
    """crop to content, fit into 64 px with PAD margin, centred"""
    bb = canvas.getbbox(); c = canvas.crop(bb)
    box = SIZE - 2 * PAD
    k = min(box / c.width, box / c.height)
    c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE))
    out.alpha_composite(c, ((SIZE - c.width) // 2, (SIZE - c.height) // 2))
    return out

def icons():
    ic = {}
    W = 400
    # bandana: cowl + the tail knot at its side
    c = Image.new('RGBA', (W, W))
    paste_c(c, fr('scarf_tail'), 120, 200, 2.6, rot=18)
    paste_c(c, fr('scarf'), 230, 190, 2.9)
    ic['starter_cap'] = finish(c)
    # vest
    v = np.array(fr('vest_starter_vest_noscarf').crop((0, 6, 101, 124)))
    xx = np.mgrid[0:v.shape[0], 0:v.shape[1]][1]
    yy = np.mgrid[0:v.shape[0], 0:v.shape[1]][0]
    v[(xx < 34) & (yy > 34) & (v[..., :3].mean(2) > 170) & (v[..., 3] > 0), 3] = 0
    v[(xx < 24) & (yy > 30) & (yy < 70) & (v[..., 3] > 0) & (v[..., :3].mean(2) > 120), 3] = 0
    c = Image.new('RGBA', (W, W)); paste_c(c, Image.fromarray(v), 200, 200, 2.6)
    ic['starter_vest'] = finish(c)
    # pants: painted trousers (waistband, belt loops, two straight legs) in the base trouser colours
    import hero_sets_v2 as S
    z = np.zeros((300, 240, 4)); cv = S.Cv(z, (0, 0, 0, 0), np.array([30., 20., 14.]))
    legs = np.maximum(cv.cpoly([(40, 40), (118, 40), (120, 150), (112, 262), (110, 270), (58, 270), (56, 262), (46, 150)], 3) * (cv.xs < 120),
                      cv.cpoly([(124, 40), (200, 40), (194, 150), (186, 262), (184, 270), (132, 270), (130, 262), (122, 150)], 3))
    waist = cv.cpoly([(36, 30), (204, 30), (204, 62), (36, 62)], 3)
    gap = cv.stroke([(121, 74), (121, 260)], 2.0)
    cv.paint(legs, S.R['base'], t0=.52, bev=.3, depth=22, sigma=5, inkw=4.6, seed=3, noise=.01, ink=np.array([30., 20., 14.]))
    cv.paint(waist, S.R['base'], t0=.62, bev=.3, depth=10, sigma=3, inkw=4.0, seed=4, noise=.01, ink=np.array([30., 20., 14.]))
    for x in (66, 120, 174): cv.tone(cv.stroke([(x, 34), (x, 58)], 6.0), (30, 20, 14), .8)
    cv.tone(cv.stroke([(121, 62), (121, 120)], 2.4), (30, 20, 14), .8)
    cv.tone(cv.stroke([(48, 250), (116, 250)], 2.4), (30, 20, 14), .6); cv.tone(cv.stroke([(128, 250), (194, 250)], 2.4), (30, 20, 14), .6)
    cv.tone(cv.stroke([(80, 90), (76, 230)], 2.0), (30, 20, 14), .35); cv.tone(cv.stroke([(160, 90), (164, 230)], 2.0), (30, 20, 14), .35)
    c = Image.new('RGBA', (W, W)); paste_c(c, cv.image(), 200, 200, 1.0)
    ic['starter_pants'] = finish(c)
    # boots: the boot part of the shin, a pair (back one behind, lighter)
    c = Image.new('RGBA', (W, W))
    boot = fr('shin_f').crop((0, 40, 55, 92)); bk = fr('shin_b').crop((0, 40, 55, 92))
    paste_c(c, bk, 150, 175, 3.3); paste_c(c, boot, 245, 215, 3.3)
    ic['starter_boots'] = finish(c)
    # gloves: front and back hand
    c = Image.new('RGBA', (W, W))
    paste_c(c, fr('forearm_b').crop((0, 26, 43, 59)), 150, 190, 3.6, rot=-8); paste_c(c, fr('forearm_f').crop((0, 26, 43, 59)), 250, 215, 3.6, rot=8, flip=True)
    ic['starter_gloves'] = finish(c)
    return ic

def main():
    ic = icons(); os.makedirs(OUT, exist_ok=True)
    for n, im in ic.items():
        p = os.path.join(OUT, n + '.png')
        assert not os.path.exists(p) or '--force' in sys.argv, 'icon exists: ' + p
        im.save(p)
    # preview: starters next to leather icons, big and in-game size
    names = list(ic) + ['leather_cap', 'leather_vest', 'leather_pants', 'leather_boots', 'leather_gloves']
    ims = [Image.open(os.path.join(OUT, n + '.png')) for n in names]
    bg = (206, 228, 190, 255); S = Image.new('RGBA', (5 * 200, 2 * 210 + 60), bg)
    for i, im in enumerate(ims):
        S.alpha_composite(im.resize((192, 192), Image.LANCZOS), ((i % 5) * 200 + 4, (i // 5) * 210 + 6))
        S.alpha_composite(im, ((i % 5) * 200 + 70 if False else 0, 0)) if False else None
    ImageDraw.Draw(S).text((6, 2 * 210 + 4), 'top: starter_cap / vest / pants / boots / gloves    bottom: leather for comparison    in-game size (36 px) below', fill=(60, 40, 20, 255))
    for i, im in enumerate(ims[:5]):
        S.alpha_composite(im.resize((36, 36), Image.LANCZOS), (10 + i * 50, 2 * 210 + 20))
    S.convert('RGB').save(os.path.join(PREV, 'starter_items.png'))
    print('icons', list(ic))

if __name__ == '__main__':
    main()
