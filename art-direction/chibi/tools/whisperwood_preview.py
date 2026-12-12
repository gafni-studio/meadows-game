#!/usr/bin/env python3
"""Whisperwood mock-up at game scale (Dec 2026). Emulates src/scenes/world/kit.ts with the real
whisperwood geometry from src/world/areas.ts (the 1-tile mossy block, three tiers of branch ledges,
vines and ropes, the bog, decor, portal, Wren's camp) using the Whisperwood kit.
Writes previews/whisperwood_v2.png (camp view), whisperwood_v2_tiers.png (camera raised over the
branch tiers), whisperwood_v2_bog.png and whisperwood_v2_strip.jpg (whole map, half size).
Run: python3 art-direction/chibi/tools/whisperwood_preview.py"""
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_art_preview2 as P
CH = os.path.join(rc.ROOT, 'art-direction/chibi')
ENV = os.path.join(CH, 'env')
T = os.path.join(ENV, 'whisperwood/tiles')
PX = os.path.join(ENV, 'whisperwood/parallax')
DEC = os.path.join(ENV, 'decor')
PREV = os.path.join(CH, 'previews')
TILE = 102.4
LINE0 = 872
TOPPAD = 760                      # extra canvas above the rest view so the high tiers fit
WORLD_W = int(182 * TILE)
BLOCKS = [(0, 110, 1)]
BOG = [(112, 38)]
PLATS = [(20, 5, 16), (38, 5, 16), (56, 5, 16), (74, 5, 16), (92, 5, 12), (26, 9, 16), (44, 9, 16), (62, 9, 16), (80, 9, 14),
         (36, 13, 14), (52, 13, 16), (70, 13, 14)]
CLIMBS = [(22, 1, 5, 'vine'), (100, 1, 5, 'vine'), (40, 5, 9, 'rope'), (84, 5, 9, 'rope'), (46, 9, 13, 'vine'), (74, 9, 13, 'rope')]
SLOT = {'tent': 'camp_tent', 'campfire': 'campfire', 'sign': 'signpost', 'old_tree': 'oak_dark', 'fern': 'fern', 'mushroom': 'mushrooms',
        'reeds': 'reeds', 'dead_tree': 'dead_tree'}
DECOR = [('tent', 5, 1), ('campfire', 12, 1), ('sign', 15, 1), ('old_tree', 30, 1), ('fern', 36, 1), ('mushroom', 48, 1), ('old_tree', 64, 1),
         ('fern', 72, 1), ('mushroom', 86, 1), ('old_tree', 96, 1), ('fern', 106, 1), ('reeds', 116, 0), ('reeds', 128, 0), ('dead_tree', 138, 0),
         ('reeds', 146, 0), ('dead_tree', 153, 0), ('dead_tree', 160, 0), ('dead_tree', 172, 0), ('dead_tree', 179, 0),
         ('mushroom', 30, 9), ('fern', 66, 9), ('mushroom', 58, 13)]
PORTAL = (1, 1)
im = lambda p: Image.open(p).convert('RGBA')
tl = {n: im(os.path.join(T, n + '.png')) for n in ['ground_top', 'ground_fill', 'ground_cap_left', 'ground_cap_right', 'ground_fill_cap_left',
      'ground_fill_cap_right', 'grass_front', 'branch_left', 'branch_mid', 'branch_right', 'vine_top', 'vine_mid', 'vine_bottom', 'bog_bed', 'bog_front', 'bog_bed_cap_left', 'bog_bed_cap_right', 'bog_front_cap_left', 'bog_front_cap_right']}
for n in ['rope_top', 'rope_mid', 'rope_bottom']: tl[n] = im(os.path.join(ENV, 'meadow-east/tiles', n + '.png'))
tl['portal'] = im(os.path.join(ENV, 'meadow-west/tiles/portal.png'))


def run(c, key, x, y, w, h, phase=None, phy=None):
    t = tl[key]; phase = x if phase is None else phase; phy = y if phy is None else phy
    x, w, y, h = int(round(x)), int(round(w)), int(round(y)), int(round(h))
    if w <= 0 or h <= 0: return
    strip = Image.new('RGBA', (w, h))
    k0 = -((x - int(round(phase))) % t.width); j0 = -((y - int(round(phy))) % t.height)
    k = k0
    while k < w:
        j = j0
        while j < h:
            strip.alpha_composite(t, (k, j)) if k >= 0 and j >= 0 else strip.paste(t, (k, j), t)
            j += t.height
        k += t.width
    c.alpha_composite(strip, (x, y))


def line_of(h): return TOPPAD + LINE0 - h * TILE              # block / base walking line (canvas y)
def plat_line(y): return TOPPAD + LINE0 - y * TILE + 3.2       # ledge walking line (groundY - y*TILE - FEET)


def world():
    c = Image.new('RGBA', (WORLD_W, TOPPAD + 1080)); front = []
    H = c.height
    # base strip (behind the block), bog bed over the bog span
    l0 = line_of(0)
    run(c, 'ground_fill', 0, l0 + 96, WORLD_W, H - l0 - 96, 0, l0 + 96)
    run(c, 'ground_top', 0, l0, WORLD_W, 96, 0)
    for bx, bw in BOG:
        x = bx * TILE; w = bw * TILE
        run(c, 'bog_bed', x + 128, l0, w - 256, 96, 0)   # same phase as ground_fill
        c.alpha_composite(tl['bog_bed_cap_left'], (round(x), round(l0))); c.alpha_composite(tl['bog_bed_cap_right'], (round(x + w - 128), round(l0)))
    front.append((110 * TILE, l0, WORLD_W - 110 * TILE))
    for x0, w0, h in BLOCKS:
        x, w, l = x0 * TILE, w0 * TILE, line_of(h)
        run(c, 'ground_fill', x, l + 96, w - 64, H - l - 96, x, l + 96)
        c.alpha_composite(tl['ground_fill_cap_right'], (round(x + w - 64), round(l + 96)))
        run(c, 'ground_top', x, l, w - 64, 96, x)
        c.alpha_composite(tl['ground_cap_right'], (round(x + w - 64), round(l)))
        front.append((x, l, w - 64))
    props = Image.new('RGBA', c.size)
    for slot, tx, h in DECOR:
        p = im(os.path.join(DEC, SLOT[slot] + '.png'))
        base = line_of(h) if h <= 1 else plat_line(h)
        props.alpha_composite(p, (int(tx * TILE - p.width / 2), int(base + 16 - p.height)))
    pt = tl['portal']; props.alpha_composite(pt, (int(PORTAL[0] * TILE - pt.width / 2), int(line_of(PORTAL[1]) + 16 - pt.height)))
    raised = [d for d in DECOR if d[2] > 1]
    c.alpha_composite(props)
    for x0, y, w0 in PLATS:
        x, w, l = x0 * TILE, w0 * TILE, plat_line(y)
        c.alpha_composite(tl['branch_left'], (round(x), round(l)))
        run(c, 'branch_mid', x + 64, l, w - 128, 64, x + 64)
        c.alpha_composite(tl['branch_right'], (round(x + w - 64), round(l)))
    for tx, y0, y1, kind in CLIMBS:
        x = tx * TILE; top = plat_line(y1); bot = line_of(y0) if y0 <= 1 else plat_line(y0)
        if kind == 'rope':
            t0 = top - 45; b0 = bot + 19
            c.alpha_composite(tl['rope_top'], (int(x - 32), int(t0)))
            run(c, 'rope_mid', x - 16, t0 + 128, 32, b0 - 96 - (t0 + 128), x - 16, t0 + 128)
            c.alpha_composite(tl['rope_bottom'], (int(x - 32), int(b0 - 96)))
        else:
            t0 = top - 20; b0 = bot + 19                       # vine knot wraps the branch, stem hangs to the ground
            c.alpha_composite(tl['vine_top'], (int(x - 32), int(t0)))
            run(c, 'vine_mid', x - 32, t0 + 128, 64, b0 - 96 - (t0 + 128), x - 32, t0 + 128)
            c.alpha_composite(tl['vine_bottom'], (int(x - 32), int(b0 - 96)))
    return c, front


def overlay(c, front, ox=0, oy=0):
    for x, l, w in front: run(c, 'grass_front', x - ox, l - oy, w, 32, x - ox)
    l0 = line_of(0)
    for bx, bw in BOG:
        x = bx * TILE - ox; w = bw * TILE; y = l0 - 28 - oy
        run(c, 'bog_front', x + 96, y, w - 192, 80, x + 96)
        c.alpha_composite(tl['bog_front_cap_left'], (round(x), round(y))); c.alpha_composite(tl['bog_front_cap_right'], (round(x + w - 96), round(y)))


def backdrop(cam_x, raise_px, w=1920, h=1080):
    b = im(os.path.join(PX, 'sky.jpg')).resize((1920, 1080)).resize((w, h)) if (w, h) != (1920, 1080) else im(os.path.join(PX, 'sky.jpg'))
    for f, sf in [('far-trees-v2', 0.2), ('near-trees-v2', 0.45)]:
        L = im(os.path.join(PX, f + '.png')); off = int(cam_x * sf) % 1920; dy = int(raise_px * sf)
        k = -off
        while k < w: b.alpha_composite(L, (k, dy + (h - 1080))) if dy + h - 1080 >= 0 else b.alpha_composite(L, (k, dy + h - 1080)); k += 1920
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


def view(W, front, cam_x, raise_px, actors, name):
    cy = TOPPAD - raise_px
    v = backdrop(cam_x, raise_px)
    v.alpha_composite(W.crop((int(cam_x), cy, int(cam_x) + 1920, cy + 1080)))
    for spr, tx, l in actors: v.alpha_composite(spr, (int(tx * TILE - cam_x) - 130, int(l + 18 - 200 - cy)))
    overlay(v, front, int(cam_x), cy)
    v.convert('RGB').save(os.path.join(PREV, name)); print(name)


def main():
    W, front = world()
    hero, wren = chars()
    flip = lambda s: s.transpose(Image.FLIP_LEFT_RIGHT)
    acts = [(hero, 10.8, line_of(1))] + ([(flip(wren), 8.6, line_of(1))] if wren else [])
    view(W, front, 0, 0, acts, 'whisperwood_v2.png')
    view(W, front, 33 * TILE, int(5.2 * TILE), [(hero, 41.6, plat_line(9)), (flip(hero), 48.5, plat_line(5))], 'whisperwood_v2_tiers.png')
    view(W, front, 104 * TILE, 0, [(hero, 113.5, line_of(0)), (flip(hero), 108, line_of(1))], 'whisperwood_v2_bog.png')
    full = backdrop(0, TOPPAD, 1920, TOPPAD + 1080)
    S = Image.new('RGBA', (WORLD_W, TOPPAD + 1080))
    for k in range(0, WORLD_W, 1920): S.alpha_composite(full, (k, 0))
    S.alpha_composite(W)
    S.alpha_composite(hero, (int(10.8 * TILE) - 130, int(line_of(1) + 18 - 200)))
    if wren: S.alpha_composite(flip(wren), (int(8.6 * TILE) - 130, int(line_of(1) + 18 - 200)))
    overlay(S, front)
    S.convert('RGB').resize((WORLD_W // 2, S.height // 2)).save(os.path.join(PREV, 'whisperwood_v2_strip.jpg'), quality=86)
    print('ok')


if __name__ == '__main__':
    main()
