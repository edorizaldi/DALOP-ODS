/* Operator Patroli GI dan pembangkit (tab Pemantauan Posko, sub tab "Operator Patroli").
   1. Semua GI dan pembangkit berkoordinat dipetakan (posko_gi.js, tools/posko/build_gi.py).
   2. Pengelompokan per UID dengan radius seragam R (km setara): titik dengan penyulang terbanyak yang belum berkelompok menjadi basis,
      semua titik belum berkelompok dalam jarak ≤ R dari basis ikut kelompoknya; diulang sampai semua titik berkelompok.
      Jarak km setara = garis lurus × faktor jalan UID (median jarak tempuh jalan ÷ garis lurus gardu → posko dari model jalan posko),
      sama seperti lokasi tanpa data rute di Optimasi Posko; waktu = km setara ÷ 40 km/jam.
   3. Operator Patroli ditempatkan di basis (GI dengan penyulang terbanyak di kelompok).
   4. Regu per shift = ⌈jumlah titik ÷ rasio patroli⌉ (rasio sama untuk semua kelompok); personel = regu × orang per regu × shift.
   Dipanggil dari posko-tab.js: window.poskoPatroli.draw(ctx). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const DEF = { R: 20, orang: 4, shift: 3, rasio: 4 };
  const FIELDS = [
    ['Pengelompokan', [['R', 'Radius kelompok (sama untuk semua wilayah)', 'km setara', 1]]],
    ['Regu Operator Patroli', [['orang', 'Personel per regu', 'orang', 1], ['shift', 'Shift per hari', 'shift', 1], ['rasio', 'Rasio patroli: titik per regu per shift', 'titik', 1]]],
  ];
  const isPLT = (t) => /^(PLT|GH)/i.test(t || '');
  let P = Object.assign({}, DEF), ctx = null, q = '', sel = -1, map = null, layer = null, baseL = null;

  function kelompok() {
    const X = window.__D.posko_gi; if (!X) return null; const { hv, eta } = ctx; const out = [];
    const byU = new Map(); X.gi.forEach(([kode, nama, tipe, uid, lat, lon, nf, lain]) => { if (!byU.has(uid)) byU.set(uid, []); byU.get(uid).push({ kode, nama, tipe, uid, lat, lon, nf, lain: lain || [], plt: isPLT(tipe) }); });
    byU.forEach((pts, uid) => {
      const e = (eta && eta[uid]) || 1.3;
      pts.sort((a, b) => b.nf - a.nf || a.plt - b.plt || a.nama.localeCompare(b.nama));
      let left = pts;
      while (left.length) {
        const b = left[0], m = [], rest = [];
        left.forEach((x) => { const d = hv(b.lat, b.lon, x.lat, x.lon) * e; if (d <= P.R + 1e-9) { x.d = d; m.push(x); } else rest.push(x); });
        m.sort((a, c) => a.d - c.d); out.push({ uid, e, b, m, n: m.length, nGI: m.filter((x) => !x.plt).length, nPL: m.filter((x) => x.plt).length, dmax: Math.max(...m.map((x) => x.d)), nf: m.reduce((s, x) => s + x.nf, 0) });
        left = rest;
      }
    });
    out.forEach((k) => { k.regu = Math.max(1, Math.ceil(k.n / P.rasio - 1e-9)); k.pers = k.regu * P.orang * P.shift; k.per = k.n / k.regu; });
    return out;
  }

  function draw(c) {
    ctx = c; const el = $('pk-patroli-b'); if (!el) return; const X = window.__D.posko_gi;
    if (!X) { el.innerHTML = '<p class="ss-note">Data GI dan pembangkit belum termuat.</p>'; return; }
    if (!el.dataset.ok) {
      el.innerHTML = `<div class="pk-kgrid"><form class="pk-kin" id="pk-pin" autocomplete="off">` +
        FIELDS.map(([h, fs]) => `<fieldset><legend>${h}</legend>` + fs.map(([k, l, s, st]) => `<label><span>${l}</span><input type="number" min="1" step="${st}" data-k="${k}" inputmode="decimal"><small>${s}</small></label>`).join('') + '</fieldset>').join('') +
        `<fieldset><legend>Batas wilayah</legend><p class="ss-note pk-pfn">Kelompok tidak melintasi batas UID.</p><button type="button" class="pk-kreset" id="pk-preset">Kembalikan nilai awal</button></fieldset></form>` +
        `<div class="pk-kout"><div class="pk-rkpi" id="pk-pkpi"></div>` +
        `<h4 class="pk-rh">Per UID <span class="ss-note" id="pk-pu-s"></span></h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab"><thead id="pk-puh"></thead><tbody id="pk-pub"></tbody></table></div>` +
        `<h4 class="pk-rh">Peta kelompok <span class="ss-note">lingkaran = radius kelompok dari basis · klik baris tabel kelompok untuk memperbesar</span></h4><div class="pk-pmap" id="pk-pmap"></div>` +
        `<h4 class="pk-rh">Per kelompok <span class="ss-note" id="pk-pk-s"></span></h4><div class="pk-rbar"><input type="search" id="pk-pq" placeholder="Cari GI, pembangkit, atau UID" aria-label="Cari GI, pembangkit, atau UID"><button type="button" class="pk-kreset" id="pk-pcsv">Unduh CSV per titik</button></div>` +
        `<div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead><tr><th>Basis Operator Patroli</th><th>Tipe</th><th>UID</th><th class="num">Penyulang basis</th><th class="num">GI</th><th class="num">Pembangkit</th><th>Anggota lain (km setara dari basis)</th><th class="num">Jarak maks (km setara)</th><th class="num">Waktu maks (menit)</th><th class="num">Titik per regu</th><th class="num">Regu per shift</th><th class="num">Personel</th></tr></thead><tbody id="pk-pkb"></tbody></table></div>` +
        `<h4 class="pk-rh">Kepekaan <span class="ss-note">total personel Operator Patroli untuk pilihan radius dan rasio patroli lain (parameter lain tetap)</span></h4><div class="pk-pdscroll"><table class="pk-pdt pk-rtab" id="pk-psens"></table></div>` +
        `<details class="pk-kapd"><summary id="pk-ptk-s">Titik tanpa koordinat</summary><div class="pk-pdscroll pk-rscroll"><table class="pk-pdt pk-rtab"><thead><tr><th>Kode aset</th><th>Nama</th><th>Tipe</th><th>UID</th></tr></thead><tbody id="pk-ptkb"></tbody></table></div></details>` +
        `<details class="pk-kapd" open><summary>Rincian data dan cara hitung</summary><div class="pk-rmeth" id="pk-pmeth"></div></details></div></div>`;
      el.dataset.ok = '1';
      const f = $('pk-pin'); const fill = () => f.querySelectorAll('[data-k]').forEach((i) => { i.value = P[i.dataset.k]; }); fill();
      f.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; const v = parseFloat(e.target.value); if (!Number.isFinite(v) || v <= 0) return; P[k] = v; sel = -1; draw(ctx); });
      $('pk-preset').addEventListener('click', () => { P = Object.assign({}, DEF); fill(); sel = -1; draw(ctx); });
      $('pk-pq').addEventListener('input', (e) => { q = e.target.value.trim().toUpperCase(); draw(ctx); });
      $('pk-pkb').addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (!r) return; sel = +r.dataset.i === sel ? -1 : +r.dataset.i; draw(ctx); });
      $('pk-pkb').addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const r = e.target.closest('[data-i]'); if (!r) return; e.preventDefault(); r.click(); });
      $('pk-pcsv').addEventListener('click', csv);
    }
    const { UIDS, UNAME, UCOL, uid } = ctx; const inU = (u) => !uid || u === uid;
    const K = (kelompok() || []).map((k, i) => ({ ...k, i })); const Ks = K.filter((k) => inU(k.uid));
    const tanpa = (X.tanpa || []).filter((x) => inU(x[3]));
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const agg = (a) => ({ gi: sum(a, (k) => k.nGI), pl: sum(a, (k) => k.nPL), n: sum(a, (k) => k.n), k: a.length, k1: a.filter((k) => k.n === 1).length, regu: sum(a, (k) => k.regu), pers: sum(a, (k) => k.pers), dmax: a.length ? Math.max(...a.map((k) => k.dmax)) : 0 });
    const T = agg(Ks);
    $('pk-patroli-sub').textContent = `${uid ? UNAME[uid] : 'Seluruh Sumkal'} · radius ${f0.format(P.R)} km setara · ${f0.format(P.orang)} orang per regu × ${f0.format(P.shift)} shift · ${f0.format(P.rasio)} titik per regu per shift`;
    const tile = (l, v, s, cl) => `<div class="pk-rtile ${cl || ''}"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
    $('pk-pkpi').innerHTML = tile('Titik GI dan pembangkit', f0.format(T.n), `${f0.format(T.gi)} GI · ${f0.format(T.pl)} pembangkit${X.aset && !uid ? ` · dari ${f0.format(X.aset)} aset` : ''}`) +
      tile('Kelompok patroli', f0.format(T.k), `rata-rata ${f1.format(T.k ? T.n / T.k : 0)} titik per kelompok`, 'op') +
      tile('Kelompok berisi 1 titik', f0.format(T.k1), `${f1.format(T.k ? (100 * T.k1) / T.k : 0)}% dari kelompok`) +
      tile('Regu per shift', f0.format(T.regu), `${f0.format(T.regu - T.k)} regu tambahan di kelompok > ${f0.format(P.rasio)} titik`, 'op') +
      tile('Personel Operator Patroli', f0.format(T.pers), `${f0.format(T.regu)} regu × ${f0.format(P.orang)} orang × ${f0.format(P.shift)} shift`, 'lay') +
      tile('Titik tanpa koordinat', f0.format(tanpa.length), 'belum masuk kelompok', tanpa.length ? 'bad' : 'ok');
    const urow = (nm, a, t, cl, uc) => `<tr class="${cl || ''}"${uc ? ` style="--uc:${uc}"` : ''}><td>${nm}</td><td class="num">${f0.format(a.gi)}</td><td class="num">${f0.format(a.pl)}</td><td class="num">${f0.format(a.n)}</td><td class="num">${f0.format(a.k)}</td><td class="num">${f0.format(a.k1)}</td><td class="num">${f0.format(a.regu)}</td><td class="num"><b>${f0.format(a.pers)}</b></td><td class="num">${f1.format(a.dmax)}</td><td class="num">${f0.format(t)}</td></tr>`;
    const rows = UIDS.filter(inU).map((u) => urow(`<span class="pk-rdot"></span>${esc(UNAME[u])}`, agg(K.filter((k) => k.uid === u)), (X.tanpa || []).filter((x) => x[3] === u).length, '', UCOL[u]));
    if (!uid) rows.push(urow('<b>Sumkal</b>', T, tanpa.length, 'pk-utot'));
    const HU = [['UID', 'wilayah; kelompok tidak melintasi batas UID'],
      ['GI', 'titik bertipe GI, GI 150 kV, GIS, GITET'],
      ['Pembangkit', 'titik bertipe PLTD, PLTU, PLTMG, PLTMH, PLTA, dan lain-lain'],
      ['Titik', 'GI + pembangkit; aset berjarak < 0,5 km dihitung 1 titik'],
      ['Kelompok', `jumlah basis: titik dengan penyulang terbanyak beserta titik lain ≤ ${f0.format(P.R)} km setara darinya`],
      ['Kelompok 1 titik', `kelompok tanpa titik lain dalam ${f0.format(P.R)} km setara`],
      ['Regu per shift', `Σ ⌈titik di kelompok ÷ ${f0.format(P.rasio)}⌉, minimal 1 per kelompok`],
      ['Personel', `regu per shift × ${f0.format(P.orang)} orang × ${f0.format(P.shift)} shift`],
      ['Jarak maks ke basis (km setara)', 'anggota terjauh dari basisnya; garis lurus × faktor jalan UID'],
      ['Tanpa koordinat', 'aset belum berkoordinat, belum dikelompokkan']];
    $('pk-puh').innerHTML = `<tr>${HU.map(([h], i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr><tr class="pk-pexp">${HU.map(([, d], i) => `<th${i ? ' class="num"' : ''}>${d}</th>`).join('')}</tr>`;
    $('pk-pub').innerHTML = rows.join('');
    $('pk-pu-s').textContent = `faktor jalan: ${UIDS.filter(inU).map((u) => `${UNAME[u]} ${f2.format((ctx.eta && ctx.eta[u]) || 1.3)}`).join(' · ')}`;
    // tabel kelompok
    const MAXR = 400; const kl = Ks.filter((k) => !q || k.uid.includes(q) || (UNAME[k.uid] || '').toUpperCase().includes(q) || k.m.some((x) => (x.nama + ' ' + x.lain.join(' ')).toUpperCase().includes(q)))
      .sort((a, b) => b.n - a.n || b.b.nf - a.b.nf);
    $('pk-pkb').innerHTML = kl.slice(0, MAXR).map((k) => `<tr class="pk-rrow${sel === k.i ? ' on' : ''}" data-i="${k.i}" tabindex="0" title="Klik untuk melihat kelompok ini di peta"><td><b>${esc(k.b.nama)}</b>${k.b.lain.length ? ` <small class="pk-plain">+ ${k.b.lain.map(esc).join(', ')}</small>` : ''}</td><td>${esc(k.b.tipe)}</td><td>${esc(UNAME[k.uid] || k.uid)}</td><td class="num">${f0.format(k.b.nf)}</td><td class="num">${f0.format(k.nGI)}</td><td class="num">${f0.format(k.nPL)}</td><td class="pk-pmem">${k.m.slice(1).map((x) => `${esc(x.nama)}${x.lain.length ? ` (+ ${x.lain.map(esc).join(', ')})` : ''} <small>${f1.format(x.d)}</small>`).join(' · ') || '–'}</td><td class="num">${f1.format(k.dmax)}</td><td class="num">${f0.format((k.dmax / 40) * 60)}</td><td class="num">${f1.format(k.per)}</td><td class="num">${f0.format(k.regu)}</td><td class="num"><b>${f0.format(k.pers)}</b></td></tr>`).join('') || '<tr><td colspan="12">Tidak ada kelompok yang cocok.</td></tr>';
    $('pk-pk-s').textContent = `${f0.format(kl.length)} kelompok${kl.length > MAXR ? ` · ${MAXR} teratas ditampilkan, semua ada di CSV` : ''} · urut jumlah titik terbanyak · klik baris untuk melihat di peta`;
    // kepekaan
    const keep = Object.assign({}, P), RS = [10, 15, 20, 25, 30, 40], QS = [2, 3, 4, 5, 6, 8];
    const tot = (R, r) => { P.R = R; P.rasio = r; return (kelompok() || []).filter((k) => inU(k.uid)).reduce((s, k) => s + k.pers, 0); };
    const kn = (R) => { P.R = R; return (kelompok() || []).filter((k) => inU(k.uid)).length; };
    let h = `<thead><tr><th>Radius (km setara)</th><th class="num">Kelompok</th>${QS.map((r) => `<th class="num">${r} titik per regu</th>`).join('')}</tr></thead><tbody>`;
    RS.forEach((R) => { h += `<tr${R === keep.R ? ' class="pk-utot"' : ''}><td>${R}</td><td class="num">${f0.format(kn(R))}</td>${QS.map((r) => `<td class="num${R === keep.R && r === keep.rasio ? ' pk-pon' : ''}">${f0.format(tot(R, r))}</td>`).join('')}</tr>`; });
    P = keep; $('pk-psens').innerHTML = h + '</tbody>';
    $('pk-ptk-s').textContent = `Titik tanpa koordinat (${f0.format(tanpa.length)}) · perlu dilengkapi di identitas GI agar ikut dikelompokkan`;
    $('pk-ptkb').innerHTML = tanpa.map((x) => `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td><td>${esc(x[2])}</td><td>${esc(UNAME[x[3]] || x[3])}</td></tr>`).join('') || '<tr><td colspan="4">Semua titik berkoordinat.</td></tr>';
    $('pk-pmeth').innerHTML =
      `<p><b>1 · Pemetaan.</b> ${f0.format(X.aset || X.gi.length)} aset GI dan pembangkit berkoordinat dari identitas GI (Hirarki Aset) menjadi ${f0.format(X.gi.length)} titik lokasi: aset dalam UID yang sama yang berjarak kurang dari 0,5 km (data ganda, atau GI dan pembangkit bersebelahan) dihitung satu titik, dengan nama dan tipe dari aset yang penyulangnya terbanyak. Jumlah penyulang per titik dari data penyulang (hx_feeder). ${f0.format((X.tanpa || []).length)} titik tanpa koordinat belum ikut dihitung. Tipe kosong dianggap GI, kecuali namanya diawali PLT.</p>` +
      `<p><b>2 · Jarak.</b> Sama seperti Optimasi Posko untuk lokasi tanpa data rute: km setara = jarak garis lurus × faktor jalan UID (median jarak tempuh jalan ÷ garis lurus gardu → posko dari model jalan, sungai, dan penyeberangan). Waktu tempuh = km setara ÷ 40 km/jam.</p>` +
      `<p><b>3 · Pengelompokan per UID, radius ${f0.format(P.R)} km setara untuk semua wilayah.</b> Titik diurutkan dari penyulang terbanyak (bila sama: GI lebih dulu dari pembangkit). Titik teratas yang belum berkelompok menjadi basis; semua titik belum berkelompok dalam ≤ ${f0.format(P.R)} km setara dari basis masuk kelompoknya. Diulang sampai semua titik berkelompok. Dengan cara ini setiap anggota paling jauh ${f0.format(P.R)} km setara dari basis, dan basis selalu titik dengan penyulang terbanyak di kelompoknya.</p>` +
      `<p><b>4 · Penempatan.</b> Regu Operator Patroli ditempatkan di basis. Di kelompok yang seluruhnya pembangkit, basisnya pembangkit dengan penyulang terbanyak.</p>` +
      `<p><b>5 · Kebutuhan personel.</b> Rasio patroli sama untuk semua kelompok: 1 regu melayani paling banyak ${f0.format(P.rasio)} titik per shift. Regu per shift = ⌈jumlah titik di kelompok ÷ ${f0.format(P.rasio)}⌉ (minimal 1). Personel = regu × ${f0.format(P.orang)} orang × ${f0.format(P.shift)} shift. Frekuensi patroli tiap titik = regu ÷ jumlah titik, sehingga setara di semua kelompok.</p>`;
    drawMap(Ks);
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
      L.circle([k.b.lat, k.b.lon], { radius: (P.R / k.e) * 1000, color: col, weight: on ? 2 : 1, opacity: dim ? 0.15 : 0.5, fillOpacity: dim ? 0.02 : 0.06, interactive: false }).addTo(layer);
      k.m.slice(1).forEach((x) => { L.polyline([[k.b.lat, k.b.lon], [x.lat, x.lon]], { color: col, weight: 1, opacity: dim ? 0.15 : 0.7, interactive: false }).addTo(layer);
        L.circleMarker([x.lat, x.lon], { radius: 3.5, color: '#fff', weight: 1, fillColor: x.plt ? '#C77700' : col, fillOpacity: dim ? 0.3 : 0.95 }).bindTooltip(`<b>${esc(x.nama)}</b><br>${esc(x.tipe)} · ${f0.format(x.nf)} penyulang<br>${f1.format(x.d)} km setara dari ${esc(k.b.nama)}`).addTo(layer); });
      L.circleMarker([k.b.lat, k.b.lon], { radius: on ? 8 : 6, color: '#fff', weight: 2, fillColor: col, fillOpacity: dim ? 0.35 : 1 }).bindTooltip(`<b>${esc(k.b.nama)}</b> · basis Operator Patroli<br>${esc(UNAME[k.uid] || k.uid)} · ${esc(k.b.tipe)} · ${f0.format(k.b.nf)} penyulang<br>${f0.format(k.n)} titik · ${f0.format(k.regu)} regu per shift · ${f0.format(k.pers)} personel`).addTo(layer);
      pts.push([k.b.lat, k.b.lon]); if (on) fb = L.latLngBounds(k.m.map((x) => [x.lat, x.lon])).pad(0.6);
    });
    if (fb) map.fitBounds(fb, { maxZoom: 12 }); else if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.05));
  }

  function csv() {
    const K = kelompok() || []; const { UNAME, uid } = ctx;
    const L2 = [['UID', 'Basis', 'Tipe basis', 'Penyulang basis', 'Titik', 'Tipe', 'Penyulang', 'Peran', 'Km setara dari basis', 'Menit dari basis', 'Titik di kelompok', 'Regu per shift', 'Personel kelompok'].join(';')];
    K.filter((k) => !uid || k.uid === uid).forEach((k) => k.m.forEach((x, j) => L2.push([UNAME[k.uid] || k.uid, k.b.nama, k.b.tipe, k.b.nf, x.nama, x.tipe, x.nf, j ? 'anggota' : 'basis', x.d.toFixed(1).replace('.', ','), ((x.d / 40) * 60).toFixed(0), k.n, k.regu, k.pers].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L2.join('\n')], { type: 'text/csv;charset=utf-8' })); a.download = 'operator_patroli_gi_pembangkit.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.poskoPatroli = { draw, invalidate: () => { if (map) map.invalidateSize(); } };
})();
