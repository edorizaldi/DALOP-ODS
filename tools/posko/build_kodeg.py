# Laporan gangguan kode G (APKT, "Laporan Rekapitulasi Gangguan All", kolom B Laporan Total) -> posko_kodeg.js
#   python3 build_kodeg.py <Laporan_Rekapitulasi_Gangguan_All.xlsx> [REPO] [-v]
# - uid: total laporan per UID (baris "UID: ...")
# - ulp: laporan per ULP (baris "POSKO ..."), dipasangkan ke nama ULP penyulang (hx_feeder.js) seperti build_profil.py.
#   Baris posko yang bukan ULP (mis. GH, UP2D) dibagi ke ULP di UP3 yang sama sebanding laporannya.
# - fg: laporan kode G per gardu per tahun untuk tiap penyulang = laporan ULP / jumlah gardu ULP x 12 / bulan periode;
#   ULP tanpa pasangan memakai rata-rata UID, lalu diskalakan agar jumlah per UID = laporan UID.
import openpyxl, json, re, sys, os, difflib
from collections import defaultdict
SRC = sys.argv[1]; REPO = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('-') else '.'
UIDS = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA']
MAP = [('LAMPUNG', 'LAMPUNG'), ('ACEH', 'ACEH'), ('BANGKA', 'BABEL'), ('KALIMANTAN BARAT', 'KALBAR'), ('KALIMANTAN SELATAN', 'KALSELTENG'),
       ('KALIMANTAN TIMUR', 'KALTIMRA'), ('RIAU', 'RKR'), ('SUMATERA BARAT', 'SUMBAR'), ('S2JB', 'S2JB'), ('SUMATERA UTARA', 'SUMUT')]
ALIAS = {('ACEH', 'MTGGEULEMPANGDUA'): 'MATANGGLPDUA', ('KALBAR', 'KOTAPONTIANAK'): 'KOTA', ('KALSELTENG', 'AYANI'): 'AHMADYANI',
         ('SUMBAR', '50KOTA'): 'LIMAPULUHKOTA', ('SUMBAR', 'MENTAWAI'): 'TUAPEJAT', ('SUMUT', 'PANGKALANBRANDAN'): 'PKLBRANDAN',
         ('SUMUT', 'PANGKALANSUSU'): 'PKLSUSU', ('S2JB', 'KOTABUNGO'): 'MUARABUNGO', ('KALBAR', 'SUNGAIJAWI'): 'SEIJAWI',
         ('LAMPUNG', 'WAYHALIM'): 'GHRAJABASA'}
BLN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER']
def nz(x): return re.sub(r'[^A-Z0-9]', '', re.sub(r'\b(POSKO|ULP|UP3)\b', ' ', str(x).upper()))
def num(x): return int(re.sub(r'[^0-9]', '', str(x)) or 0)
def js(p, key):
    s = open(os.path.join(REPO, p)).read(); i = s.index('=', s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))

# --- Excel
ws = openpyxl.load_workbook(SRC, data_only=True).active
per = ''; G = {}; X = defaultdict(list); u = up3 = None
for r in ws.iter_rows(values_only=True):
    for v in r or ():
        if isinstance(v, str) and 'PERIODE' in v.upper(): per = v.split(':', 1)[-1].strip()
    a = str(r[0] or '').strip()
    if a.startswith('UID:'):
        u = next(c for k, c in MAP if k in a.upper()); assert u not in G, a; G[u] = num(r[1]); up3 = None
    elif a.startswith('UP3:'): up3 = a[4:].strip()
    elif a.upper().startswith('POSKO') and u: X[u].append({'n': a, 'k': nz(a), 'up3': up3, 'tot': num(r[1])})
assert len(G) == 10, G
m = re.search(r'(\d+)-(\w+)-(\d{4})\s*SD\s*TGL\s*(\d+)-(\w+)-(\d{4})', per, re.I)
b0, b1 = BLN.index(m.group(2).upper()), BLN.index(m.group(5).upper()); nb = b1 - b0 + 1

# --- penyulang: ULP (hx_feeder) dan jumlah gardu (hx_geo, sama dengan jarak.py)
s = open(os.path.join(REPO, 'hx_feeder.js')).read(); i = s.index('(["id"'); cols, rows = json.loads('[' + s[i+1:s.rindex(');')] + ']')
ki, ui = cols.index('kode'), cols.index('ulp'); FU = {r[ki]: r[ui] for r in rows}
NF = {}; ULPF = defaultdict(lambda: defaultdict(list))
for uu in UIDS:
    for f in js(f'hx_geo_{uu}.js', f'"hx_geo_{uu}"')['f']:
        fl = f[6] or []; n = sum(1 for j in range(0, len(fl), 3) if fl[j] and fl[j+1] and fl[j+2] != -2)
        NF[(uu, f[0])] = n; ULPF[uu][FU.get(f[0]) or ''].append(f[0])

# --- pasangkan ULP penyulang ke baris posko Excel
out_ulp = {}; fg = {}; stat = defaultdict(int); pas = []
for uu in UIDS:
    rowsX = X[uu]; keys = [x['k'] for x in rowsX]; hitOf = {}
    for ulp in sorted(ULPF[uu]):
        k = nz(ulp); t = ALIAS.get((uu, k), k); hit = None
        if not k: continue
        if t in keys: hit = t
        if not hit:
            alt = [t.replace('KOTA', ''), t.replace('SUNGAI', 'SEI'), t.replace('SEI', 'SUNGAI')]
            hit = next((x for x in keys for a in alt if a and (x == a or x.replace('KOTA', '') == a)), None)
        if not hit and len(t) >= 4:
            c = [x for x in keys if len(x) >= 4 and (t in x or x in t)]; hit = c[0] if len(c) == 1 else None
        if not hit:
            c = difflib.get_close_matches(t, keys, n=1, cutoff=0.8); hit = c[0] if c else None
        hitOf[ulp] = hit
    used = {h for h in hitOf.values() if h}
    # laporan baris posko non-ULP -> ULP lain di UP3 yang sama (sebanding laporan), selain itu ke seluruh UID
    gx = {x['k']: x['tot'] for x in rowsX}; extra = defaultdict(float)
    for x in rowsX:
        if x['k'] in used: continue
        sib = [y for y in rowsX if y['up3'] == x['up3'] and y['k'] in used]; tot = sum(y['tot'] for y in sib)
        if tot:
            for y in sib: extra[y['k']] += x['tot'] * y['tot'] / tot
        else: extra['*'] += x['tot']
        pas.append((uu, '(tidak dipakai langsung)', x['n'], x['tot']))
    L = {}
    for ulp, h in hitOf.items():
        ng = sum(NF[(uu, f)] for f in ULPF[uu][ulp])
        L[ulp] = [h, (gx[h] + extra[h]) if h else None, ng]; stat['ulp' if h else 'tanpa'] += 1; pas.append((uu, ulp, h or '-', ng))
    # rata-rata per gardu untuk ULP tanpa pasangan dan penyulang tanpa ULP, lalu skala ke total UID
    gm = sum(v[1] for v in L.values() if v[0]) / max(1, sum(v[2] for v in L.values() if v[0]))
    per_g = {ulp: (v[1] / v[2] if v[0] and v[2] else gm) for ulp, v in L.items()}
    ntot = sum(NF[(uu, f)] for ulp in ULPF[uu] for f in ULPF[uu][ulp]); raw = sum(per_g.get(ulp, gm) * NF[(uu, f)] for ulp in ULPF[uu] for f in ULPF[uu][ulp])
    sc = G[uu] / raw if raw else 0; ann = 12 / nb
    fg[uu] = {f: round(per_g.get(ulp, gm) * sc * ann, 3) for ulp in ULPF[uu] for f in ULPF[uu][ulp]}
    out_ulp[uu] = {ulp: [round((per_g[ulp] * v[2]) * sc), v[2], v[0] or ''] for ulp, v in L.items()}
    stat['skala_' + uu] = round(sc, 3)
res = {'sumber': re.sub(r'^[0-9a-f]{8}-', '', os.path.basename(SRC)), 'periode': per, 'akhir': m.group(5).capitalize(), 'bulan': nb,
       'uid': G, 'ulp': out_ulp, 'fg': fg}
open(os.path.join(REPO, 'posko_kodeg.js'), 'w').write('window.__D=window.__D||{};window.__D["posko_kodeg"]=' + json.dumps(res, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(dict(stat))
if '-v' in sys.argv:
    for x in pas: print(*x, sep=' | ')
