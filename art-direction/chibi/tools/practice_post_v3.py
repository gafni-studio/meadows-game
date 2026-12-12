#!/usr/bin/env python3
"""Practice post v2 (Dec 2026): painted wooden training dummy with a target on its chest, cut from
art-direction/chibi/env/decor/src/practice-post-v2.jpg (white background un-blended, so no halo), scaled to 184 px tall,
and bent into 3 hit-wobble frames (top leans, foot stays planted). All frames share one 147x186 canvas, bottom-centre anchor.
Writes practice_post_v3.png, _hit1, _hit2, _hit3 to the output dir (default scratch); the committed copies are in
art-direction/chibi/env/decor/ and public/art/decor/.
Run: python3 art-direction/chibi/tools/practice_post_v2.py [OUTDIR]
"""
import os, sys, shutil
import numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..'))
SRC=os.path.join(ROOT,'art-direction/chibi/env/decor/src/practice-post-v2.jpg')
src=np.array(Image.open(SRC).convert('RGB')).astype(np.float32)
border=np.concatenate([src[:6].reshape(-1,3),src[-6:].reshape(-1,3),src[:,:6].reshape(-1,3),src[:,-6:].reshape(-1,3)])
bg=np.median(border,0)
dist=np.abs(src-bg).max(2)
fg=dist>22
lab,n=nd.label(fg); sizes=nd.sum(fg,lab,range(1,n+1)); fg=lab==(np.argmax(sizes)+1)
fg=nd.binary_fill_holes(fg)
a=np.clip((dist-8)/24,0,1)
a=np.where(nd.binary_dilation(fg,iterations=2),a,0)
a=np.where(nd.binary_erosion(fg,iterations=1),1,a)
rgb=np.clip((src-(1-a[...,None])*bg)/np.maximum(a,1e-3)[...,None],0,255)
im=Image.fromarray(np.dstack([rgb,a*255]).astype(np.uint8),'RGBA'); im=im.crop(im.getbbox())
H=184; s=H/im.height; w=round(im.width*s)
arr=np.array(im).astype(np.float32); al=arr[...,3:4]/255; pm=arr.copy(); pm[...,:3]*=al
sm=np.array(Image.fromarray(pm.astype(np.uint8),'RGBA').resize((w,H),Image.LANCZOS)).astype(np.float32)
a2=sm[...,3:4]/255; sm[...,:3]=np.where(a2>0,sm[...,:3]/np.maximum(a2,1e-3),0)
base=Image.fromarray(np.clip(sm,0,255).astype(np.uint8),'RGBA')

BP=64  # transparent padding around the source before bending, so shifted pixels are never lost
def bend(img, deg_top):
    """Lean: rows shift horizontally, 0 at the base, growing towards the top (quadratic), like a post flexing on its foot."""
    big=Image.new('RGBA',(img.width+2*BP,img.height+BP)); big.paste(img,(BP,BP))
    A=np.array(big).astype(np.float32); h,wd=A.shape[:2]
    k=np.tan(np.radians(deg_top))
    out=np.zeros_like(A)
    yy=np.arange(h)
    t=np.clip((h-1-yy)/(img.height-1),0,1)  # 0 at bottom, 1 at top
    shift=k*img.height*(t**1.6)
    # inverse map with bilinear sampling
    for y in range(h):
        xs=np.arange(wd)-shift[y]
        x0=np.floor(xs).astype(int); f=(xs-x0)
        for c in range(4):
            ch=A[y,:,c]
            v0=np.where((x0>=0)&(x0<wd), ch[np.clip(x0,0,wd-1)],0)
            v1=np.where((x0+1>=0)&(x0+1<wd), ch[np.clip(x0+1,0,wd-1)],0)
            out[y,:,c]=v0*(1-f)+v1*f
    return Image.fromarray(np.clip(out,0,255).astype(np.uint8),'RGBA')

OUT=sys.argv[1] if len(sys.argv)>1 else '/workspace/scratch-art/practice_post_v3'
os.makedirs(OUT,exist_ok=True)
PADX=60; TOP=14
CW=w+2*PADX; CH=H+TOP
def canvas(img):
    c=Image.new('RGBA',(CW,CH)); c.alpha_composite(img,(CW//2-BP-w//2,CH-H-BP)); return c
frames={'practice_post_v3':canvas(bend(base,0.0))}
for nm,d in [('practice_post_v3_hit1',11.0),('practice_post_v3_hit2',-5.0),('practice_post_v3_hit3',2.0)]:
    frames[nm]=canvas(bend(base,d))
for nm,f in frames.items(): f.save(os.path.join(OUT,nm+'.png'))
print(CW,CH,w)
