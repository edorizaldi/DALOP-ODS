import osmium, numpy as np, sys, collections, pickle
ROAD={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','living_street','service','track','road'}
WAT={'river','canal'}
cnt=collections.Counter()
ways=[]  # (mode, name, width, [(id,lon,lat)])
class H(osmium.SimpleHandler):
    def way(self,w):
        t=w.tags; hw=t.get('highway'); ww=t.get('waterway'); rt=t.get('route')
        if hw in ROAD:
            if t.get('access') in ('no','private') and hw!='track': return
            m='road'; cnt['road:'+hw]+=1
        elif ww in WAT: m=ww; cnt['w:'+ww]+=1
        elif rt=='ferry': m='ferry'; cnt['ferry']+=1
        else: return
        try: pts=[(n.ref,n.lon,n.lat) for n in w.nodes]
        except osmium.InvalidLocationError: return
        ways.append((m,t.get('name',''),(hw if m=='road' else t.get('width','')),pts))
h=H(); h.apply_file('kal.pbf',locations=True,idx='flex_mem')
print(cnt.most_common()); print(len(ways), sum(len(w[3]) for w in ways))
pickle.dump(ways,open('ways.pkl','wb'))
