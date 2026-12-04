// Tab Siaga · Pemantauan Posko: sebaran posko yantek terhadap kabupaten/kota (dan kecamatan) Sumatera–Kalimantan.
// Data: posko_yantek.js ([uid, up3, ulp, nama, jumlah yantek, lon, lat] dari koordinat_posko_yantek_sumkal_final.xlsx),
// wilayah_kab.js dan wilayah_kec.js (batas wilayah Kepmendagri 2025, sama dengan Disaster Dashboard).
// - Posko ditempatkan ke kecamatan yang memuat titiknya (kode kab = 4 digit awal kode kecamatan); bila titik di luar semua
//   batas (mis. di pantai/laut), dipakai kab/kota dengan batas terdekat.
// - Kab/kota tanpa posko: jarak garis lurus dari titik tengah kab/kota ke posko terdekat.
// - UID kab/kota dari kode provinsi (Kepri ikut RKR; Kota Batam dilayani PLN Batam).
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  if (!$('posko')) return;
  const UIDS = ['ACEH', 'SUMUT', 'SUMBAR', 'RKR', 'S2JB', 'BABEL', 'LAMPUNG', 'KALBAR', 'KALSELTENG', 'KALTIMRA'];
  const UNAME = { ACEH: 'Aceh', SUMUT: 'Sumut', SUMBAR: 'Sumbar', RKR: 'Riau & Kepri', S2JB: 'S2JB', BABEL: 'Babel', LAMPUNG: 'Lampung', KALBAR: 'Kalbar', KALSELTENG: 'Kalselteng', KALTIMRA: 'Kaltimra' };
  const PROV_UID = { 11: 'ACEH', 12: 'SUMUT', 13: 'SUMBAR', 14: 'RKR', 21: 'RKR', 15: 'S2JB', 16: 'S2JB', 17: 'S2JB', 18: 'LAMPUNG', 19: 'BABEL', 61: 'KALBAR', 62: 'KALSELTENG', 63: 'KALSELTENG', 64: 'KALTIMRA', 65: 'KALTIMRA' };
  const f0 = new Intl.NumberFormat('id-ID'), f1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const short = (n) => String(n || '').replace(/^Kabupaten\s+/i, 'Kab. ');

  // ---------- muat data saat tab dibuka ----------
  const LAZY = ['posko_yantek', 'wilayah_kab', 'wilayah_kec', 'posko_jalan_kal', 'posko_jalan_sum', ...UIDS.map((u) => 'hx_geo_' + u)];
  const loading = new Set();
  const need = () => {
    let ready = true;
    LAZY.forEach((id) => {
      if (window.__D && id in window.__D) return; ready = false; if (loading.has(id)) return; loading.add(id);
      const s = document.createElement('script'); s.src = id + '.js';
      s.onload = () => { loading.delete(id); render(); };
      s.onerror = () => { loading.delete(id); window.__D[id] = []; render(); };
      document.head.appendChild(s);
    });
    return ready;
  };

  // ---------- geometri ----------
  const hv = (la1, lo1, la2, lo2) => { const R = 6371, r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
  const inRing = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const inGeom = (x, y, g) => g.some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((h) => inRing(x, y, h)));
  const bbox = (g) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; g.forEach((p) => p[0].forEach(([x, y]) => { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; })); return [a, b, c, d]; };
  // jarak titik ke batas wilayah (km, perkiraan): jarak ke titik sudut terdekat
  const nearV = (x, y, g) => { let m = Infinity; g.forEach((p) => p[0].forEach(([vx, vy]) => { const d = hv(y, x, vy, vx); if (d < m) m = d; })); return m; };

  let A = null, srcSig = '';
  function build() {
    const P = window.__D.posko_yantek || [], KB = window.__D.wilayah_kab || [], KC = window.__D.wilayah_kec || [];
    const sig = [P.length, KB.length, KC.length].join('|'); if (A && sig === srcSig) return A; srcSig = sig;
    const kab = new Map();
    KB.forEach((k) => { const uid = PROV_UID[+k.id.slice(0, 2)]; if (!uid) return; kab.set(k.id, { id: k.id, n: k.n, uid, c: k.c, g: k.g, bb: bbox(k.g), posko: [], yt: 0, kec: new Map(), nKec: 0 }); });
    const kec = KC.filter((c) => kab.has(c.id.slice(0, 4))).map((c) => ({ id: c.id, n: c.n, g: c.g, bb: bbox(c.g) }));
    kec.forEach((c) => { kab.get(c.id.slice(0, 4)).nKec++; });
    const posko = P.map(([uid, up3, ulp, nama, yt, lon, lat], i) => ({ i, uid, up3, ulp, nama: nama || (ulp ? 'ULP ' + ulp : 'Posko ' + (UNAME[uid] || uid)), anon: !nama, yt: +yt || 0, lon, lat }));
    let luar = 0;
    posko.forEach((p) => {
      const hit = kec.find((c) => p.lon >= c.bb[0] && p.lon <= c.bb[2] && p.lat >= c.bb[1] && p.lat <= c.bb[3] && inGeom(p.lon, p.lat, c.g));
      let k = null, kc = null;
      if (hit) { kc = hit; k = kab.get(hit.id.slice(0, 4)); }
      else {
        // di luar semua batas kecamatan (titik di garis pantai/laut): kab/kota dengan titik batas terdekat (maks. 15 km)
        let best = null, bd = Infinity;
        kab.forEach((kb) => { if (p.lon < kb.bb[0] - 0.3 || p.lon > kb.bb[2] + 0.3 || p.lat < kb.bb[1] - 0.3 || p.lat > kb.bb[3] + 0.3) return; const d = nearV(p.lon, p.lat, kb.g); if (d < bd) { bd = d; best = kb; } });
        if (best && bd <= 15) k = best; luar++;
      }
      p.kab = k; p.kec = kc;
      if (k) { k.posko.push(p); k.yt += p.yt; if (kc) k.kec.set(kc.id, (k.kec.get(kc.id) || [kc.n, 0]).map((v, j) => (j ? v + 1 : v))); }
    });
    const placed = posko.filter((p) => p.kab);
    kab.forEach((k) => {
      if (k.posko.length) return;
      let best = null, bd = Infinity; placed.forEach((p) => { const d = hv(k.c[1], k.c[0], p.lat, p.lon); if (d < bd) { bd = d; best = p; } });
      k.near = best ? { p: best, km: bd } : null;
    });
    const per = {}; UIDS.forEach((u) => { per[u] = { posko: 0, yt: 0, kab: 0, kabAda: 0, kabNol: 0 }; });
    posko.forEach((p) => { if (per[p.uid]) { per[p.uid].posko++; per[p.uid].yt += p.yt; if (!p.yt) per[p.uid].ytNol = (per[p.uid].ytNol || 0) + 1; } });
    kab.forEach((k) => { const o = per[k.uid]; o.kab++; if (k.posko.length) o.kabAda++; else o.kabNol++; });
    A = { kab: [...kab.values()], posko, per, luar, tanpaKab: posko.filter((p) => !p.kab) };
    return A;
  }

  // ---------- gardu distribusi (Database Aset: ALL DATA ASET JARINGAN, sheet Gardu) dan optimasi posko ----------
  // Koordinat gardu dari hx_geo_<UID> (hasil unggah ALL DATA ASET JARINGAN di Hirarki Aset); gardu bertanda koordinat keliru (> 60 km dari
  // kumpulan titik penyulangnya) tidak dipakai.
  // Setiap gardu masuk ke posko terdekat bila jaraknya ≤ R km (bawaan 20 km); lebih dari itu gardu belum terjangkau posko.
  // Optimasi: posko yang tidak mendapat gardu = bisa dihilangkan; kumpulan gardu belum terjangkau = usulan penambahan posko
  // (lokasi dipilih bertahap: titik yang menjangkau gardu belum terjangkau terbanyak dalam R km); posko yang berjarak < TH km dari
  // posko lain = perlu relokasi (yang gardunya lebih sedikit; usulan tujuan: lokasi usulan terdekat di UID yang sama).
  let G = null;
  function gardu() {
    if (G) return G;
    const lon = [], lat = [], uid = [], ref = [], li = [], feeders = [];
    UIDS.forEach((u, ui) => { const d = window.__D['hx_geo_' + u]; if (!d || !d.f) return; let c = 0;
      d.f.forEach((f) => { const fi = feeders.length; feeders.push({ kode: f[0], nama: f[1], gk: f[7] || [], gn: f[8] || [] }); const fl = f[6] || [];
        for (let i = 0, j = 0; i < fl.length; i += 3, j++) { if (!fl[i] || !fl[i + 1] || fl[i + 2] === -2) continue; lon.push(fl[i] / 1e5); lat.push(fl[i + 1] / 1e5); uid.push(ui); ref.push(fi * 65536 + j); li.push(c++); } }); });
    G = { n: lon.length, lon: Float64Array.from(lon), lat: Float64Array.from(lat), uid: Uint8Array.from(uid), ref: Float64Array.from(ref), li: Int32Array.from(li), feeders };
    return G;
  }
  const gInfo = (k) => { const r = G.ref[k], f = G.feeders[Math.floor(r / 65536)], j = r % 65536; return { kode: f.gk[j] || '', nama: f.gn[j] || '', peny: f.nama || f.kode }; };
  // data jarak tempuh (jalan + sungai + kapal) per gardu: K posko terdekat (indeks posko, km setara jalan x10)
  // dua berkas (Kalimantan, Sumatera); isi per UID disimpan biner (base64): p/d Uint16 (posko, km x10; 65535 = tidak ada), c Uint8 (jumlah posko per radius), f Uint8 (1 = lewat sungai/kapal, 2 = > 2 km dari jalan)
  let JJ = null;
  const b64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return T === Uint8Array ? u : new T(u.buffer); };
  const jalan = () => {
    if (JJ) return JJ.g ? JJ : null; const parts = ['posko_jalan_kal', 'posko_jalan_sum'].map((k) => window.__D[k]).filter((x) => x && x.g);
    if (!parts.length) return null; JJ = { R: parts[0].R, K: parts[0].K, g: {}, tambah: {}, sisa: {} };
    parts.forEach((x) => { Object.entries(x.g).forEach(([u, o]) => { const p = Int32Array.from(b64(o.p, Uint16Array), (v) => (v === 65535 ? -1 : v)); JJ.g[u] = { n: o.n, p, d: b64(o.d, Uint16Array), c: b64(o.c, Uint8Array), f: b64(o.f, Uint8Array) }; });
      x.R.forEach((R) => { (JJ.tambah[R] = JJ.tambah[R] || []).push(...(x.tambah[R] || [])); JJ.sisa[R] = Object.assign(JJ.sisa[R] || {}, x.sisa[R] || {}); }); });
    return JJ; };
  const jTop = (k) => { const J = jalan(); const jg = J && J.g[UIDS[G.uid[k]]]; if (!jg || G.li[k] >= jg.n) return null; const o = G.li[k] * J.K, r = [];
    for (let i = 0; i < J.K; i++) { const p = jg.p[o + i]; if (p < 0) break; r.push([p, jg.d[o + i] / 10]); } return r; };
  const menit = (km) => Math.round(km / 40 * 60);
  // indeks grid sederhana (sel 0,2°) untuk mencari titik terdekat
  const CELL = 0.2;
  const gridOf = (lats, lons, n) => { const m = new Map(); for (let i = 0; i < n; i++) { const k = Math.floor(lats[i] / CELL) * 4096 + Math.floor(lons[i] / CELL); let a = m.get(k); if (!a) m.set(k, a = []); a.push(i); } return m; };
  const within = (grid, lats, lons, la, lo, km, cb) => { const rc = Math.ceil(km / 111 / CELL) + 1, cy = Math.floor(la / CELL), cx = Math.floor(lo / CELL);
    for (let y = cy - rc; y <= cy + rc; y++) for (let x = cx - rc; x <= cx + rc; x++) { const a = grid.get(y * 4096 + x); if (!a) continue; for (const i of a) { const d = hv(la, lo, lats[i], lons[i]); if (d <= km) cb(i, d); } } };
  const OPT = { R: 20, TH: 3 }; const optCache = new Map();
  function optim(D) {
    const key = OPT.R + '|' + OPT.TH; if (optCache.has(key)) return optCache.get(key);
    const g = gardu(), n = g.n, R = OPT.R;
    const pLat = Float64Array.from(D.posko.map((p) => p.lat)), pLon = Float64Array.from(D.posko.map((p) => p.lon)); const pg = gridOf(pLat, pLon, D.posko.length);
    const np = new Int32Array(n).fill(-1), nd = new Float32Array(n);
    const pc = new Uint16Array(n); // jumlah posko dalam radius R per gardu
    // jarak tempuh lewat jalan + sungai + penyeberangan (posko_jalan_kal/sum.js, dari OpenStreetMap); garis lurus hanya bila data jarak tempuh tidak ada
    const J = jalan(), ri = J ? J.R.indexOf(R) : -1; const viaAir = new Uint8Array(n); const isJ = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      const jg = ri >= 0 && J.g[UIDS[g.uid[k]]];
      if (jg && g.li[k] < jg.n) { const o = g.li[k] * J.K; isJ[k] = 1; const p0 = jg.p[o], d0 = jg.d[o] / 10; np[k] = p0 >= 0 && d0 <= R ? p0 : -1; nd[k] = p0 >= 0 ? d0 : NaN; pc[k] = jg.c[g.li[k] * J.R.length + ri]; viaAir[k] = jg.f[g.li[k]]; continue; }
      let b = -1, bd = Infinity, c = 0; within(pg, pLat, pLon, g.lat[k], g.lon[k], R, (i, d) => { c++; if (d < bd) { bd = d; b = i; } }); np[k] = b; nd[k] = b < 0 ? NaN : bd; pc[k] = Math.min(c, 65535); }
    const load = new Int32Array(D.posko.length); for (let k = 0; k < n; k++) if (np[k] >= 0) load[np[k]]++;
    // usulan lokasi posko baru: pilih bertahap dari gardu belum terjangkau
    const un = []; for (let k = 0; k < n; k++) if (np[k] < 0 && !isJ[k]) un.push(k); // gardu dengan data jarak tempuh: usulan dihitung terpisah (lihat bawah)
    const uLat = Float64Array.from(un.map((k) => g.lat[k])), uLon = Float64Array.from(un.map((k) => g.lon[k])); const ug = gridOf(uLat, uLon, un.length);
    const cand = new Map(); un.forEach((k, i) => { const c = Math.round(g.lat[k] / 0.05) * 100000 + Math.round(g.lon[k] / 0.05); const o = cand.get(c) || { la: 0, lo: 0, n: 0 }; o.la += uLat[i]; o.lo += uLon[i]; o.n++; cand.set(c, o); });
    const C = [...cand.values()].map((o) => ({ la: o.la / o.n, lo: o.lo / o.n }));
    const done = new Uint8Array(un.length); const tambah = []; const MIN = 10;
    for (let it = 0; it < 400 && C.length; it++) {
      let best = null, bn = 0; C.forEach((c) => { if (c.dead) return; let m = 0; within(ug, uLat, uLon, c.la, c.lo, R, (i) => { if (!done[i]) m++; }); c.m = m; if (!m) c.dead = 1; if (m > bn) { bn = m; best = c; } });
      if (!best || bn < MIN) break;
      const cnt = new Map(); let gn = 0; within(ug, uLat, uLon, best.la, best.lo, R, (i) => { if (done[i]) return; done[i] = 1; gn++; const u = g.uid[un[i]]; cnt.set(u, (cnt.get(u) || 0) + 1); });
      const ui = [...cnt].sort((a, b2) => b2[1] - a[1])[0][0];
      let bp = -1, bpd = Infinity; D.posko.forEach((p, i) => { const d = hv(best.la, best.lo, p.lat, p.lon); if (d < bpd) { bpd = d; bp = i; } });
      const kab = D.kab.find((kb) => best.lo >= kb.bb[0] && best.lo <= kb.bb[2] && best.la >= kb.bb[1] && best.la <= kb.bb[3] && inGeom(best.lo, best.la, kb.g));
      tambah.push({ no: tambah.length + 1, lat: best.la, lon: best.lo, uid: UIDS[ui], gardu: gn, kab, p: D.posko[bp], km: bpd });
    }
    // usulan dengan jarak tempuh dari posko_jalan_kal/sum.js
    if (ri >= 0) (J.tambah[R] || []).forEach(([la, lo, u, gn]) => {
      let bp = -1, bpd = Infinity; D.posko.forEach((p, i) => { const d = hv(la, lo, p.lat, p.lon); if (d < bpd) { bpd = d; bp = i; } });
      const kab = D.kab.find((kb) => lo >= kb.bb[0] && lo <= kb.bb[2] && la >= kb.bb[1] && la <= kb.bb[3] && inGeom(lo, la, kb.g));
      tambah.push({ lat: la, lon: lo, uid: u, gardu: gn, kab, p: D.posko[bp], km: bpd, jalan: 1 }); });
    tambah.sort((a, b2) => b2.gardu - a.gardu).forEach((t, i) => { t.no = i + 1; });
    let sisa = un.length - done.reduce((a, v) => a + v, 0); if (ri >= 0) Object.values(J.sisa[R] || {}).forEach((v) => { sisa += v; });
    // posko tanpa gardu = bisa dihilangkan
    const gg = gridOf(g.lat, g.lon, n);
    const hapus = D.posko.filter((p) => !load[p.i]).map((p) => { let bd = Infinity; within(gg, g.lat, g.lon, p.lat, p.lon, R, (i, d) => { if (d < bd) bd = d; }); return { p, km: bd }; });
    // posko berdekatan: yang gardunya lebih sedikit diusulkan relokasi ke lokasi usulan terdekat di UID yang sama
    const relok = []; const seen = new Set();
    D.posko.forEach((p) => { if (!load[p.i]) return; let q = null, qd = Infinity; within(pg, pLat, pLon, p.lat, p.lon, OPT.TH, (i, d) => { if (i !== p.i && d < qd) { qd = d; q = D.posko[i]; } }); if (!q) return;
      if (!load[q.i]) return; // posko tanpa gardu sudah masuk kategori bisa dihilangkan
      const mv = load[p.i] < load[q.i] || (load[p.i] === load[q.i] && p.i > q.i) ? p : q; if (seen.has(mv.i)) return; seen.add(mv.i); const st = mv === p ? q : p;
      let to = null, td = Infinity; tambah.forEach((t) => { if (t.uid !== mv.uid) return; const d = hv(mv.lat, mv.lon, t.lat, t.lon); if (d < td) { td = d; to = t; } });
      relok.push({ p: mv, q: st, km: qd, gl: load[mv.i], to: to ? { t: to, km: td } : null }); });
    const per = {}; UIDS.forEach((u) => { per[u] = { gardu: 0, jangkau: 0, belum: 0, tambah: 0, posko: 0, hapus: 0, relok: 0 }; });
    for (let k = 0; k < n; k++) { const o = per[UIDS[g.uid[k]]]; o.gardu++; if (np[k] >= 0) o.jangkau++; else o.belum++; }
    tambah.forEach((t) => per[t.uid].tambah++); D.posko.forEach((p) => per[p.uid] && per[p.uid].posko++); hapus.forEach((h) => per[h.p.uid] && per[h.p.uid].hapus++); relok.forEach((r) => per[r.p.uid] && per[r.p.uid].relok++);
    const Rz = { np, nd, pc, viaAir, isJ, load, tambah, sisa, hapus, relok, per, pg, pLat, pLon }; optCache.set(key, Rz); return Rz;
  }

  // ---------- interaksi ----------
  const set = (o) => dash.setParams(o);
  // daftar kab/kota: tersembunyi sampai link di bawah panel UID diklik
  const showList = (on, scroll) => { const w = $('pk-tbl-wrap'); w.hidden = !on; const l = $('pk-listlink'); if (l) { l.setAttribute('aria-expanded', String(on)); l.firstChild.textContent = (on ? 'Sembunyikan' : 'Lihat') + ' daftar kabupaten/kota' + (cur && cur.uid ? ' ' + UNAME[cur.uid] : '') + ' →'; } if (on) { drawTable(); if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  const showOpt = (on, scroll) => { const w = $('pk-opt-wrap'); w.hidden = !on; const l = $('pk-optlink'); if (l) { l.setAttribute('aria-expanded', String(on)); l.firstChild.textContent = (on ? 'Sembunyikan' : 'Lihat') + ' optimasi posko' + (cur && cur.uid ? ' ' + UNAME[cur.uid] : '') + ' →'; } if (on) { drawOpt(); if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  $('pk-uid').addEventListener('click', (e) => { if (e.target.closest('#pk-optlink')) { showOpt($('pk-opt-wrap').hidden, true); return; } if (e.target.closest('#pk-listlink')) { showList($('pk-tbl-wrap').hidden, true); return; } const b = e.target.closest('button[data-u]'); if (b) set({ pk_uid: b.dataset.u || null }); });
  // arahkan kursor ke baris UID: sorot UID itu di peta (tampilkan posko-nya)
  $('pk-uid').addEventListener('mouseover', (e) => { const b = e.target.closest('[data-hu]'); hoverU(b ? b.dataset.hu : ''); if (b) setTableUid(b.dataset.hu); });
  $('pk-uid').addEventListener('mouseleave', () => hoverU(''));
  const hoverU = (u) => { const svg = $('pk-map').querySelector('svg'); if (!svg) return; svg.querySelectorAll('.ug').forEach((g) => g.classList.toggle('hov', g.dataset.u === u)); svg.classList.toggle('pk-hovering', !!u); };
  let q = '';
  $('pk-search').addEventListener('input', (e) => { q = e.target.value.trim().toUpperCase(); drawTable(); });

  // warna UID di peta Sumkal
  const UCOL = { ACEH: '#3E7CC9', SUMUT: '#E08A3C', SUMBAR: '#3AA17E', RKR: '#8E6CC6', S2JB: '#D0574F', BABEL: '#2FA6B9', LAMPUNG: '#C9A227', KALBAR: '#6A9E3F', KALSELTENG: '#C4628A', KALTIMRA: '#4F6DB0' };
  // posisi nama UID di peta (lon, lat)
  const ULAB = { ACEH: [96.9, 4.5], SUMUT: [99.1, 2.4], SUMBAR: [100.4, -0.7], RKR: [101.9, 0.7], S2JB: [103.2, -2.9], BABEL: [106.3, -2.5], LAMPUNG: [105.0, -5.0], KALBAR: [111.2, 0.3], KALSELTENG: [114.0, -2.0], KALTIMRA: [116.4, 1.7] };
  const COL = (n) => (n === 0 ? 'color-mix(in srgb, var(--color-bad) 55%, var(--color-panel))' : n === 1 ? '#cfe8c9' : n <= 3 ? '#9fd19a' : n <= 9 ? '#5fae6a' : '#2f7d45');
  const LEG = [[0, 'Tanpa posko'], [1, '1'], [2, '2–3'], [4, '4–9'], [10, '≥ 10']];
  let cur = null;

  function render() {
    if (dash.params().tab !== 'posko') return;
    if (!need()) { const n = UIDS.filter((u) => window.__D && ('hx_geo_' + u) in window.__D).length; $('pk-msg').textContent = `Memuat data posko, batas wilayah dan koordinat gardu (${n}/${UIDS.length} UID)…`; return; }
    const D = build(); if (!D.kab.length || !D.posko.length) { $('pk-msg').textContent = 'Data posko atau batas wilayah belum tersedia.'; return; }
    $('pk-msg').textContent = '';
    const p = dash.params() || {}; const uid = UIDS.includes(p.pk_uid) ? p.pk_uid : '';
    cur = { D, uid };
    // ringkasan atas
    const K = uid ? D.kab.filter((k) => k.uid === uid) : D.kab; const PS = uid ? D.posko.filter((x) => x.uid === uid) : D.posko;
    const nol = K.filter((k) => !k.posko.length);
    $('pk-kpi').innerHTML = [
      ['Posko yantek', f0.format(PS.length), uid ? UNAME[uid] : 'Sumkal'],
      ['Personel yantek', f0.format(PS.reduce((a, x) => a + x.yt, 0)), PS.some((x) => !x.yt) ? `${f0.format(PS.filter((x) => !x.yt).length)} posko belum mengisi jumlah yantek` : 'jumlah yantek di posko'],
      ['Kab/kota dengan posko', `${f0.format(K.length - nol.length)} <small>dari ${f0.format(K.length)}</small>`, `${f1.format((K.length - nol.length) / K.length * 100)}% kab/kota`],
      ['Kab/kota tanpa posko', f0.format(nol.length), nol.length ? `terjauh ${f1.format(Math.max(...nol.map((k) => (k.near ? k.near.km : 0))))} km ke posko terdekat` : 'semua kab/kota punya posko'],
    ].map(([l, v, s], i) => `<div class="pk-k${i === 3 && nol.length ? ' bad' : ''}"><span>${esc(l)}</span><b>${v}</b><small>${esc(s)}</small></div>`).join('');
    // kartu per UID
    $('pk-uid').innerHTML = `<div class="pk-uh"><b>Posko dan kab/kota per UID</b>${uid ? '<button type="button" class="pk-back" data-u="">← Seluruh Sumkal</button>' : '<span>Klik UID untuk memperbesar</span>'}</div>
      <div class="pk-ur pk-uth"><span>UID</span><span>Kab/kota</span><span>Posko</span><span>Yantek</span><span>Tanpa posko</span></div>` +
      UIDS.map((u) => { const o = D.per[u]; return `<button type="button" class="pk-u pk-ur${u === uid ? ' on' : ''}" data-u="${u === uid ? '' : u}" data-hu="${u}" aria-pressed="${u === uid}" style="--uc:${UCOL[u]}"><span class="pk-un"><i></i>${esc(UNAME[u])}</span><span>${f0.format(o.kab)}</span><span>${f0.format(o.posko)}</span><span class="${o.yt ? '' : 'z'}" title="${o.ytNol ? f0.format(o.ytNol) + ' posko belum mengisi jumlah yantek' : ''}">${o.yt ? f0.format(o.yt) + (o.ytNol ? '*' : '') : '–'}</span><span class="${o.kabNol ? 'bad' : 'z'}">${o.kabNol ? f0.format(o.kabNol) : '–'}</span></button>`; }).join('') +
      `<div class="pk-ur pk-utot"><span class="pk-un">Sumkal</span><span>${f0.format(D.kab.length)}</span><span>${f0.format(D.posko.length)}</span><span>${f0.format(D.posko.reduce((a, x) => a + x.yt, 0))}*</span><span class="${D.kab.some((k) => !k.posko.length) ? 'bad' : 'z'}">${f0.format(D.kab.filter((k) => !k.posko.length).length)}</span></div>` +
      `<p class="pk-ufoot">* sebagian posko belum mengisi jumlah yantek; Sumut dan Kalselteng belum mengisi sama sekali (–).</p>` +
      `<button type="button" class="pk-listlink" id="pk-listlink" aria-controls="pk-tbl-wrap" aria-expanded="${!$('pk-tbl-wrap').hidden}">${$('pk-tbl-wrap').hidden ? 'Lihat daftar kabupaten/kota' : 'Sembunyikan daftar kabupaten/kota'}${uid ? ' ' + esc(UNAME[uid]) : ''} →</button>` +
      `<button type="button" class="pk-listlink" id="pk-optlink" aria-controls="pk-opt-wrap" aria-expanded="${!$('pk-opt-wrap').hidden}">${$('pk-opt-wrap').hidden ? 'Lihat optimasi posko' : 'Sembunyikan optimasi posko'}${uid ? ' ' + esc(UNAME[uid]) : ''} →</button>`;
    drawMap(); drawTable(); drawOpt();
  }

  function kabTip(k) {
    const n = k.posko.length; const rows = [[null, 'UID', UNAME[k.uid]], [null, 'Posko', f0.format(n)]];
    if (n) {
      rows.push([null, 'Yantek', k.yt ? f0.format(k.yt) : 'belum diisi'], [null, 'Kecamatan berposko', `${f0.format(k.kec.size)} dari ${f0.format(k.nKec)}`]);
      const top = [...k.kec.values()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([nm, c]) => `${nm} ${c}`).join(', ');
      if (top) rows.push([null, 'Kecamatan', top + (k.kec.size > 4 ? ', …' : '')]);
    } else if (k.near) rows.push([null, 'Posko terdekat', `${k.near.p.nama} (${short(k.near.p.kab ? k.near.p.kab.n : '')})`], [null, 'Jarak', `± ${f1.format(k.near.km)} km dari titik tengah`]);
    if (k.id === '2171') rows.push([null, 'Catatan', 'Kota Batam dilayani PLN Batam']);
    return [short(k.n), rows];
  }

  // Peta sendiri (SVG): seluruh Sumkal = warna per UID + nama UID; arahkan kursor ke UID untuk melihat posko dan kab/kota tanpa posko.
  // UID terpilih = warna kab/kota menurut jumlah posko dan semua titik posko.
  const merc = ([lon, lat]) => [lon * Math.PI / 180, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
  let tipEl = null;
  // titik gardu digambar di canvas (ratusan ribu titik); indeks layar untuk mendeteksi gardu di bawah kursor
  let scr = null;
  function drawGardu(box, W, H, P, uid, O, rr) {
    const cv = box.querySelector('.pk-cv'); const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.aspectRatio = `${W} / ${H}`;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); const r = rr || (uid ? 1.5 : 0.95); const ui = uid ? UIDS.indexOf(uid) : -1;
    const xs = new Float32Array(G.n), ys = new Float32Array(G.n); const grid = new Map();
    const draw = (cover) => { ctx.fillStyle = cover ? (uid ? 'rgba(20,50,95,.45)' : 'rgba(20,50,95,.32)') : 'rgba(232,121,26,.95)'; ctx.beginPath();
      for (let k = 0; k < G.n; k++) { if (ui >= 0 && G.uid[k] !== ui) continue; if ((O.np[k] >= 0) !== cover) continue; const [x, y] = P([G.lon[k], G.lat[k]]); xs[k] = x; ys[k] = y; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
        const c = (x >> 3) * 4096 + (y >> 3); let a = grid.get(c); if (!a) grid.set(c, a = []); a.push(k); } ctx.fill(); };
    draw(true); draw(false); scr = { xs, ys, grid };
  }
  const pickGardu = (x, y, rad) => { if (!scr) return -1; let b = -1, bd = rad * rad; const cx = x >> 3, cy = y >> 3;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) { const a = scr.grid.get(i * 4096 + j); if (!a) continue; for (const k of a) { const d = (scr.xs[k] - x) ** 2 + (scr.ys[k] - y) ** 2; if (d < bd) { bd = d; b = k; } } } return b; };
  // posko untuk gardu k: jarak tempuh (jalan + sungai + kapal); garis lurus bila data jarak tempuh tidak ada
  function gPosko(k, D, O) {
    const t = jTop(k);
    if (t) { const ids = t.filter(([, d]) => d <= OPT.R); return { jalan: true, ids, n: O.pc[k], near: t[0] || null, air: !!(O.viaAir[k] & 1), jauh: !!(O.viaAir[k] & 2) }; }
    const ids = []; within(O.pg, O.pLat, O.pLon, G.lat[k], G.lon[k], OPT.R, (i, d) => ids.push([i, d])); ids.sort((a, b) => a[1] - b[1]);
    let near = null; if (!ids.length) { let bd = Infinity, bp = -1; D.posko.forEach((p, i) => { const d = hv(G.lat[k], G.lon[k], p.lat, p.lon); if (d < bd) { bd = d; bp = i; } }); if (bp >= 0) near = [bp, bd]; }
    return { jalan: false, ids, n: ids.length, near };
  }
  function gTip(k, D, O) {
    const gi = gInfo(k), x = gPosko(k, D, O); const u = x.jalan ? ' km tempuh' : ' km';
    const rows = [['Kode', gi.kode || '–'], ['Penyulang', gi.peny || '–'], ['UID', UNAME[UIDS[G.uid[k]]]], [`Posko ≤ ${OPT.R}${u}`, x.n ? f0.format(x.n) + ' posko' : 'belum terjangkau posko']];
    const fmt = ([i, d]) => `${D.posko[i].nama} (${f1.format(d)}${u}${x.jalan ? ', ± ' + menit(d) + ' menit' : ''})`;
    if (x.ids.length) rows.push(['Posko', x.ids.slice(0, 5).map(fmt).join(', ') + (x.n > 5 ? `, +${x.n - 5} lainnya` : '')]);
    else if (x.near) rows.push(['Posko terdekat', fmt(x.near)]);
    else if (x.jalan) rows.push(['Posko terdekat', 'lebih dari 50 km tempuh']);
    if (x.jalan && x.near) rows.push(['Jarak', x.air ? 'jalan + perahu/kapal (rute tercepat melewati sungai atau penyeberangan)' : 'lewat jalan']);
    if (x.jauh) rows.push(['Catatan', 'gardu lebih dari 2 km dari jalan di OpenStreetMap']);
    return [gi.nama || gi.kode || 'Gardu', rows, x];
  }
  function drawMap() {
    const { D, uid } = cur; const box = $('pk-map'); const O = optim(D);
    const W = Math.max(320, box.clientWidth || 900);
    const show = uid ? D.kab.filter((k) => k.uid === uid) : D.kab;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    show.forEach((k) => { const [a, b] = merc([k.bb[0], k.bb[3]]), [c, d] = merc([k.bb[2], k.bb[1]]); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); });
    const H = Math.round(Math.max(340, Math.min(640, W * (y1 - y0) / (x1 - x0) + 24)));
    // kab/kota disorot dari tabel: tinggi peta tetap, isi diperbesar ke kab/kota itu
    const kf = selK >= 0 ? D.kab[selK] : null;
    if (kf) { [x0, y0] = merc([kf.bb[0], kf.bb[3]]); [x1, y1] = merc([kf.bb[2], kf.bb[1]]); const mx = (x1 - x0) * 0.08 + 1e-4, my = (y1 - y0) * 0.08 + 1e-4; x0 -= mx; x1 += mx; y0 -= my; y1 += my; }
    const pad = 12, k = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0));
    const ox = (W - k * (x1 - x0)) / 2 - k * x0, oy = (H - k * (y1 - y0)) / 2 - k * y0;
    const P = (c) => { const [x, y] = merc(c); return [ox + k * x, oy + k * y]; };
    const d = (g) => g.map((poly) => poly.map((ring) => 'M' + ring.map((c) => P(c).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('')).join('');
    if (kf) return drawKabMap(D, O, box, kf, W, H, P, d);
    let h = `<svg class="pk-svg${uid ? ' focus' : ''}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Peta posko yantek ${uid ? UNAME[uid] : 'Sumatera dan Kalimantan'}">`;
    if (uid) h += `<g class="ctx">${D.kab.filter((x) => x.uid !== uid).map((x) => `<path d="${d(x.g)}"/>`).join('')}</g>`;
    (uid ? [uid] : UIDS).forEach((u) => {
      const ks = show.filter((x) => x.uid === u); if (!ks.length) return;
      h += `<g class="ug" data-u="${u}" style="--uc:${UCOL[u]}">` + ks.map((x) => `<path class="kb${x.posko.length ? '' : ' nol'}" data-k="${x.id}" d="${d(x.g)}"${uid ? ` style="fill:${COL(x.posko.length)}"` : ''}/>`).join('');
      if (!uid) { const [lx, ly] = P(ULAB[u]); h += `<text class="ul" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(UNAME[u])}</text>`; }
      h += '</g>';
    });
    h += '</svg>';
    box.innerHTML = h + `<canvas class="pk-cv" aria-hidden="true"></canvas><svg class="pk-ovs" viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true"><g class="ov"></g></svg><div class="pk-tip" hidden></div>`;
    drawGardu(box, W, H, P, uid, O);
    tipEl = box.querySelector('.pk-tip');
    const svg = box.querySelector('svg');
    const kabById = new Map(D.kab.map((x) => [x.id, x]));
    const ov = box.querySelector('.pk-ovs .ov'); let hovG = -1;
    // gardu disorot: lingkaran radius R km, garis ke posko dalam radius, dan titik posko
    const showG = (k) => { if (k === hovG) return; hovG = k; if (k < 0) { ov.innerHTML = ''; return; }
      const la = G.lat[k], lo = G.lon[k]; const [cx, cy] = P([lo, la]); const [, ry] = P([lo, la + OPT.R / 111.32]); const rr = Math.abs(cy - ry); const x = gPosko(k, D, O);
      // garis lurus: lingkaran radius; jarak tempuh: tanpa lingkaran (jangkauan mengikuti jalan/sungai)
      let o = x.jalan ? '' : `<circle class="rad" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}"/>`;
      x.ids.forEach(([i]) => { const p = D.posko[i]; const [x, y] = P([p.lon, p.lat]); o += `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><circle class="ps" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${uid ? 4.5 : 3.6}"/>`; });
      o += `<circle class="gsel" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${uid ? 5 : 4}"/>`; ov.innerHTML = o; };
    const sx = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    svg.addEventListener('mousemove', (e) => {
      const ugH = e.target.closest('.ug'); if (ugH) setTableUid(ugH.dataset.u);
      const [mx, my] = sx(e); const gk = pickGardu(mx, my, uid ? 7 : 5); const pth = e.target.closest('path[data-k]'); let head = '', rows = [];
      if (gk >= 0) { showG(gk); [head, rows] = gTip(gk, D, O); }
      else { showG(-1); }
      if (gk < 0 && pth) { const t = kabTip(kabById.get(pth.dataset.k)); head = t[0]; rows = t[1].map((r) => [r[1], r[2]]); }
      if (!head) { tipEl.hidden = true; return; }
      tipEl.innerHTML = `<b>${esc(head)}</b>` + rows.map(([a, b]) => `<div><span>${esc(a)}</span>${esc(b)}</div>`).join('');
      const r = box.getBoundingClientRect(); tipEl.hidden = false;
      const tw = tipEl.offsetWidth, th = tipEl.offsetHeight; let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
      if (x + tw > r.width) x = e.clientX - r.left - tw - 14; if (y + th > r.height) y = Math.max(0, e.clientY - r.top - th - 14);
      tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
    });
    svg.addEventListener('mouseleave', () => { tipEl.hidden = true; showG(-1); });
    svg.addEventListener('click', (e) => {
      const g = e.target.closest('.ug'), pth = e.target.closest('path[data-k]');
      if (!uid && g) { set({ pk_uid: g.dataset.u }); return; }
      if (uid && pth) { const x = kabById.get(pth.dataset.k); $('pk-search').value = short(x.n); q = short(x.n).toUpperCase(); showList(true, true); }
    });
    const GLEG = `<span><i class="gd"></i>Gardu terjangkau posko ≤ ${OPT.R} km</span><span><i class="gd nol"></i>Gardu belum terjangkau</span><span><i class="dot"></i>Posko (saat gardu disorot)</span>`;
    $('pk-legend').innerHTML = uid
      ? '<b>Jumlah posko per kab/kota</b>' + LEG.map(([n, l]) => `<span><i style="background:${COL(n)}"></i>${l}</span>`).join('') + GLEG
      : UIDS.map((u) => `<span><i style="background:${UCOL[u]}"></i>${esc(UNAME[u])}</span>`).join('') + GLEG + '<span><i style="background:var(--color-bad)"></i>Kab/kota tanpa posko (saat UID disorot)</span>';
    $('pk-note').textContent = `Titik = ${f0.format(G.n)} gardu distribusi (Database Aset, ALL DATA ASET JARINGAN sheet Gardu). Arahkan kursor ke gardu untuk menampilkan posko dalam ${OPT.R} km dan jumlahnya; jarak = jarak tempuh lewat jalan, sungai, dan penyeberangan (OpenStreetMap); ` + (uid ? 'arahkan ke kab/kota untuk jumlah posko atau posko terdekat; klik kab/kota untuk melihatnya di daftar kab/kota.' : 'klik UID untuk memperbesar.') + (D.tanpaKab.length ? ` ${D.tanpaKab.length} titik posko berada di luar batas kab/kota Sumkal dan tidak dihitung.` : '');
  }

  function drawKabMap(D, O, box, kf, W, H, P, d) {
    const inv = (x, y) => [x, y]; void inv;
    const [lonA, latB] = [kf.bb[0] - (kf.bb[2] - kf.bb[0]) * 0.6 - 0.3, kf.bb[3] + (kf.bb[3] - kf.bb[1]) * 0.6 + 0.3], lonB = kf.bb[2] + (kf.bb[2] - kf.bb[0]) * 0.6 + 0.3, latA = kf.bb[1] - (kf.bb[3] - kf.bb[1]) * 0.6 - 0.3;
    const nb = D.kab.filter((x) => x !== kf && x.bb[2] >= lonA && x.bb[0] <= lonB && x.bb[3] >= latA && x.bb[1] <= latB);
    let h = `<svg class="pk-svg focus kf" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Peta ${esc(short(kf.n))}"><g class="ctx">${nb.map((x) => `<path data-k="${x.id}" d="${d(x.g)}"/>`).join('')}</g>`;
    h += `<g class="ug" data-u="${kf.uid}" style="--uc:${UCOL[kf.uid]}"><path class="kb kfp" data-k="${kf.id}" d="${d(kf.g)}"/></g>`;
    let ps = ''; D.posko.forEach((p) => { if (p.lon < lonA || p.lon > lonB || p.lat < latA || p.lat > latB) return; const [x, y] = P([p.lon, p.lat]); const inn = p.kab === kf; ps += `<circle class="${inn ? 'in' : 'out'}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${inn ? 5 : 3.6}"/>`; });
    const o = tblSt && tblSt[selK]; let best = ''; if (o && o.best >= 0) { const [x, y] = P([G.lon[o.best], G.lat[o.best]]); best = `<circle class="best" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/>`; }
    h += '</svg>';
    box.innerHTML = h + `<canvas class="pk-cv" aria-hidden="true"></canvas><svg class="pk-ovs" viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true"><g class="kfp-ps">${best}${ps}</g><g class="ov"></g></svg><div class="pk-tip" hidden></div><div class="pk-kfbar" id="pk-kfbar" hidden></div>`;
    drawGardu(box, W, H, P, kf.uid, O, 2);
    tipEl = box.querySelector('.pk-tip'); drawMapHead();
    const svg = box.querySelector('svg'); const kabById = new Map(D.kab.map((x) => [x.id, x]));
    svg.addEventListener('mousemove', (e) => { const r = svg.getBoundingClientRect(); const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height; const gk = pickGardu(mx, my, 7); const pth = e.target.closest('path[data-k]'); let head = '', rows = [];
      if (gk >= 0) { [head, rows] = gTip(gk, D, O); }
      else if (pth) { const t = kabTip(kabById.get(pth.dataset.k)); head = t[0]; rows = t[1].map((x) => [x[1], x[2]]); }
      if (!head) { tipEl.hidden = true; return; }
      tipEl.innerHTML = `<b>${esc(head)}</b>` + rows.map(([a, b]) => `<div><span>${esc(a)}</span>${esc(b)}</div>`).join('');
      const bx = box.getBoundingClientRect(); tipEl.hidden = false; const tw = tipEl.offsetWidth, th = tipEl.offsetHeight; let x = e.clientX - bx.left + 14, y = e.clientY - bx.top + 14;
      if (x + tw > bx.width) x = e.clientX - bx.left - tw - 14; if (y + th > bx.height) y = Math.max(0, e.clientY - bx.top - th - 14); tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; });
    svg.addEventListener('mouseleave', () => { tipEl.hidden = true; });
    $('pk-legend').innerHTML = `<span><i class="gd"></i>Gardu dengan posko ≤ ${OPT.R} km</span><span><i class="gd nol"></i>Gardu tanpa posko</span><span><i class="dot"></i>Posko di kab/kota ini</span><span><i class="dot out"></i>Posko sekitar</span>` + (best ? '<span><i class="best"></i>Gardu dengan posko terbanyak</span>' : '');
  }

  // kab/kota tiap gardu (titik dalam batas kab/kota; hanya kab/kota di UID gardu itu yang dicek), dihitung sekali
  let gKab = null;
  function gardKab(D) {
    if (gKab) return gKab; const out = new Int16Array(G.n).fill(-1);
    const byU = UIDS.map((u) => D.kab.map((k, i) => [k, i]).filter(([k]) => k.uid === u));
    for (let j = 0; j < G.n; j++) { const lo = G.lon[j], la = G.lat[j]; const L = byU[G.uid[j]];
      for (const [k, i] of L) { if (lo < k.bb[0] || lo > k.bb[2] || la < k.bb[1] || la > k.bb[3]) continue; if (inGeom(lo, la, k.g)) { out[j] = i; break; } } }
    gKab = out; gByK = D.kab.map(() => []); for (let j = 0; j < G.n; j++) if (out[j] >= 0) gByK[out[j]].push(j); return out;
  }
  let gByK = null;
  // tabel kab/kota mengikuti UID yang disorot di peta (atau UID terpilih)
  let hovTU = '';
  const setTableUid = (u) => { if (!u || u === hovTU || (cur && cur.uid)) return; hovTU = u; drawTable(); };
  $('pk-tbl-all').addEventListener('click', () => { hovTU = ''; drawTable(); });
  function drawTable() {
    if (!cur || $('pk-tbl-wrap').hidden) return; const { D } = cur; const tu = cur.uid || hovTU; const O = optim(D); const KG = gardKab(D);
    const idx = new Map(D.kab.map((k, i) => [k, i]));
    const st = D.kab.map(() => ({ n: 0, cov: 0, unc: 0, best: -1 }));
    for (let j = 0; j < G.n; j++) { const ki = KG[j]; if (ki < 0) continue; const o = st[ki]; o.n++; if (O.np[j] >= 0) o.cov++; else o.unc++; if (O.pc[j] && (o.best < 0 || O.pc[j] > O.pc[o.best] || (O.pc[j] === O.pc[o.best] && O.nd[j] < O.nd[o.best]))) o.best = j; }
    let K = D.kab.filter((k) => !tu || k.uid === tu);
    if (q) K = K.filter((k) => (short(k.n) + ' ' + k.n + ' ' + UNAME[k.uid]).toUpperCase().includes(q));
    K.sort((a, b) => st[idx.get(b)].unc - st[idx.get(a)].unc || st[idx.get(b)].n - st[idx.get(a)].n);
    $('pk-tbl-h').textContent = 'Kabupaten/kota' + (tu ? ' · ' + UNAME[tu] : ' · Sumkal');
    $('pk-tbl-all').hidden = !hovTU || !!cur.uid;
    $('pk-count').textContent = `${f0.format(K.length)} kab/kota` + (cur.uid ? '' : ' · arahkan kursor ke wilayah UID di peta untuk mengganti isi tabel');
    $('pk-tbody').innerHTML = K.map((k) => { const o = st[idx.get(k)]; const n = k.posko.length; const bg = o.best >= 0 ? gInfo(o.best) : null;
      return `<tr class="${o.unc ? 'nol' : ''}" data-ki="${idx.get(k)}"><td><b>${esc(short(k.n))}</b></td><td>${esc(UNAME[k.uid])}</td><td class="num">${n ? f0.format(n) : '<span class="pk-zero">0</span>'}</td><td class="num">${f0.format(o.n)}</td>
        <td class="num"><b>${f0.format(o.cov)}</b>${o.n ? ` <span class="pk-muted">(${f1.format(o.cov / o.n * 100)}%)</span>` : ''}</td>
        <td>${bg ? `${esc(bg.nama || bg.kode)} <span class="pk-muted">· ${esc(bg.peny)}</span> · <b>${f0.format(O.pc[o.best])} posko</b>` : '<span class="pk-muted">–</span>'}</td>
        <td class="num">${o.unc ? `<b class="pk-zero">${f0.format(o.unc)}</b>` : '–'}</td></tr>`; }).join('') || '<tr><td colspan="7" class="pk-muted">Tidak ada kab/kota yang cocok.</td></tr>';
    tblSt = st; markRow(); drawMapHead();
  }
  // kab/kota disorot di tabel -> peta utama memperbesar ke kab/kota itu (klik baris = kunci, tetap saat kursor keluar tabel)
  let tblSt = null, selK = -1, kfPin = false, kfT;
  const markRow = () => { $('pk-tbody').querySelectorAll('tr.sel').forEach((r) => r.classList.remove('sel')); const tr = selK >= 0 && $('pk-tbody').querySelector(`tr[data-ki="${selK}"]`); if (tr) tr.classList.add('sel'); };
  const focusKab = (ki, pin) => { if (pin !== undefined) kfPin = pin; if (ki === selK) { markRow(); drawMapHead(); return; } clearTimeout(kfT); selK = ki; markRow(); kfT = setTimeout(drawMap, 70); };
  $('pk-tbody').addEventListener('mouseover', (e) => { const tr = e.target.closest('tr[data-ki]'); if (tr && !kfPin) focusKab(+tr.dataset.ki); });
  $('pk-tbody').addEventListener('mouseleave', () => { if (!kfPin && selK >= 0) { clearTimeout(kfT); kfT = setTimeout(() => { if (!kfPin) { selK = -1; markRow(); drawMap(); } }, 350); } });
  $('pk-tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-ki]'); if (!tr) return; focusKab(+tr.dataset.ki, true); $('pk-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  function drawMapHead() { const el = $('pk-kfbar'); if (!el) return; const k = selK >= 0 && cur ? cur.D.kab[selK] : null; el.hidden = !k; if (!k) return; const o = tblSt && tblSt[selK];
    el.innerHTML = `<b>${esc(short(k.n))}</b> · ${esc(UNAME[k.uid])}` + (o ? ` · ${f0.format(k.posko.length)} posko · ${f0.format(o.cov)} gardu dengan posko · <span class="pk-zero">${f0.format(o.unc)}</span> gardu tanpa posko` : '') + ` <button type="button" class="pk-back" id="pk-kfx">${kfPin ? 'Tutup' : 'Klik baris tabel untuk mengunci'}</button>`;
    const x = $('pk-kfx'); if (kfPin) x.onclick = () => { kfPin = false; selK = -1; markRow(); drawMap(); }; else x.disabled = true; }

  // ---------- optimasi posko ----------
  let optTab = 'tambah', oq = '';
  $('pk-opt-wrap').addEventListener('change', (e) => { if (e.target.id === 'pk-opt-r') { OPT.R = +e.target.value; render(); } if (e.target.id === 'pk-opt-th') { OPT.TH = +e.target.value; render(); } });
  $('pk-opt-wrap').addEventListener('click', (e) => { const b = e.target.closest('button[data-ot]'); if (b) { optTab = b.dataset.ot; drawOpt(); } });
  $('pk-opt-q').addEventListener('input', (e) => { oq = e.target.value.trim().toUpperCase(); drawOpt(); });
  function drawOpt() {
    if (!cur || $('pk-opt-wrap').hidden) return; const { D, uid } = cur; const O = optim(D);
    const inU = (u) => !uid || u === uid;
    const T = O.tambah.filter((t) => inU(t.uid)), H = O.hapus.filter((h) => inU(h.p.uid)), RL = O.relok.filter((r) => inU(r.p.uid));
    const sumU = (f) => (uid ? [uid] : UIDS).reduce((a, u) => a + O.per[u][f], 0);
    const nG = sumU('gardu'), nJ = sumU('jangkau'), nB = sumU('belum'), nP = sumU('posko');
    $('pk-opt-sum').innerHTML = [
      ['Gardu terjangkau posko', `${f1.format(nG ? nJ / nG * 100 : 0)}%`, `${f0.format(nJ)} dari ${f0.format(nG)} gardu ≤ ${OPT.R} km`, ''],
      ['Usulan penambahan posko', f0.format(T.length), `lokasi baru untuk ${f0.format(T.reduce((a, t) => a + t.gardu, 0))} dari ${f0.format(nB)} gardu belum terjangkau`, 'warn'],
      ['Posko bisa dihilangkan', f0.format(H.length), `tidak mendapat gardu (dari ${f0.format(nP)} posko)`, 'bad'],
      ['Posko perlu relokasi', f0.format(RL.length), `< ${OPT.TH} km dari posko lain`, 'warn'],
      ['Rata-rata gardu per posko', f0.format(Math.round(nJ / Math.max(1, nP - H.length))), 'posko yang mendapat gardu', ''],
    ].map(([l, v, s2, c]) => `<div class="pk-k ${c}"><span>${esc(l)}</span><b>${v}</b><small>${esc(s2)}</small></div>`).join('');
    $('pk-opt-uid').innerHTML = '<tr><th>UID</th><th class="num">Gardu</th><th class="num">Terjangkau</th><th class="num">Belum terjangkau</th><th class="num">Usulan posko baru</th><th class="num">Posko</th><th class="num">Bisa dihilangkan</th><th class="num">Perlu relokasi</th></tr>' +
      (uid ? [uid] : UIDS).map((u) => { const o = O.per[u]; return `<tr><td><span class="pk-un" style="--uc:${UCOL[u]}"><i></i>${esc(UNAME[u])}</span></td><td class="num">${f0.format(o.gardu)}</td><td class="num">${f1.format(o.gardu ? o.jangkau / o.gardu * 100 : 0)}%</td><td class="num">${o.belum ? `<b class="pk-warn">${f0.format(o.belum)}</b>` : '–'}</td><td class="num">${o.tambah ? `<b class="pk-warn">${f0.format(o.tambah)}</b>` : '–'}</td><td class="num">${f0.format(o.posko)}</td><td class="num">${o.hapus ? `<b class="pk-zero">${f0.format(o.hapus)}</b>` : '–'}</td><td class="num">${o.relok ? `<b class="pk-warn">${f0.format(o.relok)}</b>` : '–'}</td></tr>`; }).join('');
    $('pk-opt-tabs').querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.ot === optTab)); const n = { tambah: T.length, hapus: H.length, relok: RL.length }[b.dataset.ot]; b.querySelector('em').textContent = f0.format(n); });
    const m = (s2) => !oq || s2.toUpperCase().includes(oq);
    const loc = (p) => [p.kec ? 'Kec. ' + p.kec.n : '', p.kab ? short(p.kab.n) : ''].filter(Boolean).join(', ');
    const ll = (la, lo) => `${la.toFixed(4)}, ${lo.toFixed(4)}`;
    let head = '', rows = [];
    if (optTab === 'tambah') {
      head = '<th>No.</th><th>Usulan lokasi (lat, lon)</th><th>UID</th><th>Kab/kota</th><th class="num">Gardu terjangkau</th><th>Posko terdekat saat ini</th><th class="num">Jarak</th>';
      rows = T.filter((t) => m(UNAME[t.uid] + ' ' + (t.kab ? t.kab.n : '') + ' ' + (t.p ? t.p.nama : ''))).map((t, i) => `<tr><td>${i + 1}</td><td><b>${ll(t.lat, t.lon)}</b></td><td>${esc(UNAME[t.uid])}</td><td>${esc(t.kab ? short(t.kab.n) : '–')}</td><td class="num"><b>${f0.format(t.gardu)}</b></td><td>${t.p ? esc(t.p.nama) : '–'}</td><td class="num">${f1.format(t.km)} km</td></tr>`);
    } else if (optTab === 'hapus') {
      head = '<th>Posko</th><th>UID</th><th>UP3 / ULP</th><th>Lokasi</th><th class="num">Gardu terdekat</th>';
      rows = H.filter((h) => m(h.p.nama + ' ' + UNAME[h.p.uid] + ' ' + h.p.up3 + ' ' + h.p.ulp + ' ' + loc(h.p))).sort((a, b) => (isFinite(b.km) ? b.km : 1e9) - (isFinite(a.km) ? a.km : 1e9)).map((h) => `<tr><td><b>${esc(h.p.nama)}</b></td><td>${esc(UNAME[h.p.uid])}</td><td>${esc([h.p.up3, h.p.ulp].filter(Boolean).join(' / ') || '–')}</td><td>${esc(loc(h.p) || '–')}</td><td class="num">${isFinite(h.km) ? `${f1.format(h.km)} km <span class="pk-muted">(gardunya lebih dekat ke posko lain)</span>` : `<span class="pk-muted">tidak ada gardu ≤ ${OPT.R} km</span>`}</td></tr>`);
    } else {
      head = '<th>Posko diusulkan relokasi</th><th>UID</th><th class="num">Gardu</th><th>Posko berdekatan</th><th class="num">Jarak</th><th>Usulan tujuan (lokasi usulan)</th><th class="num">Jarak</th>';
      rows = RL.filter((r) => m(r.p.nama + ' ' + r.q.nama + ' ' + UNAME[r.p.uid])).sort((a, b) => a.km - b.km).map((r) => `<tr><td><b>${esc(r.p.nama)}</b> <span class="pk-muted">${esc(loc(r.p))}</span></td><td>${esc(UNAME[r.p.uid])}</td><td class="num">${f0.format(r.gl)}</td><td>${esc(r.q.nama)}</td><td class="num">${f1.format(r.km)} km</td><td>${r.to ? `No. ${r.to.t.no} · ${ll(r.to.t.lat, r.to.t.lon)}${r.to.t.kab ? ' · ' + esc(short(r.to.t.kab.n)) : ''}` : '<span class="pk-muted">tidak ada usulan lokasi di UID ini</span>'}</td><td class="num">${r.to ? `<b>${f1.format(r.to.km)}</b> km` : ''}</td></tr>`);
    }
    $('pk-opt-thead').innerHTML = `<tr>${head}</tr>`;
    $('pk-opt-tbody').innerHTML = rows.join('') || `<tr><td colspan="7" class="pk-muted">Tidak ada data.</td></tr>`;
    $('pk-opt-count').textContent = `${f0.format(rows.length)} baris` + (optTab === 'tambah' && O.sisa ? ` · ${f0.format(O.sisa)} gardu belum terjangkau tersebar (< 10 gardu per lokasi), tidak diusulkan` : '');
  }

  SSD.onData(render);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cur && !$('posko').hidden) drawMap(); }, 200); });
  new MutationObserver(() => { if (!$('posko').hidden) render(); }).observe($('posko'), { attributes: true, attributeFilter: ['hidden'] });
  render();
})();
