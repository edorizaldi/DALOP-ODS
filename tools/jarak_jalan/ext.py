# Ambil jalan, sungai, penyeberangan dari OSM -> array ringkas (hemat memori)
import osmium, numpy as np, re, sys
from array import array
REG=sys.argv[1]
ROAD={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','living_street','service','track','road'}
MAJOR=re.compile(r'\b(Kapuas|Mahakam|Barito|Kayan|Kahayan|Katingan|Mentaya|Seruyan|Melawi|Landak|Sembakung|Jelai|Pawan|Lamandau|Arut|Sebangau|Kelay|Segah|Berau|Sesayap|Malinau|Murung|Teweh|Negara|Martapura|Sambas|Sekadau|Sekayam|Ketungau|Pinoh|Belayan|Kedang Kepala|Kedang Pahu|Telen|Kusan|Kendilo|Rungan|Kumai|Kotawaringin|Bulungan|Tabalong|Kualan|Semuntai'
 r'|Musi|Batang ?Hari|Batanghari|Siak|Kampar|Indragiri|Kuantan|Rokan|Komering|Ogan|Lematang|Rawas|Rupit|Lalan|Banyuasin|Tulang ?Bawang|Mesuji|Sekampung|Seputih|Asahan|Barumun|Bila|Panai|Kualuh|Wampu|Batang ?Toru|Batang ?Gadis|Tembesi|Merangin|Tungkal|Pengabuan|Mendahara|Reteh|Gaung|Cenaku|Batang ?Kuis|Peusangan|Tamiang|Krueng Aceh|Jambo Aye|Singkil|Alas|Simpang Kiri|Simpang Kanan|Kerinci|Air Hitam|Kumpeh|Pelalawan)\b', re.I)
MODE={'road':0,'track':1,'major':2,'river':3,'canal':4,'ferry':5}
ids=array('q'); lo=array('d'); la=array('d'); off=array('q',[0]); md=array('b')
class H(osmium.SimpleHandler):
    def way(self,w):
        t=w.tags; hw=t.get('highway'); ww=t.get('waterway')
        if hw in ROAD:
            if t.get('access') in ('no','private') and hw!='track': return
            m='track' if hw=='track' else 'road'
        elif ww=='canal': m='canal'
        elif ww=='river':
            wv=None
            try: wv=float(t.get('width',''))
            except: pass
            m='major' if (MAJOR.search(t.get('name','') or '') or (wv is not None and wv>=40)) else 'river'
        elif t.get('route')=='ferry': m='ferry'
        else: return
        try: pts=[(n.ref,n.lon,n.lat) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if len(pts)<2: return
        for r,x,y in pts: ids.append(r); lo.append(x); la.append(y)
        off.append(len(ids)); md.append(MODE[m])
H().apply_file(f'{REG}.pbf',locations=True,idx='flex_mem')
md_=np.frombuffer(md,np.int8); print(REG,'ways',len(md),'points',len(ids),'per mode',np.bincount(md_,minlength=6))
np.savez(f'ways_{REG}.npz',ids=np.frombuffer(ids,np.int64),lon=np.frombuffer(lo),lat=np.frombuffer(la),off=np.frombuffer(off,np.int64),md=md_)
