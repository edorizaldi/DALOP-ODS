# Rencana listrik desa (lisdes) -> posko_lisdes.js untuk proyeksi Optimasi Posko.
#   python3 build_lisdes.py DATA_LOKASI_LISDES_S.D_2029.xlsx [REPO]
# Sumber: sheet GAB (satu baris per desa/dusun). Hanya 10 UID Sumkal dan tahun roadmap > 2026.
# Desa GRID dengan gardu > 0 menjadi titik permintaan; perluasan JTR (gardu 0) dan mini grid dicatat sebagai ringkasan.
import sys, os, json, math, re
import numpy as np, pandas as pd
from scipy.spatial import cKDTree

XL = sys.argv[1]; REPO = sys.argv[2] if len(sys.argv) > 2 else '.'
UIDS = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA']
MAP = {'UID ACEH': 'ACEH', 'UID SUMUT': 'SUMUT', 'UID SUMBAR': 'SUMBAR', 'UID RKR': 'RKR', 'UID S2JB': 'S2JB', 'UIW BABEL': 'BABEL', 'UID BABEL': 'BABEL',
       'UID LAMPUNG': 'LAMPUNG', 'UID KALBAR': 'KALBAR', 'UID KALSELTENG': 'KALSELTENG', 'UID KALTIMRA': 'KALTIMRA'}
KNN = 20

def js(p, key):
    s = open(os.path.join(REPO, p)).read(); i = s.index('=', s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))

def hv(la1, lo1, la2, lo2):
    r = math.pi/180; a = math.sin((la2-la1)*r/2)**2 + math.cos(la1*r)*math.cos(la2*r)*math.sin((lo2-lo1)*r/2)**2
    return 2*6371*math.asin(math.sqrt(a))

# baca sheet GAB: baris judul berisi 'UID / UIW' dan 'KOORDINAT DESA'
raw = pd.read_excel(XL, sheet_name='GAB', header=None)
hr = next(i for i in range(40) if any(str(x).strip().upper() == 'UID / UIW' for x in raw.iloc[i]))
H = [str(x).strip().upper() for x in raw.iloc[hr]]; H2 = [str(x).strip().upper() for x in raw.iloc[hr+1]]; H3 = [str(x).strip().upper() for x in raw.iloc[hr+2]]
col = lambda name: H.index(name)
cT, cU, cK, cKab, cKec, cDesa = col('TAHUN ROADMAP'), col('UID / UIW'), col('KODE DESA'), col('KABUPATEN'), col('KECAMATAN'), col('DESA')
cLat = col('KOORDINAT DESA'); cLon = cLat + 1
cGrid = col('RENCANA PASOKAN'); # jumlah gardu = kolom UNIT (kolom sebelahnya kVA)
cG = next(i for i, x in enumerate(H3) if x == 'UNIT'); cP = col('JUMLAH CALON PELANGGAN')
df = raw.iloc[hr+4:].copy()
num = lambda s: pd.to_numeric(s, errors='coerce')
d = pd.DataFrame({'uid': df[cU].map(lambda x: MAP.get(str(x).strip().upper())), 'tahun': num(df[cT]), 'kode': df[cK].astype(str), 'kab': df[cKab].astype(str).str.title(),
                  'kec': df[cKec].astype(str), 'desa': df[cDesa].astype(str), 'lat': num(df[cLat]), 'lon': num(df[cLon]), 'grid': num(df[cGrid]).fillna(0),
                  'gardu': num(df[cG]).fillna(0), 'plg': num(df[cP]).fillna(0)})
d = d[d.uid.notna() & (d.tahun > 2026)].copy()

# koordinat: kosong/salah/> 50 km dari kecamatannya -> pusat kecamatan
kec = {k['id']: k for k in js('wilayah_kec.js', '"wilayah_kec"')}
ndesa = {}
for x in js('wilayah_desa.js', '"wilayah_desa"'): ndesa[x['k']] = ndesa.get(x['k'], 0) + 1
def area(g):
    A = 0
    for poly in g:
        ring = poly[0]; c = math.cos(math.radians(ring[0][1])); a = 0
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]): a += (x1*111.32*c)*(y2*110.57) - (x2*111.32*c)*(y1*110.57)
        A += abs(a)/2
    return A
d['kec_id'] = d.kode.str.replace('.', '', regex=False).str[:6]
d['kf'] = 0
for i, r in d.iterrows():
    k = kec.get(r.kec_id); ok = -9 < (r.lat if r.lat == r.lat else 99) < 7 and 94 < (r.lon if r.lon == r.lon else 0) < 120
    if k and (not ok or hv(r.lat, r.lon, k['c'][1], k['c'][0]) > 50):
        d.at[i, 'lon'], d.at[i, 'lat'] = k['c']; d.at[i, 'kf'] = 1
d['rd'] = [round(math.sqrt(area(kec[k]['g'])/ndesa.get(k, 1)/math.pi), 2) if k in kec else 1.5 for k in d.kec_id]
d = d[d.lat.between(-9, 7) & d.lon.between(94, 120)]

# gangguan gardu tetangga (k terdekat di UID yang sama): rata-rata P/N dan S/N per tahun; N penyulang gardu terdekat
GG = js('posko_gangguan.js', '"posko_gangguan"')
desa = d[(d.grid > 0) & (d.gardu > 0)].copy()
out = []
for u in UIDS:
    fs = js(f'hx_geo_{u}.js', f'"hx_geo_{u}"')['f']; lo, la, lp, ls, nf = [], [], [], [], []
    FU = GG['f'][u]; vals = []
    for f in fs:
        fl = f[6] or []; pts = [(fl[i]/1e5, fl[i+1]/1e5) for i in range(0, len(fl), 3) if fl[i] and fl[i+1] and fl[i+2] != -2]
        if not pts: continue
        ps = FU.get(f[0]); n = len(pts)
        p_ = ps[0]*GG['tahunan']/n if ps else np.nan; s_ = ps[1]*GG['tahunan']/n if ps else np.nan
        for x, y in pts: lo.append(x); la.append(y); lp.append(p_); ls.append(s_); nf.append(n)
    lo, la, lp, ls, nf = map(np.array, (lo, la, lp, ls, nf))
    lp[np.isnan(lp)] = np.nanmean(lp); ls[np.isnan(ls)] = np.nanmean(ls)
    T = cKDTree(np.c_[la*110.57, lo*111.32*np.cos(np.radians(la))])
    for _, r in desa[desa.uid == u].iterrows():
        _, j = T.query([r.lat*110.57, r.lon*111.32*math.cos(math.radians(r.lat))], k=KNN)
        out.append([u, int(r.tahun), r.desa, r.kec, r.kab, round(float(r.lat), 5), round(float(r.lon), 5), int(r.gardu), int(r.plg),
                    round(float(lp[j].mean()), 4), round(float(ls[j].mean()), 4), int(nf[j[0]]), float(r.rd), int(r.kf)])
other = d[~((d.grid > 0) & (d.gardu > 0))]
ring = {}
for _, r in other.iterrows():
    key = f"{r.uid}|{int(r.tahun)}|{'jtr' if r.grid > 0 else 'mini'}"; o = ring.setdefault(key, [0, 0]); o[0] += 1; o[1] += int(r.plg)
res = {'v': 1, 'sumber': os.path.basename(XL) + ' (sheet GAB)', 'kolom': ['uid', 'tahun', 'desa', 'kec', 'kab', 'lat', 'lon', 'gardu', 'plg', 'p_gardu', 's_gardu', 'n_penyulang', 'r_desa', 'koord_kec'],
       'desa': out, 'lain': ring}
s = 'window.__D=window.__D||{};window.__D["posko_lisdes"]=' + json.dumps(res, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(os.path.join(REPO, 'posko_lisdes.js'), 'w').write(s)
print('desa', len(out), 'gardu', sum(x[7] for x in out), 'pelanggan', sum(x[8] for x in out), 'koordinat kecamatan', sum(x[13] for x in out), 'lain', len(other), 'bytes', len(s))
