import pyarrow.parquet as pq,numpy as np,shapely
from pyproj import Transformer
from PIL import Image
from geo import *
T=pq.read_table(D+'bld.parquet'); g=shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False))
h=T['height'].to_numpy(zero_copy_only=False).astype(float); f=T['num_floors'].to_numpy(zero_copy_only=False).astype(float); cl=np.array(T['class'].to_pylist(),dtype=object)
tr=Transformer.from_crs(4326,32610,always_xy=True)
g=shapely.transform(g,lambda c:np.column_stack(tr.transform(c[:,0],c[:,1])))
A=shapely.area(g); print(len(g),'height known',np.isfinite(h).mean(),'floors',np.isfinite(f).mean(),np.nanmax(h))
r=shapely.oriented_envelope(g); keep=(A>25)&(shapely.get_type_id(r)==3); g,A,h,f,r,cl=[v[keep] for v in (g,A,h,f,r,cl)]
c=shapely.get_coordinates(shapely.get_exterior_ring(r)).reshape(-1,5,2)
e1=c[:,1]-c[:,0];e2=c[:,2]-c[:,1];l1=np.hypot(*e1.T);l2=np.hypot(*e2.T);cen=c[:,:4].mean(1)
k=np.sqrt(np.clip(A/(l1*l2),.45,1)); sw=l1<l2
w=np.where(sw,l2,l1)*k; d=np.where(sw,l1,l2)*k; e=np.where(sw[:,None],e2,e1); ang=np.arctan2(e[:,1],e[:,0])%np.pi
rng=np.random.default_rng(1); hh=np.where(np.isfinite(h),h,np.where(np.isfinite(f),f*3.2,np.where(A<60,3.,np.where(A<450,6+rng.random(len(A))*2.5,8.+rng.random(len(A))*3))))
x=cen[:,0]-CE; z=-(cen[:,1]-CN); ok=(abs(x)<HI/2-50)&(abs(z)<HI/2-50)&(w<600)
hgt=np.load(D+'inner_h.npy'); ix=((x+HI/2)/16).astype(int).clip(0,4095); iz=((z+HI/2)/16).astype(int).clip(0,4095)
ok&=hgt[iz,ix]>-1.5
x,z,w,d,ang,hh=[v[ok] for v in (x,z,w,d,ang,hh)]
print(len(x),'towers>40m',(hh>40).sum(),hh.max())
# sort by 1024 m chunk; 12 bytes each -> 4 RGB texels: x16 z16 w8(2m) d8 ang8 h8(+hi)
cx=((x+HI/2)//1024).astype(int);cz=((z+HI/2)//1024).astype(int);o=np.lexsort((-hh,cx,cz)); x,z,w,d,ang,hh=[v[o] for v in (x,z,w,d,ang,hh)]
q=lambda v:np.clip(np.round(v),0,65535).astype(np.uint16)
b=np.zeros((len(x),12),np.uint8)
for i,v in enumerate((q(x+HI/2),q(z+HI/2),q(w*10),q(d*10),q(ang/np.pi*65535),q(hh*10))): b[:,2*i]=v>>8;b[:,2*i+1]=v&255
W=1024;H=-(-len(b)*4//W); im=np.zeros(W*H*3,np.uint8); im[:b.size]=b.ravel(); Image.fromarray(im.reshape(H,W,3)).save(G+'buildings.png',compress_level=9)
import json;json.dump(len(b),open(D+'nb.json','w'));print(len(b))
