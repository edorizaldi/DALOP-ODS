# Asumsi Kalkulator Yantek dari Excel PDKB Hybrid (sheet "Harga Pengajuan Unit", "PErhitungan", "Alat Kerja dan APD",
# "RKAP 2027 KATEGORI PER UNIT") -> posko_kalk.js
#   python3 build_kalk.py <PDKB_Hybrid.xlsx> [REPO]
import openpyxl, json, re, sys, os
SRC = sys.argv[1]; REPO = sys.argv[2] if len(sys.argv) > 2 else '.'
wv = openpyxl.load_workbook(SRC, data_only=True)
UID = {'aceh': 'ACEH', 'sumut': 'SUMUT', 'sumbar': 'SUMBAR', 'rkr': 'RKR', 's2jb': 'S2JB', 'babel': 'BABEL', 'lampung': 'LAMPUNG',
       'kalbar': 'KALBAR', 'kskt': 'KALSELTENG', 'kaltimra': 'KALTIMRA'}
KODE = {'DNAD': 'ACEH', 'DSBU': 'SUMUT', 'DSBB': 'SUMBAR', 'DSJB': 'S2JB', 'DRKR': 'RKR', 'DLPG': 'LAMPUNG', 'WBBL': 'BABEL',
        'DKBB': 'KALBAR', 'DKST': 'KALSELTENG', 'DKTU': 'KALTIMRA'}
# UMP per UID (Harga Pengajuan Unit kolom G; Kalbar = rata-rata Kalselteng & Kaltimra, "UMP belum terverifikasi")
h = wv['Harga Pengajuan Unit']; ump = {}; umpV = {}
for r in range(6, 16):
    k = str(h.cell(r, 3).value or '').strip().lower()
    if k in UID: ump[UID[k]] = round(h.cell(r, 7).value); umpV[UID[k]] = not (h.cell(r, 2).value or '').lower().startswith('ump belum')
# AO yantek 2026/2027 (RKAP baris "1. Yantek")
k = wv['RKAP 2027 KATEGORI PER UNIT']; ao = {}
row = next(r for r in range(5, 30) if str(k.cell(r, 3).value or '').strip().lower() == '1. yantek')
for c in range(4, k.max_column + 1):
    kd = k.cell(3, c).value
    if kd in KODE: ao[KODE[kd]] = [round(k.cell(row, c).value or 0), round(k.cell(row, c + 1).value or 0)]
# alat kerja dan APD (harga, umur ekonomis bulan); Excel membagi semua harga dengan 720 x 24 jam
a = wv['Alat Kerja dan APD']; apd = []
for r in range(4, a.max_row + 1):
    n, hg, um = a.cell(r, 2).value, a.cell(r, 5).value, a.cell(r, 6).value
    if n and isinstance(hg, (int, float)): apd.append([str(n).strip(), a.cell(r, 3).value or '', round(hg), int(um or 0)])
apdJam = sum(x[2] for x in apd) / (720 * 24)
p = wv['PErhitungan']
assert abs(p['Q4'].value - apdJam) < 1, (p['Q4'].value, apdJam)
out = {'sumber': re.sub(r'^[0-9a-f]{8}-', '', os.path.basename(SRC)), 'ump': ump, 'umpOk': umpV, 'ao': ao, 'apd': apd,
       'cek': {'jasaJamAceh': round(p['K4'].value, 2), 'woJpAceh': round(p['U4'].value, 2), 'woGmotorAceh': round(p['V4'].value, 2)}}
open(os.path.join(REPO, 'posko_kalk.js'), 'w').write('window.__D=window.__D||{};window.__D["posko_kalk"]=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print({k: v for k, v in out.items() if k != 'apd'}, len(apd), 'alat', round(apdJam, 2))
