"""v0.4.0: the Meadow East tile kit (art-direction/chibi/env/meadow-east) goes into the game at NATIVE size.
The camera zooms the world 3.2x (src/view.ts), so a kit pixel is exactly one screen pixel: just copy the files.
(v0.3.2 pre-scaled everything to 5/16 here; that is gone.)"""
import glob, os, shutil
SRC = 'art-direction/chibi/env/meadow-east'
OUT = 'public/art/east'
os.makedirs(OUT, exist_ok=True)
for f in sorted(glob.glob(f'{SRC}/tiles/*.png')) + sorted(glob.glob(f'{SRC}/parallax/*')):
    if os.path.basename(f) != 'portal_master.png':
        shutil.copy(f, OUT)
