#!/usr/bin/env python3
"""Hero clips, batch 2 (Dec 2026): jump, fall, land, single-hit slash / smash,
death, sit and cheer for the side-view Hero rig (rigs/hero/).

Like scripts/base-clips.ts it only ever ADDS clips: an existing clip name is
never touched, a clash becomes the first free numbered copy (jump_1, ...).
Run once:  python3 art-direction/chibi/tools/hero_clips_2.py [--out FILE]
"""
import json, os, sys, copy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
FILE = os.path.join(ROOT, 'animations', 'hero.json')
ORDER = ["forearm_b", "upperarm_b", "scarf_tail", "shin_b", "thigh_b", "shin_f", "thigh_f", "vest", "sword", "forearm_f", "upperarm_f", "scarf", "head"]
# sword in front of the body (as in the combo)
ORDER_FRONT = ["forearm_b", "upperarm_b", "scarf_tail", "shin_b", "thigh_b", "shin_f", "thigh_f", "vest", "scarf", "head", "sword", "forearm_f", "upperarm_f"]

def P(a, hips=(0, 0), order=ORDER, swap=None, root=None):
    p = {'a': dict(a), 'x': {'hips': [hips[0], hips[1]]}, 'order': list(order)}
    if root: p['x']['root'] = [root[0], root[1]]
    if swap: p['swap'] = dict(swap)
    return p

def k(ms, pose, ease='smooth', event=None):
    d = {'ms': ms, 'ease': ease, 'pose': pose}
    if event: d['event'] = event
    return d

STAND = dict(head=-2.2, hip_f=9.3, knee_f=7.2, hip_b=-14.2, knee_b=7.2, shoulder_f=3, elbow_f=-13.8, sword=141.5,
             shoulder_b=-25, elbow_b=22.2, torso=-2.6)
STAND_H = (-4.6, 13.3)

def build(src):
    clips = {}
    stand = P(STAND, STAND_H)
    # ---- jump: crouch, push off, then hold the rising tuck (once)
    crouch = P(dict(torso=12, head=-6, hip_f=-24, knee_f=52, hip_b=-6, knee_b=56, shoulder_f=34, elbow_f=-30, sword=80,
                    shoulder_b=40, elbow_b=-20), (-2, 40))
    push = P(dict(torso=4, head=-4, hip_f=-10, knee_f=10, hip_b=12, knee_b=14, shoulder_f=-50, elbow_f=-40, sword=150,
                  shoulder_b=30, elbow_b=-30), (2, -6))
    tuck = P(dict(torso=-2, head=-6, hip_f=-78, knee_f=96, hip_b=18, knee_b=62, shoulder_f=-62, elbow_f=-48, sword=165,
                  shoulder_b=45, elbow_b=-40), (0, -18))
    clips['jump'] = {'loop': False, 'keys': [k(70, crouch, 'easeOut'), k(90, push, 'easeOut'), k(160, tuck, 'easeOut'), k(1, tuck)]}
    # ---- fall: legs reach down, arms up for balance; a slow flutter (loop)
    fallA = P(dict(torso=-6, head=4, hip_f=-34, knee_f=30, hip_b=16, knee_b=34, shoulder_f=-78, elbow_f=-22, sword=145,
                   shoulder_b=-125, elbow_b=-40), (0, -8))
    fallB = P(dict(torso=-4, head=2, hip_f=-26, knee_f=40, hip_b=22, knee_b=26, shoulder_f=-86, elbow_f=-18, sword=148,
                   shoulder_b=-138, elbow_b=-30), (0, -10))
    clips['fall'] = {'loop': True, 'keys': [k(220, fallA), k(220, fallB)]}
    # ---- land: absorb, then back to the stand (once)
    land = P(dict(torso=14, head=-8, hip_f=-30, knee_f=64, hip_b=-4, knee_b=60, shoulder_f=20, elbow_f=-40, sword=145,
                  shoulder_b=30, elbow_b=-30), (-2, 46))
    clips['land'] = {'loop': False, 'keys': [k(90, land, 'easeOut'), k(160, stand, 'smooth'), k(1, stand)]}
    # ---- single hits from the combo, so a fast attack never restarts a long clip
    combo = src['combo']['keys']
    sl = [copy.deepcopy(x) for x in combo[0:4]]
    sl[-1]['ms'] = 180
    clips['slash'] = {'loop': False, 'keys': sl + [dict(copy.deepcopy(combo[0]), ms=1)]}
    sm = [copy.deepcopy(x) for x in combo[3:10]]
    sm[0]['ms'] = 90
    clips['smash'] = {'loop': False, 'keys': sm[:-1] + [dict(copy.deepcopy(combo[9]), ms=1)]}
    # ---- death: flinch, knees buckle, fall back, small bounce, lie still (once)
    hurt = {'head': 'head_hurt'}
    flinch = P(dict(torso=-14, head=-10, hip_f=16, knee_f=14, hip_b=-6, knee_b=14, shoulder_f=30, elbow_f=-40, sword=120,
                    shoulder_b=30, elbow_b=-50), (-16, 18), swap=hurt)
    buckle = P(dict(torso=-10, head=-14, hip_f=-10, knee_f=60, hip_b=-20, knee_b=70, shoulder_f=40, elbow_f=-50, sword=110,
                    shoulder_b=50, elbow_b=-40), (-10, 52), swap=hurt, root=(0, 0))
    lieA = P(dict(root=-84, torso=-4, head=-8, hip_f=-12, knee_f=24, hip_b=-4, knee_b=30, shoulder_f=-150, elbow_f=-10, sword=95,
                  shoulder_b=-140, elbow_b=-20), (0, 0), swap=hurt, root=(-20, -46))
    lieB = P(dict(root=-90, torso=-2, head=-4, hip_f=-6, knee_f=12, hip_b=0, knee_b=16, shoulder_f=-160, elbow_f=-6, sword=95,
                  shoulder_b=-150, elbow_b=-10), (0, 0), swap=hurt, root=(-24, -40))
    clips['death'] = {'loop': False, 'keys': [k(140, flinch, 'easeOut'), k(260, buckle, 'easeIn'), k(260, lieA, 'easeIn'),
                                               k(140, lieB, 'easeOut'), k(1, lieB)]}
    # ---- sit: on the ground, knees up, sword across the lap; slow breathing with one blink (loop)
    sitA = P(dict(torso=-4, head=0, hip_f=-130, knee_f=99, hip_b=-118, knee_b=96, shoulder_f=-30, elbow_f=-46, sword=176,
                  shoulder_b=-20, elbow_b=-40), (-6, 96), order=ORDER_FRONT)
    sitB = P(dict(torso=-6, head=2, hip_f=-129, knee_f=98, hip_b=-117, knee_b=95, shoulder_f=-33, elbow_f=-44, sword=176,
                  shoulder_b=-22, elbow_b=-38), (-6, 98), order=ORDER_FRONT)
    blink = copy.deepcopy(sitB); blink['swap'] = {'head': 'head_blink'}
    clips['sit'] = {'loop': True, 'keys': [k(1300, sitA), k(900, sitB), k(130, blink, 'hold'), k(900, sitB)]}
    # ---- cheer: sword thrust up twice with a little hop (once)
    up1 = P(dict(torso=-6, head=-10, hip_f=4, knee_f=10, hip_b=-10, knee_b=12, shoulder_f=-128, elbow_f=-22, sword=182,
                 shoulder_b=-30, elbow_b=-60), (-2, 4), order=ORDER_FRONT)
    dip = P(dict(torso=4, head=-4, hip_f=-10, knee_f=34, hip_b=-20, knee_b=36, shoulder_f=-120, elbow_f=-50, sword=196,
                 shoulder_b=-10, elbow_b=-60), (-2, 30), order=ORDER_FRONT)
    clips['cheer'] = {'loop': False, 'keys': [k(160, stand), k(140, dip, 'easeIn'), k(200, up1, 'easeOut'), k(160, dip), k(220, up1, 'easeOut'),
                                               k(260, up1), k(240, stand), k(1, stand)]}
    return clips

if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else FILE
    f = json.load(open(FILE))
    new = build(f['clips'])
    made = []
    for name, clip in new.items():
        n, i = name, 1
        while n in f['clips']: n = name + '_' + str(i); i += 1
        f['clips'][n] = clip; made.append(n)
    with open(out, 'w') as fh: fh.write(json.dumps(f, indent=1) + '\n')
    print('added:', ', '.join(made), '->', out)
