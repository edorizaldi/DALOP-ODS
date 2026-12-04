# posko_yantek.js dari koordinat_posko_yantek_sumkal_final.xlsx:
#  koordinat = sheet All UID kolom "Longitude baru"/"Latitude baru"; UP3, ULP, nama, yantek = sheet All UID;
#  vendor = kolom NAMA VENDOR PELAKSANA di sheet UID (baris dari kolom "Baris" di All UID).
#  Sheet SUMUT/KALSELTENG berisi rumus IMPORTRANGE Google Sheets: nilainya diambil dari argumen cadangan IFERROR(...,nilai).
import sys, json, re
from openpyxl import load_workbook
src, out = sys.argv[1], sys.argv[2]
wb = load_workbook(src, read_only=True)
def val(v):
    if isinstance(v, str) and v.startswith('=IFERROR('):
        m = re.search(r',("(?:[^"]|"")*"|-?[0-9.]+(?:E-?\d+)?)\)$', v)
        if not m: return None
        x = m.group(1); return x[1:-1].replace('""', '"') if x.startswith('"') else float(x)
    return v
# penyeragaman nama vendor (permintaan 4 Des 2026): semua penulisan PLN Services / PLN Electricity Services -> "PLN Services"
PLN_SERVICES = {'PLN ES', 'PT PLN ELECTRICITY SERVICES', 'PT.PLN ELECTRICITY SERVICES', 'PT. PLN ELECTRICITY SERVICES', 'PT PLN ELECTRICITY SERVICES (PLN ES)',
                'PLN SERVICES', 'PLN SERVICE', 'PLN S', 'PLN SERVICES (DULU NUSA DAYA)', 'PT PLN SERVICES', 'PT PLN SERVICE'}
PLN_SERVICES |= {'PT ELECTRICITY SERVICES', 'PT ELECTRIC SERVICES'}
# penulisan berbeda untuk vendor yang sama
ALIAS = {'PT MANGUN COY': 'PT Mangun Coy', 'PT GODRAYN': 'PT Godrayns', 'PT GODRAYNS': 'PT Godrayns', 'PT REIHAN PRADA NASSINDO': 'PT Reihan Prada Nassindo'}
def vendor(v):
    u = v.upper()
    return 'PLN Services' if u in PLN_SERVICES else ALIAS.get(u, v)
cl = lambda v: re.sub(r'\s+', ' ', str(v)).strip() if v not in (None, '') else ''
A = list(wb['All UID'].iter_rows(values_only=True)); H = A[0]
ix = {h: i for i, h in enumerate(H)}
# nama kolom berbeda antar versi file: 'Longitude baru'/'Latitude baru' (versi awal) atau 'Longitude'/'Latitude' (versi update)
iLo = ix.get('Longitude baru', ix.get('Longitude')); iLa = ix.get('Latitude baru', ix.get('Latitude'))
sh = {ws.title: list(ws.iter_rows(values_only=True)) for ws in wb.worksheets if ws.title != 'All UID'}
vcol = {}
for t, R in sh.items():
    hdr = next(r for r in R if r and r[0] == 'NO'); vcol[t] = [str(h or '').strip().upper() for h in hdr].index('NAMA VENDOR PELAKSANA')
res = []; skip = 0; mism = []
for r in A[1:]:
    lo, la = val(r[iLo]), val(r[iLa])
    if lo in (None, '') or la in (None, ''): skip += 1; continue
    row = sh[r[0]][r[1] - 1]
    if cl(row[4]).upper() != cl(r[ix['Kantor Jaga / Posko']]).upper(): mism.append((r[0], r[1]))
    ven = vendor(cl(val(row[vcol[r[0]]]))) if len(row) > vcol[r[0]] else ''
    up3 = re.sub(r'^UP3\s+', '', cl(r[ix['UP3 / Unit Pelaksana']]), flags=re.I); ulp = re.sub(r'^ULP\s+', '', cl(r[ix['ULP']]), flags=re.I)
    yt = r[ix['Jumlah Yantek']]; yt = int(yt) if isinstance(yt, (int, float)) else 0
    res.append([r[0], up3, ulp, cl(r[ix['Kantor Jaga / Posko']]), yt, round(float(lo), 7), round(float(la), 7), ven])
open(out, 'w').write('window.__D=window.__D||{};window.__D["posko_yantek"]=' + json.dumps(res, ensure_ascii=False, separators=(',', ':')) + ';\n')
import collections
print('baris sheet UID tidak cocok:', len(mism), mism[:5])
print(len(res), 'dilewati (tanpa koordinat):', skip, 'tanpa vendor:', collections.Counter(x[0] for x in res if not x[7]))
print(collections.Counter(x[7] for x in res if x[0] in ('SUMUT', 'KALSELTENG')).most_common(12))
