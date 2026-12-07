# Profil gangguan posko per ULP -> posko_profil.js
#   python3 build_profil.py Rekap_Gangguan_Posko_Gabungan_<Bulan>.xlsx [REPO]
# Sumber: sheet 'Data Gabungan' (satu baris per posko ULP): Laporan selesai (%) dan Response Time rata-rata (menit).
# Setiap ULP di posko_yantek.js dipasangkan ke baris Excel (nama dinormalkan, sinonim, lalu kemiripan nama);
# ULP yang tidak ditemukan memakai rata-rata tertimbang UP3-nya.
import sys, os, re, json, difflib
import pandas as pd

XL = sys.argv[1]; REPO = sys.argv[2] if len(sys.argv) > 2 else '.'
UM = {'ACEH': 'ACEH', 'SUMUT': 'SUMUT', 'SUMBAR': 'SUMBAR', 'RKR': 'RKR', 'S2JB': 'S2JB', 'BABEL': 'BABEL', 'LAMPUNG': 'LAMPUNG',
      'KALBAR': 'KALBAR', 'KSKT': 'KALSELTENG', 'KALSELTENG': 'KALSELTENG', 'KALTIMRA': 'KALTIMRA'}
# sinonim nama ULP (data posko -> nama di rekap gangguan), setelah dinormalkan
ALIAS = {('ACEH', 'MTGGEULEMPANGDUA'): 'MATANGGLPDUA', ('KALBAR', 'KOTAPONTIANAK'): 'KOTA', ('KALSELTENG', 'AYANI'): 'AHMADYANI',
         ('SUMBAR', '50KOTA'): 'LIMAPULUHKOTA', ('SUMBAR', 'MENTAWAI'): 'TUAPEJAT', ('SUMUT', 'PANGKALANBRANDAN'): 'PKLBRANDAN',
         ('SUMUT', 'PANGKALANSUSU'): 'PKLSUSU', ('S2JB', 'KOTABUNGO'): 'MUARABUNGO', ('KALBAR', 'SUNGAIJAWI'): 'SEIJAWI'}
SKIP = {('LAMPUNG', 'LAMPUNG')}  # UP2D, bukan posko ULP

def nz(x): return re.sub(r'[^A-Z0-9]', '', re.sub(r'\b(POSKO|ULP|UP3)\b', ' ', str(x).upper()))
def js(p, key):
    s = open(os.path.join(REPO, p)).read(); i = s.index('=', s.index(key)); return json.loads(s[i+1:].rstrip().rstrip(';'))

raw = pd.read_excel(XL, sheet_name='Data Gabungan', header=None)
per = next((str(x) for x in raw.iloc[:4, 0] if 'Periode' in str(x)), '')
hr = next(i for i in range(15) if str(raw.iat[i, 3]).strip().lower() == 'posko')
d = raw.iloc[hr+2:, :11].copy(); d.columns = ['no', 'ui', 'up3', 'posko', 'tot', 'sel', 'selp', 'bel', 'belp', 'rtn', 'rt']
d = d[d.ui.notna() & d.posko.notna()]
d['uid'] = d.ui.astype(str).str.strip().str.upper().map(UM)
for c in ['tot', 'sel', 'rtn', 'rt']: d[c] = pd.to_numeric(d[c], errors='coerce').fillna(0)
d['k'] = d.posko.map(nz); d['k3'] = d.up3.map(nz)

P = js('posko_yantek.js', '"posko_yantek"'); rows = P if isinstance(P, list) else P['rows']
out = {}; stat = {'ulp': 0, 'up3': 0, 'tidak': 0}; pas = []
for u in sorted({r[0] for r in rows}):
    X = d[d.uid == u]; keys = list(X.k); M = out.setdefault(u, {})
    for up3, ulp in sorted({(r[1], r[2]) for r in rows if r[0] == u}):
        k = nz(ulp); k3 = nz(up3); t = ALIAS.get((u, k), k); hit = None
        if (u, k) in SKIP: stat['tidak'] += 1; pas.append((u, ulp, '-')); continue
        if t in keys: hit = t
        if not hit:  # tanpa kata KOTA / SUNGAI->SEI
            alt = [t.replace('KOTA', ''), t.replace('SUNGAI', 'SEI'), t.replace('SEI', 'SUNGAI')]
            hit = next((x for x in keys for a in alt if a and (x == a or x.replace('KOTA', '') == a)), None)
        if not hit and len(t) >= 4:  # nama satu memuat yang lain
            c = [x for x in keys if len(x) >= 4 and (t in x or x in t)]; hit = c[0] if len(c) == 1 else None
        if not hit:
            c = difflib.get_close_matches(t, keys, n=1, cutoff=0.8); hit = c[0] if c else None
        if hit:
            r = X[X.k == hit].iloc[0]; M[k] = [int(r.tot), int(r.sel), round(r.sel / r.tot * 100, 1) if r.tot else None, int(r.rtn), round(float(r.rt), 1), 'ulp', str(r.posko)]
            stat['ulp'] += 1; pas.append((u, ulp, r.posko))
        else:
            Y = X[X.k3 == k3] if (X.k3 == k3).any() else X[X.k3.apply(lambda x: k3 in x or x in k3)]
            if len(Y):
                tot, sel, rtn = Y.tot.sum(), Y.sel.sum(), Y.rtn.sum()
                M[k] = [int(tot), int(sel), round(sel / tot * 100, 1) if tot else None, int(rtn), round(float((Y.rt * Y.rtn).sum() / rtn), 1) if rtn else None, 'up3', 'rata-rata ' + str(Y.up3.iloc[0])]
                stat['up3'] += 1; pas.append((u, ulp, 'UP3 ' + str(up3)))
            else:
                stat['tidak'] += 1; pas.append((u, ulp, '-'))
res = {'v': 1, 'periode': per.replace('PT PLN (Persero) · ', ''), 'sumber': os.path.basename(XL) + " (sheet 'Data Gabungan')",
       'kolom': ['laporan', 'selesai', 'selesai_pct', 'laporan_rt', 'rt_menit', 'sumber', 'nama_rekap'], 'ulp': out}
s = 'window.__D=window.__D||{};window.__D["posko_profil"]=' + json.dumps(res, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(os.path.join(REPO, 'posko_profil.js'), 'w').write(s)
print(stat, len(s), 'bytes')
if '-v' in sys.argv:
    for x in pas: print(*x, sep=' | ')
