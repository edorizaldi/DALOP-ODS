"""Perbarui daftar Alat Kerja dan APD di posko_kalk.js dari file Biaya_Alat_Kerja_dan_APD.xlsx.
Kolom: Nama Alat Kerja, Remark (APD / Alat Kerja), sat, Merk, Harga Satuan, Umur Ekonomis.
APD dihitung per orang (dikali jumlah pekerja regu), Alat Kerja per regu.
Pakai: python3 tools/posko/build_apd.py <xlsx> [posko_kalk.js]"""
import json, os, re, sys
from openpyxl import load_workbook

src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'posko_kalk.js'
ws = load_workbook(src, data_only=True).worksheets[0]
hdr = None; apd = []
for row in ws.iter_rows(values_only=True):
    cells = [str(c).strip().upper() if c is not None else '' for c in row]
    if hdr is None:
        if 'NAMA ALAT KERJA' in cells: hdr = {k: cells.index(k) for k in cells if k}
        continue
    n = row[hdr['NAMA ALAT KERJA']]; hg = row[hdr['HARGA SATUAN']]
    if not n or not isinstance(hg, (int, float)): continue
    rm = str(row[hdr['REMARK']] or '').strip().upper()
    um = row[hdr['UMUR EKONOMIS']]
    apd.append([str(n).strip(), str(row[hdr['SAT']] or '').strip(), round(hg), int(um or 0), 'APD' if rm == 'APD' else 'ALAT'])
s = open(out, encoding='utf-8').read()
m = re.search(r'window\.__D\["posko_kalk"\]=(\{.*\});?\s*$', s, re.S)
K = json.loads(m.group(1)); K['apd'] = apd; K['sumberApd'] = re.sub(r'^[0-9a-f]{8}-', '', os.path.basename(src))
open(out, 'w', encoding='utf-8').write('window.__D=window.__D||{};window.__D["posko_kalk"]=' + json.dumps(K, ensure_ascii=False, separators=(',', ':')) + ';\n')
na = sum(1 for x in apd if x[4] == 'APD')
print(len(apd), 'item:', na, 'APD (per orang),', len(apd) - na, 'alat kerja (per regu)')
print('per jam APD', round(sum(x[2] for x in apd if x[4] == 'APD') / (720 * 24), 2), '· alat', round(sum(x[2] for x in apd if x[4] != 'APD') / (720 * 24), 2))
