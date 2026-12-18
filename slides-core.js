// Pembuat slide PowerPoint dari database dashboard Sumkal (6 slide, gaya infografis).
// Dipakai tab "Buat Slide PowerPoint": SSSlides.build(PptxGenJS, datasets, cutoff, assets) → objek presentasi pptxgenjs.
// datasets: { kumulatif, bulanan, target, gangguan_ps, kc_bulanan, gangguan_dupont } (baris seperti di dashboard).
(function (root) {
  'use strict';
  const HEX = { navy: '13254A', blue: '1E5BC6', ink: '1B3F8F', orange: 'F28C28', green: '2E8B57', yellow: 'FFC81E', red: 'C0392B', grid: 'D9E4F2', muted: '5B6B86' };
  // warna tema ditulis langsung (hex) agar tidak bergantung pada tema PowerPoint
  const C = { text1: '13254A', text2: '1B3F8F', background1: 'FFFFFF', background2: 'EAF3FC', accent1: '1E5BC6', accent2: 'F28C28', accent3: '2E8B57', accent4: 'FFC81E', accent5: 'C0392B', accent6: '5AA7EF' };
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  const UIDS = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
  const nf = (v, d) => (v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const NAME = { ACEH: 'UID ACEH', SUMUT: 'UID SUMUT', SUMBAR: 'UID SUMBAR', RKR: 'UID RKR', S2JB: 'UID S2JB', BABEL: 'UID BABEL', LAMPUNG: 'UID LAMPUNG', KALBAR: 'UID KALBAR', KALSELTENG: 'UID KSKT', KALTIMRA: 'UID KALTIMRA' };
  const BOX = {
    ACEH: [2.3, 1.36], SUMUT: [0.3, 2.3], SUMBAR: [0.3, 3.32], RKR: [3.45, 2.36],
    S2JB: [0.75, 4.5], BABEL: [5.2, 3.86], LAMPUNG: [5.2, 4.8],
    KALBAR: [5.9, 1.8], KALTIMRA: [7.95, 2.02], KALSELTENG: [7.75, 4.3],
  };
  const BW = 1.82, BH = 0.86;
  const PINS = {"W": 1860, "H": 810, "pins": {"KALBAR": {"x": 1195.6, "y": 404.3}, "KALSELTENG": {"x": 1344.1, "y": 502.7}, "KALTIMRA": {"x": 1540.9, "y": 368.9}, "ACEH": {"x": 276.2, "y": 125.1}, "BABEL": {"x": 898.8, "y": 556.6}, "S2JB": {"x": 746.0, "y": 606.7}, "RKR": {"x": 593.4, "y": 366.0}, "LAMPUNG": {"x": 800.5, "y": 717.5}, "SUMBAR": {"x": 506.0, "y": 453.7}, "SUMUT": {"x": 415.1, "y": 256.7}}};
  const MAP = { x: 0.25, y: 1.45, w: 9.4 }; MAP.h = MAP.w * PINS.H / PINS.W;
  const pinAt = (u) => ({ x: MAP.x + PINS.pins[u].x * MAP.w / PINS.W, y: MAP.y + PINS.pins[u].y * MAP.h / PINS.H });
  const num = (v) => (v == null || v === '' ? 0 : Number(v));

  // ---------- data dari dataset dashboard ----------
  function months(D) {
    const k = (D.kumulatif || []).filter((r) => num(r.tahun) === 2026 && r.level === 'Sumkal').map((r) => num(r.bulan));
    const now = new Date(); const running = now.getFullYear() === 2026 ? now.getMonth() + 1 : 13;
    const lastS = Math.max(0, ...k.filter((m) => m < running));
    const lastG = Math.max(0, ...(D.gangguan_ps || []).map((r) => num(r.BULAN_NO)));
    const lastK = Math.max(0, ...(D.kc_bulanan || []).map((r) => num(r.BULAN_NO)));
    const lastD = Math.max(0, ...(D.gangguan_dupont || []).map((r) => num(r.BULAN_NO)));
    return { lastS, lastG, lastK, lastD, max: Math.min(lastS, lastG, lastK, lastD) };
  }
  function compute(D, m) {
    const U = [...UIDS, 'SUMKAL'];
    const lvl = (u) => (u === 'SUMKAL' ? 'Sumkal' : 'UID');
    const K = (u, b) => (D.kumulatif || []).find((r) => num(r.tahun) === 2026 && r.level === lvl(u) && String(r.uid).toUpperCase() === u && num(r.bulan) === b);
    const Bn = (u, b) => (D.bulanan || []).find((r) => num(r.tahun) === 2026 && r.level === lvl(u) && String(r.uid).toUpperCase() === u && num(r.bulan) === b);
    const Tg = (u, b) => (D.target || []).find((r) => String(r.unit).toUpperCase() === u && num(r.bulan) === b);
    const rng = [...Array(m)].map((_, i) => i + 1);
    const data = { last: m, units: {}, trend: {} };
    U.forEach((u) => {
      const k = K(u, m) || {}, t12 = Tg(u, 12) || {}, tm = Tg(u, m) || {};
      data.units[u] = {
        saidi: { t26: num(t12.target_saidi), tm: num(tm.target_saidi), r: num(k.saidi_dist) },
        saifi: { t26: num(t12.target_saifi), tm: num(tm.target_saifi), r: num(k.saifi_dist) },
      };
    });
    ['saidi', 'saifi'].forEach((mt) => { data.trend[mt] = { t: rng.map((b) => num((Tg('SUMKAL', b) || {})['target_' + mt])), r: rng.map((b) => num((K('SUMKAL', b) || {})[mt + '_dist'])) }; });
    const data3 = { last: m, saidi: { bln: {}, kum: {} }, saifi: { bln: {}, kum: {} } };
    U.forEach((u) => {
      data3.saidi.bln[u] = rng.map((b) => { const r = Bn(u, b) || {}; return num(r.pelanggan) ? num(r.jam_dist) / num(r.pelanggan) * 60 : 0; });
      data3.saifi.bln[u] = rng.map((b) => { const r = Bn(u, b) || {}; return num(r.pelanggan) ? num(r.padam_dist) / num(r.pelanggan) : 0; });
      data3.saidi.kum[u] = rng.map((b) => num((K(u, b) || {}).saidi_dist));
      data3.saifi.kum[u] = rng.map((b) => num((K(u, b) || {}).saifi_dist));
    });
    // gangguan kode J, bidang Distribusi (P/S) + koreksi/cleansing kode J
    const z = () => Array(m).fill(0);
    const mon = { P: z(), S: z(), C: z(), K: z() }; const uid = {}, uidM = {}; UIDS.forEach((u) => { uid[u] = { P: 0, S: 0, C: 0, K: 0 }; uidM[u] = { P: z(), S: z() }; });
    (D.gangguan_ps || []).forEach((r) => { const b = num(r.BULAN_NO); if (r.KODE !== 'J' || r.BIDANG !== 'DISTRIBUSI' || b > m || b < 1) return; const k = r.PS === 'Permanen' ? 'P' : r.PS === 'Sesaat' ? 'S' : null; if (!k) return; mon[k][b - 1] += num(r.JUMLAH); if (uid[r.UNIT]) { uid[r.UNIT][k] += num(r.JUMLAH); uidM[r.UNIT][k][b - 1] += num(r.JUMLAH); } });
    (D.kc_bulanan || []).forEach((r) => { const b = num(r.BULAN_NO); if (r.KODE !== 'J' || b > m || b < 1) return; const k = r.JENIS === 'Cleansing' ? 'C' : 'K'; mon[k][b - 1] += num(r.JUMLAH); if (uid[r.UID]) uid[r.UID][k] += num(r.JUMLAH); });
    const data5 = { last: m, mon, uid, uidM };
    // penyebab gangguan (Dupont), bidang Distribusi
    const cause = {}, inv = {}; const mon6 = z();
    const d6u = {}, d6p = {}; UIDS.forEach((u) => { d6u[u] = { last: m, cause: {}, inv: {}, mon: z() }; d6p[u] = { last: m, cause: {}, inv: {}, mon: z() }; });
    (D.gangguan_dupont || []).forEach((r) => { const b = num(r.BULAN_NO); if (r.BIDANG !== 'DISTRIBUSI' || b > m || b < 1) return; const c = r.CAUSE || '(kosong)'; const n = num(r.JUMLAH);
      (cause[c] = cause[c] || z())[b - 1] += n; mon6[b - 1] += n; if (c === 'Dalam Investigasi') (inv[r.UNIT] = inv[r.UNIT] || z())[b - 1] += n;
      // per UID: Dalam Investigasi dirinci per UP3
      const add = (g) => { if (!g) return; (g.cause[c] = g.cause[c] || z())[b - 1] += n; g.mon[b - 1] += n; if (c === 'Dalam Investigasi') { const up = r.UP3 || '(UP3 kosong)'; (g.inv[up] = g.inv[up] || z())[b - 1] += n; } };
      add(d6u[r.UNIT]); if (r.PS === 'Permanen') add(d6p[r.UNIT]); });
    const data6 = { last: m, cause, inv, mon: mon6 };
    return { data, data3, data5, data6, data6u: d6u, data6p: d6p };
  }

  function build(PptxGenJS, D, m, A, plan) {
    const { data, data3, data5, data6, data6u, data6p } = compute(D, m);
    const LAST = m;
    const icon = (name, color) => A.icons[name + '|' + color] || A.icons['FaCircle|FFFFFF'];
    const pres = new PptxGenJS();
    pres.layout = 'LAYOUT_WIDE';
    pres.title = `Kinerja Keandalan Sumkal s.d. ${BLN[m - 1]} 2026`;
    pres.author = 'Divisi Operasi Distribusi Sumatera dan Kalimantan';
    pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
    pres.defineSlideMaster({
      title: 'KINERJA_UID',
      background: { data: A.bg },
      objects: [
        { image: { data: A.danantara, x: 0.3, y: 0.22, w: 2.05, h: 0.51, altText: 'Danantara Indonesia' } },
        { image: { data: A.pln, x: 12.45, y: 0.12, w: 0.56, h: 0.82, altText: 'PLN' } },
      ],
    });
    const KM = [
      { key: 'saidi', name: 'SAIDI', unit: 'Menit/pelanggan', unitShort: 'menit/pelanggan', dec: 2 },
      { key: 'saifi', name: 'SAIFI', unit: 'Kali/pelanggan', unitShort: 'kali/pelanggan', dec: 2 },
    ];
    const kinerja = async (M) => {
        const s = pres.addSlide({ masterName: 'KINERJA_UID' });
        // judul
        s.addText(`KINERJA ${M.name} PER UID`, { x: 2.6, y: 0.12, w: 8.1, h: 0.55, fontSize: 30, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Judul' });
        s.addText('SUMATERA – KALIMANTAN', { x: 2.6, y: 0.64, w: 8.1, h: 0.32, fontSize: 16, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Subjudul' });
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.85, y: 1.0, w: 3.6, h: 0.36, rectRadius: 0.18, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'Periode latar' });
        s.addText(`Realisasi s.d. ${BLN[LAST - 1]} 2026`, { x: 4.85, y: 1.0, w: 3.6, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Periode' });
        s.addText([{ text: 'Satuan: ', options: { color: C.text1 } }, { text: M.unit, options: { bold: true, color: C.text1 } }], { x: 8.6, y: 1.0, w: 2.6, h: 0.36, fontSize: 11, align: 'left', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Satuan' });

        // peta + label wilayah
        s.addImage({ data: A.map, x: MAP.x, y: MAP.y, w: MAP.w, h: MAP.h, altText: 'Peta unit induk distribusi Sumatera dan Kalimantan', objectName: 'Peta' });
        const pill = (t, x, y, w) => {
          s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.32, rectRadius: 0.16, fill: { color: C.accent4 }, line: { color: C.accent4 }, objectName: t + ' latar' });
          s.addText(t, { x, y, w, h: 0.32, fontSize: 12, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: t });
        };
        pill('WILAYAH SUMATERA', 0.3, 1.38, 2.0);
        pill('WILAYAH KALIMANTAN', 7.45, 1.38, 2.2);

        // garis penunjuk dulu (di bawah kotak dan pin)
        for (const u of Object.keys(BOX)) {
          const p = pinAt(u); const [bx, by] = BOX[u];
          const cx = Math.min(Math.max(p.x, bx), bx + BW), cy = Math.min(Math.max(p.y, by), by + BH);
          const ex = cx === p.x && cy === p.y ? bx : cx, ey = cy;
          const x1 = Math.min(ex, p.x), y1 = Math.min(ey, p.y);
          s.addShape(pres.shapes.LINE, { x: x1, y: y1, w: Math.max(0.01, Math.abs(p.x - ex)), h: Math.max(0.01, Math.abs(p.y - ey)), flipH: (p.x - ex) * (p.y - ey) < 0, line: { color: C.accent5, width: 1.5 }, objectName: 'Penunjuk ' + NAME[u] });
        }
        // pin
        for (const u of Object.keys(BOX)) {
          const p = pinAt(u);
          s.addImage({ data: A.pin, x: p.x - 0.13, y: p.y - 0.35, w: 0.26, h: 0.35, altText: 'Penanda ' + NAME[u], objectName: 'Pin ' + NAME[u] });
        }
        // kotak keterangan per UID
        for (const u of Object.keys(BOX)) {
          const v = data.units[u][M.key]; const [bx, by] = BOX[u];
          const ok = v.r <= v.tm;
          const cellL = { fontSize: 9, color: C.text1, margin: [0, 0.05, 0, 0.07], valign: 'middle' };
          const cellR = { fontSize: 9, bold: true, color: C.text1, align: 'right', margin: [0, 0.07, 0, 0.05], valign: 'middle' };
          s.addTable([
            [{ text: NAME[u], options: { colspan: 2, bold: true, fontSize: 10, color: C.text2, fill: { color: 'DCEBFB' }, margin: [0, 0.07, 0, 0.07], valign: 'middle' } }],
            [{ text: "Target '26", options: cellL }, { text: nf(v.t26, M.dec), options: cellR }],
            [{ text: `Target s.d. ${BS[LAST - 1].charAt(0) + BS[LAST - 1].slice(1).toLowerCase()}`, options: cellL }, { text: nf(v.tm, M.dec), options: cellR }],
            [{ text: 'Realisasi', options: { ...cellL, bold: true } }, { text: nf(v.r, M.dec), options: { ...cellR, color: C.background1, fill: { color: ok ? HEX.green : HEX.red } } }],
          ], { x: bx, y: by, w: BW, colW: [1.12, 0.7], rowH: [0.23, 0.21, 0.21, 0.21], fill: { color: 'FFFFFF' }, border: { type: 'solid', color: 'B9CFEA', pt: 0.75 }, fontFace: 'Arial', objectName: 'Kotak ' + NAME[u] });
        }

        // rekap Sumkal (kanan)
        const S = data.units.SUMKAL[M.key];
        const cap = 2 - S.r / S.tm;
        const RX = 9.85, RW = 3.2;
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: RX, y: 1.45, w: RW, h: 4.15, rectRadius: 0.12, fill: { color: 'FFFFFF' }, line: { color: 'C9DCF2', width: 1 }, shadow: { type: 'outer', color: '7A9CC6', opacity: 0.25, blur: 8, offset: 2, angle: 90 }, objectName: 'Rekap latar' });
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: RX, y: 1.45, w: RW, h: 0.55, rectRadius: 0.12, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: 'Rekap judul latar' });
        s.addText(`REKAP KINERJA ${M.name} SUMKAL`, { x: RX, y: 1.45, w: RW, h: 0.55, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Rekap judul' });
        const cards = [
          { ic: icon('FaBullseye', 'FFFFFF'), col: HEX.ink, tint: 'EAF2FC', lab: 'TARGET 2026', val: nf(S.t26, M.dec), sub: M.unitShort },
          { ic: icon('FaCalendarCheck', 'FFFFFF'), col: HEX.ink, tint: 'EAF2FC', lab: `TARGET S.D. ${BS[LAST - 1]} 2026`, val: nf(S.tm, M.dec), sub: M.unitShort },
          { ic: icon('FaChartLine', 'FFFFFF'), col: cap >= 1 ? HEX.green : HEX.red, tint: cap >= 1 ? 'E6F4EC' : 'FBE9E7', lab: `REALISASI S.D. ${BS[LAST - 1]} 2026`, val: nf(S.r, M.dec), sub: `${M.unitShort} (${nf(cap * 100, 2)}%)` },
        ];
        cards.forEach((c, i) => {
          const y = 2.15 + i * 1.12;
          s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: RX + 0.15, y, w: RW - 0.3, h: 1.0, rectRadius: 0.1, fill: { color: c.tint }, line: { color: c.tint }, objectName: c.lab + ' latar' });
          s.addShape(pres.shapes.OVAL, { x: RX + 0.3, y: y + 0.2, w: 0.6, h: 0.6, fill: { color: c.col }, line: { color: c.col }, objectName: c.lab + ' ikon latar' });
          s.addImage({ data: c.ic, x: RX + 0.44, y: y + 0.34, w: 0.32, h: 0.32, altText: c.lab, objectName: c.lab + ' ikon' });
          s.addText(c.lab, { x: RX + 1.05, y: y + 0.08, w: RW - 1.3, h: 0.24, fontSize: 10, bold: true, color: c.col, margin: 0, valign: 'middle', isTextBox: true, objectName: c.lab });
          s.addText(c.val, { x: RX + 1.05, y: y + 0.3, w: RW - 1.3, h: 0.42, fontSize: 24, bold: true, color: C.text1, margin: 0, valign: 'middle', isTextBox: true, objectName: c.lab + ' nilai' });
          s.addText(c.sub, { x: RX + 1.05, y: y + 0.72, w: RW - 1.3, h: 0.22, fontSize: 10, color: HEX.muted, margin: 0, valign: 'middle', isTextBox: true, objectName: c.lab + ' satuan' });
        });

        // tren Sumkal
        const TY = 5.84;
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.25, y: TY, w: 12.83, h: 1.52, rectRadius: 0.1, fill: { color: 'FFFFFF' }, line: { color: 'C9DCF2', width: 1 }, objectName: 'Tren latar' });
        s.addText([{ text: `TREN ${M.name} SUMKAL `, options: { bold: true, color: C.text1 } }, { text: `(${M.unit}, kumulatif)`, options: { color: HEX.muted } }], { x: 0.45, y: TY + 0.06, w: 6, h: 0.28, fontSize: 12, margin: 0, valign: 'middle', isTextBox: true, objectName: 'Tren judul' });
        const T = data.trend[M.key];
        const labels = BS.slice(0, LAST);
        const lab = (pos, col) => ({ showValue: true, dataLabelPosition: pos, dataLabelFontSize: 8, dataLabelFontFace: '+mn-lt', dataLabelFormatCode: '#,##0.00', dataLabelColor: col, lineSize: 2.25, lineDataSymbol: 'circle', lineDataSymbolSize: 7 });
        s.addChart([
          { type: pres.charts.LINE, data: [{ name: 'Target Sumkal', labels, values: T.t.map((v) => +v.toFixed(M.dec)) }], options: { chartColors: [HEX.orange], ...lab('t', 'B4600F') } },
          { type: pres.charts.LINE, data: [{ name: 'Realisasi Sumkal', labels, values: T.r.map((v) => +v.toFixed(M.dec)) }], options: { chartColors: [HEX.blue], ...lab('b', HEX.blue) } },
        ], {
          x: 0.35, y: TY + 0.28, w: 12.6, h: 1.22, valAxisMinVal: +(-Math.max(...T.t) * 0.14).toFixed(2), valAxisMaxVal: +(Math.max(...T.t) * 1.12).toFixed(2),
          catAxisLabelColor: HEX.muted, catAxisLabelFontSize: 9, catAxisLabelFontFace: '+mn-lt', catAxisLineShow: false,
          valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
          showLegend: true, legendPos: 'r', legendFontSize: 9, legendFontFace: '+mn-lt', legendColor: HEX.navy,
          objectName: 'Tren grafik',
        });
        s.addNotes(`Sumber: dashboard SAIDI SAIFI Sumkal 2026 (komponen Distribusi, nilai kumulatif Januari–${BLN[LAST - 1]} 2026). Target per UID dari Target-26 sheet target kewenangan 2026; target Sumkal dari Target_SUMKAL_2026.xlsx. Pencapaian = 2 − realisasi ÷ target s.d. ${BLN[LAST - 1]}. Warna hijau pada realisasi: di bawah atau sama dengan target s.d. ${BLN[LAST - 1]}; merah: melampaui target.`);
    };

    const ctx3 = { C, HEX, BLN, BS, nf, icon, targets: { saidi: data.units.SUMKAL.saidi, saifi: data.units.SUMKAL.saifi }, data3, data5, data6, data6u, data6p };
    const CORE = {
      1: () => kinerja(KM[0]),
      2: () => kinerja(KM[1]),
      3: () => slide3(pres, ctx3, { key: 'saidi', name: 'SAIDI', unit: 'menit/pelanggan', unitS: 'menit/plg', raw: 'jam padam', md: 2, kd: 2 }),
      4: () => slide3(pres, ctx3, { key: 'saifi', name: 'SAIFI', unit: 'kali/pelanggan', unitS: 'kali/plg', raw: 'kali padam', md: 3, kd: 2 }),
      5: () => slide5(pres, ctx3),
      6: () => slide6(pres, ctx3),
      7: () => slideWorkplan(pres, { C, HEX, D, A }),
      8: () => slideKondisi(pres, { C, A }),
      9: () => slideIsolated(pres, { C, A }),
      10: () => slideHealth(pres, { C, A }),
      11: () => slide5(pres, ctx3, { ps: true }),
      12: () => slide5(pres, ctx3, { ps: true, monthly: true }),
      13: () => slide6(pres, ctx3, { uid: 'S2JB' }),
      14: () => slide6(pres, ctx3, { uid: 'KALBAR' }),
      15: () => slide6(pres, ctx3, { uid: 'KALSELTENG' }),
      16: () => slide6(pres, ctx3, { uid: 'KALTIMRA' }),
      17: () => slide6(pres, ctx3, { uid: 'RKR' }),
      18: () => slide6(pres, ctx3, { uid: 'KALTIMRA', perm: true }),
    };
    // plan: urutan slide paparan. {k:'core', n:1..9} slide data; {k:'img', data, w, h} slide gambar;
    // {k:'pptx'} slide kosong sebagai tempat slide dari file PowerPoint (diisi oleh SSPptxMerge).
    const P = plan || [1, 2, 3, 4, 5, 6].map((n) => ({ k: 'core', n }));
    const QX = { data, data3, data5, data6, data6u, data6p, D, A, m };
    return (async () => {
      for (const it of P) {
        if (it.k === 'core' && CORE[it.n]) {
          await CORE[it.n]();
          // Quick Summary di atas isi slide (ringkasan otomatis dari data slide itu)
          let q = null; try { q = quickOf(it.n, QX); } catch (e) { q = null; }
          if (q) addQuick(pres, pres._slides[pres._slides.length - 1], q);
        }
        else if (it.k === 'img') {
          const s = pres.addSlide(); s.background = { color: 'FFFFFF' };
          const W = 13.333, H = 7.5, r = Math.min(W / (it.w || W), H / (it.h || H));
          const w = (it.w || W) * r, h = (it.h || H) * r;
          s.addImage({ data: it.data, x: (W - w) / 2, y: (H - h) / 2, w, h, altText: it.name || 'Slide gambar' });
        } else pres.addSlide();
      }
      return pres;
    })();
  }

  // ---------- Quick Summary ----------
  // Pita ringkasan di bawah judul tiap slide data. Isi slide di bawah judul diperkecil merata (posisi, ukuran,
  // huruf, tabel, grafik) agar pita muat tanpa mengubah susunan slide.
  const SH = { ACEH: 'Aceh', SUMUT: 'Sumut', SUMBAR: 'Sumbar', RKR: 'RKR', S2JB: 'S2JB', BABEL: 'Babel', LAMPUNG: 'Lampung', KALBAR: 'Kalbar', KALSELTENG: 'KSKT', KALTIMRA: 'Kaltimra' };
  const QHDR = new Set(['Judul', 'Subjudul', 'Periode', 'Periode latar', 'Satuan', 'Tanggal', 'Tanggal latar', 'Kriteria']);
  const QH = 0.56;
  function addQuick(pres, s, items) {
    const EMU = 914400, isE = (v) => typeof v === 'number' && v > 100, rd = (v) => (isE(v) ? v / EMU : v || 0);
    const objs = s._slideObjects.filter((o) => o.options && typeof o.options.y === 'number');
    const hdr = objs.filter((o) => QHDR.has(o.options.objectName)), body = objs.filter((o) => !QHDR.has(o.options.objectName));
    const bot = (o) => { const q = o.options; let h = rd(q.h); if (o._type === 'table' && !h) h = Array.isArray(q.rowH) ? q.rowH.reduce((a, b) => a + b, 0) : typeof q.rowH === 'number' ? q.rowH * (o.arrTabRows || []).length : 0; return rd(q.y) + h; };
    const HB = hdr.length ? Math.max(...hdr.map(bot)) : 1.0;
    const QY = HB + 0.06, top = QY + QH + 0.08;
    if (body.length) {
      const C0 = Math.min(...body.map((o) => rd(o.options.y))), B = Math.min(7.46, Math.max(...body.map(bot)));
      if (C0 < top && B > top + 1) {
        const f = (B - top) / (B - C0), CX = 13.333 / 2;
        const fs = (q) => { if (q && typeof q.fontSize === 'number') q.fontSize = Math.round(q.fontSize * f * 10) / 10; };
        const runs = (t) => { if (Array.isArray(t)) t.forEach((r) => r && fs(r.options)); };
        const mg = (q) => { if (q && Array.isArray(q.margin)) q.margin = q.margin.map((v) => v * f); };
        const pos = (q, k, fn) => { if (typeof q[k] !== 'number') return; const e = isE(q[k]); const v = fn(e ? q[k] / EMU : q[k]); q[k] = e ? Math.round(v * EMU) : v; };
        body.forEach((o) => {
          const q = o.options;
          pos(q, 'x', (v) => CX + (v - CX) * f); pos(q, 'y', (v) => top + (v - C0) * f); pos(q, 'w', (v) => v * f); pos(q, 'h', (v) => v * f);
          if (typeof q.rectRadius === 'number') q.rectRadius *= f;
          if (q.sizing && typeof q.sizing.w === 'number') { q.sizing.w *= f; q.sizing.h *= f; }
          fs(q); runs(o.text);
          if (o._type === 'chart') Object.keys(q).forEach((k) => { if (/FontSize$/.test(k) && typeof q[k] === 'number') q[k] = Math.round(q[k] * f * 10) / 10; });
          if (o._type === 'table') {
            ['rowH', 'colW'].forEach((k) => { if (Array.isArray(q[k])) q[k] = q[k].map((v) => v * f); else if (typeof q[k] === 'number') q[k] *= f; }); mg(q);
            (o.arrTabRows || []).forEach((row) => row.forEach((c) => { if (!c) return; fs(c.options); mg(c.options); runs(c.text); }));
          }
        });
      }
    }
    // pita
    const X0 = 0.3, W0 = 12.73, LW = 1.5;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: X0, y: QY, w: W0, h: QH, rectRadius: 0.08, fill: { color: 'FFF7E0' }, line: { color: 'F2C14E', width: 1 }, objectName: 'Quick Summary latar' });
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: X0, y: QY, w: LW, h: QH, rectRadius: 0.08, fill: { color: '13254A' }, line: { color: '13254A' }, objectName: 'Quick Summary label latar' });
    s.addText([{ text: 'QUICK', options: { breakLine: true } }, { text: 'SUMMARY' }], { x: X0, y: QY, w: LW, h: QH, fontSize: 11, bold: true, color: 'FFC81E', align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Quick Summary label' });
    // isi ringkasan: satu paragraf utuh; bagian di antara ** ditebalkan
    const runs = String(items).split('**').map((t, i) => ({ text: t, options: { bold: i % 2 === 1, color: '13254A' } })).filter((r) => r.text);
    s.addText(runs, { x: X0 + LW + 0.14, y: QY + 0.02, w: W0 - LW - 0.24, h: QH - 0.04, fontSize: 9, fontFace: 'Arial', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Quick Summary teks' });
  }
  // Ringkasan sebagai satu paragraf kohesif; bagian di antara ** ditebalkan.
  function quickOf(n, X) {
    const m = X.m, B = BLN[m - 1], Bp = m > 1 ? BLN[m - 2] : null;
    const n0 = (v) => nf(v, 0), p1 = (v) => nf(v, 1) + '%';
    const arah = (a, b, fm) => (a > b ? `naik ${fm(a - b)}` : a < b ? `turun ${fm(b - a)}` : 'sama');
    const arahP = (a, b) => (!b ? '' : a === b ? 'sama' : `${a > b ? 'naik' : 'turun'} ${p1(Math.abs(a - b) / b * 100)}`);
    const sum = (a) => (a || []).reduce((x, y) => x + y, 0);
    const lab = (c) => (c === '(kosong)' ? 'Tidak ada keterangan' : c);
    const daftar = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' dan ' + a[a.length - 1]);
    if (n === 1 || n === 2) {
      const k = n === 1 ? 'saidi' : 'saifi', K = k.toUpperCase(), un = n === 1 ? 'menit/plg' : 'kali/plg', S = X.data.units.SUMKAL[k];
      const cap = S.tm ? (2 - S.r / S.tm) * 100 : 0, aman = S.r <= S.tm;
      const ok = UIDS.filter((u) => X.data.units[u][k].r <= X.data.units[u][k].tm), bad = UIDS.filter((u) => !ok.includes(u));
      const sisa = S.t26 - S.r;
      let t = `${K} Sumkal s.d. ${B} sebesar **${nf(S.r, 2)} ${un}**, sehingga ${aman ? 'telah mencapai' : 'belum mencapai'} target ${nf(S.tm, 2)} (capaian ${nf(cap, 2)}%)`;
      t += !bad.length ? ', dan **seluruh 10 UID** juga telah mencapai target.' : !ok.length ? ', dan **seluruh UID** belum mencapai target.'
        : `; **${ok.length} dari 10 UID** telah mencapai target, sedangkan ${daftar(bad.map((u) => SH[u]))} belum mencapai target.`;
      t += sisa >= 0 ? ` Terhadap target tahunan ${nf(S.t26, 2)}, masih tersedia ruang **${nf(sisa, 2)} ${un}** hingga akhir 2026.`
        : ` Realisasi ini sudah **${nf(-sisa, 2)} ${un} di atas** target tahunan ${nf(S.t26, 2)}.`;
      return t;
    }
    if (n === 3 || n === 4) {
      const k = n === 3 ? 'saidi' : 'saifi', K = k.toUpperCase(), un = n === 3 ? 'menit/plg' : 'kali/plg', md = n === 3 ? 2 : 3, fm = (v) => nf(v, md), f2 = (v) => nf(v, 2);
      const bl = X.data3[k].bln, ku = X.data3[k].kum, T = X.data.units.SUMKAL[k];
      const now = bl.SUMKAL[m - 1], prv = m > 1 ? bl.SUMKAL[m - 2] : null, kum = ku.SUMKAL[m - 1];
      const srt = [...UIDS].sort((a, b) => bl[b][m - 1] - bl[a][m - 1]); const ks = [...UIDS].sort((a, b) => ku[b][m - 1] - ku[a][m - 1]);
      let t = `${K} Sumkal bulan ${B} sebesar **${fm(now)} ${un}**${prv != null ? `, ${arah(now, prv, fm)} dibanding ${Bp}` : ''}.`;
      t += ` Pada bulan ini, nilai tertinggi ada di ${SH[srt[0]]} (${fm(bl[srt[0]][m - 1])}) dan terendah di ${SH[srt[9]]} (${fm(bl[srt[9]][m - 1])}).`;
      t += ` Secara kumulatif, Sumkal sebesar **${f2(kum)}** sehingga ${kum <= T.tm ? 'telah mencapai' : 'belum mencapai'} target s.d. ${B} ${f2(T.tm)}, dengan kumulatif tertinggi di ${SH[ks[0]]} (${f2(ku[ks[0]][m - 1])}).`;
      return t;
    }
    if (n === 5 || n === 11 || n === 12) {
      const d = X.data5, P = sum(d.mon.P), S = sum(d.mon.S), Cn = sum(d.mon.C), ps = n !== 5;
      const tot = P + S + (ps ? 0 : Cn), mt = (i) => d.mon.P[i] + d.mon.S[i] + (ps ? 0 : d.mon.C[i]);
      const ut = (u) => d.uid[u].P + d.uid[u].S + (ps ? 0 : d.uid[u].C); const srt = [...UIDS].sort((a, b) => ut(b) - ut(a));
      let t = `Sepanjang Januari–${B} terjadi **${n0(tot)} kali** gangguan penyulang, `;
      t += ps ? `didominasi gangguan sesaat ${n0(S)} kali (${p1(S / tot * 100)}), sementara permanen ${n0(P)} kali (${p1(P / tot * 100)}).`
        : `didominasi gangguan sesaat (${p1(S / tot * 100)}), disusul permanen (${p1(P / tot * 100)}) dan data cleansing (${p1(Cn / tot * 100)}); di luar itu tercatat ${n0(sum(d.mon.K))} event koreksi.`;
      t += ` Pada ${B} sendiri tercatat ${n0(mt(m - 1))} kali${m > 1 ? `, ${arahP(mt(m - 1), mt(m - 2))} dari ${Bp}` : ''}.`;
      t += ` Kontributor terbesar adalah **${SH[srt[0]]}** dengan ${n0(ut(srt[0]))} kali (${p1(ut(srt[0]) / tot * 100)} Sumkal), diikuti ${SH[srt[1]]} (${n0(ut(srt[1]))}) dan ${SH[srt[2]]} (${n0(ut(srt[2]))}).`;
      return t;
    }
    if (n === 6 || (n >= 13 && n <= 18)) {
      const U = { 13: 'S2JB', 14: 'KALBAR', 15: 'KALSELTENG', 16: 'KALTIMRA', 17: 'RKR', 18: 'KALTIMRA' }[n], PM = n === 18;
      const d = U ? (PM ? X.data6p : X.data6u)[U] : X.data6; const tot = sum(d.mon); if (!tot) return null;
      const cs = Object.keys(d.cause).map((c) => [c, sum(d.cause[c])]).sort((a, b) => b[1] - a[1]);
      const di = cs.find((c) => c[0] === 'Dalam Investigasi'); const iv = Object.keys(d.inv).map((u) => [u, sum(d.inv[u])]).sort((a, b) => b[1] - a[1]);
      const pc = (c) => `${lab(c[0])} (${n0(c[1])} kejadian, ${p1(c[1] / tot * 100)})`;
      const wil = U ? (iv.length ? 'UP3 ' + iv[0][0] : '') : iv.length ? 'UID ' + (SH[iv[0][0]] || iv[0][0]) : '';
      let t = `Sepanjang Januari–${B} tercatat **${n0(tot)} ${PM ? 'gangguan permanen' : 'kejadian gangguan'}**${U ? ` di UID ${SH[U]}` : ''}${d.mon[m - 1] ? `, dengan ${n0(d.mon[m - 1])} kejadian pada ${B}${m > 1 && d.mon[m - 2] ? ` (${arahP(d.mon[m - 1], d.mon[m - 2])} dari ${Bp})` : ''}` : `, namun belum ada kejadian tercatat pada ${B}`}.`;
      t += ` Penyebab terbesar adalah **${pc(cs[0])}**${cs[1] ? `, disusul ${pc(cs[1])}` : ''}.`;
      if (di && di[1] && iv.length) {
        t += di === cs[0] ? ` Karena porsi terbesar masih berstatus Dalam Investigasi, penuntasan investigasi perlu diprioritaskan, terutama di ${wil} (${n0(iv[0][1])} kejadian).`
          : di === cs[1] ? ` Kejadian Dalam Investigasi tersebut paling banyak di ${wil} (${n0(iv[0][1])}), sehingga perlu segera dituntaskan.`
          : ` Selain itu, ${n0(di[1])} kejadian (${p1(di[1] / tot * 100)}) masih Dalam Investigasi, terbanyak di ${wil} (${n0(iv[0][1])}).`;
      } else if (cs[2]) t += ` Penyebab berikutnya adalah ${pc(cs[2])}.`;
      return t;
    }
    if (n === 7) {
      const rows = X.D.workplan || []; const get = (u, k) => rows.find((r) => r.wil === 'SUMKAL' && r.unit === u && r.program === k);
      const PG = [['pdkb', 'PDKB'], ['tebang', 'Tebang Tuntas'], ['pangkas', 'Pangkas (ROW)'], ['proteksi', 'Optimasi Proteksi'], ['binatang', 'Penghalang Binatang']];
      const rt = PG.map(([k, h]) => { const v = get('TOTAL', k); return { h, k, r: v && v.target ? v.realisasi / v.target : null }; }).filter((x) => x.r != null);
      if (!rt.length) return null; const srt = [...rt].sort((a, b) => a.r - b.r), hi = srt[srt.length - 1], lo = srt[0];
      const units = UIDS.filter((u) => rows.some((r) => r.wil === 'SUMKAL' && r.unit === u));
      const low = units.filter((u) => PG.some(([k]) => { const v = get(u, k); return v && v.target && v.realisasi / v.target < 0.9; }));
      let t = `**${rt.filter((x) => x.r >= 1).length} dari ${rt.length} program** work plan Sumkal sudah mencapai target, dengan capaian tertinggi ${hi.h} (${p1(hi.r * 100)}) dan terendah ${lo.h} (${p1(lo.r * 100)}).`;
      t += low.length ? ` ${rt.every((x) => x.r >= 1) ? 'Meski demikian, perhatian' : 'Perhatian'} perlu diberikan pada **${low.length} unit induk** yang masih memiliki program di bawah 90%, yaitu ${daftar(low.map((u) => SH[u]))}.` : ' Seluruh unit induk sudah mencapai minimal 90% di setiap program.';
      return t;
    }
    if (n === 8) {
      const S = kondisiSnap(X.A.kondisi); if (!S) return null; const g = S.tot || {}; const mw = (v) => (v == null || !isFinite(+v) ? '–' : nf(+v, 0) + ' MW');
      let t = `Grid Sumkal memiliki DMP ${mw(g.dmp)} dengan beban puncak ${mw(g.bp)}, sehingga cadangan **${mw(g.cad)}**${g.st ? ` (${g.st.toLowerCase()})` : ''}.`;
      const st2 = (si, de) => `${n0(si)} siaga dan ${de ? n0(de) + ' defisit' : 'tidak ada yang defisit'}`;
      t += ` Saat ini sistem grid tercatat ${st2(S.grid.siaga, S.grid.defisit)}, sementara sistem isolated ${st2(S.isol.siaga, S.isol.defisit)}.`;
      t += !S.nDef ? ' Tidak ada sistem yang berstatus defisit.' : S.def4 ? ` Dari **${n0(S.nDef)} sistem defisit** tersebut, ${n0(S.def4)} sudah berlangsung lebih dari 4 hari.` : ' Sistem defisit tersebut seluruhnya belum berlangsung lebih dari 4 hari.';
      return t;
    }
    if (n === 9) {
      const S = isolatedSnap(X.A.kondisi); if (!S) return null; const g = S.tot;
      const dU = S.U.filter((u) => u.d).sort((a, b) => b.d - a.d);
      let t = `Dari **${n0(g.t)} sistem isolated**, ${n0(g.n)} berstatus normal, ${n0(g.si)} siaga, dan ${n0(g.d)} defisit${g.ne ? `, sedangkan ${n0(g.ne)} belum ada data` : ''}.`;
      t += ` Sebanyak **${n0(g.lt)} sistem (${p1(g.t ? g.lt / g.t * 100 : 0)})** masih menyala kurang dari 24 jam`;
      t += dU.length ? `, dan defisit terbanyak berada di ${daftar(dU.slice(0, 2).map((u) => `${IUSHORT[u.u] || u.u} (${n0(u.d)} sistem)`))}.` : ', dan tidak ada sistem isolated yang defisit.';
      return t;
    }
    if (n === 10) {
      const H = X.A.hi; if (!H || !H.sum) return null; const S = H.sum, P = H.prevSum || {};
      const ku = UIDS.filter((u) => H.units[u] && H.units[u].k).sort((a, b) => H.units[b].k - H.units[a].k);
      let t = `Dari ${n0(S.t)} penyulang terganggu, **${n0(S.k)} penyulang (${p1(S.t ? S.k / S.t * 100 : 0)}) berstatus kronis**, ${n0(S.s)} sakit, dan ${n0(S.h)} sehat.`;
      if (H.prevM) t += H.berjalan ? ` Karena ${BLN[H.bulan - 1]} masih berjalan (s.d. tanggal ${+String(H.sampai).slice(8)}), sebagai pembanding ${BLN[H.prevM - 1]} sebulan penuh mencatat ${n0(P.k || 0)} kronis dan ${n0(P.s || 0)} sakit.`
        : ` Dibanding ${BLN[H.prevM - 1]}, jumlah penyulang kronis ${(S.k === (P.k || 0)) ? 'tetap' : arah(S.k, P.k || 0, n0)} (sebelumnya ${n0(P.k || 0)}).`;
      if (ku.length) t += ` Penyulang kronis paling banyak berada di ${daftar(ku.slice(0, 3).map((u) => `${SH[u]} (${n0(H.units[u].k)})`))}.`;
      return t;
    }
    return null;
  }

  // ---------- slide SAIDI/SAIFI jaringan distribusi ----------
  // Slide SAIDI/SAIFI jaringan distribusi Sumatera–Kalimantan per UID, bulanan dan kumulatif (Jan s.d. bulan terakhir).
  
  async function slide3(pres, ctx, M) {
    const { C, HEX, BLN, BS, nf, icon } = ctx;
    const target = ctx.targets[M.key];
    const d0 = ctx.data3;
    const d = { last: d0.last, bln: d0[M.key].bln, kum: d0[M.key].kum };
    const LAST = d.last;
    const U = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
    const COL = { ACEH: 'E8414B', SUMUT: '2F80ED', SUMBAR: '27AE60', RKR: 'F2994A', S2JB: '9B51E0', BABEL: 'F2C94C', LAMPUNG: '56CCF2', KALBAR: 'EB5A9A', KALSELTENG: 'BB9BE8', KALTIMRA: '9AA3AE', SUMKAL: '13254A' };
    const NM = (u) => (u === 'KALSELTENG' ? 'KALSELTENG' : u);
    const MON = BS.slice(0, LAST);
    const f2 = (v) => nf(v, M.kd); // nilai kumulatif
    const fm = (v) => nf(v, M.md); // nilai bulanan
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
  
    // ---------- judul ----------
    s.addText(`${M.name} JARINGAN DISTRIBUSI SUMATERA – KALIMANTAN`, { x: 2.45, y: 0.1, w: 8.45, h: 0.42, fontSize: 19, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Judul' });
    s.addText(`JANUARI – ${BLN[LAST - 1].toUpperCase()} 2026`, { x: 2.5, y: 0.5, w: 8.35, h: 0.32, fontSize: 18, bold: true, color: C.text1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Periode' });
    s.addText(`(Dalam ${M.unit})`, { x: 2.5, y: 0.8, w: 8.35, h: 0.22, fontSize: 11, color: C.accent1, align: 'center', valign: 'middle', margin: 0, isTextBox: true, objectName: 'Satuan' });
  
    // ---------- angka kunci ----------
    const S = d.bln.SUMKAL, sep = S[LAST - 1], prev = S[LAST - 2];
    const avg = S.reduce((a, b) => a + b, 0) / LAST;
    const cur = U.map((u) => [u, d.bln[u][LAST - 1]]).sort((a, b) => a[1] - b[1]);
    const lo = cur[0], hi = cur[cur.length - 1];
    const kum = d.kum.SUMKAL[LAST - 1];
    const KY = 1.1, KH = 1.42;
    const card = (x, w, tint, name) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: KY, w, h: KH, rectRadius: 0.1, fill: { color: tint }, line: { color: 'C9DCF2', width: 1 }, shadow: { type: 'outer', color: '7A9CC6', opacity: 0.2, blur: 6, offset: 1.5, angle: 90 }, objectName: name });
    const circ = async (x, y, col, Comp, name) => {
      s.addShape(pres.shapes.OVAL, { x, y, w: 0.46, h: 0.46, fill: { color: col }, line: { color: col }, objectName: name + ' ikon latar' });
      s.addImage({ data: await icon(Comp, 'FFFFFF'), x: x + 0.11, y: y + 0.11, w: 0.24, h: 0.24, altText: name, objectName: name + ' ikon' });
    };
    const T = (t, o, name) => s.addText(t, { margin: 0, isTextBox: true, objectName: name, ...o });
    const delta = (v, base, x, y, w, lab, name) => {
      const up = v > base; const col = up ? HEX.red : HEX.green;
      T([{ text: `${up ? '▲ +' : '▼ −'}${fm(Math.abs(v - base))}`, options: { bold: true, color: col } }, { text: ` ${lab}`, options: { color: HEX.muted } }], { x, y, w, h: 0.22, fontSize: 9, valign: 'middle' }, name);
    };
    const bigCard = async (x0, w0, col, Comp, title, val, deltaArgs, name) => {
      card(x0, w0, 'FFFFFF', name);
      await circ(x0 + 0.12, KY + 0.12, col, Comp, name);
      T(title, { x: x0 + 0.65, y: KY + 0.1, w: w0 - 0.72, h: 0.48, fontSize: 10, bold: true, color: C.text1, valign: 'middle' }, name + ' judul');
      T(val, { x: x0 + 0.12, y: KY + 0.62, w: w0 - 0.24, h: 0.4, fontSize: 24, bold: true, color: C.text1, valign: 'middle' }, name + ' nilai');
      T(M.unit, { x: x0 + 0.12, y: KY + 0.99, w: w0 - 0.24, h: 0.18, fontSize: 9, color: HEX.muted, valign: 'middle' }, name + ' satuan');
      delta(deltaArgs[0], deltaArgs[1], x0 + 0.12, KY + 1.17, w0 - 0.2, deltaArgs[2], name + ' perubahan');
    };
    let x = 0.25; const w1 = 2.0, w2 = 2.0;
    await bigCard(x, w1, HEX.navy, 'FaStopwatch', `${M.name} SUMKAL\n${BLN[LAST - 1].toUpperCase()} 2026`, fm(sep), [sep, prev, `dari ${BS[LAST - 2].charAt(0) + BS[LAST - 2].slice(1).toLowerCase()} (${fm(prev)})`], M.name + ' Sumkal bulan ini');
    x += w1 + 0.1;
    await bigCard(x, w2, HEX.blue, 'FaChartBar', `RATA-RATA ${M.name}\nJAN – ${BS[LAST - 1]} 2026`, fm(avg), [avg, S[0], `dari Jan (${fm(S[0])})`], 'Rata-rata ' + M.name + ' Sumkal');
    // 3 terendah, 4 tertinggi
    const extreme = async (x0, tint, col, Comp, lab, [u, v], name) => {
      card(x0, 1.85, tint, name);
      await circ(x0 + 0.12, KY + 0.12, col, Comp, name);
      T(`${lab}\n${NM(u)}`, { x: x0 + 0.65, y: KY + 0.08, w: 1.15, h: 0.46, fontSize: 10, bold: true, color: col, valign: 'middle' }, name + ' judul');
      T(`${BLN[LAST - 1]} 2026`, { x: x0 + 0.65, y: KY + 0.52, w: 1.15, h: 0.2, fontSize: 9, color: HEX.muted, valign: 'middle' }, name + ' bulan');
      T(fm(v), { x: x0 + 0.12, y: KY + 0.74, w: 1.61, h: 0.42, fontSize: 26, bold: true, color: col === HEX.green ? C.text1 : col, align: 'center', valign: 'middle' }, name + ' nilai');
      T(M.unit, { x: x0 + 0.12, y: KY + 1.14, w: 1.61, h: 0.2, fontSize: 9.5, color: HEX.muted, align: 'center', valign: 'middle' }, name + ' satuan');
    };
    x += w2 + 0.1; await extreme(x, 'EEF8F1', HEX.green, 'FaArrowDown', 'TERENDAH', lo, 'UID terendah');
    x += 1.85 + 0.1; await extreme(x, 'FDEDEB', HEX.red, 'FaArrowUp', 'TERTINGGI', hi, 'UID tertinggi');
    // 5 kumulatif
    x += 1.85 + 0.1; const w5 = 1.85;
    card(x, w5, 'FFFFFF', M.name + ' kumulatif Sumkal');
    s.addShape(pres.shapes.OVAL, { x: x + 0.12, y: KY + 0.12, w: 0.46, h: 0.46, fill: { color: HEX.blue }, line: { color: HEX.blue }, objectName: M.name + ' kumulatif ikon latar' });
    T('Σ', { x: x + 0.12, y: KY + 0.12, w: 0.46, h: 0.46, fontSize: 18, bold: true, color: C.background1, align: 'center', valign: 'middle' }, M.name + ' kumulatif ikon');
    T(`KUMULATIF\nSUMKAL`, { x: x + 0.65, y: KY + 0.08, w: 1.15, h: 0.46, fontSize: 10, bold: true, color: C.text1, valign: 'middle' }, M.name + ' kumulatif judul');
    T(`s.d. ${BS[LAST - 1].charAt(0) + BS[LAST - 1].slice(1).toLowerCase()} 2026`, { x: x + 0.65, y: KY + 0.52, w: 1.15, h: 0.2, fontSize: 9, color: HEX.muted, valign: 'middle' }, M.name + ' kumulatif periode');
    T(f2(kum), { x: x + 0.12, y: KY + 0.74, w: 1.61, h: 0.42, fontSize: 26, bold: true, color: C.text1, align: 'center', valign: 'middle' }, M.name + ' kumulatif nilai');
    T(M.unit, { x: x + 0.12, y: KY + 1.14, w: 1.61, h: 0.2, fontSize: 9.5, color: HEX.muted, align: 'center', valign: 'middle' }, M.name + ' kumulatif satuan');
    // 6 informasi kunci
    x += w5 + 0.1; const w6 = 13.08 - x;
    card(x, w6, 'FFFFFF', 'Informasi kunci');
    await circ(x + 0.12, KY + 0.08, HEX.navy, 'FaClipboardList', 'Informasi kunci');
    T('INFORMASI KUNCI', { x: x + 0.65, y: KY + 0.08, w: w6 - 0.75, h: 0.46, fontSize: 11, bold: true, color: C.text1, valign: 'middle' }, 'Informasi kunci judul');
    const cap = 2 - kum / target.tm;
    const info = [
      `Rata-rata ${fm(avg)} ${M.unitS} per bulan`,
      `Terendah ${NM(lo[0])} ${fm(lo[1])}, tertinggi ${NM(hi[0])} ${fm(hi[1])}`,
      `Kumulatif ${f2(kum)} vs target ${f2(target.tm)} (${nf(cap * 100, 2)}%)`,
    ];
    T(info.map((t2, i) => ({ text: t2, options: { bullet: { code: '2714', indent: 11 }, breakLine: i < info.length - 1 } })), { x: x + 0.1, y: KY + 0.6, w: w6 - 0.18, h: 0.78, fontSize: 9, color: C.text1, valign: 'top', paraSpaceAfter: 2 }, 'Informasi kunci isi');
  
    // ---------- grafik ----------
    const GY = 2.62, GH = 2.32;
    const panel = (x0, w0, title, sub, name) => {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x0, y: GY, w: w0, h: GH, rectRadius: 0.1, fill: { color: 'FFFFFF' }, line: { color: 'C9DCF2', width: 1 }, objectName: name + ' latar' });
      T([{ text: title, options: { bold: true, color: C.text1 } }, { text: '  ' + sub, options: { color: HEX.muted } }], { x: x0 + 0.15, y: GY + 0.06, w: w0 - 0.3, h: 0.26, fontSize: 11, valign: 'middle' }, name + ' judul');
    };
    const AX = { catAxisLabelColor: HEX.muted, valAxisLabelColor: HEX.muted, catAxisLabelFontSize: 8, valAxisLabelFontSize: 8, catAxisLabelFontFace: '+mn-lt', valAxisLabelFontFace: '+mn-lt', valGridLine: { color: 'E3EAF3', size: 0.5 }, catGridLine: { style: 'none' } };
    // tren per UID
    panel(0.25, 5.35, `TREN ${M.name} BULANAN PER UID`, `(Jan–${BS[LAST - 1].charAt(0) + BS[LAST - 1].slice(1).toLowerCase()} 2026, ${M.unit})`, 'Tren per UID');
    const series = [...U, 'SUMKAL'].map((u) => ({ name: NM(u), labels: MON, values: d.bln[u].map((v) => +v.toFixed(M.md)) }));
    s.addChart(pres.charts.LINE, series, {
      x: 0.3, y: GY + 0.32, w: 5.25, h: GH - 0.38, chartColors: [...U, 'SUMKAL'].map((u) => COL[u]), lineSize: 1.75, lineDataSymbol: 'circle', lineDataSymbolSize: 4,
      ...AX, showLegend: true, legendPos: 'r', legendFontSize: 7.5, legendFontFace: '+mn-lt', legendColor: HEX.navy, valAxisLabelFormatCode: M.md > 2 ? '0.0' : '0', objectName: 'Tren per UID grafik',
    });
    // bar per UID (bulan terakhir) dan kumulatif, Sumkal disisipkan sebagai batang pembanding
    const barPanel = (x0, title, sub, vals, name, fmtMax, dec) => {
      panel(x0, 3.6, title, sub, name);
      const list = [...U, 'SUMKAL'].map((u) => [u, vals[u]]).sort((a, b) => b[1] - a[1]);
      // urutan kategori dibalik agar nilai terbesar di atas
      const rev = list.slice().reverse();
      s.addChart(pres.charts.BAR, [{ name: title, labels: rev.map(([u]) => (u === 'SUMKAL' ? 'SUMKAL' : NM(u))), values: rev.map(([, v]) => +v.toFixed(dec)) }], {
        x: x0 + 0.05, y: GY + 0.32, w: 3.5, h: GH - 0.36, barDir: 'bar', barGapWidthPct: 45, chartColors: rev.map(([u]) => COL[u]),
        showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 8, dataLabelFontFace: '+mn-lt', dataLabelColor: HEX.navy, dataLabelFormatCode: dec === 3 ? '#,##0.000' : '#,##0.00',
        ...AX, valAxisHidden: true, valGridLine: { style: 'none' }, valAxisMaxVal: fmtMax(list[0][1]), showLegend: false, objectName: name + ' grafik',
      });
    };
    const sepVals = Object.fromEntries([...U, 'SUMKAL'].map((u) => [u, d.bln[u][LAST - 1]]));
    const kumVals = Object.fromEntries([...U, 'SUMKAL'].map((u) => [u, d.kum[u][LAST - 1]]));
    barPanel(5.7, `${M.name} ${BS[LAST - 1]} 2026 PER UID`, `(${M.unitS})`, sepVals, M.name + ' bulan ini per UID', (m) => +(m * 1.22).toFixed(3), M.md);
    barPanel(9.4, `${M.name} KUMULATIF S.D. ${BS[LAST - 1]}`, `(${M.unitS})`, kumVals, M.name + ' kumulatif per UID', (m) => +(m * 1.22).toFixed(3), M.kd);
  
    // ---------- tabel ----------
    const TY = 5.04;
    const table = (x0, title, M2, name, fmt) => {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x0, y: TY, w: 6.37, h: 2.38, rectRadius: 0.08, fill: { color: 'FFFFFF' }, line: { color: 'C9DCF2', width: 1 }, objectName: name + ' latar' });
      T([{ text: title, options: { bold: true, color: C.text1 } }, { text: `  (${M.unit})`, options: { color: HEX.muted } }], { x: x0 + 0.12, y: TY + 0.03, w: 6.1, h: 0.24, fontSize: 11, valign: 'middle' }, name + ' judul');
      const hc = { bold: true, color: 'FFFFFF', fill: { color: HEX.blue }, align: 'center', valign: 'middle', fontSize: 8, margin: 0 };
      const rows = [[{ text: 'UID', options: { ...hc, align: 'left', margin: [0, 0, 0, 0.06] } }, ...MON.map((m) => ({ text: m, options: hc }))]];
      U.forEach((u, i) => rows.push([{ text: NM(u), options: { fontSize: 8, color: HEX.navy, margin: [0, 0, 0, 0.06], valign: 'middle', fill: { color: i % 2 ? 'F3F7FC' : 'FFFFFF' } } }, ...M2[u].map((v) => ({ text: fmt(v), options: { fontSize: 8, color: HEX.navy, align: 'right', margin: [0, 0.06, 0, 0], valign: 'middle', fill: { color: i % 2 ? 'F3F7FC' : 'FFFFFF' } } }))]));
      rows.push([{ text: 'SUMKAL', options: { ...hc, fill: { color: HEX.navy }, align: 'left', margin: [0, 0, 0, 0.06] } }, ...M2.SUMKAL.map((v) => ({ text: fmt(v), options: { ...hc, fill: { color: HEX.navy }, align: 'right', margin: [0, 0.06, 0, 0] } }))]);
      s.addTable(rows, { x: x0 + 0.08, y: TY + 0.3, w: 6.21, colW: [0.93, ...MON.map(() => 5.28 / LAST)], rowH: 0.168, border: { type: 'solid', color: 'DCE6F2', pt: 0.5 }, fontFace: 'Arial', objectName: name });
    };
    table(0.25, `${M.name} BULANAN`, d.bln, `Tabel ${M.name} bulanan`, fm);
    table(6.71, `${M.name} KUMULATIF`, d.kum, `Tabel ${M.name} kumulatif`, f2);
  
    s.addNotes(`Sumber: database dashboard SAIDI SAIFI Sumkal 2026, komponen Distribusi. ${M.name} bulanan = ${M.raw} pelanggan bulan itu ÷ jumlah pelanggan bulan itu${M.key === 'saidi' ? ' × 60' : ''}. ${M.name} kumulatif = ${M.raw} pelanggan Januari s.d. bulan itu ÷ jumlah pelanggan bulan itu${M.key === 'saidi' ? ' × 60' : ''}, sehingga jumlah nilai bulanan tidak persis sama dengan nilai kumulatif. Rata-rata = rata-rata ${M.name} bulanan Januari–${BLN[LAST - 1]} 2026.`);
  }

  // ---------- slide jumlah kali gangguan ----------
  // Slide: jumlah kali gangguan penyulang distribusi (kode J) — permanen, sesaat, data cleansing dan event koreksi.
  
  // opt.ps: versi tanpa data cleansing dan event koreksi; total gangguan = permanen + sesaat.
  // opt.monthly (bersama opt.ps): kolom kanan berisi rekap bulanan per UID, bukan rekap dan ranking per UID.
  async function slide5(pres, ctx, opt = {}) {
    const PS = !!opt.ps;
    const MB = PS && !!opt.monthly; // opt.monthly: kolom kanan diganti rekap bulanan per UID
    const { C, HEX, BLN, BS, icon } = ctx;
    const d = ctx.data5;
    const LAST = d.last;
    const MON = BS.slice(0, LAST);
    const n0 = (v) => Math.round(v).toLocaleString('id-ID');
    const pc = (v) => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const K = { P: 'D93025', S: '1E73E8', C: '8E5BD6', K: 'EF7D22', T: '0F766E' };
    const TINT = { P: 'FDECEA', S: 'E8F1FD', C: 'F2ECFB', K: 'FDF0E4', T: 'E5F3F1' };
    const NAME = { P: 'GANGGUAN PERMANEN', S: 'GANGGUAN SESAAT', C: 'DATA CLEANSING', K: 'EVENT KOREKSI', T: PS ? 'TOTAL GANGGUAN (P+S)' : 'TOTAL GANGGUAN (P+S+C)' };
    const tot = { P: sum(d.mon.P), S: sum(d.mon.S), C: sum(d.mon.C), K: sum(d.mon.K) };
    const cW = PS ? 0 : 1; // bobot cleansing dalam total
    tot.T = tot.P + tot.S + cW * tot.C;
    const monT = d.mon.P.map((_, i) => d.mon.P[i] + d.mon.S[i] + cW * d.mon.C[i]);
    const uT = (o) => o.P + o.S + cW * o.C;
    const KEYS = PS ? ['P', 'S'] : ['P', 'S', 'C'];
    const LBL = { P: 'Gangguan permanen', S: 'Gangguan sesaat', C: 'Data cleansing' };
    const TL = PS ? '(P+S)' : '(P+S+C)';
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (t, o, name) => s.addText(t, { margin: 0, isTextBox: true, objectName: name, ...o });
    const box = (x, y, w, h, name, fill = 'FFFFFF') => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: 'C9DCF2', width: 1 }, objectName: name });
    const head = (x, y, w, title, sub, name) => T([{ text: title, options: { bold: true, color: C.text1 } }, { text: sub ? '  ' + sub : '', options: { color: HEX.muted } }], { x, y, w, h: 0.26, fontSize: 11, valign: 'middle' }, name);
  
    // ---------- judul ----------
    T('JUMLAH KALI GANGGUAN PENYULANG', { x: 2.45, y: 0.08, w: 8.45, h: 0.38, fontSize: 21, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    T('DISTRIBUSI SUMATERA – KALIMANTAN', { x: 2.45, y: 0.44, w: 8.45, h: 0.32, fontSize: 17, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Subjudul');
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.67, y: 0.8, w: 4.0, h: 0.3, rectRadius: 0.15, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: 'Periode latar' });
    T(`Periode Januari – ${BLN[LAST - 1]} 2026 · Gangguan kode J`, { x: 4.67, y: 0.8, w: 4.0, h: 0.3, fontSize: 11, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Periode');
  
    // ---------- kartu angka ----------
    const CARDS = PS ? ['P', 'S', 'T'] : ['P', 'S', 'C', 'K', 'T'];
    const KY = 1.2, KH = 1.32, KW = (7.53 - 0.07 * (CARDS.length - 1)) / CARDS.length;
    const ICN = { P: 'FaBolt', S: 'FaBolt', C: 'FaClipboardCheck', K: 'FaDatabase', T: 'FaBolt' };
    let x = 0.25;
    for (const k of CARDS) {
      box(x, KY, KW, KH, NAME[k] + ' kartu', TINT[k]);
      s.addShape(pres.shapes.OVAL, { x: x + 0.08, y: KY + 0.08, w: 0.38, h: 0.38, fill: { color: K[k] }, line: { color: K[k] }, objectName: NAME[k] + ' ikon latar' });
      s.addImage({ data: await icon(ICN[k], 'FFFFFF'), x: x + 0.17, y: KY + 0.17, w: 0.2, h: 0.2, altText: NAME[k], objectName: NAME[k] + ' ikon' });
      T(NAME[k], { x: x + 0.5, y: KY + 0.06, w: KW - 0.55, h: 0.42, fontSize: 8.5, bold: true, color: K[k], valign: 'middle' }, NAME[k] + ' judul');
      T([{ text: n0(tot[k]), options: { fontSize: 20, bold: true, color: k === 'T' ? C.text1 : K[k] } }, { text: ' kali', options: { fontSize: 9, color: HEX.muted } }], { x: x + 0.08, y: KY + 0.52, w: KW - 0.14, h: 0.38, align: 'center', valign: 'middle' }, NAME[k] + ' nilai');
      T([{ text: 'Rata-rata per bulan\n', options: { fontSize: 8, color: HEX.muted } }, { text: n0(tot[k] / LAST) + ' kali', options: { fontSize: 11, bold: true, color: k === 'T' ? C.text1 : K[k] } }], { x: x + 0.08, y: KY + 0.9, w: KW - 0.14, h: 0.38, align: 'center', valign: 'middle' }, NAME[k] + ' rata-rata');
      x += KW + 0.07;
    }
  
    // ---------- tren SUMKAL (batang bertumpuk + garis total) ----------
    const GY = 2.62, GH = 2.3, GW = 7.53;
    box(0.25, GY, GW, GH, 'Tren latar');
    head(0.4, GY + 0.05, GW - 0.3, 'TREN JUMLAH KALI GANGGUAN SUMKAL', `(Januari – ${BLN[LAST - 1]} 2026)`, 'Tren judul');
    const AX = { catAxisLabelColor: HEX.muted, valAxisLabelColor: HEX.muted, catAxisLabelFontSize: 8, valAxisLabelFontSize: 8, catAxisLabelFontFace: '+mn-lt', valAxisLabelFontFace: '+mn-lt', valGridLine: { color: 'E3EAF3', size: 0.5 }, catGridLine: { style: 'none' } };
    const maxT = Math.max(...monT);
    s.addChart([
      { type: pres.charts.BAR, data: KEYS.map((k) => ({ name: LBL[k], labels: MON, values: d.mon[k] })), options: { barGrouping: 'stacked', barGapWidthPct: 45, chartColors: KEYS.map((k) => K[k]), showValue: true, dataLabelPosition: 'ctr', dataLabelColor: 'FFFFFF', dataLabelFontSize: 7.5, dataLabelFontFace: '+mn-lt', dataLabelFormatCode: '#,##0' } },
      { type: pres.charts.LINE, data: [{ name: `Total gangguan ${TL}`, labels: MON, values: monT }], options: { chartColors: [K.T], lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 6, showValue: true, dataLabelPosition: 't', dataLabelColor: C.text1 === undefined ? HEX.navy : HEX.navy, dataLabelFontSize: 8, dataLabelFontFace: '+mn-lt', dataLabelFormatCode: '#,##0' } },
    ], {
      x: 0.3, y: GY + 0.3, w: GW - 0.1, h: GH - 0.34, ...AX, valAxisMaxVal: Math.ceil(maxT * 1.18 / 2000) * 2000, valAxisLabelFormatCode: '#,##0',
      showLegend: true, legendPos: 'b', legendFontSize: 8, legendFontFace: '+mn-lt', legendColor: HEX.navy, objectName: 'Tren grafik',
    });
  
    // ---------- komposisi ----------
    const BY = 5.0, BH = 1.66;
    box(0.25, BY, PS ? GW : 3.7, BH, 'Komposisi latar');
    head(0.4, BY + 0.04, PS ? GW - 0.3 : 3.4, 'KOMPOSISI GANGGUAN SUMKAL', '', 'Komposisi judul');
    s.addChart(pres.charts.DOUGHNUT, [{ name: 'Komposisi', labels: KEYS.map((k) => LBL[k]), values: KEYS.map((k) => tot[k]) }], {
      x: 0.3, y: BY + 0.3, w: 1.55, h: 1.32, holeSize: 58, chartColors: KEYS.map((k) => K[k]), showLegend: false, showValue: false, showPercent: false, dataBorder: { pt: 1, color: 'FFFFFF' }, objectName: 'Komposisi grafik',
    });
    T([{ text: n0(tot.T), options: { fontSize: 11, bold: true, color: C.text1, breakLine: true } }, { text: 'kali', options: { fontSize: 8, color: HEX.muted } }], { x: 0.67, y: BY + 0.75, w: 0.8, h: 0.42, align: 'center', valign: 'middle' }, 'Komposisi total');
    KEYS.map((k) => [k, LBL[k]]).forEach(([k, l], i) => {
      const y = BY + 0.36 + i * 0.42 + (PS ? 0.21 : 0);
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 1.95, y: y + 0.07, w: 0.14, h: 0.14, rectRadius: 0.03, fill: { color: K[k] }, line: { color: K[k] }, objectName: l + ' penanda' });
      T([{ text: l + '\n', options: { fontSize: 8.5, color: HEX.muted } }, { text: `${n0(tot[k])} kali `, options: { fontSize: 10, bold: true, color: K[k] } }, { text: `(${pc(tot[k] / tot.T * 100)})`, options: { fontSize: 9, color: HEX.muted } }], { x: 2.16, y, w: 1.75, h: 0.4, valign: 'middle' }, l + ' komposisi');
    });
  
    // ---------- tren koreksi (versi P+S: sorotan bulanan) ----------
    if (PS) {
      const MONs = BS.map((x) => x.charAt(0) + x.slice(1).toLowerCase());
      const iMax = monT.indexOf(Math.max(...monT)), iMin = monT.indexOf(Math.min(...monT)), avg = tot.T / LAST, lastV = monT[LAST - 1];
      const dl = avg ? (lastV - avg) / avg * 100 : 0;
      const HL = [
        ['BULAN TERTINGGI', MONs[iMax], monT[iMax], K.P, `${pc(avg ? (monT[iMax] - avg) / avg * 100 : 0)} di atas rata-rata`],
        ['BULAN TERENDAH', MONs[iMin], monT[iMin], K.S, `${pc(avg ? (avg - monT[iMin]) / avg * 100 : 0)} di bawah rata-rata`],
        [`${MONs[LAST - 1].toUpperCase()} (BULAN TERAKHIR)`, MONs[LAST - 1], lastV, K.T, `${pc(Math.abs(dl))} ${dl >= 0 ? 'di atas' : 'di bawah'} rata-rata ${n0(avg)}`],
      ];
      HL.forEach(([t, m, v, col, note], i) => {
        const hx = 4.12 + i * 1.22, hy = BY + 0.36;
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: hx, y: hy, w: 1.14, h: 1.22, rectRadius: 0.06, fill: { color: 'F6F9FD' }, line: { color: 'DCE6F2', width: 0.75 }, objectName: `Sorotan ${i + 1} latar` });
        T(t, { x: hx + 0.05, y: hy + 0.04, w: 1.04, h: 0.3, fontSize: 7, bold: true, color: col, align: 'center', valign: 'middle' }, `Sorotan ${i + 1} judul`);
        T([{ text: n0(v), options: { fontSize: 15, bold: true, color: col, breakLine: true } }, { text: i === 2 ? 'kali' : `kali · ${m}`, options: { fontSize: 8, color: HEX.muted } }], { x: hx + 0.05, y: hy + 0.34, w: 1.04, h: 0.5, align: 'center', valign: 'middle' }, `Sorotan ${i + 1} nilai`);
        T(note, { x: hx + 0.05, y: hy + 0.84, w: 1.04, h: 0.34, fontSize: 6.5, color: HEX.muted, align: 'center', valign: 'middle' }, `Sorotan ${i + 1} keterangan`);
      });
    }
    if (!PS) {
    box(4.05, BY, 3.73, BH, 'Koreksi latar');
    head(4.2, BY + 0.04, 3.5, 'TREN EVENT KOREKSI SUMKAL', '', 'Koreksi judul');
    s.addChart(pres.charts.BAR, [{ name: 'Event koreksi', labels: MON, values: d.mon.K }], {
      x: 4.1, y: BY + 0.3, w: 3.63, h: BH - 0.34, barGapWidthPct: 40, chartColors: [K.K], showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 7.5, dataLabelFontFace: '+mn-lt', dataLabelColor: HEX.navy, dataLabelFormatCode: '#,##0',
      ...AX, valAxisHidden: true, valGridLine: { style: 'none' }, valAxisMaxVal: Math.ceil(Math.max(...d.mon.K) * 1.25), showLegend: false, objectName: 'Koreksi grafik',
    });
    }
  
    // ---------- rekap per UID ----------
    const U = Object.keys(d.uid).sort((a, b) => uT(d.uid[b]) - uT(d.uid[a]));
    const RX = 7.92, RW = 5.16, RY = 1.2;
    if (!MB) {
    box(RX, RY, RW, 3.72, 'Rekap latar');
    head(RX + 0.12, RY + 0.04, RW - 0.2, 'REKAP JUMLAH KALI GANGGUAN PER UID', `(Jan – ${BS[LAST - 1].charAt(0) + BS[LAST - 1].slice(1).toLowerCase()} 2026)`, 'Rekap judul');
    const hdr = (t, col, cs) => ({ text: t, options: { colspan: cs, bold: true, color: 'FFFFFF', fill: { color: col }, align: 'center', valign: 'middle', fontSize: 7.5, margin: 0 } });
    const sub = (t, col) => ({ text: t, options: { bold: true, color: col, fill: { color: 'F3F6FA' }, align: 'center', valign: 'middle', fontSize: 7, margin: 0 } });
    const COLS = PS ? ['P', 'S', 'T'] : ['P', 'S', 'C', 'K', 'T'];
    const rows = [
      [{ text: 'UID', options: { rowspan: 2, bold: true, color: 'FFFFFF', fill: { color: HEX.navy }, align: 'center', valign: 'middle', fontSize: 8, margin: 0 } }, ...(PS ? [hdr('Permanen', K.P, 2), hdr('Sesaat', K.S, 2), hdr('Total (P+S)', K.T, 2)] : [hdr('Permanen', K.P, 2), hdr('Sesaat', K.S, 2), hdr('Cleansing', K.C, 2), hdr('Koreksi', K.K, 2), hdr('Total (P+S+C)', K.T, 2)])],
      COLS.flatMap((k) => [sub('Total', K[k]), sub('Rata/bln', K[k])]),
    ];
    const val = (v, bold, col, fill) => ({ text: n0(v), options: { fontSize: 7.5, bold: !!bold, color: col || HEX.navy, align: 'right', valign: 'middle', margin: [0, 0.04, 0, 0], fill: { color: fill } } });
    U.forEach((u, i) => {
      const o = d.uid[u]; const t = uT(o); const f = i % 2 ? 'F6F9FD' : 'FFFFFF';
      rows.push([{ text: u, options: { fontSize: 7.5, color: HEX.navy, valign: 'middle', margin: [0, 0, 0, 0.05], fill: { color: f } } },
        ...COLS.slice(0, -1).flatMap((k) => [val(o[k], false, null, f), val(o[k] / LAST, false, HEX.muted, f)]), val(t, true, null, f), val(t / LAST, false, HEX.muted, f)]);
    });
    const SF = 'FFF4CC';
    rows.push([{ text: 'SUMKAL', options: { fontSize: 7.5, bold: true, color: HEX.navy, valign: 'middle', margin: [0, 0, 0, 0.05], fill: { color: SF } } },
      ...COLS.flatMap((k) => [val(tot[k], true, null, SF), val(tot[k] / LAST, true, null, SF)])]);
    s.addTable(rows, { x: RX + 0.08, y: RY + 0.34, w: RW - 0.16, colW: [0.8, ...Array(COLS.length * 2).fill((RW - 0.16 - 0.8) / (COLS.length * 2))], rowH: [0.2, 0.17, ...Array(U.length + 1).fill(0.243)], border: { type: 'solid', color: 'DCE6F2', pt: 0.5 }, fontFace: 'Arial', objectName: 'Rekap tabel' });
    }
  
    // ---------- versi P+S: rekap bulanan permanen + sesaat; versi lengkap: ranking per UID ----------
    const KY2 = 5.0;
    if (MB) {
      // rekap bulanan permanen + sesaat per UID (seluruh kolom kanan)
      const MONs = BS.map((x) => x.charAt(0) + x.slice(1).toLowerCase());
      const RH = KY2 + BH - RY;
      box(RX, RY, RW, RH, 'Rekap bulanan latar');
      head(RX + 0.12, RY + 0.04, RW - 0.2, 'REKAP BULANAN GANGGUAN PER UID', `(P+S, Jan – ${MONs[LAST - 1]} 2026)`, 'Rekap bulanan judul');
      const um = (u, i) => d.uidM[u].P[i] + d.uidM[u].S[i];
      const vmax = Math.max(1, ...U.flatMap((u) => MON.map((_, i) => um(u, i))));
      // warna sel bulanan: makin tinggi makin pekat (putih → teal muda)
      const heat = (v) => { const t = Math.min(1, v / vmax); const mix = (a, b) => Math.round(a + (b - a) * t).toString(16).padStart(2, '0'); return mix(0xFF, 0x9F) + mix(0xFF, 0xD8) + mix(0xFF, 0xCF); };
      const fs = LAST > 10 ? 6 : 6.5;
      const hc = (t, fill, cs, rs) => ({ text: t, options: { colspan: cs, rowspan: rs, fontSize: fs, bold: true, color: 'FFFFFF', fill: { color: fill }, align: 'center', valign: 'middle', margin: 0 } });
      const cv = (t, o = {}) => ({ text: t, options: { fontSize: o.fs || fs, bold: !!o.b, color: o.c || HEX.navy, align: 'right', valign: 'middle', margin: [0, 0.025, 0, 0.01], fill: { color: o.f || 'FFFFFF' } } });
      // sel bulanan bertingkat: total P+S (tebal), permanen (merah), sesaat (biru)
      const cm = (p, q, f, big) => ({ text: [
        { text: n0(p + q), options: { fontSize: big ? fs - 0.6 : fs, bold: true, color: HEX.navy, breakLine: true } },
        { text: n0(p), options: { fontSize: fs - 0.9, color: K.P, breakLine: true } },
        { text: n0(q), options: { fontSize: fs - 0.9, color: K.S } },
      ], options: { align: 'right', valign: 'middle', margin: [0, 0.025, 0, 0.01], fill: { color: f }, lineSpacingMultiple: 0.95 } });
      const rr = [
        [hc('UID', HEX.navy, 1, 2), hc(`Bulanan (total / permanen / sesaat)`, HEX.navy, LAST), hc(`Kumulatif Jan – ${MONs[LAST - 1]}`, K.T, 3)],
        [...MON.map((m) => hc(m.charAt(0) + m.slice(1, 3).toLowerCase(), HEX.navy)), hc('Perm.', K.P), hc('Sesaat', K.S), hc('Total', K.T)],
      ];
      U.forEach((u, r) => {
        const o = d.uid[u], t = o.P + o.S, f = r % 2 ? 'F6F9FD' : 'FFFFFF';
        rr.push([{ text: u, options: { fontSize: fs, bold: true, color: HEX.navy, valign: 'middle', margin: [0, 0, 0, 0.04], fill: { color: f } } },
          ...MON.map((_, i) => cm(d.uidM[u].P[i], d.uidM[u].S[i], heat(um(u, i)))),
          cv(n0(o.P), { c: K.P, f }), cv(n0(o.S), { c: K.S, f }), cv(n0(t), { b: true, f })]);
      });
      const SF = 'FFF4CC';
      rr.push([{ text: 'SUMKAL', options: { fontSize: fs, bold: true, color: HEX.navy, valign: 'middle', margin: [0, 0, 0, 0.04], fill: { color: SF } } },
        ...MON.map((_, i) => cm(d.mon.P[i], d.mon.S[i], SF, true)), cv(n0(tot.P), { b: true, c: K.P, f: SF, fs: fs - 0.6 }), cv(n0(tot.S), { b: true, c: K.S, f: SF, fs: fs - 0.6 }), cv(n0(tot.T), { b: true, f: SF, fs: fs - 0.6 })]);
      const lw = 0.66, ew = [0.4, 0.43, 0.43], mw = (RW - 0.16 - lw - ew.reduce((x, y) => x + y, 0)) / LAST;
      const rh = (RH - 0.62 - 0.18) / (U.length + 2);
      s.addTable(rr, { x: RX + 0.08, y: RY + 0.34, w: RW - 0.16, colW: [lw, ...Array(LAST).fill(mw), ...ew], rowH: [0.18, rh, ...Array(U.length + 1).fill(rh)], border: { type: 'solid', color: 'DCE6F2', pt: 0.5 }, fontFace: 'Arial', objectName: 'Rekap bulanan tabel' });
      T([{ text: 'Sel bulanan: ', options: { bold: true } }, { text: 'total P+S', options: { bold: true, color: HEX.navy } }, { text: ' / ' }, { text: 'permanen', options: { color: K.P } }, { text: ' / ' }, { text: 'sesaat', options: { color: K.S } }, { text: '. Makin pekat = makin banyak gangguan; UID urut dari total terbesar.' }], { x: RX + 0.12, y: RY + RH - 0.25, w: RW - 0.24, h: 0.2, fontSize: 7, italic: true, color: HEX.muted, valign: 'middle' }, 'Rekap bulanan keterangan');
    } else {
    box(RX, KY2, RW, BH, 'Ranking latar');
    head(RX + 0.12, KY2 + 0.04, RW - 0.2, 'RANKING TOTAL GANGGUAN PER UID', TL, 'Ranking judul');
    const rev = U.slice().reverse();
    s.addChart(pres.charts.BAR, [
      ...KEYS.map((k) => ({ name: { P: 'Permanen', S: 'Sesaat', C: 'Cleansing' }[k], labels: rev.map((u) => `${u}  ${n0(uT(d.uid[u]))}`), values: rev.map((u) => d.uid[u][k]) })),
    ], {
      x: RX + 0.05, y: KY2 + 0.28, w: RW - 0.1, h: BH - 0.3, barDir: 'bar', barGrouping: 'stacked', barGapWidthPct: 35, chartColors: KEYS.map((k) => K[k]),
      ...AX, catAxisLabelFontSize: 7.5, catAxisLabelColor: HEX.navy, valAxisHidden: true, valGridLine: { style: 'none' }, showLegend: true, legendPos: 'r', legendFontSize: 7.5, legendFontFace: '+mn-lt', legendColor: HEX.navy, objectName: 'Ranking grafik',
    });
    }
  
    // ---------- insight ----------
    const IY = 6.76;
    box(0.25, IY, 12.83, 0.62, 'Insight latar');
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.25, y: IY, w: 2.0, h: 0.62, rectRadius: 0.08, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: 'Insight judul latar' });
    s.addImage({ data: await icon('FaLightbulb', 'FFC81E'), x: 0.38, y: IY + 0.17, w: 0.28, h: 0.28, altText: 'Insight', objectName: 'Insight ikon' });
    T('INSIGHT & REKOMENDASI', { x: 0.72, y: IY, w: 1.48, h: 0.62, fontSize: 10, bold: true, color: C.background1, valign: 'middle' }, 'Insight judul');
    const top = U[0], topO = d.uid[top], topT = uT(topO);
    const win = LAST >= 6 ? 3 : 1; const cBefore = sum(d.mon.C.slice(0, win)) / win, cAfter = sum(d.mon.C.slice(LAST - win)) / win;
    const rngTxt = (a, b) => (a === b ? MONs5[a] : `${MONs5[a]}–${MONs5[b]}`); const MONs5 = BS.map((x) => x.charAt(0) + x.slice(1).toLowerCase());
    const ins = [
      `Total ${n0(tot.T)} kali (rata-rata ${n0(tot.T / LAST)}/bulan); sesaat mendominasi ${pc(tot.S / tot.T * 100)}.`,
      `${top} terbesar: ${n0(topT)} kali (${pc(topT / tot.T * 100)} Sumkal); permanen tertinggi ${top} ${n0(topO.P)} kali.`,
      PS ? (() => { const pB = sum(d.mon.P.slice(0, win)) / win, pA = sum(d.mon.P.slice(LAST - win)) / win; return `Permanen ${pA <= pB ? 'turun' : 'naik'} dari ±${n0(pB)}/bln (${rngTxt(0, win - 1)}) ke ±${n0(pA)}/bln (${rngTxt(LAST - win, LAST - 1)}); prioritaskan UID dengan permanen tertinggi.`; })() :
      `Cleansing ${cAfter <= cBefore ? 'turun' : 'naik'} dari ±${n0(cBefore)}/bln (${rngTxt(0, win - 1)}) ke ±${n0(cAfter)}/bln (${rngTxt(LAST - win, LAST - 1)}); koreksi ${n0(tot.K / LAST)}/bln.`,
    ];
    const IC = ['1E73E8', 'D93025', '0F766E'];
    ins.forEach((t, i) => {
      const x0 = 2.38 + i * 3.57;
      s.addShape(pres.shapes.OVAL, { x: x0, y: IY + 0.13, w: 0.36, h: 0.36, fill: { color: IC[i] }, line: { color: IC[i] }, objectName: `Insight ${i + 1} nomor latar` });
      T(String(i + 1), { x: x0, y: IY + 0.13, w: 0.36, h: 0.36, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle' }, `Insight ${i + 1} nomor`);
      T(t, { x: x0 + 0.44, y: IY + 0.04, w: 3.05, h: 0.54, fontSize: 8.5, color: C.text1, valign: 'middle' }, `Insight ${i + 1}`);
    });
  
    if (PS) s.addNotes(`Sumber: database dashboard Sumkal. Gangguan permanen dan sesaat: tab Event Padam Penyulang, kolom P/S, kode J, bidang Distribusi, No. Laporan unik. Total gangguan = permanen + sesaat (data cleansing dan event koreksi tidak dihitung). Rata-rata per bulan = total ÷ ${LAST} bulan (Januari–${BLN[LAST - 1]} 2026).`);
    else s.addNotes(`Sumber: database dashboard Sumkal. Gangguan permanen dan sesaat: tab Event Padam Penyulang, kolom P/S, kode J, bidang Distribusi, No. Laporan unik. Data cleansing dan event koreksi: tab Koreksi Cleansing, kode J, event yang sudah disetujui (Tanggal Approval 2 terisi). Total gangguan = permanen + sesaat + cleansing. Rata-rata per bulan = total ÷ ${LAST} bulan (Januari–${BLN[LAST - 1]} 2026). Koreksi dan cleansing kode P (pemeliharaan) tidak dihitung: cleansing ${'78'} dan koreksi ${'3.042'} event.`);
  }

  // ---------- slide penyebab gangguan ----------
  // Slide: penyebab gangguan penyulang distribusi (kode J, data Dupont Gangguan).
  
  // opt.uid: versi satu UID (data gangguan UID itu saja; Dalam Investigasi dirinci per UP3).
  async function slide6(pres, ctx, opt = {}) {
    const { C, HEX, BLN, BS, icon } = ctx;
    const UIDV = opt.uid || null;
    const PERM = !!(UIDV && opt.perm);
    const d = UIDV ? (PERM ? ctx.data6p : ctx.data6u)[UIDV] : ctx.data6;
    const GRP = UIDV ? 'UP3' : 'UID';
    const LAST = d.last;
    const MONs = BS.slice(0, LAST).map((m) => m.charAt(0) + m.slice(1).toLowerCase());
    const n0 = (v) => Math.round(v).toLocaleString('id-ID');
    const pc = (v) => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const TOT = sum(d.mon);
    const causes = Object.entries(d.cause).map(([c, a]) => [c, a, sum(a)]).sort((a, b) => b[2] - a[2]);
    const label = (c) => (c === '(kosong)' ? 'Tidak ada keterangan' : c);
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (t, o, name) => s.addText(t, { margin: 0, isTextBox: true, objectName: name, ...o });
    const box = (x, y, w, h, name, fill = 'FFFFFF') => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: 'C9DCF2', width: 1 }, objectName: name });
    const head = (x, y, w, title, sub, name, num) => {
      let x0 = x;
      if (num) {
        s.addShape(pres.shapes.OVAL, { x, y: y - 0.02, w: 0.3, h: 0.3, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: name + ' nomor latar' });
        T(String(num), { x, y: y - 0.02, w: 0.3, h: 0.3, fontSize: 11, bold: true, color: C.background1, align: 'center', valign: 'middle' }, name + ' nomor');
        x0 += 0.38;
      }
      T([{ text: title, options: { bold: true, color: C.text1 } }, { text: sub ? '  ' + sub : '', options: { color: HEX.muted } }], { x: x0, y, w: w - (x0 - x), h: 0.26, fontSize: 11, valign: 'middle' }, name);
    };
    const PER = `Januari – ${BLN[LAST - 1]} 2026`;
  
    // ---------- judul ----------
    const TTL = UIDV ? `PENYEBAB GANGGUAN ${PERM ? 'PERMANEN ' : ''}PENYULANG UID ${UIDV}` : 'PENYEBAB GANGGUAN PENYULANG DISTRIBUSI';
    T(TTL, { x: 2.45, y: 0.12, w: 8.45, h: 0.5, fontSize: TTL.length > 40 ? 19 : 22, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    const PW = PERM ? 5.0 : 4.0, PX = 6.667 - PW / 2;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: PX, y: 0.7, w: PW, h: 0.32, rectRadius: 0.16, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: 'Periode latar' });
    T(`${PER.toUpperCase()} · KODE J${PERM ? ' · PERMANEN' : ''}`, { x: PX, y: 0.7, w: PW, h: 0.32, fontSize: 12, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Periode');
  
    // ---------- total ----------
    const TY = 1.15, TH = 1.38;
    box(0.25, TY, 2.55, TH, 'Total latar');
    s.addShape(pres.shapes.OVAL, { x: 0.38, y: TY + 0.14, w: 0.5, h: 0.5, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: 'Total ikon latar' });
    s.addImage({ data: await icon('FaExclamationTriangle', 'FFC81E'), x: 0.5, y: TY + 0.25, w: 0.26, h: 0.26, altText: 'Total kejadian', objectName: 'Total ikon' });
    T(PERM ? 'TOTAL GANGGUAN\nPERMANEN PENYULANG' : 'TOTAL KEJADIAN\nGANGGUAN PENYULANG', { x: 0.98, y: TY + 0.1, w: 1.78, h: 0.56, fontSize: 10, bold: true, color: C.accent1, valign: 'middle' }, 'Total judul');
    T([{ text: n0(TOT), options: { fontSize: 28, bold: true, color: C.text1 } }, { text: ' kali', options: { fontSize: 11, color: HEX.muted } }], { x: 0.35, y: TY + 0.64, w: 2.35, h: 0.42, align: 'center', valign: 'middle' }, 'Total nilai');
    T(`${PER}\nrata-rata ${n0(TOT / LAST)} per bulan`, { x: 0.35, y: TY + 1.04, w: 2.35, h: 0.3, fontSize: 8.5, color: HEX.muted, align: 'center', valign: 'middle' }, 'Total periode');
  
    // ---------- tren ----------
    box(2.9, TY, 4.85, TH, 'Tren latar');
    head(3.03, TY + 0.04, 4.6, PERM ? 'TREN GANGGUAN PERMANEN PENYULANG' : 'TREN TOTAL GANGGUAN PENYULANG', '', 'Tren judul');
    s.addChart(pres.charts.BAR, [{ name: PERM ? 'Gangguan permanen penyulang' : 'Gangguan penyulang', labels: MONs, values: d.mon }], {
      x: 2.95, y: TY + 0.28, w: 4.75, h: TH - 0.3, barGapWidthPct: 35, chartColors: ['2F80ED'], showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 8, dataLabelFontFace: '+mn-lt', dataLabelColor: HEX.navy, dataLabelFormatCode: '#,##0',
      catAxisLabelColor: HEX.muted, catAxisLabelFontSize: 8, catAxisLabelFontFace: '+mn-lt', valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, valAxisMaxVal: Math.ceil(Math.max(...d.mon) * 1.22), showLegend: false, objectName: 'Tren grafik',
    });
  
    // ---------- komposisi ----------
    const CX = 7.85, CW = 3.25;
    box(CX, TY, CW, 2.1, 'Komposisi latar');
    head(CX + 0.12, TY + 0.04, CW - 0.2, 'KOMPOSISI PENYEBAB', '', 'Komposisi judul');
    const top4 = causes.slice(0, 4); const other = TOT - sum(top4.map((c) => c[2]));
    const comp = [...top4.map(([c, , n]) => [c, n]), ['Lainnya', other]];
    const CI = { 'Dalam Investigasi': ['FaSearch', '2F80ED'], Pohon: ['FaTree', '27AE60'], 'Benda Asing': ['FaExclamationTriangle', 'F2A93B'], Binatang: ['FaPaw', 'E8414B'], Lainnya: ['FaEllipsisH', '9AA3AE'] };
    const maxC = comp[0][1];
    for (const [i, [c, n]] of comp.entries()) {
      const y = TY + 0.36 + i * 0.34; const [Ic, col] = CI[c] || ['FaCircle', '9AA3AE'];
      s.addShape(pres.shapes.OVAL, { x: CX + 0.12, y, w: 0.28, h: 0.28, fill: { color: col }, line: { color: col }, objectName: c + ' ikon latar' });
      s.addImage({ data: await icon(Ic, 'FFFFFF'), x: CX + 0.185, y: y + 0.065, w: 0.15, h: 0.15, altText: c, objectName: c + ' ikon' });
      T(label(c), { x: CX + 0.46, y, w: 1.0, h: 0.28, fontSize: label(c).length > 18 ? 7.5 : 8.5, color: C.text1, valign: 'middle' }, label(c) + ' label');
      const bw = 0.95 * n / maxC;
      s.addShape(pres.shapes.RECTANGLE, { x: CX + 1.46, y: y + 0.05, w: Math.max(0.03, bw), h: 0.18, fill: { color: col }, line: { color: col }, objectName: c + ' batang' });
      T([{ text: n0(n), options: { bold: true, color: C.text1 } }, { text: ` (${pc(n / TOT * 100)})`, options: { color: HEX.muted } }], { x: CX + 1.46 + bw + 0.05, y, w: CW - 1.55 - bw, h: 0.28, fontSize: 8, valign: 'middle' }, c + ' nilai');
    }
  
    // ---------- evaluasi ----------
    const EX = CX + CW + 0.08, EW = 13.08 - EX;
    box(EX, TY, EW, 2.1, 'Evaluasi latar', 'EAF2FC');
    s.addImage({ data: await icon('FaLightbulb', 'F2A93B'), x: EX + 0.12, y: TY + 0.1, w: 0.26, h: 0.26, altText: 'Evaluasi', objectName: 'Evaluasi ikon' });
    T('EVALUASI', { x: EX + 0.45, y: TY + 0.08, w: EW - 0.5, h: 0.3, fontSize: 11, bold: true, color: C.text1, valign: 'middle' }, 'Evaluasi judul');
    const c1 = causes[1] || ['–', [], 0]; const two = causes[0][2] + c1[2];
    const invE = Object.entries(d.inv).sort((x, y) => sum(y[1]) - sum(x[1]));
    T([{ text: 'Penyebab terbesar adalah ' }, { text: causes[0][0], options: { bold: true } }, { text: ' dan ' }, { text: c1[0], options: { bold: true } }, { text: `, bersama ${n0(two)} kejadian atau ` }, { text: pc(two / TOT * 100), options: { bold: true } }, { text: ` dari total gangguan${PERM ? ' permanen' : ''}${UIDV ? ' UID ' + UIDV : ''}.` }, ...(invE.length ? [{ text: ` Kasus Dalam Investigasi terbanyak di ${UIDV ? 'UP3 ' : ''}` }, { text: `${invE[0][0]} (${n0(sum(invE[0][1]))})`, options: { bold: true } }, { text: ', jadi penuntasan investigasi perlu dipercepat.' }] : [])],
      { x: EX + 0.12, y: TY + 0.44, w: EW - 0.22, h: 1.58, fontSize: UIDV ? 9.5 : 10, color: C.text1, valign: 'top' }, 'Evaluasi isi');
  
    // ---------- rincian penyebab ----------
    const RY = 2.62, RW = 7.5;
    box(0.25, RY, RW, 4.78, 'Rincian latar');
    head(0.37, RY + 0.05, RW - 0.25, 'RINCIAN PENYEBAB GANGGUAN', `(${PER})`, 'Rincian judul', 1);
    const hc = (t, al) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: '1E5BC6' }, align: al || 'center', valign: 'middle', fontSize: 7.5, margin: al === 'left' ? [0, 0, 0, 0.05] : 0 } });
    const rows = [[hc(PERM ? 'Penyebab gangguan permanen' : 'Penyebab gangguan', 'left'), ...MONs.map((m) => hc(m)), hc('Total'), hc('%')]];
    const cell = (t, o = {}) => ({ text: t, options: { fontSize: 7, color: HEX.navy, align: 'right', valign: 'middle', margin: [0, 0.04, 0, 0], ...o } });
    causes.forEach(([c, a, n], i) => {
      const f = i % 2 ? 'F6F9FD' : 'FFFFFF';
      rows.push([cell(label(c), { align: 'left', margin: [0, 0, 0, 0.05], fill: { color: f } }), ...a.map((v) => cell(v ? n0(v) : '–', { fill: { color: f } })), cell(n0(n), { bold: true, color: '1E5BC6', fill: { color: f } }), cell(pc(n / TOT * 100), { bold: true, fill: { color: f } })]);
    });
    const GF = 'FFF4CC';
    rows.push([cell('Total', { align: 'left', bold: true, margin: [0, 0, 0, 0.05], fill: { color: GF } }), ...d.mon.map((v) => cell(n0(v), { bold: true, fill: { color: GF } })), cell(n0(TOT), { bold: true, fill: { color: GF } }), cell('100,0%', { bold: true, fill: { color: GF } })]);
    const cw0 = 2.25, cwT = 0.62, cwP = 0.5; const cwM = (RW - 0.16 - cw0 - cwT - cwP) / LAST;
    s.addTable(rows, { x: 0.33, y: RY + 0.36, w: RW - 0.16, colW: [cw0, ...Array(LAST).fill(cwM), cwT, cwP], rowH: (4.36) / rows.length, border: { type: 'solid', color: 'E1E8F2', pt: 0.5 }, fontFace: 'Arial', objectName: 'Rincian tabel' });
  
    // ---------- dalam investigasi per UID ----------
    const IY = 3.35, IH = 2.5;
    box(CX, IY, 13.08 - CX, IH, 'Investigasi latar');
    head(CX + 0.12, IY + 0.05, 13.08 - CX - 0.2, `DALAM INVESTIGASI PER ${GRP}`, `(${PER})`, 'Investigasi judul', 2);
    const inv = Object.entries(d.inv).map(([u, a]) => [u, a, sum(a)]).sort((a, b) => b[2] - a[2]);
    const ir = [[hc(GRP, 'left'), ...MONs.map((m) => hc(m)), hc('Total')]];
    inv.forEach(([u, a, n], i) => { const f = i % 2 ? 'F6F9FD' : 'FFFFFF'; ir.push([cell(u, { align: 'left', margin: [0, 0, 0, 0.05], fill: { color: f } }), ...a.map((v) => cell(v ? n0(v) : '–', { fill: { color: f } })), cell(n0(n), { bold: true, color: '1E5BC6', fill: { color: f } })]); });
    const invTot = d.cause['Dalam Investigasi'] || Array(LAST).fill(0);
    ir.push([cell('Total', { align: 'left', bold: true, margin: [0, 0, 0, 0.05], fill: { color: GF } }), ...invTot.map((v) => cell(n0(v), { bold: true, fill: { color: GF } })), cell(n0(sum(invTot)), { bold: true, fill: { color: GF } })]);
    const IW = 13.08 - CX - 0.16; const iw0 = UIDV ? 1.1 : 0.95, iwT = 0.55; const iwM = (IW - iw0 - iwT) / LAST;
    s.addTable(ir, { x: CX + 0.08, y: IY + 0.37, w: IW, colW: [iw0, ...Array(LAST).fill(iwM), iwT], rowH: (IH - 0.45) / ir.length, border: { type: 'solid', color: 'E1E8F2', pt: 0.5 }, fontFace: 'Arial', objectName: 'Investigasi tabel' });
  
    // ---------- insight ----------
    const NY = 5.95, NH = 1.45;
    box(CX, NY, 13.08 - CX, NH, 'Insight latar');
    head(CX + 0.12, NY + 0.05, 13.08 - CX - 0.2, 'INSIGHT & REKOMENDASI', '', 'Insight judul', 3);
    const DI = sum(invTot); const i0 = inv[0] || ['–', Array(LAST).fill(0), 0], i1 = inv[1] || ['–', Array(LAST).fill(0), 0];
    const ins = [
      `Total ${n0(TOT)} kali, rata-rata ${n0(TOT / LAST)} per bulan; puncak ${MONs[d.mon.indexOf(Math.max(...d.mon))]} (${n0(Math.max(...d.mon))}).`,
      `${UIDV ? 'UP3 ' : ''}${i0[0]} dan ${i1[0]} menyumbang ${pc(DI ? (i0[2] + i1[2]) / DI * 100 : 0)} kasus Dalam Investigasi${UIDV ? ' UID ' + UIDV : ''}. ${i0[0]} ${i0[1][LAST - 1] <= i0[1][0] ? 'turun' : 'naik'} dari ${n0(i0[1][0])} (Jan) ke ${n0(i0[1][LAST - 1])} (${MONs[LAST - 1]}).`,
      `Prioritaskan penuntasan investigasi, pemeliharaan ROW (pohon) dan pengamanan jaringan dari benda asing dan binatang.`,
    ];
    const IC = ['1E73E8', 'EF7D22', '0F766E'];
    const iw = (13.08 - CX - 0.3) / 3;
    ins.forEach((t, i) => {
      const x0 = CX + 0.12 + i * (iw + 0.03);
      s.addShape(pres.shapes.OVAL, { x: x0, y: NY + 0.4, w: 0.3, h: 0.3, fill: { color: IC[i] }, line: { color: IC[i] }, objectName: `Insight ${i + 1} nomor latar` });
      T(String(i + 1), { x: x0, y: NY + 0.4, w: 0.3, h: 0.3, fontSize: 11, bold: true, color: C.background1, align: 'center', valign: 'middle' }, `Insight ${i + 1} nomor`);
      T(t, { x: x0 + 0.35, y: NY + 0.36, w: iw - 0.38, h: 1.04, fontSize: 8, color: C.text1, valign: 'top' }, `Insight ${i + 1}`);
    });
  
    s.addNotes(`Sumber: database dashboard Sumkal, tab Dupont Gangguan: gangguan kode J${PERM ? ' permanen saja (sesaat tidak dihitung)' : ''}, bidang Distribusi, No. Laporan unik, ${PER}. Kolom CAUSE kosong ditampilkan sebagai "Tidak ada keterangan". ${UIDV ? `Hanya gangguan UID ${UIDV} (kolom UNIT); Dalam Investigasi per UP3 memakai kolom UP3 data APKT.` : 'Dalam Investigasi per UID memakai kolom UNIT data APKT.'}`);
  }

  // ---------- slide Realisasi Action Plan (tab Workplan Keandalan) ----------
  // Data: dataset workplan (sheet Action Plan) dan periode dari info_update tab workplan. Semua isi bisa diedit di PowerPoint.
  async function slideWorkplan(pres, ctx) {
    const { C, D, A } = ctx;
    const rows = D.workplan || [];
    const info = (D.info_update || []).find((r) => r.tab === 'workplan') || {};
    const pm = /(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})/i.exec(info.periode || '') || [];
    const BL = pm[1] || '', TH = pm[2] || '';
    const PG = [
      { k: 'pdkb', t: 'PDKB', h: 'PDKB', u: 'titik', c1: '0D47A1', c2: '1E88E5' },
      { k: 'tebang', t: 'Program Tebang Tuntas', h: 'Tebang Tuntas', u: 'kms', c1: '1B5E20', c2: '43A047' },
      { k: 'pangkas', t: 'Program Pangkas (ROW Management)', h: 'Program Pangkas (ROW Mgmt)', u: 'kms', c1: '0B4F9C', c2: '2D8BE0' },
      { k: 'proteksi', t: 'Optimalisasi & Assesment Sistem Proteksi', h: 'Optimasi Proteksi', u: 'penyulang', c1: '7A6A06', c2: 'B39C1A' },
      { k: 'binatang', t: 'Pemasangan Penghalang Proteksi Binatang', h: 'Penghalang Binatang', u: 'titik', c1: '00707A', c2: '13A3AE' },
    ];
    const ORD = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
    const get = (u, p) => rows.find((r) => r.wil === 'SUMKAL' && r.unit === u && r.program === p);
    const units = ORD.filter((u) => rows.some((r) => r.wil === 'SUMKAL' && r.unit === u));
    const n0 = (v) => (v == null ? '-' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 0 }));
    const n1 = (v, k) => (v == null ? '-' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: (k === 'tebang' || k === 'pangkas') ? 1 : 0 }));
    const rat = (x) => (x && x.target ? x.realisasi / x.target : null);
    const pc = (x) => { const r = rat(x); return r == null ? '-' : (r * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; };
    const fillOf = (r) => (r == null ? 'FFFFFF' : r >= 1 ? 'BDEFA8' : r >= 0.9 ? 'FFE45C' : 'F2554C');
    const ringOf = (r) => (r == null ? 'B0BEC5' : r >= 1 ? '22A447' : r >= 0.9 ? 'E9B800' : 'E53935');
    const W = 'Arial';
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (text, o, name) => s.addText(text, { fontFace: W, margin: 0, isTextBox: true, ...o, objectName: name });
    // judul (sama dengan slide lain)
    T('REALISASI ACTION PLAN', { x: 2.6, y: 0.12, w: 8.1, h: 0.55, fontSize: 30, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    T('PENINGKATAN KEANDALAN JARINGAN DISTRIBUSI', { x: 2.6, y: 0.64, w: 8.1, h: 0.32, fontSize: 16, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Subjudul');
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.85, y: 1.0, w: 3.6, h: 0.36, rectRadius: 0.18, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: 'Periode latar' });
    T(`Realisasi Januari – ${BL} ${TH}`.trim(), { x: 4.85, y: 1.0, w: 3.6, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Periode');

    // kartu program
    const CY = 1.5, CH = 1.82, CW = 2.44, GAP = 0.13, X0 = 0.3, HH = 0.52;
    PG.forEach((p, i) => {
      const x = X0 + i * (CW + GAP), v = get('TOTAL', p.k), r = rat(v), nm = `Kartu ${i + 1} ${p.h}`;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: CY, w: CW, h: CH, rectRadius: 0.1, fill: { color: 'FFFFFF' }, line: { color: '9FD4F2', width: 1.25 }, shadow: { type: 'outer', color: '0A3C78', opacity: 0.18, blur: 4, offset: 2, angle: 90 }, objectName: nm + ' latar' });
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: CY, w: CW, h: HH, rectRadius: 0.1, fill: { color: p.c1 }, line: { color: p.c1 }, objectName: nm + ' kepala' });
      s.addShape(pres.shapes.RECTANGLE, { x, y: CY + HH - 0.12, w: CW, h: 0.12, fill: { color: p.c1 }, line: { color: p.c1 }, objectName: nm + ' kepala bawah' });
      s.addShape(pres.shapes.OVAL, { x: x + 0.08, y: CY + 0.08, w: 0.36, h: 0.36, fill: { color: 'FFFFFF' }, line: { color: p.c2, width: 1.5 }, objectName: nm + ' nomor latar' });
      T(String(i + 1), { x: x + 0.08, y: CY + 0.08, w: 0.36, h: 0.36, fontSize: 15, bold: true, color: p.c1, align: 'center', valign: 'middle' }, nm + ' nomor');
      T([{ text: p.t, options: { bold: true, fontSize: 10.5, breakLine: true } }, { text: `(${p.u.charAt(0).toUpperCase() + p.u.slice(1)})`, options: { fontSize: 9 } }], { x: x + 0.5, y: CY + 0.02, w: CW - 0.56, h: HH - 0.04, color: 'FFFFFF', valign: 'middle' }, nm + ' judul');
      const ill = A.wp && A.wp['i' + (i + 1)];
      if (ill) s.addImage({ data: ill, x: x + 0.05, y: CY + HH + 0.12, w: 0.62, h: 1.0, sizing: { type: 'contain', w: 0.62, h: 1.0 }, altText: 'Ilustrasi ' + p.t, objectName: nm + ' ilustrasi' });
      T([{ text: 'Target SUMKAL', options: { fontSize: 7.5, breakLine: true } }, { text: n0(v && v.target), options: { fontSize: 15, bold: true, breakLine: true } },
        { text: ' ', options: { fontSize: 5, breakLine: true } },
        { text: 'Realisasi SUMKAL', options: { fontSize: 7.5, breakLine: true } }, { text: n0(v && v.realisasi), options: { fontSize: 15, bold: true } }],
      { x: x + 0.68, y: CY + HH + 0.1, w: 0.92, h: CH - HH - 0.2, color: '0A2A82', valign: 'middle' }, nm + ' angka');
      const f = Math.max(0, Math.min(1, r || 0));
      s.addChart(pres.charts.DOUGHNUT, [{ name: 'Capaian', labels: ['Capaian', 'Sisa'], values: [Math.max(f, 0.0001), Math.max(1 - f, 0.0001)] }], {
        x: x + CW - 0.92, y: CY + HH + 0.18, w: 0.9, h: 0.9, holeSize: 74, chartColors: [ringOf(r), 'E3EEF5'], showLegend: false, showLabel: false, showValue: false, showPercent: false, dataBorder: { pt: 0, color: 'FFFFFF' }, objectName: nm + ' cincin',
      });
      T(pc(v), { x: x + CW - 0.92, y: CY + HH + 0.18, w: 0.9, h: 0.9, fontSize: 8.5, bold: true, color: '0A2A82', align: 'center', valign: 'middle' }, nm + ' persen');
    });

    // tabel per unit induk
    const TY = 3.47;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.3, y: TY, w: 12.73, h: 0.36, rectRadius: 0.06, fill: { color: '0D3A8C' }, line: { color: '0D3A8C' }, objectName: 'Tabel judul latar' });
    T(`REALISASI ACTION PLAN PER UNIT INDUK s.d ${BL.toUpperCase()} ${TH}`.trim(), { x: 0.45, y: TY, w: 12.4, h: 0.36, fontSize: 14, bold: true, color: 'FFFFFF', valign: 'middle' }, 'Tabel judul');
    const B = { type: 'solid', color: 'CFE0EE', pt: 0.5 };
    const hd = { bold: true, color: '0A2A82', fill: { color: 'EAF5FC' }, align: 'center', valign: 'middle', fontSize: 9 };
    const r1 = [{ text: 'No', options: { ...hd, rowspan: 2 } }, { text: 'Unit Induk', options: { ...hd, rowspan: 2 } },
      ...PG.map((p) => ({ text: [{ text: p.h, options: { bold: true, breakLine: true } }, { text: `(${p.u.charAt(0).toUpperCase() + p.u.slice(1)})`, options: { fontSize: 7.5 } }], options: { colspan: 3, color: 'FFFFFF', fill: { color: p.c1 }, align: 'center', valign: 'middle', fontSize: 9 } }))];
    const r2 = PG.flatMap(() => ['Target', 'Realisasi', '%'].map((t) => ({ text: t, options: { ...hd, fontSize: 8 } })));
    const body = (u, i, tot) => {
      const nm = tot ? 'SUMKAL' : ((get(u, 'pdkb') || {}).nama || u);
      const base = tot ? { bold: true, color: 'FFFFFF', fill: { color: '0A2A6E' }, fontSize: 9 } : { color: '0B2246', fill: { color: i % 2 ? 'F6FAFE' : 'FFFFFF' }, fontSize: 8.5 };
      return [{ text: tot ? '' : String(i + 1), options: { ...base, align: 'center' } }, { text: nm, options: { ...base, bold: true, align: 'left' } },
        ...PG.flatMap((p) => { const x = get(u, p.k), r = rat(x), fc = fillOf(r);
          return [{ text: n1(x && x.target, p.k), options: { ...base, align: 'center' } }, { text: n1(x && x.realisasi, p.k), options: { ...base, align: 'center' } },
            { text: pc(x), options: { ...base, align: 'center', bold: !!tot, fill: { color: fc }, color: r != null && r < 0.9 ? 'FFFFFF' : '0B2246' } }]; })];
    };
    const tb = [r1, r2, ...units.map((u, i) => body(u, i, false)), body('TOTAL', 0, true)];
    const cw = (12.73 - 0.35 - 1.3) / 15;
    s.addTable(tb, { x: 0.3, y: TY + 0.4, w: 12.73, colW: [0.35, 1.3, ...Array(15).fill(cw)], rowH: [0.34, 0.2, ...Array(units.length).fill(0.235), 0.26], border: B, fontFace: W, margin: [0, 0.03, 0, 0.05], valign: 'middle', objectName: 'Tabel action plan per unit induk' });
    T('% = realisasi ÷ target · hijau ≥ 100%, kuning 90–99,99%, merah < 90%', { x: 0.3, y: 7.22, w: 8, h: 0.2, fontSize: 7, color: '5B6B86' }, 'Keterangan');
    s.addNotes(`Sumber: database dashboard Sumkal, tab Workplan Keandalan: ${info.sumber || 'sheet Action Plan'}, ${info.periode || ''}. % capaian = realisasi ÷ target.`);
  }

  // ---------- slide Kondisi Kelistrikan Sistem Grid (tab Kondisi Sistem) ----------
  // Data: A.kondisi = { meta, day, mon, upd, map } (kondisi_data.js + kondisi_update.js), tidak mengikuti bulan cutoff.
  // Tanggal = tanggal terakhir yang terisi untuk semua sistem grid utama (kalau tidak ada, tanggal terakhir yang terisi).
  const GMAIN = [
    { n: 'SUMATRA', t: 'SUMATRA', uid: 'UIP3B Sumatera', units: ['ACEH', 'SUMUT', 'SUMBAR', 'RIAU DAN KEPULAUAN RIAU', 'S2JB', 'LAMPUNG', 'BANGKA BELITUNG'], pin: [101.2, -0.6], side: 'l', y: 2.28 },
    { n: 'BATAM-BINTAN', t: 'BATAM–BINTAN', uid: 'PLN Batam', units: [], pin: [104.05, 1.08], side: 'l', y: 3.45 },
    { n: 'KHATULISTIWA', t: 'KHATULISTIWA', uid: 'UIP3B Kalimantan', units: ['KALIMANTAN BARAT'], pin: [110.6, 0.1], side: 'r', y: 2.28 },
    { n: 'INTERKONEKSI KALIMANTAN', t: 'INTERKONEKSI KALIMANTAN', uid: 'UIP3B Kalimantan', units: ['KALSELTENG', 'KALTIMRA'], pin: [114.4, -1.6], side: 'r', y: 3.45 },
  ];
  const KUNAME = { ACEH: 'UID Aceh', SUMUT: 'UID Sumut', SUMBAR: 'UID Sumbar', 'RIAU DAN KEPULAUAN RIAU': 'UID RKR', S2JB: 'UID S2JB', 'BANGKA BELITUNG': 'UID Babel', LAMPUNG: 'UID Lampung', 'KALIMANTAN BARAT': 'UID Kalbar', KALSELTENG: 'UID KSKT', KALTIMRA: 'UID Kaltimra' };
  const STC = { NORMAL: { f: '2E8B57', t: 'FFFFFF' }, SIAGA: { f: 'FFC81E', t: '13254A' }, DEFISIT: { f: 'D7261E', t: 'FFFFFF' }, '': { f: 'B0BEC5', t: '13254A' } };
  // akses data kondisi per tanggal (offset hari dari akhir bulan sebelum meta.bulan), termasuk isian form update
  function kBase(K) {
    const meta = K.meta || {}; const Y = +meta.tahun || 2026, M = +meta.bulan || 1;
    const SC = ['NORMAL', 'SIAGA', 'DEFISIT'];
    const sid = (r) => (r.s + '_' + r.u + '_' + r.n).replace(/[^A-Za-z0-9_.~:@+-]/g, '_').slice(0, 180);
    const base = new Date(Y, M - 1, 0); const ov = {};
    (K.upd || []).forEach((v) => { if (!v || !v.key) return; const off = typeof v.tanggal === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.tanggal) ? Math.round((new Date(v.tanggal + 'T00:00:00') - base) / 864e5) : v.off; if (typeof off === 'number') (ov[v.key] = ov[v.key] || {})[off] = v; });
    const at = (r, k) => { const o = (ov[sid(r)] || {})[k]; if (o) return { dmp: o.dmp, bp: o.bp, cad: o.cad, st: o.st || '' }; const i = k - 1; if (i < 0 || r.dmp[i] == null) return null; return { dmp: r.dmp[i], bp: r.bp[i], cad: r.cad[i], st: SC[r.sc[i]] || '' }; };
    const lastOf = (r) => { let l = 0; r.dmp.forEach((v, i) => { if (v != null) l = i + 1; }); Object.keys(ov[sid(r)] || {}).forEach((k) => { if (+k > l) l = +k; }); return l; };
    const dateOf = (day) => { const dt = new Date(Y, M - 1, day); return { dt, iso: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`, tgl: `${dt.getDate()} ${BLN[dt.getMonth()]} ${dt.getFullYear()}` }; };
    const streak = (r, st, day) => { let n = 0; for (let k = day; k >= 1; k--) { const v = at(r, k); if (!v || v.st !== st) break; n++; } return n; };
    const monOf = (r, iso) => { const key = r.s + '|' + r.u + '|' + r.n; let m = null; (K.mon || []).forEach((x) => { if (x.key === key && x.t <= iso && (!m || x.t >= m.t)) m = x; }); return m; };
    return { Y, M, at, lastOf, dateOf, streak, monOf };
  }
  function kondisiSnap(K) {
    if (!K || !K.day || !K.day.length) return null;
    const { Y, M, at, lastOf } = kBase(K);
    const grids = GMAIN.map((g) => K.day.find((r) => r.s === 'GRID' && r.n === g.n)).filter(Boolean);
    let day = grids.length ? Math.min(...grids.map(lastOf)) : 0;
    if (!day) day = Math.max(0, ...K.day.map(lastOf));
    if (!day) return null;
    const dt = new Date(Y, M - 1, day);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const tgl = `${dt.getDate()} ${BLN[dt.getMonth()]} ${dt.getFullYear()}`;
    const streak = (r, st) => { let n = 0; for (let k = day; k >= 1; k--) { const v = at(r, k); if (!v || v.st !== st) break; n++; } return n; };
    const key = (r) => r.s + '|' + r.u + '|' + r.n;
    const monOf = (r) => { let m = null; (K.mon || []).forEach((x) => { if (x.key === key(r) && x.t <= iso && (!m || x.t >= m.t)) m = x; }); return m; };
    const G = {}; GMAIN.forEach((g) => { const r = K.day.find((x) => x.s === 'GRID' && x.n === g.n); G[g.n] = r ? { r, v: at(r, day) } : { r: null, v: null }; });
    const totR = K.day.find((r) => r.n === 'TOTAL SISTEM GRID'); let tot = totR ? at(totR, day) : null;
    if (!tot) { const hs = GMAIN.filter((g) => g.n !== 'BATAM-BINTAN' && G[g.n].v).map((g) => G[g.n].v); const d = hs.reduce((a, v) => a + (+v.dmp || 0), 0), b = hs.reduce((a, v) => a + (+v.bp || 0), 0); tot = hs.length ? { dmp: d, bp: b, cad: d - b, st: d - b < 0 ? 'DEFISIT' : '' } : null; }
    const iso2 = K.day.filter((r) => r.s === 'ISOLATED');
    const isoNow = iso2.map((r) => ({ r, v: at(r, day) })).filter((x) => x.v);
    const cnt = (a, s) => a.filter((x) => x.v && x.v.st === s).length;
    const gridArr = GMAIN.map((g) => G[g.n]).filter((x) => x.v);
    const sd = [];
    GMAIN.forEach((g) => { const x = G[g.n]; if (x.v && (x.v.st === 'SIAGA' || x.v.st === 'DEFISIT')) sd.push({ jenis: 'Grid', uid: g.uid, nm: g.t.charAt(0) + g.t.slice(1).toLowerCase().replace(/([ –-])(\w)/g, (a, p, c) => p + c.toUpperCase()), r: x.r, v: x.v }); });
    isoNow.filter((x) => x.v.st === 'DEFISIT').forEach((x) => sd.push({ jenis: 'Isolated', uid: KUNAME[x.r.u] || x.r.u, nm: x.r.n, r: x.r, v: x.v }));
    sd.forEach((x) => { x.lama = streak(x.r, x.v.st); x.mon = monOf(x.r); });
    sd.sort((a, b) => (a.jenis === b.jenis ? 0 : a.jenis === 'Grid' ? -1 : 1) || (a.v.st === b.v.st ? 0 : a.v.st === 'DEFISIT' ? -1 : 1) || b.lama - a.lama || a.nm.localeCompare(b.nm));
    const defAll = [...gridArr.map((x) => ({ r: x.r, v: x.v })), ...isoNow].filter((x) => x.v.st === 'DEFISIT');
    const def4 = defAll.filter((x) => streak(x.r, 'DEFISIT') > 4).length;
    return { day, iso, tgl, G, tot, sd, def4, nDef: defAll.length,
      grid: { siaga: cnt(gridArr, 'SIAGA'), defisit: cnt(gridArr, 'DEFISIT') },
      isol: { n: iso2.length, lt24: iso2.filter((r) => r.j < 24).length, siaga: cnt(isoNow, 'SIAGA'), defisit: cnt(isoNow, 'DEFISIT'), units: new Set(iso2.map((r) => r.u)).size } };
  }
  // peta Sumatera–Kalimantan diwarnai menurut status sistem grid (canvas → PNG; hanya di browser)
  function kondisiMap(MAPD, S, colorOf) {
    if (!MAPD || typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
    // batas peta dari titik-titik path (hanya perintah M/L/Z absolut) agar laut kosong di tepi terpotong
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    Object.keys(MAPD).filter((u) => u[0] !== '_').forEach((u) => { const n = (MAPD[u].d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); for (let i = 0; i + 1 < n.length; i += 2) { x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]); } });
    const pd = 6; const vb = x1 > x0 ? [x0 - pd, y0 - pd, x1 - x0 + 2 * pd, y1 - y0 + 2 * pd] : (MAPD._vb || [0, 0, 1000, 536]); const sc = 3;
    const cv = document.createElement('canvas'); cv.width = Math.round(vb[2] * sc); cv.height = Math.round(vb[3] * sc);
    const g = cv.getContext('2d'); g.setTransform(sc, 0, 0, sc, -vb[0] * sc, -vb[1] * sc);
    const owner = {}; GMAIN.forEach((x) => x.units.forEach((u) => { owner[u] = x.n; }));
    Object.keys(MAPD).filter((u) => u[0] !== '_').forEach((u) => {
      let st = ''; if (colorOf) st = colorOf(u); else { const v = S.G[owner[u]] && S.G[owner[u]].v; st = v ? v.st : ''; }
      const p = new Path2D(MAPD[u].d);
      g.fillStyle = '#' + (STC[st] || STC['']).f; g.fill(p);
      g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.4; g.lineJoin = 'round'; g.stroke(p);
    });
    Object.values(MAPD._prov || {}).forEach((d) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.8; g.stroke(new Path2D(d)); });
    return { data: cv.toDataURL('image/png'), vb };
  }
  async function slideKondisi(pres, ctx) {
    const { C, A } = ctx; const W = 'Arial';
    const S = kondisiSnap(A.kondisi);
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (text, o, name) => s.addText(text, { fontFace: W, margin: 0, isTextBox: true, ...o, objectName: name });
    const R = (x, y, w, h, fill, line, name, o) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: Math.min(0.12, h / 2), fill: { color: fill }, line: { color: line || fill, width: 1.25 }, objectName: name, ...(o || {}) });
    const mw = (v) => (v == null || v === '' || !isFinite(+v) ? '–' : nf(+v, 2) + ' MW');
    const stl = (st) => (st ? st : 'TIDAK ADA DATA');
    T('KONDISI KELISTRIKAN', { x: 2.6, y: 0.12, w: 8.1, h: 0.55, fontSize: 30, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    T('SISTEM GRID SUMATERA & KALIMANTAN', { x: 2.6, y: 0.64, w: 8.1, h: 0.32, fontSize: 16, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Subjudul');
    R(4.85, 1.0, 3.6, 0.36, C.accent1, null, 'Tanggal latar', { rectRadius: 0.18 });
    T(S ? S.tgl : 'Belum ada data', { x: 4.85, y: 1.0, w: 3.6, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Tanggal');
    if (!S) { T('Database Kondisi Sistem belum berisi data.', { x: 1, y: 3.4, w: 11.3, h: 0.6, fontSize: 18, color: C.text1, align: 'center' }, 'Keterangan'); return; }
    const icon = (n) => A.icons && (A.icons[n + '|FFFFFF'] || A.icons['FaCircle|FFFFFF']);

    // angka kunci total grid
    const KY = 1.45, KH = 0.6;
    R(0.3, KY, 12.73, KH, 'FFFFFF', 'B9CFEA', 'Angka kunci latar', { shadow: { type: 'outer', color: '0A3C78', opacity: 0.15, blur: 4, offset: 2, angle: 90 } });
    const tot = S.tot || {};
    const kp = [['FaBolt', 'TOTAL DMP', mw(tot.dmp)], ['FaChartLine', 'TOTAL BEBAN PUNCAK', mw(tot.bp)], ['FaChartBar', 'CADANGAN', mw(tot.cad)]];
    kp.forEach(([ic, l, v], i) => {
      const x = 0.42 + i * 2.95;
      s.addShape(pres.shapes.OVAL, { x, y: KY + 0.07, w: 0.46, h: 0.46, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: `Angka ${l} ikon latar` });
      const im = icon(ic); if (im) s.addImage({ data: im, x: x + 0.11, y: KY + 0.18, w: 0.24, h: 0.24, altText: l, objectName: `Angka ${l} ikon` });
      T([{ text: l, options: { fontSize: 9, bold: true, color: '5B6B86', breakLine: true } }, { text: v, options: { fontSize: 16, bold: true, color: l === 'CADANGAN' && +tot.cad < 0 ? 'D7261E' : C.text1 } }], { x: x + 0.56, y: KY + 0.04, w: 2.3, h: KH - 0.08, valign: 'middle' }, `Angka ${l}`);
      if (i) s.addShape(pres.shapes.LINE, { x: x - 0.08, y: KY + 0.12, w: 0, h: KH - 0.24, line: { color: 'C9D6EA', width: 1 }, objectName: `Pemisah ${i}` });
    });
    const st0 = tot.st || ''; const sc0 = STC[st0] || STC[''];
    R(9.3, KY + 0.08, 2.0, KH - 0.16, sc0.f, null, 'Status total latar');
    T([{ text: 'STATUS KELISTRIKAN', options: { fontSize: 8, bold: true, breakLine: true } }, { text: stl(st0), options: { fontSize: 16, bold: true } }], { x: 9.3, y: KY + 0.08, w: 2.0, h: KH - 0.16, color: sc0.t, align: 'center', valign: 'middle' }, 'Status total');
    const info = S.nDef ? `${nf(S.nDef, 0)} sistem defisit${S.def4 ? `, ${nf(S.def4, 0)} di atas 4 hari` : ''}` : 'Tidak ada sistem defisit';
    T(info, { x: 11.4, y: KY + 0.06, w: 1.55, h: KH - 0.12, fontSize: 9.5, bold: true, color: C.text1, valign: 'middle' }, 'Info defisit');

    // peta + kotak per sistem grid
    const MP = kondisiMap(A.kondisi.map, S);
    const vb = (MP && MP.vb) || [0, 0, 1000, 536]; const MY = 2.14, MH = 2.32; const MWd = MH * vb[2] / vb[3]; const MX = (13.333 - MWd) / 2;
    if (MP) s.addImage({ data: MP.data, x: MX, y: MY, w: MWd, h: MH, altText: 'Peta status sistem grid Sumatera dan Kalimantan', objectName: 'Peta' });
    const pt = ([lon, lat]) => ({ x: MX + (((lon - 94.6) * 40) - vb[0]) * MWd / vb[2], y: MY + (((7 - lat) * 40) - vb[1]) * MH / vb[3] });
    const BW = 3.2, BH = 1.0;
    GMAIN.forEach((g) => {
      const x0 = g.side === 'l' ? 0.3 : 13.033 - BW; const y0 = g.y; const v = S.G[g.n].v; const st = v ? v.st : ''; const c = STC[st] || STC[''];
      const p = pt(g.pin); const ax = g.side === 'l' ? x0 + BW : x0, ay = y0 + 0.5;
      s.addShape(pres.shapes.LINE, { x: Math.min(ax, p.x), y: Math.min(ay, p.y), w: Math.max(0.01, Math.abs(p.x - ax)), h: Math.max(0.01, Math.abs(p.y - ay)), flipV: (p.x - ax) * (p.y - ay) < 0, line: { color: c.f === 'FFC81E' ? 'E0A800' : c.f, width: 1.75 }, objectName: `Penunjuk ${g.t}` });
      s.addShape(pres.shapes.OVAL, { x: p.x - 0.09, y: p.y - 0.09, w: 0.18, h: 0.18, fill: { color: 'FFFFFF' }, line: { color: c.f === 'FFC81E' ? 'E0A800' : c.f, width: 2.5 }, objectName: `Titik ${g.t}` });
      R(x0, y0, BW, BH, 'FFFFFF', c.f === 'FFC81E' ? 'E0A800' : c.f, `Kotak ${g.t}`, { line: { color: c.f === 'FFC81E' ? 'E0A800' : c.f, width: 1.75 } });
      R(x0 + 0.25, y0 - 0.12, BW - 0.5, 0.3, c.f, null, `Kotak ${g.t} judul latar`, { rectRadius: 0.15 });
      T(g.t, { x: x0 + 0.25, y: y0 - 0.12, w: BW - 0.5, h: 0.3, fontSize: g.t.length > 16 ? 11 : 13, bold: true, italic: true, color: c.t, align: 'center', valign: 'middle' }, `Kotak ${g.t} judul`);
      const lab = { fontSize: 9, color: C.text1 }; const val = { fontSize: 9, bold: true, color: C.text1, align: 'right' };
      const cad = v ? +v.cad : null;
      s.addTable([
        [{ text: 'DMP', options: lab }, { text: v ? mw(v.dmp) : '–', options: val }],
        [{ text: 'Beban Puncak', options: lab }, { text: v ? mw(v.bp) : '–', options: val }],
        [{ text: 'Cadangan', options: lab }, { text: v ? mw(v.cad) : '–', options: { ...val, color: cad != null && cad < 0 ? 'D7261E' : C.text1 } }],
      ], { x: x0 + 0.15, y: y0 + 0.19, w: BW - 0.3, colW: [1.25, BW - 1.55], rowH: [0.17, 0.17, 0.17], fontFace: W, margin: [0, 0.03, 0, 0.03], border: { type: 'none' }, valign: 'middle', objectName: `Kotak ${g.t} angka` });
      s.addShape(pres.shapes.LINE, { x: x0 + 0.15, y: y0 + 0.72, w: BW - 0.3, h: 0, line: { color: 'C9D6EA', width: 0.75 }, objectName: `Kotak ${g.t} garis` });
      T('Status :', { x: x0 + 0.18, y: y0 + 0.75, w: 1.0, h: 0.22, fontSize: 10, bold: true, color: C.text1, valign: 'middle' }, `Kotak ${g.t} status label`);
      R(x0 + 1.2, y0 + 0.75, BW - 1.38, 0.22, c.f, null, `Kotak ${g.t} status latar`, { rectRadius: 0.11 });
      T(stl(st), { x: x0 + 1.2, y: y0 + 0.75, w: BW - 1.38, h: 0.22, fontSize: 10.5, bold: true, italic: true, color: c.t, align: 'center', valign: 'middle' }, `Kotak ${g.t} status`);
    });
    // monitoring sistem siaga dan defisit
    const TY = 4.55;
    R(0.3, TY, 12.73, 0.32, '0D3A8C', null, 'Monitoring judul latar', { rectRadius: 0.06 });
    T(`MONITORING SISTEM SIAGA DAN DEFISIT · ${S.tgl.toUpperCase()}`, { x: 0.45, y: TY, w: 7.2, h: 0.32, fontSize: 12, bold: true, color: 'FFFFFF', valign: 'middle' }, 'Monitoring judul');
    T(`Grid: ${S.grid.siaga} siaga, ${S.grid.defisit} defisit  ·  Isolated: ${nf(S.isol.siaga, 0)} siaga, ${S.isol.defisit} defisit`, { x: 7.6, y: TY, w: 5.3, h: 0.32, fontSize: 10, bold: true, color: 'FFE58A', align: 'right', valign: 'middle' }, 'Monitoring ringkas');
    const MAXR = 8; const rows = S.sd.slice(0, MAXR);
    const hd = { bold: true, color: '0A2A82', fill: { color: 'EAF5FC' }, align: 'center', valign: 'middle', fontSize: 8 };
    const fdi = (iso) => { if (!/^\d{4}-\d\d-\d\d$/.test(iso || '')) return ''; const [a, b, c] = iso.split('-').map(Number); return `${c} ${BLN[b - 1].slice(0, 3)} ${a}`; };
    const pen = (x) => { if (!x.mon) return 'Belum ada laporan di Monit Defisit'; const t = String(x.mon.pen || '–').split(/\n+/).map((z) => z.trim()).filter(Boolean).join('; '); return t.length > 100 ? t.slice(0, 97).replace(/\s+\S*$/, '') + ' …' : t; };
    const body = rows.map((x, i) => {
      const b = { color: '0B2246', fill: { color: i % 2 ? 'F6FAFE' : 'FFFFFF' }, fontSize: 7.5, valign: 'middle' }; const c = STC[x.v.st];
      return [{ text: String(i + 1), options: { ...b, align: 'center' } }, { text: x.jenis, options: { ...b, align: 'center' } }, { text: x.uid, options: b }, { text: x.nm, options: { ...b, bold: true } },
        { text: x.v.st.charAt(0) + x.v.st.slice(1).toLowerCase(), options: { ...b, bold: true, align: 'center', fill: { color: c.f }, color: c.t } },
        { text: `${x.lama} hari`, options: { ...b, align: 'center' } }, { text: nf(+x.v.cad, 2), options: { ...b, align: 'right', color: +x.v.cad < 0 ? 'D7261E' : '0B2246', bold: +x.v.cad < 0 } },
        { text: pen(x), options: { ...b, fontSize: 7, color: x.mon ? '0B2246' : '8A94A6' } }, { text: x.mon ? (fdi(x.mon.est) || 'Belum ditentukan') : '–', options: { ...b, align: 'center' } }];
    });
    if (!body.length) body.push([{ text: 'Tidak ada sistem grid siaga/defisit dan sistem isolated defisit pada tanggal ini.', options: { colspan: 9, color: '5B6B86', fontSize: 9, align: 'center' } }]);
    const head = ['No', 'Jenis', 'UID / Unit', 'Nama sistem', 'Status', 'Lama', 'Cad. (MW)', 'Penyebab (laporan Monit Defisit terakhir)', 'Estimasi normal'].map((t) => ({ text: t, options: hd }));
    const avail = 6.6 - (TY + 0.36); const rh = Math.min(0.24, (avail - 0.22) / Math.max(1, body.length));
    s.addTable([head, ...body], { x: 0.3, y: TY + 0.36, w: 12.73, colW: [0.35, 0.68, 1.25, 2.1, 0.72, 0.6, 0.75, 5.18, 1.1], rowH: [0.22, ...Array(body.length).fill(rh)], border: { type: 'solid', color: 'CFE0EE', pt: 0.5 }, fontFace: W, margin: [0, 0.04, 0, 0.05], objectName: 'Tabel monitoring siaga dan defisit' });
    const more = S.sd.length - rows.length;
    const note = `Tabel: sistem grid siaga/defisit dan sistem isolated defisit. ${nf(S.isol.siaga, 0)} sistem isolated siaga tidak dirinci.${more > 0 ? ` ${more} sistem lain tidak muat di tabel.` : ''} Lama = hari berturut-turut dengan status yang sama s.d. ${S.tgl}.`;

    // ringkasan bawah
    const BY = 6.68, BHh = 0.5;
    R(0.3, BY, 12.73, BHh, 'FFFFFF', 'B9CFEA', 'Ringkasan latar');
    const lt = S.isol.lt24, n = S.isol.n;
    const cells = [['4', 'Sistem grid', '(7 subsistem)'], [nf(n, 0), 'Sistem isolated', ''], [nf(lt, 0), 'Isolated < 24 jam', `(${nf(n ? lt / n * 100 : 0, 1)}%)`], [nf(S.nDef, 0), 'Sistem defisit', `(${S.grid.defisit} grid, ${S.isol.defisit} isolated)`], [nf(S.grid.siaga + S.isol.siaga, 0), 'Sistem siaga', `(${S.grid.siaga} grid, ${nf(S.isol.siaga, 0)} isolated)`], [String(S.isol.units), 'Unit induk', '']];
    const cw = 12.73 / cells.length;
    cells.forEach(([v, l, sub], i) => {
      const x = 0.3 + i * cw;
      T([{ text: v + ' ', options: { fontSize: 18, bold: true, color: i === 3 && S.nDef ? 'D7261E' : C.accent1 } }, { text: l, options: { fontSize: 9.5, bold: true, color: C.text1, breakLine: !!sub } }, ...(sub ? [{ text: sub, options: { fontSize: 7.5, color: '5B6B86' } }] : [])], { x: x + 0.1, y: BY + 0.02, w: cw - 0.2, h: BHh - 0.04, valign: 'middle', align: 'center' }, `Ringkasan ${l}`);
      if (i) s.addShape(pres.shapes.LINE, { x, y: BY + 0.1, w: 0, h: BHh - 0.2, line: { color: 'C9D6EA', width: 1 }, objectName: `Ringkasan pemisah ${i}` });
    });
    T(`Sumber: database Kondisi Sistem dashboard (NERDA HARIAN dan Monit Defisit), ${S.tgl}. ${note}`, { x: 0.3, y: 7.2, w: 12.73, h: 0.22, fontSize: 7, color: '5B6B86', valign: 'middle' }, 'Sumber');
    s.addNotes(`Sumber: database Kondisi Sistem (tab Kondisi Sistem), data tanggal ${S.tgl} (tanggal terakhir yang terisi untuk semua sistem grid utama). Total grid dari baris TOTAL SISTEM GRID. ${note}`);
  }

  // ---------- slide Kondisi Kelistrikan Sistem Isolated (tab Kondisi Sistem) ----------
  // Tanggal = tanggal terakhir yang terisi untuk minimal 90% sistem isolated (sistem lain dihitung "tanpa data").
  const IUNITS = ['ACEH', 'SUMUT', 'SUMBAR', 'RIAU DAN KEPULAUAN RIAU', 'S2JB', 'BANGKA BELITUNG', 'LAMPUNG', 'KALIMANTAN BARAT', 'KALSELTENG', 'KALTIMRA'];
  const IUFULL = { ACEH: 'UID Aceh', SUMUT: 'UID Sumatera Utara', SUMBAR: 'UID Sumatera Barat', 'RIAU DAN KEPULAUAN RIAU': 'UID Riau & Kepri', S2JB: 'UID S2JB', 'BANGKA BELITUNG': 'UID Bangka Belitung', LAMPUNG: 'UID Lampung', 'KALIMANTAN BARAT': 'UID Kalimantan Barat', KALSELTENG: 'UID Kalselteng', KALTIMRA: 'UID Kaltimra' };
  const IUSHORT = { ACEH: 'Aceh', SUMUT: 'Sumut', SUMBAR: 'Sumbar', 'RIAU DAN KEPULAUAN RIAU': 'Riau & Kepri', S2JB: 'S2JB', 'BANGKA BELITUNG': 'Babel', LAMPUNG: 'Lampung', 'KALIMANTAN BARAT': 'Kalbar', KALSELTENG: 'Kalselteng', KALTIMRA: 'Kaltimra' };
  const PJ = (lon, lat) => [(lon - 94.6) * 40, (7 - lat) * 40];
  const ILPOS = { 'RIAU DAN KEPULAUAN RIAU': PJ(102.4, 0.9), SUMBAR: PJ(100.3, -0.9), ACEH: PJ(96.9, 4.4), SUMUT: PJ(99.2, 2.4), S2JB: PJ(103.2, -2.9), LAMPUNG: PJ(105.1, -4.9), 'BANGKA BELITUNG': PJ(107.3, -2.2), 'KALIMANTAN BARAT': PJ(110.9, 0.6), KALSELTENG: PJ(114.3, -2.7), KALTIMRA: PJ(116.4, 1.6) };
  const SRK = { '': -1, NORMAL: 0, SIAGA: 1, DEFISIT: 2 };
  function isolatedSnap(K) {
    if (!K || !K.day || !K.day.length) return null;
    const B = kBase(K); const ISO = K.day.filter((r) => r.s === 'ISOLATED'); if (!ISO.length) return null;
    const maxD = Math.max(0, ...ISO.map(B.lastOf)); let day = 0;
    for (let k = maxD; k >= 1; k--) { if (ISO.filter((r) => B.at(r, k)).length >= 0.9 * ISO.length) { day = k; break; } }
    if (!day) day = maxD; if (!day) return null;
    const { iso, tgl } = B.dateOf(day);
    const rows = ISO.map((r) => ({ r, v: B.at(r, day) }));
    const agg = (rs) => { const h = rs.filter((x) => x.v); const o = { t: rs.length, j24: rs.filter((x) => x.r.j >= 24).length, j12: rs.filter((x) => x.r.j < 24 && x.r.j >= 12).length, j6: rs.filter((x) => x.r.j < 12).length,
      n: h.filter((x) => x.v.st === 'NORMAL').length, si: h.filter((x) => x.v.st === 'SIAGA').length, d: h.filter((x) => x.v.st === 'DEFISIT').length, ne: rs.length - h.length,
      dmp: h.reduce((a, x) => a + (+x.v.dmp || 0), 0), bp: h.reduce((a, x) => a + (+x.v.bp || 0), 0), nh: h.length, st: '' };
      o.lt = o.j12 + o.j6; o.cad = o.dmp - o.bp; h.forEach((x) => { if (SRK[x.v.st] > SRK[o.st]) o.st = x.v.st; }); return o; };
    const units = [...IUNITS.filter((u) => ISO.some((r) => r.u === u)), ...[...new Set(ISO.map((r) => r.u))].filter((u) => !IUNITS.includes(u))];
    const U = units.map((u) => ({ u, ...agg(rows.filter((x) => x.r.u === u)) }));
    const tot = agg(rows);
    const pick = (st) => rows.filter((x) => x.v && x.v.st === st).map((x) => ({ ...x, lama: B.streak(x.r, st, day), mon: B.monOf(x.r, iso) }));
    const def = pick('DEFISIT').sort((a, b) => b.lama - a.lama || (+a.v.cad) - (+b.v.cad));
    const sia = rows.filter((x) => x.v && x.v.st === 'SIAGA').sort((a, b) => (+a.v.cad) - (+b.v.cad) || a.r.n.localeCompare(b.r.n)).map((x) => ({ ...x, lama: B.streak(x.r, 'SIAGA', day), mon: B.monOf(x.r, iso) }));
    return { day, iso, tgl, U, tot, def, sia };
  }
  // ---------- slide Health Index Penyulang ----------
  // A.hi = window.SSHealthIndex.snap() (tab Health Index): rekap kronis/sakit/sehat Sumkal, rekap per UID, top 3 penyulang kronis per UID.
  // Bulan = bulan berjalan dari laporan harian (sheet Detil Kode) bila ada, selain itu bulan terakhir database Event Padam Penyulang.
  async function slideHealth(pres, ctx) {
    const { C, A } = ctx; const H = A.hi; const W = 'Arial';
    const KC = { k: 'B3261E', s: 'E9A23B', h: '3E9A5B' }, KF = { k: 'FFFFFF', s: '2A1A00', h: 'FFFFFF' };
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (text, o, name) => s.addText(text, { fontFace: W, margin: 0, isTextBox: true, ...o, objectName: name });
    const R = (x, y, w, h, fill, line, name, o) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: Math.min(0.12, h / 2), fill: { color: fill }, line: { color: line || fill, width: 1 }, objectName: name, ...(o || {}) });
    const PRE = /^(MV\s*-?\s*CABLE|MVCABLE|CELL|FEEDER|PENYULANG|PNY|PYL)[\s_.\-]+/i;
    const clean = (x) => String(x || '').trim().replace(PRE, '').trim();
    const cap = (x) => String(x || '').toLowerCase().replace(/(^|[\s(-])(\w)/g, (a, p1, c) => p1 + c.toUpperCase());
    T('HEALTH INDEX PENYULANG', { x: 2.6, y: 0.12, w: 8.1, h: 0.55, fontSize: 30, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    T('SUMATERA – KALIMANTAN', { x: 2.6, y: 0.64, w: 8.1, h: 0.32, fontSize: 16, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Subjudul');
    if (!H) { R(4.85, 1.0, 3.6, 0.36, C.accent1, null, 'Periode latar', { rectRadius: 0.18 }); T('Belum ada data', { x: 4.85, y: 1.0, w: 3.6, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Periode');
      T('Database Event Padam Penyulang belum termuat.', { x: 1, y: 3.4, w: 11.3, h: 0.6, fontSize: 18, color: C.text1, align: 'center' }, 'Keterangan'); return; }
    const per = H.berjalan ? `${BLN[H.bulan - 1]} 2026 · s.d. ${+H.sampai.slice(8)} ${BLN[H.bulan - 1]}` : `${BLN[H.bulan - 1]} 2026`;
    R(4.55, 1.0, 4.2, 0.36, C.accent1, null, 'Periode latar', { rectRadius: 0.18 });
    T(per, { x: 4.55, y: 1.0, w: 4.2, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Periode');
    // kriteria kelas
    T([{ text: 'Kronis ', options: { bold: true, color: KC.k } }, { text: '≥6 kali · ', options: { color: C.text1 } }, { text: 'Sakit ', options: { bold: true, color: 'B7791F' } }, { text: '2–5 · ', options: { color: C.text1 } }, { text: 'Sehat ', options: { bold: true, color: KC.h } }, { text: '1 kali', options: { color: C.text1 } }],
      { x: 8.9, y: 1.0, w: 3.4, h: 0.36, fontSize: 10.5, valign: 'middle' }, 'Kriteria');

    // peta + top 3 penyulang kronis per UID
    s.addImage({ data: A.map, x: MAP.x, y: MAP.y, w: MAP.w, h: MAP.h, altText: 'Peta unit induk distribusi Sumatera dan Kalimantan', objectName: 'Peta' });
    const pill = (t, x, y, w) => { R(x, y, w, 0.32, C.accent4, null, t + ' latar', { rectRadius: 0.16 }); T(t, { x, y, w, h: 0.32, fontSize: 11, bold: true, color: C.text1, align: 'center', valign: 'middle' }, t); };
    pill('TOP 3 KRONIS PER UID', 0.3, 1.38, 1.95);
    for (const u of Object.keys(BOX)) {
      const p = pinAt(u); const [bx, by] = BOX[u];
      const cx = Math.min(Math.max(p.x, bx), bx + BW), cy = Math.min(Math.max(p.y, by), by + BH);
      const ex = cx === p.x && cy === p.y ? bx : cx, ey = cy;
      s.addShape(pres.shapes.LINE, { x: Math.min(ex, p.x), y: Math.min(ey, p.y), w: Math.max(0.01, Math.abs(p.x - ex)), h: Math.max(0.01, Math.abs(p.y - ey)), flipH: (p.x - ex) * (p.y - ey) < 0, line: { color: C.accent5, width: 1.5 }, objectName: 'Penunjuk ' + NAME[u] });
    }
    for (const u of Object.keys(BOX)) { const p = pinAt(u); s.addImage({ data: A.pin, x: p.x - 0.13, y: p.y - 0.35, w: 0.26, h: 0.35, altText: 'Penanda ' + NAME[u], objectName: 'Pin ' + NAME[u] }); }
    for (const u of Object.keys(BOX)) {
      const o = H.units[u] || { k: 0, top: [] }; const [bx, by] = BOX[u];
      const head = [{ text: NAME[u], options: { bold: true, fontSize: 9.5, color: C.text2, fill: { color: 'DCEBFB' }, margin: [0, 0.03, 0, 0.07], valign: 'middle' } },
        { text: `K ${nf(o.k, 0)}`, options: { bold: true, fontSize: 8.5, color: 'FFFFFF', fill: { color: KC.k }, align: 'center', margin: 0, valign: 'middle' } }];
      const rows = [head];
      o.top.forEach((t, i) => rows.push([
        { text: [{ text: `${i + 1}. ${clean(t.peny)}`, options: { bold: true } }, { text: t.ulp && clean(t.peny).length + t.ulp.length <= 16 ? ` · ${cap(t.ulp)}` : '', options: { color: HEX.muted, fontSize: 7 } }], options: { fontSize: 8, color: C.text1, margin: [0, 0.03, 0, 0.07], valign: 'middle' } },
        { text: `${nf(t.n, 0)} kali`, options: { fontSize: 8, bold: true, color: KC.k, align: 'right', margin: [0, 0.07, 0, 0.03], valign: 'middle' } }]));
      if (!o.top.length) rows.push([{ text: 'Nihil · belum ada penyulang kronis', options: { colspan: 2, fontSize: 8, italic: true, color: HEX.muted, margin: [0, 0.07, 0, 0.07], valign: 'middle' } }]);
      s.addTable(rows, { x: bx, y: by, w: BW, colW: [1.3, 0.52], rowH: [0.23, 0.21, 0.21, 0.21].slice(0, rows.length), fill: { color: 'FFFFFF' }, border: { type: 'solid', color: 'B9CFEA', pt: 0.75 }, fontFace: W, objectName: 'Top 3 ' + NAME[u] });
    }

    // rekap Sumkal (kanan)
    const S = H.sum, P = H.prevSum;
    const RX = 9.85, RW = 3.2;
    R(RX, 1.45, RW, 4.15, 'FFFFFF', 'C9DCF2', 'Rekap latar', { shadow: { type: 'outer', color: '7A9CC6', opacity: 0.25, blur: 8, offset: 2, angle: 90 } });
    R(RX, 1.45, RW, 0.55, C.text1, null, 'Rekap judul latar');
    T('REKAP HEALTH INDEX SUMKAL', { x: RX, y: 1.45, w: RW, h: 0.55, fontSize: 13, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Rekap judul');
    const icon = (n) => A.icons && (A.icons[n + '|FFFFFF'] || A.icons['FaCircle|FFFFFF']);
    const tint = { k: 'FBE9E7', s: 'FDF1DE', h: 'E6F4EC' };
    [['k', 'PENYULANG KRONIS', 'FaExclamationTriangle'], ['s', 'PENYULANG SAKIT', 'FaBolt'], ['h', 'PENYULANG SEHAT', 'FaClipboardCheck']].forEach(([k, lab, ic], i) => {
      const y = 2.1 + i * 1.07;
      R(RX + 0.15, y, RW - 0.3, 0.97, tint[k], null, lab + ' latar', { rectRadius: 0.1 });
      s.addShape(pres.shapes.OVAL, { x: RX + 0.3, y: y + 0.19, w: 0.6, h: 0.6, fill: { color: KC[k] }, line: { color: KC[k] }, objectName: lab + ' ikon latar' });
      s.addImage({ data: icon(ic), x: RX + 0.44, y: y + 0.33, w: 0.32, h: 0.32, altText: lab, objectName: lab + ' ikon' });
      T(lab, { x: RX + 1.05, y: y + 0.07, w: RW - 1.3, h: 0.24, fontSize: 10, bold: true, color: k === 's' ? 'B7791F' : KC[k], valign: 'middle' }, lab);
      T([{ text: nf(S[k], 0), options: { fontSize: 24, bold: true, color: C.text1 } }, { text: `  ${nf(S.t ? S[k] / S.t * 100 : 0, 1)}%`, options: { fontSize: 11, bold: true, color: HEX.muted } }], { x: RX + 1.05, y: y + 0.28, w: RW - 1.3, h: 0.42, valign: 'middle' }, lab + ' nilai');
      T(H.prevM ? `${BLN[H.prevM - 1]}: ${nf(P[k], 0)} penyulang` : `dari ${nf(S.t, 0)} penyulang`, { x: RX + 1.05, y: y + 0.69, w: RW - 1.3, h: 0.22, fontSize: 9.5, color: HEX.muted, valign: 'middle' }, lab + ' pembanding');
    });
    T(`${nf(S.t, 0)} penyulang mengalami gangguan${H.berjalan ? ` s.d. ${+H.sampai.slice(8)} ${BLN[H.bulan - 1]}` : ''}`, { x: RX + 0.15, y: 5.28, w: RW - 0.3, h: 0.22, fontSize: 8.5, color: HEX.muted, align: 'center', valign: 'middle' }, 'Rekap total');

    // rekapitulasi per UID (diurutkan dari kronis)
    const TY = 5.84;
    R(0.25, TY, 12.83, 1.52, 'FFFFFF', 'C9DCF2', 'Rekap UID latar', { rectRadius: 0.1 });
    T([{ text: 'REKAPITULASI PER UID ', options: { bold: true, color: C.text1 } }, { text: '(jumlah penyulang, diurutkan dari kronis)', options: { color: HEX.muted } }], { x: 0.45, y: TY + 0.06, w: 8, h: 0.28, fontSize: 12, valign: 'middle' }, 'Rekap UID judul');
    const ord = UIDS.slice().sort((a, b) => (H.units[b].k - H.units[a].k) || (H.units[b].s - H.units[a].s));
    const labels = ord.map((u) => NAME[u].replace('UID ', ''));
    s.addChart(pres.charts.BAR, [
      { name: 'Kronis', labels, values: ord.map((u) => H.units[u].k) },
      { name: 'Sakit', labels, values: ord.map((u) => H.units[u].s) },
      { name: 'Sehat', labels, values: ord.map((u) => H.units[u].h) },
    ], {
      x: 0.35, y: TY + 0.3, w: 12.6, h: 1.2, barDir: 'col', barGrouping: 'stacked', barGapWidthPct: 45, chartColors: [KC.k, KC.s, KC.h],
      showValue: true, dataLabelFontSize: 8, dataLabelFontFace: W, dataLabelColor: 'FFFFFF', dataLabelPosition: 'ctr', dataLabelFormatCode: '#,##0;;;',
      catAxisLabelColor: C.text1, catAxisLabelFontSize: 9, catAxisLabelFontFace: W, catAxisLineShow: false,
      valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' },
      showLegend: true, legendPos: 'r', legendFontSize: 9, legendFontFace: W, legendColor: HEX.navy,
      objectName: 'Rekap UID grafik',
    });
    s.addNotes(`Sumber: tab Health Index Penyulang. ${H.berjalan ? `Bulan berjalan ${BLN[H.bulan - 1]} dari laporan harian (sheet Detil Kode) s.d. ${H.sampai}` : `Database Event Padam Penyulang bulan ${BLN[H.bulan - 1]}`}; gangguan kode J bidang Distribusi (permanen + sesaat) per penyulang. Kronis >= 6 kali, sakit 2-5 kali, sehat 1 kali. Pembanding: ${H.prevM ? BLN[H.prevM - 1] + ' 2026 (bulan penuh, database Event Padam Penyulang)' : '-'}.`);
  }

  async function slideIsolated(pres, ctx) {
    const { C, A } = ctx; const W = 'Arial';
    const S = isolatedSnap(A.kondisi);
    const s = pres.addSlide({ masterName: 'KINERJA_UID' });
    const T = (text, o, name) => s.addText(text, { fontFace: W, margin: 0, isTextBox: true, ...o, objectName: name });
    const R = (x, y, w, h, fill, line, name, o) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: Math.min(0.12, h / 2), fill: { color: fill }, line: { color: line || fill, width: 1.25 }, objectName: name, ...(o || {}) });
    const n0 = (v) => nf(v, 0), n2 = (v) => (v == null || !isFinite(+v) ? '–' : nf(+v, 2));
    T('KONDISI KELISTRIKAN', { x: 2.6, y: 0.12, w: 8.1, h: 0.55, fontSize: 30, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Judul');
    T('SISTEM ISOLATED SUMATERA & KALIMANTAN', { x: 2.6, y: 0.64, w: 8.1, h: 0.32, fontSize: 16, bold: true, color: C.text1, align: 'center', valign: 'middle' }, 'Subjudul');
    R(4.85, 1.0, 3.6, 0.36, C.accent1, null, 'Tanggal latar', { rectRadius: 0.18 });
    T(S ? S.tgl : 'Belum ada data', { x: 4.85, y: 1.0, w: 3.6, h: 0.36, fontSize: 14, bold: true, color: C.background1, align: 'center', valign: 'middle' }, 'Tanggal');
    if (!S) { T('Database Kondisi Sistem belum berisi data sistem isolated.', { x: 1, y: 3.4, w: 11.3, h: 0.6, fontSize: 18, color: C.text1, align: 'center' }, 'Keterangan'); return; }
    const icon = (n) => A.icons && (A.icons[n + '|FFFFFF'] || A.icons['FaCircle|FFFFFF']);
    const t = S.tot;

    // angka kunci
    const KY = 1.45, KH = 0.6;
    R(0.3, KY, 12.73, KH, 'FFFFFF', 'B9CFEA', 'Angka kunci latar', { shadow: { type: 'outer', color: '0A3C78', opacity: 0.15, blur: 4, offset: 2, angle: 90 } });
    const kp = [['FaDatabase', 'SISTEM ISOLATED', n0(t.t), `${S.U.length} unit induk`], ['FaStopwatch', 'NYALA < 24 JAM', n0(t.lt), `${nf(t.t ? t.lt / t.t * 100 : 0, 1)}% dari total`],
      ['FaBolt', 'TOTAL DMP', n2(t.dmp) + ' MW', ''], ['FaChartLine', 'BEBAN PUNCAK', n2(t.bp) + ' MW', ''], ['FaChartBar', 'CADANGAN', n2(t.cad) + ' MW', '']];
    const kw = 1.93;
    kp.forEach(([ic, l, v, sub], i) => {
      const x = 0.4 + i * kw;
      s.addShape(pres.shapes.OVAL, { x, y: KY + 0.1, w: 0.4, h: 0.4, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: `Angka ${l} ikon latar` });
      const im = icon(ic); if (im) s.addImage({ data: im, x: x + 0.1, y: KY + 0.2, w: 0.2, h: 0.2, altText: l, objectName: `Angka ${l} ikon` });
      T([{ text: l, options: { fontSize: 7.5, bold: true, color: '5B6B86', breakLine: true } }, { text: v, options: { fontSize: 14, bold: true, color: l === 'CADANGAN' && t.cad < 0 ? 'D7261E' : C.text1, breakLine: !!sub } }, ...(sub ? [{ text: sub, options: { fontSize: 7.5, color: '5B6B86' } }] : [])], { x: x + 0.47, y: KY + 0.03, w: kw - 0.52, h: KH - 0.06, valign: 'middle' }, `Angka ${l}`);
      if (i) s.addShape(pres.shapes.LINE, { x: x - 0.06, y: KY + 0.1, w: 0, h: KH - 0.2, line: { color: 'C9D6EA', width: 1 }, objectName: `Pemisah ${i}` });
    });
    [['NORMAL', 'Normal', t.n], ['SIAGA', 'Siaga', t.si], ['DEFISIT', 'Defisit', t.d]].forEach(([k, l, v], i) => {
      const x = 10.12 + i * 0.97; const c = STC[k];
      R(x, KY + 0.08, 0.9, KH - 0.16, c.f, null, `Status ${l} latar`);
      T([{ text: n0(v), options: { fontSize: 15, bold: true, breakLine: true } }, { text: l, options: { fontSize: 8, bold: true } }], { x, y: KY + 0.08, w: 0.9, h: KH - 0.16, color: c.t, align: 'center', valign: 'middle' }, `Status ${l}`);
    });

    // peta status per unit induk (status terburuk sistem isolated di unit itu)
    const byU = {}; S.U.forEach((o) => { byU[o.u] = o; });
    const MP = kondisiMap(A.kondisi.map, null, (u) => (byU[u] ? byU[u].st : ''));
    const vb = (MP && MP.vb) || [0, 0, 1000, 536]; const MY = 2.2, MH = 2.38; const MWd = Math.min(5.0, MH * vb[2] / vb[3]); const MX = 0.3;
    if (MP) {
      s.addImage({ data: MP.data, x: MX, y: MY, w: MWd, h: MWd * vb[3] / vb[2], altText: 'Peta status sistem isolated per unit induk', objectName: 'Peta' });
      const mh = MWd * vb[3] / vb[2];
      const pt = ([px, py]) => ({ x: MX + (px - vb[0]) * MWd / vb[2], y: MY + (py - vb[1]) * mh / vb[3] });
      S.U.forEach((o) => {
        const md = A.kondisi.map[o.u]; const pos = ILPOS[o.u] || (md && md.c); if (!pos) return; const p = pt(pos); const c = STC[o.st] || STC[''];
        const lw = 0.74, lh = 0.27; const lx = Math.max(MX, Math.min(MX + MWd - lw, p.x - lw / 2)), ly = Math.max(MY, Math.min(MY + mh - lh, p.y - lh / 2));
        T([{ text: IUSHORT[o.u] || o.u, options: { fontSize: 6.5, bold: true, breakLine: true } }, { text: `${n0(o.t)} sistem`, options: { fontSize: 6 } }], { x: lx, y: ly, w: lw, h: lh, color: C.text1, align: 'center', valign: 'middle', fill: { color: 'FFFFFF', transparency: 12 }, line: { color: c.f === 'FFC81E' ? 'E0A800' : c.f, width: 1 }, rectRadius: 0.06, shape: pres.shapes.ROUNDED_RECTANGLE }, `Peta label ${IUSHORT[o.u] || o.u}`);
      });
    }

    // tabel per unit induk
    const TX = 5.45, TW = 13.033 - TX;
    const hd = { bold: true, color: '0A2A82', fill: { color: 'EAF5FC' }, align: 'center', valign: 'middle', fontSize: 8 };
    const ut = (o, i, tot) => {
      const b = tot ? { bold: true, color: 'FFFFFF', fill: { color: '0A2A6E' }, fontSize: 8, valign: 'middle' } : { color: '0B2246', fill: { color: i % 2 ? 'F6FAFE' : 'FFFFFF' }, fontSize: 8, valign: 'middle' };
      const cc = (v, k) => (tot || !v ? { ...b, align: 'center' } : { ...b, align: 'center', bold: true, fill: { color: STC[k].f }, color: STC[k].t });
      return [{ text: tot ? 'Total SUMKAL' : (IUFULL[o.u] || o.u), options: { ...b, bold: true } }, ...[o.j24, o.j12, o.j6, o.t].map((v) => ({ text: n0(v), options: { ...b, align: 'center' } })),
        { text: `${n0(o.lt)} (${nf(o.t ? o.lt / o.t * 100 : 0, 1)}%)`, options: { ...b, align: 'center' } },
        { text: n0(o.n), options: { ...b, align: 'center' } }, { text: n0(o.si), options: cc(o.si, 'SIAGA') }, { text: n0(o.d), options: cc(o.d, 'DEFISIT') },
        { text: o.nh ? n2(o.cad) : '–', options: { ...b, align: 'right', color: !tot && o.cad < 0 ? 'D7261E' : b.color } }];
    };
    const thead = [['Unit induk', '24 jam', '12 jam', '6 jam', 'Total', '< 24 jam', 'Normal', 'Siaga', 'Defisit', 'Cad. (MW)'].map((x, i) => ({ text: x, options: { ...hd, align: i ? 'center' : 'left' } }))];
    const nU = S.U.length; const urh = Math.min(0.2, (2.38 - 0.24 - 0.22) / Math.max(1, nU));
    s.addTable([...thead, ...S.U.map((o, i) => ut(o, i, false)), ut(t, 0, true)], { x: TX, y: 2.2, w: TW, colW: [TW - 5.683, 0.55, 0.55, 0.5, 0.58, 0.9, 0.62, 0.58, 0.62, 0.783], rowH: [0.24, ...Array(nU).fill(urh), 0.22], border: { type: 'solid', color: 'CFE0EE', pt: 0.5 }, fontFace: W, margin: [0, 0.04, 0, 0.05], objectName: 'Tabel rincian per unit induk' });

    // monitoring sistem isolated siaga dan defisit
    const TY = 4.72;
    R(0.3, TY, 12.73, 0.32, '0D3A8C', null, 'Monitoring judul latar', { rectRadius: 0.06 });
    T(`MONITORING SISTEM ISOLATED SIAGA DAN DEFISIT · ${S.tgl.toUpperCase()}`, { x: 0.45, y: TY, w: 8, h: 0.32, fontSize: 12, bold: true, color: 'FFFFFF', valign: 'middle' }, 'Monitoring judul');
    T(`${n0(t.d)} defisit · ${n0(t.si)} siaga${t.ne ? ` · ${n0(t.ne)} tanpa data` : ''}`, { x: 8.4, y: TY, w: 4.5, h: 0.32, fontSize: 10, bold: true, color: 'FFE58A', align: 'right', valign: 'middle' }, 'Monitoring ringkas');
    const MAXR = 8; const list = [...S.def, ...S.sia].slice(0, MAXR); const nSia = list.filter((x) => x.v.st === 'SIAGA').length;
    const fdi = (iso) => { if (!/^\d{4}-\d\d-\d\d$/.test(iso || '')) return ''; const [a, b, c] = iso.split('-').map(Number); return `${c} ${BLN[b - 1].slice(0, 3)} ${a}`; };
    const pen = (x) => { if (!x.mon) return 'Belum ada laporan di Monit Defisit'; const tx = String(x.mon.pen || '–').split(/\n+/).map((z) => z.trim()).filter(Boolean).join('; '); return tx.length > 88 ? tx.slice(0, 85).replace(/\s+\S*$/, '') + ' …' : tx; };
    const mb = list.map((x, i) => {
      const b = { color: '0B2246', fill: { color: i % 2 ? 'F6FAFE' : 'FFFFFF' }, fontSize: 7.5, valign: 'middle' }; const c = STC[x.v.st];
      return [{ text: String(i + 1), options: { ...b, align: 'center' } }, { text: KUNAME[x.r.u] || x.r.u, options: b }, { text: x.r.n, options: { ...b, bold: true } }, { text: `${x.r.j} jam`, options: { ...b, align: 'center' } },
        { text: x.v.st.charAt(0) + x.v.st.slice(1).toLowerCase(), options: { ...b, bold: true, align: 'center', fill: { color: c.f }, color: c.t } }, { text: `${x.lama} hari`, options: { ...b, align: 'center' } },
        { text: n2(x.v.dmp), options: { ...b, align: 'right' } }, { text: n2(x.v.bp), options: { ...b, align: 'right' } }, { text: n2(x.v.cad), options: { ...b, align: 'right', bold: +x.v.cad < 0, color: +x.v.cad < 0 ? 'D7261E' : '0B2246' } },
        { text: pen(x), options: { ...b, fontSize: 7, color: x.mon ? '0B2246' : '8A94A6' } }, { text: x.mon ? (fdi(x.mon.est) || 'Belum ditentukan') : '–', options: { ...b, align: 'center' } }];
    });
    if (!mb.length) mb.push([{ text: 'Tidak ada sistem isolated siaga atau defisit pada tanggal ini.', options: { colspan: 11, color: '5B6B86', fontSize: 9, align: 'center' } }]);
    const mh2 = ['No', 'UID', 'Nama sistem', 'Jam nyala', 'Status', 'Lama', 'DMP (MW)', 'BP (MW)', 'Cad. (MW)', 'Penyebab (laporan Monit Defisit terakhir)', 'Estimasi normal'].map((x) => ({ text: x, options: hd }));
    const mrh = Math.min(0.22, (7.08 - (TY + 0.36) - 0.22) / Math.max(1, mb.length));
    s.addTable([mh2, ...mb], { x: 0.3, y: TY + 0.36, w: 12.73, colW: [0.33, 0.95, 2.05, 0.62, 0.65, 0.58, 0.7, 0.7, 0.72, 4.35, 1.083], rowH: [0.22, ...Array(mb.length).fill(mrh)], border: { type: 'solid', color: 'CFE0EE', pt: 0.5 }, fontFace: W, margin: [0, 0.04, 0, 0.05], objectName: 'Tabel monitoring isolated' });
    const note = `Warna peta = status terburuk di unit induk. Tabel: semua sistem isolated defisit${nSia ? `, lalu ${nSia} sistem siaga dengan cadangan terkecil (dari ${n0(t.si)} siaga)` : ''}. Lama = hari berturut-turut dengan status sama.${S.def.length > MAXR ? ` ${S.def.length - MAXR} sistem defisit lain tidak muat.` : ''}`;
    T(`Sumber: database Kondisi Sistem dashboard (NERDA HARIAN dan Monit Defisit), ${S.tgl}. ${note}`, { x: 0.3, y: 7.17, w: 12.73, h: 0.22, fontSize: 7, color: '5B6B86', valign: 'middle' }, 'Sumber');
    s.addNotes(`Sumber: database Kondisi Sistem (tab Kondisi Sistem), data tanggal ${S.tgl} (tanggal terakhir yang terisi untuk minimal 90% sistem isolated; ${n0(t.ne)} sistem tanpa data pada tanggal itu). DMP, beban puncak dan cadangan dijumlah dari sistem yang punya data. ${note}`);
  }

  const api = { build, compute, months, kondisiSnap, isolatedSnap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSSlides = api;
})(typeof window !== 'undefined' ? window : globalThis);
