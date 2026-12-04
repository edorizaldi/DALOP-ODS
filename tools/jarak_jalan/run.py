import numpy as np, time, json
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
V0=40.0; ACC=V0/20.0; PEN_DERMAGA=7.5/60*V0; LIM=50.0
g=np.load('graph.npz'); lon,lat,kind=g['lon'],g['lat'],g['kind']; A,B,W,M=g['A'],g['B'],g['W'],g['M']
P=np.load('pts.npz'); KAL=['KALBAR','KALSELTENG','KALTIMRA']
plo=np.concatenate([P[f'{u}_lon'] for u in KAL]); pla=np.concatenate([P[f'{u}_lat'] for u in KAL]); nG=len(plo)
pk=P['pk']; nP=len(pk)
qlo=np.concatenate([plo,pk[:,1]]); qla=np.concatenate([pla,pk[:,2]])
def xy(lo,la): return np.c_[lo*111.32*np.cos(np.radians(la)), la*110.57]
from scipy.sparse.csgraph import connected_components
G0=csr_matrix((np.ones(len(A)),(A,B)),shape=(len(lon),len(lon))); nc,lab=connected_components(G0,directed=False); sz=np.bincount(lab)
big=sz[lab]>=300; print('komponen',nc,'simpul di komponen besar %.1f%%'%(big.mean()*100))
road=np.where((kind==0)&big)[0]; wat=np.where((kind==1)&big)[0]
Tr=cKDTree(xy(lon[road],lat[road])); Tw=cKDTree(xy(lon[wat],lat[wat]))
Q=xy(qlo,qla); dr,jr=Tr.query(Q); dw,jw=Tw.query(Q)
N0=len(lon); ext=N0+np.arange(len(qlo))
eA=list(ext); eB=list(road[jr]); eW=list(dr*ACC); eM=[4]*len(ext)
use=(dw<3)&(dw<dr)
eA+=list(ext[use]); eB+=list(wat[jw[use]]); eW+=list(dw[use]*ACC+PEN_DERMAGA); eM+=[5]*int(use.sum())
print('jarak ke jalan: median %.2f km, >2 km: %d gardu, >5 km: %d gardu; pakai akses sungai: %d'%(np.median(dr[:nG]),(dr[:nG]>2).sum(),(dr[:nG]>5).sum(),use[:nG].sum()))
A2=np.concatenate([A,np.array(eA,np.int32)]); B2=np.concatenate([B,np.array(eB,np.int32)]); W2=np.concatenate([W,np.array(eW,np.float32)]); M2=np.concatenate([M,np.array(eM,np.int8)])
N=N0+len(qlo)
def graph(mask):
    return csr_matrix((W2[mask].astype(np.float64)+1e-6,(A2[mask],B2[mask])),shape=(N,N))
Gall=graph(np.ones(len(A2),bool)); Groad=graph(np.isin(M2,[0,4]))
src=ext[nG:]; gidx=ext[:nG]
def run(Gm,srcs,lim,bs=6):
    out=np.full((len(srcs),nG),np.inf,np.float32); t=time.time()
    for s in range(0,len(srcs),bs):
        D=dijkstra(Gm,directed=False,indices=srcs[s:s+bs],limit=lim); out[s:s+bs]=D[:,gidx]
    print('dijkstra',len(srcs),'src %.0fs'%(time.time()-t)); return out
Dm=run(Gall,src,LIM)
np.save('D_all.npy',Dm)
Dr=run(Groad,src,LIM)
np.save('D_road.npy',Dr)
np.save('snap.npy',np.c_[dr,dw,use]); np.save('comp.npy',np.where(use,lab[wat[jw]],lab[road[jr]]))
