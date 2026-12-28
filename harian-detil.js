// Laporan harian: sheet "Detil Kode" -> gangguan kode J per penyulang bulan berjalan (dipakai tab Health Index Penyulang).
// No. Laporan unik (baris pertama yang muncul), KODE = J, P/S = P (permanen) atau S (sesaat). Kolom unit boleh berjudul UID atau UNIT.
// parse(rows, seen?) -> { baris, unik, ev, bulan, anom }; forMonth(det, tgl) -> { tahun, bulan, dari, sampai, j, anom, rows: [[UID, ULP, PENYULANG, permanen, sesaat, permanen anomali, sesaat anomali], ...] }
// Event anomali dari kolom PENYEBAB PADAM (aturan per UID di anomali-rule.js); anom = sheet punya kolom itu.
// untuk bulan dari tanggal realisasi (bulan berjalan), kejadian s.d. tanggal itu.
// File boleh berisi beberapa sheet Detil Kode (mis. "Detil Kode November" dan "Detil Kode Desember"): parseMany menggabungkan
// semuanya (No. Laporan unik lintas sheet); prevMonths memberi data bulan-bulan penuh sebelum bulan berjalan (untuk arsip Health Index).
(function () {
  const UNITS = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
  const ALIAS = { KSKT: 'KALSELTENG', RIAU: 'RKR', RIAUKEPRI: 'RKR', BANGKABELITUNG: 'BABEL', KALSELTENG: 'KALSELTENG' };
  const str = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
  const uidKey = (s) => { const u = str(s).toUpperCase().replace(/^UI[DW]\s+/, '').replace(/[^A-Z0-9]/g, ''); return UNITS.includes(u) ? u : ALIAS[u] || null; };
  const isoDate = (v) => {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    if (typeof v === 'number' && v > 20000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
    const s = str(v); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return m[0];
    m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  };
  const ulpName = (s) => str(s).toUpperCase().replace(/^ULP\s+/, '');
  function parse(rows, seen0) {
    const hi = rows.findIndex((r) => r && r.some((c) => /^NO\.?\s*LAPORAN$/i.test(str(c))) && r.some((c) => /^KODE$/i.test(str(c))));
    if (hi < 0) throw new Error('sheet Detil Kode: judul kolom NO. LAPORAN / KODE tidak ditemukan');
    const H = rows[hi].map((c) => str(c).toUpperCase());
    const col = (re) => H.findIndex((h) => re.test(h));
    const cU = col(/^(UID|UNIT|UNIT INDUK)$/), cN = col(/^NO\.?\s*LAPORAN$/), cL = col(/^ULP$/), cP = col(/^PENYULANG$/), cS = col(/^P\s*\/\s*S$/), cK = col(/^KODE$/), cT = col(/^TANGGAL$/), cPP = col(/^PENYEBAB PADAM$/); const AN = window.SSAnomali;
    const miss = [['UID/UNIT', cU], ['NO. LAPORAN', cN], ['PENYULANG', cP], ['P/S', cS], ['KODE', cK]].filter(([, i]) => i < 0).map(([n]) => n);
    if (miss.length) throw new Error('sheet Detil Kode: kolom ' + miss.join(', ') + ' tidak ditemukan');
    const seen = seen0 || new Set(); const n0 = seen.size; const ev = []; const bulan = new Map();
    let baris = 0;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i]; if (!r) continue; const no = str(r[cN]); if (!no) continue;
      baris++; if (seen.has(no)) continue; seen.add(no);
      if (str(r[cK]).toUpperCase() !== 'J') continue;
      const u = uidKey(r[cU]); if (!u) continue;
      const ps = str(r[cS]).toUpperCase(); if (ps !== 'P' && ps !== 'S') continue;
      const peny = str(r[cP]).toUpperCase(); if (!peny) continue;
      const d = cT >= 0 ? isoDate(r[cT]) : '';
      if (d) bulan.set(d.slice(0, 7), (bulan.get(d.slice(0, 7)) || 0) + 1);
      ev.push([u, cL >= 0 ? ulpName(r[cL]) : '', peny, ps === 'P', d, cPP >= 0 && AN ? (AN.jenisAnom ? AN.jenisAnom(u, r[cPP]) : AN.isAnom(u, r[cPP])) : false]);
    }
    if (!ev.length) throw new Error('sheet Detil Kode: tidak ada kejadian kode J dengan penyulang');
    const per = [...bulan].sort((x, y) => (x[0] < y[0] ? -1 : 1));
    return { baris, unik: seen.size - n0, ev, bulan: per, anom: cPP >= 0 && !!AN };
  }
  // gangguan per penyulang untuk bulan berjalan = bulan dari tanggal realisasi tgl (YYYY-MM-DD), kejadian s.d. tgl
  function forMonth(det, tgl) {
    const ym = String(tgl || '').slice(0, 7); if (!ym) return null;
    const agg = new Map(), aj = {}; let j = 0, dari = '', sampai = '';
    det.ev.forEach(([u, ulp, peny, isP, d, an]) => {
      if (!d || d.slice(0, 7) !== ym || d > tgl) return;
      j++; if (!dari || d < dari) dari = d; if (!sampai || d > sampai) sampai = d;
      const k = u + '\u0001' + ulp + '\u0001' + peny; const o = agg.get(k) || [0, 0, 0, 0]; o[isP ? 0 : 1]++; if (an) { o[isP ? 2 : 3]++; if (typeof an === 'string') { const x = aj[u] || (aj[u] = {}); x[an] = (x[an] || 0) + 1; } } agg.set(k, o);
    });
    if (!j) return null;
    const [tahun, bln] = ym.split('-').map(Number);
    return { tahun, bulan: bln, dari, sampai, baris: det.baris, unik: det.unik, j, anom: !!det.anom, anomJenis: aj, rows: [...agg].map(([k, o]) => [...k.split('\u0001'), o[0], o[1], o[2], o[3]]) };
  }
  // beberapa sheet: [{ name, rows }] -> { det (gabungan) , sheets: [{ name, ok, err, j }] }
  function parseMany(list) {
    const seen = new Set(); const out = { baris: 0, unik: 0, ev: [], bulan: [] }; const bm = new Map(); const sheets = [];
    list.forEach(({ name, rows }) => {
      try { const d = parse(rows, seen); out.baris += d.baris; out.ev.push(...d.ev); if (d.anom) out.anom = true; d.bulan.forEach(([k, n]) => bm.set(k, (bm.get(k) || 0) + n)); sheets.push({ name, ok: true, j: d.ev.length }); }
      catch (e) { sheets.push({ name, ok: false, err: e.message || String(e) }); }
    });
    out.unik = seen.size; out.bulan = [...bm].sort((x, y) => (x[0] < y[0] ? -1 : 1));
    return { det: out.ev.length ? out : null, sheets };
  }
  // bulan penuh sebelum bulan tanggal realisasi tgl; bulan dengan sedikit kejadian (sisa laporan terlambat, < 30% bulan terbanyak) diabaikan
  function prevMonths(det, tgl) {
    const ym = String(tgl || '').slice(0, 7); if (!det || !ym) return [];
    const prev = det.bulan.filter(([k]) => k < ym); if (!prev.length) return [];
    const mx = Math.max(...prev.map(([, n]) => n));
    return prev.filter(([, n]) => n >= 0.3 * mx).map(([k]) => { const [y, m] = k.split('-').map(Number); const last = new Date(y, m, 0).getDate(); return forMonth(det, `${k}-${String(last).padStart(2, '0')}`); }).filter(Boolean);
  }
  window.SSHarianDetil = { parse, parseMany, forMonth, prevMonths };
})();
