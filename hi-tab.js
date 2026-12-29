// Tab Health Index Penyulang (menu Database).
// Sumber: database Event Padam Penyulang saja: per penyulang (peny_bulanan) dan per UP3 (gangguan_up3, untuk UID tiap UP3).
// Tab Health Index Penyulang = semua event; tab Evaluasi Anomali Gangguan (menu Siaga, tab=anomali) = event anomali (kolom PENYEBAB PADAM, aturan per UID di anomali-rule.js) dikeluarkan
//   memakai peny_anomali (per penyulang) dan gangguan_anomali (per UID); bulan berjalan dari laporan harian (sheet Detil Kode) bila sudah memuat kolom itu.
// Kelas per penyulang per bulan dari gangguan kode J, jumlah permanen + sesaat, menurut filter bidang (bawaan Distribusi) dan jenis padam (bawaan semua):
//   kronis >= 6 kali, sakit 2-5 kali, sehat 1 kali. Penyulang tanpa gangguan pada bulan itu tidak dihitung.
(() => {
  const $ = (id) => document.getElementById(id);
  if (!$('hi')) return;
  const UORD = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
  const UNAME = { ACEH: 'Aceh', SUMUT: 'Sumatera Utara', SUMBAR: 'Sumatera Barat', RKR: 'Riau & Kepri', S2JB: 'S2JB', BABEL: 'Bangka Belitung', LAMPUNG: 'Lampung', KALBAR: 'Kalimantan Barat', KALSELTENG: 'Kalselteng', KALTIMRA: 'Kaltimra' };
  const ULABEL = { ACEH: 'UID Aceh', SUMUT: 'UID Sumut', SUMBAR: 'UID Sumbar', RKR: 'UID Riau Kepri', S2JB: 'UID S2JB', BABEL: 'UID Babel', LAMPUNG: 'UID Lampung', KALBAR: 'UID Kalbar', KALSELTENG: 'UID Kalselteng', KALTIMRA: 'UID Kaltimra' };
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const nf = new Intl.NumberFormat('id-ID'); const fmt = (v) => nf.format(Math.round(v));
  const pc = (v) => new Intl.NumberFormat('id-ID', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
  const uname = (u) => UNAME[u] || u;
  const mk = (tag, t, cls) => { const e = document.createElement(tag); if (t != null) e.textContent = t; if (cls) e.className = cls; return e; };
  const KAT = [
    { id: 'k', nm: 'Kronis', ket: '≥6 kali', c: '#B3261E', fg: '#fff' },
    { id: 's', nm: 'Sakit', ket: '2–5 kali', c: '#E9A23B', fg: '#2A1A00' },
    { id: 'h', nm: 'Sehat', ket: '1 kali', c: '#3E9A5B', fg: '#fff' },
  ];
  const KBY = Object.fromEntries(KAT.map((k) => [k.id, k]));
  const katOf = (n) => (n >= 6 ? 'k' : n >= 2 ? 's' : n === 1 ? 'h' : null);
  const zero = () => ({ k: 0, s: 0, h: 0, t: 0 });
  const BIDS = ['DISTRIBUSI', 'TRANSMISI', 'PEMBANGKIT'];
  const BNAME = { DISTRIBUSI: 'Distribusi', TRANSMISI: 'Transmisi', PEMBANGKIT: 'Pembangkit' };
  const JENIS = ['Gangguan', 'Pemeliharaan', 'Bencana'];
  const renderChips = (id, opts, cur, param) => { const el = $(id); el.replaceChildren(...opts.map(([v, l]) => { const b = mk('button', l, 'ss-chip'); b.type = 'button'; b.dataset.v = v; b.dataset.p = param; b.setAttribute('aria-pressed', String(v === cur)); return b; })); };

  // ---------- kontrol ----------
  $('hi-f-uid').addEventListener('change', (e) => dash.setParams({ hi_uid: e.target.value || null }));
  ['hi-f-bidang', 'hi-f-jenis', 'hi-f-masuk', 'hi-f-anper'].forEach((id) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) dash.setParams({ [b.dataset.p]: b.dataset.v || null }); }));
  $('hi-f-bulan').addEventListener('change', (e) => dash.setParams({ hi_bulan: e.target.value ? Number(e.target.value) : null }));
  $('hi-an-tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) dash.setParams({ an_ov: b.dataset.v === 'peny' ? 'peny' : null }); });
  let q = '';
  $('hi-search').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); renderList(); });
  const ctx = { name: '' };
  const exp = (id) => $(`hi-${id}-dl`).addEventListener('click', () => window.SSExport({ card: `hi-${id}-card`, btn: `hi-${id}-dl`, msg: `hi-${id}-msg`, preview: `hi-${id}-pv`, filename: `Health_Index_Penyulang_${id}_${ctx.name.replace(/[^A-Za-z0-9]+/g, '_')}.png` }));
  exp('trend'); exp('unit'); exp('top'); exp('trn'); exp('anom');
  // laporan PNG: header (ringkasan + kotak), rekap event permanen/sesaat, dan Top 3 per UID sesuai filter
  $('hi-rep-dl').addEventListener('click', async () => {
    const sec = $('hi'); const W = mk('div', null, 'hi-report'); W.id = 'hi-report';
    const strip = (el) => { el.removeAttribute('id'); el.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); return el; };
    const P = dash.params();
    const bidT = P.hi_bidang === 'SEMUA' ? 'Semua' : BNAME[BIDS.includes(P.hi_bidang) ? P.hi_bidang : 'DISTRIBUSI'];
    const sel = $('hi-f-bulan'); const blnT = sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
    const now = new Date(); const tgl = `${now.getDate()} ${BLN[now.getMonth()]} ${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    const head = mk('div', null, 'hi-rep-head');
    const logos = mk('div', null, 'hi-rep-logos'); [...document.querySelectorAll('.ss-logo img')].slice(0, 2).forEach((im) => { const c = im.cloneNode(true); c.removeAttribute('id'); logos.append(c); });
    const tt = mk('div', null, 'hi-rep-tt'); tt.append(mk('b', P.tab === 'anomali' ? 'Laporan Evaluasi Anomali Gangguan' : 'Laporan Health Index Penyulang'), mk('span', `${P.tab !== 'anomali' ? '' : P.an_ov !== 'peny' ? 'Overview event anomali · ' : `Overview penyulang sakit kronis · event anomali ${P.an_masuk === 'ya' ? 'masuk' : 'dikeluarkan'} · `}UID: ${ULABEL[P.hi_uid] || 'Semua UID (Sumkal)'} · Bidang: ${bidT} · ${P.tab === 'anomali' ? '' : `Jenis padam: ${P.hi_jenis || 'Semua'} · `}Bulan: ${blnT}`));
    head.append(logos, tt, mk('span', `Dibuat ${tgl}`, 'hi-rep-when'));
    const hero = strip($('hi-ringkasan').cloneNode(true)); hero.querySelectorAll('.ss-filters, .hi-rep, .hi-an-ctl').forEach((e) => e.remove());
    const cards = P.tab !== 'anomali' ? ['hi-unit-card', 'hi-top-card'] : P.an_ov === 'peny' ? ['hi-trend-card', 'hi-top-card'] : ['hi-anom-card', 'hi-unit-card'];
    W.append(head, hero, ...cards.map((id) => strip($(id).cloneNode(true))));
    sec.appendChild(W);
    try { await window.SSExport({ card: 'hi-report', btn: 'hi-rep-dl', msg: 'hi-rep-msg', preview: 'hi-rep-pv', minWidth: 1320, filename: `Laporan_Health_Index_Penyulang_${ctx.name.replace(/[^A-Za-z0-9]+/g, '_')}.png` }); }
    finally { W.remove(); }
  });

  // ---------- indeks data (dibangun ulang hanya bila data berubah) ----------
  let IX = null, srcB = null, srcP = null, srcG = null, srcA = null, srcPA = null, srcGA = null;
  function build(B, GU, GPS, PA, GA) {
    // UP3 -> UID dari database Event Padam Penyulang per UP3 (gangguan_up3); "UID X (UP3 tidak dikenali)" -> X
    const nk = (x) => String(x || '').toUpperCase().replace(/[^A-Z]/g, '');
    const ALIAS = { BELITUNG: 'TANJUNGPANDANBELITUNG', PADANGSIDIMPUAN: 'PADANGSIDEMPUAN' };
    const gu = new Map(); GU.forEach((r) => { if (UORD.includes(r.UNIT)) gu.set(nk(r.UP3), r.UNIT); });
    const uidOf = (u3) => { const m = /^UID\s+(\S+)\s+\(UP3 tidak dikenali\)/i.exec(u3) || /UP3 tidak dikenali \((\S+)\)/i.exec(u3); if (m) return m[1].toUpperCase(); return gu.get(nk(u3)) || gu.get(ALIAS[nk(u3)]) || ''; };
    const u3uid = new Map(); B.forEach((r) => { if (!u3uid.has(r.up3)) u3uid.set(r.up3, uidOf(r.up3)); });
    // penyulang = semua penyulang yang tercatat di database Event Padam Penyulang (semua kode, bidang, jenis padam)
    const F = new Map(); // up3|penyulang -> { u, u3, peny, raw: { m: { 'BIDANG|Jenis': [p, s] } }, mo: { m: [p, s] } (sesuai filter) }
    B.forEach((r) => {
      const id = r.up3 + '\u0001' + r.penyulang; let f = F.get(id);
      if (!f) { f = { u: u3uid.get(r.up3) || '', u3: r.up3, peny: r.penyulang, raw: {}, mo: {}, ulp: new Map() }; F.set(id, f); }
      const ul = String(r.ulp || '').replace(/^ULP\s+/i, '').trim().toUpperCase(); if (ul) f.ulp.set(ul, (f.ulp.get(ul) || 0) + Number(r.kali));
      if (r.kode !== 'J' || (r.ps !== 'Permanen' && r.ps !== 'Sesaat')) return;
      const m = +r.bulan; const rm = f.raw[m] || (f.raw[m] = {}); const kk = r.bidang + '|' + r.jenis_padam; const o = rm[kk] || (rm[kk] = [0, 0]); o[r.ps === 'Permanen' ? 0 : 1] += Number(r.kali);
    });
    // event anomali per penyulang (peny_anomali): f.an[m]['BIDANG|Jenis'] = [permanen, sesaat]
    (PA || []).forEach((r) => {
      if (r.kode !== 'J' || (r.ps !== 'Permanen' && r.ps !== 'Sesaat')) return;
      const f = F.get(r.up3 + '\u0001' + r.penyulang); if (!f) return;
      const m = +r.bulan; const an = f.an || (f.an = {}); const rm = an[m] || (an[m] = {}); const kk = r.bidang + '|' + r.jenis_padam; const o = rm[kk] || (rm[kk] = [0, 0]); o[r.ps === 'Permanen' ? 0 : 1] += Number(r.kali);
    });
    // bulan yang punya data penyebab padam (baris penanda BIDANG "*" di gangguan_anomali)
    const am = new Set((GA || []).filter((r) => r.BIDANG === '*').map((r) => +r.BULAN_NO));
    const feeders = [...F.values()].filter((f) => UORD.includes(f.u));
    const months = [...new Set(B.map((r) => +r.bulan))].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
    // unit yang punya data penyulang pada bulan itu; tanpa data, penyulangnya tidak diberi kelas
    const ada = new Set(B.map((r) => +r.bulan + '|' + (u3uid.get(r.up3) || '')));
    // kelengkapan data per penyulang: total kode J per penyulang dibanding rekap per UID (gangguan_ps), per bidang
    const sumP = {}, sumU = {};
    B.forEach((r) => { if (r.kode !== 'J') return; const k = +r.bulan + '|' + (u3uid.get(r.up3) || '') + '|' + r.bidang; sumP[k] = (sumP[k] || 0) + Number(r.kali); });
    GPS.forEach((r) => { if (r.KODE !== 'J') return; const k = +r.BULAN_NO + '|' + r.UNIT + '|' + r.BIDANG; sumU[k] = (sumU[k] || 0) + Number(r.JUMLAH); });
    const cov = (m, u, bids) => { let t = 0, p = 0; bids.forEach((b) => { t += sumU[m + '|' + u + '|' + b] || 0; p += sumP[m + '|' + u + '|' + b] || 0; }); return t ? p / t : null; };
    return { feeders, months, ada, cov, am };
  }
  // kelas penyulang f pada bulan m: 'k' | 's' | 'h' | null (tanpa gangguan atau belum ada data)
  const kat = (f, m) => {
    if (!IX.ada.has(m + '|' + f.u)) return null;
    const o = f.mo[m]; const n = o ? o[0] + o[1] : 0;
    return katOf(n);
  };
  const count = (list, m) => { const o = zero(); list.forEach((f) => { const k = kat(f, m); if (k) { o[k]++; o.t++; } }); return o; };

  let S = null; // keadaan render terakhir untuk daftar penyulang
  function render() {
    const B = SSD.data('peny_bulanan'), GU = SSD.data('gangguan_up3'), GPS = SSD.data('gangguan_ps');
    if (B.status !== 'ok' || GU.status !== 'ok' || GPS.status !== 'ok') return;
    const PAd = SSD.data('peny_anomali'), GAd = SSD.data('gangguan_anomali'); const PA = PAd.status === 'ok' ? PAd.data : [], GA = GAd.status === 'ok' ? GAd.data : [];
    // bulan yang sudah lewat tetapi belum ada di database bulanan (mis. November) diambil dari arsip laporan harian
    const AR = harianArsip(); const arKey = AR.map((a) => `${a.bulan}:${a.sampai}:${a.rows.length}`).join(',');
    if (srcB !== B.data || srcP !== GU.data || srcG !== GPS.data || srcA !== arKey || srcPA !== PA || srcGA !== GA) { srcB = B.data; srcP = GU.data; srcG = GPS.data; srcA = arKey; srcPA = PA; srcGA = GA; IX = build(B.data, GU.data, GPS.data, PA, GA); addArsip(IX, AR); }
    const P = dash.params();
    // bulan berjalan (laporan harian, sheet Detil Kode) disisipkan sebagai bulan tambahan: kode J, bidang Distribusi, jenis padam tidak dibedakan
    const HPx = harianPeny(); const dbLast = IX.months[IX.months.length - 1];
    const run = HPx && HPx.tahun === 2026 && HPx.bulan > dbLast ? HPx : null;
    if (IX.runSrc !== run) {
      if (IX.runM) { IX.feeders = IX.feeders.filter((f) => !f.inj); IX.feeders.forEach((f) => { delete f.raw[IX.runM]; if (f.an) delete f.an[IX.runM]; }); UORD.forEach((u) => IX.ada.delete(IX.runM + '|' + u)); IX.am.delete(IX.runM); }
      if (run) {
        const byName = new Map(); IX.feeders.forEach((f) => { const k = f.u + '|' + nn(f.peny); if (!byName.has(k)) byName.set(k, f); });
        run.rows.forEach(([u, , peny, p, sv, pA, sA]) => {
          if (!UORD.includes(u)) return; const k = u + '|' + nn(peny); let f = byName.get(k);
          if (!f) { f = { u, u3: '', peny, raw: {}, mo: {}, ulp: new Map(), inj: true }; byName.set(k, f); IX.feeders.push(f); }
          const rm = f.raw[run.bulan] || (f.raw[run.bulan] = {}); const o = rm['DISTRIBUSI|*'] || (rm['DISTRIBUSI|*'] = [0, 0]); o[0] += p; o[1] += sv;
          if (pA || sA) { const an = f.an || (f.an = {}); const ra = an[run.bulan] || (an[run.bulan] = {}); const oa = ra['DISTRIBUSI|*'] || (ra['DISTRIBUSI|*'] = [0, 0]); oa[0] += pA || 0; oa[1] += sA || 0; }
          IX.ada.add(run.bulan + '|' + u);
        });
        if (run.anom) IX.am.add(run.bulan);
      }
      IX.runSrc = run; IX.runM = run ? run.bulan : null; IX.fkey = null;
    }
    const feeders = IX.feeders; const months = run ? [...IX.months, run.bulan] : IX.months;
    const runTxt = run ? ` (berjalan, s.d. ${+run.sampai.slice(8)})` : '';
    const mLab = (m) => BLN[m - 1] + ' 2026' + (run && m === run.bulan ? runTxt : '') + (IX.arsip.has(m) ? ' (laporan harian)' : '');
    // filter bidang (bawaan Distribusi) dan jenis padam (bawaan semua): hitung ulang permanen/sesaat per penyulang per bulan
    const bidang = P.hi_bidang === 'SEMUA' ? null : BIDS.includes(P.hi_bidang) ? P.hi_bidang : 'DISTRIBUSI';
    // tab Evaluasi Anomali Gangguan tanpa pilihan jenis padam: semua jenis padam dihitung
    const jenis = P.tab !== 'anomali' && JENIS.includes(P.hi_jenis) ? P.hi_jenis : null;
    // tab Evaluasi Anomali Gangguan (menu Siaga) memakai halaman yang sama, dengan dua overview:
    // event = event anomali dan normal per UID; peny = health index penyulang dengan event anomali masuk (Ya) atau dikeluarkan (Tidak, bawaan)
    const isA = P.tab === 'anomali';
    const ov = isA ? (P.an_ov === 'peny' ? 'peny' : 'event') : null;
    const masuk = P.an_masuk === 'ya';
    const ev = isA && !masuk;
    $('hi-h').textContent = isA ? 'Evaluasi Anomali Gangguan' : 'Health Index Penyulang';
    $('hi-eyebrow-t').textContent = isA ? 'Siaga · evaluasi event anomali gangguan · kode J' : 'Health index penyulang · kode J';
    $('hi-kpi').hidden = isA; $('hi-f-jenis-row').hidden = isA; $('hi-anchart').hidden = !isA; $('hi-an-ctl').hidden = !isA; $('hi-an-masuk').hidden = ov !== 'peny';
    document.querySelector('#hi .hi-def').hidden = ov === 'event';
    document.querySelectorAll('#hi-an-tabs [data-v]').forEach((b) => { const on = b.dataset.v === ov; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    renderChips('hi-f-masuk', [['ya', 'Ya'], ['', 'Tidak']], masuk ? 'ya' : '', 'an_masuk');
    $('hi-anom-card').hidden = ov !== 'event'; $('hi-unit-card').hidden = ov === 'peny';
    ['hi-trend-card', 'hi-top-card', 'hi-trn-card', 'hi-list-card'].forEach((id) => { $(id).hidden = ov === 'event'; });
    const sfx = ov === 'peny' ? (masuk ? ' · event anomali masuk' : ' · event anomali dikeluarkan') : '';
    const fkey = (bidang || '*') + '|' + (jenis || '*') + '|' + (ev ? 'A' : 'L');
    if (IX.fkey !== fkey) {
      IX.fkey = fkey;
      // Evaluasi Anomali: jumlah per penyulang dikurangi event anomali pada bidang/jenis padam yang sama
      feeders.forEach((f) => { f.mo = {}; Object.entries(f.raw).forEach(([m, o]) => { const v = [0, 0]; const an = ev && f.an && f.an[m] ? f.an[m] : null; Object.entries(o).forEach(([kk, ps]) => { const [b, j] = kk.split('|'); if ((bidang && b !== bidang) || (jenis && j !== jenis && j !== '*')) return; const a = an && an[kk] ? an[kk] : [0, 0]; v[0] += Math.max(0, ps[0] - a[0]); v[1] += Math.max(0, ps[1] - a[1]); }); if (v[0] + v[1]) f.mo[m] = v; }); });
    }
    const fTxt = `${jenis && jenis !== 'Gangguan' ? 'padam' : 'gangguan'} kode J${bidang ? ' bidang ' + BNAME[bidang] : ' semua bidang'}${jenis ? ', jenis padam ' + jenis : ''}${isA ? (masuk ? ', event anomali masuk' : ', tanpa event anomali') : ''}`;
    renderChips('hi-f-bidang', [['SEMUA', 'Semua'], ['DISTRIBUSI', 'Distribusi'], ['TRANSMISI', 'Transmisi'], ['PEMBANGKIT', 'Pembangkit']], bidang || 'SEMUA', 'hi_bidang');
    renderChips('hi-f-jenis', [['', 'Semua'], ...JENIS.map((j) => [j, j])], jenis || '', 'hi_jenis');
    if (!months.length) return;
    // UP3 belum ditampilkan (nama UP3 dikosongkan dulu); pilihan hanya UID dan bulan
    const uid = UORD.includes(P.hi_uid) ? P.hi_uid : null;
    const bm = months.includes(Number(P.hi_bulan)) ? Number(P.hi_bulan) : months[months.length - 1];
    const prevM = months[months.indexOf(bm) - 1];
    const isRun = !!run && bm === run.bulan;
    const inScope = (f) => !uid || f.u === uid;
    const scoped = feeders.filter(inScope);
    const where = uid ? ULABEL[uid] : 'Sumkal';
    ctx.name = `${uid || 'Sumkal'}_${BLN[bm - 1]}_2026`;

    // kontrol
    const su = $('hi-f-uid'); if (!su.options.length) su.replaceChildren(new Option('Semua UID', ''), ...UORD.map((u) => new Option(ULABEL[u], u)));
    su.value = uid || '';
    $('hi-f-bulan').replaceChildren(...months.map((m) => new Option(mLab(m), m)).reverse()); $('hi-f-bulan').value = String(bm);

    const ser = months.map((m) => ({ m, ...count(scoped, m) }));
    const cur = ser.find((d) => d.m === bm), prv = prevM ? ser.find((d) => d.m === prevM) : null;

    // ringkasan
    {
      const tk = $('hi-take'); tk.classList.remove('dash-skeleton'); tk.replaceChildren();
      const Bb = (t) => mk('b', t);
      const lastDay = new Date(2026, bm, 0).getDate();
      const sd = isRun ? `${+run.sampai.slice(8)} ${BLN[bm - 1]} 2026` : `${lastDay} ${BLN[bm - 1]} 2026`;
      const pp = (v) => pc(cur.t ? v / cur.t : 0);
      if (isA) {
        const A = anomStats(bm, IX.months, bidang); const ids = uid ? [uid] : UORD;
        const sm = (i) => ids.reduce((a, u) => a + A.rows[u][i], 0); const t0 = sm(0), a0 = sm(1), tc = sm(2), ac = sm(3);
        tk.append(`Pada ${A.selLab} 2026, dari `, Bb(`${fmt(t0)} event gangguan`), ` kode J${bidang ? ' bidang ' + BNAME[bidang] : ''} di ${uid ? ULABEL[uid] : 'Regional SUMKAL'}, sebanyak `, Bb(`${fmt(a0)} event (${pc(t0 ? a0 / t0 : 0)})`), ' dianggap anomali sehingga event normal menjadi ', Bb(fmt(t0 - a0)), `. Secara kumulatif ${A.cumLab}, event anomali mencapai `, Bb(`${fmt(ac)} dari ${fmt(tc)} event (${pc(tc ? ac / tc : 0)})`), '. ');
        const topU = !uid && UORD.map((u) => [u, A.rows[u][1]]).sort((a, b2) => b2[1] - a[1])[0];
        if (topU && topU[1]) tk.append('UID dengan event anomali terbanyak adalah ', Bb(ULABEL[topU[0]]), ' sebanyak ', Bb(`${fmt(topU[1])} event`), '. ');
        renderAnChart(A, uid, P.an_per === 'kum');
        if (ov !== 'event') tk.append(mk('br'), mk('b', masuk ? 'Event anomali masuk' : 'Event anomali dikeluarkan'), ': ');
      }
      if (ov !== 'event') {
      tk.append(`Sampai tanggal ${sd}, sebanyak `, Bb(`${fmt(cur.t)} penyulang`), ` pada ${uid ? ULABEL[uid] : 'Regional SUMKAL'} mengalami gangguan. Klasifikasi gangguannya terdiri dari `,
        Bb(`${fmt(cur.k)} kronis (${pp(cur.k)})`), ', ', Bb(`${fmt(cur.s)} sakit (${pp(cur.s)})`), ', dan ', Bb(`${fmt(cur.h)} sehat (${pp(cur.h)})`), '. ');
      if (!uid) {
        const top = UORD.map((u) => [u, count(scoped.filter((f) => f.u === u), bm)]).filter(([, o]) => o.t).sort((a, b2) => b2[1].k - a[1].k)[0];
        if (top && top[1].k) tk.append(`UID dengan jumlah penyulang kronis terbanyak pada ${isRun ? 'bulan berjalan' : 'bulan ' + BLN[bm - 1]} adalah `, Bb(ULABEL[top[0]]), ' sebanyak ', Bb(`${fmt(top[1].k)} penyulang`), '.');
      }
      }
    }

    // kotak angka
    KAT.forEach((k) => {
      const el = $(`hi-t-${k.id}`); el.classList.remove('dash-skeleton'); el.textContent = fmt(cur[k.id]);
      $(`hi-t-${k.id}-bar`).style.width = (cur.t ? (cur[k.id] / cur.t) * 100 : 0) + '%';
      const sub = $(`hi-t-${k.id}-sub`); sub.replaceChildren(mk('b', pc(cur.t ? cur[k.id] / cur.t : 0)), ` dari ${fmt(cur.t)} penyulang`);
      // tren kecil per bulan (titik = bulan terpilih)
      {
        const vals = ser.map((d) => d[k.id]); const W = 220, H = 38, n = vals.length, mx = Math.max(1, ...vals);
        const X = (i) => 4 + (n > 1 ? (i * (W - 8)) / (n - 1) : 0), Y = (v) => H - 6 - (v / mx) * (H - 12);
        const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
        const bi = ser.findIndex((d) => d.m === bm);
        const ruN = run ? ser.findIndex((d) => d.m === run.bulan) : -1;
        const solid = ruN > 0 ? pts.slice(0, ruN) : pts;
        let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Tren ${k.nm.toLowerCase()} per bulan">`;
        svg += `<polygon points="${X(0)},${H - 4} ${solid.join(' ')} ${X(solid.length - 1)},${H - 4}" fill="${k.c}" opacity=".12"/>`;
        svg += `<polyline points="${solid.join(' ')}" fill="none" stroke="${k.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
        if (ruN > 0) svg += `<polyline points="${pts[ruN - 1]} ${pts[ruN]}" fill="none" stroke="${k.c}" stroke-width="2" stroke-dasharray="3 3"/>`;
        if (bi >= 0) svg += `<circle cx="${X(bi)}" cy="${Y(vals[bi])}" r="3.6" fill="#fff" stroke="${k.c}" stroke-width="2"/>`;
        $(`hi-t-${k.id}-spark`).innerHTML = svg + '</svg>' + `<span>${BS[ser[0].m - 1]}</span><span>${BS[ser[n - 1].m - 1]}${ruN >= 0 ? ' s.d. ' + (+run.sampai.slice(8)) : ''}</span>`;
      }
      if (isRun) sub.append(' · ', mk('span', `s.d. ${+run.sampai.slice(8)} ${BS[bm - 1]}`, 'hi-chg flat'));
      else if (prv) {
        const d = cur[k.id] - prv[k.id]; const bad = k.id === 'k' || k.id === 's' ? d > 0 : d < 0;
        sub.append(' · ', mk('span', `${d > 0 ? '▲ +' : d < 0 ? '▼ −' : ''}${fmt(Math.abs(d))} vs ${BS[prevM - 1]}`, 'hi-chg ' + (d === 0 ? 'flat' : bad ? 'ss-bad' : 'ss-ok')));
      }
    });

    // grafik bertumpuk per bulan
    {
      $('hi-trend-h').textContent = `Health index penyulang per bulan · ${where}${sfx}`;
      $('hi-legend').replaceChildren(...KAT.map((k) => { const sp = mk('span'); const i = mk('i', null, 'ss-sw'); i.style.background = k.c; sp.append(i, `${k.nm} (${k.ket})`); return sp; }));
      // ulasan singkat grafik
      {
        // bulan yang data per penyulangnya belum lengkap (dibanding rekap per UID) tidak dipakai untuk tertinggi/terendah/rata-rata
        const bids = bidang ? [bidang] : BIDS; const us = UORD.filter((u) => !uid || u === uid);
        const kurang = new Set(IX.months.filter((m) => us.some((u) => { const c = IX.cov(m, u, bids); return !IX.ada.has(m + '|' + u) || (c != null && c < 0.95); })));
        const full = ser.filter((d) => !(run && d.m === run.bulan) && d.t && !kurang.has(d.m));
        const shr = (d) => (d.t ? d.k / d.t : 0);
        const pk = full.slice().sort((a, b2) => b2.k - a.k)[0], lo = full.slice().sort((a, b2) => a.k - b2.k)[0];
        const avg = full.length ? full.reduce((a, d) => a + shr(d), 0) / full.length : 0;
        const lastF = full[full.length - 1], prevF = full[full.length - 2];
        const parts = [];
        if (pk) parts.push(`Penyulang kronis terbanyak pada ${BLN[pk.m - 1]} (${fmt(pk.k)} penyulang) dan paling sedikit pada ${BLN[lo.m - 1]} (${fmt(lo.k)}).`);
        if (full.length) parts.push(`Rata-rata porsi kronis ${BS[full[0].m - 1]}–${BS[lastF.m - 1]} ${pc(avg)} dari penyulang yang mengalami gangguan.`);
        if (lastF && prevF) { const d = lastF.k - prevF.k; parts.push(`${BLN[lastF.m - 1]}: ${fmt(lastF.k)} kronis (${pc(shr(lastF))}), ${d > 0 ? 'naik ' + fmt(d) : d < 0 ? 'turun ' + fmt(-d) : 'sama'} dibanding ${BLN[prevF.m - 1]}.`); }
        if (run) { const r = ser.find((d) => d.m === run.bulan); if (r && r.t) parts.push(`${BLN[run.bulan - 1]} s.d. ${+run.sampai.slice(8)}: ${fmt(r.k)} kronis dari ${fmt(r.t)} penyulang (${pc(shr(r))}), data bulan berjalan.`); }
        if (kurang.size) parts.push(`${[...kurang].map((m) => BLN[m - 1]).join(', ')} tidak dihitung karena data per penyulang belum lengkap.`);
        $('hi-trend-sel').textContent = parts.join(' ');
      }
      const ch = $('hi-chart'); ch.classList.remove('dash-skeleton'); ch.replaceChildren();
      const W = Math.max(320, ch.clientWidth || 900), H = 300, mg = { t: 12, r: 8, b: 26, l: 44 };
      const svg = d3.select(ch).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', `Health index penyulang per bulan, ${where}`);
      const y = d3.scaleLinear([0, (d3.max(ser, (d) => d.t) || 1) * 1.04], [H - mg.b, mg.t]).nice();
      const x = d3.scaleBand(months, [mg.l, W - mg.r]).padding(0.28);
      y.ticks(5).forEach((t) => {
        svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(t)).attr('y2', y(t)).attr('stroke', 'var(--cds-chart-grid)');
        svg.append('text').attr('x', mg.l - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').attr('fill', 'var(--color-fg-muted)').style('font-size', 'var(--cds-font-size-caption)').text(fmt(t));
      });
      const bw = Math.min(x.bandwidth(), 60), off = (x.bandwidth() - bw) / 2;
      ser.forEach((d) => {
        const g = svg.append('g').style('cursor', 'pointer').on('click', () => dash.setParams({ hi_bulan: d.m }));
        let acc = 0;
        KAT.forEach((k) => {
          const v = d[k.id]; const y0 = y(acc), y1 = y(acc + v); acc += v;
          g.append('rect').attr('x', x(d.m) + off).attr('width', bw).attr('y', y1).attr('height', Math.max(0, y0 - y1)).attr('fill', k.c).attr('opacity', d.m === bm ? 1 : 0.72);
          if (y0 - y1 >= 13 && bw >= 26) g.append('text').attr('x', x(d.m) + x.bandwidth() / 2).attr('y', (y0 + y1) / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '10.5px').style('font-weight', 600).attr('fill', k.fg).text(fmt(v));
        });
        g.append('title').text(`${BLN[d.m - 1]} 2026 · ` + KAT.map((k) => `${k.nm.toLowerCase()} ${fmt(d[k.id])}`).join(', ') + ` (total ${fmt(d.t)})`);
        svg.append('text').attr('x', x(d.m) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').attr('fill', d.m === bm ? 'var(--color-fg)' : 'var(--color-fg-muted)').style('font-weight', d.m === bm ? 600 : 400).style('font-size', 'var(--cds-font-size-caption)').text(BS[d.m - 1] + (run && d.m === run.bulan ? ` s.d. ${+run.sampai.slice(8)}` : ''));
      });
    }

    S = { fTxt, scoped, bm, where, uid, months: IX.months, bidang, ev, isA, ov, sfx };
    renderAnom(); renderPS();
    renderList(); renderTop(); renderTrn();
    $('hi-note').textContent = `Sumber: database Event Padam Penyulang saja (gangguan per penyulang dari APKT); tidak memakai Database Penyulang. Kelas per penyulang per bulan dari jumlah gangguan permanen + sesaat kode J, mengikuti filter bidang (bawaan Distribusi) dan jenis padam (bawaan semua): kronis ≥ 6 kali, sakit 2–5 kali, sehat 1 kali. Penyulang tanpa gangguan pada bulan itu tidak dihitung; total = penyulang yang mengalami gangguan. Rekap per UP3 belum ditampilkan. Pemeriksaan kelengkapan data dibandingkan rekap Event Padam Penyulang per UID untuk bidang terpilih (semua jenis padam).`;
  }

  // ---------- daftar penyulang: riwayat kelas Jan s.d. bulan terpilih + rekap bulan berjalan (laporan harian, sheet Detil Kode) ----------
  // nama penyulang dibandingkan tanpa awalan (FEEDER, PENYULANG, …) dan tanpa tanda baca, dalam UID yang sama
  const PRE = /^(MV\s*-?\s*CABLE|CELL|FEEDER|PENYULANG|PNY|PYL|F)[\s_.\-]+/;
  const nn = (x) => String(x || '').toUpperCase().trim().replace(PRE, '').replace(/[^A-Z0-9]/g, '');
  // arsip laporan harian: data per penyulang bulan-bulan sebelum bulan berjalan (disimpan saat unggah bulan baru)
  const harianArsip = () => { const d = (window.SSHarianSaved && window.SSHarianSaved.penyulangArsip) || (window.__HARIAN && window.__HARIAN.penyulangArsip) || []; return Array.isArray(d) ? d.filter((a) => a && a.tahun === 2026 && Array.isArray(a.rows) && a.rows.length) : []; };
  // sisipkan bulan arsip sebagai bulan biasa (setelah bulan terakhir database): kode J, bidang Distribusi, jenis padam tidak dibedakan
  function addArsip(ix, AR) {
    ix.arsip = new Map();
    const last = ix.months.length ? ix.months[ix.months.length - 1] : 0;
    const list = AR.filter((a) => a.bulan > last && a.bulan <= 12).sort((a, b) => a.bulan - b.bulan);
    if (!list.length) return;
    const byName = new Map(); ix.feeders.forEach((f) => { const k = f.u + '|' + nn(f.peny); if (!byName.has(k)) byName.set(k, f); });
    list.forEach((a) => {
      if (ix.arsip.has(a.bulan)) return;
      a.rows.forEach(([u, ulp, peny, p, sv, pA, sA]) => {
        if (!UORD.includes(u)) return; const k = u + '|' + nn(peny); let f = byName.get(k);
        if (!f) { f = { u, u3: '', peny, raw: {}, mo: {}, ulp: new Map() }; byName.set(k, f); ix.feeders.push(f); }
        if (ulp && !f.ulp.size) f.ulp.set(ulp, 0);
        const rm = f.raw[a.bulan] || (f.raw[a.bulan] = {}); const o = rm['DISTRIBUSI|*'] || (rm['DISTRIBUSI|*'] = [0, 0]); o[0] += p; o[1] += sv;
        if (pA || sA) { const an = f.an || (f.an = {}); const ra = an[a.bulan] || (an[a.bulan] = {}); const oa = ra['DISTRIBUSI|*'] || (ra['DISTRIBUSI|*'] = [0, 0]); oa[0] += pA || 0; oa[1] += sA || 0; }
        ix.ada.add(a.bulan + '|' + u);
      });
      if (a.anom) ix.am.add(a.bulan);
      ix.months.push(a.bulan); ix.arsip.set(a.bulan, a);
    });
  }
  const harianPeny = () => { const d = (window.SSHarianSaved && window.SSHarianSaved.penyulang) || (window.__HARIAN && window.__HARIAN.penyulang) || null; return d && Array.isArray(d.rows) && d.rows.length ? d : null; };
  function renderList() {
    if (!S) return;
    const { scoped, bm, where, uid, months, bidang } = S;
    const upto = months.filter((m) => m <= bm);
    // bulan berjalan = bulan setelah bulan terakhir di database Event Padam Penyulang (mis. November)
    const HP0 = harianPeny(); const lastM = months[months.length - 1];
    const HP = HP0 && HP0.tahun === 2026 && HP0.bulan > lastM ? HP0 : null;
    const hpOn = !!HP && (!bidang || bidang === 'DISTRIBUSI'); // sheet Detil Kode = gangguan kode J penyulang distribusi
    const bbTxt = HP ? `${BLN[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}` : 'bulan berjalan';
    // gabungkan penyulang per UID + nama (UP3 belum ditampilkan)
    const G = new Map();
    const row = (u, name) => { const k = u + '|' + nn(name); let g = G.get(k); if (!g) { g = { u, peny: name, mo: {}, ulp: new Map(), ulpH: new Map(), bb: null }; G.set(k, g); } return g; };
    scoped.forEach((f) => {
      if (!upto.some((m) => f.mo[m])) return;
      const g = row(f.u, f.peny); f.ulp.forEach((n, x) => g.ulp.set(x, (g.ulp.get(x) || 0) + n));
      upto.forEach((m) => { const o = f.mo[m]; if (!o) return; const v = g.mo[m] || (g.mo[m] = [0, 0]); v[0] += o[0]; v[1] += o[1]; });
    });
    if (hpOn) HP.rows.forEach(([u, ulp, peny, p, sv, pA, sA]) => {
      if (uid && u !== uid) return;
      if (S.ev) { p = Math.max(0, p - (pA || 0)); sv = Math.max(0, sv - (sA || 0)); }
      const g = row(u, peny); const v = g.bb || (g.bb = [0, 0]); v[0] += p; v[1] += sv;
      if (ulp) g.ulpH.set(ulp, (g.ulpH.get(ulp) || 0) + p + sv);
    });
    let rows = [...G.values()];
    if (q) rows = rows.filter((g) => g.peny.toLowerCase().includes(q) || uname(g.u).toLowerCase().includes(q) || ULABEL[g.u].toLowerCase().includes(q) || g.u.toLowerCase().includes(q) || [...g.ulp.keys(), ...g.ulpH.keys()].some((x) => x.toLowerCase().includes(q)));
    const tb0 = (g) => (g.bb ? g.bb[0] + g.bb[1] : -1); const tm = (g) => { const o = g.mo[bm]; return o ? o[0] + o[1] : 0; };
    rows.sort((a, b2) => tb0(b2) - tb0(a) || tm(b2) - tm(a) || a.peny.localeCompare(b2.peny));
    S.list = { rows, upto, hpOn, bbTxt, HP };
    $('hi-list-h').textContent = `Penyulang · ${where} (${fmt(rows.length)})${S.sfx}`;
    const arM = upto.filter((m) => IX.arsip.has(m));
    $('hi-list-note').textContent = arM.length ? `* ${arM.map((m) => `${BLN[m - 1]} dari laporan harian s.d. ${+IX.arsip.get(m).sampai.slice(8)} ${BLN[m - 1]}`).join('; ')} (gangguan kode J Distribusi, semua jenis padam), sampai data bulanan ${arM.map((m) => BLN[m - 1]).join(', ')} diunggah.` : '';
    const th = mk('thead'), h1 = mk('tr'), h2 = mk('tr');
    const th1 = (t, cls, rs, cs) => { const e = mk('th', t, cls); if (rs) e.rowSpan = rs; if (cs) e.colSpan = cs; h1.append(e); return e; };
    th1('Penyulang', '', 2); th1('ULP', 'hi-u3', 2); th1('UID', 'hi-u3', 2); upto.forEach((m) => { const e = th1(BS[m - 1] + (IX.arsip.has(m) ? '*' : ''), 'hi-mh', 2); if (IX.arsip.has(m)) e.title = `${BLN[m - 1]}: dari laporan harian (s.d. ${+IX.arsip.get(m).sampai.slice(8)} ${BLN[m - 1]})`; });
    th1(`Rekap ${bbTxt}`, 'hi-bbh', 0, 3); th1('Kelas', 'hi-kh', 2);
    ['P', 'S', 'Total'].forEach((t, i) => h2.append(mk('th', t, 'num hi-bb' + (i === 0 ? ' first' : ''))));
    th.append(h1, h2);
    const tb = mk('tbody'); const MAX = 600; const ncol = 6 + upto.length;
    if (!rows.length) { const tr = mk('tr'); const td = mk('td', 'Tidak ada penyulang pada pilihan ini.', 'gx-zero'); td.colSpan = ncol; tr.append(td); tb.append(tr); }
    rows.slice(0, MAX).forEach((g) => {
      const tr = mk('tr');
      // ULP dari database Event Padam Penyulang; bila belum ada (data lama tanpa ULP), dari laporan harian
      const fromDb = g.ulp.size > 0; const ulp = [...(fromDb ? g.ulp : g.ulpH)].sort((a, b2) => b2[1] - a[1]).map(([x]) => x);
      const uc = mk('td', ulp.length ? ulp[0] : '–', 'hi-u3' + (ulp.length ? (fromDb ? '' : ' hi-ulph') : ' gx-zero'));
      if (ulp.length) uc.title = (fromDb ? 'ULP dari database Event Padam Penyulang' : 'ULP dari laporan harian (database Event Padam Penyulang belum memuat ULP)') + (ulp.length > 1 ? ': ' + ulp.join(', ') : '');
      tr.append(mk('td', g.peny, 'hi-nm'), uc, mk('td', uname(g.u), 'hi-u3'));
      upto.forEach((m) => {
        const o = g.mo[m]; const n = o ? o[0] + o[1] : 0; const nd = !IX.ada.has(m + '|' + g.u); const km = n ? katOf(n) : null;
        const td = mk('td', null, 'hi-mc'); const c = mk('span', km ? fmt(n) : nd ? '–' : '0', 'hi-cell' + (km ? '' : nd ? ' na' : ' z'));
        if (km) { c.style.background = KBY[km].c; c.style.color = KBY[km].fg; }
        c.title = `${BLN[m - 1]}: ${km ? KBY[km].nm.toLowerCase() + ` (${fmt(o[0])} permanen, ${fmt(o[1])} sesaat)` : nd ? 'belum ada data' : 'tanpa gangguan'}`;
        td.append(c); tr.append(td);
      });
      const bb = g.bb; const nb = bb ? bb[0] + bb[1] : 0;
      if (hpOn) tr.append(mk('td', fmt(bb ? bb[0] : 0), 'num hi-bb first' + (bb && bb[0] ? '' : ' gx-zero')), mk('td', fmt(bb ? bb[1] : 0), 'num hi-bb' + (bb && bb[1] ? '' : ' gx-zero')), mk('td', fmt(nb), 'num hi-bb hi-bbt' + (nb ? '' : ' gx-zero')));
      else { for (let i = 0; i < 3; i++) tr.append(mk('td', '–', 'num hi-bb gx-zero' + (i === 0 ? ' first' : ''))); }
      const kc = mk('td', null, 'hi-kc hi-bbc'); const kb = hpOn && nb ? katOf(nb) : null;
      if (kb) { const pill = mk('span', KBY[kb].nm, 'hi-pill'); pill.style.background = KBY[kb].c; pill.style.color = KBY[kb].fg; kc.append(pill); }
      else kc.append(mk('span', hpOn ? 'Tanpa gangguan' : '–', 'gx-zero hi-k0'));
      tr.append(kc); tb.append(tr);
    });
    if (rows.length > MAX) { const tr = mk('tr'); const td = mk('td', `Menampilkan ${fmt(MAX)} dari ${fmt(rows.length)} penyulang. Pilih UID atau cari nama penyulang / ULP untuk mempersempit.`, 'gx-zero'); td.colSpan = ncol; tr.append(td); tb.append(tr); }
    $('hi-list').replaceChildren(th, tb);
  }
  // ---------- Download Excel daftar penyulang (summary penyulang) sesuai filter dan pencarian ----------
  const loadXlsx = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = () => (window.XLSX ? res(window.XLSX) : rej(new Error('pustaka Excel tidak termuat'))); sc.onerror = () => rej(new Error('pustaka Excel gagal dimuat, periksa koneksi')); document.head.appendChild(sc); });
  async function saveFile(blob, filename) {
    let dlc = null; try { dlc = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dlc = null; }
    if (dlc) { try { const r = await dlc.save({ filename, data: blob }); return r && r.status === 'saved'; } catch (e) { if (e && e.code === 'declined') return false; throw e; } }
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); return true;
  }
  $('hi-list-xls').addEventListener('click', async () => {
    const btn = $('hi-list-xls'), msg = (t) => { $('hi-list-msg').textContent = t || ''; };
    if (!S || !S.list) { msg('Data belum siap.'); return; }
    btn.disabled = true; msg('Menyiapkan Excel…');
    try {
      const X = await loadXlsx();
      const { rows, upto, hpOn, bbTxt } = S.list;
      const kname = (k) => (k ? KBY[k].nm : '');
      const ulpOf = (g) => { const fromDb = g.ulp.size > 0; return [...(fromDb ? g.ulp : g.ulpH)].sort((a, b) => b[1] - a[1]).map(([x]) => x); };
      const now = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const filt = `${S.where} · ${S.fTxt}${q ? ` · pencarian "${q}"` : ''}`;
      // sheet 1: summary penyulang (sama dengan tabel)
      const head = ['No', 'Penyulang', 'ULP', 'UID'];
      upto.forEach((m) => head.push(`${BS[m - 1]} (kali)`, `${BS[m - 1]} kelas`));
      head.push(`Rekap ${bbTxt} permanen`, `Rekap ${bbTxt} sesaat`, `Rekap ${bbTxt} total`, 'Kelas');
      const sum = [[`Health Index Penyulang · ${filt}`], [`Kronis ≥ 6 kali · Sakit 2–5 kali · Sehat 1 kali (permanen + sesaat per bulan). Diunduh ${now} WIB.`], [], head];
      rows.forEach((g, i) => {
        const r = [i + 1, g.peny, ulpOf(g).join(', '), uname(g.u)];
        upto.forEach((m) => { const o = g.mo[m]; const n = o ? o[0] + o[1] : 0; const nd = !IX.ada.has(m + '|' + g.u); r.push(nd ? '' : n, n ? kname(katOf(n)) : nd ? 'Belum ada data' : 'Tanpa gangguan'); });
        const bb = g.bb; const nb = bb ? bb[0] + bb[1] : 0;
        if (hpOn) r.push(bb ? bb[0] : 0, bb ? bb[1] : 0, nb, nb ? kname(katOf(nb)) : 'Tanpa gangguan'); else r.push('', '', '', '');
        sum.push(r);
      });
      // sheet 2: detail per bulan (permanen / sesaat)
      const det = [['UID', 'ULP', 'Penyulang', 'Bulan', 'Permanen', 'Sesaat', 'Total', 'Kelas']];
      rows.forEach((g) => {
        const ul = ulpOf(g).join(', ');
        upto.forEach((m) => { const o = g.mo[m]; if (!o || !(o[0] + o[1])) return; det.push([uname(g.u), ul, g.peny, `${BLN[m - 1]} 2026`, o[0], o[1], o[0] + o[1], kname(katOf(o[0] + o[1]))]); });
        if (hpOn && g.bb && g.bb[0] + g.bb[1]) det.push([uname(g.u), ul, g.peny, `Rekap ${bbTxt}`, g.bb[0], g.bb[1], g.bb[0] + g.bb[1], kname(katOf(g.bb[0] + g.bb[1]))]);
      });
      const wb = X.utils.book_new();
      const ws1 = X.utils.aoa_to_sheet(sum); ws1['!cols'] = head.map((h, i) => ({ wch: i === 0 ? 5 : i === 1 ? 26 : i === 2 ? 22 : i === 3 ? 16 : Math.max(9, String(h).length + 1) }));
      ws1['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + rows.length, c: head.length - 1 } }) }; ws1['!freeze'] = { xSplit: 2, ySplit: 4 };
      const ws2 = X.utils.aoa_to_sheet(det); ws2['!cols'] = [16, 22, 26, 22, 10, 10, 10, 10].map((w) => ({ wch: w }));
      X.utils.book_append_sheet(wb, ws1, 'Summary Penyulang'); X.utils.book_append_sheet(wb, ws2, 'Detail per Bulan');
      const TR = computeTrn();
      if (TR) {
        const tm = TR.ms; const per = `${BLN[tm[0] - 1]}–${BLN[tm[2] - 1]} 2026`;
        const fmtTop = (l) => !l.length ? 'Nihil' : l.slice(0, TRN_N).map((r, i) => `${i + 1}. ${r.peny} (${r.ulp}) ${r.v.join(' → ')}`).join('\n');
        const t3 = [[`Trend penyulang per UID · 3 bulan terakhir (${per}) · ${S.fTxt}`], [`Naik bila ${BS[tm[0] - 1]} < ${BS[tm[1] - 1]} < ${BS[tm[2] - 1]}, turun bila ${BS[tm[0] - 1]} > ${BS[tm[1] - 1]} > ${BS[tm[2] - 1]} (berturut-turut); naik-turun atau sama tidak dihitung. Angka top 3 = ${tm.map((m) => BS[m - 1]).join(' → ')}.`], [],
          ['No.', 'UID', 'Jumlah Penyulang Trend Naik (3 bulan terakhir)', 'Jumlah Penyulang Trend Turun', 'Top 3 Penyulang Trend Naik', 'Top 3 Penyulang Trend Turun']];
        (S.uid ? [S.uid] : UORD).forEach((u, i) => { const o = TR.out[u]; t3.push(o.lengkap ? [i + 1, ULABEL[u], o.naik.length, o.turun.length, fmtTop(o.naik), fmtTop(o.turun)] : [i + 1, ULABEL[u], '', '', 'Data belum lengkap', '']); });
        if (!S.uid) t3.push(['', 'Total Sumkal', TR.all.naik.length, TR.all.turun.length, fmtTop(TR.all.naik.map((r) => ({ ...r, ulp: ULABEL[r.u] + ' · ' + r.ulp }))), fmtTop(TR.all.turun.map((r) => ({ ...r, ulp: ULABEL[r.u] + ' · ' + r.ulp })))]);
        const ws3 = X.utils.aoa_to_sheet(t3); ws3['!cols'] = [6, 18, 16, 16, 60, 60].map((w) => ({ wch: w }));
        X.utils.book_append_sheet(wb, ws3, 'Trend 3 Bulan');
        const d3 = [['UID', 'Trend', 'Peringkat dalam UID', 'Penyulang', 'ULP', ...tm.map((m) => BLN[m - 1]), `Selisih ${BS[tm[2] - 1]} − ${BS[tm[0] - 1]}`]];
        (S.uid ? [S.uid] : UORD).forEach((u) => { const o = TR.out[u]; if (!o.lengkap) return; [['naik', 'Naik'], ['turun', 'Turun']].forEach(([d, lab]) => o[d].forEach((r, i) => d3.push([ULABEL[u], lab, i + 1, r.peny, r.ulp, ...r.v, r.d]))); });
        const ws4 = X.utils.aoa_to_sheet(d3); ws4['!cols'] = [16, 8, 10, 26, 20, 10, 10, 10, 12].map((w) => ({ wch: w })); ws4['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: d3.length - 1, c: d3[0].length - 1 } }) };
        X.utils.book_append_sheet(wb, ws4, 'Trend 3 Bulan Detail');
      }
      const data = X.write(wb, { type: 'array', bookType: 'xlsx' });
      const filename = `Health_Index_Penyulang_Summary_${ctx.name.replace(/[^A-Za-z0-9]+/g, '_')}.xlsx`;
      const ok = await saveFile(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
      msg(ok ? `${fmt(rows.length)} penyulang diunduh.` : '');
    } catch (e) { msg('Excel gagal dibuat: ' + ((e && e.message) || e)); }
    btn.disabled = false;
  });
  // ---------- Top 3 penyulang kronis per UID, bulan berjalan (laporan harian, sheet Detil Kode), semua UID dalam satu tabel ----------
  function renderTop() {
    if (!S || !IX) return;
    const HP0 = harianPeny(); const lastM = IX.months[IX.months.length - 1];
    const HP = HP0 && HP0.tahun === 2026 && HP0.bulan > lastM ? HP0 : null;
    const tb = mk('tbody');
    const th = mk('thead'), hr = mk('tr'), hr2 = mk('tr', null, 'hi-sub2');
    // gangguan permanen dan sesaat per UID bulan berjalan, di kiri kolom UID
    { const e = mk('th', null, 'hi-uidh'); e.rowSpan = 2; e.append('UID', mk('small', HP ? `Kumulatif Jan–${BS[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}: P · S` : 'Kumulatif: P · S')); hr.append(e); }
    const grp = (t, cls, n) => { const e = mk('th', t, cls); e.colSpan = n; hr.append(e); };
    grp(HP ? `Top 3 penyulang kronis bulan ini · ${BLN[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}` : 'Top 3 penyulang kronis bulan ini', 'hi-gph hi-gp-top', 3);
    [['#', 'num hi-tp'], ['Penyulang', 'hi-tp'], ['ULP', 'hi-tp']].forEach(([h, c]) => hr2.append(mk('th', h, c)));
    grp(`Kumulatif Jan–${BS[lastM - 1]} 2026`, 'hi-gph hi-gp-cum', 3); grp(`${BLN[lastM - 1]} (bulan lalu)`, 'hi-gph hi-gp-prev', 3);
    grp(HP ? `Rekap bulan berjalan · ${BLN[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}` : 'Rekap bulan berjalan', 'hi-bbh', 4);
    [['P', 'num hi-cm first'], ['S', 'num hi-cm'], ['Total', 'num hi-cm'], ['P', 'num hi-pv first'], ['S', 'num hi-pv'], ['Total', 'num hi-pv'], ['P', 'num hi-bbc first'], ['S', 'num hi-bbc'], ['Total', 'num hi-bbc'], ['Kelas', 'hi-kh hi-bbc']].forEach(([h, c]) => hr2.append(mk('th', h, c)));
    th.append(hr, hr2);
    if (!HP) {
      $('hi-top-h').textContent = 'Top 3 penyulang kronis per UID · bulan berjalan' + S.sfx;
      $('hi-top-note').textContent = HP0 ? `Data laporan harian tersimpan adalah ${BLN[HP0.bulan - 1]} ${HP0.tahun}, bukan bulan berjalan. Unggah laporan harian (sheet Detil Kode) dengan tanggal realisasi bulan ini.` : 'Belum ada unggahan laporan harian dengan sheet Detil Kode.';
      $('hi-top').replaceChildren(th, tb); return;
    }
    const bb = `${BLN[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}`;
    $('hi-top-h').textContent = `Top 3 penyulang kronis per UID · ${bb} ${HP.tahun}${S.sfx}`;
    // ULP dan riwayat bulan lalu dari database Event Padam Penyulang (kode J distribusi, semua jenis padam)
    const ulpDb = new Map(), prev = new Map(), cum = new Map();
    IX.feeders.forEach((f) => {
      const k = f.u + '|' + nn(f.peny);
      if (f.ulp.size) { const o = ulpDb.get(k) || new Map(); f.ulp.forEach((n, x) => o.set(x, (o.get(x) || 0) + n)); ulpDb.set(k, o); }
      const add = (map, o, m) => { const v = map.get(k) || [0, 0]; const an = S.ev && f.an && f.an[m] ? f.an[m] : {}; Object.entries(o).forEach(([kk, ps]) => { if (kk.startsWith('DISTRIBUSI|')) { const a = an[kk] || [0, 0]; v[0] += Math.max(0, ps[0] - a[0]); v[1] += Math.max(0, ps[1] - a[1]); } }); if (v[0] + v[1]) map.set(k, v); };
      Object.entries(f.raw).forEach(([m, o]) => { if (+m <= lastM) add(cum, o, m); });
      if (f.raw[lastM]) add(prev, f.raw[lastM], lastM);
    });
    const G = new Map();
    const hpE = (p, sv, pA, sA) => (S.ev ? [Math.max(0, p - (pA || 0)), Math.max(0, sv - (sA || 0))] : [p, sv]);
    HP.rows.forEach(([u, ulp, peny, p0, sv0, pA, sA]) => { const [p, sv] = hpE(p0, sv0, pA, sA); const k = u + '|' + nn(peny); const g = G.get(k) || { u, peny, p: 0, s: 0, ulpH: new Map() }; g.p += p; g.s += sv; if (ulp) g.ulpH.set(ulp, (g.ulpH.get(ulp) || 0) + p + sv); G.set(k, g); });
    // kumulatif per UID = database Event Padam Penyulang (kode J, Distribusi, Jan s.d. bulan lalu) + laporan harian sheet Detil Kode (bulan berjalan)
    const uTot = {};
    const GPS = SSD.data('gangguan_ps');
    if (GPS.status === 'ok') GPS.data.forEach((r) => { if (r.KODE !== 'J' || r.BIDANG !== 'DISTRIBUSI' || +r.BULAN_NO > lastM || (r.PS !== 'Permanen' && r.PS !== 'Sesaat')) return; const o = uTot[r.UNIT] || (uTot[r.UNIT] = [0, 0]); o[r.PS === 'Permanen' ? 0 : 1] += Number(r.JUMLAH); });
    if (S.ev) { const GAd = SSD.data('gangguan_anomali'); if (GAd.status === 'ok') GAd.data.forEach((r) => { if (r.KODE !== 'J' || r.BIDANG !== 'DISTRIBUSI' || +r.BULAN_NO > lastM || (r.PS !== 'Permanen' && r.PS !== 'Sesaat')) return; const o = uTot[r.UNIT] || (uTot[r.UNIT] = [0, 0]); o[r.PS === 'Permanen' ? 0 : 1] -= Number(r.JUMLAH); }); }
    HP.rows.forEach(([u, , , p0, sv0, pA, sA]) => { const [p, sv] = hpE(p0, sv0, pA, sA); const o = uTot[u] || (uTot[u] = [0, 0]); o[0] += p; o[1] += sv; });
    const mode = (m) => [...m].sort((a, b) => b[1] - a[1])[0][0];
    const isKr = ([, g]) => g.p + g.s >= 6;
    const byKr = (a, b) => (b[1].p + b[1].s) - (a[1].p + a[1].s) || b[1].p - a[1].p || a[1].peny.localeCompare(b[1].peny);
    // satu baris penyulang (kolom setelah UID)
    const peRow = (tr, k, g, i, showUid) => {
      const fromDb = ulpDb.has(k); const ul = fromDb ? mode(ulpDb.get(k)) : g.ulpH.size ? mode(g.ulpH) : '–';
      const n = g.p + g.s; const kb = katOf(n); const pill = mk('span', KBY[kb].nm, 'hi-pill'); pill.style.background = KBY[kb].c; pill.style.color = KBY[kb].fg;
      const kc = mk('td', null, 'hi-kc hi-bbc'); kc.append(pill);
      const pv = prev.get(k) || [0, 0], cv = cum.get(k) || [0, 0];
      // total bulan lalu sebagai kotak warna kelas bulan itu
      const pt = pv[0] + pv[1]; const pk = pt ? katOf(pt) : null; const pc0 = mk('td', null, 'hi-mc hi-pv'); const c = mk('span', fmt(pt), 'hi-cell' + (pk ? '' : ' z')); if (pk) { c.style.background = KBY[pk].c; c.style.color = KBY[pk].fg; } c.title = `${BLN[lastM - 1]}: ${pt ? KBY[pk].nm.toLowerCase() : 'tanpa gangguan'}`; pc0.append(c);
      const num = (v, cls) => mk('td', fmt(v), 'num ' + cls + (v ? '' : ' gx-zero'));
      const nm = mk('td', null, 'hi-nm'); nm.append(g.peny); if (showUid) nm.append(mk('small', ULABEL[g.u], 'hi-nmu'));
      tr.append(mk('td', String(i + 1), 'num hi-rank'), nm, mk('td', ul, 'hi-u3' + (fromDb ? '' : ' hi-ulph')),
        num(cv[0], 'hi-cm first'), num(cv[1], 'hi-cm'), mk('td', fmt(cv[0] + cv[1]), 'num hi-cm hi-cmt' + (cv[0] + cv[1] ? '' : ' gx-zero')),
        num(pv[0], 'hi-pv first'), num(pv[1], 'hi-pv'), pc0,
        num(g.p, 'hi-bbc first'), num(g.s, 'hi-bbc'), mk('td', fmt(n), 'num hi-bbt hi-bbc'), kc);
    };
    // sel UID: nama + kumulatif permanen / sesaat
    const uidCell = (tr, show, name, ps0) => { const td = mk('td', null, 'hi-tu hi-uidcell'); if (show) { td.append(mk('b', name)); const ps = mk('span', null, 'hi-uidps'); ps.append(mk('em', 'P'), fmt(ps0[0]), mk('em', 'S'), fmt(ps0[1])); td.append(ps); } tr.append(td); };
    const group = (name, ps0, top, cls, showUid, on) => {
      if (!top.length) { const tr = mk('tr', null, 'hi-tfirst ' + cls); uidCell(tr, true, name, ps0); const td = mk('td', null, 'hi-nihil'); td.colSpan = 13; td.append(mk('b', 'Nihil'), ` · belum ada penyulang kronis pada ${bb}.`); tr.append(td); tb.append(tr); return; }
      top.forEach(([k, g], i) => { const tr = mk('tr', null, [(i === 0 ? 'hi-tfirst' : ''), cls, on ? 'on' : ''].filter(Boolean).join(' ')); uidCell(tr, i === 0, name, ps0); peRow(tr, k, g, i, showUid); tb.append(tr); });
    };
    // per UID: hanya penyulang kronis bulan berjalan (permanen + sesaat >= 6 kali)
    UORD.forEach((u) => group(ULABEL[u], uTot[u] || [0, 0], [...G].filter(([, g]) => g.u === u).filter(isKr).sort(byKr).slice(0, 3), '', false, S.uid === u));
    // Total Sumkal: 3 penyulang kronis tertinggi dari seluruh UID
    const t = Object.values(uTot).reduce((a, o) => [a[0] + o[0], a[1] + o[1]], [0, 0]);
    group('Total Sumkal', t, [...G].filter(isKr).sort(byKr).slice(0, 3), 'hi-tot', true, false);
    $('hi-top').replaceChildren(th, tb);
    $('hi-top-note').textContent = '';
  }
  // ---------- trend penyulang per UID: 3 bulan terakhir database (mis. Agustus, September, Oktober) ----------
  // Per penyulang (UID + nama) jumlah gangguan permanen + sesaat per bulan, mengikuti filter bidang dan jenis padam.
  // Trend berurutan: naik bila bulan ke-1 < bulan ke-2 < bulan ke-3, turun bila bulan ke-1 > bulan ke-2 > bulan ke-3;
  // selain itu (naik-turun / sama) tidak dihitung.
  // Penyulang tanpa gangguan di ketiga bulan tidak dihitung; UID yang datanya belum lengkap 3 bulan ditandai.
  const TRN_N = 3;
  function computeTrn() {
    if (!S || !IX) return null;
    const ms = IX.months.slice(-3); if (ms.length < 3) return null;
    const G = new Map();
    S.scoped.forEach((f) => {
      if (f.inj) return; const k = f.u + '|' + nn(f.peny);
      let g = G.get(k); if (!g) { g = { u: f.u, peny: f.peny, v: [0, 0, 0], ulp: new Map() }; G.set(k, g); }
      f.ulp.forEach((n, x) => g.ulp.set(x, (g.ulp.get(x) || 0) + n));
      ms.forEach((m, i) => { const o = f.mo[m]; if (o) g.v[i] += o[0] + o[1]; });
    });
    const out = {}; UORD.forEach((u) => { out[u] = { naik: [], turun: [], stabil: 0, lengkap: ms.every((m) => IX.ada.has(m + '|' + u)) }; });
    G.forEach((g) => {
      const o = out[g.u]; if (!o || !o.lengkap) return; const [a, b, c] = g.v; if (a + b + c === 0) return;
      const r = { u: g.u, peny: g.peny, ulp: g.ulp.size ? [...g.ulp].sort((p, q) => q[1] - p[1])[0][0] : '–', v: g.v, d: c - a, slope: (c - a) / 2 };
      if (a < b && b < c) o.naik.push(r); else if (a > b && b > c) o.turun.push(r); else o.stabil++;
    });
    const byN = (p, q) => q.d - p.d || q.v[2] - p.v[2] || p.peny.localeCompare(q.peny);
    const byT = (p, q) => p.d - q.d || p.v[2] - q.v[2] || p.peny.localeCompare(q.peny);
    Object.values(out).forEach((o) => { o.naik.sort(byN); o.turun.sort(byT); });
    const all = { naik: [].concat(...Object.values(out).map((o) => o.naik)).sort(byN), turun: [].concat(...Object.values(out).map((o) => o.turun)).sort(byT) };
    return { out, ms, all };
  }
  function topList(list, d, ms, showUid) {
    const box = mk('ol', null, 'hi-trn-top ' + d);
    if (!list.length) { box.append(mk('li', 'Nihil', 'hi-trn-nil')); return box; }
    list.slice(0, TRN_N).forEach((r) => {
      const li = mk('li'); const nm = mk('b', r.peny); li.append(nm);
      li.append(mk('span', (showUid ? ULABEL[r.u] + ' · ' : '') + r.ulp, 'hi-trn-ulp'));
      const seq = mk('span', null, 'hi-trn-seq'); r.v.forEach((n, i) => { if (i) seq.append(mk('i', '→')); const k = n ? katOf(n) : null; const c = mk('span', fmt(n), 'hi-cell' + (k ? '' : ' z')); if (k) { c.style.background = KBY[k].c; c.style.color = KBY[k].fg; } c.title = `${BLN[ms[i] - 1]}: ${fmt(n)} kali`; seq.append(c); });
      li.append(seq); box.append(li);
    });
    return box;
  }
  function renderTrn() {
    const R = computeTrn(); if (!R) { $('hi-trn').replaceChildren(); return; }
    const { out, ms, all } = R; const per = `${BLN[ms[0] - 1]}–${BLN[ms[2] - 1]} 2026`; const ps = ms.map((m) => BS[m - 1]).join(' → ');
    $('hi-trn-h').textContent = `Trend penyulang per UID · 3 bulan terakhir (${per})${S.sfx}`;
    $('hi-trn-note').textContent = `${S.fTxt[0].toUpperCase() + S.fTxt.slice(1)}, permanen + sesaat per bulan (${ps}). Trend naik bila gangguan naik berturut-turut (${BS[ms[0] - 1]} < ${BS[ms[1] - 1]} < ${BS[ms[2] - 1]}), turun bila turun berturut-turut (${BS[ms[0] - 1]} > ${BS[ms[1] - 1]} > ${BS[ms[2] - 1]}); penyulang yang naik-turun, sama, atau tanpa gangguan di ketiga bulan tidak dihitung. Top 3 diurutkan dari selisih ${BS[ms[2] - 1]} − ${BS[ms[0] - 1]} terbesar; Nihil bila tidak ada yang memenuhi.`;
    const th = mk('thead'), hr = mk('tr');
    [['No.', 'num hi-trn-no'], ['UID', ''], ['Jumlah Penyulang Trend Naik (3 bulan terakhir)', 'num hi-trn-cn'], ['Jumlah Penyulang Trend Turun', 'num hi-trn-cn'], ['Top 3 Penyulang Trend Naik', 'hi-trn-th naik'], ['Top 3 Penyulang Trend Turun', 'hi-trn-th turun']].forEach(([h, c]) => hr.append(mk('th', h, c)));
    th.append(hr);
    const tb = mk('tbody'); const uids = S.uid ? [S.uid] : UORD;
    const cnt = (n, d) => { const td = mk('td', null, 'num hi-trn-c'); td.append(mk('span', fmt(n), 'hi-trn-pill ' + d)); return td; };
    uids.forEach((u, i) => {
      const o = out[u]; const tr = mk('tr');
      const uc = mk('td', null, 'hi-trn-u'); uc.append(mk('b', ULABEL[u])); if (o.stabil) uc.append(mk('small', `${fmt(o.stabil)} fluktuatif/stabil`, 'hi-nmu'));
      tr.append(mk('td', String(i + 1), 'num hi-rank'), uc);
      if (!o.lengkap) { const td = mk('td', `Data penyulang ${per} belum lengkap untuk UID ini.`, 'hi-trn-nil'); td.colSpan = 4; tr.append(td); tb.append(tr); return; }
      const tn = mk('td'), tt = mk('td'); tn.append(topList(o.naik, 'naik', ms, false)); tt.append(topList(o.turun, 'turun', ms, false));
      tr.append(cnt(o.naik.length, 'naik'), cnt(o.turun.length, 'turun'), tn, tt); tb.append(tr);
    });
    if (!S.uid) {
      const tr = mk('tr', null, 'hi-tot'); const st = UORD.reduce((a, u) => a + out[u].stabil, 0);
      const uc = mk('td', null, 'hi-trn-u'); uc.append(mk('b', 'Total Sumkal')); if (st) uc.append(mk('small', `${fmt(st)} fluktuatif/stabil`, 'hi-nmu'));
      const tn = mk('td'), tt = mk('td'); tn.append(topList(all.naik, 'naik', ms, true)); tt.append(topList(all.turun, 'turun', ms, true));
      tr.append(mk('td', ''), uc, cnt(all.naik.length, 'naik'), cnt(all.turun.length, 'turun'), tn, tt); tb.append(tr);
    }
    $('hi-trn').replaceChildren(th, tb);
  }
  // ---------- rekap event permanen dan sesaat per UID: Jan s.d. bulan terpilih (database Event Padam Penyulang) + bulan berjalan (laporan harian) ----------
  function renderPS() {
    if (!S || !IX) return;
    const { bm, uid, months, bidang } = S;
    const GPS = SSD.data('gangguan_ps'); if (GPS.status !== 'ok') return;
    const upto = months.filter((m) => m <= bm);
    const v = {};
    GPS.data.forEach((r) => {
      if (r.KODE !== 'J' || (bidang && r.BIDANG !== bidang) || (r.PS !== 'Permanen' && r.PS !== 'Sesaat')) return;
      const k = r.UNIT + '|' + (r.PS === 'Permanen' ? 0 : 1) + '|' + (+r.BULAN_NO); v[k] = (v[k] || 0) + Number(r.JUMLAH);
    });
    // event anomali per UID (gangguan_anomali), dipakai untuk perbandingan dengan dan tanpa anomali di tab Evaluasi Anomali Gangguan
    const va = {}; const cmp = S.ov === 'event';
    if (S.isA) { const GAd = SSD.data('gangguan_anomali'); if (GAd.status === 'ok') GAd.data.forEach((r) => {
      if (r.KODE !== 'J' || (bidang && r.BIDANG !== bidang) || (r.PS !== 'Permanen' && r.PS !== 'Sesaat')) return;
      const k = r.UNIT + '|' + (r.PS === 'Permanen' ? 0 : 1) + '|' + (+r.BULAN_NO); va[k] = (va[k] || 0) + Number(r.JUMLAH);
    }); }
    if (S.ev && !cmp) Object.keys(va).forEach((k) => { v[k] = (v[k] || 0) - va[k]; });
    const HP0 = harianPeny(); const lastM = months[months.length - 1];
    const HP = HP0 && HP0.tahun === 2026 && HP0.bulan > lastM && bm >= lastM && (!bidang || bidang === 'DISTRIBUSI') ? HP0 : null;
    const hb = {}, hbA = {}; if (HP) HP.rows.forEach(([u, , , p, sv, pA, sA]) => { const o = hb[u] || (hb[u] = [0, 0]); const oa = hbA[u] || (hbA[u] = [0, 0]); oa[0] += pA || 0; oa[1] += sA || 0; if (S.ev && !cmp) { p = Math.max(0, p - (pA || 0)); sv = Math.max(0, sv - (sA || 0)); } o[0] += p; o[1] += sv; });
    const bbTxt = HP ? `${BS[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}` : '';
    $('hi-unit-h').textContent = `Rekap event permanen dan sesaat · ${uid ? ULABEL[uid] : 'Sumkal'} · Jan–${BS[Math.min(bm, lastM) - 1]}${HP ? ' + ' + bbTxt : ''} 2026`;
    const get = (u, i, m) => (u ? v[u + '|' + i + '|' + m] || 0 : UORD.reduce((a, x) => a + (v[x + '|' + i + '|' + m] || 0), 0));
    const getB = (u, i) => (u ? (hb[u] || [0, 0])[i] : UORD.reduce((a, x) => a + (hb[x] || [0, 0])[i], 0));
    const getA = (u, i, m) => (u ? va[u + '|' + i + '|' + m] || 0 : UORD.reduce((a, x) => a + (va[x + '|' + i + '|' + m] || 0), 0));
    const getBA = (u, i) => (u ? (hbA[u] || [0, 0])[i] : UORD.reduce((a, x) => a + (hbA[x] || [0, 0])[i], 0));
    // grafik batang permanen dan sesaat per bulan untuk UID terpilih (atau Sumkal)
    {
      // perbandingan: batang pucat = dengan event anomali (semua event), batang penuh = tanpa event anomali (event normal)
      const row = (m, lab, P0, S0, PA, SA, run) => ({ m, lab, run, P: cmp ? Math.max(0, P0 - PA) : P0, S: cmp ? Math.max(0, S0 - SA) : S0, PW: P0, SW: S0 });
      const ser = upto.map((m) => row(m, BS[m - 1], get(uid, 0, m), get(uid, 1, m), getA(uid, 0, m), getA(uid, 1, m)));
      if (HP) ser.push(row(HP.bulan, bbTxt, getB(uid, 0), getB(uid, 1), getBA(uid, 0), getBA(uid, 1), true));
      const BARS = cmp ? [['PW', 'Permanen · dengan anomali', SSC[4], 0.4], ['P', 'Permanen · tanpa anomali', SSC[4], 1], ['SW', 'Sesaat · dengan anomali', SSC[6], 0.4], ['S', 'Sesaat · tanpa anomali', SSC[6], 1]] : [['P', 'Permanen', SSC[4], 1], ['S', 'Sesaat', SSC[6], 1]];
      $('hi-ps-sel').replaceChildren('Unit dipilih: ', mk('b', uid ? ULABEL[uid] : 'Sumkal'), ` · batang: event gangguan kode J${bidang ? ' ' + BNAME[bidang].toLowerCase() : ''} permanen dan sesaat` + (cmp ? ', dengan event anomali (pucat) dan tanpa event anomali (penuh)' : '') + (HP ? ` · ${bbTxt}: laporan harian (data berjalan${cmp ? '' : ', batang pucat'})` : ''));
      $('hi-ps-legend').replaceChildren(...BARS.map(([, n, c, o]) => { const sp = mk('span'); const i = mk('i', null, 'ss-sw'); i.style.background = c; i.style.opacity = o; sp.append(i, n); return sp; }));
      const chart = $('hi-ps-chart'); chart.classList.remove('dash-skeleton'); chart.replaceChildren();
      const W = Math.max(300, chart.clientWidth || 900), H = 340, mg = { t: 26, r: 8, b: 28, l: 40 };
      const svg = d3.select(chart).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Event permanen dan sesaat per bulan, ' + (uid ? ULABEL[uid] : 'Sumkal'));
      const y = d3.scaleLinear([0, (d3.max(ser, (d) => Math.max(d.PW, d.SW, d.P, d.S)) || 1) * 1.12], [H - mg.b, mg.t]).nice();
      const yt = y.ticks(5);
      const probe = svg.append('text').style('font-size', 'var(--cds-font-size-caption)').text(fmt(yt[yt.length - 1])); mg.l = Math.ceil(probe.node().getComputedTextLength()) + 12; probe.remove();
      const x = d3.scaleBand(ser.map((d) => d.lab), [mg.l, W - mg.r]).padding(0.2);
      const x1 = d3.scaleBand(BARS.map((b) => b[0]), [0, x.bandwidth()]).padding(0.08);
      svg.append('g').selectAll('line').data(yt).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--cds-chart-grid)');
      svg.append('g').selectAll('text').data(yt).join('text').attr('x', mg.l - 8).attr('y', y).attr('dy', '0.32em').attr('text-anchor', 'end').attr('fill', 'var(--color-fg-muted)').style('font-size', 'var(--cds-font-size-caption)').text(fmt);
      svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)');
      svg.append('g').selectAll('text').data(ser).join('text').attr('x', (d) => x(d.lab) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').attr('fill', 'var(--color-fg-muted)').style('font-size', 'var(--cds-font-size-caption)').text((d) => d.lab);
      const bw = Math.min(x1.bandwidth(), 28), off = (x1.bandwidth() - bw) / 2;
      BARS.forEach(([key, nm, c, op]) => {
        svg.append('g').selectAll('rect').data(ser).join('rect').attr('x', (d) => x(d.lab) + x1(key) + off).attr('width', bw).attr('y', (d) => y(d[key])).attr('height', (d) => Math.max(0, y(0) - y(d[key]))).attr('rx', 3).attr('fill', c).attr('opacity', (d) => (d.run && !cmp ? 0.5 : op))
          .append('title').text((d) => `${d.lab}: ${fmt(d[key])} event ${nm.toLowerCase()}`);
        if (bw >= 18 && !cmp) svg.append('g').selectAll('text').data(ser.filter((d) => d[key] > 0)).join('text').attr('x', (d) => x(d.lab) + x1(key) + x1.bandwidth() / 2).attr('y', (d) => y(d[key]) - 5).attr('text-anchor', 'middle').attr('fill', 'var(--color-fg-muted)').style('font-size', '10px').text((d) => fmt(d[key]));
      });
    }
    // tabel perbandingan per bulan (hanya Overview event anomali)
    $('hi-ps-tblw').hidden = !cmp;
    if (cmp) {
      const sr = upto.map((m) => [BS[m - 1], get(uid, 0, m), get(uid, 1, m), getA(uid, 0, m), getA(uid, 1, m)]);
      if (HP) sr.push([bbTxt, getB(uid, 0), getB(uid, 1), getBA(uid, 0), getBA(uid, 1)]);
      const th = mk('thead'); const hr = mk('tr'); hr.append(mk('th', 'Event'), ...sr.map((r) => mk('th', r[0], 'num')), mk('th', 'Total', 'num')); th.append(hr);
      const tb = mk('tbody');
      [['Permanen · dengan anomali', (r) => r[1]], ['Permanen · tanpa anomali', (r) => Math.max(0, r[1] - r[3])], ['Sesaat · dengan anomali', (r) => r[2]], ['Sesaat · tanpa anomali', (r) => Math.max(0, r[2] - r[4])], ['Event anomali (permanen + sesaat)', (r) => r[3] + r[4], 'a']].forEach(([nm, f, a]) => {
        const tr = mk('tr', null, a ? '' : nm.includes('tanpa') ? 'hi-ps-n' : ''); const td = mk('td', null, 'hi-tu'); td.append(mk('b', nm)); tr.append(td);
        let t = 0; sr.forEach((r) => { const v = f(r); t += v; tr.append(mk('td', fmt(v), 'num' + (a ? ' hi-anom-a' + (v ? '' : ' gx-zero') : ''))); });
        tr.append(mk('td', fmt(t), 'num hi-cum' + (a ? ' hi-anom-a' : ''))); tb.append(tr);
      });
      $('hi-ps-tbl').replaceChildren(th, tb);
    }
    $('hi-unit-note').textContent = `Event gangguan diambil dari kode J ${bidang ? 'bidang ' + BNAME[bidang] : 'seluruh bidang'} untuk seluruh jenis padam${cmp ? '; batang pucat memuat seluruh event (dengan event anomali), batang penuh hanya event normal (tanpa event anomali)' : S.ev ? ', tanpa event anomali' : ''}. Pilih UID di atas untuk melihat UID tertentu.`;
  }
  // ---------- Evaluasi Anomali: event anomali dan event normal per UID (bulan terpilih dan kumulatif Jan s.d. bulan terpilih) ----------
  function anomStats(bm, months, bidang) {
    const lastM = months[months.length - 1]; const mx = Math.min(bm, lastM);
    const GPS = SSD.data('gangguan_ps'), GAd = SSD.data('gangguan_anomali');
    const T = {}, A = {}; const ok = (r) => r.KODE === 'J' && (!bidang || r.BIDANG === bidang) && (r.PS === 'Permanen' || r.PS === 'Sesaat') && +r.BULAN_NO <= mx;
    const put = (o, r) => { const m = +r.BULAN_NO; const x = o[r.UNIT] || (o[r.UNIT] = {}); x[m] = (x[m] || 0) + Number(r.JUMLAH); };
    const JB = {}, JC = {}; const putJ = (o, u, j, n) => { const x = o[u] || (o[u] = {}); x[j] = (x[j] || 0) + n; };
    if (GPS.status === 'ok') GPS.data.forEach((r) => { if (ok(r)) put(T, r); });
    if (GAd.status === 'ok') GAd.data.forEach((r) => { if (!ok(r)) return; put(A, r); const j = r.JENIS_ANOM || 'lain'; putJ(JC, r.UNIT, j, Number(r.JUMLAH)); if (+r.BULAN_NO === mx) putJ(JB, r.UNIT, j, Number(r.JUMLAH)); });
    const sumM = (o, u, f) => Object.entries(o[u] || {}).reduce((a, [m, n]) => a + (f(+m) ? n : 0), 0);
    const HP0 = harianPeny(); const HP = HP0 && HP0.tahun === 2026 && HP0.bulan > lastM && bm === HP0.bulan && (!bidang || bidang === 'DISTRIBUSI') ? HP0 : null;
    const hb = {}; if (HP) HP.rows.forEach(([u, , , p, sv, pA, sA]) => { const o = hb[u] || (hb[u] = [0, 0]); o[0] += p + sv; o[1] += (pA || 0) + (sA || 0); });
    // bulan berjalan: jenis anomali dari laporan harian (anomJenis); unggahan lama tanpa rincian dihitung sebagai lainnya
    if (HP) { Object.keys(JB).forEach((u) => delete JB[u]); UORD.forEach((u) => { const aj = (HP.anomJenis || {})[u] || {}; let s = 0; Object.entries(aj).forEach(([j, n]) => { putJ(JB, u, j, n); putJ(JC, u, j, n); s += n; }); const rest = (hb[u] || [0, 0])[1] - s; if (rest > 0) { putJ(JB, u, 'lain', rest); putJ(JC, u, 'lain', rest); } }); }
    const selLab = HP ? `${BS[HP.bulan - 1]} s.d. ${+HP.sampai.slice(8)}` : BLN[mx - 1];
    const rows = {};
    UORD.forEach((u) => {
      let s0, a0; if (HP) { s0 = (hb[u] || [0, 0])[0]; a0 = (hb[u] || [0, 0])[1]; } else { s0 = sumM(T, u, (m) => m === mx); a0 = sumM(A, u, (m) => m === mx); }
      rows[u] = [s0, a0, sumM(T, u, () => true) + (HP ? s0 : 0), sumM(A, u, () => true) + (HP ? a0 : 0)];
    });
    return { rows, JB, JC, HP, mx, selLab, selYr: selLab + (HP ? '' : ' 2026'), cumLab: `Jan–${HP ? selLab : BS[mx - 1]}` };
  }
  // grafik di ringkasan atas: jenis event anomali per UID (dikelompokkan dari isi kolom Penyebab Padam), bulan terpilih atau kumulatif
  const JCOL = { tiket: '#7B4FB8', scada: '#1F6FB2', manuver: '#E08A1E', input: '#2E8B57', invalid: '#8A6A43', investigasi: '#C2477E', nihil: '#B3261E', lain: '#A2AAB4' };
  const JSHORT = { tiket: 'Tiket / kode P ganda', scada: 'SCADA / notif palsu', manuver: 'Manuver jaringan', input: 'Input ULP', invalid: 'Data invalid', investigasi: 'Investigasi', nihil: 'Tidak ada padam', lain: 'Lainnya' };
  function renderAnChart(A, uid, kum) {
    const K = window.SSAnomali; const JL = K && K.JENIS ? K.JENIS : [{ id: 'lain', nm: 'Anomali' }];
    const per = kum ? A.cumLab + ' 2026' : A.selYr; const J = kum ? A.JC : A.JB;
    renderChips('hi-f-anper', [['', A.selLab], ['kum', 'Kumulatif ' + A.cumLab]], kum ? 'kum' : '', 'an_per');
    $('hi-anchart-t').textContent = `Jenis event anomali per UID · ${per}`;
    $('hi-anchart-s').textContent = 'Jumlah event anomali per kategori (dari isi kolom Penyebab Padam). Arahkan kursor ke nama UID untuk melihat tipe gangguan yang dikategorikan anomali; klik baris untuk memfilter.';
    $('hi-anleg').replaceChildren();
    const v = (u, id) => (J[u] || {})[id] || 0;
    const tot = (u) => JL.reduce((a, x) => a + v(u, x.id), 0);
    const used = JL.filter((x) => UORD.some((u) => v(u, x.id)));
    const all = UORD.reduce((a, u) => a + tot(u), 0);
    const cmax = {}; used.forEach((x) => { cmax[x.id] = Math.max(1, ...UORD.map((u) => v(u, x.id))); });
    const tbl = mk('table', null, 'hi-antbl');
    const th = mk('thead'); const hr = mk('tr'); hr.append(mk('th', 'UID'));
    used.forEach((x) => { const c = mk('th', null, 'n'); const d = mk('i'); d.style.background = JCOL[x.id] || '#999'; c.append(d, JSHORT[x.id] || x.nm); c.title = x.nm; hr.append(c); });
    hr.append(mk('th', 'Jumlah', 'n'), mk('th', '% event', 'n')); th.append(hr);
    const pop = $('hi-anpop');
    const hide = () => { pop.hidden = true; };
    const show = (u, cell) => {
      const t = tot(u), ev = kum ? A.rows[u][2] : A.rows[u][0];
      const parts = used.map((x) => [x, v(u, x.id)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
      const hd = mk('div', null, 'hi-anpop-h'); hd.append(mk('b', ULABEL[u]), mk('span', `${per} · ${fmt(t)} event anomali dari ${fmt(ev)} event (${pc(ev ? t / ev : 0)})`));
      const ls = mk('ul', null, 'hi-anpop-l');
      if (!parts.length) ls.append(mk('li', 'Tidak ada event anomali.', 'none'));
      parts.forEach(([x, n]) => { const li = mk('li'); const d = mk('i'); d.style.background = JCOL[x.id] || '#999'; const bar = mk('span', null, 'bar'); const f = mk('em'); f.style.width = (n / parts[0][1]) * 100 + '%'; f.style.background = JCOL[x.id] || '#999'; bar.append(f); li.append(d, mk('span', x.nm, 'nm'), mk('b', fmt(n)), mk('span', pc(n / t), 'pc'), bar); ls.append(li); });
      const rule = K && K.kata ? mk('p', `Dianggap anomali bila Penyebab Padam memuat: ${K.kata(u).map((k) => '"' + k + '"').join(', ')}.`, 'hi-anpop-r') : '';
      pop.replaceChildren(hd, ls, rule || '');
      pop.hidden = false;
      const box = $('hi-anchart').getBoundingClientRect(), r = cell.getBoundingClientRect();
      let top = r.bottom - box.top + 4; const ph = pop.offsetHeight;
      if (top + ph > box.height && r.top - box.top - ph - 4 > 0) top = r.top - box.top - ph - 4;
      pop.style.top = top + 'px'; pop.style.left = (r.left - box.left) + 'px';
    };
    const tb = mk('tbody');
    UORD.forEach((u) => {
      const t = tot(u); const ev = kum ? A.rows[u][2] : A.rows[u][0];
      const tr = mk('tr', null, uid ? (u === uid ? 'on' : 'dim') : '');
      tr.addEventListener('click', () => dash.setParams({ hi_uid: u === uid ? null : u }));
      const nm = mk('th', null, 'nm'); nm.scope = 'row';
      const btn = mk('button', ULABEL[u].replace('UID ', ''), 'hi-annm'); btn.type = 'button';
      btn.setAttribute('aria-label', `${ULABEL[u]}: ${fmt(t)} event anomali. Klik untuk memfilter.`);
      ['mouseenter', 'focus'].forEach((e) => btn.addEventListener(e, () => show(u, btn)));
      ['mouseleave', 'blur'].forEach((e) => btn.addEventListener(e, hide));
      nm.append(btn); tr.append(nm);
      used.forEach((x) => { const n = v(u, x.id); const td = mk('td', n ? fmt(n) : '–', 'n' + (n ? '' : ' z')); if (n) td.style.background = `color-mix(in srgb, ${JCOL[x.id] || '#999'} ${Math.round(8 + 30 * (n / cmax[x.id]))}%, transparent)`; td.title = `${ULABEL[u]} · ${x.nm}: ${fmt(n)} event`; tr.append(td); });
      tr.append(mk('td', fmt(t), 'n t'), mk('td', ev ? pc(t / ev) : '–', 'n p'));
      tb.append(tr);
    });
    const tf = mk('tfoot'); const fr = mk('tr'); fr.append(mk('th', 'Sumkal'));
    used.forEach((x) => fr.append(mk('td', fmt(UORD.reduce((a, u) => a + v(u, x.id), 0)), 'n')));
    const evAll = UORD.reduce((a, u) => a + (kum ? A.rows[u][2] : A.rows[u][0]), 0);
    fr.append(mk('td', fmt(all), 'n t'), mk('td', evAll ? pc(all / evAll) : '–', 'n p')); tf.append(fr);
    tbl.append(th, tb, tf);
    const wrap = mk('div', null, 'hi-antbl-w'); wrap.append(tbl);
    pop.hidden = true;
    $('hi-anchart-c').replaceChildren(wrap);
    const dom = used.map((x) => [x, UORD.reduce((a, u) => a + v(u, x.id), 0)]).sort((a, b) => b[1] - a[1])[0];
    const nt = $('hi-anchart-n'); nt.replaceChildren('Total Sumkal ', mk('b', `${fmt(all)} event anomali`), ` dari ${fmt(evAll)} event (${pc(evAll ? all / evAll : 0)})`);
    if (dom && all) nt.append(' · jenis terbanyak ', mk('b', dom[0].nm), ` (${fmt(dom[1])}, ${pc(dom[1] / all)})`);
    if (!kum && A.HP && !A.HP.anomJenis) nt.append(`. ${A.selLab}: laporan harian tersimpan belum memuat rincian Penyebab Padam.`);
  }
  // ---------- Overview event anomali: event anomali dan event normal per UID (bulan terpilih dan kumulatif Jan s.d. bulan terpilih) ----------
  function renderAnom() {
    if (!S || !IX || S.ov !== 'event') return;
    const { bm, uid, months, bidang } = S;
    const A = anomStats(bm, months, bidang); const { HP, mx, selLab } = A;
    $('hi-anom-h').textContent = `Event anomali dan event normal per UID · ${selLab} dan kumulatif ${A.cumLab} 2026`;
    const th = mk('thead'), h1 = mk('tr'), h2 = mk('tr');
    const c1 = (t, cls, rs, cs) => { const e = mk('th', t, cls); if (rs) e.rowSpan = rs; if (cs) e.colSpan = cs; h1.append(e); };
    c1('UID', '', 2); c1(selLab, 'hi-gph hi-gp-prev', 0, 4); c1(`Kumulatif ${A.cumLab}`, 'hi-gph hi-gp-cum', 0, 4);
    ['Total event', 'Anomali', 'Normal', '% anomali', 'Total event', 'Anomali', 'Normal', '% anomali'].forEach((t) => h2.append(mk('th', t, 'num')));
    th.append(h1, h2);
    const tb = mk('tbody'); const tot = [0, 0, 0, 0];
    const line = (name, v, cls) => { const tr = mk('tr', null, cls || ''); tr.append(mk('td', null, 'hi-tu')); tr.lastChild.append(mk('b', name));
      [[v[0], v[1]], [v[2], v[3]]].forEach(([t, a]) => { tr.append(mk('td', fmt(t), 'num'), mk('td', fmt(a), 'num hi-anom-a' + (a ? '' : ' gx-zero')), mk('td', fmt(t - a), 'num'), mk('td', t ? pc(a / t) : '–', 'num')); });
      tb.append(tr); };
    (uid ? [uid] : UORD).forEach((u) => {
      const v = A.rows[u]; v.forEach((x, i) => { tot[i] += x; }); line(ULABEL[u], v, S.uid === u ? 'on' : '');
    });
    if (!uid) line('Total Sumkal', tot, 'hi-tot');
    $('hi-anom').replaceChildren(th, tb);
    const tanpa = months.filter((m) => m <= mx && !IX.am.has(m)).map((m) => BLN[m - 1]);
    const K = window.SSAnomali; const aturan = K ? `Anomali = kolom Penyebab Padam memuat "ANOMALI" (semua UID kecuali S2JB); S2JB "${K.RULE.S2JB.join('", "')}"; Kalselteng "${K.RULE.KALSELTENG.join('", "')}"; Kaltimra "${K.RULE.KALTIMRA.join('", "')}".` : '';
    $('hi-anom-note').textContent = `Event gangguan kode J ${bidang ? 'bidang ' + BNAME[bidang] : 'seluruh bidang'}, permanen + sesaat. Event normal = total event dikurangi event anomali. ${aturan} Health index penyulang dengan atau tanpa event anomali ada di Overview penyulang sakit kronis.`
      + (tanpa.length ? ` ${tanpa.join(', ')}: data bulanan belum memuat kolom Penyebab Padam, jadi belum ada event anomali yang dikeluarkan.` : '')
      + (HP && !HP.anom ? ` ${selLab}: laporan harian tersimpan belum memuat kolom Penyebab Padam; unggah ulang laporan harian agar event anomali bulan berjalan ikut dikeluarkan.` : '');
  }
  document.addEventListener('ss-harian-saved', () => { try { render(); } catch (e) { console.error(e); } });

  SSD.onData(() => { try { render(); } catch (e) { console.error(e); } });

  // ---------- ringkasan untuk slide paparan (tab Design Paparan) ----------
  // Bulan laporan = bulan berjalan dari laporan harian (sheet Detil Kode) bila ada; selain itu bulan terakhir database Event Padam Penyulang.
  // Hitungan sama dengan tab ini pada filter bawaan (gangguan kode J bidang Distribusi, semua jenis padam).
  window.SSHealthIndex = {
    snap() {
      const B = SSD.data('peny_bulanan'), GU = SSD.data('gangguan_up3'), GPS = SSD.data('gangguan_ps');
      if (B.status !== 'ok' || GU.status !== 'ok' || GPS.status !== 'ok') return null;
      const X = build(B.data, GU.data, GPS.data); const lastM = X.months[X.months.length - 1]; if (!lastM) return null;
      const dist = (o) => { const v = [0, 0]; Object.entries(o || {}).forEach(([kk, ps]) => { if (kk.startsWith('DISTRIBUSI|')) { v[0] += ps[0]; v[1] += ps[1]; } }); return v; };
      // per penyulang (UID + nama) dari database: bulan tertentu dan ULP terbanyak
      const dbM = (m) => { const G = new Map(); X.feeders.forEach((f) => { if (!X.ada.has(m + '|' + f.u)) return; const v = dist(f.raw[m]); if (!(v[0] + v[1])) return; const k = f.u + '|' + nn(f.peny); const g = G.get(k) || { u: f.u, peny: f.peny, p: 0, s: 0, ulpH: new Map() }; g.p += v[0]; g.s += v[1]; G.set(k, g); }); return G; };
      const ulpDb = new Map(); X.feeders.forEach((f) => { if (!f.ulp.size) return; const k = f.u + '|' + nn(f.peny); const o = ulpDb.get(k) || new Map(); f.ulp.forEach((n, x) => o.set(x, (o.get(x) || 0) + n)); ulpDb.set(k, o); });
      const mode = (m) => (m && m.size ? [...m].sort((a, b) => b[1] - a[1])[0][0] : '');
      const HP0 = harianPeny(); const HP = HP0 && HP0.tahun === 2026 && HP0.bulan > lastM ? HP0 : null;
      let cur, bulan, sampai = null, prevM;
      if (HP) {
        cur = new Map(); HP.rows.forEach(([u, ulp, peny, p, sv]) => { if (!UORD.includes(u)) return; const k = u + '|' + nn(peny); const g = cur.get(k) || { u, peny, p: 0, s: 0, ulpH: new Map() }; g.p += p; g.s += sv; if (ulp) g.ulpH.set(ulp, (g.ulpH.get(ulp) || 0) + p + sv); cur.set(k, g); });
        bulan = HP.bulan; sampai = HP.sampai; prevM = lastM;
      } else { cur = dbM(lastM); bulan = lastM; prevM = X.months[X.months.length - 2] || null; }
      const prev = prevM ? dbM(prevM) : new Map();
      const tally = (G, u) => { const o = zero(); G.forEach((g) => { if (u && g.u !== u) return; const k = katOf(g.p + g.s); if (k) { o[k]++; o.t++; } }); return o; };
      const units = {};
      UORD.forEach((u) => {
        const top = [...cur].filter(([, g]) => g.u === u && g.p + g.s >= 6)
          .sort((a, b) => (b[1].p + b[1].s) - (a[1].p + a[1].s) || b[1].p - a[1].p || a[1].peny.localeCompare(b[1].peny)).slice(0, 3)
          .map(([k, g]) => ({ peny: g.peny, ulp: mode(ulpDb.get(k)) || mode(g.ulpH) || '', p: g.p, s: g.s, n: g.p + g.s }));
        units[u] = { ...tally(cur, u), prev: tally(prev, u), top };
      });
      return { tahun: 2026, bulan, sampai, berjalan: !!HP, prevM, sum: tally(cur), prevSum: tally(prev), units, bidang: 'DISTRIBUSI' };
    },
  };
})();
