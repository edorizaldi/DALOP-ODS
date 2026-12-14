/* Kalkulator Yantek (tab Pemantauan Posko): biaya yantek per work order (WO) dan kebutuhan biaya per UID.
   Rumus mengikuti Excel PDKB Hybrid sheet "PErhitungan" (asumsi di posko_kalk.js, dibuat oleh tools/posko/build_kalk.py):
     harga jasa per jam  K = (E + F + G + H + I) × ROK
       E = koefisien skilled × UMP ÷ jam kerja per bulan (4 × 40 jam)
       F = seragam ÷ (720 × 6), G = Jamsostek ÷ (12 × 720), H = THR × E, I = pesangon × E
     kendaraan, alat dan APD per jam
       L/M = harga motor/mobil ÷ (umur bulan × 720), N/O = kecepatan ÷ km per liter × harga BBM
       P = serkom ÷ (36 × 720), Qa = APD per orang per jam, Qr = alat kerja per regu per jam (kategori di daftar Alat Kerja dan APD)
       W (biaya per pekerja per jam) = K + P + Qa
       R (regu motor) = pekerja regu motor × W + Qr + N + L, S (regu mobil) = pekerja regu mobil × W + Qr + O + M
     harga per WO: J permanen = S × 3 jam, J sesaat = S × 2 jam, kode G = R × 2 jam (motor), S × 2 jam (mobil), atau (m × R + (1 − m) × S) × 2 jam (campuran, m = porsi regu motor)
     (Excel asal menghitung 1 pekerja: (S + K) × jam dengan Q = semua alat dan APD; di sini jasa, serkom dan APD dikali jumlah pekerja regu)
     biaya = Σ volume × harga per WO; dibandingkan dengan AO Yantek 2027 (RKAP)
   Dipanggil dari posko-tab.js: window.poskoKalk.draw(ctx). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const BL = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  const BS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  // asumsi bawaan = nilai di Excel
  const DEF = {
    koef: 1.3, jamBln: 160, rok: 1.1, seragam: 500000, jamsos: 337500, thr: 1, pesangon: 2,
    motor: 40000000, mobil: 400000000, umurKend: 60, bbm: 16000, kec: 20, kmlMotor: 30, kmlMobil: 10,
    serkom: 15000000, apdP: null, apdR: null, nMotor: 2, nMobil: 2, jJp: 3, jJs: 2, jG: 2, reguG: 'motor', pMotor: 50, vol: 'kum',
  };
  const FIELDS = [
    ['Komponen jasa', [['koef', 'Koefisien skilled', '×', 0.05], ['jamBln', 'Jam kerja per bulan', 'jam', 1], ['rok', 'ROK', '×', 0.05],
      ['seragam', 'Seragam per 6 bulan', 'Rp', 50000], ['jamsos', 'Jamsostek per bulan', 'Rp', 5000], ['thr', 'THR', '× upah jam', 0.5], ['pesangon', 'Pesangon', '× upah jam', 0.5]]],
    ['Kendaraan dan BBM', [['motor', 'Harga motor', 'Rp', 1000000], ['mobil', 'Harga mobil', 'Rp', 10000000], ['umurKend', 'Umur pakai kendaraan', 'bulan', 6],
      ['bbm', 'Harga BBM', 'Rp/liter', 500], ['kec', 'Kecepatan', 'km/jam', 5], ['kmlMotor', 'Motor', 'km/liter', 1], ['kmlMobil', 'Mobil', 'km/liter', 1]]],
    ['Regu', [['nMotor', 'Pekerja regu motor', 'orang', 1], ['nMobil', 'Pekerja regu mobil', 'orang', 1]]],
    ['Alat, serkom dan durasi', [['serkom', 'Serkom per 3 tahun', 'Rp', 500000], ['apdP', 'APD per orang per jam', 'Rp', 100, 1], ['apdR', 'Alat kerja per regu per jam', 'Rp', 100, 1],
      ['jJp', 'Durasi WO J permanen', 'jam', 0.5], ['jJs', 'Durasi WO J sesaat', 'jam', 0.5], ['jG', 'Durasi WO kode G', 'jam', 0.5]]],
  ];
  let P = null, ump = null, ctx = null, sel = '', apd = [], apdUmur = false;
  // alat kerja dan APD per jam: Excel membagi setiap harga dengan 720 x 24 jam; opsi umur ekonomis membagi dengan 720 x umur (bulan)
  const apdItem = (x) => x[2] / (720 * (apdUmur && x[3] > 0 ? x[3] : 24));
  const apdSum = () => apd.reduce((a, x) => a + apdItem(x), 0);
  // kategori item (kolom Remark di file): APD = per orang (dikali jumlah pekerja regu), lainnya = alat kerja per regu
  const isApd = (x) => String(x[4] || '').toUpperCase() === 'APD';
  const apdSumP = () => apd.reduce((a, x) => a + (isApd(x) ? apdItem(x) : 0), 0), apdSumR = () => apd.reduce((a, x) => a + (isApd(x) ? 0 : apdItem(x)), 0);
  const setApd = () => { P.apdP = apdSumP(); P.apdR = apdSumR(); };

  function reset(K) {
    P = Object.assign({}, DEF); apd = K ? K.apd.map((x) => x.slice()) : []; apdUmur = false; setApd(); ump = Object.assign({}, K ? K.ump : {});
  }
  function hargaJam(u) {
    const E = P.koef * (ump[u] || 0) / P.jamBln, F = P.seragam / (720 * 6), G = P.jamsos / (12 * 720), H = P.thr * E, I = P.pesangon * E;
    const K = (E + F + G + H + I) * P.rok;
    const L = P.motor / (P.umurKend * 720), M = P.mobil / (P.umurKend * 720), N = Math.round(P.kec / P.kmlMotor * P.bbm), O = Math.round(P.kec / P.kmlMobil * P.bbm);
    const Ps = P.serkom / (36 * 720), Qa = P.apdP, Qr = P.apdR, W = K + Ps + Qa;
    const nR = Math.max(0, P.nMotor), nS = Math.max(0, P.nMobil), R = nR * W + Qr + N + L, S = nS * W + Qr + O + M;
    return { E, F, G, H, I, K, L, M, N, O, Ps, Qa, Qr, W, nR, nS, R, S, jp: S * P.jJp, js: S * P.jJs, g: (wMotor() * R + (1 - wMotor()) * S) * P.jG };
  }
  // porsi regu motor untuk WO kode G: motor 1, mobil 0, campuran = % regu motor
  const wMotor = () => (P.reguG === 'motor' ? 1 : P.reguG === 'mobil' ? 0 : Math.min(100, Math.max(0, P.pMotor)) / 100);
  function volume(u) {
    const j = (ctx.kj && ctx.kj.v[u]) || { P: 0, S: 0 }, g = ctx.kg && ctx.kg.uid[u] != null ? ctx.kg.uid[u] : 0;
    if (P.vol !== 'thn') return { p: j.P, s: j.S, g };
    const mj = ctx.kj ? ctx.kj.m : 12, mg = gBulan();
    return { p: j.P * 12 / mj, s: j.S * 12 / mj, g: g * 12 / mg };
  }
  function gBulan() {
    const K = ctx.kg; if (!K) return 12; if (K.bulan) return K.bulan;
    const i = BL.indexOf(String(K.akhir || '').toUpperCase()); return i >= 0 ? i + 1 : 12;
  }
  const rpM = (x) => f1.format(x / 1e9);
  const rpR = (x) => f0.format(Math.round(x));

  function shell() {
    const el = $('pk-kalk-b'); if (!el || el.dataset.ok) return; el.dataset.ok = '1';
    const K = ctx.kk;
    el.innerHTML = `<div class="pk-kgrid"><form class="pk-kin" id="pk-kin" autocomplete="off">` +
      FIELDS.map(([h, fs]) => `<fieldset><legend>${h}</legend>` + fs.map(([k, l, s, st, ro]) => `<label><span>${l}</span><input type="number" min="0" step="${st}" data-k="${k}" inputmode="decimal"${ro ? ' readonly title="Dihitung dari daftar Alat kerja dan APD di bawah"' : ''}><small>${s}</small></label>`).join('') + '</fieldset>').join('') +
      `<fieldset><legend>Skenario</legend><label><span>Regu kode G</span><select data-k="reguG"><option value="motor">100% regu motor</option><option value="mobil">100% regu mobil</option><option value="campur">Campuran motor + mobil</option></select></label>` +
      `<label class="pk-kcamp" id="pk-kcamp" hidden><span title="sisanya regu mobil">Porsi regu motor</span><input type="number" min="0" max="100" step="5" data-k="pMotor" inputmode="decimal"><small>% motor</small></label>` +
      `<label><span>Volume gangguan</span><select data-k="vol"><option value="kum">Kumulatif data</option><option value="thn">Disetahunkan</option></select></label>` +
      `<button type="button" class="pk-kreset" id="pk-kreset">Kembalikan asumsi Excel</button></fieldset></form>` +
      `<div class="pk-kout"><div class="pk-pdscroll"><table class="pk-pdt pk-ktab"><thead id="pk-kth"></thead><tbody id="pk-ktb"></tbody></table></div><p class="pk-ufoot">† UMP belum terverifikasi (rata-rata Kalselteng dan Kaltimra). ‡ Rata-rata UMP UID. Biaya Sumkal = jumlah biaya UID. Volume: kode J dari database Event Padam Penyulang (bidang Distribusi), kode G dari rekap APKT; AO Yantek 2027 dari RKAP 2027 (baris 1. Yantek). Selisih merah = biaya melebihi AO.</p><div id="pk-kdet" class="pk-kdet"></div></div></div>` +
      `<details class="pk-kapd" id="pk-kapd"><summary>Alat kerja dan APD (${f0.format(apd.length)} item) · kategori, harga satuan dan umur ekonomis bisa diubah</summary>` +
      `<label class="pk-kumur"><input type="checkbox" id="pk-kumur"> Hitung per jam dengan umur ekonomis tiap alat (harga ÷ (720 × umur)); bila tidak dicentang mengikuti Excel: harga ÷ (720 × 24)</label>` +
      `<div class="pk-pdscroll"><table class="pk-pdt pk-kapt"><thead><tr><th>Nama alat</th><th>Kategori</th><th>Satuan</th><th class="num">Harga satuan (Rp)</th><th class="num">Umur ekonomis (bulan)</th><th class="num">Per jam (Rp)</th></tr></thead><tbody id="pk-kapb"></tbody></table></div></details>`;
    const f = $('pk-kin');
    f.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; const v = e.target.tagName === 'SELECT' ? e.target.value : parseFloat(e.target.value); if (e.target.tagName === 'SELECT' || (Number.isFinite(v) && v >= 0)) { P[k] = v; camp(); calc(); } });
    $('pk-kreset').addEventListener('click', () => { reset(ctx.kk); fill(); apdRows(); calc(); });
    $('pk-kapb').addEventListener('input', (e) => { const i = +e.target.dataset.ai, f = +e.target.dataset.af; const v = parseFloat(e.target.value); if (!(i >= 0) || !Number.isFinite(v) || v < 0) return;
      apd[i][f] = v; setApd(); apdTot(); e.target.closest('tr').cells[5].textContent = f2.format(apdItem(apd[i])); fill(); calc(); });
    $('pk-kumur').addEventListener('change', (e) => { apdUmur = e.target.checked; setApd(); apdRows(); fill(); calc(); });
    $('pk-kapb').addEventListener('change', (e) => { const i = +e.target.dataset.ak; if (!(i >= 0)) return; apd[i][4] = e.target.value; setApd(); apdTot(); fill(); calc(); });
    apdRows();
    $('pk-ktb').addEventListener('input', (e) => { const u = e.target.dataset.ump; const v = parseFloat(e.target.value); if (u && Number.isFinite(v) && v > 0) { ump[u] = v; calc(true); } });
    $('pk-ktb').addEventListener('click', (e) => { const r = e.target.closest('tr[data-ku]'); if (!r || e.target.tagName === 'INPUT') return; sel = sel === r.dataset.ku ? '' : r.dataset.ku; calc(); });
    fill();
  }
  function apdRows() {
    const b = $('pk-kapb'); if (!b) return; $('pk-kumur').checked = apdUmur;
    b.innerHTML = apd.map((x, i) => `<tr><td>${esc(x[0])}</td><td><select class="pk-kak" data-ak="${i}" aria-label="Kategori ${esc(x[0])}"><option value="APD"${isApd(x) ? ' selected' : ''}>APD per orang</option><option value="ALAT"${isApd(x) ? '' : ' selected'}>Alat kerja per regu</option></select></td><td>${esc(x[1])}</td><td class="num"><input class="pk-kai" type="number" min="0" step="1000" data-ai="${i}" data-af="2" value="${Math.round(x[2])}" aria-label="Harga satuan ${esc(x[0])}"></td>` +
      `<td class="num"><input class="pk-kai pk-kaiu" type="number" min="0" step="1" data-ai="${i}" data-af="3" value="${x[3] || ''}" placeholder="–" aria-label="Umur ekonomis ${esc(x[0])}"></td><td class="num">${f2.format(apdItem(x))}</td></tr>`).join('') +
      `<tr class="pk-utot"><td colspan="5">APD per orang per jam (Qa)</td><td class="num" id="pk-kapa">${f2.format(apdSumP())}</td></tr>` +
      `<tr class="pk-utot"><td colspan="5">Alat kerja per regu per jam (Qr)</td><td class="num" id="pk-kapr">${f2.format(apdSumR())}</td></tr>`;
  }
  function apdTot() { const a = $('pk-kapa'), r = $('pk-kapr'); if (a) a.textContent = f2.format(apdSumP()); if (r) r.textContent = f2.format(apdSumR()); }
  function camp() { const c = $('pk-kcamp'); if (c) c.hidden = P.reguG !== 'campur'; }
  function fill() {
    document.querySelectorAll('#pk-kin [data-k]').forEach((i) => { const v = P[i.dataset.k]; i.value = typeof v === 'number' ? +v.toFixed(2) : v; }); camp();
  }

  function calc(keepUmp) {
    const T = $('pk-ktb'); if (!T) return; const U = ctx.UIDS; const jm = ctx.kj ? `Jan–${BS[ctx.kj.m - 1]}` : '', gm = `Jan–${BS[gBulan() - 1]}`;
    const th = P.vol === 'thn' ? 'per tahun' : `kumulatif (J ${jm} · G ${gm})`;
    $('pk-kth').innerHTML = `<tr class="pk-ugrp"><th rowspan="2">UID</th><th rowspan="2" class="num">UMP (Rp)</th><th colspan="3" class="pk-gh">Harga per WO (Rp)</th><th colspan="3" class="pk-gh pk-gh2">Volume gangguan ${th}</th><th colspan="4" class="pk-gh pk-gh3">Biaya vs AO Yantek 2027 (Rp miliar)</th><th colspan="2" class="pk-gh">AO per yantek</th></tr>` +
      `<tr><th class="num pk-g0">J permanen</th><th class="num">J sesaat</th><th class="num">Kode G</th><th class="num pk-g0">J permanen</th><th class="num">J sesaat</th><th class="num">Kode G</th>` +
      `<th class="num pk-g0">Biaya</th><th class="num">AO 2027</th><th class="num">Selisih (AO − biaya)</th><th class="num">Biaya ÷ AO</th><th class="num pk-g0">Rp juta/bulan</th><th class="num">× UMP</th></tr>`;
    const tot = { p: 0, s: 0, g: 0, b: 0, ao: 0, yt: 0 };
    const rows = U.map((u) => {
      const h = hargaJam(u), v = volume(u), b = v.p * h.jp + v.s * h.js + v.g * h.g, ao = ((ctx.kk && ctx.kk.ao[u]) || [0, 0])[1], yt = (ctx.per[u] || {}).yt || 0;
      tot.p += v.p; tot.s += v.s; tot.g += v.g; tot.b += b; tot.ao += ao; tot.yt += yt;
      const pyb = yt ? ao / (yt * 12) : 0; const ok = ctx.kk && ctx.kk.umpOk[u] === false;
      return `<tr data-ku="${u}" class="${u === sel ? 'on' : ''}" title="Klik untuk rincian harga per jam"><td><span class="pk-kun" style="--uc:${ctx.UCOL[u]}">${esc(ctx.UNAME[u])}</span></td>` +
        `<td class="num"><input class="pk-kump" type="number" min="0" step="1000" data-ump="${u}" value="${Math.round(ump[u] || 0)}" aria-label="UMP ${esc(ctx.UNAME[u])}"${ok ? ' title="UMP belum terverifikasi (rata-rata Kalselteng dan Kaltimra)"' : ''}>${ok ? '<sup>†</sup>' : ''}</td>` +
        `<td class="num pk-g0">${rpR(h.jp)}</td><td class="num">${rpR(h.js)}</td><td class="num">${rpR(h.g)}</td>` +
        `<td class="num pk-g0">${rpR(v.p)}</td><td class="num">${rpR(v.s)}</td><td class="num">${rpR(v.g)}</td>` +
        `<td class="num pk-g0 b">${rpM(b)}</td><td class="num">${rpM(ao)}</td><td class="num ${ao - b < 0 ? 'bad' : 'good'}">${rpM(ao - b)}</td><td class="num">${ao ? f0.format(b / ao * 100) + '%' : '–'}</td>` +
        `<td class="num pk-g0">${yt ? f1.format(pyb / 1e6) : '–'}</td><td class="num">${yt && ump[u] ? f1.format(pyb / ump[u]) : '–'}</td></tr>`;
    });
    const pyt = tot.yt ? tot.ao / (tot.yt * 12) : 0, um = U.reduce((a, u) => a + (ump[u] || 0), 0) / U.length;
    if (!keepUmp || !T.rows.length) T.innerHTML = rows.join('') +
      `<tr class="pk-utot"><td>Sumkal</td><td class="num">${rpR(um)}<sup>‡</sup></td><td class="num pk-g0" colspan="3"></td><td class="num pk-g0">${rpR(tot.p)}</td><td class="num">${rpR(tot.s)}</td><td class="num">${rpR(tot.g)}</td>` +
      `<td class="num pk-g0 b">${rpM(tot.b)}</td><td class="num">${rpM(tot.ao)}</td><td class="num ${tot.ao - tot.b < 0 ? 'bad' : 'good'}">${rpM(tot.ao - tot.b)}</td><td class="num">${tot.ao ? f0.format(tot.b / tot.ao * 100) + '%' : '–'}</td>` +
      `<td class="num pk-g0">${f1.format(pyt / 1e6)}</td><td class="num">${um ? f1.format(pyt / um) : '–'}</td></tr>`;
    else {
      // ubah isi sel tanpa mengganti input UMP yang sedang diketik
      const tmp = document.createElement('tbody'); tmp.innerHTML = rows.join('') + T.rows[T.rows.length - 1].outerHTML;
      [...T.rows].forEach((r, i) => { if (i >= U.length) return; [...r.cells].forEach((c, j) => { if (j !== 1) c.innerHTML = tmp.rows[i].cells[j].innerHTML; c.className = tmp.rows[i].cells[j].className; }); });
      const n = T.rows.length - 1, t2 = document.createElement('tbody');
      t2.innerHTML = `<tr class="pk-utot"><td>Sumkal</td><td class="num">${rpR(um)}<sup>‡</sup></td><td class="num pk-g0" colspan="3"></td><td class="num pk-g0">${rpR(tot.p)}</td><td class="num">${rpR(tot.s)}</td><td class="num">${rpR(tot.g)}</td><td class="num pk-g0 b">${rpM(tot.b)}</td><td class="num">${rpM(tot.ao)}</td><td class="num ${tot.ao - tot.b < 0 ? 'bad' : 'good'}">${rpM(tot.ao - tot.b)}</td><td class="num">${tot.ao ? f0.format(tot.b / tot.ao * 100) + '%' : '–'}</td><td class="num pk-g0">${f1.format(pyt / 1e6)}</td><td class="num">${um ? f1.format(pyt / um) : '–'}</td></tr>`;
      T.rows[n].replaceWith(t2.rows[0]);
    }
    detail();
  }
  function detail() {
    const u = sel || ctx.uid || ctx.UIDS[0], h = hargaJam(u), r = (x) => rpR(x);
    const L = (a, b, c) => `<tr><td>${a}</td><td class="num">${b}</td><td class="pk-kf">${c}</td></tr>`;
    $('pk-kdet').innerHTML = `<h4>Rincian harga per jam · ${esc(ctx.UNAME[u])}</h4><table class="pk-pdt pk-kdt"><tbody>` +
      L('Upah per jam (E)', r(h.E), `${f2.format(P.koef)} × UMP ${rpR(ump[u] || 0)} ÷ ${f0.format(P.jamBln)} jam`) +
      L('Seragam (F)', r(h.F), `${rpR(P.seragam)} ÷ (720 × 6)`) + L('Jamsostek (G)', r(h.G), `${rpR(P.jamsos)} ÷ (12 × 720)`) +
      L('THR (H)', r(h.H), `${f1.format(P.thr)} × E`) + L('Pesangon (I)', r(h.I), `${f1.format(P.pesangon)} × E`) +
      L('<b>Harga jasa per jam (K)</b>', `<b>${r(h.K)}</b>`, `(E + F + G + H + I) × ROK ${f2.format(P.rok)}`) +
      L('Motor (L)', r(h.L), `${rpR(P.motor)} ÷ (${f0.format(P.umurKend)} × 720)`) + L('Mobil (M)', r(h.M), `${rpR(P.mobil)} ÷ (${f0.format(P.umurKend)} × 720)`) +
      L('BBM motor (N)', r(h.N), `${f0.format(P.kec)} km/jam ÷ ${f0.format(P.kmlMotor)} km/l × ${rpR(P.bbm)}`) + L('BBM mobil (O)', r(h.O), `${f0.format(P.kec)} km/jam ÷ ${f0.format(P.kmlMobil)} km/l × ${rpR(P.bbm)}`) +
      L('Serkom (P)', r(h.Ps), `${rpR(P.serkom)} ÷ (36 × 720)`) +
      L('APD per orang (Qa)', r(h.Qa), `Σ harga APD ÷ (720 × ${apdUmur ? 'umur ekonomis' : '24'})`) + L('Alat kerja per regu (Qr)', r(h.Qr), `Σ harga alat kerja ÷ (720 × ${apdUmur ? 'umur ekonomis' : '24'})`) +
      L('<b>Biaya per pekerja per jam (W)</b>', `<b>${r(h.W)}</b>`, 'K + P + Qa') +
      L('<b>Regu motor per jam (R)</b>', `<b>${r(h.R)}</b>`, `${f0.format(h.nR)} pekerja × W + Qr + N + L`) + L('<b>Regu mobil per jam (S)</b>', `<b>${r(h.S)}</b>`, `${f0.format(h.nS)} pekerja × W + Qr + O + M`) +
      L('WO J permanen', `<b>${r(h.jp)}</b>`, `S × ${f1.format(P.jJp)} jam`) + L('WO J sesaat', `<b>${r(h.js)}</b>`, `S × ${f1.format(P.jJs)} jam`) +
      L('WO kode G', `<b>${r(h.g)}</b>`, P.reguG === 'campur' ? `(${f0.format(wMotor() * 100)}% × R + ${f0.format(100 - wMotor() * 100)}% × S) × ${f1.format(P.jG)} jam` : `${P.reguG === 'mobil' ? 'S' : 'R'} × ${f1.format(P.jG)} jam`) + '</tbody></table>';
  }

  window.poskoKalk = {
    draw(c) {
      ctx = c; if (!c.kk) return; if (!P) reset(c.kk); shell(); calc();
      const n = $('pk-kalk-sub'); if (n) n.textContent = `Rumus dan asumsi dari ${c.kk.sumber}; ubah angka di kiri atau UMP di tabel. Klik baris UID untuk rincian harga per jam.`;
    },
  };
})();
