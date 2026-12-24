# Overture building footprints for the Howe Sound area -> parquet
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq, os, time, re, sys
from concurrent.futures import ThreadPoolExecutor
W,S,E,N=-123.70,49.20,-122.80,49.80
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or None)
sel=fs.FileSelector('overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building/')
files=[f.path for f in s3.get_file_info(sel)]
print(len(files),flush=True);t=time.time()
cols=['id','bbox','height','num_floors','class','geometry']
flt=(pc.field('bbox','xmin')<E)&(pc.field('bbox','xmax')>W)&(pc.field('bbox','ymin')<N)&(pc.field('bbox','ymax')>S)
def one(p):
    try:
        m=pq.ParquetFile(p,filesystem=s3); md=m.metadata; names={md.schema.column(i).path:i for i in range(md.num_columns)}
        out=[]
        for g in range(md.num_row_groups):
            rg=md.row_group(g); st=lambda n:rg.column(names['bbox.'+n]).statistics
            if st('xmin').min<E and st('xmax').max>W and st('ymin').min<N and st('ymax').max>S: out.append(g)
        return (p,out)
    except Exception as e: return (p,repr(e))
with ThreadPoolExecutor(48) as ex: r=list(ex.map(one,files))
hit=[x for x in r if x[1]]; print(hit[:8],time.time()-t,flush=True)
import pyarrow as pa
def rd(a):
    p,g=a; return pq.ParquetFile(p,filesystem=s3).read_row_group(g,columns=cols).filter(flt)
jobs=[(p,g) for p,gs in hit if isinstance(gs,list) for g in gs]
print(len(jobs),flush=True)
with ThreadPoolExecutor(8) as ex: ts=list(ex.map(rd,jobs))
T=pa.concat_tables(ts); print(T.num_rows,time.time()-t); pq.write_table(T,os.path.expanduser('~/data/bld.parquet'))
