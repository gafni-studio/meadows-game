#!/usr/bin/env python3
"""Hero clips, batch 3 (Dec 2026): a 'cast' clip for the Magician skills on the
side-view Hero rig (rigs/hero/).

Like hero_clips_2.py it only ever ADDS: an existing clip name is never
touched, a clash becomes the first free numbered copy (cast_1, ...).
The sword doubles as the focus: both arms raise it overhead to gather, then
it is thrust forward at arm's length, the free hand open toward the target. One 'cast' event on the release key is
the moment the spell leaves the hand (spawn the bolt there).
Run once:  python3 art-direction/chibi/tools/hero_clips_3.py [--out FILE]
"""
import json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
FILE = os.path.join(ROOT, 'animations', 'hero.json')
sys.path.insert(0, os.path.dirname(__file__))
from hero_clips_2 import P, k, STAND, STAND_H, ORDER_FRONT  # noqa: E402


def build():
    stand = P(STAND, STAND_H)
    gather = P(dict(torso=-10, head=-8, hip_f=-36, knee_f=34, hip_b=-12, knee_b=58, shoulder_f=-172, elbow_f=-4, sword=GS,
                    shoulder_b=-160, elbow_b=-14), (-8, 22), order=ORDER_FRONT)
    release = P(dict(torso=12, head=4, hip_f=-50, knee_f=52, hip_b=8, knee_b=44, shoulder_f=-74, elbow_f=-4, sword=RS,
                     shoulder_b=-80, elbow_b=-10), (12, 24), order=ORDER_FRONT)
    hold = P(dict(torso=10, head=2, hip_f=-48, knee_f=50, hip_b=6, knee_b=44, shoulder_f=-70, elbow_f=-8, sword=RS - 4,
                  shoulder_b=-76, elbow_b=-14), (10, 24), order=ORDER_FRONT)
    return {'cast': {'loop': False, 'keys': [k(70, stand, 'easeOut'), k(200, gather, 'easeOut'), k(90, release, 'easeOut', event='cast'),
                                             k(220, hold, 'smooth'), k(220, stand, 'easeInOut'), k(1, stand)]}}

GS, RS = 178, 122

if __name__ == '__main__':
    out = sys.argv[sys.argv.index('--out')+1] if '--out' in sys.argv else FILE
    f = json.load(open(FILE))
    made = []
    for name, clip in build().items():
        n, i = name, 1
        while n in f['clips']: n = name + '_' + str(i); i += 1
        f['clips'][n] = clip; made.append(n)
    with open(out, 'w') as fh: fh.write(json.dumps(f, indent=1) + '\n')
    print('added:', ', '.join(made), '->', out)
