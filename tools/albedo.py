# surface reflectance -> sRGB-encoded albedo (x2.2 gain), sun shading of the satellite pass removed
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from geo import *
import sys
az,el=np.radians(153.2),np.radians(57.2); L=(np.sin(az)*np.cos(el),np.cos(az)*np.cos(el),np.sin(el))
for which,n,size,out in (('inner',6144,HI,'color'),('outer',2048,HO,'color_far')):
    a=np.stack([np.load(D+f'{which}_{b}.npy') for b in ('B04','B03','B02')],-1).astype(np.float32); miss=(a==0).all(-1)
    print(which,np.percentile(a[~miss],[.5,5,50],axis=0))
    a=np.clip(a/10000.,0.002,1)
    h=np.load(D+f'{which}_dem.npy'); s=size/h.shape[0]; gy,gx=np.gradient(nd.gaussian_filter(h,1.),s)
    ci=(-gx*L[0]+gy*L[1]+L[2])/np.sqrt(1+gx*gx+gy*gy)   # north = -row
    c=.35; k=np.clip((L[2]+c)/(np.maximum(ci,0)+c),.6,1.9).astype(np.float32)
    k=np.asarray(Image.fromarray(k).resize((n,n),Image.BILINEAR)); a*=k[...,None]
    if miss.any(): a[miss]=[.025,.04,.035]
    x=np.clip(a*2.2,0,1); x=np.where(x<=.0031308,12.92*x,1.055*np.power(x,1/2.4)-.055); im=Image.fromarray((x*255+.5).astype(np.uint8))
    if which=='inner':
        for r in range(2):
            for q in range(2): im.crop((q*3072,r*3072,q*3072+3072,r*3072+3072)).save(G+f'{out}_{r}{q}.jpg',quality=86,subsampling=0)
        im.resize((1400,1400)).save(D+'prev.jpg')
        im.crop((3000,3000,4400,4400)).save(D+'prev2.jpg')
    else: im.save(G+out+'.jpg',quality=86)
