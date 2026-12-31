"""WO kode J dan kode G per ULP posko (posko_wo.js) untuk menu Regu Posko di tab Pemantauan Posko.

Keluaran window.__D["posko_wo"]:
  periode_j, bulan_j : gangguan kode J bidang DISTRIBUSI (jenis padam Gangguan) dari APKT per penyulang (peny_bulanan.js)
  periode_g, bulan_g : laporan kode G per ULP (posko_kodeg.js)
  ulp[uid][nama ULP seperti di posko_yantek.js] = [J permanen, J sesaat, kode G]  (jumlah pada periode, belum disetahunkan)
  cocok = persentase gangguan yang berhasil dipetakan ke ULP posko; tak_cocok = nama ULP sumber yang tidak terpetakan
Nama ULP sumber dicocokkan ke nama ULP posko dalam UID yang sama: kata ULP/KOTA/UL dan isi kurung dibuang, SEI = SUNGAI,
lalu sama persis, salah satu memuat yang lain, atau kemiripan ejaan >= 0,8; beberapa padanan ditulis manual (ALIAS).
Jalankan dari akar repo: python3 tools/posko/build_wo.py
"""
import json, re, collections, difflib

def js(f):
    s = open(f, encoding='utf-8').read(); i = s.index('=', s.index('window.__D["')) + 1; return json.loads(s[i:].strip().rstrip(';'))

Y = js('posko_yantek.js'); KG = js('posko_kodeg.js'); PB = js('peny_bulanan.js'); prof = js('peny_profil.js')
up3u = {p['up3'].upper(): p['uid'] for p in prof}
ALIAS = {('SUMBAR', 'LIMAPULUH'): '50 KOTA', ('SUMBAR', 'TUAPEJAT'): 'MENTAWAI', ('KALSELTENG', 'AHMADYANI'): 'A. YANI', ('KALBAR', ''): 'KOTA PONTIANAK',
         ('KALSELTENG', 'KUALAKAPUAS'): 'KAPUAS', ('SUMUT', 'MEDANJOHOR'): 'Johor', ('ACEH', 'MATANGGLPDUA'): 'MTG GEULEMPANG DUA',
         ('SUMUT', 'AEKKOTABATU'): 'Aek Kota Batu', ('SUMUT', 'PKLSUSU'): 'Pangkalan Susu', ('SUMUT', 'PKLBRANDAN'): 'Pangkalan Brandan'}
def key(s):
    s = re.sub(r'\(.*?\)', ' ', str(s).upper()); s = re.sub(r'\bSEI\b', 'SUNGAI', s)
    s = re.sub(r'\b(ULP|KOTA|UL|UNIT LAYANAN PELANGGAN)\b', ' ', s); return re.sub(r'[^A-Z0-9]', '', s)
PK = collections.defaultdict(list)
for u, up3, ulp, *_ in Y:
    if ulp not in PK[u]: PK[u].append(ulp)
cache = {}
def match(u, name):
    k = (u, name)
    if k in cache: return cache[k]
    q = key(name); cand = PK.get(u, []); hit = None
    if (u, q) in ALIAS and ALIAS[(u, q)] in cand: hit = ALIAS[(u, q)]
    if hit is None: hit = next((c for c in cand if key(c) == q and q), None)
    if hit is None and len(q) >= 4:
        cs = [c for c in cand if len(key(c)) >= 4 and (key(c) in q or q in key(c))]
        if len(cs) == 1: hit = cs[0]
    if hit is None and q:
        best = max(cand, key=lambda c: difflib.SequenceMatcher(None, q, key(c)).ratio(), default=None)
        if best and difflib.SequenceMatcher(None, q, key(best)).ratio() >= 0.8: hit = best
    cache[k] = hit; return hit
out = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0, 0])); miss = collections.Counter(); tot = [0, 0]; ok = [0, 0]
mj = max(int(r['bulan']) for r in PB if r['kode'] == 'J')
for r in PB:
    if r['kode'] != 'J' or r['jenis_padam'] != 'Gangguan' or r['bidang'] != 'DISTRIBUSI': continue
    u = up3u.get(r['up3'].upper()); n = int(r['kali']); tot[0] += n
    m = match(u, r['ulp']) if u else None
    if not m: miss[f"J {u} {r['ulp']}"] += n; continue
    out[u][m][0 if r['ps'] == 'Permanen' else 1] += n; ok[0] += n
for u, d in KG['ulp'].items():
    for nm, (g, gd, alias) in d.items():
        tot[1] += g; m = match(u, nm)
        if not m: miss[f'G {u} {nm}'] += g; continue
        out[u][m][2] += g; ok[1] += g
BL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
mg = 11 if 'November' in (KG.get('periode') or '') else 12
res = {'v': 1, 'periode_j': f'Januari–{BL[mj - 1]} 2026', 'bulan_j': mj, 'periode_g': f'Januari–{BL[mg - 1]} 2026', 'bulan_g': mg,
       'sumber': 'APKT per penyulang (peny_bulanan.js), laporan rekapitulasi gangguan kode G per ULP (posko_kodeg.js)',
       'cocok': {'j': round(100 * ok[0] / tot[0], 1), 'g': round(100 * ok[1] / tot[1], 1)}, 'tak_cocok': dict(miss.most_common(40)),
       'ulp': {u: dict(d) for u, d in out.items()}}
open('posko_wo.js', 'w', encoding='utf-8').write('window.__D=window.__D||{};window.__D["posko_wo"]=' + json.dumps(res, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('cocok', res['cocok']); print('ULP posko tanpa WO', sum(1 for u, l in PK.items() for x in l if x not in out.get(u, {})))
for k, v in miss.most_common(25): print('  ', k, v)
for (u, nm), m in sorted(cache.items(), key=lambda x: str(x)):
    if m and key(nm) != key(m): print('  map', u, nm, '->', m)
print('tanpa WO', [(u, x) for u, l in PK.items() for x in l if x not in out.get(u, {})])
