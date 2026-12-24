import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from geo import *
import glob,sys
def mos(z):
    f=[tuple(map(int,os.path.basename(p)[:-4].split('_'))) for p in glob.glob(D+f'dem/{z}_*.png')]
    x0=min(a[1] for a in f);y0=min(a[2] for a in f);x1=max(a[1] for a in f);y1=max(a[2] for a in f)
    M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
    for _,x,y in f:
        a=np.asarray(Image.open(D+f'dem/{z}_{x}_{y}.png').convert('RGB')).astype(np.float32); M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return M,x0,y0
tr=Transformer.from_crs(32610,4326,always_xy=True)
for name,z,size,n in [('inner',13,HI,4096),('outer',10,HO,1024)]:
    M,x0,y0=mos(z); e,no=grid(size,n)
    k=n//128+1; ge=np.linspace(e[0],e[-1],k*2);gn=np.linspace(no[0],no[-1],k*2)
    lo,la=tr.transform(*np.meshgrid(ge,gn)); r=np.radians(la)
    px=((lo+180)/360*2**z-x0)*256-.5; py=((1-np.arcsinh(np.tan(r))/np.pi)/2*2**z-y0)*256-.5
    ii=np.linspace(0,k*2-1,n); g=np.meshgrid(ii,ii,indexing='ij')
    X=map_coordinates(px,g,order=1);Y=map_coordinates(py,g,order=1)
    H=map_coordinates(M,[Y,X],order=1,mode='nearest').astype(np.float32); np.save(D+f'{name}_dem.npy',H); print(name,H.min(),H.max(),flush=True)
