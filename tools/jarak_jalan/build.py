# Graf jarak tempuh Kalimantan: jalan + sungai + penyeberangan. Biaya = km setara jalan (waktu tempuh x 40 km/jam).
import pickle, math, numpy as np, re, json, sys
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
V0 = 40.0  # km/jam, kecepatan acuan di jalan
MAJOR = re.compile(r'\b(Kapuas|Mahakam|Barito|Kayan|Kahayan|Katingan|Mentaya|Seruyan|Melawi|Landak|Sembakung|Jelai|Pawan|Lamandau|Arut|Sebangau|Kelay|Segah|Berau|Sesayap|Malinau|Murung|Teweh|Negara|Martapura|Sambas|Sekadau|Sekayam|Ketungau|Pinoh|Belayan|Kedang Kepala|Kedang Pahu|Telen|Kusan|Kendilo|Rungan|Kumai|Kotawaringin|Bulungan|Tabalong|Kualan|Semuntai)\b', re.I)
SPD = {'road': V0, 'track': 20.0, 'major': 25.0, 'river': 10.0, 'canal': 8.0, 'ferry': 20.0}
PEN_DERMAGA = 7.5/60*V0     # 7,5 menit tiap pindah jalan <-> perahu (naik + turun = 15 menit)
PEN_FERRY = 15/60*V0        # 15 menit tiap ujung penyeberangan (tunggu + naik/turun = 30 menit)
ACC = V0/20.0               # akses dari titik ke jaringan (di luar jalan) dihitung 20 km/jam
ways = pickle.load(open('ways.pkl','rb'))
idx = {}; lon=[]; lat=[]; kind=[]   # kind: 0 jalan, 1 air, 2 ferry
def nid(g, oid, x, y):
    k=(g,oid); i=idx.get(k)
    if i is None: i=idx[k]=len(lon); lon.append(x); lat.append(y); kind.append(g)
    return i
A=[];B=[];W=[];M=[]  # M: 0 jalan,1 sungai,2 ferry,3 transfer
def hv(x1,y1,x2,y2):
    r=math.pi/180; a=math.sin((y2-y1)*r/2)**2+math.cos(y1*r)*math.cos(y2*r)*math.sin((x2-x1)*r/2)**2; return 2*6371*math.asin(math.sqrt(a))
ferry_ends=[]; majn=set()
from collections import Counter; mk=Counter()
for m,name,wd,pts in ways:
    if m=='road':
        g=0; sp = SPD['track'] if wd=='track' else SPD['road']
    elif m=='ferry': g=2; sp=SPD['ferry']
    else:
        g=1
        if m=='canal': sp=SPD['canal']; cls='canal'
        else:
            wv=None
            try: wv=float(wd)
            except: pass
            big = bool(MAJOR.search(name or '')) or (wv is not None and wv>=40)
            sp=SPD['major'] if big else SPD['river']; cls='major' if big else 'river'
        mk[cls]+=1
    ids=[nid(g,o,x,y) for o,x,y in pts]
    if g==1 and sp==SPD['major']: majn.update(ids)
    for (i,j),(p,q) in zip(zip(ids,ids[1:]),zip(pts,pts[1:])):
        d=hv(p[1],p[2],q[1],q[2]); A.append(i);B.append(j);W.append(d*V0/sp);M.append(g)
    if g==2: ferry_ends += [ids[0], ids[-1]]
print('river classes',mk)
# track lebih lambat: tandai ulang biaya jalan track (pakai info di ways)
lon=np.array(lon);lat=np.array(lat);kind=np.array(kind,np.int8)
print('nodes',len(lon),'edges',len(A))
def xy(lo,la): return np.c_[lo*111.32*np.cos(np.radians(la)), la*110.57]
road=np.where(kind==0)[0]; wat=np.where(kind==1)[0]
Tr=cKDTree(xy(lon[road],lat[road]))
# transfer air <-> jalan (dermaga) dalam 200 m
ismaj=np.zeros(len(lon),bool); ismaj[list(majn)]=True
d,j=Tr.query(xy(lon[wat],lat[wat]),distance_upper_bound=0.6)
ok=np.isfinite(d)&((d<=0.25)|ismaj[wat]); nT=0
for wi,dd,rj in zip(wat[ok],d[ok],j[ok]): A.append(wi);B.append(road[rj]);W.append(PEN_DERMAGA+dd*ACC);M.append(3); nT+=1
# ujung penyeberangan -> jalan (500 m) atau sungai (200 m)
Tw=cKDTree(xy(lon[wat],lat[wat]))
fe=np.array(sorted(set(ferry_ends)))
d,j=Tr.query(xy(lon[fe],lat[fe]),distance_upper_bound=0.5)
for fi,dd,rj in zip(fe,d,j):
    if np.isfinite(dd): A.append(fi);B.append(road[rj]);W.append(PEN_FERRY+dd*ACC);M.append(3)
d,j=Tw.query(xy(lon[fe],lat[fe]),distance_upper_bound=0.2)
for fi,dd,wj in zip(fe,d,j):
    if np.isfinite(dd): A.append(fi);B.append(wat[wj]);W.append(PEN_FERRY+dd*ACC);M.append(3)
print('transfer air-jalan',nT)
np.savez('graph.npz',lon=lon,lat=lat,kind=kind,A=np.array(A,np.int32),B=np.array(B,np.int32),W=np.array(W,np.float32),M=np.array(M,np.int8))
