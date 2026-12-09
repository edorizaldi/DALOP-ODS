# Jarak tempuh posko -> gardu (Dijkstra), usulan posko baru, tulis posko_jalan_<reg>.js
import numpy as np, json, sys, time, base64, os
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
REG=sys.argv[1]; REPO=os.environ.get('REPO','.')
# Bangka-Belitung ada di ekstrak Geofabrik Kalimantan, bukan Sumatera
UIDR={'kal':['KALBAR','KALSELTENG','KALTIMRA','BABEL'],'sum':['ACEH','SUMUT','SUMBAR','RKR','S2JB','LAMPUNG']}[REG]
V0=40.0; ACC=V0/20.0; PEN_DERMAGA=7.5/60*V0; LIM=50.0; RS=[20]; K=5
def js(p,key):
    s=open(os.path.join(REPO,p)).read(); i=s.index('=',s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))
glo=[];gla=[];gu=[];cnt=[]
for ui,u in enumerate(UIDR):
    c=0
    for f in js(f'hx_geo_{u}.js',f'"hx_geo_{u}"')['f']:
        fl=f[6] or []
        for i in range(0,len(fl),3):
            if not fl[i] or not fl[i+1] or fl[i+2]==-2: continue
            glo.append(fl[i]/1e5); gla.append(fl[i+1]/1e5); gu.append(ui); c+=1
    cnt.append(c)
plo=np.array(glo); pla=np.array(gla); gu=np.array(gu); nG=len(plo)
# skema 'kp' (cluster gardu): jumlah gardu dalam 10 km garis lurus tiap gardu; kuartil se-Sumkal (kedua wilayah):
#   dalam kota >= P75, perbatasan P25..P75, terpencil < P25; kepulauan = tidak ada rute darat ke posko mana pun (dihitung setelah graf)
#   batas jangkauan: dalam kota dan perbatasan 30 menit (20 km setara), terpencil dan kepulauan 60 menit (40 km setara)
def n10of(lo,la): P_=np.c_[lo*111.32*np.cos(np.radians(la)),la*110.57]; return cKDTree(P_).query_ball_point(P_,10,return_length=True)
n10=n10of(plo,pla); _o=[];_a=[]
for u in {'kal':['ACEH','SUMUT','SUMBAR','RKR','S2JB','LAMPUNG'],'sum':['KALBAR','KALSELTENG','KALTIMRA','BABEL']}[REG]:
    for f in js(f'hx_geo_{u}.js',f'"hx_geo_{u}"')['f']:
        fl=f[6] or []
        for i in range(0,len(fl),3):
            if fl[i] and fl[i+1] and fl[i+2]!=-2: _o.append(fl[i]/1e5); _a.append(fl[i+1]/1e5)
Q25,Q75=np.percentile(np.concatenate([n10,n10of(np.array(_o),np.array(_a))]),[25,75]); del _o,_a
CL=np.where(n10>=Q75,0,np.where(n10>=Q25,1,2)).astype(np.uint8); KMN=[30,30,60,60]
# bobot gangguan per gardu (posko_gangguan.js): w = (P + ALPHA*S) * tahunan * pelanggan per gardu, P/S = gangguan penyulang; ditambah kode G (lihat bawah)
ALPHA=0.15; BETA=1.0; GG=js('posko_gangguan.js','"posko_gangguan"'); KG=js('posko_kodeg.js','"posko_kodeg"'); wg=np.zeros(nG); gk=np.zeros(nG); k0=0
for ui,u in enumerate(UIDR):
    fs=js(f'hx_geo_{u}.js',f'"hx_geo_{u}"')['f']; ppg=GG['uid'][u]['ppg']; FU=GG['f'][u]; rows=[]
    for f in fs:
        fl=f[6] or []; nf=sum(1 for i in range(0,len(fl),3) if fl[i] and fl[i+1] and fl[i+2]!=-2); ps=FU.get(f[0]); rows.append((nf,ps,f[0]))
    lam=[ (ps[0]+ALPHA*ps[1])*GG['tahunan']/nf for nf,ps,_ in rows if ps and nf]; lm=float(np.mean(lam)) if lam else 0
    fgU=KG['fg'].get(u,{}); gmU=float(np.mean(list(fgU.values()))) if fgU else 0; a0=k0
    for nf,ps,fk in rows:
        v=((ps[0]+ALPHA*ps[1])*GG['tahunan'] if ps else lm*nf)*ppg; wg[k0:k0+nf]=v; gk[k0:k0+nf]=fgU.get(fk,gmU); k0+=nf
    # kode G (posko_kodeg.js, laporan per gardu per tahun): porsi setara dengan gangguan penyulang per UID, w = w_penyulang + BETA * g * (Σw_penyulang / Σg)
    sg=gk[a0:k0].sum()
    if sg>0: wg[a0:k0]+=BETA*gk[a0:k0]*(wg[a0:k0].sum()/sg)
PY=js('posko_yantek.js','"posko_yantek"'); pk=np.array([(i,p[5],p[6]) for i,p in enumerate(PY) if p[0] in UIDR]); nP=len(pk)
print(REG,'gardu',dict(zip(UIDR,cnt)),'posko',nP)
g=np.load(f'graph_{REG}.npz'); lon,lat,kind=g['lon'],g['lat'],g['kind']; A,B,W,M=g['A'],g['B'],g['W'],g['M']
N0=len(lon)
nc,lab=connected_components(csr_matrix((np.ones(len(A),np.int8),(A,B)),shape=(N0,N0)),directed=False); big=np.bincount(lab)[lab]>=300
def xy(lo,la): return np.c_[lo*111.32*np.cos(np.radians(la)), la*110.57]
road=np.where((kind==0)&big)[0]; wat=np.where((kind==1)&big)[0]
Tr=cKDTree(xy(lon[road],lat[road])); Tw=cKDTree(xy(lon[wat],lat[wat]))
qlo=np.concatenate([plo,pk[:,1]]); qla=np.concatenate([pla,pk[:,2]]); Q=xy(qlo,qla); dr,jr=Tr.query(Q); dw,jw=Tw.query(Q)
ext=N0+np.arange(len(qlo)); use=(dw<3)&(dw<dr)
A2=np.concatenate([A,ext,ext[use]]).astype(np.int32); B2=np.concatenate([B,road[jr],wat[jw[use]]]).astype(np.int32)
W2=np.concatenate([W,dr*ACC,dw[use]*ACC+PEN_DERMAGA]); M2=np.concatenate([M,np.full(len(ext),4),np.full(int(use.sum()),5)]).astype(np.int8)
print('jarak ke jalan: >2 km %d gardu, >5 km %d; akses sungai %d'%((dr[:nG]>2).sum(),(dr[:nG]>5).sum(),use[:nG].sum()))
N=N0+len(qlo)
# waktu tempuh per ruas (menit, tbuild.py); akses gardu/posko ke jalan 15 km/jam, ke sungai = km setara x 1,5
T2=np.concatenate([np.load(f'gtime_{REG}.npy'),dr*4.0,(dw[use]*ACC+PEN_DERMAGA)*1.5]); LIMT=400.0
def graph(mask,w=None): w=W2 if w is None else w; return csr_matrix((w[mask].astype(np.float64)+1e-6,(A2[mask],B2[mask])),shape=(N,N))
# jarak tempuh untuk jangkauan = km setara: waktu tempuh per kelas ruas (T2, menit) x V0/60, sehingga radius 20 km = 30 menit
WT=T2*(V0/60.0)
Gall=graph(np.ones(len(A2),bool),WT); Gt=graph(np.ones(len(A2),bool),T2); Groad=graph(np.isin(M2,[0,4]),WT)
src=ext[nG:]; gidx=ext[:nG]
_,comp=connected_components(graph(np.isin(M2,[0,1,4]),WT),directed=False)
CL[~np.isin(comp[gidx],np.unique(comp[src]))]=3; RG=np.array([m/1.5 for m in KMN])[CL]
print('cluster gardu (Q25 %.0f, Q75 %.0f):'%(Q25,Q75),{n:int((CL==i).sum()) for i,n in enumerate(['kota','perbatasan','terpencil','kepulauan'])})
def run(Gm,srcs,lim,cols,bs=4):
    out=np.full((len(srcs),len(cols)),np.inf,np.float32); t=time.time()
    for s in range(0,len(srcs),bs): out[s:s+bs]=dijkstra(Gm,directed=False,indices=srcs[s:s+bs],limit=lim)[:,cols]
    print(' dijkstra',len(srcs),'%.0fs'%(time.time()-t)); return out
Dm=run(Gall,src,LIM,gidx); nm=Dm.min(0)
Dr=run(Groad,src,LIM,gidx); viaw=(nm+0.05<Dr.min(0))&(nm<=LIM); del Dr
order=np.argsort(Dm,axis=0)[:K]; dK=np.take_along_axis(Dm,order,0); okK=np.isfinite(dK)&(dK<=LIM)
pid=pk[:,0].astype(int)
P5=np.where(okK,pid[order],65535).T.astype('<u2'); D5=np.where(okK,np.round(dK*10),0).T.astype('<u2')
Tm=run(Gt,src,LIMT,gidx); tK=np.take_along_axis(Tm,order,0); del Tm
T5=np.where(okK&np.isfinite(tK),np.minimum(np.round(tK*10),65534),65535).T.astype('<u2')
print('menit ke posko terdekat: median %.1f, p85 %.1f'%(np.median(tK[0][okK[0]]),np.percentile(tK[0][okK[0]],85)))
C=np.minimum(np.stack([(Dm<=R).sum(0) for R in RS],1),255).astype(np.uint8); CS=np.minimum((Dm<=RG[None,:]).sum(0),255).astype(np.uint8)
F=(viaw.astype(np.uint8)|((dr[:nG]>2).astype(np.uint8)*2))
r=np.pi/180
Sm=np.full(nG,np.inf)
for s in range(0,nP,64):
    y=pk[s:s+64,2][:,None]; x=pk[s:s+64,1][:,None]
    Sm=np.minimum(Sm,(2*6371*np.arcsin(np.sqrt(np.sin((y-pla)*r/2)**2+np.cos(pla*r)*np.cos(y*r)*np.sin((x-plo)*r/2)**2))).min(0))
for R in RS: print(R,'km: jarak tempuh %.1f%% | garis lurus %.1f%%'%((nm<=R).mean()*100,(Sm<=R).mean()*100),' '.join('%s %.1f/%.1f'%(u,(nm[gu==i]<=R).mean()*100,(Sm[gu==i]<=R).mean()*100) for i,u in enumerate(UIDR)))
print('rute terdekat lewat air:',viaw.sum())
del Dm
TAM={}; SISA={}; DN={}
for R in RS+['kp']:
    RV=RG if R=='kp' else np.full(nG,float(R)); RM=float(RV.max())
    un=np.where(~(nm<=RV))[0]; cell={}
    for k in un: cell.setdefault((round(pla[k]/0.05),round(plo[k]/0.05)),[]).append(k)
    ca=np.array([np.mean(pla[v]) for v in cell.values()]); cl=np.array([np.mean(plo[v]) for v in cell.values()])
    d1,j1=Tr.query(xy(cl,ca)); srcs=road[j1]; acc=d1*4.0*(V0/60.0); cov=[]; t=time.time()
    cols=gidx[un]; tcov=[]
    for s in range(0,len(srcs),4):
        Dc=dijkstra(Gall,directed=False,indices=srcs[s:s+4],limit=RM)[:,cols]
        for i in range(Dc.shape[0]):
            dd=Dc[i]+acc[s+i]; jj=np.where(dd<=RV[un])[0]; cov.append(dict(zip(jj.tolist(),dd[jj].tolist())))
        Tc=dijkstra(Gt,directed=False,indices=srcs[s:s+4],limit=LIMT)[:,cols]
        for i in range(Tc.shape[0]): tcov.append(Tc[i]+d1[s+i]*4.0)
    # usulan bertahap: lokasi dengan bobot gangguan x pelanggan terbesar dari gardu belum terjangkau (minimal 10 gardu)
    done=set(); tam=[]; wun=wg[un]; dnew=np.full(len(un),np.inf); tnew=np.full(len(un),np.inf)
    inv={}
    for ci,c in enumerate(cov):
        for j in c: inv.setdefault(j,[]).append(ci)
    remW=np.array([sum(wun[j] for j in c) for c in cov]); remN=np.array([len(c) for c in cov])
    while len(cov):
        sc=np.where(remN>=10,remW,-1.0); best=int(np.argmax(sc))
        if sc[best]<0: break
        m=[j for j in cov[best] if j not in done]
        for j,dv in cov[best].items():
            if dv<dnew[j]: dnew[j]=dv; tnew[j]=tcov[best][j]
        for j in m:
            done.add(j)
            for ci in inv[j]: remW[ci]-=wun[j]; remN[ci]-=1
        u=np.bincount(gu[un[m]],minlength=len(UIDR)).argmax()
        tam.append([round(float(ca[best]),5),round(float(cl[best]),5),UIDR[u],len(m),round(float(wun[m].sum()),1)])
    DN[str(R)]=(un,dnew,tnew)
    left=np.setdiff1d(np.arange(len(un)),list(done)); TAM[str(R)]=tam
    SISA[str(R)]={u:int((gu[un[left]]==i).sum()) for i,u in enumerate(UIDR)}
    print(R,'km: kandidat',len(cl),'usulan',len(tam),'menutup',len(done),'sisa',len(left),'%.0fs'%(time.time()-t))
b64=lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
off=np.cumsum([0]+cnt); out={'v':2,'reg':REG,'osm':f'{"Sumatera" if REG=="sum" else "Kalimantan"} OpenStreetMap 3 Des 2026','R':RS,'K':K,
 'asumsi':{'jalan':40,'track':20,'sungai_utama':25,'sungai_lain':10,'kanal':8,'kapal':20,'dermaga_menit':15,'penyeberangan_menit':30,'akses':20},'g':{},'tambah':TAM,'sisa':SISA,'S':{'kp':{'radius_km':10,'q':[float(Q25),float(Q75)],'menit':KMN,'cluster':['dalam kota','perbatasan','terpencil','kepulauan']}},'vt':{'kota':20,'lintas':50,'perbukitan':30,'desa':15},'bobot':{'alpha':ALPHA,'beta':BETA,'kodeg':KG['periode']},'jarak':'km setara = waktu tempuh per kelas ruas (menit) x 40/60'}
for i,u in enumerate(UIDR):
    a,b=off[i],off[i+1]; out['g'][u]={'n':int(b-a),'p':b64(P5[a:b]),'d':b64(D5[a:b]),'c':b64(C[a:b]),'f':b64(F[a:b]),'t':b64(T5[a:b]),'u':{},'r':b64(RG[a:b].astype(np.uint8)),'k':b64(CL[a:b]),'cs':b64(CS[a:b])}
    # jarak tempuh gardu belum terjangkau ke lokasi usulan terdekat (per radius): indeks gardu dalam UID (Uint32) dan km x10 (Uint16)
    for R in RS+['kp']:
        un,dn,tn=DN[str(R)]; m=(un>=a)&(un<b)&np.isfinite(dn)
        out['g'][u]['u'][str(R)]={'i':b64((un[m]-a).astype('<u4')),'d':b64(np.round(dn[m]*10).astype('<u2')),'t':b64(np.where(np.isfinite(tn[m]),np.minimum(np.round(tn[m]*10),65534),65535).astype('<u2'))}
s=f'window.__D=window.__D||{{}};window.__D["posko_jalan_{REG}"]='+json.dumps(out,separators=(',',':'))+';\n'
open(os.path.join(REPO,f'posko_jalan_{REG}.js'),'w').write(s); print('bytes',len(s))
