# Laporan gangguan kode G (APKT, Laporan Rekapitulasi Gangguan All) per UID: kolom B "Laporan Total" pada baris "UID: ...".
# Pakai: python3 build_kodeg.py <Laporan_Rekapitulasi_Gangguan_All.xlsx> <repo>  -> <repo>/posko_kodeg.js
import openpyxl, json, re, sys, os
src, repo = sys.argv[1], sys.argv[2]
ws = openpyxl.load_workbook(src, data_only=True).active
MAP = [('LAMPUNG', 'LAMPUNG'), ('ACEH', 'ACEH'), ('BANGKA', 'BABEL'), ('KALIMANTAN BARAT', 'KALBAR'), ('KALIMANTAN SELATAN', 'KALSELTENG'),
       ('KALIMANTAN TIMUR', 'KALTIMRA'), ('RIAU', 'RKR'), ('SUMATERA BARAT', 'SUMBAR'), ('S2JB', 'S2JB'), ('SUMATERA UTARA', 'SUMUT')]
per, uid = '', {}
for r in ws.iter_rows(values_only=True):
    a = str(r[0] or '') if r else ''
    for v in r or ():
        if isinstance(v, str) and 'PERIODE' in v.upper(): per = v.split(':', 1)[-1].strip()
    if not a.startswith('UID:'): continue
    k = next(c for key, c in MAP if key in a.upper()); assert k not in uid, a
    uid[k] = int(re.sub(r'[^0-9]', '', str(r[1])))
assert len(uid) == 10, uid
m = re.search(r'(\d+)-(\w+)-(\d{4})\s*SD\s*TGL\s*(\d+)-(\w+)-(\d{4})', per, re.I)
out = {'sumber': re.sub(r'^[0-9a-f]{8}-', '', os.path.basename(src)), 'periode': per, 'akhir': m.group(5) if m else '', 'uid': uid}
open(os.path.join(repo, 'posko_kodeg.js'), 'w').write('window.__D=window.__D||{};window.__D["posko_kodeg"]=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(out)
