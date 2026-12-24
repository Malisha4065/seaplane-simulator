import rasterio,numpy as np
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from geo import *
B='/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif'
def rd(t,size,n):
    b=bounds(size)
    with rasterio.open(B%t) as f, WarpedVRT(f,crs='EPSG:32610',transform=from_origin(b[0],b[3],size/n,size/n),width=n,height=n,resampling=Resampling.nearest,nodata=0) as v:return v.read(1)
a=np.maximum(rd('N48W126',HI,8192),rd('N48W123',HI,8192)); np.save(D+'inner_lc.npy',a); print(np.unique(a,return_counts=True))
o=np.maximum.reduce([rd(t,HO,2048) for t in ('N48W126','N48W123')]); np.save(D+'outer_lc.npy',o); print(np.unique(o,return_counts=True))
