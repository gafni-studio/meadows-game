"""v0.4.0: the Meadow East tile kit goes into the game at NATIVE size (the camera zooms the world 3.2x, src/view.ts,
so a kit pixel is exactly one screen pixel): just copy the files.
v0.4.2: the same for Meadow West (public/art/west), Town (public/art/town) and the chibi props (public/art/decor)."""
import glob, os, shutil
KITS = {'meadow-east': 'east', 'meadow-west': 'west', 'meadow-town': 'town'}
ENV = 'art-direction/chibi/env'
for src, out in KITS.items():
    os.makedirs(f'public/art/{out}', exist_ok=True)
    for f in sorted(glob.glob(f'{ENV}/{src}/tiles/*.png')) + sorted(glob.glob(f'{ENV}/{src}/parallax/*')):
        if os.path.basename(f) != 'portal_master.png':
            shutil.copy(f, f'public/art/{out}')
os.makedirs('public/art/decor', exist_ok=True)
for f in sorted(glob.glob(f'{ENV}/decor/*.png')):
    shutil.copy(f, 'public/art/decor')
