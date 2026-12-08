# Kelas jalan OSM per way, urutan sama dengan ext.py (ways_<reg>.npz): 0 arteri (motorway/trunk/primary/secondary),
# 1 kolektor (tertiary), 2 lokal (unclassified/residential/service/living_street/road), 3 track, -1 bukan jalan
import osmium, numpy as np, re, sys
from array import array
REG=sys.argv[1]
ROAD={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','living_street','service','track','road'}
HC={'motorway':0,'trunk':0,'primary':0,'secondary':0,'motorway_link':0,'trunk_link':0,'primary_link':0,'secondary_link':0,'tertiary':1,'tertiary_link':1,'track':3}
hc=array('b')
class H(osmium.SimpleHandler):
    def way(self,w):
        t=w.tags; hw=t.get('highway'); ww=t.get('waterway')
        if hw in ROAD:
            if t.get('access') in ('no','private') and hw!='track': return
            c=HC.get(hw,2)
        elif ww in ('canal','river') or t.get('route')=='ferry': c=-1
        else: return
        try: pts=[(n.ref,n.lon,n.lat) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if len(pts)<2: return
        hc.append(c)
H().apply_file(f'{REG}.pbf',locations=True,idx='flex_mem')
a=np.frombuffer(hc,np.int8); md=np.load(f'ways_{REG}.npz')['md']
assert len(a)==len(md), (len(a),len(md)); assert ((a<0)==(md>=2)).all()
print(REG,'kelas',np.bincount(a[a>=0]),flush=True); np.save(f'hc_{REG}.npy',a)
