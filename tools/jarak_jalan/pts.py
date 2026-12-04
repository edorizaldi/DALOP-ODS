import json, numpy as np
R=''
KAL=['KALBAR','KALSELTENG','KALTIMRA']
def js(p,key):
    s=open(R+p).read(); i=s.index('=',s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))
G={}
for u in KAL:
    d=js(f'hx_geo_{u}.js',f'"hx_geo_{u}"'); lo=[];la=[]
    for f in d['f']:
        fl=f[6] or []
        for i in range(0,len(fl),3):
            if not fl[i] or not fl[i+1] or fl[i+2]==-2: continue
            lo.append(fl[i]/1e5); la.append(fl[i+1]/1e5)
    G[u]=(np.array(lo),np.array(la)); print(u,len(lo))
P=js('posko_yantek.js','"posko_yantek"')
pk=[(i,p[5],p[6]) for i,p in enumerate(P) if p[0] in KAL]
print('posko kal',len(pk),'total',len(P))
np.savez('pts.npz',**{f'{u}_lon':G[u][0] for u in KAL},**{f'{u}_lat':G[u][1] for u in KAL},pk=np.array(pk))
