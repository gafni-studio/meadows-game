#!/usr/bin/env python3
"""Mock screenshot of the chibi UI skin over Meadow East: art-direction/chibi/previews/ui_chibi_mock.png

Composes the kit from public/art/ui-chibi/ with PIL (9-slice and 3-slice done here the way the game should),
the chibi item and skill icons, a Hero and Pell from the rigs. 1920x1080 stage.
Run: python3 art-direction/chibi/tools/ui_mock.py
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)
from render_clip import Rig, sample
A = os.path.join(ROOT, 'public', 'art')
K = os.path.join(A, 'ui-chibi')
FONT = '/usr/share/fonts/truetype/sand-box/google/Fredoka/Fredoka-VariableFont_wdth,wght.ttf'
INK = (84, 50, 24); INK2 = (132, 92, 52); CREAM = (255, 244, 214)

def font(size, wght=500):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([wght, 100])
    except Exception: pass
    return f

_c = {}
def ui(n):
    if n not in _c: _c[n] = Image.open(os.path.join(K, n)).convert('RGBA')
    return _c[n]

def nine(name, w, h, l, t, r, b):
    im = ui(name); W, H = im.size
    out = Image.new('RGBA', (w, h))
    xs = [(0, l, 0, l), (l, W - r, l, w - r), (W - r, W, w - r, w)]
    ys = [(0, t, 0, t), (t, H - b, t, h - b), (H - b, H, h - b, h)]
    for sy0, sy1, dy0, dy1 in ys:
        for sx0, sx1, dx0, dx1 in xs:
            if sx1 <= sx0 or sy1 <= sy0 or dx1 <= dx0 or dy1 <= dy0: continue
            p = im.crop((sx0, sy0, sx1, sy1))
            if p.size != (dx1 - dx0, dy1 - dy0): p = p.resize((dx1 - dx0, dy1 - dy0), Image.BICUBIC)
            out.alpha_composite(p, (dx0, dy0))
    return out

def put(dst, im, x, y):
    dst.alpha_composite(im, (int(x), int(y)))

def shadow(dst, x, y, w, h, r=14, a=90):
    sh = Image.new('RGBA', dst.size, (0, 0, 0, 0)); d = ImageDraw.Draw(sh)
    d.rounded_rectangle([x + 3, y + 6, x + w + 3, y + h + 6], r, fill=(60, 34, 14, a))
    sh = sh.filter(ImageFilter.GaussianBlur(7)); dst.alpha_composite(sh)

def text(dst, xy, s, f, fill=INK, shade=None, anchor='la', stroke=None):
    d = ImageDraw.Draw(dst)
    x, y = xy
    if shade: d.text((x + 1, y + 1), s, font=f, fill=shade, anchor=anchor)
    if stroke: d.text((x, y), s, font=f, fill=fill, anchor=anchor, stroke_width=2, stroke_fill=stroke)
    else: d.text((x, y), s, font=f, fill=fill, anchor=anchor)

def window(dst, x, y, w, h, title=None, tw=260, closeb=True):
    shadow(dst, x, y, w, h, 18)
    put(dst, nine('window_panel.png', w, h, 32, 32, 32, 32), x, y)
    if title:
        tb = nine('title_bar.png', tw, 64, 36, 20, 36, 20)
        put(dst, tb, x + (w - tw) // 2, y - 36)
        text(dst, (x + w // 2, y - 36 + 12 + 26), title, font(22, 600), fill=INK, shade=(255, 240, 200), anchor='mm')
    if closeb: put(dst, ui('close_normal.png'), x + w - 28, y - 12)

def button(dst, x, y, w, label, variant='green', state='normal', h=44):
    b = nine('btn_%s_%s.png' % (variant, state), w, h, 16, 14, 16, 14)
    put(dst, b, x, y)
    off = 3 if state == 'pressed' else 0
    col = CREAM if variant != 'wood' else INK
    sh = (46, 88, 36) if variant == 'green' else ((110, 30, 22) if variant == 'red' else (255, 240, 200))
    text(dst, (x + w // 2, y + 19 + off), label, font(20, 600), fill=col, shade=sh, anchor='mm')

def slot(dst, x, y, size, state='normal', icon=None, qty=None, key=None, isize=None):
    put(dst, nine('slot_%s.png' % state, size, size, 14, 14, 14, 14), x, y)
    if icon:
        isz = isize or int(size * 0.66)
        im = Image.open(icon).convert('RGBA').resize((isz, isz), Image.LANCZOS)
        put(dst, im, x + (size - isz) // 2, y + (size - isz) // 2 - 1)
    if qty is not None:
        text(dst, (x + size - 9, y + size - 8), str(qty), font(15, 600), fill=CREAM, stroke=(96, 56, 24), anchor='rd')
    if key:
        text(dst, (x + 9, y + 6), key, font(13, 600), fill=(255, 226, 150), stroke=(96, 56, 24), anchor='la')

def bar(dst, x, y, w, kind, frac, label):
    put(dst, ui('bar_icon_%s.png' % kind), x, y - 1)
    bx = x + 24
    fr = Image.new('RGBA', (w, 26))
    L = ui('bar_frame.png'); fr.alpha_composite(L.crop((0, 0, 14, 26)), (0, 0)); fr.alpha_composite(L.crop((14, 0, 114, 26)).resize((w - 28, 26), Image.BICUBIC), (14, 0)); fr.alpha_composite(L.crop((114, 0, 128, 26)), (w - 14, 0))
    put(dst, fr, bx, y)
    iw = int((w - 10) * frac); iw = max(iw, 16)
    F = ui('bar_fill_%s.png' % kind)
    f = Image.new('RGBA', (iw, 16)); f.alpha_composite(F.crop((0, 0, 8, 16)), (0, 0)); f.alpha_composite(F.crop((8, 0, 40, 16)).resize((iw - 16, 16), Image.BICUBIC), (8, 0)); f.alpha_composite(F.crop((40, 0, 48, 16)), (iw - 8, 0))
    put(dst, f, bx + 5, y + 5)
    text(dst, (bx + w // 2, y + 13), label, font(13, 600), fill=CREAM, stroke=(70, 36, 18), anchor='mm')

def tab(dst, x, y, w, label, on=False):
    put(dst, nine('tab_%s.png' % ('selected' if on else 'normal'), w, 36, 14, 12, 14, 6), x, y)
    text(dst, (x + w // 2, y + 20), label, font(17, 600), fill=INK if on else (255, 226, 170), shade=(255, 240, 200) if on else (90, 48, 20), anchor='mm')

def tooltip(dst, x, y, w, lines, title, sub):
    h = 78 + 24 * len(lines) + 14
    shadow(dst, x, y, w, h, 12, 80)
    put(dst, nine('tooltip_panel.png', w, h, 16, 16, 16, 16), x, y)
    text(dst, (x + 18, y + 14), title, font(20, 600), fill=INK)
    text(dst, (x + 18, y + 40), sub, font(14, 500), fill=INK2)
    d = ImageDraw.Draw(dst); put(dst, nine('divider.png', w - 36, 10, 8, 0, 8, 0), x + 18, y + 60)
    yy = y + 78
    for s, c in lines:
        text(dst, (x + 18, yy), s, font(16, 500), fill=c); yy += 24
    return h

def main():
    W, H = 1920, 1080
    bg = Image.open(os.path.join(A, 'east', 'sky.jpg')).convert('RGBA')
    bg.alpha_composite(Image.open(os.path.join(A, 'east', 'far-hills-v2.png')).convert('RGBA'))
    bg.alpha_composite(Image.open(os.path.join(A, 'east', 'near-hills-v2.png')).convert('RGBA'))
    line = 872
    gt = Image.open(os.path.join(A, 'east', 'ground_top.png')).convert('RGBA'); gf = Image.open(os.path.join(A, 'east', 'ground_fill.png')).convert('RGBA')
    for yy in range(line + 96 - 4, H, 64):
        for xx in range(0, W, 512): bg.alpha_composite(gf, (xx, yy))
    for xx in range(0, W, 512): bg.alpha_composite(gt, (xx, line))
    # characters
    hero = Rig('hero'); pell = Rig('pell')
    hp = sample(hero.clips['idle_1'], 400); pp = sample(pell.clips['idle'], 300)
    bg.alpha_composite(hero.render(hp, h=160, canvas=(360, 300), feet=(180, 280)), (470 - 180, line + 18 - 280))
    pn = pell.render(pp, h=160, canvas=(360, 300), feet=(180, 280)).transpose(Image.FLIP_LEFT_RIGHT)
    bg.alpha_composite(pn, (800 - 180, line + 18 - 280))
    im = bg.copy()
    IC = os.path.join(A, 'icons-chibi'); SK = os.path.join(A, 'skills-chibi')

    # HUD (top left)
    hx, hy, hw, hh = 16, 16, 330, 152
    shadow(im, hx, hy, hw, hh, 16, 80)
    put(im, nine('window_panel.png', hw, hh, 32, 32, 32, 32), hx, hy)
    text(im, (hx + 28, hy + 22), 'Wanderer', font(22, 600), fill=INK)
    text(im, (hx + hw - 28, hy + 24), 'Lv 7', font(20, 600), fill=(168, 104, 28), anchor='ra')
    bar(im, hx + 24, hy + 50, hw - 48, 'hp', 0.72, '86 / 120')
    bar(im, hx + 24, hy + 80, hw - 48, 'mp', 0.55, '33 / 60')
    bar(im, hx + 24, hy + 110, hw - 48, 'xp', 0.38, 'XP 38%')

    # Inventory window (right)
    wx, wy, ww, wh = 1160, 112, 740, 650
    window(im, wx, wy, ww, wh, 'Backpack', 280)
    tab(im, wx + 36, wy + 26, 96, 'Items', True); tab(im, wx + 136, wy + 26, 96, 'Gear'); tab(im, wx + 236, wy + 26, 96, 'Quest')
    text(im, (wx + ww - 44, wy + 46), '128', font(20, 600), fill=(168, 104, 28), anchor='rd')
    put(im, Image.open(os.path.join(IC, 'copper_coin.png')).convert('RGBA').resize((26, 26), Image.LANCZOS), wx + ww - 42, wy + 33)
    items = [('short_sword', None), ('leather_vest', None), ('leather_boots', None), ('cloth_cap', None), ('grove_staff', None),
             ('strawberry', 12), ('blueberry', 7), ('mint_draught', 3), ('spring_draught', 2), ('barley_cake', 5),
             ('feather', 9), ('fur', 4), ('log', 21), ('pebble', 30), ('clay', 8),
             ('amber_drop', 1), ('old_key', None), ('pasture_bell', None), ('fire_crystal', 2), ('ice_shard', 3),
             ('meadow_blade', None), ('hide_cap', None), ('steel_dagger', None), ('club', None), ('old_coin_purse', None),
             ('copper_nail', 14), ('moss_fiber', 6), ('bark', 11), ('heartwood', 1), ('glass_chip', 5)]
    gx, gy, cell, gap = wx + 38, wy + 82, 64, 6
    for i, (n, q) in enumerate(items):
        cx, cy = gx + (i % 5) * (cell + gap), gy + (i // 5) * (cell + gap)
        st = 'selected' if i == 6 else ('hover' if i == 2 else 'normal')
        slot(im, cx, cy, cell, st, os.path.join(IC, n + '.png'), q)
    # scrollbar
    sx = gx + 6 * (cell + gap) - gap + 10
    put(im, nine('scroll_track.png', 14, 6 * (cell + gap) - gap, 0, 7, 0, 7), sx, gy)
    put(im, nine('scroll_thumb.png', 14, 150, 0, 7, 0, 7), sx, gy + 6)
    # preview card
    px, py, pw = sx + 26, gy, wx + ww - 40 - (sx + 26)
    put(im, nine('tooltip_panel.png', pw, 6 * (cell + gap) - gap, 16, 16, 16, 16), px, py)
    put(im, nine('slot_normal.png', 64, 64, 14, 14, 14, 14), px + 16, py + 16)
    put(im, Image.open(os.path.join(IC, 'blueberry.png')).convert('RGBA').resize((44, 44), Image.LANCZOS), px + 26, py + 26)
    text(im, (px + 92, py + 22), 'Blueberry', font(21, 600), fill=INK)
    text(im, (px + 92, py + 48), 'Material', font(14, 500), fill=INK2)
    put(im, nine('divider.png', pw - 32, 10, 8, 0, 8, 0), px + 16, py + 92)
    yy = py + 108
    for s, c in [('Sweet and a little tart.', INK), ('Eat it to restore 6 HP.', (58, 120, 44)), ('Sells for 4 coins.', (168, 104, 28))]:
        text(im, (px + 18, yy), s, font(16, 500), fill=c); yy += 26
    button(im, px + 14, py + 6 * (cell + gap) - gap - 104, pw - 28, 'Eat', 'green', 'normal', 44)
    button(im, px + 14, py + 6 * (cell + gap) - gap - 54, (pw - 40) // 2, 'Sell', 'wood', 'normal', 44)
    button(im, px + 26 + (pw - 40) // 2, py + 6 * (cell + gap) - gap - 54, (pw - 40) // 2, 'Drop', 'red', 'normal', 44)
    # bottom row of buttons in window
    put(im, nine('divider.png', ww - 80, 10, 8, 0, 8, 0), wx + 40, wy + wh - 70)
    button(im, wx + 40, wy + wh - 58, 150, 'Sort', 'wood', 'hover', 40)
    button(im, wx + ww - 190, wy + wh - 58, 150, 'Close', 'green', 'pressed', 40)

    # tooltip over the grid (hovering the leather boots, slot 2)
    tx, ty = wx - 330, gy + 70
    tooltip(im, tx, ty, 300, [('Defense  +3', (58, 120, 44)), ('Speed  +2%', (58, 120, 44)), ('Requires Lv 3', INK2), ('Sells for 18 coins', (168, 104, 28))], 'Leather Boots', 'Gear · Boots')

    # Dialog
    dx, dy, dw, dh = 250, 468, 640, 200
    shadow(im, dx, dy, dw, dh, 20, 80)
    put(im, nine('dialog_box.png', dw, dh, 30, 30, 30, 30), dx, dy)
    tl = ui('dialog_tail.png'); put(im, tl, 778, dy + dh - 10)
    nm = nine('dialog_name.png', 150, 40, 16, 16, 16, 16); put(im, nm, dx + 34, dy - 22)
    text(im, (dx + 34 + 75, dy - 22 + 21), 'Pell', font(21, 600), fill=INK, anchor='mm')
    text(im, (dx + 40, dy + 36), 'Ah, there you are! The sheep got loose again.', font(22, 500), fill=INK)
    text(im, (dx + 40, dy + 70), 'Would you round up three of them before dusk?', font(22, 500), fill=INK)
    text(im, (dx + 40, dy + 104), "I'll make it worth your while.", font(22, 500), fill=INK)
    button(im, dx + dw - 340, dy + dh - 66, 150, 'Not now', 'wood', 'normal', 44)
    button(im, dx + dw - 178, dy + dh - 66, 140, 'Accept', 'green', 'normal', 44)
    put(im, ui('dialog_next.png'), dx + dw - 40, dy + 28)

    # Skill bar (bottom centre)
    sk = ['power_strike', 'magic_bolt', 'fire_bolt', 'mana_shield', 'holy_light', 'lightning_dash', 'stealth', 'hunters_luck']
    keys = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F']
    bw = 8 * 76 + 20
    bx0 = (W - bw) // 2; by0 = H - 106
    shadow(im, bx0 - 6, by0 - 6, bw + 12, 92, 16, 70)
    put(im, nine('window_panel.png', bw + 12, 92, 32, 32, 32, 32), bx0 - 6, by0 - 6)
    for i, n in enumerate(sk):
        slot(im, bx0 + 16 + i * 76 - 6 + 6, by0 + 8, 68, 'selected' if i == 1 else 'normal', os.path.join(SK, n + '.png'), None, keys[i], 50)
    im.convert('RGB').save(os.path.join(ROOT, 'art-direction', 'chibi', 'previews', 'ui_chibi_mock.png'))
    print('ok')

if __name__ == '__main__':
    main()
