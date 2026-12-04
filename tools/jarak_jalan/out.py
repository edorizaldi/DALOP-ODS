import numpy as np, json, time
exec(open('run.py').read().split("Dm=run(")[0])
Dm=np.load('D_all.npy'); Dr=np.load('D_road.npy'); comp=np.load('comp.npy')
gu=np.concatenate([[i]*len(P[f'{x}_lon']) for i,x in enumerate(KAL)])
RS=[20,30,40,50]; K=5
order=np.argsort(Dm,axis=0)[:K]           # K posko terdekat per gardu
dK=np.take_along_axis(Dm,order,0)
pid=pk[:,0].astype(int)
P5=np.where(np.isfinite(dK)&(dK<=50),pid[order],-1).T; D5=np.where(P5>=0,np.round(dK.T*10),0).astype(int)
C=np.stack([(Dm<=R).sum(0) for R in RS],1)
nm=Dm.min(0); flag=((nm+0.05<Dr.min(0))&(nm<=50)).astype(int) | ((dr[:nG]>2)*2)
# usulan posko baru per radius (greedy, sama seperti di dashboard tetapi dengan jarak tempuh)
TAM={}; SISA={}
for R in RS:
    un=np.where(~(nm<=R))[0]
    cell={}
    for k in un: c=(round(pla[k]/0.05),round(plo[k]/0.05)); cell.setdefault(c,[]).append(k)
    cands=[(np.mean(pla[v]),np.mean(plo[v])) for v in cell.values()]
    cl=np.array([c[1] for c in cands]); ca=np.array([c[0] for c in cands])
    cq=xy(cl,ca); d1,j1=Tr.query(cq)
    # simpul kandidat: simpul jalan terdekat (akses dihitung)
    srcs=road[j1]; acc=d1*ACC
    cov=[]; t=time.time()
    for s in range(0,len(srcs),8):
        Dc=dijkstra(Gall,directed=False,indices=srcs[s:s+8],limit=R)[:,gidx][:,un]
        for i in range(Dc.shape[0]): cov.append(set(np.where(Dc[i]+acc[s+i]<=R)[0]))
    done=set(); tam=[]
    while True:
        best=max(range(len(cov)),key=lambda i:len(cov[i]-done)) if cov else None
        if best is None: break
        m=cov[best]-done
        if len(m)<10: break
        done|=m; u=np.bincount(gu[un[list(m)]],minlength=3).argmax()
        tam.append([round(float(ca[best]),5),round(float(cl[best]),5),KAL[u],len(m)])
    TAM[R]=tam; left=np.setdiff1d(np.arange(len(un)),list(done))
    SISA[R]={KAL[i]:int((gu[un[left]]==i).sum()) for i in range(3)}
    print(R,'kandidat',len(cands),'usulan',len(tam),'menutup',len(done),'sisa',len(left),'%.0fs'%(time.time()-t))
off=np.cumsum([0]+[len(P[f'{x}_lon']) for x in KAL])
out={'v':1,'osm':'kalimantan-261203 (OpenStreetMap)','uids':KAL,'R':RS,'K':K,
 'asumsi':{'jalan':40,'track':20,'sungai_utama':25,'sungai_lain':10,'kanal':8,'kapal':20,'dermaga_menit':15,'penyeberangan_menit':30,'akses':20},
 'g':{}, 'tambah':{str(R):TAM[R] for R in RS}, 'sisa':{str(R):SISA[R] for R in RS}}
for i,u in enumerate(KAL):
    a,b=off[i],off[i+1]
    out['g'][u]={'n':int(b-a),'p':P5[a:b].ravel().tolist(),'d':D5[a:b].ravel().tolist(),'c':np.minimum(C[a:b],255).ravel().tolist(),'f':flag[a:b].tolist()}
s='window.__D=window.__D||{};window.__D["posko_jalan"]='+json.dumps(out,separators=(',',':'))+';\n'
open('posko_jalan.js','w').write(s); print('bytes',len(s))
