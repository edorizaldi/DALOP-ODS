"""Data beban kerja yantek per kategori (posko_beban.js) untuk tab Pemantauan Posko.

Keluaran window.__D["posko_beban"]:
  periode, bulan (jumlah bulan data)
  j[uid][FD] = [P, S]      gangguan kode J bidang DISTRIBUSI Jan–bulan terakhir per penyulang (APKT, peny_bulanan.js)
  pb[uid][FD] = n          gangguan kode J bidang PEMBANGKIT + TRANSMISI per penyulang (dipetakan ke GI lewat hx_feeder)
  dur[uid] = [jam P, jam S] rata-rata lama padam per gangguan kode J distribusi (gangguan_dupont.js, kolom JAM)
  gi = [[kode aset, nama, tipe, uid, lat, lon, n gangguan bidang pembangkit/transmisi, jumlah penyulang], ...]
Penyulang APKT dicocokkan ke kode FD hirarki memakai pencocokan yang sudah dipakai posko_gangguan.js
(jumlah gangguan Jan–Okt per penyulang sama persis dalam satu UID), lalu nama.
Jalankan dari akar repo: python3 tools/posko/build_beban.py
"""
import json, re, collections

def js(f, key=None):
    s = open(f, encoding='utf-8').read(); i = s.index('=', s.index('window.__D["')) + 1; return s[i:].strip().rstrip(';')
def table(f):
    s = js(f); m = re.match(r'\(function\(c,r\)\{.*?\}\)\((\[.*?\]),(\[.*\])\)$', s, re.S); c = json.loads(m.group(1)); return [dict(zip(c, r)) for r in json.loads(m.group(2))]

GG = json.loads(js('posko_gangguan.js')); PB = json.loads(js('peny_bulanan.js')); prof = json.loads(js('peny_profil.js'))
fd = {f['kode']: f for f in table('hx_feeder.js')}
up3u = {p['up3'].upper(): p['uid'] for p in prof}
nz = lambda s: re.sub(r'[^A-Z0-9]', '', str(s).upper().replace('FEEDER', '').replace('PENYULANG', ''))
mx = max(int(r['bulan']) for r in PB if r['kode'] == 'J')
# gangguan per (uid, penyulang APKT)
A = collections.defaultdict(lambda: {'p10': 0, 's10': 0, 'P': 0, 'S': 0, 'pb': 0})
for r in PB:
    if r['kode'] != 'J' or r['jenis_padam'] != 'Gangguan': continue
    u = up3u.get(r['up3'].upper()); 
    if not u: continue
    o = A[(u, r['penyulang'])]; n = int(r['kali']); m = int(r['bulan'])
    if r['bidang'] == 'DISTRIBUSI':
        k = 'P' if r['ps'] == 'Permanen' else 'S'; o[k] += n
        if m <= 10: o[k.lower() + '10'] += n
    else: o['pb'] += n
J, PBo, stat = {}, {}, collections.Counter()
for u, F in GG['f'].items():
    cand = {name: o for (uu, name), o in A.items() if uu == u}
    used = set(); J[u] = {}; PBo[u] = {}
    # 1) nama: nama hirarki sama dengan nama APKT setelah dinormalisasi
    byname = collections.defaultdict(list)
    for name in cand: byname[nz(name)].append(name)
    order = sorted(F.items(), key=lambda kv: -(kv[1][0] + kv[1][1]))
    for code, (p, s) in order:
        f = fd.get(code); hit = None
        if f:
            for name in byname.get(nz(f['nama']), []):
                o = cand[name]
                if name not in used and o['p10'] == p and o['s10'] == s: hit = name; break
        if hit is None and p + s > 0:
            ms = [name for name, o in cand.items() if name not in used and o['p10'] == p and o['s10'] == s]
            if len(ms) == 1: hit = ms[0]
            elif ms and f:
                ms2 = [x for x in ms if nz(f['nama'])[:3] and nz(f['nama'])[:3] in nz(x)]
                if len(ms2) == 1: hit = ms2[0]
        if hit:
            used.add(hit); o = cand[hit]; J[u][code] = [o['P'], o['S']]; stat['cocok'] += 1
            if o['pb']: PBo[u][code] = o['pb']
        else:
            J[u][code] = [p, s]; stat['jan_okt' if p + s else 'nol'] += 1   # tanpa pasangan: pakai Jan–Okt (atau 0)
    stat['apkt_tak_terpakai_' + u] = sum(o['P'] + o['S'] for name, o in cand.items() if name not in used)
# lama padam rata-rata kode J distribusi (gangguan)
D = json.loads(js('gangguan_dupont.js')); dj = collections.defaultdict(lambda: [0.0, 0, 0.0, 0])
for r in D:
    if r.get('BIDANG') != 'DISTRIBUSI' or r.get('JENIS_PADAM', '').upper() != 'GANGGUAN' or not r.get('JAM'): continue
    o = dj[r['UNIT']]; n = int(r['JUMLAH']); j = float(r['JAM'])
    if r['PS'] == 'Permanen': o[0] += j; o[1] += n
    else: o[2] += j; o[3] += n
dur = {u: [round(o[0] / o[1], 2) if o[1] else 2.0, round(o[2] / o[3], 2) if o[3] else 0.25] for u, o in dj.items()}
# titik GI dan pembangkit
gid = table('gi_identitas.js'); pbgi = collections.Counter(); nf = collections.Counter()
for u, m in PBo.items():
    for code, n in m.items():
        f = fd.get(code)
        if f: pbgi[f['gi']] += n
for f in fd.values(): nf[f['gi']] += 1
gi = []
for r in gid:
    if not r['lat'] or not r['lon']: continue
    t = r['tipe'] if r['tipe'] and r['tipe'] != 'Tidak diisi' else ('Pembangkit' if re.match(r'PLT', r['nama'] or '') else 'GI')
    gi.append([r['aset'], r['nama'], t, r['uid'], round(float(r['lat']), 6), round(float(r['lon']), 6), pbgi.get(r['aset'], 0), nf.get(r['aset'], 0)])
BL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
out = {'v': 1, 'periode': f'Januari–{BL[mx - 1]} 2026', 'bulan': mx, 'sumber': 'APKT per penyulang (peny_bulanan.js), gangguan_dupont.js (JAM), gi_identitas.js',
       'j': J, 'pb': PBo, 'dur': dur, 'gi': gi, 'gi_tanpa_koordinat': sum(1 for r in gid if not (r['lat'] and r['lon']))}
open('posko_beban.js', 'w', encoding='utf-8').write('window.__D=window.__D||{};window.__D["posko_beban"]=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(dict(stat)); print('dur', dur); print('gi', len(gi), collections.Counter(x[2] for x in gi).most_common(6))
print('J total', sum(p + s for m in J.values() for p, s in m.values()), 'PB total', sum(n for m in PBo.values() for n in m.values()))
