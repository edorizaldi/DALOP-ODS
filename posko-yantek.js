/* Kebutuhan Yantek per kategori (tab Pemantauan Posko, sub tab "Kebutuhan Yantek").
   Satu posko menampung tiga kategori yantek; kebutuhan personel dihitung terpisah:
     Operasional (kode J distribusi)  regu backup per shift per posko; waktu respons = perjalanan + menunggu + penanganan (sampai selesai)
     Layanan (kode G)                 SLA: waktu tempuh posko → pelanggan ≤ SLA menit. Regu siaga c = regu terkecil (Erlang C) sehingga
                                      P(menunggu > SLA − t̄) ≤ batas; personel = c × orang per regu × shift
     GI / pembangkit (kode J bidang pembangkit dan transmisi)  jangkauan posko → GI/pembangkit ≤ 45 menit; personel = jam ÷ kapasitas
   t = waktu tempuh sekali jalan posko → gardu dari model jalan halaman posko (menit). Kapasitas jam per personel per tahun = median ULP
   dari (jam Operasional + Layanan + GI) ÷ personel yantek sekarang, kecuali diisi sendiri.
   Data: posko_beban.js (tools/posko/build_beban.py), posko_kodeg.js (kode G per gardu per tahun lewat gW().gk).
   Dipanggil dari posko-tab.js: window.poskoYantek.draw(ctx). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const DEF = { opMode: 'posko', sla: 30, perbG: 1, tunggu: 10, jangkau: 45, permanen: 2, sesaat: 0.5, targetJ: 3, reguJ: 1, orangJ: 2, perbGI: 2, regu: 2, shift: 3, cap: 0 };
  const FIELDS = [
    ['Yantek Layanan (kode G)', [['sla', 'SLA waktu tempuh posko → pelanggan', 'menit', 5], ['perbG', 'Lama perbaikan di lokasi', 'jam', 0.25], ['tunggu', 'Batas peluang laporan menunggu regu melewati SLA', '%', 1], ['regu', 'Orang per regu Layanan', 'orang', 1], ['shift', 'Shift per hari (Layanan dan Operasional)', 'shift', 1]]],
    ['Yantek Operasional (kode J)', [['reguJ', 'Regu backup per shift per posko', 'regu', 1], ['orangJ', 'Orang per regu Operasional', 'orang', 1], ['permanen', 'Lama penanganan gangguan permanen', 'jam', 0.25], ['sesaat', 'Lama penanganan gangguan sesaat', 'jam', 0.25], ['targetJ', 'Target waktu respons (sampai gangguan selesai)', 'jam', 0.5]]],
    ['Yantek GI / pembangkit', [['jangkau', 'Batas waktu tempuh posko → GI/pembangkit', 'menit', 5], ['perbGI', 'Lama penanganan gangguan', 'jam', 0.5]]],
    ['Kapasitas (GI / pembangkit)', [['cap', 'Jam kerja per personel per tahun (0 = median ULP)', 'jam', 50]]],
  ];
  let P = Object.assign({}, DEF), ctx = null, base = null, sortK = 'gap';

  // Erlang C: peluang laporan harus menunggu (c regu, beban a = λ × S)
  function erlangC(c, a) {
    if (a >= c) return 1; let s = 1, t = 1; for (let k = 1; k < c; k++) { t *= a / k; s += t; } const tc = t * a / c; const pc = tc * c / (c - a); return pc / (s + pc);
  }
  function reguSiaga(lam, S, w) {
    if (!(lam > 0)) return 0; const a = lam * S; let c = Math.max(1, Math.ceil(a));
    for (; c < 200; c++) { const pw = erlangC(c, a) * Math.exp(-(c - a) * w / S); if (pw <= P.tunggu / 100) return c; } return c;
  }

  // beban per posko dari gardu yang dilayaninya (posko terdekat) dan GI/pembangkit terdekat
  function hitungBase() {
    const { g, t0, np, gk, D, UIDS, hv, eta } = ctx; const B = window.__D.posko_beban; if (!B) return null;
    const nP = D.posko.length, fac = 12 / (B.bulan || 12);
    const nf = new Int32Array(g.feeders.length); for (let k = 0; k < g.n; k++) nf[Math.floor(g.ref[k] / 65536)]++;
    const X = D.posko.map(() => ({ jp: 0, js: 0, jt: 0, g: 0, gt: 0, gin: 0, gi: [], pbt: 0, pbn: 0 }));
    let gAll = 0, gIn = 0;
    const gU = {}; UIDS.forEach((u) => { gU[u] = [0, 0]; });
    for (let k = 0; k < g.n; k++) {
      const u = UIDS[g.uid[k]], fi = Math.floor(g.ref[k] / 65536), x = (B.j[u] || {})[g.feeders[fi].kode]; const t = t0[k]; const p = np[k];
      const G = gk ? gk[k] : 0; gAll += G; gU[u][0] += G; if (t <= P.sla) { gIn += G; gU[u][1] += G; }
      if (p < 0) continue; const o = X[p];
      if (x) { const a = x[0] * fac / nf[fi], b = x[1] * fac / nf[fi]; o.jp += a; o.js += b; o.jt += (a + b) * t; }
      o.g += G; o.gt += G * t; if (t <= P.sla) o.gin += G;
    }
    // GI dan pembangkit: gardu terdekat (UID sama) sebagai titik masuk jalan; t = t gardu + sisa jarak × faktor jalan ÷ 30 km/jam
    const GI = (B.gi || []).map(([kode, nama, tipe, u, lat, lon, n, nfd]) => {
      let best = -1, bd = Infinity; const ui = UIDS.indexOf(u);
      for (let k = 0; k < g.n; k++) { if (ui >= 0 && g.uid[k] !== ui) continue; const dl = Math.abs(g.lat[k] - lat); if (dl > 0.5) continue; const d = hv(lat, lon, g.lat[k], g.lon[k]); if (d < bd) { bd = d; best = k; } }
      const e = (eta && eta[u]) || 1.3; const t = best >= 0 ? t0[best] + bd * e / 30 * 60 : Infinity; const p = best >= 0 ? np[best] : -1;
      const r = { kode, nama, tipe, uid: u, lat, lon, n: n * fac, nfd, t, p }; if (p >= 0) { X[p].gi.push(r); X[p].pbn += r.n; X[p].pbt += r.n * t; } return r;
    });
    return { X, GI, gAll, gIn, gU, nP };
  }
  function hitung() {
    const { D, UIDS } = ctx; const B = window.__D.posko_beban; const dur = B.dur || {};
    const R = D.posko.map((p, i) => {
      const o = base.X[i];
      const nJ = o.jp + o.js, hJ = nJ ? (o.jp * P.permanen + o.js * P.sesaat) / nJ : P.permanen, tJ = nJ ? o.jt / nJ : 0;
      const jamJ = o.jp * P.permanen + o.js * P.sesaat + 2 * o.jt / 60;
      const SJ = 2 * tJ / 60 + hJ, aJ = (nJ / 8760) * SJ, wJ = P.targetJ - tJ / 60 - hJ, cJ = nJ > 0 ? P.reguJ : 0;
      const pJ = !nJ ? 0 : wJ < 0 || cJ <= aJ ? 1 : erlangC(cJ, aJ) * Math.exp(-(cJ - aJ) * wJ / SJ);
      const tbar = o.g ? o.gt / o.g : 0, jamG = o.g * P.perbG + 2 * o.gt / 60;
      const lam = o.g / 8760, S = 2 * tbar / 60 + P.perbG, w = Math.max(0, P.sla - tbar) / 60;
      const c = reguSiaga(lam, S, w);
      const jamGI = o.pbn * P.perbGI + 2 * o.pbt / 60;
      return { p, i, jamJ, jamG, jamGI, c, tbar, nJ, hJ, tJ, okJ0: nJ * (1 - pJ), pJ0: pJ, cJ, gin: o.gin, g: o.g, giN: o.gi.length, giOut: o.gi.filter((x) => x.t > P.jangkau).length };
    });
    // kapasitas = median ULP (jam total ÷ personel sekarang)
    let cap = P.cap;
    if (!(cap > 0)) { const U = new Map(); R.forEach((r) => { const k = r.p.uid + '|' + r.p.ulp; const x = U.get(k) || [0, 0]; x[0] += r.jamJ + r.jamG + r.jamGI; x[1] += r.p.yt; U.set(k, x); });
      const v = [...U.values()].filter((x) => x[1] > 0 && x[0] > 0).map((x) => x[0] / x[1]).sort((a, b) => a - b); cap = v.length ? v[v.length >> 1] : 600; }
    R.forEach((r) => { r.op0 = r.cJ * P.orangJ * P.shift; r.gi = r.jamGI / cap; r.layS = r.c * P.regu * P.shift; r.lay = r.layS; });
    // regu Operasional dipakai bersama per ULP: regu ditempatkan di posko pusat ULP (jumlah gangguan × jarak terkecil);
    // waktu tempuh ke gangguan di wilayah posko lain = t posko itu + jarak pusat → posko × faktor jalan UID ÷ 40 km/jam.
    // Regu per shift = regu terkecil (≥ 1) sehingga peluang menunggu melewati target ≤ batas (Erlang C, beban ULP digabung).
    const UL = new Map(); R.forEach((r) => { const k = r.p.uid + '|' + (r.p.ulp || r.p.nama); (UL.get(k) || UL.set(k, []).get(k)).push(r); });
    const opU = new Map(); let regU = 0;
    UL.forEach((a, k) => {
      const J = a.filter((r) => r.nJ > 0); if (!J.length) { opU.set(k, 0); a.forEach((r) => { r.okJ1 = 0; r.pJ1 = 0; r.dHub = 0; }); return; }
      const e = (ctx.eta && ctx.eta[a[0].p.uid]) || 1.3, dm = (x, y) => ctx.hv(x.p.lat, x.p.lon, y.p.lat, y.p.lon) * e / 40 * 60;
      let hub = J[0], hb = Infinity; J.forEach((h) => { const v = J.reduce((s2, r) => s2 + r.nJ * dm(h, r), 0); if (v < hb) { hb = v; hub = h; } });
      const nJ = J.reduce((s2, r) => s2 + r.nJ, 0); J.forEach((r) => { r.dHub = dm(hub, r); });
      const tb = J.reduce((s2, r) => s2 + r.nJ * (r.tJ + r.dHub), 0) / nJ, hb2 = J.reduce((s2, r) => s2 + r.nJ * r.hJ, 0) / nJ;
      const S = 2 * tb / 60 + hb2, a0 = (nJ / 8760) * S; let c = Math.max(1, Math.ceil(a0));
      const pw = (c2, r) => { const w = P.targetJ - (r.tJ + r.dHub) / 60 - r.hJ; return w < 0 || c2 <= a0 ? 1 : erlangC(c2, a0) * Math.exp(-(c2 - a0) * w / S); };
      const wAvg = P.targetJ - tb / 60 - hb2;
      for (; c < 50; c++) { if (wAvg < 0) break; if (erlangC(c, a0) * Math.exp(-(c - a0) * wAvg / S) <= P.tunggu / 100) break; }
      a.forEach((r) => { r.pJ1 = r.nJ ? pw(c, r) : 0; r.okJ1 = r.nJ * (1 - r.pJ1); });
      opU.set(k, c * P.orangJ * P.shift); regU += c;
    });
    const pool = P.opMode === 'ulp';
    R.forEach((r) => { r.ulpK = r.p.uid + '|' + (r.p.ulp || r.p.nama); r.op = pool ? 0 : r.op0; r.okJ = pool ? r.okJ1 : r.okJ0; r.pJ = pool ? r.pJ1 : r.pJ0; });
    return { R, cap, opU, pool, regU };
  }

  function shell() {
    const el = $('pk-ytk-b'); if (!el || el.dataset.ok) return; el.dataset.ok = '1';
    el.innerHTML = `<div class="pk-kgrid"><form class="pk-kin" id="pk-yin" autocomplete="off">` +
      FIELDS.map(([h, fs]) => `<fieldset><legend>${h}</legend>` + fs.map(([k, l, s, st]) => `<label><span>${l}</span><input type="number" min="0" step="${st}" data-k="${k}" inputmode="decimal"><small>${s}</small></label>`).join('') + '</fieldset>').join('') +
      `<fieldset><legend>Skenario regu Operasional</legend><label><span>Penempatan regu backup</span><select data-k="opMode"><option value="posko">Di setiap posko</option><option value="ulp">Dipakai bersama per ULP</option></select></label></fieldset>` +
      `<fieldset><button type="button" class="pk-kreset" id="pk-yreset">Kembalikan nilai awal</button></fieldset></form>` +
      `<div class="pk-kout"><div class="pk-ykpi" id="pk-ykpi"></div>` +
      `<div class="pk-pdscroll"><table class="pk-pdt pk-ytab"><thead id="pk-yth"></thead><tbody id="pk-ytb"></tbody></table></div><p class="pk-ufoot" id="pk-yfoot"></p>` +
      `<h4 class="pk-yh">Kebutuhan per ULP <span class="ss-note" id="pk-yulp-s"></span></h4><div class="pk-pdscroll pk-yscroll"><table class="pk-pdt pk-ytab"><thead id="pk-yuh"></thead><tbody id="pk-yub"></tbody></table></div>` +
      `<h4 class="pk-yh">GI dan pembangkit di luar jangkauan <span class="ss-note" id="pk-ygi-s"></span></h4><div class="pk-pdscroll pk-yscroll"><table class="pk-pdt pk-ytab"><thead><tr><th>Nama</th><th>Tipe</th><th>UID</th><th>Posko terdekat</th><th class="num">Waktu tempuh (menit)</th><th class="num">Gangguan per tahun</th></tr></thead><tbody id="pk-ygb"></tbody></table></div>` +
      `<details class="pk-kapd"><summary>Cara hitung</summary><div class="pk-ymeth" id="pk-ymeth"></div></details></div></div>`;
    const f = $('pk-yin');
    f.addEventListener('change', (e) => { if (e.target.dataset.k === 'opMode') { P.opMode = e.target.value; draw(ctx); } });
    f.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k || k === 'opMode') return; const v = parseFloat(e.target.value); if (!Number.isFinite(v) || v < 0) return; const reb = k === 'sla' || k === 'jangkau'; P[k] = v; if (reb && k === 'sla') base = null; draw(ctx); });
    $('pk-yreset').addEventListener('click', () => { P = Object.assign({}, DEF); base = null; fill(); draw(ctx); });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-ys]'); if (b) { sortK = b.dataset.ys; draw(ctx); } });
    fill();
  }
  const fill = () => document.querySelectorAll('#pk-yin [data-k]').forEach((i) => { i.value = P[i.dataset.k]; });

  function draw(c) {
    ctx = c; const el = $('pk-ytk-b'); if (!el || $('pk-ytk').hidden) return;
    if (!window.__D.posko_beban || !ctx.g || !ctx.t0) { el.textContent = 'Memuat data beban yantek…'; delete el.dataset.ok; return; }
    shell(); if (!base || base.src !== ctx.t0) { base = hitungBase(); base.src = ctx.t0; }
    const { R, cap, opU, pool } = hitung(); const { UIDS, UNAME, UCOL, uid } = ctx; const B = window.__D.posko_beban;
    const opOf = (a) => (pool ? [...new Set(a.map((r) => r.ulpK))].reduce((x, k) => x + (opU.get(k) || 0), 0) : a.reduce((x, r) => x + r.op0, 0));
    const op0Of = (a) => a.reduce((x, r) => x + r.op0, 0), op1Of = (a) => [...new Set(a.map((r) => r.ulpK))].reduce((x, k) => x + (opU.get(k) || 0), 0);
    const inU = (u) => !uid || u === uid; const sel = R.filter((r) => inU(r.p.uid));
    const sum = (a, f) => a.reduce((s, r) => s + f(r), 0);
    const agg = (a) => ({ nJ: sum(a, (r) => r.nJ), okJ: sum(a, (r) => r.okJ), kurJ: a.filter((r) => r.nJ && r.pJ > P.tunggu / 100).length, yt: sum(a, (r) => r.p.yt), op: opOf(a), lay: sum(a, (r) => r.lay), gi: Math.ceil(sum(a, (r) => r.gi)), c: sum(a, (r) => r.c), n: a.length });
    const T = agg(sel); T.tot = T.op + T.lay + T.gi;
    const gU = base.gU, gSel = uid ? gU[uid] : [base.gAll, base.gIn];
    const giSel = base.GI.filter((x) => inU(x.uid)), giOut = giSel.filter((x) => x.t > P.jangkau);
    $('pk-ytk-sub').textContent = `${uid ? UNAME[uid] : 'Seluruh Sumkal'} · gangguan ${B.periode} disetahunkan · kapasitas ${f0.format(cap)} jam per personel per tahun${P.cap > 0 ? '' : ' (median ULP)'}`;
    const tile = (k, v, s, cl) => `<div class="pk-ytile${cl ? ' ' + cl : ''}"><span>${k}</span><b>${v}</b><small>${s}</small></div>`;
    const d = T.tot - T.yt;
    $('pk-ykpi').innerHTML = tile('Personel sekarang', f0.format(T.yt), `${f0.format(T.n)} posko`) +
      tile('Kebutuhan total', f0.format(T.tot), `${d >= 0 ? '+' : ''}${f0.format(d)} dari sekarang`, d > 0 ? 'bad' : 'ok') +
      tile('Operasional', f0.format(T.op), pool ? `dipakai bersama per ULP · ${f0.format(op0Of(sel) - op1Of(sel))} lebih sedikit dari per posko` : `${f0.format(P.reguJ)} regu backup per shift per posko`, 'op') + tile('Layanan', f0.format(T.lay), `${f0.format(T.c)} regu siaga per shift`, 'lay') + tile('GI / pembangkit', f0.format(T.gi), `${f0.format(giSel.length)} titik`, 'gi') +
      tile(`Kode G dalam SLA ${f0.format(P.sla)} menit`, f1.format(gSel[0] ? (100 * gSel[1]) / gSel[0] : 0) + '%', 'dari laporan kode G', gSel[0] && gSel[1] / gSel[0] < 0.95 ? 'bad' : 'ok') +
      tile(`Kode J selesai ≤ ${f1.format(P.targetJ)} jam`, f1.format(T.nJ ? (100 * T.okJ) / T.nJ : 0) + '%', pool ? 'regu bersama per ULP' : `${f0.format(T.kurJ)} posko butuh regu tambahan`, T.nJ && T.okJ / T.nJ < 0.9 ? 'bad' : 'ok') + tile(`GI/pembangkit > ${f0.format(P.jangkau)} menit`, f0.format(giOut.length), `dari ${f0.format(giSel.length)} titik`, giOut.length ? 'bad' : 'ok');
    // tabel per UID
    const cols = [['nm', 'UID'], ['yt', 'Personel sekarang'], ['op', 'Operasional'], ['lay', 'Layanan'], ['gi', 'GI / pembangkit'], ['tot', 'Total kebutuhan'], ['gap', 'Selisih'], ['sla', `Kode G ≤ ${f0.format(P.sla)} mnt`], ['rj', `Kode J ≤ ${f1.format(P.targetJ)} jam`], ['giout', `GI > ${f0.format(P.jangkau)} mnt`]];
    $('pk-yth').innerHTML = '<tr>' + cols.map(([k, h], i) => `<th class="${i ? 'num' : ''}">${h}</th>`).join('') + '</tr>';
    const row = (nm, a, gu, gio, gin, cl, uc) => { const t = a.op + a.lay + a.gi, g = t - a.yt;
      return `<tr class="${cl || ''}"${uc ? ` style="--uc:${uc}"` : ''}><td>${nm}</td><td class="num">${f0.format(a.yt)}</td><td class="num">${f0.format(a.op)}</td><td class="num">${f0.format(a.lay)}</td><td class="num">${f0.format(a.gi)}</td><td class="num"><b>${f0.format(t)}</b></td><td class="num ${g > 0 ? 'pk-ybad' : 'pk-yok'}">${g > 0 ? '+' : ''}${f0.format(g)}</td><td class="num">${gu[0] ? f1.format((100 * gu[1]) / gu[0]) + '%' : '–'}</td><td class="num">${a.nJ ? f1.format((100 * a.okJ) / a.nJ) + '%' : '–'}</td><td class="num">${gio}/${gin}</td></tr>`; };
    const uRows = UIDS.filter(inU).map((u) => { const a = agg(R.filter((r) => r.p.uid === u)); const gi = base.GI.filter((x) => x.uid === u); return row(`<span class="pk-ydot"></span>${esc(UNAME[u])}`, a, gU[u], gi.filter((x) => x.t > P.jangkau).length, gi.length, '', UCOL[u]); });
    if (!uid) uRows.push(row('<b>Sumkal</b>', T, [base.gAll, base.gIn], giOut.length, giSel.length, 'pk-utot'));
    $('pk-ytb').innerHTML = uRows.join('');
    $('pk-yfoot').textContent = (pool ? 'Operasional = regu bersama per ULP (Erlang C, minimal 1 regu per shift) × orang per regu Operasional × shift;' : 'Operasional = regu backup × orang per regu Operasional × shift di setiap posko yang punya gangguan kode J;') + ' GI/pembangkit dibulatkan ke atas per UID; Layanan = regu siaga × orang per regu Layanan × shift, dihitung per posko. Selisih positif = kebutuhan melebihi personel sekarang.';
    // per ULP
    const U = new Map(); sel.forEach((r) => { const k = r.p.uid + '|' + (r.p.ulp || '-'); const x = U.get(k) || { uid: r.p.uid, ulp: r.p.ulp || '–', a: [] }; x.a.push(r); U.set(k, x); });
    const ul = [...U.values()].map((x) => { const a = agg(x.a); a.tot = a.op + a.lay + a.gi; a.gap = a.tot - a.yt; const g = sum(x.a, (r) => r.g), gi = sum(x.a, (r) => r.gin); a.sla = g ? gi / g : 1; return { ...x, s: a }; });
    const SK = { rj: (x) => (x.s.nJ ? x.s.okJ / x.s.nJ : 1), gap: (x) => -x.s.gap, tot: (x) => -x.s.tot, sla: (x) => x.s.sla, yt: (x) => -x.s.yt };
    ul.sort((a, b) => (SK[sortK] || SK.gap)(a) - (SK[sortK] || SK.gap)(b));
    const sh = (k, h) => `<th class="num"><button type="button" class="pk-ysort${sortK === k ? ' on' : ''}" data-ys="${k}">${h}</button></th>`;
    $('pk-yuh').innerHTML = `<tr><th>ULP</th><th>UID</th><th class="num">Posko</th>${sh('yt', 'Personel sekarang')}<th class="num">Operasional</th><th class="num">Layanan</th><th class="num">GI / pembangkit</th>${sh('tot', 'Total')}${sh('gap', 'Selisih')}${sh('sla', `Kode G ≤ ${f0.format(P.sla)} mnt`)}${sh('rj', `Kode J ≤ ${f1.format(P.targetJ)} jam`)}</tr>`;
    $('pk-yub').innerHTML = ul.map((x) => `<tr><td>${esc(x.ulp)}</td><td>${esc(UNAME[x.uid])}</td><td class="num">${f0.format(x.s.n)}</td><td class="num">${f0.format(x.s.yt)}</td><td class="num">${f0.format(x.s.op)}</td><td class="num">${f0.format(x.s.lay)}</td><td class="num">${f0.format(x.s.gi)}</td><td class="num"><b>${f0.format(x.s.tot)}</b></td><td class="num ${x.s.gap > 0 ? 'pk-ybad' : 'pk-yok'}">${x.s.gap > 0 ? '+' : ''}${f0.format(x.s.gap)}</td><td class="num${x.s.sla < 0.95 ? ' pk-ybad' : ''}">${f1.format(100 * x.s.sla)}%</td><td class="num${x.s.nJ && x.s.okJ / x.s.nJ < 0.9 ? ' pk-ybad' : ''}">${x.s.nJ ? f1.format((100 * x.s.okJ) / x.s.nJ) + '%' : '–'}</td></tr>`).join('');
    $('pk-yulp-s').textContent = `${f0.format(ul.length)} ULP · klik judul kolom untuk mengurutkan`;
    const go = giOut.slice().sort((a, b) => b.t - a.t);
    $('pk-ygb').innerHTML = go.length ? go.map((x) => `<tr><td>${esc(x.nama)}</td><td>${esc(x.tipe)}</td><td>${esc(UNAME[x.uid] || x.uid)}</td><td>${x.p >= 0 ? esc(ctx.D.posko[x.p].nama) : '–'}</td><td class="num">${Number.isFinite(x.t) ? f0.format(x.t) : '–'}</td><td class="num">${f1.format(x.n)}</td></tr>`).join('') : '<tr><td colspan="6">Semua GI dan pembangkit terjangkau.</td></tr>';
    $('pk-ygi-s').textContent = `${f0.format(giOut.length)} dari ${f0.format(giSel.length)} titik berkoordinat${B.gi_tanpa_koordinat ? ` · ${f0.format(B.gi_tanpa_koordinat)} titik tanpa koordinat tidak dihitung` : ''}`;
    $('pk-ymeth').innerHTML = `<p><b>Waktu tempuh t</b> = posko terdekat → gardu, sekali jalan, dari model jalan halaman ini (menit). GI/pembangkit memakai gardu terdekatnya ditambah sisa jarak × faktor jalan UID ÷ 30 km/jam.</p>` +
      (pool ? `<p><b>Operasional dipakai bersama per ULP</b>: regu ditempatkan di posko pusat ULP (jumlah gangguan × jarak ke posko lain terkecil). Waktu tempuh ke gangguan di wilayah posko lain = t posko itu + jarak pusat → posko × faktor jalan UID ÷ 40 km/jam. Regu per shift = regu terkecil (minimal 1) sehingga peluang menunggu melewati target ${f1.format(P.targetJ)} jam ≤ ${f0.format(P.tunggu)}% untuk beban gabungan ULP.</p>` : '') +
      `<p><b>Operasional per posko</b>: ${f0.format(P.reguJ)} regu backup per shift di setiap posko yang punya gangguan kode J; personel = ${f0.format(P.reguJ)} × ${f0.format(P.orangJ)} orang × ${f0.format(P.shift)} shift. Waktu respons kode J = perjalanan t + menunggu regu + penanganan (permanen ${f1.format(P.permanen)} jam, sesaat ${f1.format(P.sesaat)} jam), dihitung sampai gangguan selesai. Peluang melewati target ${f1.format(P.targetJ)} jam dihitung dengan Erlang C (waktu tugas = 2t + penanganan); posko dengan peluang > ${f0.format(P.tunggu)}% ditandai butuh regu tambahan.</p>` +
      `<p><b>Layanan</b>: laporan kode G per jam λ = laporan per tahun ÷ 8.760; waktu satu tugas S = 2t̄ + ${f1.format(P.perbG)} jam. Regu siaga c = regu terkecil (Erlang C) sehingga peluang laporan menunggu lebih dari (SLA ${f0.format(P.sla)} menit − t̄) ≤ ${f0.format(P.tunggu)}%. Personel = c × ${f0.format(P.regu)} orang × ${f0.format(P.shift)} shift (beban kerja sudah masuk lewat λ × S).</p>` +
      `<p><b>GI / pembangkit</b>: jam = gangguan kode J bidang pembangkit dan transmisi per tahun × (2t + ${f1.format(P.perbGI)} jam), dibebankan ke posko terdekat; personel = jam ÷ kapasitas. Titik dengan t > ${f0.format(P.jangkau)} menit ditandai di luar jangkauan.</p>` +
      `<p><b>Kapasitas</b> = ${P.cap > 0 ? 'diisi sendiri' : 'median ULP dari (jam Operasional + Layanan + GI) ÷ personel yantek sekarang'} = ${f0.format(cap)} jam per personel per tahun. Data gangguan ${esc(B.periode)} disetahunkan (× 12 ÷ ${B.bulan}); kode G dari ${esc((window.__D.posko_kodeg || {}).periode || 'laporan ULP')}.</p>`;
  }
  // ringkasan untuk flowchart (tanpa menggambar): total per kategori untuk cakupan UID ctx.uid
  function ringkas(c) {
    if (!window.__D.posko_beban || !c.g || !c.t0) return null; ctx = c; if (!base || base.src !== c.t0) { base = hitungBase(); base.src = c.t0; }
    const { R } = hitung(); const a = R.filter((r) => !c.uid || r.p.uid === c.uid); const sum = (f) => a.reduce((x, r) => x + f(r), 0);
    const gi = base.GI.filter((x) => !c.uid || x.uid === c.uid);
    const H = hitung(); const ks = [...new Set(a.map((r) => r.ulpK))];
    return { P, yt: sum((r) => r.p.yt), op: H.pool ? ks.reduce((x, k) => x + (H.opU.get(k) || 0), 0) : sum((r) => r.op0), lay: sum((r) => r.lay), gi: Math.ceil(sum((r) => r.gi)), nGI: gi.length, giOut: gi.filter((x) => x.t > P.jangkau).length };
  }
  window.poskoYantek = { draw, ringkas, P: () => P };
})();
