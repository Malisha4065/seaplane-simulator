# read one Sentinel band into the world grid:  bands.py inner|outer B04
import sys,numpy as np,rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from concurrent.futures import ThreadPoolExecutor
from geo import *
which,band=sys.argv[1:3]; size,n=(HI,6144) if which=='inner' else (HO,2048)
T=['DV_20220729_0','DV_20220729_1','DA_20220729_1','DA_20220729_0','EV_20220729_0','EV_20220729_1','EA_20220729_0','CV_20220729_0','CA_20220729_1',
 'DV_20240718_0','DA_20240718_0','EV_20240718_0','EA_20240718_0','CV_20240718_0','CA_20240718_0','CA_20240906_0','CV_20240906_0']
b=bounds(size)
def rd(t):
    s,d,k=t.split('_')
    if which=='inner' and s[0]=='C' : return None
    u=f'/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/10/U/{s}/{d[:4]}/{int(d[4:6])}/S2A_10U{s}_{d}_{k}_L2A/{band}.tif'
    with rasterio.open(u) as f, WarpedVRT(f,crs='EPSG:32610',transform=from_origin(b[0],b[3],size/n,size/n),width=n,height=n,resampling=Resampling.cubic if which=='inner' else Resampling.average,nodata=0) as v: return v.read(1)
import os
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MULTIPLEX='YES')
with ThreadPoolExecutor(6) as ex: R=list(ex.map(rd,T))
out=np.zeros((n,n),np.uint16)
for r in R:
    if r is not None: m=out==0; out[m]=r[m]
np.save(D+f'{which}_{band}.npy',out); print(which,band,np.percentile(out,[0,1,5,50,95,99.9]),(out==0).mean())
