import os,sys,math,urllib.request
from concurrent.futures import ThreadPoolExecutor
D=os.path.expanduser('~/data/dem');os.makedirs(D,exist_ok=True)
def tx(lon,z):return int((lon+180)/360*2**z)
def ty(lat,z):r=math.radians(lat);return int((1-math.asinh(math.tan(r))/math.pi)/2*2**z)
J=[]
for z,W,S,E,N in [(13,-123.72,49.18,-122.78,49.82),(10,-124.75,48.55,-121.75,50.45)]:
    for x in range(tx(W,z),tx(E,z)+1):
        for y in range(ty(N,z),ty(S,z)+1): J.append((z,x,y))
def g(j):
    p=f'{D}/{j[0]}_{j[1]}_{j[2]}.png'
    if os.path.exists(p):return
    for k in range(4):
        try:
            b=urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%j,timeout=30).read();open(p,'wb').write(b);return
        except Exception as e: err=e
    print(j,err)
with ThreadPoolExecutor(32) as ex:list(ex.map(g,J))
print(len(J))
