#!/usr/bin/env python3
"""Sunny Pasture mock-up at game scale (Dec 2026). Emulates src/scenes/world/kit.ts with the real
sunny_pasture geometry from src/world/areas.ts (blocks, one-way ledges, portal), the West tiles,
West sky + far hills, the new Sunny Pasture near hills and the pasture props.
Writes previews/sunny_pasture_v2.png (one 1920x1080 view), sunny_pasture_v2_strip.jpg (whole map,
half size) and sunny_pasture_v2_camp.png (camp tent + campfire with Wren and the hero).
Run: python3 art-direction/chibi/tools/sunny_pasture_preview.py"""
import os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_art_preview2 as P
ROOT = rc.ROOT
CH = os.path.join(ROOT, 'art-direction/chibi')
ENV = os.path.join(CH, 'env')
T = os.path.join(ENV, 'meadow-west/tiles')
DEC = os.path.join(ENV, 'decor')
PREV = os.path.join(CH, 'previews')
TILE = 102.4                       # kit px per world tile (32 world units * ZOOM 3.2)
LINE0 = 872                        # base walking line on screen at rest
WORLD_W = int(124 * TILE)
BLOCKS = [(14, 20, 0.5), (18, 12, 1), (56, 22, 0.5), (60, 14, 1), (92, 18, 0.5)]
PLATS = [(40, 1.5, 6.25), (82, 1.5, 6.25)]   # proposed: kit width 640 = 128 + 256*2 (areas.ts has 7 and 6)
PORTAL = 122
# prop, x (tiles), height of the surface it stands on (tiles)
LAYOUT = [('rock_large', 2.6, 0), ('fence', 4.3, 0), ('farm_gate', 6.1, 0), ('fence', 7.9, 0), ('haystack', 10.5, 0), ('bush_round', 12.4, 0),
          ('flowers_pink', 16.5, 0.5), ('scarecrow', 21.5, 1), ('tree_tall', 24, 1), ('hay_bale', 27.3, 1), ('flowers_white', 31.5, 0.5),
          ('bush_berries', 36, 0), ('flowers_white', 38.2, 0), ('fence', 48.3, 0), ('fence', 50.1, 0), ('water_trough', 52.6, 0),
          ('flowers_pink', 57.8, 0.5), ('hay_bale', 62.5, 1), ('oak_old', 66, 1), ('haystack', 71, 1), ('flowers_pink', 76, 0.5),
          ('bush_round', 80, 0), ('rocks_small', 90, 0), ('tree_round', 100, 0.5), ('hay_bale', 104.5, 0.5), ('flowers_white', 108, 0.5),
          ('fence', 112.2, 0), ('fence', 114, 0), ('flowers_pink', 116.2, 0), ('signpost', 118, 0)]

im = lambda p: Image.open(p).convert('RGBA')
tl = {n: im(os.path.join(T, n + '.png')) for n in ['ground_top', 'ground_fill', 'ground_cap_left', 'ground_cap_right', 'ground_fill_cap_left',
      'ground_fill_cap_right', 'platform_mid', 'platform_left', 'platform_right', 'platform_under_left', 'platform_under_mid', 'platform_under_right', 'grass_front', 'portal']}


def run(c, key, x, y, w, h, phase=None):
    """tileSprite: repeat key over [x, x+w) x [y, y+h) with its pattern starting at phase."""
    t = tl[key]; phase = x if phase is None else phase
    x, w, y, h = int(round(x)), int(round(w)), int(round(y)), int(round(h))
    if w <= 0 or h <= 0: return
    strip = Image.new('RGBA', (w, h))
    k = -((x - int(round(phase))) % t.width)
    while k < w:
        yy = 0
        while yy < h:
            if k >= 0: strip.alpha_composite(t, (k, yy))
            else: strip.alpha_composite(t.crop((-k, 0, t.width, t.height)), (0, yy))
            yy += t.height
        k += t.width
    c.alpha_composite(strip, (x, y))


def visible(a, b, covers):
    out = [(a, b)]
    for c0, c1 in covers:
        nxt = []
        for s, e in out:
            if c1 <= s or c0 >= e: nxt.append((s, e))
            else:
                if c0 - s > 1: nxt.append((s, c0))
                if e - c1 > 1: nxt.append((c1, e))
        out = nxt
    return out


def ground(c, x, w, line, kind, front_list):
    mid = 'ground_top' if kind == 'ground' else 'platform_mid'
    capped = x > 0; cw = 64 if capped else 0
    if kind == 'ground':
        fy = line + 96
        run(c, 'ground_fill', x + cw, fy, w - 2 * cw, 1080 - fy, x + cw)
        if capped: c.alpha_composite(tl['ground_fill_cap_left'], (int(x), int(fy))); c.alpha_composite(tl['ground_fill_cap_right'], (int(x + w - 64), int(fy)))
    if capped: c.alpha_composite(tl['ground_cap_left' if kind == 'ground' else 'platform_left'], (int(x), int(line)))
    run(c, mid, x + cw, line, w - 2 * cw, 96, x + cw)
    if capped: c.alpha_composite(tl['ground_cap_right' if kind == 'ground' else 'platform_right'], (int(x + w - 64), int(line)))
    for a, b in front_list: front.append((a, line, b - a, x + cw))


def surface(h): return LINE0 - h * TILE


def world():
    global front
    front = []
    c = Image.new('RGBA', (WORLD_W, 1080))
    blocks = sorted(BLOCKS, key=lambda b: b[2])
    hc = [(b[0] * TILE + 64, (b[0] + b[1]) * TILE - 64) for b in blocks]
    ground(c, 0, WORLD_W, LINE0, 'ground', visible(0, WORLD_W, hc))
    for b in blocks:
        x, w = b[0] * TILE, b[1] * TILE
        hi = [(o[0] * TILE + 64, (o[0] + o[1]) * TILE - 64) for o in blocks if o[2] > b[2]]
        ground(c, x, w, surface(b[2]), 'ground', visible(x + 64, x + w - 64, hi))
    props = Image.new('RGBA', c.size)
    for n, tx, h in LAYOUT:
        p = im(os.path.join(DEC, n + '.png'))
        props.alpha_composite(p, (int(tx * TILE - p.width / 2), int(surface(h) + 16 - p.height)))
    pt = tl['portal']; props.alpha_composite(pt, (int(PORTAL * TILE - 64), int(LINE0 + 16 - 192)))
    c.alpha_composite(props)
    for x0, y, w0 in PLATS:
        x, w = x0 * TILE, w0 * TILE; line = LINE0 + (-y * 32 + 1) * 3.2   # groundY - y*TILE - FEET vs physTop - FEET
        uy = line + 96 - 16
        c.alpha_composite(tl['platform_under_left'], (int(x), int(uy)))
        run(c, 'platform_under_mid', x + 128, uy, w - 256, 96)
        c.alpha_composite(tl['platform_under_right'], (int(x + w - 192), int(uy)))   # proposed kit.ts fix (it uses w - 128, so 64 px stick out)
        ground(c, x, w, line, 'platform', [(x + 64, x + w - 64)])
    return c


def fronts(c):
    for a, line, w, ph in front: run(c, 'grass_front', a, line, w, 32, ph)


def backdrop(cam_x):
    sky = im(os.path.join(ENV, 'meadow-west/parallax/sky.jpg')).resize((1920, 1080))
    b = sky.copy()
    for f, sf in [(os.path.join(ENV, 'meadow-west/parallax/far-hills.png'), 0.2), (os.path.join(ENV, 'sunny-pasture/parallax/near-hills.png'), 0.45)]:
        L = im(f); off = int(cam_x * sf + 840 * 3.2 / 3.2 * 0) % 1920
        b.alpha_composite(L, (-off, 0)); b.alpha_composite(L, (1920 - off, 0))
    return b


def chars():
    r = rc.Rig('hero'); st = dict(P.looks())['starter (Bandana)']
    hero = r.render(P.wear(rc.sample(r.clips['idle_v2'], 0), st), h=160, canvas=(260, 220), feet=(130, 200))
    try:
        w = rc.Rig('wren'); clip = 'idle' if 'idle' in w.clips else sorted(w.clips)[0]
        wren = w.render(rc.sample(w.clips[clip], 0), h=160, canvas=(260, 220), feet=(130, 200))
    except Exception as e:
        print('wren render failed', e); wren = None
    return hero, wren


def main():
    W = world()
    hero, wren = chars()
    # main view: tiles 36.5 .. 55.25 (bush, the 7-tile ledge, fences, trough, first rise of the second hill)
    cam = int(36.5 * TILE)
    view = backdrop(cam)
    view.alpha_composite(W.crop((cam, 0, cam + 1920, 1080)))
    hx = int(43.4 * TILE - cam); view.alpha_composite(hero, (hx - 130, int(surface(1.5) + 18 - 200)))
    hx2 = int(51.2 * TILE - cam); view.alpha_composite(hero.transpose(Image.FLIP_LEFT_RIGHT), (hx2 - 130, int(LINE0 + 18 - 200)))
    fr = Image.new('RGBA', view.size); global front
    keep = front; front = [(a - cam, l, w, ph - cam) for a, l, w, ph in keep]; fronts(view); front = keep
    view.convert('RGB').save(os.path.join(PREV, 'sunny_pasture_v2.png'))
    # whole map strip
    S = backdrop(0); full = Image.new('RGBA', (WORLD_W, 1080))
    for k in range(0, WORLD_W, 1920): full.alpha_composite(S, (k, 0))
    full.alpha_composite(W); fronts(full)
    full.alpha_composite(hero, (int(120 * TILE) - 130, LINE0 + 18 - 200))
    full.convert('RGB').resize((WORLD_W // 2, 540)).save(os.path.join(PREV, 'sunny_pasture_v2_strip.jpg'), quality=88)
    # camp proof
    cv = backdrop(0).crop((0, 300, 1200, 1080)); g = Image.new('RGBA', cv.size); cam_line = LINE0 - 300
    k = 0
    while k < cv.width: g.alpha_composite(tl['ground_top'], (k, cam_line)); g.alpha_composite(tl['ground_fill'], (k, cam_line + 96)); g.alpha_composite(tl['ground_fill'], (k, cam_line + 160)); k += 512
    cv.alpha_composite(g)
    for n, x in [('camp_tent', 330), ('campfire', 640), ('farm_gate', 1000)]:
        p = im(os.path.join(DEC, n + '.png')); cv.alpha_composite(p, (x - p.width // 2, cam_line + 16 - p.height))
    if wren: cv.alpha_composite(wren, (520 - 130, cam_line + 18 - 200))
    cv.alpha_composite(hero.transpose(Image.FLIP_LEFT_RIGHT), (800 - 130, cam_line + 18 - 200))
    k = 0
    while k < cv.width: cv.alpha_composite(tl['grass_front'], (k, cam_line)); k += 512
    cv.convert('RGB').save(os.path.join(PREV, 'sunny_pasture_v2_camp.png'))
    print('ok')


if __name__ == '__main__':
    main()
