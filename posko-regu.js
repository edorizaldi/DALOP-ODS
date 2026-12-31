/* Regu Posko per ULP (tab Pemantauan Posko, sub tab "Regu Posko per ULP").
   WO dihitung per ULP: WO kode J ditangani Regu Operasional gabungan ULP, WO kode G ditangani Regu Layanan di tiap posko.
     WO per shift          = WO per tahun ÷ 365 ÷ shift per hari (data Januari s.d. bulan terakhir disetahunkan)
     WO kode G posko       = WO kode G ULP × gardu yang dilayani posko ÷ gardu yang dilayani semua posko ULP itu
     Regu Layanan posko    = maks(minimal, ⌈WO kode G posko per shift ÷ kapasitas⌉); kapasitas = jam efektif ÷ (2 × t̄ posko + lama perbaikan)
     Regu Operasional ULP  = maks(minimal, ⌈WO kode J ULP per shift ÷ kapasitas⌉); kapasitas = jam efektif ÷ (2 × t̄ ULP + lama penanganan)
     Personel              = regu × orang per regu × shift
   t = waktu tempuh sekali jalan posko terdekat → gardu dari model jalan halaman posko (menit, kecepatan kelas jalan).
   Regu Operasional ditempatkan di posko pusat ULP (jumlah gardu × waktu tempuh ke posko lain terkecil); waktu tempuhnya ke gardu
   di wilayah posko lain = t posko itu + jarak pusat → posko × faktor jalan UID ÷ 40 km/jam.
   Data: posko_wo.js (tools/posko/build_wo.py), posko_yantek.js. Dipanggil dari posko-tab.js: window.poskoRegu.draw(ctx). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const DEF = { jam: 8, shift: 3, orangL: 2, orangO: 4, perbG: 1, permanen: 2, sesaat: 0.5, minL: 1, minO: 1 };
  const FIELDS = [
    ['Shift', [['jam', 'Jam efektif per shift', 'jam', 0.5], ['shift', 'Shift per hari', 'shift', 1]]],
    ['Regu Layanan (WO kode G, per posko)', [['orangL', 'Personel per regu', 'orang', 1], ['perbG', 'Lama perbaikan per WO', 'jam', 0.25], ['minL', 'Minimal regu per posko per shift', 'regu', 1]]],
    ['Regu Operasional (WO kode J, gabungan ULP)', [['orangO', 'Personel per regu', 'orang', 1], ['permanen', 'Lama penanganan gangguan permanen', 'jam', 0.25], ['sesaat', 'Lama penanganan gangguan sesaat', 'jam', 0.25], ['minO', 'Minimal regu per ULP per shift', 'regu', 1]]],
  ];
  let P = Object.assign({}, DEF), ctx = null, base = null, sortU = 'gap', selUlp = '', q = '';
  // nama ULP dinormalkan seperti tools/posko/build_wo.py: isi kurung, kata ULP/KOTA/UL dibuang, SEI = SUNGAI
  const key = (s) => String(s || '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/\bSEI\b/g, 'SUNGAI').replace(/\b(ULP|KOTA|UL|UNIT LAYANAN PELANGGAN)\b/g, ' ').replace(/[^A-Z0-9]/g, '');

  // pengelompokan posko per ULP, gardu dilayani dan waktu tempuh rata-rata per posko (kondisi posko saat ini)
  function hitungBase() {
    const { g, t0, np, D, UIDS, hv, eta } = ctx; const W = window.__D.posko_wo; if (!W) return null;
    const nP = D.posko.length, ng = new Float64Array(nP), st = new Float64Array(nP);
    for (let k = 0; k < g.n; k++) { const p = np[k]; if (p < 0) continue; ng[p]++; st[p] += t0[k]; }
    const grp = new Map();
    D.posko.forEach((p, i) => { const gk = p.uid + '|' + (key(p.ulp) || key(p.nama)); const x = grp.get(gk) || grp.set(gk, { k: gk, uid: p.uid, ulp: p.ulp || p.nama, P: [], J: [0, 0], G: 0, wo: false }).get(gk); x.P.push(i); });
    Object.entries(W.ulp || {}).forEach(([u, m]) => Object.entries(m).forEach(([nm, v]) => { const x = grp.get(u + '|' + key(nm)); if (!x) return; x.J[0] += v[0]; x.J[1] += v[1]; x.G += v[2]; x.wo = true; }));
    const fJ = 12 / (W.bulan_j || 12), fG = 12 / (W.bulan_g || 12);
    grp.forEach((x) => {
      x.Jp = x.J[0] * fJ; x.Js = x.J[1] * fJ; x.Gy = x.G * fG; x.gardu = x.P.reduce((a, i) => a + ng[i], 0);
      const e = (eta && eta[x.uid]) || 1.3, dm = (a, b) => hv(D.posko[a].lat, D.posko[a].lon, D.posko[b].lat, D.posko[b].lon) * e / 40 * 60;
      let hub = x.P[0], hb = Infinity; x.P.forEach((h) => { const v = x.P.reduce((s, i) => s + ng[i] * dm(h, i), 0); if (v < hb) { hb = v; hub = h; } });
      x.hub = hub; const sT = x.P.reduce((s, i) => s + st[i] + ng[i] * dm(hub, i), 0); x.tO = x.gardu ? sT / x.gardu : 0;
    });
    return { grp: [...grp.values()], ng, tP: Array.from(ng, (n, i) => (n ? st[i] / n : 0)), nP };
  }
  function hitung() {
    const { D } = ctx; const S = P.shift || 3, perShift = (y) => y / 365 / S;
    const pos = D.posko.map((p, i) => ({ p, i, g: base.ng[i], t: base.tP[i], woG: 0, cap: 0, rL: 0, rO: 0, hub: false, ulpK: '' }));
    const U = base.grp.map((x) => {
      const woJ = perShift(x.Jp + x.Js), woG = perShift(x.Gy), nJ = x.Jp + x.Js;
      const hJ = nJ ? (x.Jp * P.permanen + x.Js * P.sesaat) / nJ : P.permanen;
      const capO = P.jam / (2 * x.tO / 60 + hJ);
      const rO = x.wo ? Math.max(P.minO, Math.ceil(woJ / capO - 1e-9)) : 0;
      let rL = 0; const nP = x.P.length;
      x.P.forEach((i) => { const o = pos[i]; o.ulpK = x.k; o.woG = woG * (x.gardu ? o.g / x.gardu : 1 / nP); o.cap = P.jam / (2 * o.t / 60 + P.perbG); o.rL = Math.max(P.minL, Math.ceil(o.woG / o.cap - 1e-9)); rL += o.rL; });
      pos[x.hub].rO = rO; pos[x.hub].hub = true;
      return { ...x, woJ, woG, hJ, capO, rO, rL, nP, yt: x.P.reduce((a, i) => a + (D.posko[i].yt || 0), 0) };
    });
    pos.forEach((o) => { o.pL = o.rL * P.orangL * S; o.pO = o.rO * P.orangO * S; o.need = o.pL + o.pO; o.yt = o.p.yt || 0; o.gap = o.need - o.yt; });
    U.forEach((x) => { x.pO = x.rO * P.orangO * S; x.pL = x.rL * P.orangL * S; x.need = x.pO + x.pL; x.gap = x.need - x.yt; });
    return { U, pos };
  }

  function shell() {
    const el = $('pk-regu-b'); if (!el || el.dataset.ok) return; el.dataset.ok = '1';
    el.innerHTML = `<div class="pk-kgrid"><form class="pk-kin" id="pk-rin" autocomplete="off">` +
      FIELDS.map(([h, fs]) => `<fieldset><legend>${h}</legend>` + fs.map(([k, l, s, st]) => `<label><span>${l}</span><input type="number" min="0" step="${st}" data-k="${k}" inputmode="decimal"><small>${s}</small></label>`).join('') + '</fieldset>').join('') +
      `<fieldset><button type="button" class="pk-kreset" id="pk-rreset">Kembalikan nilai awal</button></fieldset></form>` +
      `<div class="pk-kout"><div class="pk-rkpi" id="pk-rkpi"></div>` +
      `<h4 class="pk-rh">Per UID</h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab"><thead id="pk-ruth"></thead><tbody id="pk-rutb"></tbody></table></div>` +
      `<h4 class="pk-rh">Per ULP <span class="ss-note" id="pk-rulp-s"></span></h4><div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead id="pk-rlth"></thead><tbody id="pk-rltb"></tbody></table></div>` +
      `<h4 class="pk-rh">Per posko <span class="ss-note" id="pk-rpos-s"></span></h4><div class="pk-rbar"><input type="search" id="pk-rq" placeholder="Cari posko atau ULP" aria-label="Cari posko atau ULP"><button type="button" class="pk-kreset" id="pk-rclr" hidden>Tampilkan semua ULP</button><button type="button" class="pk-kreset" id="pk-rcsv">Unduh CSV per posko</button></div>` +
      `<div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead id="pk-rpth"></thead><tbody id="pk-rptb"></tbody></table></div>` +
      `<details class="pk-kapd" open><summary>Rincian data dan cara hitung</summary><div class="pk-rmeth" id="pk-rmeth"></div></details></div></div>`;
    const f = $('pk-rin');
    f.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value); if (!Number.isFinite(v) || v < 0) return; if ((k === 'jam' || k === 'shift' || k === 'orangL' || k === 'orangO') && v <= 0) return; P[k] = v; draw(ctx); });
    $('pk-rreset').addEventListener('click', () => { P = Object.assign({}, DEF); fill(); draw(ctx); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rs]'); if (b) { sortU = b.dataset.rs; draw(ctx); return; }
      const r = e.target.closest('[data-ulp]'); if (r) { selUlp = selUlp === r.dataset.ulp ? '' : r.dataset.ulp; draw(ctx); const t = $('pk-rpos-s'); if (t && selUlp) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    });
    el.addEventListener('keydown', (e) => { const r = e.target.closest('[data-ulp]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); } });
    $('pk-rq').addEventListener('input', (e) => { q = e.target.value.trim().toUpperCase(); draw(ctx); });
    $('pk-rclr').addEventListener('click', () => { selUlp = ''; draw(ctx); });
    $('pk-rcsv').addEventListener('click', csv);
    fill();
  }
  const fill = () => document.querySelectorAll('#pk-rin [data-k]').forEach((i) => { i.value = P[i.dataset.k]; });
  let last = null;
  function csv() {
    if (!last) return; const { pos, UNAME } = last;
    const H = ['UID', 'ULP', 'Posko', 'Gardu dilayani', 'Waktu tempuh rata-rata (menit)', 'WO kode G per shift', 'Kapasitas regu layanan (WO per shift)', 'Regu layanan per shift', 'Personel layanan', 'Pusat regu operasional', 'Regu operasional per shift', 'Personel operasional', 'Kebutuhan personel', 'Personel sekarang', 'Selisih'];
    const rows = pos.map((o) => [UNAME[o.p.uid] || o.p.uid, o.p.ulp || '', o.p.nama, o.g, o.t.toFixed(1), o.woG.toFixed(2), o.cap.toFixed(2), o.rL, o.pL, o.hub ? 'Ya' : '', o.rO, o.pO, o.need, o.yt, o.gap]);
    const s = [H, ...rows].map((r) => r.map((v) => { const t = String(v).replace(/"/g, '""'); return /[;"\n]/.test(t) ? `"${t}"` : t; }).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + s], { type: 'text/csv;charset=utf-8' })); a.download = 'regu_posko_per_ulp.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function draw(c) {
    ctx = c; const el = $('pk-regu-b'); if (!el || $('pk-regu').hidden) return;
    if (!window.__D.posko_wo || !ctx.g || !ctx.t0) { el.textContent = 'Memuat data WO per ULP…'; delete el.dataset.ok; return; }
    shell(); if (!base || base.src !== ctx.t0) { base = hitungBase(); base.src = ctx.t0; }
    const { U, pos } = hitung(); const { UIDS, UNAME, UCOL, uid } = ctx; const W = window.__D.posko_wo; const S = P.shift;
    const inU = (u) => !uid || u === uid; const Us = U.filter((x) => inU(x.uid)), Ps = pos.filter((o) => inU(o.p.uid));
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const agg = (a) => ({ nU: a.filter((x) => x.wo).length, nP: sum(a, (x) => x.nP), yt: sum(a, (x) => x.yt), woJ: sum(a, (x) => x.woJ), woG: sum(a, (x) => x.woG), rO: sum(a, (x) => x.rO), rL: sum(a, (x) => x.rL), pO: sum(a, (x) => x.pO), pL: sum(a, (x) => x.pL), need: sum(a, (x) => x.need) });
    const T = agg(Us); last = { pos: Ps, UNAME };
    $('pk-regu-sub').textContent = `${uid ? UNAME[uid] : 'Seluruh Sumkal'} · kode J ${W.periode_j}, kode G ${W.periode_g}, disetahunkan · ${f0.format(P.jam)} jam × ${f0.format(S)} shift`;
    const tile = (k, v, s, cl) => `<div class="pk-rtile${cl ? ' ' + cl : ''}"><span>${k}</span><b>${v}</b><small>${s}</small></div>`;
    const d = T.need - T.yt;
    $('pk-rkpi').innerHTML = tile('Personel sekarang', f0.format(T.yt), `${f0.format(T.nP)} posko · ${f0.format(T.nU)} ULP`) +
      tile('Kebutuhan personel', f0.format(T.need), `${d >= 0 ? '+' : ''}${f0.format(d)} dari sekarang`, d > 0 ? 'bad' : 'ok') +
      tile('Regu Operasional', f0.format(T.pO), `${f0.format(T.rO)} regu per shift × ${f0.format(P.orangO)} orang × ${f0.format(S)} shift`, 'op') +
      tile('Regu Layanan', f0.format(T.pL), `${f0.format(T.rL)} regu per shift × ${f0.format(P.orangL)} orang × ${f0.format(S)} shift`, 'lay') +
      tile('WO kode J per shift', f1.format(T.woJ), `median ULP ${f2.format(med(Us.filter((x) => x.wo).map((x) => x.woJ)))}`, 'op') +
      tile('WO kode G per shift', f0.format(T.woG), `median posko ${f1.format(med(Ps.map((o) => o.woG)))}`, 'lay');
    // per UID
    $('pk-ruth').innerHTML = '<tr><th>UID</th><th class="num">ULP</th><th class="num">Posko</th><th class="num">WO kode J per shift</th><th class="num">WO kode G per shift</th><th class="num">Regu Operasional</th><th class="num">Regu Layanan</th><th class="num">Personel Operasional</th><th class="num">Personel Layanan</th><th class="num">Kebutuhan</th><th class="num">Sekarang</th><th class="num">Selisih</th></tr>';
    const urow = (nm, a, cl, uc) => { const g = a.need - a.yt; return `<tr class="${cl || ''}"${uc ? ` style="--uc:${uc}"` : ''}><td>${nm}</td><td class="num">${f0.format(a.nU)}</td><td class="num">${f0.format(a.nP)}</td><td class="num">${f1.format(a.woJ)}</td><td class="num">${f0.format(a.woG)}</td><td class="num">${f0.format(a.rO)}</td><td class="num">${f0.format(a.rL)}</td><td class="num">${f0.format(a.pO)}</td><td class="num">${f0.format(a.pL)}</td><td class="num"><b>${f0.format(a.need)}</b></td><td class="num">${f0.format(a.yt)}</td><td class="num ${g > 0 ? 'pk-rbad' : 'pk-rok'}">${g > 0 ? '+' : ''}${f0.format(g)}</td></tr>`; };
    const ur = UIDS.filter(inU).map((u) => urow(`<span class="pk-rdot"></span>${esc(UNAME[u])}`, agg(U.filter((x) => x.uid === u)), '', UCOL[u]));
    if (!uid) ur.push(urow('<b>Sumkal</b>', T, 'pk-utot')); $('pk-rutb').innerHTML = ur.join('');
    // per ULP
    const SK = { gap: (x) => -x.gap, need: (x) => -x.need, woG: (x) => -x.woG, woJ: (x) => -x.woJ, yt: (x) => -x.yt };
    const ul = Us.slice().sort((a, b) => (SK[sortU] || SK.gap)(a) - (SK[sortU] || SK.gap)(b));
    const sh = (k, h) => `<th class="num"><button type="button" class="pk-rsort${sortU === k ? ' on' : ''}" data-rs="${k}">${h}</button></th>`;
    $('pk-rlth').innerHTML = `<tr><th>ULP</th><th>UID</th><th class="num">Posko</th><th class="num">Gardu dilayani</th>${sh('woJ', 'WO kode J per shift')}<th class="num">Waktu tempuh regu Operasional (menit)</th><th class="num">Kapasitas regu Operasional (WO per shift)</th><th class="num">Regu Operasional</th><th>Posko pusat regu Operasional</th>${sh('woG', 'WO kode G per shift')}<th class="num">Regu Layanan</th>${sh('need', 'Kebutuhan')}${sh('yt', 'Sekarang')}${sh('gap', 'Selisih')}</tr>`;
    $('pk-rltb').innerHTML = ul.map((x) => `<tr class="pk-rrow${selUlp === x.k ? ' on' : ''}" data-ulp="${esc(x.k)}" tabindex="0" title="Klik untuk melihat posko di ULP ini"><td>${esc(x.ulp)}${x.wo ? '' : ' <small class="pk-rnote">tanpa data WO</small>'}</td><td>${esc(UNAME[x.uid] || x.uid)}</td><td class="num">${f0.format(x.nP)}</td><td class="num">${f0.format(x.gardu)}</td><td class="num">${f2.format(x.woJ)}</td><td class="num">${f1.format(x.tO)}</td><td class="num">${f1.format(x.capO)}</td><td class="num">${f0.format(x.rO)}</td><td>${x.rO ? esc(ctx.D.posko[x.hub].nama) : '–'}</td><td class="num">${f1.format(x.woG)}</td><td class="num">${f0.format(x.rL)}</td><td class="num"><b>${f0.format(x.need)}</b></td><td class="num">${f0.format(x.yt)}</td><td class="num ${x.gap > 0 ? 'pk-rbad' : 'pk-rok'}">${x.gap > 0 ? '+' : ''}${f0.format(x.gap)}</td></tr>`).join('');
    $('pk-rulp-s').textContent = `${f0.format(ul.length - ul.filter((x) => !x.wo).length)} ULP${ul.some((x) => !x.wo) ? ` + ${f0.format(ul.filter((x) => !x.wo).length)} kelompok posko tanpa data WO` : ''} · klik baris untuk melihat poskonya · klik judul kolom untuk mengurutkan`;
    // per posko
    let pl = Ps; if (selUlp) pl = pl.filter((o) => o.ulpK === selUlp); if (q) pl = pl.filter((o) => (o.p.nama + ' ' + (o.p.ulp || '')).toUpperCase().includes(q));
    pl = pl.slice().sort((a, b) => b.gap - a.gap);
    $('pk-rclr').hidden = !selUlp;
    $('pk-rpth').innerHTML = '<tr><th>Posko</th><th>ULP</th><th class="num">Gardu dilayani</th><th class="num">Porsi gardu ULP</th><th class="num">Waktu tempuh rata-rata (menit)</th><th class="num">WO kode G per shift</th><th class="num">Kapasitas regu Layanan (WO per shift)</th><th class="num">Regu Layanan</th><th class="num">Regu Operasional</th><th class="num">Kebutuhan</th><th class="num">Sekarang</th><th class="num">Selisih</th></tr>';
    const gU = new Map(U.map((x) => [x.k, x.gardu])); const MAXR = 400;
    $('pk-rptb').innerHTML = pl.slice(0, MAXR).map((o) => { const gu = gU.get(o.ulpK) || 0;
      return `<tr><td>${esc(o.p.nama)}${o.hub && o.rO ? ' <small class="pk-rnote op">pusat regu Operasional</small>' : ''}</td><td>${esc(o.p.ulp || '–')}</td><td class="num">${f0.format(o.g)}</td><td class="num">${gu ? f1.format((100 * o.g) / gu) + '%' : '–'}</td><td class="num">${o.g ? f1.format(o.t) : '–'}</td><td class="num">${f2.format(o.woG)}</td><td class="num">${f1.format(o.cap)}</td><td class="num">${f0.format(o.rL)}</td><td class="num">${o.rO ? f0.format(o.rO) : '–'}</td><td class="num"><b>${f0.format(o.need)}</b></td><td class="num">${f0.format(o.yt)}</td><td class="num ${o.gap > 0 ? 'pk-rbad' : 'pk-rok'}">${o.gap > 0 ? '+' : ''}${f0.format(o.gap)}</td></tr>`; }).join('') || '<tr><td colspan="12">Tidak ada posko yang cocok.</td></tr>';
    $('pk-rpos-s').textContent = `${selUlp ? 'ULP ' + (U.find((x) => x.k === selUlp) || {}).ulp + ' · ' : ''}${f0.format(pl.length)} posko${pl.length > MAXR ? ` · ${MAXR} teratas ditampilkan (urut selisih), semua ada di CSV` : ''} · urut selisih terbesar`;
    // rincian data optimasi
    const noWO = Us.filter((x) => !x.wo);
    $('pk-rmeth').innerHTML =
      `<p><b>1 · Data masukan.</b> Posko dan personel yantek sekarang: ${f0.format(ctx.D.posko.length)} posko. WO kode J: gangguan kode J bidang Distribusi (jenis padam Gangguan) per ULP dari APKT per penyulang, ${esc(W.periode_j)}, ${f1.format(W.cocok.j)}% terpetakan ke ULP posko. WO kode G: laporan rekapitulasi gangguan kode G per ULP, ${esc(W.periode_g)}, ${f1.format(W.cocok.g)}% terpetakan. Keduanya disetahunkan (× 12 ÷ jumlah bulan).</p>` +
      `<p><b>2 · Profil gardu (tetap).</b> Kelas kepadatan gardu (jumlah gardu dalam 10 km) dan bobot gangguan per gardu seperti di Optimasi Posko. Setiap gardu dilayani posko terdekat (UID sama); waktu tempuh t memakai kecepatan kelas jalan (kota 20, antar kota 50, perbukitan 30, desa 15 km/jam).</p>` +
      `<p><b>3 · WO per shift.</b> WO per tahun ÷ 365 ÷ ${f0.format(S)} shift. WO kode G ULP dibagi ke posko di ULP itu sebanding gardu yang dilayani tiap posko.</p>` +
      `<p><b>4 · Regu Layanan per posko.</b> Kapasitas 1 regu = ${f1.format(P.jam)} jam ÷ (2 × t̄ posko + ${f2.format(P.perbG)} jam perbaikan). Regu per shift = maks(${f0.format(P.minL)}, ⌈WO kode G posko per shift ÷ kapasitas⌉). Personel = regu × ${f0.format(P.orangL)} orang × ${f0.format(S)} shift.</p>` +
      `<p><b>5 · Regu Operasional gabungan per ULP.</b> Lama penanganan = porsi permanen × ${f2.format(P.permanen)} jam + porsi sesaat × ${f2.format(P.sesaat)} jam. Regu ditempatkan di posko pusat ULP; t̄ ULP = rata-rata (t gardu + waktu pusat → posko yang melayani gardu itu). Kapasitas 1 regu = ${f1.format(P.jam)} jam ÷ (2 × t̄ ULP + lama penanganan). Regu per shift = maks(${f0.format(P.minO)}, ⌈WO kode J ULP per shift ÷ kapasitas⌉). Personel = regu × ${f0.format(P.orangO)} orang × ${f0.format(S)} shift.</p>` +
      `<p><b>6 · Perbandingan.</b> Kebutuhan per posko = personel Layanan + personel Operasional (di posko pusat ULP); dibandingkan dengan personel yantek sekarang.</p>` +
      (noWO.length ? `<p><b>Catatan.</b> ${f0.format(noWO.length)} kelompok posko bernama bukan ULP (misalnya UP3, UP2D, zona) tidak punya data WO: hanya diberi regu Layanan minimal, tanpa regu Operasional: ${noWO.map((x) => esc(x.ulp)).join(', ')}.</p>` : '');
  }
  const med = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  window.poskoRegu = { draw };
})();
