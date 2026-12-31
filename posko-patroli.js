/* Operator Patroli GI dan pembangkit (tab Pemantauan Posko, sub tab "Operator Patroli").
   1. Semua GI dan pembangkit berkoordinat dipetakan (posko_gi.js, tools/posko/build_gi.py); aset berjarak < 0,5 km = 1 titik.
   2. Pengelompokan per UID, tujuan: kelompok berisi 1 titik sesedikit mungkin.
      a. Radius awal R0 (km setara): titik dengan penyulang terbanyak yang belum berkelompok menjadi basis, semua titik belum
         berkelompok dalam ≤ R0 dari basis ikut kelompoknya; diulang sampai semua titik berkelompok.
      b. Setiap kelompok yang masih berisi 1 titik diperluas sampai radius maksimum Rmax: titik itu bergabung ke kelompok terdekat
         (radius kelompok sesudah bergabung ≤ Rmax), atau mengambil anggota bukan basis dari kelompok berisi ≥ 3 titik yang
         berjarak ≤ Rmax darinya; dipilih yang menghasilkan radius terkecil. Diulang sampai tidak ada perubahan.
      Radius efektif kelompok = jarak anggota terjauh ke basis, sehingga berbeda-beda antar kelompok dan wilayah.
      Jarak km setara = garis lurus × faktor jalan UID (model jalan posko), waktu = km setara ÷ 40 km/jam.
   3. Basis = titik dengan penyulang terbanyak di kelompok (GI didahulukan): tempat Operator Patroli.
   4. Dikunci: 1 regu per shift per kelompok, 4 personel per regu, 3 shift; personel = kelompok × 4 × 3.
   Dipanggil dari posko-tab.js: window.poskoPatroli.draw(ctx). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const REGU = 1, ORANG = 4, SHIFT = 3, PER = REGU * ORANG * SHIFT;
  const DEF = { R: 20, Rmax: 40 };
  const FIELDS = [['Pengelompokan', [['R', 'Radius awal (semua wilayah)', 'km setara', 1], ['Rmax', 'Radius maksimum untuk titik yang masih sendiri', 'km setara', 1]]]];
  const isPLT = (t) => /^(PLT|GH)/i.test(t || '');
  const ord = (a, b) => b.nf - a.nf || a.plt - b.plt || a.nama.localeCompare(b.nama);
  let P = Object.assign({}, DEF), ctx = null, q = '', fk = 'semua', sel = -1, map = null, layer = null, baseL = null;

  function titik() {
    const X = window.__D.posko_gi; if (!X) return null; const byU = new Map();
    X.gi.forEach(([kode, nama, tipe, uid, lat, lon, nf, lain]) => { if (!byU.has(uid)) byU.set(uid, []); byU.get(uid).push({ kode, nama, tipe, uid, lat, lon, nf, lain: lain || [], plt: isPLT(tipe) }); });
    return byU;
  }
  function kelompok(R0, Rmax) {
    const byU = titik(); if (!byU) return null; const { hv, eta } = ctx; const out = [];
    byU.forEach((pts0, uid) => {
      const e = (eta && eta[uid]) || 1.3, D = (a, b) => hv(a.lat, a.lon, b.lat, b.lon) * e;
      const basis = (m) => m.slice().sort(ord)[0], rad = (m) => { const b = basis(m); return Math.max(...m.map((x) => D(b, x))); };
      // a. radius awal
      let left = pts0.slice().sort(ord); const G = [];
      while (left.length) { const b = left[0], m = [], rest = []; left.forEach((x) => (D(b, x) <= R0 + 1e-9 ? m : rest).push(x)); G.push({ m }); left = rest; }
      const awal1 = G.filter((g) => g.m.length === 1).length;
      // b. perluasan kelompok berisi 1 titik sampai Rmax
      for (let ch = Rmax > R0 + 1e-9; ch;) {
        ch = false;
        for (const g of G.filter((x) => x.m.length === 1)) {
          if (!G.includes(g) || g.m.length !== 1) continue; const s = g.m[0]; let best = null;
          for (const h of G) {
            if (h === g) continue;
            if (h.m.length >= 3) { const bh = basis(h.m); for (const m of h.m) { if (m === bh) continue; const r = D(s, m); if (r <= Rmax + 1e-9 && (!best || r < best.r)) best = { r, h, m }; } }
            const r = rad(h.m.concat([s])); if (r <= Rmax + 1e-9 && (!best || r < best.r)) best = { r, h, m: null };
          }
          if (!best) continue; ch = true;
          if (best.m) { best.h.m.splice(best.h.m.indexOf(best.m), 1); g.m.push(best.m); }
          else { best.h.m.push(s); G.splice(G.indexOf(g), 1); }
        }
      }
      G.forEach((g) => {
        const b = basis(g.m); const m = g.m.map((x) => Object.assign(x, { d: D(b, x) })).sort((x, y) => (x === b ? -1 : y === b ? 1 : x.d - y.d));
        const r = Math.max(...m.map((x) => x.d));
        out.push({ uid, e, b, m, n: m.length, r, luas: r > R0 + 1e-9, nGI: m.filter((x) => !x.plt).length, nPL: m.filter((x) => x.plt).length, awal1, pers: PER });
      });
    });
    return out;
  }

  function draw(c) {
    ctx = c; const el = $('pk-patroli-b'); if (!el) return; const X = window.__D.posko_gi;
    if (!X) { el.innerHTML = '<p class="ss-note">Data GI dan pembangkit belum termuat.</p>'; return; }
    if (!el.dataset.ok) {
      el.innerHTML = `<div class="pk-kgrid"><form class="pk-kin" id="pk-pin" autocomplete="off">` +
        FIELDS.map(([h, fs]) => `<fieldset><legend>${h}</legend>` + fs.map(([k, l, s, st]) => `<label><span>${l}</span><input type="number" min="1" step="${st}" data-k="${k}" inputmode="decimal"><small>${s}</small></label>`).join('') + '</fieldset>').join('') +
        `<fieldset><legend>Regu Operator Patroli (dikunci)</legend><p class="ss-note pk-pfn">${REGU} regu per shift per kelompok · ${ORANG} personel per regu · ${SHIFT} shift = ${PER} personel per kelompok</p></fieldset>` +
        `<fieldset><legend>Batas wilayah</legend><p class="ss-note pk-pfn">Kelompok tidak melintasi batas UID.</p><button type="button" class="pk-kreset" id="pk-preset">Kembalikan nilai awal</button></fieldset></form>` +
        `<div class="pk-kout"><div class="pk-rkpi" id="pk-pkpi"></div>` +
        `<h4 class="pk-rh">Per UID <span class="ss-note" id="pk-pu-s"></span></h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab"><thead id="pk-puh"></thead><tbody id="pk-pub"></tbody></table></div><p class="ss-note pk-pleg" id="pk-pu-n"></p>` +
        `<h4 class="pk-rh">Komparasi personel: kelompok radius seragam dan kelompok diperluas <span class="ss-note">1 regu × 4 personel × 3 shift per kelompok</span></h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab"><thead id="pk-pch"></thead><tbody id="pk-pcb"></tbody></table></div>` +
        `<h4 class="pk-rh">Peta kelompok <span class="ss-note">lingkaran = radius efektif kelompok dari basis (garis putus = kelompok diperluas) · klik baris tabel kelompok untuk memperbesar</span></h4><div class="pk-pmap" id="pk-pmap"></div>` +
        `<h4 class="pk-rh">Per kelompok <span class="ss-note" id="pk-pk-s"></span></h4><div class="pk-rbar"><div class="pk-pfk" id="pk-pfk" role="group" aria-label="Saring kelompok"><button type="button" data-fk="semua">Semua</button><button type="button" data-fk="luas">Diperluas</button><button type="button" data-fk="biasa">≤ radius awal</button><button type="button" data-fk="satu">1 titik</button></div><input type="search" id="pk-pq" placeholder="Cari GI, pembangkit, atau UID" aria-label="Cari GI, pembangkit, atau UID"><button type="button" class="pk-kreset" id="pk-pcsv">Unduh CSV per titik</button></div>` +
        `<div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead><tr><th>Basis Operator Patroli</th><th>Tipe</th><th>UID</th><th class="num">Penyulang basis</th><th class="num">GI</th><th class="num">Pembangkit</th><th>Anggota lain (km setara dari basis)</th><th class="num">Radius efektif (km setara)</th><th class="num">Waktu maks (menit)</th><th class="num">Personel</th></tr></thead><tbody id="pk-pkb"></tbody></table></div>` +
        `<h4 class="pk-rh">Kepekaan radius maksimum <span class="ss-note" id="pk-psens-s"></span></h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab" id="pk-psens"></table></div>` +
        `<details class="pk-kapd"><summary id="pk-ptk-s">Titik tanpa koordinat</summary><div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead><tr><th>Kode aset</th><th>Nama</th><th>Tipe</th><th>UID</th></tr></thead><tbody id="pk-ptkb"></tbody></table></div></details>` +
        `<details class="pk-kapd" open><summary>Rincian data dan cara hitung</summary><div class="pk-rmeth" id="pk-pmeth"></div></details></div></div>`;
      el.dataset.ok = '1';
      const f = $('pk-pin'); const fill = () => f.querySelectorAll('[data-k]').forEach((i) => { i.value = P[i.dataset.k]; }); fill();
      f.addEventListener('change', (e) => { const k = e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value); if (!Number.isFinite(v) || v <= 0) { fill(); return; } P[k] = v; if (P.Rmax < P.R) { P.Rmax = P.R; fill(); } sel = -1; draw(ctx); });
      $('pk-preset').addEventListener('click', () => { P = Object.assign({}, DEF); fill(); sel = -1; draw(ctx); });
      $('pk-pq').addEventListener('input', (e) => { q = e.target.value.trim().toUpperCase(); draw(ctx); });
      $('pk-pkb').addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (!r) return; sel = +r.dataset.i === sel ? -1 : +r.dataset.i; draw(ctx); });
      $('pk-pkb').addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const r = e.target.closest('[data-i]'); if (!r) return; e.preventDefault(); r.click(); });
      $('pk-pcsv').addEventListener('click', csv);
      $('pk-pfk').addEventListener('click', (e) => { const b = e.target.closest('[data-fk]'); if (!b) return; fk = b.dataset.fk; sel = -1; draw(ctx); });
    }
    const { UIDS, UNAME, UCOL, uid } = ctx; const inU = (u) => !uid || u === uid;
    const K = (kelompok(P.R, P.Rmax) || []).map((k, i) => ({ ...k, i })); const Ks = K.filter((k) => inU(k.uid));
    const K0 = kelompok(P.R, P.R) || []; const n0 = (f) => K0.filter(f).length;
    const tanpa = (X.tanpa || []).filter((x) => inU(x[3]));
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), med = (a) => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[v.length >> 1] : 0; };
    const awal1 = (a) => { const s = new Set(); return a.reduce((t, k) => (s.has(k.uid) ? t : (s.add(k.uid), t + k.awal1)), 0); };
    const agg = (a) => ({ gi: sum(a, (k) => k.nGI), pl: sum(a, (k) => k.nPL), n: sum(a, (k) => k.n), k: a.length, k1: a.filter((k) => k.n === 1).length, k10: awal1(a), luas: a.filter((k) => k.luas).length, rmed: med(a.filter((k) => k.n > 1).map((k) => k.r)), rmax: a.length ? Math.max(...a.map((k) => k.r)) : 0, pers: a.length * PER });
    const T = agg(Ks); T.k0 = n0((k) => inU(k.uid));
    $('pk-patroli-sub').textContent = `${uid ? UNAME[uid] : 'Seluruh Sumkal'} · radius awal ${f0.format(P.R)} km setara, diperluas sampai ${f0.format(P.Rmax)} km setara untuk titik yang masih sendiri · ${REGU} regu × ${ORANG} personel × ${SHIFT} shift per kelompok`;
    const tile = (l, v, s, cl) => `<div class="pk-rtile ${cl || ''}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
    $('pk-pkpi').innerHTML = tile('Titik GI dan pembangkit', f0.format(T.n), `${f0.format(T.gi)} GI · ${f0.format(T.pl)} pembangkit${X.aset && !uid ? ` · dari ${f0.format(X.aset)} aset` : ''}`) +
      tile('Kelompok patroli', f0.format(T.k), `rata-rata ${f1.format(T.k ? T.n / T.k : 0)} titik per kelompok`, 'op') +
      tile('Kelompok berisi 1 titik', f0.format(T.k1), `${f1.format(T.k ? (100 * T.k1) / T.k : 0)}% · ${f0.format(T.k10)} bila radius seragam ${f0.format(P.R)} km`, T.k1 < T.k10 ? 'ok' : '') +
      tile('Kelompok diperluas', f0.format(T.luas), `radius efektif > ${f0.format(P.R)} km setara, maks ${f1.format(T.rmax)}`) +
      tile('Personel Operator Patroli', f0.format(T.pers), `${f0.format(T.k)} kelompok × ${ORANG} × ${SHIFT} · ${f0.format(T.k0 * PER)} tanpa perluasan (${T.pers - T.k0 * PER > 0 ? '+' : ''}${f0.format(T.pers - T.k0 * PER)})`, 'lay') +
      tile('Titik tanpa koordinat', f0.format(tanpa.length), 'belum masuk kelompok', tanpa.length ? 'bad' : 'ok');
    const HU = [['UID', ''], ['GI', 'a'], ['Pembangkit', 'b'], ['Titik', 'c = a + b'], ['Kelompok', 'd'], ['Kelompok 1 titik', 'e'], ['Kelompok diperluas', 'f : rₖ > R₀'], ['Radius efektif median (km setara)', 'med(rₖ)'], ['Radius efektif maks (km setara)', 'maks(rₖ) ≤ Rₘ'], ['Personel', 'g = d × 4 × 3'], ['Tanpa koordinat', 'i']];
    $('pk-puh').innerHTML = `<tr>${HU.map(([h], i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr><tr class="pk-pexp">${HU.map(([, d], i) => `<th${i ? ' class="num"' : ''}>${d}</th>`).join('')}</tr>`;
    const urow = (nm, a, t, cl, uc) => { return `<tr class="${cl || ''}"${uc ? ` style="--uc:${uc}"` : ''}><td>${nm}</td><td class="num">${f0.format(a.gi)}</td><td class="num">${f0.format(a.pl)}</td><td class="num">${f0.format(a.n)}</td><td class="num">${f0.format(a.k)}</td><td class="num"><b>${f0.format(a.k1)}</b></td><td class="num">${f0.format(a.luas)}</td><td class="num">${f1.format(a.rmed)}</td><td class="num">${f1.format(a.rmax)}</td><td class="num"><b>${f0.format(a.pers)}</b></td><td class="num">${f0.format(t)}</td></tr>`; };
    const crow = (nm, a, cl, uc, k0) => { const g0 = k0 * PER, dg = a.pers - g0, kb = a.k - a.luas - a.k1, sg = dg < 0 ? 'pk-pdn' : dg > 0 ? 'pk-pup' : '';
      return `<tr class="${cl || ''}"${uc ? ` style="--uc:${uc}"` : ''}><td>${nm}</td><td class="num">${f0.format(k0)}</td><td class="num">${f0.format(a.k10)}</td><td class="num">${f0.format(g0)}</td>` +
        `<td class="num pk-pcmp">${f0.format(kb * PER)} <small>(${f0.format(kb)})</small></td><td class="num pk-pcmp">${f0.format(a.luas * PER)} <small>(${f0.format(a.luas)})</small></td><td class="num pk-pcmp">${f0.format(a.k1 * PER)} <small>(${f0.format(a.k1)})</small></td><td class="num pk-pcmp"><b>${f0.format(a.pers)}</b> <small>(${f0.format(a.k)})</small></td>` +
        `<td class="num ${sg}">${dg > 0 ? '+' : ''}${f0.format(dg)}</td><td class="num ${sg}">${g0 ? (dg > 0 ? '+' : '') + f1.format((100 * dg) / g0) + '%' : '–'}</td></tr>`; };
    const rows = UIDS.filter(inU).map((u) => urow(`<span class="pk-rdot"></span>${esc(UNAME[u])}`, agg(K.filter((k) => k.uid === u)), (X.tanpa || []).filter((x) => x[3] === u).length, '', UCOL[u]));
    if (!uid) rows.push(urow('<b>Sumkal</b>', T, tanpa.length, 'pk-utot'));
    $('pk-pub').innerHTML = rows.join('');
    const HC = ['UID', ['Kelompok', 'd₀'], ['Kelompok 1 titik', 'e₀'], ['Personel', 'g₀ = d₀ × 4 × 3'], [`Kelompok ≤ ${f0.format(P.R)} km`, 'g₁ = (d − f − e) × 12'], ['Kelompok diperluas', 'g₂ = f × 12'], ['Kelompok 1 titik', 'g₃ = e × 12'], ['Total', 'g = g₁ + g₂ + g₃'], ['Selisih personel', 'Δ = g − g₀'], ['Selisih (%)', 'Δ ÷ g₀']];
    $('pk-pch').innerHTML = `<tr><th rowspan="3">UID</th><th colspan="3" class="pk-pgrp">Kelompok radius seragam ${f0.format(P.R)} km setara</th><th colspan="4" class="pk-pgrp pk-pcmp">Skema kelompok diperluas sampai ${f0.format(P.Rmax)} km setara: personel (jumlah kelompok)</th><th colspan="2" class="pk-pgrp">Perbandingan</th></tr><tr>${HC.slice(1).map(([h], i) => `<th class="num${i >= 3 && i <= 6 ? ' pk-pcmp' : ''}">${h}</th>`).join('')}</tr><tr class="pk-pexp">${HC.slice(1).map(([, d], i) => `<th class="num${i >= 3 && i <= 6 ? ' pk-pcmp' : ''}">${d}</th>`).join('')}</tr>`;
    const cr = UIDS.filter(inU).map((u) => crow(`<span class="pk-rdot"></span>${esc(UNAME[u])}`, agg(K.filter((k) => k.uid === u)), '', UCOL[u], n0((k) => k.uid === u)));
    if (!uid) cr.push(crow('<b>Sumkal</b>', T, 'pk-utot', '', T.k0));
    $('pk-pcb').innerHTML = cr.join('');
    $('pk-pu-s').textContent = `faktor jalan: ${UIDS.filter(inU).map((u) => `${UNAME[u]} ${f2.format((ctx.eta && ctx.eta[u]) || 1.3)}`).join(' · ')}`;
    $('pk-pu-n').innerHTML = `rₖ = radius efektif kelompok = maks(j × k) anggota ke basis · j = jarak garis lurus · k = faktor jalan UID · R₀ = ${f0.format(P.R)} km setara · Rₘ = ${f0.format(P.Rmax)} km setara · d₀ = kelompok bila semua kelompok memakai radius seragam R₀ tanpa perluasan · 12 = 1 regu × 4 personel × 3 shift`;
    // tabel kelompok
    document.querySelectorAll('#pk-pfk [data-fk]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fk === fk)));
    const okF = (k) => fk === 'semua' || (fk === 'luas' && k.luas) || (fk === 'biasa' && !k.luas && k.n > 1) || (fk === 'satu' && k.n === 1);
    const MAXR = 400; const kl = Ks.filter(okF).filter((k) => !q || k.uid.includes(q) || (UNAME[k.uid] || '').toUpperCase().includes(q) || k.m.some((x) => (x.nama + ' ' + x.lain.join(' ')).toUpperCase().includes(q)))
      .sort(fk === 'luas' ? (a, b) => b.r - a.r : (a, b) => b.n - a.n || b.b.nf - a.b.nf);
    $('pk-pkb').innerHTML = kl.slice(0, MAXR).map((k) => `<tr class="pk-rrow${sel === k.i ? ' on' : ''}" data-i="${k.i}" tabindex="0" title="Klik untuk melihat kelompok ini di peta"><td><b>${esc(k.b.nama)}</b>${k.b.lain.length ? ` <small class="pk-plain">+ ${k.b.lain.map(esc).join(', ')}</small>` : ''}</td><td>${esc(k.b.tipe)}</td><td>${esc(UNAME[k.uid] || k.uid)}</td><td class="num">${f0.format(k.b.nf)}</td><td class="num">${f0.format(k.nGI)}</td><td class="num">${f0.format(k.nPL)}</td><td class="pk-pmem">${k.m.slice(1).map((x) => { const t = `${esc(x.nama)}${x.lain.length ? ` (+ ${x.lain.map(esc).join(', ')})` : ''} <small>${f1.format(x.d)}</small>`; return x.d > P.R + 1e-9 ? `<span class="pk-pfar" title="lebih dari ${f0.format(P.R)} km setara dari basis: masuk lewat perluasan">${t}</span>` : t; }).join(' · ') || '–'}</td><td class="num">${k.n > 1 ? f1.format(k.r) : '–'}${k.luas ? ' <small class="pk-pluas">diperluas</small>' : ''}</td><td class="num">${k.n > 1 ? f0.format((k.r / 40) * 60) : '–'}</td><td class="num"><b>${f0.format(k.pers)}</b></td></tr>`).join('') || '<tr><td colspan="10">Tidak ada kelompok yang cocok.</td></tr>';
    $('pk-pk-s').textContent = `${f0.format(kl.length)} kelompok${kl.length > MAXR ? ` · ${MAXR} teratas ditampilkan, semua ada di CSV` : ''} · ${fk === 'luas' ? 'urut radius efektif terbesar' : 'urut jumlah titik terbanyak'} · anggota berlatar kuning = lebih dari ${f0.format(P.R)} km setara dari basis · klik baris untuk melihat di peta`;
    // kepekaan radius maksimum
    const RM = [...new Set([P.R, 30, 40, 50, 60, 80, P.Rmax])].filter((r) => r >= P.R).sort((a, b) => a - b);
    let h = `<thead><tr><th>Radius maksimum (km setara)</th><th class="num">Kelompok</th><th class="num">Kelompok 1 titik</th><th class="num">Kelompok diperluas</th><th class="num">Radius efektif maks (km setara)</th><th class="num">Waktu maks (menit)</th><th class="num">Personel</th></tr></thead><tbody>`;
    RM.forEach((r) => { const a = agg((kelompok(P.R, r) || []).filter((k) => inU(k.uid))); h += `<tr${r === P.Rmax ? ' class="pk-utot"' : ''}><td>${f0.format(r)}${r === P.R ? ' (tanpa perluasan)' : ''}</td><td class="num">${f0.format(a.k)}</td><td class="num">${f0.format(a.k1)}</td><td class="num">${f0.format(a.luas)}</td><td class="num">${f1.format(a.rmax)}</td><td class="num">${f0.format((a.rmax / 40) * 60)}</td><td class="num">${f0.format(a.pers)}</td></tr>`; });
    $('pk-psens').innerHTML = h + '</tbody>'; $('pk-psens-s').textContent = `radius awal tetap ${f0.format(P.R)} km setara · makin besar radius maksimum, makin sedikit kelompok 1 titik tetapi titik makin jauh dari basis`;
    $('pk-ptk-s').textContent = `Titik tanpa koordinat (${f0.format(tanpa.length)}) · perlu dilengkapi di identitas GI agar ikut dikelompokkan`;
    $('pk-ptkb').innerHTML = tanpa.map((x) => `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td><td>${esc(x[2])}</td><td>${esc(UNAME[x[3]] || x[3])}</td></tr>`).join('') || '<tr><td colspan="4">Semua titik berkoordinat.</td></tr>';
    $('pk-pmeth').innerHTML =
      `<p><b>1 · Pemetaan.</b> ${f0.format(X.aset || X.gi.length)} aset GI dan pembangkit berkoordinat dari identitas GI (Hirarki Aset) menjadi ${f0.format(X.gi.length)} titik lokasi: aset dalam UID yang sama yang berjarak kurang dari 0,5 km (data ganda, atau GI dan pembangkit bersebelahan) dihitung satu titik. Jumlah penyulang per titik dari data penyulang (hx_feeder). ${f0.format((X.tanpa || []).length)} titik tanpa koordinat belum ikut dihitung.</p>` +
      `<p><b>2 · Jarak.</b> Sama seperti Optimasi Posko untuk lokasi tanpa data rute: km setara = jarak garis lurus × faktor jalan UID (median jarak tempuh jalan ÷ garis lurus gardu → posko dari model jalan, sungai, dan penyeberangan). Waktu tempuh = km setara ÷ 40 km/jam.</p>` +
      `<p><b>3 · Pengelompokan awal, radius ${f0.format(P.R)} km setara.</b> Per UID, titik diurutkan dari penyulang terbanyak (bila sama: GI lebih dulu). Titik teratas yang belum berkelompok menjadi basis; semua titik belum berkelompok dalam ≤ ${f0.format(P.R)} km setara masuk kelompoknya. Diulang sampai semua titik berkelompok.</p>` +
      `<p><b>4 · Perluasan untuk mengurangi kelompok 1 titik.</b> Setiap titik yang masih sendiri dicarikan pasangan dalam radius sampai ${f0.format(P.Rmax)} km setara: bergabung ke kelompok terdekat (radius kelompok sesudah bergabung ≤ ${f0.format(P.Rmax)} km setara), atau mengambil anggota bukan basis dari kelompok berisi 3 titik atau lebih. Dipilih yang radiusnya paling kecil, diulang sampai tidak ada perubahan. Karena itu radius efektif kelompok berbeda-beda: kelompok di wilayah padat tetap ≤ ${f0.format(P.R)} km setara, kelompok di wilayah jarang lebih besar. Titik yang tetap sendiri tidak punya titik lain dalam ${f0.format(P.Rmax)} km setara.</p>` +
      `<p><b>5 · Penempatan.</b> Basis = titik dengan penyulang terbanyak di kelompok (dihitung ulang sesudah perluasan); di sinilah regu Operator Patroli ditempatkan.</p>` +
      `<p><b>6 · Personel (dikunci).</b> ${REGU} regu per shift per kelompok, ${ORANG} personel per regu, ${SHIFT} shift: personel = kelompok × ${ORANG} × ${SHIFT} = kelompok × ${PER}.</p>`;
    drawMap(Ks.filter(okF));
  }

  function drawMap(Ks) {
    const box = $('pk-pmap'); if (!box) return;
    if (!window.L || !window.L.map) { box.innerHTML = '<p class="ss-note" style="padding:12px">Pustaka peta (Leaflet) tidak dapat dimuat.</p>'; return; }
    if (!map) {
      map = L.map(box, { zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 4, maxZoom: 16 }).setView([-0.8, 107], 5);
      L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map); layer = L.layerGroup().addTo(map);
    }
    const b0 = ctx.base; if (b0 && (!baseL || baseL._u !== b0.u)) { if (baseL) map.removeLayer(baseL); baseL = L.tileLayer(b0.u, { attribution: b0.a, maxZoom: 18, maxNativeZoom: b0.max, crossOrigin: true }).addTo(map); baseL._u = b0.u; }
    map.invalidateSize(); layer.clearLayers(); const { UCOL, UNAME } = ctx; const pts = []; let fb = null;
    Ks.forEach((k) => {
      const col = UCOL[k.uid] || '#555', on = sel === k.i, dim = sel >= 0 && !on;
      if (k.n > 1) L.circle([k.b.lat, k.b.lon], { radius: (k.r / k.e) * 1000, color: col, weight: on ? 2 : 1, dashArray: k.luas ? '4 4' : null, opacity: dim ? 0.15 : 0.55, fillOpacity: dim ? 0.02 : 0.06, interactive: false }).addTo(layer);
      k.m.slice(1).forEach((x) => { L.polyline([[k.b.lat, k.b.lon], [x.lat, x.lon]], { color: col, weight: 1, opacity: dim ? 0.15 : 0.7, interactive: false }).addTo(layer);
        L.circleMarker([x.lat, x.lon], { radius: 3.5, color: '#fff', weight: 1, fillColor: x.plt ? '#C77700' : col, fillOpacity: dim ? 0.3 : 0.95 }).bindTooltip(`<b>${esc(x.nama)}</b><br>${esc(x.tipe)} · ${f0.format(x.nf)} penyulang<br>${f1.format(x.d)} km setara dari ${esc(k.b.nama)}`).addTo(layer); });
      L.circleMarker([k.b.lat, k.b.lon], { radius: on ? 8 : 6, color: k.n === 1 ? '#B3261E' : '#fff', weight: 2, fillColor: col, fillOpacity: dim ? 0.35 : 1 }).bindTooltip(`<b>${esc(k.b.nama)}</b> · basis Operator Patroli<br>${esc(UNAME[k.uid] || k.uid)} · ${esc(k.b.tipe)} · ${f0.format(k.b.nf)} penyulang<br>${f0.format(k.n)} titik${k.n > 1 ? ` · radius efektif ${f1.format(k.r)} km setara` : ' · tidak ada titik lain dalam radius maksimum'} · ${f0.format(k.pers)} personel`).addTo(layer);
      pts.push([k.b.lat, k.b.lon]); if (on) fb = L.latLngBounds(k.m.map((x) => [x.lat, x.lon])).pad(0.6);
    });
    if (fb) map.fitBounds(fb, { maxZoom: 12 }); else if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.05));
  }

  function csv() {
    const K = kelompok(P.R, P.Rmax) || []; const { UNAME, uid } = ctx;
    const L2 = [['UID', 'Basis', 'Tipe basis', 'Penyulang basis', 'Titik', 'Tipe', 'Penyulang', 'Aset lain di lokasi', 'Peran', 'Km setara dari basis', 'Menit dari basis', 'Titik di kelompok', 'Radius efektif kelompok (km setara)', 'Diperluas', 'Personel kelompok'].join(';')];
    K.filter((k) => !uid || k.uid === uid).forEach((k) => k.m.forEach((x, j) => L2.push([UNAME[k.uid] || k.uid, k.b.nama, k.b.tipe, k.b.nf, x.nama, x.tipe, x.nf, x.lain.join(', '), j ? 'anggota' : 'basis', x.d.toFixed(1).replace('.', ','), ((x.d / 40) * 60).toFixed(0), k.n, k.r.toFixed(1).replace('.', ','), k.luas ? 'ya' : 'tidak', k.pers].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L2.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'operator_patroli_gi_pembangkit.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.poskoPatroli = { draw, invalidate: () => { if (map) map.invalidateSize(); } };
})();
