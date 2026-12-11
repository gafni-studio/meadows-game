#!/usr/bin/env python3
"""Item icons for Leather2, Hide2 and the Bandana (Dec 2026): public/art/icons-chibi/*.png, 64x64 transparent, the same
size / margin / viewpoint as the other chibi gear icons.  Cut from the hero's own set frames, so each icon IS the piece.

  leather2_cap leather2_vest leather2_pants leather2_boots leather2_gloves
  hide2_cap    hide2_vest    hide2_pants    hide2_boots    hide2_gloves
  starter_bandana              (identical copy of starter_cap.png; starter_cap.png stays)

Existing icons are never overwritten (the tool refuses unless --force).
Run (after hero_leather2.py and hero_hide2.py):  python3 art-direction/chibi/tools/leather2_icons.py
"""
import json, os, shutil, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from hero_leather import ROOT, RIG, PREV, crop
import hero_sets_v2 as S
import hero_starter as ST
import hero_leather2 as L2
import hero_hide2 as H2
from hero_sets_v2 import comp, ramp_of
import starter_icons as SI
from starter_icons import paste_c, finish, OUT

atlas = Image.open(os.path.join(RIG, 'atlas.png')).convert('RGBA')
af = json.load(open(os.path.join(RIG, 'atlas.json')))
fr = lambda n: crop(atlas, af, n)
W = 400

def boot_only(tag, side):
    """the boot frame without the base trouser above it"""
    base = np.array(fr('shin_' + side)).astype(float)
    base[:L2.SPLIT, :, 3] = 0
    mod = L2 if tag == 'leather2' else H2
    cv = mod.make_shin(base, side == 'b', False, True)
    im = cv.image(); bb = im.getbbox()
    top = max(0, bb[1] - 2)
    return im.crop((0, top, im.width, bb[3] + 2))

def pants_leg(tag, side):
    """the trouser leg of the shin with the base boot removed (own hem + outline)"""
    base = np.array(fr('shin_' + side)).astype(float)
    base[L2.SPLIT:, :, 3] = 0
    mod = L2 if tag == 'leather2' else H2
    im = mod.make_shin(base, side == 'b', True, False).image()
    return im.crop((0, 0, im.width, im.getbbox()[3] + 1))

def set_icons(tag, cap_im, vest, thigh, shin_pants, shin_boots, glove):
    ic = {}
    c = Image.new('RGBA', (W, W)); paste_c(c, cap_im, 200, 200, 2.3); ic[tag + '_cap'] = finish(c)
    c = Image.new('RGBA', (W, W)); paste_c(c, fr(vest), 200, 200, 2.6); ic[tag + '_vest'] = finish(c)
    # pants: two legs, each thigh with the upper shin under it (the boot part of the shin is cut off)
    c = Image.new('RGBA', (W, W))
    for side, cx, dy, k in (('b', 140, -10, 2.0), ('f', 250, 10, 2.0)):
        th = fr(thigh % side); sh = pants_leg(tag, side)
        leg = Image.new('RGBA', (80, 140)); leg.alpha_composite(sh, (0, 66)); leg.alpha_composite(th, (4, 0))
        paste_c(c, leg, cx, 200 + dy, k)
    ic[tag + '_pants'] = finish(c)
    c = Image.new('RGBA', (W, W))
    for side, cx, dy in (('b', 140, -12), ('f', 250, 12)):
        b = boot_only(tag, side)
        paste_c(c, b, cx, 200 + dy, 2.7)
    ic[tag + '_boots'] = finish(c)
    c = Image.new('RGBA', (W, W))
    paste_c(c, fr(glove % 'b'), 150, 190, 3.2, rot=-8); paste_c(c, fr(glove % 'f'), 250, 215, 3.2, rot=8, flip=True)
    ic[tag + '_gloves'] = finish(c)
    return ic

def leather2_cap():
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    L2.make_heads(heads)
    cv, ov = L2.LAST_OV
    im = Image.fromarray(np.clip(ov, 0, 255).astype(np.uint8), 'RGBA')
    return im.crop(im.getbbox())

def hide2_cap():
    heads = {n: crop(atlas, af, n) for n in ('head', 'head_blink', 'head_hurt')}
    cv, ov, shell, arrs, union = H2.make_heads(heads)
    ruff = H2.tuft_row(cv, [(p[0] - 1, p[1]) for p in H2.OPEN[1:]], 11.0, seed=5, size=(4.4, 6.4)) * (shell | nd.binary_dilation(shell, iterations=5))
    ruff_t = np.zeros((cv.H, cv.W, 4)); cv.paint(ruff, H2.TAN, t0=.6, bev=.32, depth=5, sigma=1.5, inkw=1.5, seed=22, noise=.02, ink=H2.TANINK, out=ruff_t)
    bonepin = np.zeros((cv.H, cv.W, 4)); H2.bone(cv, 40, 72, -25, L=20, W_=5.0, out=bonepin)
    out = np.zeros((cv.H, cv.W, 4))
    for layer in (ov, cv.out, bonepin, ruff_t): comp(out, layer[..., :3], layer[..., 3] / 255.0)
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
    return im.crop(im.getbbox())

def icons():
    ic = {}
    ic.update(set_icons('leather2', leather2_cap(), 'vest_leather2_vest_noscarf', 'thigh_%s_leather2_pants', 'shin_%s_leather2_pants', 'shin_%s_leather2_boots', 'forearm_%s_leather2_gloves'))
    ic.update(set_icons('hide2', hide2_cap(), 'vest_hide2_vest_noscarf', 'thigh_%s_hide2_pants', 'shin_%s_hide2_pants', 'shin_%s_hide2_boots', 'forearm_%s_hide2_gloves'))
    return ic

def main():
    ic = icons(); os.makedirs(OUT, exist_ok=True)
    for n, im in ic.items():
        p = os.path.join(OUT, n + '.png')
        assert not os.path.exists(p) or '--force' in sys.argv, 'icon exists: ' + p
        im.save(p)
    p = os.path.join(OUT, 'starter_bandana.png')
    assert not os.path.exists(p) or '--force' in sys.argv, 'icon exists: ' + p
    shutil.copyfile(os.path.join(OUT, 'starter_cap.png'), p)
    names = list(ic) + ['starter_bandana']
    ims = [Image.open(os.path.join(OUT, n + '.png')) for n in names]
    bg = (206, 228, 190, 255); S_ = Image.new('RGBA', (5 * 200, 3 * 200 + 60), bg)
    for i, im in enumerate(ims): S_.alpha_composite(im.resize((192, 192), Image.LANCZOS), ((i % 5) * 200 + 4, (i // 5) * 200 + 4))
    ImageDraw.Draw(S_).text((6, 3 * 200 + 4), 'row 1 leather2   row 2 hide2   row 3: starter_bandana (copy of starter_cap)   in-game size (36 px) below', fill=(60, 40, 20, 255))
    for i, im in enumerate(ims[:10] + ims[10:]):
        S_.alpha_composite(im.resize((36, 36), Image.LANCZOS), (8 + i * 40, 3 * 200 + 20))
    S_.convert('RGB').save(os.path.join(PREV, 'icons_leather2_hide2.png'))
    print('icons', names)

if __name__ == '__main__':
    main()
