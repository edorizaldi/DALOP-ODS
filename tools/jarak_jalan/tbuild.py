# Waktu tempuh per ruas graf (menit), urutan sama dengan graph_<reg>.npz (build.py). Kelas kecepatan:
#  kota padat 20 km/jam: semua jalan di wilayah >= 600 gardu dalam 10 km, dan jalan lokal di wilayah >= 150 gardu dalam 10 km
#  lintas antar kota 50 km/jam: jalan arteri (motorway/trunk/primary/secondary) di luar wilayah padat
#  perbukitan 30 km/jam: jalan arteri berkelok (panjang ruas 2 km >= 1,4 x garis lurus) dan jalan kolektor (tertiary)
#  jalan rusak/desa 15 km/jam: jalan lokal di luar kota, track, dan akses gardu ke jalan terdekat
#  sungai, kanal, penyeberangan: kecepatan dan waktu tunggu tetap seperti build.py (menit = km setara x 60/40)
import numpy as np, sys, os, json
from scipy.signal import fftconvolve
REG=sys.argv[1]; REPO=os.environ.get('REPO','.')
UIDR={'kal':['KALBAR','KALSELTENG','KALTIMRA','BABEL'],'sum':['ACEH','SUMUT','SUMBAR','RKR','S2JB','LAMPUNG']}[REG]
def js(p,key):
    s=open(os.path.join(REPO,p)).read(); i=s.index('=',s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))
glo=[];gla=[]
for u in UIDR:
    for f in js(f'hx_geo_{u}.js',f'"hx_geo_{u}"')['f']:
        fl=f[6] or []
        for i in range(0,len(fl),3):
            if not fl[i] or not fl[i+1] or fl[i+2]==-2: continue
            glo.append(fl[i]/1e5); gla.append(fl[i+1]/1e5)
glo=np.array(glo); gla=np.array(gla)
w=np.load(f'ways_{REG}.npz'); ids,lon,lat,off,md=w['ids'],w['lon'],w['lat'],w['off'],w['md']; hc=np.load(f'hc_{REG}.npy')
g=np.load(f'graph_{REG}.npz'); W=g['W']; nE=len(W)
pm=np.repeat(md,np.diff(off)); ph=np.repeat(hc,np.diff(off)); wid=np.repeat(np.arange(len(md)),np.diff(off))
nxt=np.ones(len(ids),bool); nxt[off[1:]-1]=False; i=np.where(nxt)[0]
r=np.pi/180
def hv(x1,y1,x2,y2): return 2*6371*np.arcsin(np.sqrt(np.sin((y2-y1)*r/2)**2+np.cos(y1*r)*np.cos(y2*r)*np.sin((x2-x1)*r/2)**2))
L=hv(lon[i],lat[i],lon[i+1],lat[i+1]); assert len(i)<=nE
# kepadatan gardu dalam 10 km di titik tengah ruas (grid 1 km, jumlah dalam lingkaran r=10 km)
la0=np.radians(np.mean(gla)); X=lambda lo: lo*111.32*np.cos(la0); Y=lambda la: la*110.57
mx,my=X(lon[i]+lon[i+1])/2,Y(lat[i]+lat[i+1])/2; x0,y0=min(mx.min(),X(glo).min())-12,min(my.min(),Y(gla).min())-12
nx=int(max(mx.max(),X(glo).max())-x0)+13; ny=int(max(my.max(),Y(gla).max())-y0)+13
H=np.zeros((ny,nx)); np.add.at(H,((Y(gla)-y0).astype(int),(X(glo)-x0).astype(int)),1)
yy,xx=np.mgrid[-10:11,-10:11]; Kd=((xx**2+yy**2)<=100).astype(float)
Dn=np.rint(fftconvolve(H,Kd,mode='same')); dens=Dn[(my-y0).astype(int),(mx-x0).astype(int)]
# ruas arteri berkelok: per potongan 2 km sepanjang way, panjang jalan / garis lurus >= 1,4
ew=wid[i]; cum=np.zeros(len(i)); 
cs=np.cumsum(L); st=np.r_[0,np.flatnonzero(np.diff(ew))+1]; base=np.repeat(cs[st]-L[st],np.diff(np.r_[st,len(i)])); cum=cs-base
ch=(cum//2.0).astype(np.int64); key=ew.astype(np.int64)*100000+ch
uk,first,inv=np.unique(key,return_index=True,return_inverse=True); last=np.r_[first[1:],len(i)]-1
plen=np.bincount(inv,weights=L); chord=hv(lon[i[first]],lat[i[first]],lon[i[last]+1],lat[i[last]+1])
wind=((plen>=1.0)&(plen>=1.4*np.maximum(chord,1e-3)))[inv]
seg=ph[i]; road=pm[i]<=1
V=np.full(len(i),15.0)
V[seg==0]=np.where(wind[seg==0],30,50); V[seg==1]=30
V[(seg==2)&(dens>=150)]=20; V[road&(seg!=3)&(dens>=600)]=20; V[seg==3]=15
T=np.empty(nE,np.float32); T[:len(i)]=np.where(road,L/V*60,W[:len(i)]*1.5); T[len(i):]=W[len(i):]*1.5
lab=np.select([~road,(V==20),(V==50),(V==30)],[4,0,1,2],3)
print(REG,'ruas',len(i),'km per kelas [kota, lintas, perbukitan, desa, air]',np.round(np.bincount(lab,weights=L,minlength=5)).astype(int),
  'arteri berkelok %.1f%%'%(100*(wind&(seg==0)).sum()/max(1,(seg==0).sum())))
np.save(f'gtime_{REG}.npy',T)
