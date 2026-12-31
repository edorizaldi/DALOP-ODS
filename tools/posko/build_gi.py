"""Titik GI dan pembangkit untuk sub tab Operator Patroli (posko_gi.js).

Keluaran window.__D["posko_gi"]:
  gi    = [[kode aset, nama, tipe, uid, lat, lon, jumlah penyulang, [nama aset lain di lokasi yang sama]], ...]
          satu baris = satu lokasi: aset dalam UID yang sama berjarak < 0,5 km (data ganda atau GI dan pembangkit
          bersebelahan) digabung; nama dan tipe dari aset dengan penyulang terbanyak (GI didahulukan), penyulang dijumlah
  tanpa = [[kode aset, nama, tipe, uid], ...]                              titik tanpa koordinat
Sumber: gi_identitas.js (identitas, koordinat, tipe) dan hx_feeder.js (penyulang per GI).
Jalankan dari akar repo: python3 tools/posko/build_gi.py
"""
import json, re, math, collections

def table(f):
    s = open(f, encoding='utf-8').read(); s = s[s.index('=', s.index('window.__D["')) + 1:].strip().rstrip(';')
    m = re.match(r'\(function\(c,r\)\{.*?\}\)\((\[.*?\]),(\[.*\])\)$', s, re.S); c = json.loads(m.group(1)); return [dict(zip(c, r)) for r in json.loads(m.group(2))]

nf = collections.Counter(f['gi'] for f in table('hx_feeder.js'))
gi, tanpa = [], []
for r in table('gi_identitas.js'):
    t = r['tipe'] if r['tipe'] and r['tipe'] != 'Tidak diisi' else ('PLT' if re.match(r'PLT', r['nama'] or '') else 'GI')
    if r['lat'] and r['lon']:
        gi.append([r['aset'], r['nama'], t, r['uid'], round(float(r['lat']), 6), round(float(r['lon']), 6), nf.get(r['aset'], 0)])
    else:
        tanpa.append([r['aset'], r['nama'], t, r['uid']])
def hv(a, b, c, d):
    p = math.radians; x = math.sin(p(c - a) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(d - b) / 2) ** 2; return 12742 * math.asin(math.sqrt(x))
isP = lambda t: bool(re.match(r'(PLT|GH)', t or ''))
gi.sort(key=lambda r: (-r[6], isP(r[2]), r[1])); used = [False] * len(gi); lok = []
for i, a in enumerate(gi):
    if used[i]: continue
    used[i] = True; grp = [a]
    for j in range(i + 1, len(gi)):
        b = gi[j]
        if not used[j] and b[3] == a[3] and hv(a[4], a[5], b[4], b[5]) < 0.5: used[j] = True; grp.append(b)
    lok.append(a[:6] + [sum(r[6] for r in grp), [r[1] for r in grp[1:]]])
n_aset = len(gi); gi = lok
out = {'v': 1, 'aset': n_aset, 'sumber': 'gi_identitas.js (koordinat, tipe), hx_feeder.js (penyulang per GI)', 'gi': gi, 'tanpa': tanpa}
open('posko_gi.js', 'w', encoding='utf-8').write('window.__D=window.__D||{};window.__D["posko_gi"]=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('aset', n_aset, 'lokasi', len(gi), 'tanpa', len(tanpa), collections.Counter(x[2] for x in gi).most_common(), 'dg penyulang', sum(1 for x in gi if x[6]))
