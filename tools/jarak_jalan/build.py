# Graf: biaya = km setara jalan (waktu tempuh x 40 km/jam)
import numpy as np, sys
from scipy.spatial import cKDTree
REG=sys.argv[1]; V0=40.0
SPD=np.array([40,20,25,10,8,20],float)   # jalan, track, sungai utama, sungai lain, kanal, kapal penyeberangan
PEN_DERMAGA=7.5/60*V0; PEN_FERRY=15/60*V0; ACC=V0/20.0
w=np.load(f'ways_{REG}.npz'); ids,lon,lat,off,md=w['ids'],w['lon'],w['lat'],w['off'],w['md']
pm=np.repeat(md,np.diff(off))                       # mode per titik
grp=np.where(pm<=1,0,np.where(pm==5,2,1))           # 0 jalan, 1 air, 2 kapal
key=ids*4+grp
uk,inv=np.unique(key,return_inverse=True); N=len(uk)
nlon=np.zeros(N); nlat=np.zeros(N); nlon[inv]=lon; nlat[inv]=lat; kind=(uk%4).astype(np.int8)
nxt=np.ones(len(ids),bool); nxt[off[1:]-1]=False; i=np.where(nxt)[0]
r=np.pi/180
def hv(x1,y1,x2,y2): return 2*6371*np.arcsin(np.sqrt(np.sin((y2-y1)*r/2)**2+np.cos(y1*r)*np.cos(y2*r)*np.sin((x2-x1)*r/2)**2))
L=hv(lon[i],lat[i],lon[i+1],lat[i+1]); A=inv[i]; B=inv[i+1]; W=L*V0/SPD[pm[i]]; M=grp[i].astype(np.int8)
def xy(lo,la): return np.c_[lo*111.32*np.cos(np.radians(la)), la*110.57]
road=np.where(kind==0)[0]; wat=np.where(kind==1)[0]
Tr=cKDTree(xy(nlon[road],nlat[road]))
ismaj=np.zeros(N,bool); ismaj[inv[pm==2]]=True
d,j=Tr.query(xy(nlon[wat],nlat[wat]),distance_upper_bound=0.6); ok=np.isfinite(d)&((d<=0.25)|ismaj[wat])
eA=[wat[ok]]; eB=[road[j[ok]]]; eW=[PEN_DERMAGA+d[ok]*ACC]
fe=np.unique(np.concatenate([inv[off[:-1][md==5]],inv[off[1:][md==5]-1]]))
d,j=Tr.query(xy(nlon[fe],nlat[fe]),distance_upper_bound=0.5); ok=np.isfinite(d); eA.append(fe[ok]); eB.append(road[j[ok]]); eW.append(PEN_FERRY+d[ok]*ACC)
Tw=cKDTree(xy(nlon[wat],nlat[wat])); d,j=Tw.query(xy(nlon[fe],nlat[fe]),distance_upper_bound=0.2); ok=np.isfinite(d); eA.append(fe[ok]); eB.append(wat[j[ok]]); eW.append(PEN_FERRY+d[ok]*ACC)
eA=np.concatenate(eA);eB=np.concatenate(eB);eW=np.concatenate(eW)
print(REG,'simpul',N,'ruas',len(A),'transfer',len(eA))
np.savez(f'graph_{REG}.npz',lon=nlon,lat=nlat,kind=kind,A=np.concatenate([A,eA]).astype(np.int32),B=np.concatenate([B,eB]).astype(np.int32),W=np.concatenate([W,eW]).astype(np.float32),M=np.concatenate([M,np.full(len(eA),3,np.int8)]))
