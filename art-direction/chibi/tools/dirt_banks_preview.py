#!/usr/bin/env python3
"""Dirt Banks mock-ups at game scale (Dec 2026). Emulates src/scenes/world/kit.ts with the real geometry of
dirt_banks_west (river along the base, 3-tile hops, thick 22-30 tile shelves, upper shelves, root ladders) and
dirt_banks_east (cave floor 4 tiles up, the pit, plank hops, ropes, upper shelves), using the Dirt Banks kit.
Writes previews/dirt_banks_v2.png (West start), dirt_banks_v2_climb.png (tall view: river to the upper shelf
up a root ladder), dirt_banks_v2_east.png (cave, pit and ropes) and dirt_banks_v2_strip.jpg (both maps, half size).
Run: python3 art-direction/chibi/tools/dirt_banks_preview.py"""
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import render_clip as rc
import hero_art_preview2 as P
CH = os.path.join(rc.ROOT, 'art-direction/chibi')
ENV = os.path.join(CH, 'env')
T = os.path.join(ENV, 'dirt-banks/tiles'); PX = os.path.join(ENV, 'dirt-banks/parallax'); DEC = os.path.join(ENV, 'decor')
PREV = os.path.join(CH, 'previews')
TILE = 102.4; LINE0 = 872; TOPPAD = 820
SLOT = {'sign': 'signpost', 'rock': 'bank_rock', 'clod': 'clod', 'bush': 'bush_round', 'tree_round': 'tree_round'}
AREAS = {
    'west': dict(w=112, blocks=[], water=[(7, 98)],
                 plats=[(4, 1.5, 3), (33, 1.5, 3), (67, 1.5, 3), (8, 3, 22), (37, 3, 26), (71, 3, 30), (14, 8, 18), (48, 8, 20), (84, 8, 20)],
                 climbs=[(20, 3, 8, 'root'), (56, 3, 8, 'root'), (92, 3, 8, 'root')],
                 decor=[('sign', 4, 0), ('rock', 12, 3), ('clod', 26, 3), ('bush', 18, 8), ('rock', 44, 3), ('clod', 60, 3), ('tree_round', 62, 8),
                        ('rock', 78, 3), ('clod', 96, 3), ('bush', 100, 8), ('sign', 108, 0)],
                 portals=[(2, 0), (110, 0)], cave=False),
    'east': dict(w=112, blocks=[(0, 60, 4), (80, 32, 4)], water=[],
                 plats=[(8, 9, 22), (42, 9, 16), (86, 9, 20), (60, 4, 3), (77, 4, 3)],
                 climbs=[(61.5, 0, 4, 'rope'), (78.5, 0, 4, 'rope'), (18, 4, 9, 'rope'), (50, 4, 9, 'rope'), (96, 4, 9, 'rope')],
                 decor=[('sign', 4, 4), ('rock', 12, 4), ('clod', 30, 4), ('rock', 44, 4), ('rock', 66, 0), ('clod', 73, 0), ('rock', 88, 4),
                        ('clod', 104, 4), ('rock', 24, 9), ('rock', 100, 9)],
                 portals=[(2, 4), (110, 4)], cave=True),
}
im = lambda p: Image.open(p).convert('RGBA')
tl = {os.path.splitext(f)[0]: im(os.path.join(T, f)) for f in os.listdir(T) if f.endswith('.png')}
for n in ['rope_top', 'rope_mid', 'rope_bottom']: tl[n] = im(os.path.join(ENV, 'meadow-east/tiles', n + '.png'))
tl['portal'] = im(os.path.join(ENV, 'meadow-west/tiles/portal.png'))


def run(c, key, x, y, w, h, phase=None, phy=None):
    t = tl[key]; phase = x if phase is None else phase; phy = y if phy is None else phy
    x, w, y, h = round(x), round(w), round(y), round(h)
    if w <= 0 or h <= 0: return
    strip = Image.new('RGBA', (w, h))
    k = -((x - round(phase)) % t.width)
    while k < w:
        j = -((y - round(phy)) % t.height)
        while j < h:
            strip.alpha_composite(t, (k, j)) if k >= 0 and j >= 0 else strip.paste(t, (k, j), t)
            j += t.height
        k += t.width
    c.alpha_composite(strip, (x, y))


def put(c, key, x, y): c.alpha_composite(tl[key], (round(x), round(y)))
def line_of(h): return TOPPAD + LINE0 - h * TILE
def plat_line(y): return TOPPAD + LINE0 - y * TILE + 3.2
def surf(h, A): return plat_line(h) if any(abs(p[1] - h) < 1e-6 for p in A['plats']) and not any(b[2] == h for b in A['blocks']) and h > 0 else line_of(h)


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


def ground(c, x, w, line, front, fr):
    capped = x > 0 and x + w < 112 * TILE - 1
    H = c.height
    lc = 64 if x > 0 else 0; rc_ = 64 if x + w < 112 * TILE - 1 else 0
    run(c, 'ground_fill', x + lc, line + 96, w - lc - rc_, H - line - 96, x + lc, line + 96)
    if lc: put(c, 'ground_fill_cap_left', x, line + 96); put(c, 'ground_cap_left', x, line)
    if rc_: put(c, 'ground_fill_cap_right', x + w - 64, line + 96); put(c, 'ground_cap_right', x + w - 64, line)
    run(c, 'ground_top', x + lc, line, w - lc - rc_, 96, x + lc)
    for a, b in front: fr.append((a, line, b - a, x + lc))


def world(A):
    W = int(A['w'] * TILE)
    c = Image.new('RGBA', (W, TOPPAD + 1080)); fr = []
    covers = [(b[0] * TILE + 64, (b[0] + b[1]) * TILE - 64) for b in A['blocks']] + [(x * TILE, (x + w) * TILE) for x, w in A['water']]
    ground(c, 0, W, line_of(0), visible(0, W, covers), fr)
    l0 = line_of(0)
    for bx, bw in A['water']:
        x, w = bx * TILE, bw * TILE
        run(c, 'river_bed', x + 128, l0, w - 256, 96, 0)
        put(c, 'river_bed_cap_left', x, l0); put(c, 'river_bed_cap_right', x + w - 128, l0)
    for bx, bw, h in A['blocks']:
        x, w = bx * TILE, bw * TILE
        ground(c, x, w, line_of(h), [(x + (64 if x > 0 else 0), x + w - (64 if x + w < W - 1 else 0))], fr)
    props = Image.new('RGBA', c.size)
    for slot, tx, h in A['decor']:
        p = im(os.path.join(DEC, SLOT[slot] + '.png'))
        if A['cave']: p = tint(p)
        base = line_of(h) if (h == 0 or any(b[2] == h for b in A['blocks'])) else plat_line(h)
        props.alpha_composite(p, (round(tx * TILE - p.width / 2), round(base + 16 - p.height)))
    for tx, h in A['portals']:
        pt = tl['portal']; props.alpha_composite(pt, (round(tx * TILE - pt.width / 2), round(line_of(h) + 16 - pt.height)))
    c.alpha_composite(props)
    for x0, y, w0 in A['plats']:
        x, w, l = x0 * TILE, w0 * TILE, plat_line(y)
        if w0 <= 3:
            put(c, 'ledge_hop', x, l); continue
        uy = l + 96 - 16
        put(c, 'platform_under_left', x, uy); run(c, 'platform_under_mid', x + 128, uy, w - 256, 96, x + 128); put(c, 'platform_under_right', x + w - 192, uy)
        put(c, 'platform_left', x, l); run(c, 'platform_mid', x + 64, l, w - 128, 96, x + 64); put(c, 'platform_right', x + w - 64, l)
        fr.append((x + 64, l, w - 128, x + 64))
    for tx, y0, y1, kind in A['climbs']:
        x = tx * TILE; top = plat_line(y1); bot = line_of(y0) if (y0 == 0 or any(b[2] == y0 for b in A['blocks'])) else plat_line(y0)
        if kind == 'rope':
            t0 = top - 45; b0 = bot + 19
            put(c, 'rope_top', x - 32, t0); run(c, 'rope_mid', x - 16, t0 + 128, 32, b0 - 96 - (t0 + 128), x - 16, t0 + 128); put(c, 'rope_bottom', x - 32, b0 - 96)
        else:
            t0 = top - 26; b0 = bot + 19               # ladder anchors: hooks over the lip, feet in the ground tufts
            tt, tb = tl['root_top'], tl['root_bottom']
            put(c, 'root_top', x - tt.width / 2, t0)
            run(c, 'root_mid', x - 32, t0 + tt.height, 64, b0 - tb.height - (t0 + tt.height), x - 32, t0 + tt.height)
            put(c, 'root_bottom', x - tb.width / 2, b0 - tb.height)
    return c, fr


def overlay(c, A, fr, ox=0, oy=0, frame='river_front'):
    for x, l, w, ph in fr: run(c, 'grass_front', x - ox, l - oy, w, 32, ph - ox)
    l0 = line_of(0)
    for bx, bw in A['water']:
        x = bx * TILE - ox; w = bw * TILE; y = l0 - 28 - oy
        run(c, frame, x + 96, y, w - 192, 80, x + 96)
        put(c, 'river_front_cap_left', x, y); put(c, 'river_front_cap_right', x + w - 96, y)
        run(c, 'river_lip', x + 64, l0 + 20 - oy, w - 128, 36, x + 64)


def backdrop(A, cam_x, raise_px, h=1080):
    if A['cave']:
        b = im(os.path.join(PX, 'cave.jpg'))
        return b if h == 1080 else b.resize((1920, h))
    sky = im(os.path.join(ENV, 'meadow-west/parallax/sky.jpg'))
    b = Image.new('RGBA', (1920, h)); b.alpha_composite(sky.resize((1920, h)) if h != 1080 else sky)
    for f, sf in [('far-bluffs', 0.2), ('near-banks', 0.45)]:
        L = im(os.path.join(PX, f + '.png')); off = int(cam_x * sf) % 1920; dy = int(raise_px * sf) + (h - 1080)
        k = -off
        while k < 1920: b.alpha_composite(L, (k, dy)) if dy >= 0 else b.paste(L, (k, dy), L); k += 1920
    return b


def actor(rid, h, clip='idle'):
    r = rc.Rig(rid)
    if rid == 'hero':
        return r.render(P.wear(rc.sample(r.clips['idle_v2'], 0), dict(P.looks())['starter (Bandana)']), h=h, canvas=(300, 260), feet=(150, 240))
    c = clip if clip in r.clips else sorted(r.clips)[0]
    return r.render(rc.sample(r.clips[c], 0), h=h, canvas=(int(h * 2.4), int(h * 1.5)), feet=(int(h * 1.2), int(h * 1.5) - 20))


def stamp(c, spr, x, feet_y):
    w, h = spr.size
    feet_canvas = 240 if w == 300 else h - 20
    c.alpha_composite(spr, (round(x - w / 2), round(feet_y + 18 - feet_canvas)))


CAVE_TINT = (0xd8, 0xb4, 0xb0)    # Phaser setTint(0xd8b4b0) on Dirt Banks East tiles and props


def tint(img):
    from PIL import ImageChops
    r, g, b, a = img.split()
    rgb = ImageChops.multiply(Image.merge('RGB', (r, g, b)), Image.new('RGB', img.size, CAVE_TINT))
    return Image.merge('RGBA', (*rgb.split(), a))


def view(A, W, fr, cam_x, raise_px, acts, name, h=1080):
    global tl
    keep = tl; tl = A.get('tl', tl)
    cy = TOPPAD - raise_px - (h - 1080)
    v = backdrop(A, cam_x, raise_px, h)
    v.alpha_composite(W.crop((round(cam_x), cy, round(cam_x) + 1920, cy + h)))
    for spr, tx, fy in acts: stamp(v, spr, tx * TILE - cam_x, fy - cy)
    overlay(v, A, fr, round(cam_x), cy)
    tl = keep
    v.convert('RGB').save(os.path.join(PREV, name)); print(name, v.size)


def main():
    global tl
    hero = actor('hero', 160); flip = lambda s: s.transpose(Image.FLIP_LEFT_RIGHT)
    mole = actor('burrow_mole', 96); sprite = actor('earth_sprite', 110); beetle = actor('ember_beetle', 96); bug = actor('spark_bug', 90)
    Ww, fw = world(AREAS['west']); A, B = AREAS['west'], AREAS['east']
    keep = dict(tl); tl = {k: tint(v) for k, v in tl.items()}
    We, fe = world(B); B['tl'] = tl; tl = keep
    view(A, Ww, fw, 0, 0, [(hero, 3.4, line_of(0)), (flip(mole), 11.5, line_of(0)), (flip(sprite), 15.5, plat_line(3))], 'dirt_banks_v2.png')
    view(A, Ww, fw, 10 * TILE, 0, [(hero, 20, plat_line(5.4)), (flip(sprite), 25.5, plat_line(8)), (mole, 13.2, plat_line(3)), (flip(mole), 24.5, line_of(0))],
         'dirt_banks_v2_climb.png', h=1400)
    view(B, We, fe, 52 * TILE, int(1.2 * TILE), [(hero, 55.5, line_of(4)), (flip(beetle), 67, line_of(0)), (bug, 58.5, line_of(4))], 'dirt_banks_v2_east.png')
    rows = []
    for Aa, Wd, f in [(A, Ww, fw), (B, We, fe)]:
        full = Image.new('RGBA', Wd.size)
        bd = backdrop(Aa, 0, TOPPAD, Wd.height)
        for k in range(0, Wd.width, 1920): full.alpha_composite(bd, (k, 0))
        full.alpha_composite(Wd)
        keep = tl; tl = Aa.get('tl', tl); overlay(full, Aa, f); tl = keep
        rows.append(full.convert('RGB').resize((Wd.width // 2, Wd.height // 2)))
    s = Image.new('RGB', (rows[0].width, rows[0].height * 2)); s.paste(rows[0], (0, 0)); s.paste(rows[1], (0, rows[0].height))
    s.save(os.path.join(PREV, 'dirt_banks_v2_strip.jpg'), quality=85); print('strip', s.size)


if __name__ == '__main__':
    main()
