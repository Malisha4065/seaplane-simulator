import numpy as np,json
from PIL import Image
from scipy import ndimage as nd
from geo import *
os.makedirs(G,exist_ok=True)
def h16(H,p):
    q=np.clip(np.round((H+100)*20/4)*4,0,65535).astype(np.uint16)  # 0.2 m steps, 5cm units
    a=np.zeros(H.shape+(3,),np.uint8);a[...,0]=q>>8;a[...,1]=q&255
    return a
# ---- inner heights, sea & lakes
H=np.load(D+'inner_dem.npy'); lc=np.load(D+'inner_lc.npy')
w=(lc==80).astype(np.float32); w=nd.gaussian_filter(w,1.3).reshape(4096,2,4096,2).mean((1,3))
W=w>.5
lab,n=nd.label(W); ids=np.arange(1,n+1)
area=nd.sum_labels(W,lab,ids); 
sd=nd.distance_transform_edt(W)-nd.distance_transform_edt(~W)
sd=nd.gaussian_filter(sd.astype(np.float32),1.0)*16.
sea=np.zeros_like(W); lid=np.zeros(W.shape,np.uint8); lakes=[]
low=W&(H<6); l2,m=nd.label(low); a2=nd.sum_labels(low,l2,np.arange(1,m+1)); 
big=np.where(a2>20000)[0]+1; sea=np.isin(l2,big); print('sea comps',len(big),a2[big-1])
rest=W&~nd.binary_dilation(sea,iterations=3); l3,m=nd.label(rest); o=nd.find_objects(l3)
cand=[]
for i,s in enumerate(o):
    k=l3[s]==i+1; A=k.sum()
    if A<60: continue
    hv=H[s][k]; 
    if np.percentile(hv,85)-np.percentile(hv,15)>4: continue   # a river or slope, not a lake
    cand.append((A,i+1,float(np.median(hv))))
cand.sort(reverse=True); cand=cand[:200]
out=H.copy()
water_any=sea.copy()
land_s=~W
out=np.where(~sea,np.maximum(out,np.minimum(6.,0.35+np.maximum(-sd,0)*.05)),out)
for j,(A,i,lv) in enumerate(cand):
    s=o[i-1]; s=tuple(slice(max(0,q.start-4),min(4096,q.stop+4)) for q in s)
    k=l3[s]==i; dl=nd.binary_dilation(k,iterations=3)
    lv=max(lv,1.5); lid[s][k]=j+1
    di=nd.distance_transform_edt(k)*16
    ot=out[s]; ot[k]=lv-np.minimum(30,.4+di[k]*.12); ring=dl&~k; ot[ring]=np.maximum(ot[ring],lv+.5)
    rr=[int(s[1].start),int(s[0].start),int(s[1].stop),int(s[0].stop)]
    lakes.append(dict(id=j+1,level=round(lv,2),box=rr,cells=int(A)))
sdsea=nd.distance_transform_edt(sea)*16
out=np.where(sea,-np.minimum(60,.5+sdsea*.10),out)
print('lakes',len(lakes),lakes[:6]); print('max',out.max())
Image.fromarray(h16(out,0)).save(G+'height.png',compress_level=9)
lid[sea]=255
Image.fromarray(lid).save(G+'water.png')
np.save(D+'inner_h.npy',out.astype(np.float32)); np.save(D+'inner_w.npy',lid)
# ---- cover: R trees G built B snow/rock
def ch(v): return nd.gaussian_filter(v.astype(np.float32),.9).reshape(4096,2,4096,2).mean((1,3))
built=ch(lc==50); tree=ch((lc==10)); bare=ch((lc==60)|(lc==70)|(lc==100))
C=np.stack([tree,built,bare],-1); Image.fromarray((C*255).astype(np.uint8)).save(G+'cover.jpg',quality=82,subsampling=0)
# ---- outer
O=np.load(D+'outer_dem.npy'); ol=np.load(D+'outer_lc.npy'); ow=(ol==80).reshape(1024,2,1024,2).mean((1,3))>.5
os_=ow&(O<8); O=np.where(os_,-np.minimum(60,2+nd.distance_transform_edt(os_)*20),np.maximum(O,1.5))
Image.fromarray(h16(O,0)).save(G+'height_far.png',compress_level=9); np.save(D+'outer_h.npy',O)
json.dump(lakes,open(D+'lakes.json','w'))
