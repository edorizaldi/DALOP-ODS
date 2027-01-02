/* Optimasi by Google Maps (sub tab Pemantauan Posko): hasil optimasi dengan waktu tempuh yang dikoreksi Google Maps,
   posko baru seminimal mungkin dengan semua gardu, desa lisdes s.d. 2029 dan pembangkit terlayani, serta komparasinya dengan halaman Optimasi Posko.
   Data: posko_gmaps.js (hasil hitung, bukan dihitung di browser). Dipanggil dari posko-tab.js: window.poskoGmaps.draw(ctx).
   Komparasi: waktu tempuh Optimasi Posko dikalikan faktor koreksi yang sama (kepadatan gardu × UID) supaya kedua skema setara. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }), f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), f2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const VER = '20270102f', LS = 30;
  const S = { sk: 'semua', tab: 'baru', u: '', q: '', dq: '', sort: { k: 'uid', d: 1 }, lain: false, titik: false };
  let C = null, st = 0, map = null, moves = [], anim = 0, key = '', items = [], marks = [];
  const need = () => { if (window.__D && window.__D.posko_gmaps) return true; if (st) return false; st = 1; const s = document.createElement('script'); s.src = 'posko_gmaps.js?v=' + VER; s.onload = () => { st = 2; if (C) draw(C); }; s.onerror = () => { st = 0; s.remove(); $('pk-gm-msg').textContent = 'Gagal memuat posko_gmaps.js. Muat ulang halaman (Ctrl/Cmd + Shift + R).'; }; document.head.appendChild(s); return false; };
  const J = () => window.__D.posko_gmaps, sken = () => J().sken.find((x) => x.k === S.sk);
  const scope = () => S.u || C.uid, us = (u) => (u ? [u] : C.UIDS), nm = (u) => (u ? C.UNAME[u] : 'Sumkal');
  const pc = (a, b) => (b ? a / b * 100 : 0), sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f1.format(Math.abs(v));

  // lokasi pada skenario: [lat, lon, uid, alasan (0 jangkauan, 1 batas beban), posko asal (-1 = posko baru), gardu, menit, laporan per hari, gardu yang tadinya di luar radius, porsi perkiraan, kab/kota, posko terdekat, 1 = relokasi beda pulau, gardu lisdes, pembangkit]
  const site = (x, i) => ({ i, lat: x[0], lon: x[1], uid: J().uid[x[2]], beban: !!x[3], from: x[4], n: x[5], t: x[6], wo: x[7], luar: x[8], est: x[9], kab: C.short(x[10]), near: x[11], laut: !!x[12], lis: x[13], pb: x[14], tot: x[5] + x[13] + x[14] });
  const sites = () => { const k = sken(); return k._s || (k._s = k.sites.map(site)); };

  // ringkasan satu cakupan untuk hasil Google Maps
  function sumG(u) {
    const B = J().base, k = sken(), U = us(u); const a = (f) => U.reduce((s, x) => s + f(x), 0); const L = sites().filter((x) => !u || x.uid === u); const ps = C.D.posko.filter((p) => !u || p.uid === u);
    const n = a((x) => B[x][0]), kn = a((x) => B[x][3]); const l0 = ps.map((p) => J().load0[p.i]), l1 = ps.map((p) => k.load[p.i]).concat(L.map((x) => x.n));
    const baru = L.filter((x) => x.from < 0).length;
    return { n, j0: a((x) => B[x][1]), j1: a((x) => k.per[x][0]), c0: a((x) => B[x][2]), c1: a((x) => k.per[x][1]), t0: a((x) => B[x][4]) / kn, t1: a((x) => k.per[x][2]) / kn, p0: ps.length, p1: ps.length + baru, baru, rel: L.length - baru, z0: l0.filter((v) => !v).length, z1: L.filter((x) => x.from >= 0 && !J().load0[x.from]).length, m0: Math.max(...l0), m1: Math.max(...l1), o0: l0.filter((v) => v > J().tinggi).length, o1: l1.filter((v) => v > J().tinggi).length,
      ln: a((x) => B[x][5]), l0: a((x) => B[x][6]), l1: a((x) => k.per[x][4]), bn: a((x) => B[x][7]), b0: a((x) => B[x][8]), b1: a((x) => k.per[x][5]) };
  }
  // ringkasan Optimasi Posko (pilihan radius dan posko berdekatan yang sedang dipakai) dengan waktu tempuh yang dikoreksi sama
  function sumO() {
    const { D, O } = C; if (O._gm) return O._gm; const g = C.gardu(), rt = C.rtDist(D, O), PL = C.poskoSesudah(D, O).L; const KI = { 15: 0, 20: 1, 30: 2, 40: 3 }, kal = J().kal, fu = J().fu;
    const per = {}; C.UIDS.forEach((u) => { per[u] = { c: 0, s: 0, kn: 0, l: 0, b: 0 }; }); const load = new Int32Array(PL.length); const R = C.rgKp();
    for (let k = 0; k < g.n; k++) { const u = C.UIDS[g.uid[k]], o = per[u], x = PL[rt.a1[k]]; const kira = x && x.src !== 'ada' && !(x.t && x.t.jalan); const t = rt.t1[k] * kal[KI[R[k]]][kira ? 6 : 3] * fu[u];
      if (rt.a1[k] >= 0) { load[rt.a1[k]]++; if (t <= LS) o.c++; } if (O.nd[k] >= 0) { o.s += t; o.kn++; } }
    // desa lisdes dan pembangkit: terlayani bila dalam radius posko yang tetap di lokasinya, atau gardu terdekatnya (≤ 3 km) dalam jangkauan posko
    const st0 = {}; for (let k = 0; k < g.n; k++) if (g.li[k] === 0) st0[C.UIDS[g.uid[k]]] = k; const tetap = new Set(PL.filter((x) => x.src === 'ada').map((x) => x.pi));
    J().titik.forEach((x) => { const u = J().uid[x[3]]; let ok = x[13].some((p) => tetap.has(p)); if (!ok && x[8] >= 0) ok = rt.d1[st0[J().uid[x[9]]] + x[8]] + x[10] <= x[5]; if (ok) per[u][x[2] ? 'b' : 'l'] += x[4]; });
    return (O._gm = { per, load, PL });
  }
  function sumOu(u) {
    const A = sumO(), U = us(u), { D, O } = C; const a = (f) => U.reduce((s, x) => s + A.per[x][f], 0); const l = A.PL.map((x, i) => [x.uid, A.load[i]]).filter((x) => !u || x[0] === u).map((x) => x[1]); const Z = C.optSummary(D, O, u, 2026);
    return { j1: Z.nJ1, c1: a('c'), t1: a('s') / a('kn'), p1: Z.nP1, baru: Z.baru, rel: Z.nM, m1: Math.max(...l), o1: l.filter((v) => v > J().tinggi).length, l1: a('l'), b1: a('b') };
  }

  function drawKpi() {
    const s = sumG(scope()), k = sken();
    $('pk-gm-sum').innerHTML = [
      ['Gardu terlayani posko', `${f1.format(pc(s.j1, s.n))}%`, s.n === s.j1 ? `semua ${f0.format(s.n)} gardu; sebelum ${f0.format(s.n - s.j0)} di luar radius` : `${f0.format(s.n - s.j1)} gardu di luar radius (sebelum ${f0.format(s.n - s.j0)})`, 'good', 'Gardu terlayani bila jarak tempuhnya ke posko tidak lebih dari radius sesuai kepadatan gardu (15–40 km).'],
      ['Posko baru', `+${f0.format(s.baru)}`, `total ${f0.format(s.p0)} → ${f0.format(s.p1)} posko`, '', 'Jumlah posko baru dibuat sesedikit mungkin: lokasi yang kekurangan lebih dulu diisi posko yang gardunya bisa dilayani posko lain.'],
      ['Posko direlokasi', f0.format(s.rel), `${f0.format(s.z1)} dari ${f0.format(s.z0)} posko yang sebelumnya 0 gardu`, '', 'Posko yang sebelumnya 0 gardu didahulukan untuk dipindah. Relokasi di UID yang sama, paling jauh 100 km garis lurus; posko 0 gardu boleh pindah ke mana saja di UID-nya. Posko bernama ULP dan posko terakhir di satu ULP tidak dipindah. Posko 0 gardu tetap di tempatnya hanya bila satu-satunya yang menjangkau gardu, lisdes atau pembangkit di sana.'],
      ['Lisdes s.d. 2029', s.ln ? `${f1.format(pc(s.l1, s.ln))}%` : '–', s.ln ? `${f0.format(s.l1)} dari ${f0.format(s.ln)} gardu lisdes; sebelum ${f0.format(s.l0)}` : 'tidak ada desa lisdes', s.l1 === s.ln ? 'good' : 'warn', 'Gardu rencana listrik desa 2027–2029 yang masuk radius posko.'],
      ['Pembangkit', s.bn ? `${f1.format(pc(s.b1, s.bn))}%` : '–', s.bn ? `${f0.format(s.b1)} dari ${f0.format(s.bn)} pembangkit; sebelum ${f0.format(s.b0)}` : 'tidak ada pembangkit', s.b1 === s.bn ? 'good' : 'warn', `Pembangkit (PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH) yang masuk radius posko. ${J().pbTanpa} pembangkit tanpa koordinat belum dihitung.`],
      ['Posko beban tinggi', f0.format(s.o1), `lebih dari ${J().tinggi} gardu; sebelum ${f0.format(s.o0)}, tertinggi ${f0.format(s.m1)} gardu`, 'warn', `Jumlah gardu per posko tidak dibatasi. Posko yang melayani lebih dari ${J().tinggi} gardu ditandai dan diberi usulan tambahan yantek; sebagian sudah dibantu relokasi posko ke daerahnya.`],
      ['Rata-rata waktu tempuh', `${f1.format(s.t1)} menit`, `${sg(s.t1 - s.t0)} menit; ≤ 30 menit ${f1.format(pc(s.c0, s.n))}% → ${f1.format(pc(s.c1, s.n))}%`, s.t1 <= s.t0 + 0.05 ? 'good' : 'warn', 'Sekali jalan, mobil, sudah dikoreksi Google Maps; tiap gardu dihitung sama. Hanya gardu yang sebelum optimasi punya posko dalam 50 km, supaya sebelum dan sesudah sebanding.'],
    ].map(([l, v, s2, c, pop]) => `<div class="pk-k ${c}" data-pop="${esc(pop)}" tabindex="0"><span>${esc(l)}</span><b>${v}</b><small>${esc(s2)}</small></div>`).join('');
    $('pk-gm-sk').value = k.k;
  }
  function drawUid() {
    const row = (u, lab, cls) => { const s = sumG(u), jb = pc(s.j0, s.n), ja = pc(s.j1, s.n); return `<tr data-gu="${u}" class="${cls}" tabindex="0" title="Klik untuk menampilkan detail ${esc(nm(u))}"><td>${lab}</td><td class="num">${f0.format(s.n)}</td><td class="num" title="sesudah optimasi ${f0.format(s.p1)} posko">${f0.format(s.p0)}</td><td class="num">${f1.format(jb)}%</td><td class="num ${ja > jb + 0.05 ? 'pk-good' : ''}">${f1.format(ja)}%</td><td class="num">${f1.format(s.t0)}</td><td class="num ${s.t1 < s.t0 - 0.05 ? 'pk-good' : ''}">${f1.format(s.t1)}</td></tr>`; };
    $('pk-gm-uid').innerHTML = '<tr><th>UID</th><th class="num">Total gardu</th><th class="num">Total posko</th><th class="num">Gardu terjang­kau before</th><th class="num">Gardu terjang­kau after</th><th class="num">Waktu tempuh before (menit)</th><th class="num">Waktu tempuh after (menit)</th></tr>' +
      us(C.uid).map((u) => row(u, `<span class="pk-un" style="--uc:${C.UCOL[u]}"><i></i>${esc(C.UNAME[u])}</span>`, S.u === u ? 'sel' : '')).join('') + (C.uid ? '' : row('', '<b>Sumkal</b>', `pk-tot${S.u ? '' : ' sel'}`));
  }
  const pn = (i) => C.D.posko[i] || {};
  // posko beban tinggi: yantek dibutuhkan = rasio yantek per gardu UID × gardu dilayani
  const hot = (u) => { const k = sken(), L = []; C.D.posko.forEach((p) => { const n = k.load[p.i]; if (n > J().tinggi && (!u || p.uid === u)) L.push({ hot: 1, nama: p.nama, ulp: p.ulp, uid: p.uid, lat: p.lat, lon: p.lon, n, t: k.t[p.i], wo: k.wo[p.i], yt: p.yt, g0: J().load0[p.i], kab: p.kab ? C.short(p.kab.n) : '' }); });
    sites().forEach((x) => { if (x.n > J().tinggi && (!u || x.uid === u)) L.push({ hot: 1, nama: x.from < 0 ? 'Posko baru ' + x.kab : pn(x.from).nama, ulp: x.from < 0 ? '' : 'pindah ke ' + x.kab, uid: x.uid, lat: x.lat, lon: x.lon, n: x.n, t: x.t, wo: x.wo, yt: x.from < 0 ? 0 : pn(x.from).yt, g0: null, kab: x.kab }); });
    L.forEach((x) => { x.need = Math.ceil(J().rasio[x.uid] * x.n); x.add = Math.max(0, x.need - x.yt); x.pecah = Math.ceil(x.n / J().tinggi) - 1; }); return L.sort((a, b) => b.n - a.n); };
  function drawList() {
    const u = scope(), A = sites().filter((x) => !u || x.uid === u); const N = { baru: A.filter((x) => x.from < 0), relok: A.filter((x) => x.from >= 0), hot: hot(u) };
    $('pk-gm-cats').innerHTML = [['baru', 'Posko baru'], ['relok', 'Relokasi'], ['hot', 'Beban tinggi']].map(([k, l]) => `<button type="button" class="ss-chip" data-gt="${k}" aria-pressed="${S.tab === k}">${l} <em>${f0.format(N[k].length)}</em></button>`).join('');
    $('pk-gm-h').textContent = `${{ baru: 'Detail posko baru', relok: 'Detail relokasi', hot: 'Detail posko beban tinggi' }[S.tab]} · ${nm(u)}`;
    const q = S.q.toLowerCase(); items = N[S.tab].filter((x) => !q || [x.kab, C.UNAME[x.uid], x.nama, x.ulp, pn(x.from).nama, pn(x.from).ulp, pn(x.near).nama].join(' ').toLowerCase().includes(q));
    $('pk-gm-thead').innerHTML = `<tr><th>${S.tab === 'baru' ? 'Lokasi posko baru' : 'Posko → lokasi tujuan'}</th><th class="num" title="gardu saat ini, gardu lisdes s.d. 2029 dan pembangkit">Gardu dilayani</th><th class="num" title="rata-rata sekali jalan">Waktu (menit)</th></tr>`;
    const why = (x) => { if (x.beban) return 'membantu posko beban tinggi di sekitarnya'; const a = [x.luar ? `${f0.format(x.luar)} gardu di luar radius` : '', x.lis ? `${f0.format(x.lis)} gardu lisdes` : '', x.pb ? `${f0.format(x.pb)} pembangkit` : ''].filter(Boolean); return a.length ? 'menjangkau ' + a.join(', ') : 'menggantikan jangkauan posko yang pindah'; };
    if (S.tab === 'hot') { $('pk-gm-thead').innerHTML = '<tr><th>Posko</th><th class="num">Gardu dilayani</th><th class="num" title="yantek dibutuhkan − yantek saat ini">Usulan tambah yantek</th></tr>';
      $('pk-gm-tbody').innerHTML = items.map((x, i) => `<tr data-gi="${i}" tabindex="0"><td><b>${esc(x.nama)}</b><small class="pk-l2">${esc(C.UNAME[x.uid])}${x.ulp ? ' · ' + esc(x.ulp) : ''} · ± ${f1.format(x.wo)} laporan per hari</small><small class="pk-l2">yantek ${f0.format(x.yt)}, dibutuhkan ${f0.format(x.need)}</small><small class="pk-l2 pk-tuj">alternatif: bagi dengan ${f0.format(x.pecah)} posko tambahan</small></td><td class="num"><b>${f0.format(x.n)}</b></td><td class="num">${x.add ? '+' + f0.format(x.add) : 'cukup'}</td></tr>`).join('') || '<tr><td colspan="3" class="pk-muted">Tidak ada data.</td></tr>';
      $('pk-gm-count').textContent = `${f0.format(items.length)} posko · usulan +${f0.format(items.reduce((a, x) => a + x.add, 0))} yantek`; return; }
    $('pk-gm-tbody').innerHTML = items.map((x, i) => `<tr data-gi="${i}" tabindex="0"><td>${x.from < 0 ? `<b>${esc(x.kab)}</b><small class="pk-l2">${esc(C.UNAME[x.uid])} · ${x.lat.toFixed(4)}, ${x.lon.toFixed(4)}</small><small class="pk-l2">posko terdekat ${esc(pn(x.near).nama)}</small>` : `<b>${esc(pn(x.from).nama)}</b><small class="pk-l2">${esc(C.UNAME[x.uid])} · ${esc(pn(x.from).ulp || '–')}</small><small class="pk-l2 pk-tuj">→ ${esc(x.kab)} · <b>${f1.format(km(x))} km</b>${x.laut ? ' · beda pulau' : ''}</small>`}<small class="pk-l2">${why(x)}${x.from >= 0 && !J().load0[x.from] ? ' · sebelumnya 0 gardu' : ''}</small></td><td class="num"><b>${f0.format(x.tot)}</b></td><td class="num">${x.t == null ? '–' : f1.format(x.t)}</td></tr>`).join('') || '<tr><td colspan="3" class="pk-muted">Tidak ada data.</td></tr>';
    $('pk-gm-count').textContent = `${f0.format(items.length)} lokasi`;
  }
  const km = (x) => C.hv(pn(x.from).lat, pn(x.from).lon, x.lat, x.lon);
  const tip = (h, r) => `<b>${esc(h)}</b>` + r.filter(Boolean).map((t) => `<br>${esc(t)}`).join('');
  // ---------- peta: Google Maps bila ada API key, selain itu Leaflet (peta dasar halaman Optimasi Posko) ----------
  // key: gmapsKey di config.js (semua pembaca) atau yang ditempel di halaman ini (hanya browser itu). Key peta memang terlihat oleh pembaca,
  // jadi wajib dibatasi ke alamat dashboard (HTTP referrer) dan ke Maps JavaScript API di Google Cloud Console.
  const KS = 'pk-gmaps-key', cfgKey = () => ((window.SS_CONFIG || {}).gmapsKey || '').trim();
  const locKey = () => { try { return localStorage.getItem(KS) || ''; } catch (e) { return ''; } }, setLoc = (v) => { try { if (v) localStorage.setItem(KS, v); else localStorage.removeItem(KS); } catch (e) { /* abaikan */ } };
  const gKey = () => cfgKey() || locKey();
  let gs = 0, gErr = '', lf = null, gg = null; // gs: 0 belum, 1 memuat, 2 siap, 3 gagal
  const pane = (c) => { let e = $('pk-gm-map').querySelector('.' + c); if (!e) { e = document.createElement('div'); e.className = 'pk-gm-pane ' + c; $('pk-gm-map').appendChild(e); } return e; };
  function gFail(msg) { gs = 3; gErr = msg; if (C) drawMap(); }
  function needGoogle() {
    if (!gKey() || gs === 3) return false; if (gs === 2) return true; if (gs === 1) return null; gs = 1;
    const t = setTimeout(() => { if (gs === 1) gFail('Google Maps tidak bisa dimuat dari jaringan ini.'); }, 20000);
    window.__pkGmReady = () => { clearTimeout(t); if (gs !== 1) return; gs = 2; drawMap(); };
    const old = window.gm_authFailure; window.gm_authFailure = () => { clearTimeout(t); gFail('Google menolak API key. Periksa Maps JavaScript API, penagihan, dan pembatasan alamat website.'); if (old) old(); };
    const s = document.createElement('script'); s.async = true; s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(gKey())}&v=weekly&loading=async&language=id&region=ID&callback=__pkGmReady`;
    s.onerror = () => { clearTimeout(t); gFail('Google Maps tidak bisa dimuat dari jaringan ini.'); }; document.head.appendChild(s); return null;
  }
  // kedua peta punya fungsi yang sama: clear, dot(posisi, kelas, tooltip, lapisan), line, fit(titik, zoom maks), view(posisi, zoom), resize
  function leafletMap() {
    if (!C.needLeaflet()) return null; const L = window.L;
    if (!lf) {
      const m = L.map(pane('pk-gm-lf'), { zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 4, maxZoom: 16 }).setView([-0.8, 107], 5); L.control.scale({ position: 'bottomleft', imperial: false }).addTo(m); m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      const g = L.layerGroup().addTo(m); let base = null;
      lf = { k: 'lf', base() { const bk = C.base(), b = C.BASE[bk] || C.BASE.abu; if (base && base._b === bk) return; if (base) m.removeLayer(base); base = L.tileLayer(b.u, { attribution: b.a, maxZoom: 18, maxNativeZoom: b.max, crossOrigin: true }).addTo(m); base._b = bk; },
        clear: () => g.clearLayers(), resize: () => m.invalidateSize(),
        dot(a, c, t, z) { const k = L.marker(a, { icon: L.divIcon({ className: 'pk-gd ' + c, html: '<i></i>', iconSize: [16, 16] }), interactive: !!t, keyboard: false, zIndexOffset: z * 1000 }).addTo(g); if (t) k.bindTooltip(t, { direction: 'top', offset: [0, -8] }); return { move: (p) => k.setLatLng(p), tip: () => k.openTooltip() }; },
        line: (a, b) => L.polyline([a, b], { color: '#7B3FC4', weight: 2, opacity: 0.85, dashArray: '6 6', interactive: false }).addTo(g),
        fit: (p, z, pad) => m.fitBounds(L.latLngBounds(p), { padding: [pad, pad], maxZoom: z }), view: (p, z) => m.setView(p, z) };
    }
    lf.base(); return lf;
  }
  function googleMap() {
    if (gg) return gg; const M = window.google.maps, el = pane('pk-gm-gg'); const ll = (p) => new M.LatLng(p[0], p[1]);
    const m = new M.Map(el, { center: { lat: -0.8, lng: 107 }, zoom: 5, minZoom: 4, maxZoom: 20, mapTypeControl: true, streetViewControl: true, fullscreenControl: true, scaleControl: true, clickableIcons: false, gestureHandling: 'greedy', styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }, { featureType: 'transit', stylers: [{ visibility: 'off' }] }] });
    const tp = document.createElement('div'); tp.className = 'pk-gtip'; let all = [], open = null;
    class Dot extends M.OverlayView {
      constructor(p, c, t, z) { super(); this.p = p; this.t = t; const e = (this.e = document.createElement('div')); e.className = 'pk-gd pk-gg ' + c; e.style.zIndex = z; e.innerHTML = '<i></i>'; if (t) { e.addEventListener('mouseenter', () => this.tip()); e.addEventListener('mouseleave', () => this.untip()); e.addEventListener('click', () => this.tip()); } else e.style.pointerEvents = 'none'; }
      onAdd() { this.getPanes().overlayMouseTarget.appendChild(this.e); }
      draw() { const q = this.getProjection(); if (!q) return; const x = q.fromLatLngToDivPixel(ll(this.p)); if (!x) return; this.e.style.transform = `translate(${x.x - 8}px,${x.y - 8}px)`; if (open === this) { tp.style.left = x.x + 'px'; tp.style.top = x.y - 12 + 'px'; } }
      onRemove() { this.e.remove(); if (open === this) this.untip(); }
      tip() { if (!this.getPanes()) return; open = this; tp.innerHTML = this.t; this.getPanes().floatPane.appendChild(tp); this.draw(); }
      untip() { if (open === this) open = null; tp.remove(); }
      move(p) { this.p = p; this.draw(); }
    }
    gg = { k: 'gg', clear() { all.forEach((o) => o.setMap(null)); all = []; }, resize() { /* Google Maps menyesuaikan ukuran sendiri */ },
      dot(a, c, t, z) { const d = new Dot(a, c, t, z); d.setMap(m); all.push(d); return d; },
      line(a, b) { const l = new M.Polyline({ path: [ll(a), ll(b)], clickable: false, strokeOpacity: 0, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.85, strokeColor: '#7B3FC4', strokeWeight: 2, scale: 3 }, offset: '0', repeat: '12px' }], map: m }); all.push(l); return l; },
      fit(p, z, pad) { const b = new M.LatLngBounds(); p.forEach((x) => b.extend(ll(x))); m.setOptions({ maxZoom: z }); m.fitBounds(b, pad); M.event.addListenerOnce(m, 'idle', () => m.setOptions({ maxZoom: 20 })); }, view(p, z) { m.setCenter(ll(p)); m.setZoom(z); } };
    return gg;
  }
  function drawMap() {
    if ($('pk-gm-wrap').hidden) return; const ok = needGoogle(); legend(); if (ok === null) return; // menunggu Google Maps
    const nx = ok ? googleMap() : leafletMap(); if (!nx) return; if (map !== nx) { if (map) map.clear(); map = nx; key = ''; const o = $('pk-gm-map').querySelector(nx.k === 'gg' ? '.pk-gm-lf' : '.pk-gm-gg'); if (o) o.hidden = true; pane('pk-gm-' + nx.k).hidden = false; }
    map.resize(); map.clear(); moves = []; marks = []; const pts = [], u = scope();
    if (S.titik) { const cv = sken().xc; J().titik.forEach((x, i) => { const uu = J().uid[x[3]]; if (u && uu !== u) return; map.dot([x[0], x[1]], (x[2] ? 'd-pb' : 'd-lis') + (cv[i] === '1' ? '' : ' d-no'), tip(x[2] ? x[6] : 'Desa ' + x[6], [C.UNAME[uu], x[2] ? `pembangkit ${x[7]}` : `lisdes ${x[7]} · ${f0.format(x[4])} gardu`, cv[i] === '1' ? 'terlayani posko' : 'di luar radius posko']), 0); }); }
    if (S.lain && S.tab !== 'hot') C.poskoSesudah(C.D, C.O).L.filter((x) => x.src !== 'ada' && (!u || x.uid === u) && (S.tab === 'baru') === (x.src === 'baru')).forEach((x) => { pts.push([x.lat, x.lon]); map.dot([x.lat, x.lon], 'd-opt', tip(`Optimasi Posko: ${x.src === 'baru' ? 'posko baru' : 'tujuan relokasi'}`, [C.UNAME[x.uid], x.pi >= 0 ? 'dari ' + pn(x.pi).nama : '']), 1); });
    items.forEach((x) => { const b = [x.lat, x.lon]; pts.push(b); if (x.hot) { marks.push(map.dot(b, 'd-hot', tip(x.nama, [`${C.UNAME[x.uid]}${x.ulp ? ' · ' + x.ulp : ''}`, `melayani ${f0.format(x.n)} gardu, rata-rata ${f1.format(x.t)} menit`, `± ${f1.format(x.wo)} laporan gangguan per hari`, x.add ? `usulan tambah ${f0.format(x.add)} yantek` : 'yantek cukup']), 3)); return; }
      const rows = [`${C.UNAME[x.uid]} · ${x.kab}`, x.n ? `melayani ${f0.format(x.n)} gardu, rata-rata ${f1.format(x.t)} menit` : '', x.lis || x.pb ? `${f0.format(x.lis)} gardu lisdes, ${f0.format(x.pb)} pembangkit` : '', `± ${f1.format(x.wo)} laporan gangguan per hari`, x.est > 0 ? `${f0.format(x.est * 100)}% gardunya memakai waktu perkiraan` : ''];
      if (x.from < 0) { marks.push(map.dot(b, 'd-baru', tip('Posko baru', rows), 3)); return; }
      const p = pn(x.from), a = [p.lat, p.lon]; pts.push(a); map.line(a, b);
      map.dot(b, 'd-tuju', tip('Tujuan relokasi', [...rows, `${f1.format(km(x))} km dari ${p.nama}${x.laut ? ' (beda pulau)' : ''}`]), 2);
      marks.push(map.dot(a, 'd-asal', tip(p.nama, [`${C.UNAME[p.uid]} · ${p.ulp || '–'}`, `sebelum optimasi melayani ${f0.format(J().load0[p.i])} gardu`, `dipindah ${f1.format(km(x))} km ke ${x.kab}`]), 3));
      moves.push({ mv: map.dot(a, 'd-gerak', '', 4), a, b }); });
    const k = [S.sk, S.tab, u, S.q].join('|'); if (k !== key) { key = k; if (pts.length) map.fit(pts, 10, 24); }
    if (moves.length && !anim && !matchMedia('(prefers-reduced-motion: reduce)').matches) anim = requestAnimationFrame(step);
  }
  function legend() {
    const g = gs === 2 && gKey(); $('pk-gm-leg').innerHTML = (S.tab === 'hot' ? '<span><i class="lg-hot"></i>Posko beban tinggi</span>' : S.tab === 'baru' ? '<span><i class="lg-blink"></i>Posko baru</span>' : '<span><i class="lg-from"></i>Lokasi posko saat ini</span><span><i class="lg-mv"></i>Arah relokasi</span><span><i class="lg-to"></i>Lokasi tujuan</span>') + `<label class="pk-gm-ov"><input type="checkbox" id="pk-gm-lain"${S.lain ? ' checked' : ''}> <i class="lg-gmo"></i>Lokasi dari Optimasi Posko</label><label class="pk-gm-ov"><input type="checkbox" id="pk-gm-titik"${S.titik ? ' checked' : ''}> <i class="lg-lis"></i>Lisdes <i class="lg-pb"></i>Pembangkit</label>` +
      (gs === 1 ? '<span>Memuat Google Maps…</span>' : cfgKey() && g ? '' : `<button type="button" class="pk-gm-link" id="pk-gm-con">${g ? 'Ganti API key' : 'Hubungkan Google Maps'}</button>`) + (gs === 3 ? `<span class="pk-gm-err" role="alert">${esc(gErr)}</span>` : '');
  }
  function step(ts) {
    if (!moves.length || $('pk-gm-wrap').hidden || $('posko').hidden) { anim = 0; return; } const T = 2400, P = 700, f = Math.min(1, (ts % (T + P)) / T), e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
    moves.forEach(({ mv, a, b }) => mv.move([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e])); anim = requestAnimationFrame(step);
  }

  // ---------- komparasi ----------
  function drawCmp() {
    const u = scope(), G = sumG(u), A = sumOu(u); const P = (v) => `${f1.format(pc(v, G.n))}%`;
    // [ukuran, sebelum, Optimasi Posko, Google Maps, nilai pembanding, kecil lebih baik (1) / besar (-1) / tidak dinilai (0)]
    const M = [['Posko baru', '–', f0.format(A.baru), f0.format(G.baru), A.baru, G.baru, 0], ['Posko direlokasi', '–', f0.format(A.rel), f0.format(G.rel), A.rel, G.rel, 0], ['Total posko', f0.format(G.p0), f0.format(A.p1), f0.format(G.p1), A.p1, G.p1, 0],
      ['Gardu terlayani (dalam radius)', P(G.j0), P(A.j1), P(G.j1), A.j1, G.j1, -1], ['Gardu di luar radius', f0.format(G.n - G.j0), f0.format(G.n - A.j1), f0.format(G.n - G.j1), G.n - A.j1, G.n - G.j1, 1], ['Gardu lisdes s.d. 2029 terlayani', f0.format(G.l0), f0.format(A.l1), f0.format(G.l1), A.l1, G.l1, -1], ['Pembangkit terlayani', f0.format(G.b0), f0.format(A.b1), f0.format(G.b1), A.b1, G.b1, -1],
      ['Beban tertinggi per posko (gardu)', f0.format(G.m0), f0.format(A.m1), f0.format(G.m1), A.m1, G.m1, 1], [`Posko di atas ${J().tinggi} gardu`, f0.format(G.o0), f0.format(A.o1), f0.format(G.o1), A.o1, G.o1, 1],
      ['Gardu ≤ 30 menit', P(G.c0), P(A.c1), P(G.c1), Math.round(pc(A.c1, G.n) * 10), Math.round(pc(G.c1, G.n) * 10), -1], ['Rata-rata waktu tempuh (menit)', f1.format(G.t0), f1.format(A.t1), f1.format(G.t1), Math.round(A.t1 * 10), Math.round(G.t1 * 10), 1]];
    const w = (a, b, d) => (d && a !== b && (a - b) * d < 0 ? 'pk-good' : '');
    $('pk-gm-cmp-h').textContent = `Komparasi Optimasi Posko dan Optimasi by Google Maps · ${nm(u)}`;
    $('pk-gm-cmp-th').innerHTML = '<tr><th>Ukuran</th><th class="num">Sebelum</th><th class="num">Optimasi Posko</th><th class="num">Optimasi by Google Maps</th></tr>';
    $('pk-gm-cmp-tb').innerHTML = M.map(([l, s0, a, g, va, vg, d]) => `<tr><td><b>${l}</b></td><td class="num pk-muted">${s0}</td><td class="num ${w(va, vg, d)}">${a}</td><td class="num ${w(vg, va, d)}">${g}</td></tr>`).join('');
    $('pk-gm-cu-th').innerHTML = '<tr><th rowspan="2">UID</th><th colspan="2">Posko baru</th><th colspan="2">Relokasi</th><th colspan="2">Gardu di luar radius</th><th colspan="2">Lisdes dan pembangkit belum terlayani</th><th colspan="2">Waktu tempuh (menit)</th></tr><tr>' + '<th class="num">Opt. Posko</th><th class="num">Google</th>'.repeat(5) + '</tr>';
    $('pk-gm-cu-tb').innerHTML = us(C.uid).concat(C.uid ? [] : ['']).map((x) => { const g = sumG(x), a = sumOu(x); const two = (p, q, d, f = f0) => { const r = (v) => Math.round(v * 10); return `<td class="num pk-gl ${w(r(p), r(q), d)}">${f.format(p)}</td><td class="num ${w(r(q), r(p), d)}">${f.format(q)}</td>`; };
      return `<tr data-gu="${x}" class="${x ? '' : 'pk-tot'}${S.u === x && x ? ' sel' : ''}"><td>${x ? `<span class="pk-un" style="--uc:${C.UCOL[x]}"><i></i>${esc(C.UNAME[x])}</span>` : '<b>Sumkal</b>'}</td>${two(a.baru, g.baru, 0)}${two(a.rel, g.rel, 0)}${two(g.n - a.j1, g.n - g.j1, 1)}${two(g.ln + g.bn - a.l1 - a.b1, g.ln + g.bn - g.l1 - g.b1, 1)}${two(a.t1, g.t1, 1, f1)}</tr>`; }).join('');
    const sO = C.pStatus(C.O), rO = new Set(C.D.posko.filter((p) => (!u || p.uid === u) && [2, 3].includes((sO.get(p.i) || {}).k)).map((p) => p.i)), rG = sites().filter((x) => x.from >= 0 && (!u || x.uid === u)); const sama = rG.filter((x) => rO.has(x.from)).length;
    $('pk-gm-cmp-sub').textContent = `${f0.format(sama)} posko direlokasi di kedua skema. Hijau = lebih baik dari skema lain. Optimasi Posko memakai pilihan di halamannya (${C.RL()}, posko berdekatan < ${C.TH()} km)` + (C.kp() ? '.' : '; pilih radius Sesuai kepadatan gardu di sana supaya sebanding.') + ' Usulan posko lisdes di halaman itu tidak dihitung. Waktu tempuh kedua skema memakai koreksi Google Maps yang sama.';
  }

  // ---------- detail posko ----------
  function drawDet() {
    const u = scope(), k = sken(), sO = C.pStatus(C.O), to = new Map(sites().filter((x) => x.from >= 0).map((x) => [x.from, x]));
    const LO = { 0: 'Tetap', 1: 'Dipertahankan (lisdes)', 2: 'Relokasi', 3: 'Relokasi', 5: 'Dipertahankan' };
    let R = C.D.posko.filter((p) => !u || p.uid === u).map((p) => { const x = to.get(p.i), o = (sO.get(p.i) || { k: 0 }).k; return { p, lat: p.lat, lon: p.lon, uid: p.uid, nama: p.nama, ulp: `${p.up3 || '–'} · ${p.ulp || '–'}`, g0: J().load0[p.i], g1: x ? x.tot : k.load[p.i] + k.lis[p.i] + k.pb[p.i], li: x ? x.lis : k.lis[p.i], pb: x ? x.pb : k.pb[p.i], t0: J().t0[p.i], t1: x ? x.t : k.t[p.i], w1: x ? x.wo : k.wo[p.i], sg: x ? 1 : 0, sgl: x ? 'Relokasi' : 'Tetap', sub: x ? `→ ${x.kab} · ${f1.format(km(x))} km${x.laut ? ' · beda pulau' : ''}` : '', sol: LO[o], so: o === 2 || o === 3 ? 1 : 0, x }; })
      .concat(sites().filter((x) => x.from < 0 && (!u || x.uid === u)).map((x) => ({ x, lat: x.lat, lon: x.lon, uid: x.uid, nama: `Posko baru ${x.kab}`, ulp: 'dekat ' + (pn(x.near).ulp || pn(x.near).nama || '–'), g0: null, g1: x.tot, li: x.lis, pb: x.pb, t0: null, t1: x.t, w1: x.wo, sg: 2, sgl: 'Posko baru', sub: `${x.lat.toFixed(4)}, ${x.lon.toFixed(4)}`, sol: '–', so: -1 })));
    const all = R.length, q = S.dq.toLowerCase(); if (q) R = R.filter((r) => `${r.nama} ${r.ulp} ${C.UNAME[r.uid]} ${r.sgl}`.toLowerCase().includes(q));
    const cols = [['no', 'No', 0], ['uid', 'UID', 0], ['nama', 'Posko', 0], ['ulp', 'UP3 · ULP', 0], ['g0', 'Gardu sebelum', 1], ['g1', 'Gardu sesudah', 1], ['t0', 'Waktu tempuh sebelum (menit)', 1], ['t1', 'Waktu tempuh sesudah (menit)', 1], ['w1', 'Laporan gangguan per hari', 1], ['sg', 'Optimasi by Google Maps', 0], ['so', 'Optimasi Posko', 0]]; const o = S.sort;
    const v = (r) => (o.k === 'uid' ? C.UIDS.indexOf(r.uid) : typeof r[o.k] === 'string' ? r[o.k].toLowerCase() : r[o.k] == null ? -1 : r[o.k]); R.sort((a, b) => { const x = v(a), y = v(b); return (x < y ? -1 : x > y ? 1 : 0) * o.d; });
    $('pk-gm-det-h').textContent = `Detail posko · ${nm(u)}`; $('pk-gm-det-sub').textContent = `${f0.format(R.length)} dari ${f0.format(all)} baris · laporan gangguan = kode G per gardu per tahun ÷ 365 · gardu sesudah termasuk gardu lisdes s.d. 2029 dan pembangkit`;
    $('pk-gm-det-th').innerHTML = '<tr>' + cols.map(([c, l, n]) => `<th class="${n ? 'num' : ''}"${c === 'no' ? '' : ` data-sk="${c}" tabindex="0" aria-sort="${o.k === c ? (o.d > 0 ? 'ascending' : 'descending') : 'none'}"`}>${l}${o.k === c ? (o.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    const n0 = (x, f = f0) => (x == null ? '–' : f.format(x));
    $('pk-gm-det-tb').innerHTML = R.map((r, i) => `<tr data-ll="${r.lat},${r.lon}"${r.sg === 2 ? ' class="pk-newrow"' : ''}><td class="num">${i + 1}</td><td>${esc(C.UNAME[r.uid])}</td><td><b>${esc(r.nama)}</b></td><td>${esc(r.ulp)}</td><td class="num ${r.g0 > J().tinggi ? 'pk-warn' : ''}">${n0(r.g0)}</td><td class="num">${n0(r.g1)}${r.li ? `<small class="pk-l2">${f0.format(r.li)} lisdes</small>` : ''}${r.pb ? `<small class="pk-l2">${f0.format(r.pb)} pembangkit</small>` : ''}</td><td class="num">${n0(r.t0, f1)}</td><td class="num">${n0(r.t1, f1)}</td><td class="num">${n0(r.w1, f1)}</td><td class="${r.sg === 2 ? 'pk-new' : r.sg ? 'pk-warn' : ''}">${r.sgl}${r.sub ? `<small class="pk-l2">${esc(r.sub)}</small>` : ''}</td><td class="${r.so === 1 ? 'pk-warn' : ''}">${r.sol}</td></tr>`).join('') || `<tr><td colspan="${cols.length}" class="pk-muted">Tidak ada posko yang cocok.</td></tr>`;
  }
  function drawKal() {
    const s = J().sampel; $('pk-gm-kal-sub').textContent = `${f0.format(s[1])} dari ${f0.format(s[0])} pasangan posko–gardu punya rute di Google Maps (mobil, berangkat Senin 4 Januari 2027 pukul 10.00)`;
    $('pk-gm-kal-th').innerHTML = '<tr><th>Kepadatan gardu</th><th class="num">Koreksi data jalan</th><th class="num">Koreksi waktu perkiraan</th></tr>';
    const RD = { Padat: '15 km', Sedang: '20 km', Jarang: '30 km', 'Sangat jarang': '40 km' };
    $('pk-gm-kal-tb').innerHTML = J().kal.map((x) => `<tr><td><b>${x[0]}</b> <span class="pk-muted">radius ${RD[x[0]]}</span></td><td class="num">× ${f2.format(x[3])}</td><td class="num">× ${f2.format(x[6])}</td></tr>`).join('');
    const fu = C.UIDS.map((u) => [u, J().fu[u]]).sort((a, b) => a[1] - b[1]);
    $('pk-gm-kal-p').innerHTML = `Waktu tempuh <i>t</i> = <i>t</i><sub>model</sub> × <i>k</i> × <i>u</i>, dengan <i>k</i> = median rasio waktu Google Maps ÷ model di tabel ini dan <i>u</i> = koreksi UID, dari ${f2.format(fu[0][1])} (${esc(C.UNAME[fu[0][0]])}) sampai ${f2.format(fu[9][1])} (${esc(C.UNAME[fu[9][0]])}). Waktu model dihitung lewat jalan, sungai dan penyeberangan OpenStreetMap (${J().osm}), termasuk dari lokasi baru yang diletakkan di jalan terpetakan; ${f0.format(sken().perk)} gardu masih perkiraan karena jalannya tidak ada di peta. Untuk 422 gardu yang lebih dari 2 km dari jalan terpetakan, bagian dari gardu ke jalan dihitung garis lurus 15 km per jam. Kolom waktu perkiraan dipakai untuk lokasi relokasi Optimasi Posko yang belum punya data rute. Koreksi berlaku per kelompok, sehingga waktu satu gardu tertentu masih bisa berbeda. Hasil ini usulan awal untuk dikaji; akses jalan dan lahan di lokasi baru belum diperiksa.`;
  }
  function draw(ctx) {
    C = ctx; if ($('pk-gm-wrap').hidden) return; if (!need()) { $('pk-gm-msg').textContent = 'Memuat hasil optimasi Google Maps…'; return; } $('pk-gm-msg').textContent = '';
    if (C.uid && S.u && S.u !== C.uid) S.u = ''; drawKpi(); drawUid(); drawList(); drawMap(); drawCmp(); drawDet(); drawKal(); C.fit();
  }
  const re = () => C && draw(C);
  const W = $('pk-gm-wrap'); if (!W) return;
  const dl = $('pk-gm-dlg');
  const act = (e) => { const t = e.target; let b;
    if (t.id === 'pk-gm-con') { $('pk-gm-key').value = ''; $('pk-gm-del').hidden = !locKey(); dl.showModal(); return 1; }
    if (t.id === 'pk-gm-batal') { dl.close(); return 1; }
    if (t.id === 'pk-gm-del') { setLoc(''); location.reload(); return 1; }
    if ((b = t.closest('button[data-gt]'))) { S.tab = b.dataset.gt; drawList(); drawMap(); return 1; }
    if ((b = t.closest('tr[data-gu]'))) { S.u = S.u === b.dataset.gu ? '' : b.dataset.gu; re(); return 1; }
    if ((b = t.closest('th[data-sk]'))) { const k = b.dataset.sk, o = S.sort; S.sort = { k, d: o.k === k ? -o.d : ['uid', 'nama', 'ulp'].includes(k) ? 1 : -1 }; drawDet(); return 1; }
    if ((b = t.closest('tr[data-gi]')) && map) { const i = +b.dataset.gi, x = items[i]; map.fit(x.from >= 0 ? [[x.lat, x.lon], [pn(x.from).lat, pn(x.from).lon]] : [[x.lat, x.lon]], 11, 60); setTimeout(() => marks[i] && marks[i].tip(), 450); $('pk-gm-tbody').querySelectorAll('tr.sel').forEach((r) => r.classList.remove('sel')); b.classList.add('sel'); return 1; }
    if ((b = t.closest('tr[data-ll]')) && map) { map.view(b.dataset.ll.split(',').map(Number), 12); $('pk-gm-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); return 1; } };
  W.addEventListener('click', act);
  // key baru: Google Maps hanya bisa dimuat sekali per halaman, jadi halaman dimuat ulang bila sudah pernah dicoba
  $('pk-gm-form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('pk-gm-key').value.trim(); if (!v) return; setLoc(v); $('pk-gm-key').value = ''; dl.close(); if (gs) location.reload(); else drawMap(); });
  W.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr,th') && act(e)) e.preventDefault(); });
  W.addEventListener('change', (e) => { if (e.target.id === 'pk-gm-sk') { S.sk = e.target.value; re(); } if (e.target.id === 'pk-gm-lain') { S.lain = e.target.checked; drawMap(); } if (e.target.id === 'pk-gm-titik') { S.titik = e.target.checked; drawMap(); } });
  $('pk-gm-q').addEventListener('input', (e) => { S.q = e.target.value.trim(); drawList(); drawMap(); });
  $('pk-gm-det-q').addEventListener('input', (e) => { S.dq = e.target.value.trim(); drawDet(); });
  window.poskoGmaps = { draw, resize: () => { if (map) map.resize(); } };
})();
