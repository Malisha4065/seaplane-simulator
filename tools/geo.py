import os,numpy as np
D=os.path.expanduser('~/data/');G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../game/locations/howe-sound/')
CE,CN=481868.,5482968.      # UTM 10N world centre
HI=65536.; HO=196608.       # inner / outer world size (m)
def grid(size,n):
    """pixel centre eastings, northings; row 0 = north"""
    s=size/n; e=CE-size/2+(np.arange(n)+.5)*s; return e,CN+size/2-(np.arange(n)+.5)*s
def bounds(size): return (CE-size/2,CN-size/2,CE+size/2,CN+size/2)
