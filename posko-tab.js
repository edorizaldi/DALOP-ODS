// Tab Siaga · Pemantauan Posko: sebaran posko yantek terhadap kabupaten/kota (dan kecamatan) Sumatera–Kalimantan.
// Data: posko_yantek.js ([uid, up3, ulp, nama, jumlah yantek, lon, lat, vendor] dari koordinat_posko_yantek_sumkal_final.xlsx sheet All UID; vendor dari sheet per UID),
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
  // ---------- aset GI dan pembangkit (sheet GI hirarki aset jaringan, gi_identitas: kolom tipe = NAMA_ASSET) ----------
  // GI, GI 150 kV, GITET 275 kV, GIS: +4 yantek GI per aset; PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH: +8 yantek pembangkit per aset;
  // tipe "Tidak diisi": dicatat untuk pemutakhiran data; tipe lain (GH) belum punya aturan penambahan.
  const AS_GI = ['GI', 'GI 150 kV', 'GITET 275 kV', 'GIS'], AS_PB = ['PLTD', 'PLTMG', 'PLTU', 'PLTBM', 'PLTA', 'PLTG', 'PLTBG', 'PLTMH'], YT_GI = 4, YT_PB = 8;
  const AS_K = { gi: 'GI', pb: 'Pembangkit', kosong: 'Tipe belum diisi', lain: 'Tipe lain' };
  let asSrc = null, asList = [];
  function asetAll() {
    const A = window.__D.gi_identitas || []; if (A === asSrc) return asList; asSrc = A;
    asList = A.map((g) => { const t = g.tipe || 'Tidak diisi'; const k = AS_GI.includes(t) ? 'gi' : AS_PB.includes(t) ? 'pb' : t === 'Tidak diisi' ? 'kosong' : 'lain';
      const la = parseFloat(g.lat), lo = parseFloat(g.lon); const ok = isFinite(la) && isFinite(lo) && la > -12 && la < 9 && lo > 90 && lo < 142;
      return { kode: g.kode, aset: g.aset, nama: g.nama, uid: g.uid, up3: g.up3, ulp: g.ulp, t, k, lat: ok ? la : null, lon: ok ? lo : null, yt: k === 'gi' ? YT_GI : k === 'pb' ? YT_PB : 0 }; });
    return asList;
  }
  const short = (n) => String(n || '').replace(/^Kabupaten\s+/i, 'Kab. ');

  // ---------- muat data saat tab dibuka ----------
  const DATA_V = '20261209b';
  const LAZY = ['posko_beban', 'posko_yantek', 'wilayah_kab', 'wilayah_kec', 'posko_jalan_kal', 'posko_jalan_sum', 'posko_gangguan', 'posko_lisdes', 'posko_profil', 'posko_kodeg', 'posko_kalk', ...UIDS.map((u) => 'hx_geo_' + u)];
  // pemuatan berkas data: bila satu berkas tidak selesai dalam 25 detik (mis. CDN pratinjau lambat), dicoba ulang sampai 2 kali
  const loading = new Set(), tries = {}, gagal = new Set();
  const need = () => {
    let ready = true;
    LAZY.forEach((id) => {
      if (window.__D && id in window.__D) return; ready = false; if (loading.has(id) || gagal.has(id)) return; loading.add(id);
      const n = (tries[id] = (tries[id] || 0) + 1);
      const s = document.createElement('script'); s.src = id + '.js?v=' + DATA_V + (n > 1 ? '&r=' + n + Date.now() : ''); // naikkan DATA_V bila berkas data posko/jarak diganti
      const done = () => { clearTimeout(t); loading.delete(id); };
      const retry = () => { done(); s.remove(); if (tries[id] >= 3) { gagal.add(id); window.__D = window.__D || {}; } render(); };
      const t = setTimeout(retry, 25000);
      s.onload = () => { done(); if (!(window.__D && id in window.__D)) { retry(); return; } render(); };
      s.onerror = retry;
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
    // profil gangguan per ULP (posko_profil.js, rekap WO per posko ULP): [laporan, selesai, selesai %, laporan RT, RT menit, sumber, nama di rekap]
    const PF = (window.__D.posko_profil || {}).ulp || {}; const nzU = (x) => String(x || '').toUpperCase().replace(/\b(POSKO|ULP|UP3)\b/g, ' ').replace(/[^A-Z0-9]/g, '');
    const posko = P.map(([uid, up3, ulp, nama, yt, lon, lat, vendor], i) => ({ i, uid, up3, ulp, nama: nama || (ulp ? 'ULP ' + ulp : 'Posko ' + (UNAME[uid] || uid)), anon: !nama, yt: +yt || 0, lon, lat, vendor: vendor || '', prof: (PF[uid] || {})[nzU(ulp)] || null }));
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
    // usulan penambahan per UID = posko baru saja (lokasi yang diisi relokasi masuk skema relokasi)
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
  // Optimasi: posko yang tidak mendapat gardu = perlu relokasi (tidak ada gardu terdekat); kumpulan gardu belum terjangkau = usulan penambahan posko
  // (lokasi dipilih bertahap: titik dengan bobot kali gangguan × pelanggan gardu belum terjangkau terbesar dalam R km); posko yang berjarak < TH km dari
  // posko lain = perlu relokasi (terdapat posko berdekatan; yang gardunya lebih sedikit).
  // Usulan tujuan kedua jenis relokasi: lokasi usulan posko baru di UID yang sama, dibagi berpasangan dari jarak terdekat (satu lokasi untuk satu posko).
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
    parts.forEach((x) => { Object.entries(x.g).forEach(([u, o]) => { const p = Int32Array.from(b64(o.p, Uint16Array), (v) => (v === 65535 ? -1 : v)); JJ.g[u] = { n: o.n, p, d: b64(o.d, Uint16Array), c: b64(o.c, Uint8Array), f: b64(o.f, Uint8Array), u: o.u || {}, r: o.r ? b64(o.r, Uint8Array) : null, cs: o.cs ? b64(o.cs, Uint8Array) : null, t: o.t ? b64(o.t, Uint16Array) : null }; });
      x.R.concat(Object.keys(x.S || {})).forEach((R) => { (JJ.tambah[R] = JJ.tambah[R] || []).push(...(x.tambah[R] || [])); JJ.sisa[R] = Object.assign(JJ.sisa[R] || {}, x.sisa[R] || {}); }); JJ.S = Object.assign(JJ.S || {}, x.S || {}); });
    return JJ; };
  const jTop = (k) => { const J = jalan(); const jg = J && J.g[UIDS[G.uid[k]]]; if (!jg || G.li[k] >= jg.n) return null; const o = G.li[k] * J.K, r = [];
    for (let i = 0; i < J.K; i++) { const p = jg.p[o + i]; if (p < 0) break; r.push([p, jg.d[o + i] / 10, jg.t && jg.t[o + i] !== 65535 ? jg.t[o + i] / 10 : null]); } return r; };
  const menit = (km) => Math.round(km / 40 * 60);
  // indeks grid sederhana (sel 0,2°) untuk mencari titik terdekat
  const CELL = 0.2;
  const gridOf = (lats, lons, n) => { const m = new Map(); for (let i = 0; i < n; i++) { const k = Math.floor(lats[i] / CELL) * 4096 + Math.floor(lons[i] / CELL); let a = m.get(k); if (!a) m.set(k, a = []); a.push(i); } return m; };
  const within = (grid, lats, lons, la, lo, km, cb) => { const rc = Math.ceil(km / 111 / CELL) + 1, cy = Math.floor(la / CELL), cx = Math.floor(lo / CELL);
    for (let y = cy - rc; y <= cy + rc; y++) for (let x = cx - rc; x <= cx + rc; x++) { const a = grid.get(y * 4096 + x); if (!a) continue; for (const i of a) { const d = hv(la, lo, lats[i], lons[i]); if (d <= km) cb(i, d); } } };
  const OPT = { R: 20, S: 'kp', TH: 3, Y: 2026 }; const optCache = new Map();
  // skema radius: OPT.S = '' (seragam OPT.R km) atau 'kp' (kepadatan gardu: jumlah gardu dalam 10 km garis lurus
  // >= 600 -> 15 km, >= 150 -> 20 km, >= 30 -> 30 km, < 30 -> 40 km; sama dengan tools/jarak_jalan/jarak.py)
  const KP = [[600, 15], [150, 20], [30, 30], [0, 40]]; let GGd = null; const rgCache = {};
  const rKey = () => OPT.S || OPT.R; const rMax = () => (OPT.S ? 40 : OPT.R);
  const RL = () => (OPT.S ? 'radius sesuai kepadatan (15–40 km)' : `${OPT.R} km`);
  function rPt(la, lo) { if (!OPT.S) return OPT.R; const g = gardu(); GGd = GGd || gridOf(g.lat, g.lon, g.n); let c = 0; within(GGd, g.lat, g.lon, la, lo, 10, () => { c++; }); return KP.find(([a]) => c >= a)[1]; }
  function rgArr() { if (!OPT.S) return null; if (rgCache[OPT.S]) return rgCache[OPT.S]; const g = gardu(), J = jalan(), a = new Uint8Array(g.n);
    for (let k = 0; k < g.n; k++) { const jg = J && J.g[UIDS[g.uid[k]]]; a[k] = jg && jg.r && g.li[k] < jg.n ? jg.r[g.li[k]] : rPt(g.lat[k], g.lon[k]); } return (rgCache[OPT.S] = a); }
  const rG = (k) => (OPT.S ? rgArr()[k] : OPT.R);
  // Waktu tempuh gardu → posko (menit, sekali jalan) = Σ panjang ruas ÷ kecepatan kelas ruas × 60, rute tercepat (posko_jalan_*.js 't'):
  // kota padat 20 km/jam, lintas antar kota (jalan arteri) 50, perbukitan (arteri berkelok, jalan kolektor) 30, jalan rusak/desa 15; sungai dan
  // penyeberangan mengikuti kecepatan angkutan air. Tanpa data per ruas (garis lurus × faktor jalan): jarak ÷ kecepatan kelas jalan gardu × 60
  // dengan kelas gardu: kota padat (≥ 600 gardu dalam 10 km), jalan rusak/desa (< 30 gardu, > 2 km dari jalan, atau lewat sungai),
  // perbukitan (jarak tempuh ≥ 1,5 × garis lurus), lintas antar kota (lainnya)
  const VK = [['Kota padat', 20], ['Lintas antar kota', 50], ['Perbukitan', 30], ['Jalan rusak (desa)', 15]];
  function densKp(la, lo) { const g = gardu(); GGd = GGd || gridOf(g.lat, g.lon, g.n); let c = 0; within(GGd, g.lat, g.lon, la, lo, 10, () => { c++; }); return KP.find(([a]) => c >= a)[1]; }
  function spdCls(D, np, nd, isJ, viaAir) {
    const g = gardu(), J = jalan(), c = new Uint8Array(g.n);
    for (let k = 0; k < g.n; k++) { const jg = J && J.g[UIDS[g.uid[k]]]; const kp = jg && jg.r && g.li[k] < jg.n ? jg.r[g.li[k]] : densKp(g.lat[k], g.lon[k]);
      let ratio = 1; if (np[k] >= 0 && isJ[k]) { const p = D.posko[np[k]]; const s0 = hv(g.lat[k], g.lon[k], p.lat, p.lon); if (s0 > 0.5) ratio = nd[k] / s0; }
      c[k] = kp === 15 ? 0 : kp === 40 || (viaAir[k] & 3) ? 3 : ratio >= 1.5 ? 2 : 1; }
    return c;
  }
  const tw = (cls, d) => (d / VK[cls][1]) * 60;
  function optim(D) {
    const key = rKey() + '|' + OPT.TH; if (optCache.has(key)) return optCache.get(key);
    const g = gardu(), n = g.n, R = rMax(), RA = rgArr(), Rk = (k) => (RA ? RA[k] : R);
    const pLat = Float64Array.from(D.posko.map((p) => p.lat)), pLon = Float64Array.from(D.posko.map((p) => p.lon)); const pg = gridOf(pLat, pLon, D.posko.length);
    const np = new Int32Array(n).fill(-1), nd = new Float32Array(n), nt = new Float32Array(n).fill(NaN);
    const pc = new Uint16Array(n); // jumlah posko dalam radius R per gardu
    // jarak tempuh lewat jalan + sungai + penyeberangan (posko_jalan_kal/sum.js, dari OpenStreetMap); garis lurus hanya bila data jarak tempuh tidak ada
    const J = jalan(), ri = J ? (OPT.S ? (J.S && J.S[OPT.S] ? 0 : -1) : J.R.indexOf(R)) : -1; const viaAir = new Uint8Array(n); const isJ = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      const jg = ri >= 0 && J.g[UIDS[g.uid[k]]];
      if (jg && g.li[k] < jg.n) { const o = g.li[k] * J.K; isJ[k] = 1; const p0 = jg.p[o], d0 = jg.d[o] / 10; np[k] = p0 >= 0 && d0 <= Rk(k) ? p0 : -1; nd[k] = p0 >= 0 ? d0 : NaN; if (p0 >= 0 && jg.t && jg.t[o] !== 65535) nt[k] = jg.t[o] / 10; pc[k] = OPT.S ? (jg.cs ? jg.cs[g.li[k]] : 0) : jg.c[g.li[k] * J.R.length + ri]; viaAir[k] = jg.f[g.li[k]]; continue; }
      let b = -1, bd = Infinity, c = 0; within(pg, pLat, pLon, g.lat[k], g.lon[k], Rk(k), (i, d) => { c++; if (d < bd) { bd = d; b = i; } }); np[k] = b; nd[k] = b < 0 ? NaN : bd; pc[k] = Math.min(c, 65535); }
    const load = new Int32Array(D.posko.length); for (let k = 0; k < n; k++) if (np[k] >= 0) load[np[k]]++;
    // usulan lokasi posko baru: pilih bertahap dari gardu belum terjangkau
    const un = []; for (let k = 0; k < n; k++) if (np[k] < 0 && !isJ[k]) un.push(k); // gardu dengan data jarak tempuh: usulan dihitung terpisah (lihat bawah)
    const uLat = Float64Array.from(un.map((k) => g.lat[k])), uLon = Float64Array.from(un.map((k) => g.lon[k])); const ug = gridOf(uLat, uLon, un.length);
    const cand = new Map(); un.forEach((k, i) => { const c = Math.round(g.lat[k] / 0.05) * 100000 + Math.round(g.lon[k] / 0.05); const o = cand.get(c) || { la: 0, lo: 0, n: 0 }; o.la += uLat[i]; o.lo += uLon[i]; o.n++; cand.set(c, o); });
    const C = [...cand.values()].map((o) => ({ la: o.la / o.n, lo: o.lo / o.n }));
    const done = new Uint8Array(un.length); const tambah = []; const MIN = 10; const W = gW();
    for (let it = 0; it < 400 && C.length; it++) {
      // lokasi terbaik = bobot gangguan × pelanggan terbesar dari gardu belum terjangkau (minimal MIN gardu)
      let best = null, bw = -1; C.forEach((c) => { if (c.dead) return; let m = 0, ws = 0; within(ug, uLat, uLon, c.la, c.lo, R, (i, d) => { if (!done[i] && d <= Rk(un[i])) { m++; ws += W[un[i]]; } }); if (!m) c.dead = 1; if (m >= MIN && ws > bw) { bw = ws; best = c; } });
      if (!best) break;
      const cnt = new Map(); let gn = 0, gw = 0; within(ug, uLat, uLon, best.la, best.lo, R, (i, d) => { if (done[i] || d > Rk(un[i])) return; done[i] = 1; gn++; gw += W[un[i]]; const u = g.uid[un[i]]; cnt.set(u, (cnt.get(u) || 0) + 1); });
      const ui = [...cnt].sort((a, b2) => b2[1] - a[1])[0][0];
      let bp = -1, bpd = Infinity; D.posko.forEach((p, i) => { const d = hv(best.la, best.lo, p.lat, p.lon); if (d < bpd) { bpd = d; bp = i; } });
      const kab = D.kab.find((kb) => best.lo >= kb.bb[0] && best.lo <= kb.bb[2] && best.la >= kb.bb[1] && best.la <= kb.bb[3] && inGeom(best.lo, best.la, kb.g));
      tambah.push({ no: tambah.length + 1, lat: best.la, lon: best.lo, uid: UIDS[ui], gardu: gn, w: gw, kab, p: D.posko[bp], km: bpd });
    }
    // usulan dengan jarak tempuh dari posko_jalan_kal/sum.js
    if (ri >= 0) (J.tambah[rKey()] || []).forEach(([la, lo, u, gn, gw]) => {
      let bp = -1, bpd = Infinity; D.posko.forEach((p, i) => { const d = hv(la, lo, p.lat, p.lon); if (d < bpd) { bpd = d; bp = i; } });
      const kab = D.kab.find((kb) => lo >= kb.bb[0] && lo <= kb.bb[2] && la >= kb.bb[1] && la <= kb.bb[3] && inGeom(lo, la, kb.g));
      tambah.push({ lat: la, lon: lo, uid: u, gardu: gn, w: gw || 0, kab, p: D.posko[bp], km: bpd, jalan: 1 }); });
    tambah.sort((a, b2) => (b2.w || 0) - (a.w || 0) || b2.gardu - a.gardu).forEach((t, i) => { t.no = i + 1; }); // urutan: bobot gangguan × pelanggan terbesar
    let sisa = un.length - done.reduce((a, v) => a + v, 0); if (ri >= 0) Object.values(J.sisa[rKey()] || {}).forEach((v) => { sisa += v; });
    // relokasi sekali untuk jangka sampai tahun lisdes terakhir: posko tidak dipindah bila kepindahannya membuat gardu lisdes
    // (rencana listrik desa sampai tahun itu) kehilangan jangkauan; jarak lisdes = garis lurus × faktor jalan UID + 2/3 radius desa
    const eta = etaU(D, { np, nd, isJ }); const LX = (window.__D.posko_lisdes || {}).desa || []; const HZ = LX.reduce((a, r) => Math.max(a, r[1]), GP.y0);
    const LD = LX.map((r) => ({ uid: r[0], a: r[1], lat: r[5], lon: r[6], gardu: r[7], rd: r[12], cov: [], R: rPt(r[5], r[6]) }));
    LD.forEach((x) => { const e = eta[x.uid] || 1.3; within(pg, pLat, pLon, x.lat, x.lon, x.R / e, (i, d) => { if (D.posko[i].uid === x.uid && d * e + (2 / 3) * x.rd <= x.R) x.cov.push(i); }); });
    const lisBy = new Map(); LD.forEach((x) => x.cov.forEach((i) => { (lisBy.get(i) || lisBy.set(i, []).get(i)).push(x); }));
    const moved = new Set(); const lose = (i) => (lisBy.get(i) || []).reduce((a, x) => a + (x.cov.every((j) => j === i || moved.has(j)) ? x.gardu : 0), 0);
    const tetap = []; // posko dipertahankan untuk lisdes: { p, gL, y, alasan }
    const lisInfo = (i) => { const L2 = lisBy.get(i) || []; return { gL: L2.reduce((a, x) => a + x.gardu, 0), y: L2.reduce((a, x) => Math.min(a, x.a), 9999) }; };
    // posko tanpa gardu = perlu relokasi (tidak ada gardu terdekat), kecuali yang dibutuhkan gardu lisdes
    const gg = gridOf(g.lat, g.lon, n);
    const hapus = D.posko.filter((p) => !load[p.i]).filter((p) => { if (lose(p.i) > 0) { tetap.push({ p, ...lisInfo(p.i), alasan: 'tanpa' }); return false; } moved.add(p.i); return true; })
      .map((p) => { let bd = Infinity; within(gg, g.lat, g.lon, p.lat, p.lon, R, (i, d) => { if (d < bd) bd = d; }); return { p, km: bd }; });
    // posko berdekatan: yang gardunya lebih sedikit diusulkan relokasi ke lokasi usulan terdekat di UID yang sama
    const relok = []; const seen = new Set();
    // jangkau terjauh tiap posko sebelum optimasi (waktu tempuh gardu terjauh × 2 pergi-pulang); relokasi posko berdekatan hanya bila
    // tidak ada posko penampung yang Response Time-nya memburuk dan tidak ada gardu yang lepas dari jangkauan
    const SC = spdCls(D, np, nd, isJ, viaAir); const rb = new Float64Array(D.posko.length); const gOf = new Map();
    for (let k = 0; k < n; k++) if (np[k] >= 0) { rb[np[k]] = Math.max(rb[np[k]], 2 * (Number.isFinite(nt[k]) ? nt[k] : tw(SC[k], nd[k]))); (gOf.get(np[k]) || gOf.set(np[k], []).get(np[k])).push(k); }
    const worsen = (mvI) => { const ex = new Set(moved); ex.add(mvI); const up = new Map();
      for (const k of gOf.get(mvI) || []) { if (!isJ[k]) continue; const tp = jTop(k) || []; const nx = tp.find(([pp]) => !ex.has(pp)); if (!nx || nx[1] > Rk(k)) return true;
        const v = 2 * (nx[2] != null ? nx[2] : tw(SC[k], nx[1])); if (v > (up.get(nx[0]) ?? rb[nx[0]]) + 1e-6) up.set(nx[0], v); }
      for (const [pp, v] of up) if (v > rb[pp] + 1e-6) return true; return false; };
    D.posko.forEach((p) => { if (!load[p.i]) return; let q = null, qd = Infinity; within(pg, pLat, pLon, p.lat, p.lon, OPT.TH, (i, d) => { if (i !== p.i && d < qd) { qd = d; q = D.posko[i]; } }); if (!q) return;
      if (!load[q.i]) return; // posko tanpa gardu sudah masuk relokasi (tidak ada gardu terdekat)
      let mv = load[p.i] < load[q.i] || (load[p.i] === load[q.i] && p.i > q.i) ? p : q; if (seen.has(mv.i)) return; let st = mv === p ? q : p;
      // yang dipindah tidak boleh menghilangkan jangkauan gardu lisdes; bila hanya pasangannya yang aman, pasangannya yang dipindah
      if (lose(mv.i) > 0) { if (seen.has(st.i) || lose(st.i) > 0 || load[st.i] > 2 * load[mv.i]) { seen.add(mv.i); tetap.push({ p: mv, ...lisInfo(mv.i), alasan: 'dekat', q: st, km: qd }); return; } [mv, st] = [st, mv]; }
      if (worsen(mv.i)) { if (!seen.has(st.i) && lose(st.i) === 0 && !worsen(st.i)) [mv, st] = [st, mv]; else { seen.add(mv.i); tetap.push({ p: mv, gL: 0, alasan: 'rt', q: st, km: qd }); return; } }
      seen.add(mv.i); moved.add(mv.i); relok.push({ p: mv, q: st, km: qd, gl: load[mv.i], to: null }); });
    // usulan tujuan: setiap posko yang perlu relokasi (kedua jenis) mendapat tepat satu lokasi tujuan di UID yang sama,
    // dan setiap lokasi tujuan hanya dipakai satu posko. Pasangan dipilih mulai dari jarak terdekat.
    //  tahap 0: lokasi usulan penambahan terdekat (relokasi diutamakan daripada posko baru);
    //  tahap 1: lokasi tambahan = titik di tengah sisa gardu belum terjangkau (yang tidak dijangkau lokasi usulan), yang terdekat;
    //           estimasi gardu dilayani = sisa gardu dalam radius R dari tujuan, tanpa menghitung gardu yang sama dua kali;
    //  tahap 2: bila UID sudah tidak punya kandidat: kelompok gardu yang paling jauh dari posko terdekatnya.
    const mv = [...hapus, ...relok]; tambah.forEach((t) => { t.from = null; });
    const kabOf = (la, lo) => D.kab.find((kb) => lo >= kb.bb[0] && lo <= kb.bb[2] && la >= kb.bb[1] && la <= kb.bb[3] && inGeom(lo, la, kb.g));
    // tujuan minimal 1 km dari lokasi lama
    const pairUp = (cands, kind) => {
      const pr = []; mv.forEach((x, a) => { if (x.to) return; cands.forEach((t, b) => { if (t.uid !== x.p.uid) return; const d = hv(x.p.lat, x.p.lon, t.lat, t.lon); if (d < 1) return; pr.push([d, a, b, d]); }); });
      pr.sort((u, v) => u[3] - v[3]); const uT = new Uint8Array(cands.length);
      pr.forEach(([d, a, b]) => { if (mv[a].to || uT[b]) return; uT[b] = 1; const t = cands[b]; t.kind = t.kind || kind; if (t.kind !== 'usulan' && !t.kab) t.kab = kabOf(t.lat, t.lon); mv[a].to = { t, km: d }; t.from = mv[a].p; });
    };
    // relokasi diutamakan: posko yang perlu relokasi mengisi lokasi usulan terdekat di UID yang sama lebih dulu;
    // lokasi usulan yang tersisa menjadi posko baru
    tambah.forEach((t) => { t.kind = 'usulan'; }); pairUp(tambah, 'usulan');
    { let no = 0; tambah.forEach((t) => { t.no = t.from ? null : ++no; }); } // nomor urut hanya untuk posko baru
    let need = new Set(mv.filter((x) => !x.to).map((x) => x.p.uid));
    {
      // sisa gardu = gardu belum terjangkau yang juga tidak dijangkau lokasi usulan posko baru (dalam radius R)
      const tU = {}; tambah.forEach((t) => { (tU[t.uid] = tU[t.uid] || []).push(t); });
      const left = []; const cells = new Map();
      for (let k = 0; k < n; k++) { if (np[k] >= 0) continue; const u = UIDS[g.uid[k]]; if (!need.has(u)) continue;
        if ((tU[u] || []).some((t) => Math.abs(t.lat - g.lat[k]) < R / 100 && hv(t.lat, t.lon, g.lat[k], g.lon[k]) <= Rk(k))) continue;
        left.push(k); const key2 = u + '|' + Math.round(g.lat[k] / 0.05) + '|' + Math.round(g.lon[k] / 0.05); let c = cells.get(key2); if (!c) cells.set(key2, c = { uid: u, sy: 0, sx: 0, n: 0 }); c.sy += g.lat[k]; c.sx += g.lon[k]; c.n++; }
      // kandidat tujuan = titik tengah sel sisa gardu; jangkauan kandidat = sisa gardu dalam radius R (garis lurus)
      const C = [...cells.values()].map((c) => ({ uid: c.uid, lat: c.sy / c.n, lon: c.sx / c.n, kind: 'sisa', cov: [] }));
      const lg = gridOf(Float64Array.from(left, (k) => g.lat[k]), Float64Array.from(left, (k) => g.lon[k]), left.length);
      const lLat = Float64Array.from(left, (k) => g.lat[k]), lLon = Float64Array.from(left, (k) => g.lon[k]);
      C.forEach((c) => within(lg, lLat, lLon, c.lat, c.lon, R, (i, d) => { if (UIDS[g.uid[left[i]]] === c.uid && d <= Rk(left[i])) c.cov.push(i); }));
      // pilih tujuan terdekat (pindah sesingkat mungkin, satu kandidat untuk satu posko); estimasi gardu dilayani =
      // sisa gardu dalam radius R dari tujuan yang belum dihitung untuk tujuan lain
      const taken = new Uint8Array(left.length); const pr = [];
      mv.forEach((x, a2) => { if (x.to) return; C.forEach((c, j) => { if (c.uid !== x.p.uid || !c.cov.length) return; const d = hv(x.p.lat, x.p.lon, c.lat, c.lon); if (d >= 1) pr.push([d, a2, j]); }); });
      pr.sort((u, v) => u[0] - v[0]); const usedC = new Uint8Array(C.length);
      pr.forEach(([d, a2, j]) => { const x = mv[a2]; if (x.to || usedC[j]) return; usedC[j] = 1; const c = C[j]; let v = 0; c.cov.forEach((i) => { if (!taken[i]) { taken[i] = 1; v++; } });
        c.gardu = v; c.kab = kabOf(c.lat, c.lon); c.from = x.p; x.to = { t: c, km: d }; });
      need = new Set(mv.filter((x) => !x.to).map((x) => x.p.uid));
    }
    if (need.size) {
      // tahap 1b: kelompok gardu lisdes yang belum terjangkau posko (sesudah relokasi) dan lokasi usulan
      const tU2 = {}; tambah.forEach((t) => { (tU2[t.uid] = tU2[t.uid] || []).push(t); });
      const unL = LD.filter((x) => need.has(x.uid) && x.cov.every((j) => moved.has(j)) && !(tU2[x.uid] || []).some((t) => hv(t.lat, t.lon, x.lat, x.lon) * (eta[x.uid] || 1.3) + (2 / 3) * x.rd <= x.R));
      const CL = unL.map((c) => ({ uid: c.uid, lat: c.lat, lon: c.lon, kind: 'lisdes', cov: unL.filter((x) => x.uid === c.uid && hv(c.lat, c.lon, x.lat, x.lon) * (eta[x.uid] || 1.3) + (2 / 3) * x.rd <= x.R) }));
      const pr = []; mv.forEach((x, a2) => { if (x.to) return; CL.forEach((c, j) => { if (c.uid !== x.p.uid) return; const d = hv(x.p.lat, x.p.lon, c.lat, c.lon); if (d >= 1) pr.push([d, a2, j]); }); });
      pr.sort((u, v) => u[0] - v[0]); const usedL = new Set(), usedC = new Uint8Array(CL.length);
      pr.forEach(([d, a2, j]) => { const x = mv[a2], c = CL[j]; if (x.to || usedC[j]) return; const v = c.cov.filter((y) => !usedL.has(y)); if (!v.length) return; usedC[j] = 1; v.forEach((y) => usedL.add(y));
        c.gardu = v.reduce((a, y) => a + y.gardu, 0); c.kab = kabOf(c.lat, c.lon); c.from = x.p; x.to = { t: c, km: d }; });
      need = new Set(mv.filter((x) => !x.to).map((x) => x.p.uid));
    }
    if (need.size) {
      const cells = new Map();
      for (let k = 0; k < n; k++) { const u = UIDS[g.uid[k]]; if (!need.has(u) || !(nd[k] >= 0)) continue;
        const key2 = u + '|' + Math.round(g.lat[k] / 0.05) + '|' + Math.round(g.lon[k] / 0.05); let c = cells.get(key2); if (!c) cells.set(key2, c = { uid: u, sy: 0, sx: 0, n: 0, d: 0 }); c.sy += g.lat[k]; c.sx += g.lon[k]; c.n++; c.d += nd[k]; }
      const far = [...cells.values()].map((c) => ({ uid: c.uid, lat: c.sy / c.n, lon: c.sx / c.n, gardu: c.n, jauh: c.d / c.n })).sort((a2, b3) => b3.jauh - a2.jauh);
      const byU = {}; far.forEach((c) => { (byU[c.uid] = byU[c.uid] || []).push(c); });
      pairUp(Object.values(byU).flatMap((L2) => L2.slice(0, 3 * mv.length)), 'jauh');
    }
    mv.forEach((x) => { if (!x.to) x.to = null; });
    const per = {}; UIDS.forEach((u) => { per[u] = { gardu: 0, jangkau: 0, belum: 0, tambah: 0, posko: 0, hapus: 0, relok: 0 }; });
    for (let k = 0; k < n; k++) { const o = per[UIDS[g.uid[k]]]; o.gardu++; if (np[k] >= 0) o.jangkau++; else o.belum++; }
    tambah.forEach((t) => { if (!t.from) per[t.uid].tambah++; }); D.posko.forEach((p) => per[p.uid] && per[p.uid].posko++); hapus.forEach((h) => per[h.p.uid] && per[h.p.uid].hapus++); relok.forEach((r) => per[r.p.uid] && per[r.p.uid].relok++);
    const Rz = { np, nd, nt, pc, viaAir, isJ, load, tambah, sisa, hapus, relok, tetap, HZ, per, pg, pLat, pLon, _eta: eta, SC, rb }; optCache.set(key, Rz); return Rz;
  }

  // ---------- bobot gangguan, Response Time Yantek, dan proyeksi lisdes ----------
  // Bobot gardu w = λ × pelanggan penyulang = (P + α·S) penyulang per tahun × pelanggan per gardu UID (posko_gangguan.js), ditambah kode G (gW);
  // penyulang tanpa data memakai λ rata-rata per gardu UID. Response Time Yantek = rata-rata waktu tempuh regu ke gardu
  // (km tempuh / 40 km/jam), ditimbang w; jarak dibatasi 50 km.
  // Lisdes (posko_lisdes.js): satu desa = satu titik berbobot jumlah gardunya; λ desa = gardu × κ × rata-rata λ 20 gardu terdekat;
  // jarak = garis lurus × faktor jalan UID + 2/3 radius desa; pelanggan lisdes tumbuh γ × laju pelanggan UID.
  const GP = { alpha: 0.15, beta: 1, kappa: 1.2, gamma: 0.35, v: 40, cap: 50, min: 10, y0: 2026 };
  let GW = null;
  function gW() {
    if (GW) return GW; const g = gardu(), GG = window.__D.posko_gangguan; const w = new Float64Array(g.n).fill(1);
    if (!GG || !GG.f) return (GW = w);
    const nf = new Int32Array(g.feeders.length); for (let k = 0; k < g.n; k++) nf[Math.floor(g.ref[k] / 65536)]++;
    const ps = (k) => { const u = UIDS[g.uid[k]]; return (GG.f[u] || {})[g.feeders[Math.floor(g.ref[k] / 65536)].kode]; };
    const sl = {}, cl = {}; for (let k = 0; k < g.n; k++) { const x = ps(k); if (!x) continue; const u = UIDS[g.uid[k]]; sl[u] = (sl[u] || 0) + (x[0] + GP.alpha * x[1]) * GG.tahunan / nf[Math.floor(g.ref[k] / 65536)]; cl[u] = (cl[u] || 0) + 1; }
    for (let k = 0; k < g.n; k++) { const u = UIDS[g.uid[k]], x = ps(k), ppg = (GG.uid[u] || {}).ppg || 1;
      w[k] = (x ? (x[0] + GP.alpha * x[1]) * GG.tahunan : (cl[u] ? sl[u] / cl[u] : 0) * nf[Math.floor(g.ref[k] / 65536)]) * ppg; }
    // kode G (posko_kodeg.js: laporan gangguan pelanggan per gardu per tahun, dari laporan ULP dibagi jumlah gardu ULP) dengan porsi setara
    // gangguan penyulang per UID: w = w_penyulang + β × g × (Σ w_penyulang UID ÷ Σ g UID), β = 1
    const KG = window.__D.posko_kodeg;
    if (KG && KG.fg) {
      const gk = new Float64Array(g.n), sw = {}, sg = {}, gm = {};
      UIDS.forEach((u) => { const v = Object.values(KG.fg[u] || {}); gm[u] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; });
      for (let k = 0; k < g.n; k++) { const u = UIDS[g.uid[k]], fk = g.feeders[Math.floor(g.ref[k] / 65536)].kode, v = (KG.fg[u] || {})[fk];
        gk[k] = v != null ? v : gm[u]; sw[u] = (sw[u] || 0) + w[k]; sg[u] = (sg[u] || 0) + gk[k]; }
      for (let k = 0; k < g.n; k++) { const u = UIDS[g.uid[k]]; if (sg[u] > 0) w[k] += GP.beta * gk[k] * (sw[u] / sg[u]); }
      w.gk = gk;
    }
    return (GW = w);
  }
  // faktor jalan per UID = median (jarak tempuh / garis lurus) gardu ke posko terdekatnya
  function etaU(D, O) {
    if (O._eta) return O._eta; const g = gardu(), L2 = {}; for (let k = 0; k < g.n; k += 7) { if (O.np[k] < 0 || !O.isJ[k]) continue; const p = D.posko[O.np[k]]; const s0 = hv(g.lat[k], g.lon[k], p.lat, p.lon); if (s0 < 1) continue; (L2[g.uid[k]] = L2[g.uid[k]] || []).push(O.nd[k] / s0); }
    const e = {}; UIDS.forEach((u, ui) => { const a = (L2[ui] || []).sort((x, y) => x - y); e[u] = a.length ? a[a.length >> 1] : 1.3; }); return (O._eta = e);
  }
  // posko sesudah optimasi: posko yang tidak dipindah + semua lokasi usulan (diisi relokasi atau posko baru) + lokasi tambahan tujuan relokasi
  function poskoSesudah(D, O) {
    if (O._ps) return O._ps; const mv = new Set([...O.hapus, ...O.relok].map((x) => x.p.i));
    // pi = posko asal (tetap di tempat atau yang direlokasi ke lokasi ini), t = lokasi usulan
    const L2 = D.posko.filter((p) => !mv.has(p.i)).map((p) => ({ uid: p.uid, lat: p.lat, lon: p.lon, src: 'ada', pi: p.i }))
      .concat(O.tambah.map((t) => ({ uid: t.uid, lat: t.lat, lon: t.lon, src: t.from ? 'relokasi' : 'baru', pi: t.from ? t.from.i : -1, t })))
      .concat([...O.hapus, ...O.relok].filter((x) => x.to && x.to.t.kind !== 'usulan').map((x) => ({ uid: x.p.uid, lat: x.to.t.lat, lon: x.to.t.lon, src: 'relokasi', pi: x.p.i })));
    return (O._ps = { L: L2, mv });
  }
  // jarak gardu ke posko terdekat sebelum (d0) dan sesudah optimasi (d1), km setara jalan, dibatasi GP.cap
  function rtDist(D, O) {
    if (O._rt) return O._rt; const g = gardu(), n = g.n, J = jalan(), R = rKey(), cap = GP.cap; const E = etaU(D, O); const { mv } = poskoSesudah(D, O);
    const d0 = new Float32Array(n), d1 = new Float32Array(n), a1 = new Int32Array(n).fill(-1), t0 = new Float32Array(n), t1 = new Float32Array(n); const SC = O.SC; const PL = poskoSesudah(D, O).L; const li0 = new Map(); PL.forEach((x, i) => { if (x.src === 'ada') li0.set(x.pi, i); });
    const tbU = {}; PL.forEach((x, i) => { if (x.t && x.t.jalan) (tbU[x.uid] = tbU[x.uid] || []).push(i); });
    const ud = {}; if (J) UIDS.forEach((u) => { const x = J.g[u] && J.g[u].u && J.g[u].u[R]; if (!x) return; const ii = b64(x.i, Uint32Array), dd = b64(x.d, Uint16Array), tt = x.t ? b64(x.t, Uint16Array) : null; const m = new Map(); for (let i = 0; i < ii.length; i++) m.set(ii[i], [dd[i] / 10, tt && tt[i] !== 65535 ? tt[i] / 10 : null]); ud[u] = m; });
    for (let k = 0; k < n; k++) {
      const u = UIDS[g.uid[k]]; const a = O.nd[k] >= 0 ? Math.min(O.nd[k], cap) : cap; d0[k] = a; let b = cap;
      // waktu tempuh (menit, sekali jalan): per ruas bila ada, selain itu jarak ÷ kecepatan kelas jalan gardu; gardu di luar 50 km = 50 km
      const ta = a < cap && Number.isFinite(O.nt[k]) ? O.nt[k] : tw(SC[k], a); t0[k] = ta; let tb = tw(SC[k], cap);
      let ai = -1;
      if (O.isJ[k]) { const tp = jTop(k) || []; for (const [p, km, mn] of tp) if (!mv.has(p)) { if (km < cap) { b = km; tb = mn != null ? mn : tw(SC[k], km); ai = li0.get(p); } break; }
        const x = ud[u] && ud[u].get(g.li[k]); if (x != null && x[0] < b) { b = x[0]; tb = x[1] != null ? x[1] : tw(SC[k], b); let bd = Infinity; (tbU[u] || []).forEach((i) => { const d = hv(g.lat[k], g.lon[k], PL[i].lat, PL[i].lon); if (d < bd) { bd = d; ai = i; } }); } }
      else if (O.np[k] >= 0 && !mv.has(O.np[k])) { b = a; tb = ta; ai = li0.get(O.np[k]); }
      d1[k] = b; t1[k] = tb; a1[k] = ai ?? -1;
    }
    // lokasi tanpa data jarak tempuh (lokasi tambahan relokasi, usulan non-jalan): garis lurus × faktor jalan
    const gg = gridOf(g.lat, g.lon, n);
    poskoSesudah(D, O).L.forEach((p, i) => { if (p.src === 'ada') return; const t = O.tambah.find((x) => x.lat === p.lat && x.lon === p.lon); if (t && t.jalan) return; const e = E[p.uid] || 1.3;
      within(gg, g.lat, g.lon, p.lat, p.lon, cap / e, (k, d) => { if (UIDS[g.uid[k]] === p.uid && d * e < d1[k]) { d1[k] = d * e; t1[k] = tw(SC[k], d * e); a1[k] = i; } }); });
    return (O._rt = { d0, d1, a1, t0, t1 });
  }
  // proyeksi lisdes sampai tahun t (bergulir: posko lisdes yang dibuka di tahun sebelumnya tetap ada)
  function lisdes(D, O, t) {
    O._lis = O._lis || {}; if (O._lis[t]) return O._lis[t];
    const X = window.__D.posko_lisdes, GG = window.__D.posko_gangguan || { uid: {} }; const E = etaU(D, O);
    const DS = (X && X.desa ? X.desa : []).filter((r) => r[1] <= t).map((r) => ({ uid: r[0], a: r[1], desa: r[2], kec: r[3], kab: r[4], lat: r[5], lon: r[6], gardu: r[7], plg: r[8], lp: r[9], ls: r[10], nf: r[11], rd: r[12], kf: r[13], R: rPt(r[5], r[6]) }));
    const P2 = poskoSesudah(D, O).L.map((p) => ({ ...p, y: GP.y0 })); const LP = [];
    const dist = (x, p) => hv(x.lat, x.lon, p.lat, p.lon) * (E[x.uid] || 1.3) + (2 / 3) * x.rd;
    const near = (x) => { let b = Infinity, bp = null; P2.forEach((p) => { if (p.uid !== x.uid) return; const d = dist(x, p); if (d < b) { b = d; bp = p; } }); return [b, bp]; };
    for (let y = GP.y0 + 1; y <= t; y++) {
      const act = DS.filter((x) => x.a <= y); act.forEach((x) => { x.lam = x.gardu * GP.kappa * (x.lp + GP.alpha * x.ls); const u = GG.uid[x.uid] || {}; x.plgT = x.plg * (1 + GP.gamma * (u.r || 0)) ** (y - x.a); x.w = x.lam * ((x.nf || 0) * (u.ppg || 0) + x.plgT); [x.d, x.p] = near(x); });
      UIDS.forEach((u) => {
        for (;;) { const unc = act.filter((x) => x.uid === u && x.d > x.R); if (!unc.length) break; let best = null, bw = -1, bc = null;
          unc.forEach((c) => { let m = 0, ws = 0; const cv = []; unc.forEach((x) => { if (dist(x, c) <= x.R) { m += x.gardu; ws += x.w; cv.push(x); } }); if (m >= GP.min && ws > bw) { bw = ws; best = c; bc = cv; } });
          if (!best) break; const p = { uid: u, lat: best.lat, lon: best.lon, src: 'lisdes', y, desa: best.desa, kec: best.kec, kab: best.kab, nDesa: bc.length, gardu: bc.reduce((a, x) => a + x.gardu, 0), plg: bc.reduce((a, x) => a + x.plg, 0) };
          P2.push(p); LP.push(p); bc.forEach((x) => { const d = dist(x, p); if (d < x.d) { x.d = d; x.p = p; } }); }
      });
    }
    if (t <= GP.y0) DS.forEach((x) => { x.d = Infinity; });
    const lain = {}; Object.entries((X && X.lain) || {}).forEach(([k, v]) => { const [u, y, j] = k.split('|'); if (+y > t) return; const o = (lain[u] = lain[u] || { jtr: [0, 0], mini: [0, 0] }); o[j][0] += v[0]; o[j][1] += v[1]; });
    return (O._lis[t] = { t, desa: DS, posko: LP, lain });
  }
  const ltip = (h, rows) => `<b>${esc(h)}</b>` + rows.filter(Boolean).map((r) => `<br>${esc(r)}`).join('');
  const pulseIcon = (ok, g) => { const z = Math.round(7 + Math.min(4, g / 2)); return L.divIcon({ className: 'pk-lpulse ' + (ok ? 'ok' : 'no'), html: '<i></i>', iconSize: [z, z] }); };
  // lapisan desa lisdes yang tidak penuh: di zoom kecil desa berdekatan digabung jadi satu lingkaran (angka = gardu lisdes,
  // cincin hijau/merah = porsi gardu dalam/luar radius posko); mulai zoom 9 tampil per desa. Hanya desa yang belum terjangkau berdenyut.
  function lisCluster(m, items, tipOf, z0 = 9) {
    const g = L.layerGroup(); const byItem = new Map(); const S = 54;
    const one = (x) => { const ok = x.d <= x.R; const mk = L.marker([x.lat, x.lon], { icon: pulseIcon(ok, x.gardu), keyboard: false, zIndexOffset: ok ? 150 : 300 }).bindTooltip(tipOf(x), { direction: 'top', offset: [0, -6] }); mk.addTo(g); byItem.set(x, mk); };
    const draw = () => { g.clearLayers(); byItem.clear(); const z = m.getZoom(); if (z >= z0) { items.forEach(one); return; }
      const cells = new Map(); items.forEach((x) => { const pt = m.project([x.lat, x.lon], z); const k = Math.floor(pt.x / S) + ':' + Math.floor(pt.y / S); let c = cells.get(k); if (!c) cells.set(k, (c = { it: [], g: 0, gj: 0, la: 0, lo: 0 })); c.it.push(x); c.g += x.gardu; if (x.d <= OPT.R) c.gj += x.gardu; c.la += x.lat; c.lo += x.lon; });
      cells.forEach((c) => { if (c.it.length === 1) { one(c.it[0]); return; } const n = c.it.length, fr = c.g ? c.gj / c.g : 0, sz = Math.round(24 + Math.min(18, Math.sqrt(c.g) * 1.6));
        const mk = L.marker([c.la / n, c.lo / n], { icon: L.divIcon({ className: 'pk-lclu', html: `<i style="--p:${(fr * 100).toFixed(1)}%"><b>${f0.format(c.g)}</b></i>`, iconSize: [sz, sz] }), keyboard: false, zIndexOffset: 250 })
          .bindTooltip(`<b>${f0.format(n)} desa lisdes · ${f0.format(c.g)} gardu</b><br>${f0.format(c.gj)} gardu dalam ${RL()} posko · ${f0.format(c.g - c.gj)} belum<br>klik untuk memperbesar`, { direction: 'top', offset: [0, -sz / 2] });
        mk.on('click', () => m.fitBounds(L.latLngBounds(c.it.map((x) => [x.lat, x.lon])), { padding: [50, 50], maxZoom: z0 })); mk.addTo(g); }); };
    m.on('zoomend', draw); draw();
    return { layer: g, mk: (x) => byItem.get(x), stop: () => m.off('zoomend', draw) };
  }
  // lisdes s.d. tahun t terhadap posko saat ini (Pemantauan Posko): jarak ke posko terdekat UID yang sama
  function lisNow(D, O, t) {
    O._ln = O._ln || {}; if (O._ln[t]) return O._ln[t]; const X = window.__D.posko_lisdes, E = etaU(D, O); const byU = {}; D.posko.forEach((p) => (byU[p.uid] = byU[p.uid] || []).push(p));
    const DS = (X && X.desa ? X.desa : []).filter((r) => r[1] <= t).map((r) => { const x = { uid: r[0], a: r[1], desa: r[2], kec: r[3], kab: r[4], lat: r[5], lon: r[6], gardu: r[7], plg: r[8], rd: r[12], kf: r[13], d: Infinity, p: null, R: rPt(r[5], r[6]) };
      (byU[x.uid] || []).forEach((p) => { const d = hv(x.lat, x.lon, p.lat, p.lon) * (E[x.uid] || 1.3) + (2 / 3) * x.rd; if (d < x.d) { x.d = d; x.p = p; } }); return x; });
    return (O._ln[t] = DS);
  }
  const lisAgg = (L2) => ({ nD: L2.length, g: L2.reduce((a, x) => a + x.gardu, 0), plg: L2.reduce((a, x) => a + x.plg, 0), gJ: L2.filter((x) => x.d <= x.R).reduce((a, x) => a + x.gardu, 0) });
  // Response Time Yantek (menit) dan ringkasan lisdes untuk satu cakupan
  function rtSum(D, O, uid, t) {
    const ck = (uid || '') + '|' + t; O._rs = O._rs || {}; if (O._rs[ck]) return O._rs[ck];
    const g = gardu(), W = gW(), { d0, d1, t0, t1 } = rtDist(D, O), GG = window.__D.posko_gangguan || { uid: {} }; const inU = (u) => !uid || u === uid;
    let a0 = 0, a1 = 0, s0 = 0, s1 = 0; const gf = {}; UIDS.forEach((u) => { gf[u] = (1 + ((GG.uid[u] || {}).r || 0)) ** Math.max(0, t - GP.y0); });
    for (let k = 0; k < g.n; k++) { const u = UIDS[g.uid[k]]; if (!inU(u)) continue; a0 += W[k] * d0[k]; s0 += W[k]; a1 += W[k] * gf[u] * d1[k]; s1 += W[k] * gf[u]; }
    const LS = lisdes(D, O, t); const ds = LS.desa.filter((x) => inU(x.uid));
    ds.forEach((x) => { if (!isFinite(x.d)) return; a1 += x.w * Math.min(x.d, GP.cap); s1 += x.w; });
    const k0 = 60 / GP.v; const cov = ds.filter((x) => x.d <= x.R);
    // rata-rata Response Time posko yang ada (yang melayani gardu sebelum optimasi), sebelum dan sesudah (posko relokasi di lokasi barunya);
    // posko baru dihitung terpisah (rtN) karena sebelumnya gardunya belum terjangkau
    const PS = pStats(D, O), mvS = poskoSesudah(D, O).mv; let b0 = 0, b1 = 0, c0 = 0, bn = 0, cn = 0, j0 = 0, j1 = 0, jn = 0; D.posko.forEach((p) => { if (!inU(p.uid) || mvS.has(p.i)) return; const o = PS.b[p.i]; if (!o.n) return; const a2 = PS.rtA(p), a3 = PS.jtA(p); b0 += o.rt; b1 += a2 == null ? o.rt : a2; j0 += o.jt; j1 += a3 == null ? o.jt : a3; c0++; });
    PS.L.forEach((x, j) => { if (x.src === 'ada' || !inU(x.uid)) return; const o = PS.af[j]; if (o.n) { bn += o.rt; jn += o.jt; cn++; } });
    // rekap ULP (Excel): rata-rata tertimbang jumlah laporan, per ULP unik
    const xu = new Map(); D.posko.forEach((p) => { if (inU(p.uid) && p.prof && p.prof[5] === 'ulp') xu.set(p.uid + '|' + p.prof[6], p.prof); }); let xr = 0, xn = 0; xu.forEach((x) => { xr += x[3] * x[4]; xn += x[3]; });
    // Response Time header: sebelum = rekap ULP (Excel); sesudah = rekap + perubahan waktu tempuh model rata-rata semua gardu cakupan
    // (sekali jalan ke posko terdekat, kecepatan kelas jalan, jarak dibatasi 50 km; gardu belum terjangkau ikut dihitung)
    let gs0 = 0, gs1 = 0, gc = 0; for (let k = 0; k < g.n; k++) { if (!inU(UIDS[g.uid[k]])) continue; gs0 += t0[k]; gs1 += t1[k]; gc++; }
    const gm0 = gc ? gs0 / gc : 0, gm1 = gc ? gs1 / gc : 0; const rtX0 = xn ? xr / xn : null;
    const UL = ulpBA(D, O).filter((o) => inU(o.uid) && o.prof); const uw = UL.reduce((a, o) => a + o.prof[3], 0); const rtE1 = uw ? UL.reduce((a, o) => a + o.prof[3] * o.rt1, 0) / uw : null;
    const res = { rtE0: rtX0, rtE1: rtX0 == null ? null : rtE1, gm0, gm1, rt0: c0 ? b0 / c0 : 0, rt1: c0 ? b1 / c0 : 0, rtN: cn ? bn / cn : 0, nN: cn, jt0: c0 ? j0 / c0 : 0, jt1: c0 ? j1 / c0 : 0, jtN: cn ? jn / cn : 0, rtX: xn ? xr / xn : null, rtw0: s0 ? k0 * a0 / s0 : 0, rtw1: s1 ? k0 * a1 / s1 : 0, nD: ds.length, gL: ds.reduce((a, x) => a + x.gardu, 0), gLJ: cov.reduce((a, x) => a + x.gardu, 0),
      gLP: cov.filter((x) => x.p && x.p.src === 'lisdes').reduce((a, x) => a + x.gardu, 0), plgL: ds.reduce((a, x) => a + (x.plgT || x.plg), 0),
      nLP: LS.posko.filter((p) => inU(p.uid)).length, yL: (uid ? [uid] : UIDS).reduce((a, u) => a + Math.ceil(uidRatio(D, O, u) * cov.filter((x) => x.uid === u).reduce((b, x) => b + x.gardu, 0) - 1e-9), 0) };
    return (O._rs[ck] = res);
  }

  // ---------- tabel data posko di bawah peta (UID terpilih atau seluruh Sumkal) ----------
  const PD = { p: { sort: { k: 'uid', d: 1 } }, o: { sort: { k: 'uid', d: 1 } } };
  // status optimasi tiap posko: tetap, perlu relokasi (tanpa gardu / berdekatan) beserta tujuan, atau dipertahankan untuk lisdes
  function pStatus(O) {
    if (O._st) return O._st; const m = new Map();
    O.hapus.forEach((h) => m.set(h.p.i, { k: 2, l: 'Perlu relokasi (tidak ada gardu terdekat)', x: h }));
    O.relok.forEach((r) => m.set(r.p.i, { k: 3, l: 'Perlu relokasi (terdapat posko berdekatan)', x: r }));
    (O.tetap || []).forEach((t) => m.set(t.p.i, t.alasan === 'rt' ? { k: 5, l: 'Dipertahankan (response time)', x: t } : { k: 1, l: 'Dipertahankan untuk lisdes', x: t }));
    return (O._st = m);
  }
  // gardu dan Response Time per posko sebelum/sesudah optimasi. Response time = waktu non-perjalanan ULP + waktu tempuh model:
  // waktu non-perjalanan ULP = response time rata-rata ULP (rekap) − waktu tempuh model rata-rata gardu ULP itu (ditimbang gangguan × pelanggan)
  // per posko: rt = Response Time model (sekali jalan ke gardu persentil 85 yang dilayani, kecepatan kelas jalan; sebanding dengan rekap ULP),
  // jt = waktu jangkau terjauh (gardu terjauh × 2 pergi-pulang; syarat relokasi tidak boleh memburuk)
  function pStats(D, O) {
    if (O._pst) return O._pst; const g = gardu(), { d1, a1, t0, t1 } = rtDist(D, O), PL = poskoSesudah(D, O).L;
    const tb = D.posko.map(() => []), ta = PL.map(() => []);
    for (let k = 0; k < g.n; k++) { const r = rG(k);
      if (O.np[k] >= 0) tb[O.np[k]].push(t0[k]);
      if (a1[k] >= 0 && d1[k] <= r) ta[a1[k]].push(t1[k]); }
    const sm = (a) => { if (!a.length) return { n: 0, rt: 0, jt: 0 }; a.sort((x, y) => x - y); return { n: a.length, rt: a[Math.floor(0.85 * (a.length - 1))], jt: 2 * a[a.length - 1] }; };
    const b = tb.map(sm), af = ta.map(sm);
    const byP = new Map(); PL.forEach((x, i) => { if (x.pi >= 0) byP.set(x.pi, i); }); const no = { n: 0, rt: 0, jt: 0 }; const ST0 = pStatus(O); // posko yang tetap di lokasinya: response time after = before
    const res = { before: (i) => b[i], after: (i) => af[byP.get(i)] || no, afterL: (j) => af[j], rtB: (p) => (b[p.i].n ? b[p.i].rt : null), rtA: (p) => { const s0 = ST0.get(p.i); if (!(s0 && (s0.k === 2 || s0.k === 3)) && b[p.i].n) return b[p.i].rt; const o = af[byP.get(p.i)]; return o && o.n ? o.rt : null; }, rtL: (j) => (af[j].n ? af[j].rt : null),
      jtB: (p) => (b[p.i].n ? b[p.i].jt : null), jtA: (p) => { const o = af[byP.get(p.i)]; return o && o.n ? o.jt : null; }, jtL: (j) => (af[j].n ? af[j].jt : null), L: PL, b, af };
    return (O._pst = res);
  }
  // ---------- before/after optimasi per ULP ----------
  // gardu masuk ULP posko terdekatnya sebelum optimasi (tanpa batas radius); lokasi baru (usulan, tujuan relokasi) masuk ULP posko terdekatnya.
  // Response time before = rekap ULP (Excel); after = before + perubahan waktu tempuh model rata-rata gardu ULP (sekali jalan, kecepatan kelas jalan, maks 50 km)
  function ulpBA(D, O) {
    if (O._ulp) return O._ulp; const g = gardu(), { d1, t0, t1 } = rtDist(D, O), PL = poskoSesudah(D, O).L, ST = pStatus(O), PS = pStats(D, O);
    const key = (p) => p.uid + '|' + p.up3 + '|' + p.ulp; const U = new Map(); const get = (p) => { const k = key(p); let o = U.get(k);
      if (!o) U.set(k, (o = { k, uid: p.uid, up3: p.up3, ulp: p.ulp, prof: null, p0: 0, p1: 0, yt0: 0, ytAdd: 0, tetap: 0, hapus: 0, relok: 0, pert: 0, baru: 0, masuk: 0, g: 0, j0: 0, j1: 0, t0: 0, t1: 0 })); if (!o.prof && p.prof && p.prof[5] === 'ulp') o.prof = p.prof; return o; };
    const nearP = (la, lo, uid) => { let b = null, bd = Infinity; within(O.pg, O.pLat, O.pLon, la, lo, 60, (i, d) => { if (D.posko[i].uid === uid && d < bd) { bd = d; b = D.posko[i]; } }); return b; };
    D.posko.forEach((p) => { const o = get(p); o.p0++; o.yt0 += p.yt; const s0 = ST.get(p.i); if (!s0) o.tetap++; else if (s0.k === 2) o.hapus++; else if (s0.k === 3) o.relok++; else o.pert++; if (!s0 || s0.k === 1 || s0.k === 5) o.p1++; });
    PL.forEach((x, j) => { if (x.src === 'ada') return; const ref = x.t && x.t.p ? x.t.p : nearP(x.lat, x.lon, x.uid); if (!ref) return; const o = get(ref); o.p1++;
      if (x.src === 'baru') { o.baru++; o.ytAdd += Math.max(1, Math.ceil(uidRatio(D, O, x.uid) * PS.afterL(j).n)); } else o.masuk++; });
    for (let k = 0; k < g.n; k++) { let p = O.np[k] >= 0 ? D.posko[O.np[k]] : null; if (!p) { const tp = O.isJ[k] ? jTop(k) : null; p = tp && tp.length ? D.posko[tp[0][0]] : nearP(g.lat[k], g.lon[k], UIDS[g.uid[k]]); } if (!p) continue;
      const o = get(p); o.g++; if (O.np[k] >= 0) o.j0++; if (d1[k] <= rG(k)) o.j1++; o.t0 += t0[k]; o.t1 += t1[k]; }
    // ULP tanpa optimasi (tidak ada relokasi keluar/masuk dan posko baru): response time after = before
    U.forEach((o) => { o.rt0 = o.prof ? o.prof[4] : null; o.opt = o.hapus + o.relok + o.masuk + o.baru > 0; o.dt = o.opt && o.g ? (o.t1 - o.t0) / o.g : 0; o.rt1 = o.rt0 == null ? null : Math.max(0, o.rt0 + o.dt); });
    return (O._ulp = [...U.values()]);
  }
  const PU = { sort: { k: 'uid', d: 1 } };
  function drawULP() {
    if (!cur || !$('pk-oulp-tb')) return; const { D } = cur, O = optim(D); const uid = optU || cur.uid; const q = ($('pk-oulp-q').value || '').trim().toLowerCase();
    const all = ulpBA(D, O).filter((o) => !uid || o.uid === uid); const L2 = all.filter((o) => !q || (o.ulp + ' ' + o.up3 + ' ' + UNAME[o.uid]).toLowerCase().includes(q));
    const val = { uid: (o) => UIDS.indexOf(o.uid) * 1e4 + (o.up3 + o.ulp).localeCompare(''), ulp: (o) => o.ulp.toLowerCase(), up3: (o) => o.up3.toLowerCase(), p0: (o) => o.p0, p1: (o) => o.p1, opt: (o) => o.hapus + o.relok + o.baru + o.masuk, j0: (o) => (o.g ? o.j0 / o.g : 0), j1: (o) => (o.g ? o.j1 / o.g : 0), yt: (o) => o.ytAdd, rt0: (o) => (o.rt0 == null ? -1 : o.rt0), rt1: (o) => (o.rt1 == null ? -1 : o.rt1), drt: (o) => (o.rt0 == null ? 0 : o.rt1 - o.rt0) };
    const f = val[PU.sort.k] || val.uid; L2.sort((a, b) => { const x = f(a), y = f(b); if (PU.sort.k === 'uid') { const c = UIDS.indexOf(a.uid) - UIDS.indexOf(b.uid) || a.up3.localeCompare(b.up3) || a.ulp.localeCompare(b.ulp); return c * PU.sort.d; } return (x < y ? -1 : x > y ? 1 : 0) * PU.sort.d; });
    const cols = [['no', 'No', 0], ['uid', 'UID', 0], ['up3', 'UP3', 0], ['ulp', 'ULP', 0], ['p0', 'Posko before', 1], ['p1', 'Posko after', 1], ['opt', 'Optimasi', 0], ['yt', '+ Yantek', 1], ['j0', 'Gardu terjangkau before', 1], ['j1', 'Gardu terjangkau after', 1], ['rt0', 'Response time before (menit)', 1], ['rt1', 'Response time after (menit)', 1]];
    $('pk-oulp-th').innerHTML = '<tr>' + cols.map(([k, l, nm]) => `<th class="${nm ? 'num' : ''}"${k === 'no' ? '' : ` data-sk="${k}" tabindex="0" aria-sort="${PU.sort.k === k ? (PU.sort.d > 0 ? 'ascending' : 'descending') : 'none'}"`}>${l}${PU.sort.k === k ? (PU.sort.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    const pc = (a, b) => (b ? f1.format(a / b * 100) + '%' : '–');
    const optTxt = (o) => [o.hapus ? `${o.hapus} relokasi (tanpa gardu)` : '', o.relok ? `${o.relok} relokasi (berdekatan)` : '', o.masuk ? `+${o.masuk} masuk relokasi` : '', o.baru ? `+${o.baru} posko baru` : '', o.pert ? `${o.pert} dipertahankan` : ''].filter(Boolean).join(' · ') || 'tetap';
    $('pk-oulp-tb').innerHTML = L2.map((o, n) => `<tr data-ulp="${esc(o.k)}"><td class="num">${n + 1}</td><td>${esc(UNAME[o.uid])}</td><td>${esc(o.up3 || '–')}</td><td><b>${esc(o.ulp || '–')}</b></td><td class="num">${f0.format(o.p0)}</td><td class="num ${o.p1 > o.p0 ? 'pk-good' : o.p1 < o.p0 ? 'pk-warn' : ''}">${f0.format(o.p1)}</td><td><small>${esc(optTxt(o))}</small></td><td class="num">${o.ytAdd ? '+' + f0.format(o.ytAdd) : '–'}</td>` +
      `<td class="num">${pc(o.j0, o.g)}</td><td class="num ${o.j1 > o.j0 ? 'pk-good' : o.j1 < o.j0 ? 'pk-warn' : ''}">${pc(o.j1, o.g)}</td><td class="num">${o.rt0 == null ? '–' : f1.format(o.rt0)}</td><td class="num ${o.rt0 == null ? '' : o.rt1 < o.rt0 - 0.05 ? 'pk-good' : o.rt1 > o.rt0 + 0.05 ? 'pk-warn' : ''}">${o.rt1 == null ? '–' : f1.format(o.rt1)}</td></tr>`).join('') || `<tr><td colspan="${cols.length}" class="pk-muted">Tidak ada ULP yang cocok.</td></tr>`;
    const S = (k) => all.reduce((a, o) => a + o[k], 0); const xr = all.filter((o) => o.prof); const wN = xr.reduce((a, o) => a + o.prof[3], 0);
    const r0 = wN ? xr.reduce((a, o) => a + o.prof[3] * o.rt0, 0) / wN : null, r1 = wN ? xr.reduce((a, o) => a + o.prof[3] * o.rt1, 0) / wN : null;
    $('pk-oulp-h').textContent = `Before dan after optimasi per ULP · ${uid ? UNAME[uid] : 'Sumkal'}`;
    $('pk-oulp-sub').textContent = `${f0.format(all.length)} ULP · posko ${f0.format(S('p0'))} → ${f0.format(S('p1'))} · gardu terjangkau ${pc(S('j0'), S('g'))} → ${pc(S('j1'), S('g'))}` + (r0 != null ? ` · response time ${f1.format(r0)} → ${f1.format(r1)} menit` : '') +
      `. Response time before = rekap ULP (Excel); after = before + perubahan waktu tempuh model rata-rata gardu ULP (sekali jalan ke posko terdekat, kecepatan kelas jalan); ULP tanpa relokasi atau posko baru: after = before. Gardu masuk ULP posko terdekatnya; posko baru dan tujuan relokasi masuk ULP posko terdekat lokasinya.`;
    // pie: persentase posko sesudah optimasi per jenis optimasi
    const P = [['Tetap', S('tetap'), '#9AA8B8'], ['Relokasi (tidak ada gardu terdekat)', S('hapus'), '#E8791A'], ['Relokasi (posko berdekatan)', S('relok'), '#D0453A'], ['Dipertahankan (lisdes / response time)', S('pert'), '#2F9E5B'], ['Usulan posko baru', S('baru'), '#7B3FC4']].filter((x) => x[1] > 0);
    const tot = P.reduce((a, x) => a + x[1], 0); let a0 = -Math.PI / 2; const R2 = 70, cx = 80, cy = 80;
    const arcs = P.map(([l, v, c]) => { const a1 = a0 + (v / tot) * 2 * Math.PI; const big = a1 - a0 > Math.PI ? 1 : 0; const p0 = [cx + R2 * Math.cos(a0), cy + R2 * Math.sin(a0)], p1 = [cx + R2 * Math.cos(a1), cy + R2 * Math.sin(a1)];
      const d = P.length === 1 ? `M${cx - R2} ${cy}a${R2} ${R2} 0 1 0 ${2 * R2} 0a${R2} ${R2} 0 1 0 ${-2 * R2} 0` : `M${cx} ${cy}L${p0[0].toFixed(2)} ${p0[1].toFixed(2)}A${R2} ${R2} 0 ${big} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)}Z`; a0 = a1;
      return `<path d="${d}" fill="${c}" stroke="#fff" stroke-width="1.5"><title>${esc(l)}: ${f0.format(v)} posko (${f1.format(v / tot * 100)}%)</title></path>`; }).join('');
    $('pk-oulp-pie').innerHTML = `<figcaption>Persentase posko per jenis optimasi</figcaption><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Pie chart persentase posko per jenis optimasi">${arcs}<circle cx="80" cy="80" r="34" fill="#fff"/><text x="80" y="77" text-anchor="middle" class="pk-pie-n">${f0.format(tot)}</text><text x="80" y="93" text-anchor="middle" class="pk-pie-l">posko</text></svg>` +
      `<ul>${P.map(([l, v, c]) => `<li><i style="background:${c}"></i><span>${esc(l)}</span><b>${f1.format(v / tot * 100)}%</b><em>${f0.format(v)}</em></li>`).join('')}</ul>`;
  }
  // keterangan rumus di bawah tabel Detail posko (nilai parameter mengikuti pilihan radius dan jarak posko berdekatan)
  function drawMeth() {
    const el = $('pk-ometh-b'); if (!el) return; const Rt = OPT.S ? 'radius sesuai kepadatan gardu (padat ≥ 600 gardu dalam 10 km: 15 km, sedang ≥ 150: 20 km, jarang ≥ 30: 30 km, sangat jarang &lt; 30: 40 km)' : `radius ${OPT.R} km`;
    const KGp = () => { const K = window.__D.posko_kodeg; return K && K.periode ? K.periode.replace(/-/g, ' ').replace(' SD TGL ', ' s.d. ') : 'Jan–Nov 2026'; };
    const B = (h, rows) => `<div class="pk-mb"><h4>${h}</h4><ol>${rows.map((r) => `<li>${r}</li>`).join('')}</ol></div>`; const F = (x) => `<code>${x}</code>`;
    el.innerHTML = [
      B('Usulan penambahan', [`Gardu <b>belum terjangkau</b> = gardu yang jarak tempuhnya ke posko terdekat (UID sama) lebih dari ${Rt}. Jarak tempuh dari peta jalan OpenStreetMap, termasuk sungai dan penyeberangan.`,
        `Bobot gardu ${F('w = w<sub>J</sub> + β × g × (Σ w<sub>J</sub> ÷ Σ g)')}, Σ per UID, β = 1. ${F('w<sub>J</sub> = (P + 0,15 × S) × pelanggan per gardu UID')}: P dan S = gangguan kode J permanen dan sesaat penyulang gardu itu per tahun (Jan–Okt 2026 disetahunkan).`,
        `g = laporan gangguan pelanggan kode G per gardu per tahun: laporan ULP (APKT, ${esc(KGp())}) dibagi jumlah gardu di ULP itu, disetahunkan; ULP gardu = ULP penyulangnya. Faktor Σ w<sub>J</sub> ÷ Σ g menyetarakan satuan, sehingga dengan β = 1 kode G dan gangguan penyulang masing-masing menyumbang separuh bobot total UID.`,
        `Lokasi usulan dipilih bertahap: titik yang ${F('Σ w')} gardu belum terjangkau dalam radiusnya terbesar, dengan syarat minimal ${F('10 gardu')}; gardu yang sudah dijangkau tidak dihitung lagi, ulangi sampai tidak ada titik yang memenuhi.`,
        'Lokasi usulan diisi lebih dulu oleh posko relokasi terdekat di UID yang sama (satu lokasi untuk satu posko); lokasi yang tidak terisi = <b>usulan posko baru</b>.']),
      B('Perlu relokasi (tidak ada gardu terdekat)', ['Posko yang tidak menjadi posko terdekat bagi gardu mana pun dalam radius (gardu dilayani = 0).',
        'Dikecualikan bila posko itu dibutuhkan gardu lisdes s.d. 2029 (relokasinya membuat gardu lisdes tidak terjangkau): status <i>Dipertahankan untuk lisdes</i>.',
        'Tujuan, berurutan: lokasi usulan terdekat di UID yang sama (≥ 1 km) → kelompok gardu belum terjangkau → kelompok gardu lisdes belum terjangkau → wilayah gardu terjauh dari posko.']),
      B('Perlu relokasi (terdapat posko berdekatan)', [`Pasangan posko di UID yang sama dengan jarak garis lurus &lt; ${F(OPT.TH + ' km')}; yang dipindah = posko dengan gardu dilayani lebih sedikit.`,
        `Syarat: posko penampung tidak boleh memburuk ${F('jangkau terjauh pp = 2 × t<sub>maks</sub>')} (t<sub>maks</sub> = waktu tempuh sekali jalan ke gardu terjauh, lihat rumus t di blok Response time after), tidak ada gardu yang lepas dari radius, dan tidak ada gardu lisdes yang kehilangan jangkauan.`,
        'Bila syarat tidak terpenuhi, pasangannya yang dipindah bila aman; bila keduanya tidak aman: <i>Dipertahankan (response time)</i>. Tujuan relokasi sama dengan kategori tidak ada gardu terdekat.']),
      B('Penambahan yantek', [`Rasio UID ${F('r = personel yantek ÷ gardu terjangkau sebelum optimasi')}.`,
        `Yantek posko baru ${F('= maks(1, ⌈r × gardu dilayani posko baru⌉)')}; posko relokasi membawa personelnya sendiri.`,
        `Total tambahan ${F('= maks(Σ yantek posko baru, ⌈r × gardu terjangkau sesudah − personel sekarang⌉)')}, agar rasio personel per gardu tidak turun. Proyeksi lisdes menambah ${F('⌈r × gardu lisdes terjangkau⌉')}.`]),
      B('Response time after', [`Waktu tempuh model gardu ke posko terdekat, sekali jalan, dalam menit: ${F('t = Σ (d<sub>i</sub> ÷ v<sub>i</sub>) × 60')}, d<sub>i</sub> = panjang ruas jalan ke-i (km) pada rute tercepat peta OpenStreetMap, v<sub>i</sub> = kecepatan kelas ruas itu (km/jam).`,
        `Kelas ruas: <b>kota padat 20</b> (semua jalan di wilayah ≥ 600 gardu dalam 10 km, jalan lokal di wilayah ≥ 150 gardu); <b>lintas antar kota 50</b> (jalan arteri: primary, secondary, trunk); <b>perbukitan 30</b> (jalan arteri berkelok, panjang ≥ 1,4 × garis lurus per 2 km, dan jalan kolektor/tertiary); <b>jalan rusak/desa 15</b> (jalan lokal di luar kota, track, akses gardu ke jalan). Sungai dan penyeberangan: kecepatan angkutan air plus waktu tunggu dermaga.`,
        `Sekali jalan karena response time dihitung sejak laporan masuk sampai yantek tiba di lokasi. Gardu yang lebih dari 50 km dari posko dihitung 50 km ÷ kecepatan kelas gardu; lokasi tanpa data rute memakai garis lurus × faktor jalan UID.`,
        `Per ULP: ${F('RT<sub>after</sub> = RT<sub>before</sub> + (t̄<sub>sesudah</sub> − t̄<sub>sebelum</sub>)')}; RT<sub>before</sub> = response time rekap ULP (Excel), t̄ = rata-rata t gardu ULP itu. Waktu non-perjalanan (dispatch, persiapan, mencari titik gangguan) ada di RT<sub>before</sub> dan dianggap tetap, sehingga yang berubah hanya selisih waktu tempuh. ULP tanpa relokasi atau posko baru: ${F('RT<sub>after</sub> = RT<sub>before</sub>')}.`,
        'UID dan Sumkal: rata-rata RT ULP ditimbang jumlah laporan. Per posko (tabel Detail posko): RT model = t gardu persentil 85 yang dilayani; posko yang tetap di lokasinya: after = before.']),
    ].join('');
  }
  const TUJX = { usulan: (t) => (t.no ? `usulan posko baru No. ${t.no}` : 'lokasi usulan posko baru'), sisa: () => 'lokasi tambahan (gardu belum terjangkau)', lisdes: () => 'lokasi tambahan (gardu lisdes belum terjangkau)', jauh: () => 'lokasi tambahan (gardu terjauh)' };
  function drawPData(w = 'p') {
    const pre = w === 'o' ? 'pk-odata' : 'pk-pdata'; if (!cur || !$(pre + '-tb')) return; const { D } = cur, O = optim(D); const S2 = PD[w], OV = w === 'o'; const ll = (la, lo) => `${(+la).toFixed(4)}, ${(+lo).toFixed(4)}`;
    const uid = OV ? optU || cur.uid : cur.uid; const q = ($(pre + '-q').value || '').trim().toLowerCase(); const PFm = window.__D.posko_profil || {}; const ST = pStatus(O);
    const PS = OV ? pStats(D, O) : null;
    const stOf = (p) => (p.isNew ? { k: 4, l: 'Usulan posko baru' } : ST.get(p.i) || { k: 0, l: 'Tetap' });
    const exist = D.posko.filter((p) => !uid || p.uid === uid);
    // usulan penambahan (posko baru, bukan lokasi yang diisi relokasi): yantek dibutuhkan = rasio per posko UID × gardu dilayani, minimal 1
    const baru = OV ? PS.L.map((x, j) => ({ x, j })).filter(({ x }) => x.src === 'baru' && (!uid || x.uid === uid)).map(({ x, j }) => { const a2 = PS.afterL(j), np2 = x.t.p || {};
      return { isNew: 1, i: 'n' + j, j, t: x.t, uid: x.uid, lat: x.lat, lon: x.lon, nama: `Usulan posko baru No. ${x.t.no}${x.t.kab ? ' · ' + short(x.t.kab.n) : ''}`, up3: np2.up3 || '', ulp: np2.ulp || '', vendor: '', yt: Math.max(1, Math.ceil(uidRatio(D, O, x.uid) * a2.n)), prof: null, ref: np2 }; }) : [];
    const all = exist.concat(baru);
    const seen = new Map(); exist.forEach((p) => { if (p.prof && p.prof[5] === 'ulp') seen.set(p.uid + '|' + p.prof[6], p.prof); });
    let lt = 0, ls = 0, rn = 0, rs = 0; seen.forEach((x) => { lt += x[0]; ls += x[1]; rn += x[3]; rs += x[3] * x[4]; });
    const g0 = (p) => (p.isNew ? null : PS ? PS.before(p.i).n : O.load[p.i]), g1 = (p) => (p.isNew ? PS.afterL(p.j).n : PS.after(p.i).n);
    const r0 = (p) => (p.isNew ? null : PS.rtB(p)), r1 = (p) => (p.isNew ? PS.rtL(p.j) : PS.rtA(p)); const j0 = (p) => (p.isNew ? null : PS.jtB(p)), j1 = (p) => (p.isNew ? PS.jtL(p.j) : PS.jtA(p));
    $(pre + '-h').textContent = `${OV ? 'Detail posko' : 'Data posko'} · ${uid ? UNAME[uid] : 'Sumkal'}`;
    let sub = `${f0.format(exist.length)} posko · ${f0.format(exist.reduce((a, p) => a + p.yt, 0))} personel yantek`;
    if (OV) { const cnt = [0, 0, 0, 0, 0, 0]; exist.forEach((p) => cnt[stOf(p).k]++);
      // ringkasan seluruh gardu cakupan (termasuk yang belum terjangkau, jarak dibatasi 50 km): waktu non-perjalanan rata-rata + Response Time Yantek model
      const RS2 = rtSum(D, O, uid, GP.y0);
      sub += ` · tetap ${f0.format(cnt[0])} · perlu relokasi ${f0.format(cnt[2] + cnt[3])} (tanpa gardu ${f0.format(cnt[2])}, berdekatan ${f0.format(cnt[3])})${cnt[1] ? ` · dipertahankan untuk lisdes ${f0.format(cnt[1])}` : ''}${cnt[5] ? ` · dipertahankan karena response time ${f0.format(cnt[5])}` : ''} · usulan posko baru ${f0.format(baru.length)} (+${f0.format(baru.reduce((a, p) => a + p.yt, 0))} yantek)` +
        ` · response time model rata-rata posko yang tetap di lokasinya ${f1.format(RS2.rt0)} → ${f1.format(RS2.rt1)} menit (rekap ULP ${RS2.rtX != null ? f1.format(RS2.rtX) : '–'} menit), waktu jangkau terjauh pp ${f0.format(Math.round(RS2.jt0))} → ${f0.format(Math.round(RS2.jt1))} menit${RS2.nN ? `; posko baru/relokasi di lokasi baru ${f1.format(RS2.rtN)} menit` : ''}. Response time model = jarak tempuh sekali jalan ke gardu persentil 85 yang dilayani ÷ kecepatan kelas jalan (kota padat 20, lintas antar kota 50, perbukitan 30, jalan rusak/desa 15 km/jam); jangkau terjauh pp = gardu terjauh × 2, dipakai sebagai syarat relokasi (tidak boleh memburuk).`; }
    else if (seen.size) sub += ` · laporan selesai ${f1.format(lt ? ls / lt * 100 : 0)}% dari ${f0.format(lt)} laporan · response time rata-rata ${f1.format(rn ? rs / rn : 0)} menit (${f0.format(seen.size)} ULP, ${(PFm.periode || '').replace('Periode ', '')}). Profil laporan dan response time per ULP, sama untuk semua posko di ULP itu; * = rata-rata UP3`;
    $(pre + '-sub').textContent = sub;
    const cols = OV ? [['no', 'No', 0], ...(uid ? [] : [['uid', 'UID', 0]]), ['nama', 'Posko', 0], ['ulp', 'UP3 · ULP', 0], ['vendor', 'Vendor pelaksana', 0], ['yt', 'Yantek', 1], ['g0', 'Gardu sebelum', 1], ['g1', 'Gardu setelah', 1], ['st', 'Status optimasi', 0], ['rx', 'RT rekap ULP', 1], ['r0', 'RT model sebelum', 1], ['r1', 'RT model setelah', 1], ['j1', 'Jangkau terjauh pp', 1]]
      : [['no', 'No', 0], ...(uid ? [] : [['uid', 'UID', 0]]), ['nama', 'Posko', 0], ['ulp', 'UP3 · ULP', 0], ['vendor', 'Vendor pelaksana', 0], ['yt', 'Yantek', 1], ['gardu', 'Gardu dilayani', 1], ['lap', 'Laporan ULP', 1], ['sel', 'Selesai ULP (%)', 1], ['rt', 'Response time ULP (menit)', 1]];
    const nn = (v) => (v == null ? -1 : v);
    const val = { uid: (p) => UIDS.indexOf(p.uid), nama: (p) => p.nama.toLowerCase(), ulp: (p) => (p.up3 + ' ' + p.ulp).toLowerCase(), vendor: (p) => p.vendor.toLowerCase(), yt: (p) => p.yt, gardu: (p) => O.load[p.i], st: (p) => stOf(p).k, lap: (p) => (p.prof ? p.prof[0] : -1), sel: (p) => (p.prof ? p.prof[2] : -1), rt: (p) => (p.prof ? p.prof[4] : -1),
      g0: (p) => nn(g0(p)), g1: (p) => nn(g1(p)), r0: (p) => nn(r0(p)), r1: (p) => nn(r1(p)), rx: (p) => (p.prof ? p.prof[4] : -1), j1: (p) => nn(j1(p)) };
    const L2 = all.filter((p) => !q || (p.nama + ' ' + p.up3 + ' ' + p.ulp + ' ' + p.vendor + ' ' + UNAME[p.uid] + (OV ? ' ' + stOf(p).l : '')).toLowerCase().includes(q));
    const f = val[S2.sort.k] || val.uid; const ix = (p) => (p.isNew ? 1e6 + p.j : p.i); L2.sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : ix(a) - ix(b)) * S2.sort.d; });
    $(pre + '-th').innerHTML = '<tr>' + cols.map(([k, l, nm]) => `<th class="${nm ? 'num' : ''}"${k === 'no' ? '' : ` data-sk="${k}" tabindex="0" aria-sort="${S2.sort.k === k ? (S2.sort.d > 0 ? 'ascending' : 'descending') : 'none'}"`}>${l}${S2.sort.k === k ? (S2.sort.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    const cSel = (v) => (v == null ? '' : v >= 90 ? 'pk-good' : v < 70 ? 'pk-warn' : '');
    const stCell = (p) => { const s0 = stOf(p); if (s0.k === 0) return '<td>Tetap</td>';
      if (s0.k === 4) return `<td class="pk-new">Usulan posko baru<small class="pk-l2">${p.t.kab ? esc(short(p.t.kab.n)) + ' · ' : ''}${ll(p.lat, p.lon)}${p.ref.nama ? ` · posko terdekat ${esc(p.ref.nama)} ${f1.format(p.t.km)} km` : ''}</small></td>`;
      if (s0.k === 5) { const x = s0.x; return `<td class="pk-tuj">Dipertahankan (response time)<small class="pk-l2">posko berdekatan ${esc(x.q.nama)} (${f1.format(x.km)} km); relokasi akan memperburuk response time posko penampung</small></td>`; }
      const x = s0.x; const sb2 = s0.k === 1 ? `melayani ${f0.format(x.gL)} gardu lisdes s.d. ${O.HZ}` : x.to ? `→ ${esc(TUJX[x.to.t.kind] ? TUJX[x.to.t.kind](x.to.t) : 'lokasi usulan')} · ${f1.format(x.to.km)} km` : 'belum ada tujuan';
      return `<td class="${s0.k === 1 ? 'pk-tuj' : 'pk-warn'}">${esc(s0.l)}<small class="pk-l2">${sb2}${s0.k === 3 && x.q ? ` · dekat ${esc(x.q.nama)} (${f1.format(x.km)} km)` : ''}</small></td>`; };
    const num = (v, d = 0) => (v == null ? '–' : (d ? f1 : f0).format(v));
    const dCls = (a, b2, lowGood) => (a == null || b2 == null || Math.abs(a - b2) < (lowGood ? 0.05 : 0.5) ? '' : (lowGood ? b2 < a : b2 > a) ? 'pk-good' : 'pk-warn');
    $(pre + '-tb').innerHTML = L2.map((p, n) => { const x = p.prof; const at = p.isNew ? `data-ll="${p.lat},${p.lon}"` : `data-pi="${p.i}"`;
      const head = `<tr ${at}${p.isNew ? ' class="pk-newrow"' : ''}><td class="num">${n + 1}</td>${uid ? '' : `<td>${esc(UNAME[p.uid])}</td>`}<td><b>${esc(p.nama)}</b></td><td>${p.isNew ? `<span class="pk-muted">dekat </span>` : ''}${esc(p.up3 || '–')} · ${esc(p.ulp || '–')}</td><td>${esc(p.vendor || '–')}</td><td class="num"${p.isNew ? ' title="yantek dibutuhkan"' : ''}>${p.yt ? f0.format(p.yt) : '–'}</td>`;
      if (OV) { const a0 = g0(p), a1 = g1(p), t0 = r0(p), t1 = r1(p);
        const u0 = j0(p), u1 = j1(p);
        return head + `<td class="num">${num(a0)}</td><td class="num ${dCls(a0, a1)}">${num(a1)}</td>` + stCell(p) + `<td class="num pk-muted">${x ? f1.format(x[4]) + (x[5] === 'up3' ? '*' : '') : '–'}</td><td class="num">${num(t0, 1)}</td><td class="num ${dCls(t0, t1, 1)}">${num(t1, 1)}</td><td class="num ${dCls(u0, u1, 1)}">${u0 == null ? '' : num(Math.round(u0)) + ' → '}${u1 == null ? '–' : num(Math.round(u1))}</td></tr>`; }
      return head + `<td class="num">${f0.format(O.load[p.i])}</td>` + (x ? `<td class="num" title="${esc(x[6])}">${f0.format(x[0])}${x[5] === 'up3' ? '<sup title="rata-rata UP3">*</sup>' : ''}</td><td class="num ${cSel(x[2])}">${f1.format(x[2])}%</td><td class="num">${f1.format(x[4])}</td>` : '<td class="num pk-muted" colspan="3">tidak ada di rekap</td>') + '</tr>'; }).join('') || `<tr><td colspan="${cols.length}" class="pk-muted">Tidak ada posko yang cocok.</td></tr>`;
  }
  // ---------- interaksi ----------
  const set = (o) => dash.setParams(o);
  // daftar kab/kota: tersembunyi sampai link di bawah panel UID diklik
  const showList = () => {}; // daftar kab/kota selalu tampil di samping peta
  // halaman optimasi: tata letak sama dengan halaman pemantauan (kepala ringkas, dua tabel, peta), menggantikan tampilan pemantauan
  const showOpt = (on) => { const w = $('pk-opt-wrap'); w.hidden = !on; $('posko').classList.toggle('pk-optmode', on); 
    if (on) { drawOpt(); requestAnimationFrame(() => { fitCard(); if (omap) omap.invalidateSize(); }); } else { requestAnimationFrame(() => { fitCard(); if (map) { map.invalidateSize(); drawMap(!!viewKey); } }); }
    window.scrollTo({ top: 0, behavior: 'smooth' }); };
  // sub tab halaman posko: pantau (peta dan tabel), opt (optimasi), flow (flowchart skema optimasi), kalk (kalkulator yantek)
  let pView = 'pantau';
  function setView(v) {
    if (!['pantau', 'opt', 'flow', 'kalk', 'ytk'].includes(v)) v = 'pantau'; const was = pView; pView = v;
    document.querySelectorAll('#pk-subtabs [data-pv]').forEach((b) => { const on = b.dataset.pv === v; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('posko').classList.toggle('pk-alt', v === 'flow' || v === 'kalk' || v === 'ytk'); $('pk-flow').hidden = v !== 'flow'; $('pk-ometh').hidden = v !== 'flow'; $('pk-kalk').hidden = v !== 'kalk'; $('pk-ytk').hidden = v !== 'ytk';
    if (v === 'opt') { showOpt(true); return; }
    if (was === 'opt') showOpt(false); else window.scrollTo({ top: 0, behavior: 'smooth' });
    if (v === 'flow') { drawFlow(); drawMeth(); }
    if (v === 'ytk') drawYtk();
    if (v === 'pantau') requestAnimationFrame(() => { fitCard(); if (map) { map.invalidateSize(); drawMap(!!viewKey); } });
  }
  $('pk-subtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-pv]'); if (b) setView(b.dataset.pv); });
  $('pk-subtabs').addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const bs = [...document.querySelectorAll('#pk-subtabs [data-pv]')]; const i = bs.indexOf(document.activeElement); if (i < 0) return; const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); setView(n.dataset.pv); e.preventDefault(); });
  // filter proyeksi lisdes (peta Pemantauan dan Optimasi): klik tahun yang aktif lagi untuk kembali ke kondisi kini
  $('posko').addEventListener('click', (e) => { const b = e.target.closest('[data-ly]'); if (!b) return; const y = +b.dataset.ly; OPT.Y = OPT.Y === y ? GP.y0 : y; oKey = ''; render(); });
  $('pk-uid').addEventListener('click', (e) => { const b = e.target.closest('button[data-u]'); if (b) set({ pk_uid: b.dataset.u || null }); });
  // arahkan kursor ke baris UID: sorot UID itu di peta (tampilkan posko-nya)
  $('pk-uid').addEventListener('mouseover', (e) => { const b = e.target.closest('[data-hu]'); hoverU(b ? b.dataset.hu : ''); });
  $('pk-uid').addEventListener('mouseleave', () => hoverU(''));
  let q = '';
  $('pk-search').addEventListener('input', (e) => { q = e.target.value.trim().toUpperCase(); drawTable(); });
  $('pk-oulp-q').addEventListener('input', () => drawULP());
  const ulpBy = (th) => { const k = th.dataset.sk, o = PU.sort; PU.sort = { k, d: o.k === k ? -o.d : (['p0', 'p1', 'opt', 'yt', 'j0', 'j1', 'rt0', 'rt1'].includes(k) ? -1 : 1) }; drawULP(); };
  $('pk-oulp-th').addEventListener('click', (e) => { const th = e.target.closest('th[data-sk]'); if (th) ulpBy(th); });
  $('pk-oulp-th').addEventListener('keydown', (e) => { const th = e.target.closest('th[data-sk]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ulpBy(th); } });
  // klik baris ULP: peta optimasi diarahkan ke posko ULP itu, tabel Detail posko disaring ke ULP itu
  $('pk-oulp-tb').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-ulp]'); if (!tr || !omap || !cur) return; const [u, up3, ulp] = tr.dataset.ulp.split('|');
    const P2 = cur.D.posko.filter((p) => p.uid === u && p.up3 === up3 && p.ulp === ulp); if (P2.length) omap.fitBounds(L.latLngBounds(P2.map((p) => [p.lat, p.lon])).pad(0.3), { maxZoom: 11 });
    $('pk-odata-q').value = ulp; drawPData('o'); $('pk-opt-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  [['p', 'pk-pdata'], ['o', 'pk-odata']].forEach(([w, pre]) => {
    $(pre + '-q').addEventListener('input', () => drawPData(w));
    const by = (th) => { const k = th.dataset.sk, o = PD[w].sort; PD[w].sort = { k, d: o.k === k ? -o.d : (['yt', 'gardu', 'lap', 'sel', 'rt', 'g0', 'g1', 'r0', 'r1'].includes(k) ? -1 : 1) }; drawPData(w); };
    $(pre + '-th').addEventListener('click', (e) => { const th = e.target.closest('th[data-sk]'); if (th) by(th); });
    $(pre + '-th').addEventListener('keydown', (e) => { const th = e.target.closest('th[data-sk]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); by(th); } }); });
  // klik baris Detail posko (Optimasi): peta optimasi diarahkan ke posko itu
  $('pk-odata-tb').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-pi],tr[data-ll]'); if (!tr || !omap || !cur) return; const p = tr.dataset.ll ? (([la, lo]) => ({ lat: +la, lon: +lo }))(tr.dataset.ll.split(',')) : cur.D.posko[+tr.dataset.pi];
    omap.setView([p.lat, p.lon], Math.max(omap.getZoom(), 11)); const c = L.circleMarker([p.lat, p.lon], { radius: 14, color: '#7B3FC4', weight: 3, fill: false }).addTo(omap); setTimeout(() => omap.removeLayer(c), 2500);
    $('pk-opt-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  // klik baris: peta diarahkan ke posko itu
  $('pk-pdata-tb').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-pi]'); if (!tr || !map || !cur) return; const p = cur.D.posko[+tr.dataset.pi];
    map.setView([p.lat, p.lon], Math.max(map.getZoom(), 11)); const c = L.circleMarker([p.lat, p.lon], { radius: 14, color: '#7B3FC4', weight: 3, fill: false }).addTo(map); setTimeout(() => map.removeLayer(c), 2500);
    $('pk-body').scrollIntoView({ behavior: 'smooth', block: 'center' }); });

  // warna UID di peta Sumkal
  const UCOL = { ACEH: '#3E7CC9', SUMUT: '#E08A3C', SUMBAR: '#3AA17E', RKR: '#8E6CC6', S2JB: '#D0574F', BABEL: '#2FA6B9', LAMPUNG: '#C9A227', KALBAR: '#6A9E3F', KALSELTENG: '#C4628A', KALTIMRA: '#4F6DB0' };
  // posisi nama UID di peta (lon, lat)
  const ULAB = { ACEH: [96.9, 4.5], SUMUT: [99.1, 2.4], SUMBAR: [100.4, -0.7], RKR: [101.9, 0.7], S2JB: [103.2, -2.9], BABEL: [106.3, -2.5], LAMPUNG: [105.0, -5.0], KALBAR: [111.2, 0.3], KALSELTENG: [114.0, -2.0], KALTIMRA: [116.4, 1.7] };
  const COL = (n) => (n === 0 ? 'color-mix(in srgb, var(--color-bad) 55%, var(--color-panel))' : n === 1 ? '#cfe8c9' : n <= 3 ? '#9fd19a' : n <= 9 ? '#5fae6a' : '#2f7d45');
  const LEG = [[0, 'Tanpa posko'], [1, '1'], [2, '2–3'], [4, '4–9'], [10, '≥ 10']];
  let cur = null;

  // ringkasan kondisi sebelum dan sesudah optimasi untuk satu cakupan (seluruh Sumkal atau satu UID)
  //  sesudah = semua usulan posko baru dibangun (yang tidak diisi relokasi menjadi posko baru) dan semua relokasi dijalankan.
  //  Rasio per posko = personel yantek / gardu yang dilayani (gardu terjangkau posko).
  const uidRatio = (D, O, u) => { if (!O._rU) O._rU = {}; if (O._rU[u] == null) { const Y = D.posko.reduce((a, x) => a + (x.uid === u ? x.yt : 0), 0); O._rU[u] = O.per[u].jangkau ? Y / O.per[u].jangkau : 0; } return O._rU[u]; };
  const ytNeed = (D, O, t) => Math.max(1, Math.ceil(uidRatio(D, O, t.uid) * t.gardu)); // personel yantek dibutuhkan satu lokasi usulan
  function optSummary(D, O, uid, t = OPT.Y) {
    const inU = (u) => !uid || u === uid; const us = uid ? [uid] : UIDS; const sum = (f) => us.reduce((a, u) => a + O.per[u][f], 0);
    const nG = sum('gardu'), nJ = sum('jangkau'); const PS = D.posko.filter((x) => inU(x.uid)); const nP = PS.length; const Y = PS.reduce((a, x) => a + x.yt, 0);
    const K = D.kab.filter((k) => inU(k.uid)); const k0 = K.filter((k) => !k.posko.length).length;
    const T = O.tambah.filter((t) => inU(t.uid)); const M = [...O.hapus, ...O.relok].filter((x) => inU(x.p.uid));
    const filled = T.filter((t) => t.from).length, baru = T.length - filled;
    const tambahG = T.reduce((a, t) => a + t.gardu, 0) + M.reduce((a, x) => a + (x.to && x.to.t.kind === 'sisa' ? x.to.t.gardu : 0), 0);
    const nJ1 = Math.min(nG, nJ + tambahG), nP1 = nP + baru;
    const r0 = nJ ? Y / nJ : 0;
    // personel untuk posko baru = jumlah kebutuhan tiap lokasi usulan (rasio UID × gardu dijangkau, minimal 1),
    // dinaikkan bila perlu agar rasio sesudah optimasi tidak lebih rendah dari sebelum
    const ytNew = T.reduce((a, t) => a + (t.from ? 0 : ytNeed(D, O, t)), 0); // posko relokasi membawa personelnya sendiri
    let addY = Math.max(ytNew, Math.ceil(r0 * nJ1 - Y - 1e-9), 0);
    const cnt = new Map(K.map((k) => [k, k.posko.length]));
    M.forEach((x) => { if (x.p.kab && cnt.has(x.p.kab)) cnt.set(x.p.kab, cnt.get(x.p.kab) - 1); const kb = x.to && x.to.t.kab; if (kb && cnt.has(kb)) cnt.set(kb, cnt.get(kb) + 1); });
    T.forEach((t) => { if (!t.from && t.kab && cnt.has(t.kab)) cnt.set(t.kab, cnt.get(t.kab) + 1); });
    const k1 = [...cnt.values()].filter((v) => v <= 0).length;
    // proyeksi tahun t: gardu, posko dan personel lisdes ikut dihitung; Response Time Yantek sebelum (kondisi kini) dan sesudah
    const L = rtSum(D, O, uid, t); const nGt = nG + L.gL, nJt = nJ1 + L.gLJ, nPt = nP1 + L.nLP; let addYt = Math.max(addY + L.yL, Math.ceil(r0 * nJt - Y - 1e-9), 0);
    // seluruh Sumkal: penambahan personel = jumlah penambahan tiap UID (kebutuhan dihitung per UID dengan rasio UID masing-masing)
    if (!uid) { const sub = UIDS.map((u) => optSummary(D, O, u, t)); addY = sub.reduce((a, x) => a + x.addY, 0); addYt = sub.reduce((a, x) => a + x.addYt, 0); }
    const r1 = nJ1 ? (Y + addY) / nJ1 : 0, r1t = nJt ? (Y + addYt) / nJt : 0;
    return { ytNew, nG, nJ, nJ1, nP, nP1, baru, filled, nM: M.length, Y, addY, r0, r1, k0, k1, nK: K.length, tambahG, t, L, nGt, nJt, nPt, addYt, r1t };
  }
  const pct = (a, b) => (b ? (a - b) / b * 100 : 0); const sg = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '±') + new Intl.NumberFormat('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d }).format(Math.abs(v));
  const f3 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  function render() {
    if (dash.params().tab !== 'posko') return;
    if (!need()) {
      if (gagal.size) { $('pk-msg').textContent = `Gagal memuat ${[...gagal].map((x) => x + '.js').join(', ')}. Muat ulang halaman (Ctrl/Cmd + Shift + R).`; return; }
      const n = UIDS.filter((u) => window.__D && ('hx_geo_' + u) in window.__D).length; const ulang = [...loading].filter((x) => tries[x] > 1);
      $('pk-msg').textContent = `Memuat data posko, batas wilayah dan koordinat gardu (${n}/${UIDS.length} UID)…` + (ulang.length ? ` Mencoba ulang ${ulang.join(', ')}.` : ''); return; }
    const D = build(); if (!D.kab.length || !D.posko.length) { $('pk-msg').textContent = 'Data posko atau batas wilayah belum tersedia.'; return; }
    $('pk-msg').textContent = '';
    const p = dash.params() || {}; const uid = UIDS.includes(p.pk_uid) ? p.pk_uid : '';
    if (cur && cur.uid !== uid) { selK = -1; kfPin = false; } // ganti UID / kembali ke Sumkal: lepas kab/kota yang disorot
    cur = { D, uid };
    // ringkasan atas
    const K = uid ? D.kab.filter((k) => k.uid === uid) : D.kab; const PS = uid ? D.posko.filter((x) => x.uid === uid) : D.posko;
    const nol = K.filter((k) => !k.posko.length);
    const SM = optSummary(D, optim(D), uid, 2026);
    const LYm = OPT.Y > GP.y0 && !!(window.__D.posko_lisdes || {}).desa; const LN = LYm ? lisNow(D, optim(D), OPT.Y) : []; const LA = lisAgg(LN.filter((x) => !uid || x.uid === uid));
    document.querySelectorAll('#posko [data-ly]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.ly === OPT.Y)));
    $('pk-kpi').innerHTML = [
      ['Gardu terjangkau posko', `${f1.format(SM.nG ? SM.nJ / SM.nG * 100 : 0)}%`, `${f0.format(SM.nJ)} dari ${f0.format(SM.nG)} gardu ≤ ${RL()} tempuh`, ''],
      ['Total posko yantek', f0.format(PS.length), uid ? UNAME[uid] : 'Sumkal', ''],
      ['Personel yantek', f0.format(SM.Y), PS.some((x) => !x.yt) ? `${f0.format(PS.filter((x) => !x.yt).length)} posko belum mengisi jumlah yantek` : 'jumlah yantek di posko', ''],
      ['Rasio per posko', f3.format(SM.r0), `personel / gardu dilayani · 1 personel : ${f1.format(SM.r0 ? 1 / SM.r0 : 0)} gardu`, ''],
      ['Kab/kota tanpa posko', f0.format(nol.length), nol.length ? `dari ${f0.format(K.length)} kab/kota · terjauh ${f1.format(Math.max(...nol.map((k) => (k.near ? k.near.km : 0))))} km ke posko` : `semua ${f0.format(K.length)} kab/kota punya posko`, nol.length ? 'bad' : ''],
    ].concat(LYm ? [[`Gardu lisdes s.d. ${OPT.Y}`, f0.format(LA.g), `${f0.format(LA.nD)} desa · ${f0.format(LA.plg)} calon pelanggan · ${f1.format(LA.g ? LA.gJ / LA.g * 100 : 0)}% dalam ${RL()} posko saat ini`, 'lis']] : [])
      .map(([l, v, s2, c]) => `<div class="pk-k ${c}" title="${esc(s2)}"><span>${esc(l)}</span><b>${v}</b><small>${esc(s2)}</small></div>`).join('');
    document.querySelector('#posko .pk-hero').classList.toggle('pk-h6', LYm);
    // tabel per UID: posko dan kab/kota + gangguan kumulatif (kode J permanen/sesaat, kode G)
    const KJ = kodeJ(), KG = (window.__D && window.__D.posko_kodeg) || null; const BS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const jv = (u) => (KJ && KJ.v[u]) || { P: 0, S: 0 }, gv = (u) => (KG && KG.uid[u] != null ? KG.uid[u] : null);
    const nm = (v, c) => `<td class="num${c ? ' ' + c : ''}">${v}</td>`; let tP = 0, tS = 0, tG = 0;
    // kolom lisdes (bila proyeksi dipilih): desa, gardu, calon pelanggan, % gardu lisdes dalam radius posko saat ini
    const lisC = (a) => (!LYm ? '' : a.nD ? nm(f0.format(a.nD), 'pk-l0') + nm(f0.format(a.g)) + nm(f0.format(a.plg)) + `<td class="num${a.gJ < a.g ? ' bad' : ''}" title="${f0.format(a.gJ)} dari ${f0.format(a.g)} gardu lisdes dalam ${RL()} posko saat ini">${f0.format(Math.round(a.g ? a.gJ / a.g * 100 : 0))}%</td>` : nm('–', 'pk-l0 z') + nm('–', 'z') + nm('–', 'z') + nm('–', 'z'));
    const f1r = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    // rasio WO per posko per shift = (gangguan kode J + kode G) ÷ 365 hari ÷ 3 shift ÷ jumlah posko
    const f2r = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const woS = (wo, np) => (np && (KJ || KG) ? f2r.format(wo / 365 / 3 / np) : '–');
    const tWO = UIDS.reduce((a, u) => { const j = (KJ && KJ.v[u]) || { P: 0, S: 0 }; return a + j.P + j.S + ((KG && KG.uid[u]) || 0); }, 0);
    const kjB = KJ ? `Jan–${BS[KJ.m - 1]}` : '', kgB = KG && KG.akhir ? `Jan–${KG.akhir.slice(0, 3)}` : '';
    $('pk-uid').innerHTML = `<div class="pk-pdhead"><div><h3>Posko, kab/kota, gangguan${LYm ? ' dan lisdes' : ''} per UID</h3><span class="ss-note">Klik nama UID atau Sumkal untuk menampilkan wilayah itu di peta dan tabel</span></div>${uid ? '<button type="button" class="pk-back" data-u="">← Seluruh Sumkal</button>' : ''}</div>
      <div class="pk-pdscroll"><table class="pk-pdt pk-uidt"><thead>
        <tr class="pk-ugrp"><th rowspan="2">UID</th><th colspan="4" class="pk-gh">Posko dan kab/kota</th><th colspan="5" class="pk-gh pk-gh2">Gangguan kumulatif 2026${kjB || kgB ? ` <small>(kode J ${kjB}${kgB ? ' · kode G ' + kgB : ''})</small>` : ''}</th><th colspan="2" class="pk-gh pk-gh4">Rasio</th>${LYm ? `<th colspan="4" class="pk-gh pk-gh3">Penambahan gardu lisdes s.d. ${OPT.Y}</th>` : ''}</tr>
        <tr><th class="num">Kab/kota</th><th class="num">Posko</th><th class="num">Yantek</th><th class="num">Kab/kota tanpa posko</th><th class="num pk-g0">Gangguan permanen</th><th class="num">Gangguan sesaat</th><th class="num">Total kode&nbsp;J</th><th class="num pk-kg">Kode G</th><th class="num">Total kode J&nbsp;+&nbsp;G</th><th class="num pk-r0" title="jumlah personel yantek ÷ jumlah posko">Yantek/ posko</th><th class="num" title="(gangguan kode J + kode G) ÷ 365 hari ÷ 3 shift ÷ jumlah posko">WO/ posko/ shift</th>${LYm ? `<th class="num pk-l0">Desa</th><th class="num">Gardu</th><th class="num">Calon pelanggan</th><th class="num" title="gardu lisdes dalam ${RL()} posko saat ini">Terjangkau posko</th>` : ''}</tr></thead><tbody>` +
      UIDS.map((u) => { const o = D.per[u], j = jv(u), g = gv(u); tP += j.P; tS += j.S; tG += g || 0;
        return `<tr class="pk-urow${u === uid ? ' on' : ''}" data-hu="${u}" style="--uc:${UCOL[u]}"><td><button type="button" class="pk-ubtn" data-u="${u === uid ? '' : u}" aria-pressed="${u === uid}">${esc(UNAME[u])}</button></td>` +
          nm(f0.format(o.kab)) + nm(f0.format(o.posko)) + `<td class="num${o.yt ? '' : ' z'}" title="${o.ytNol ? f0.format(o.ytNol) + ' posko belum mengisi jumlah yantek' : ''}">${o.yt ? f0.format(o.yt) + (o.ytNol ? '*' : '') : '–'}</td>` + nm(o.kabNol ? f0.format(o.kabNol) : '–', o.kabNol ? 'bad' : 'z') +
          nm(KJ ? f0.format(j.P) : '–', 'pk-g0') + nm(KJ ? f0.format(j.S) : '–') + nm(KJ ? f0.format(j.P + j.S) : '–', 'pk-tj') + nm(g != null ? f0.format(g) : '–', 'pk-kg') + nm(KJ && g != null ? f0.format(j.P + j.S + g) : '–', 'pk-tjg') + nm(o.posko && o.yt ? f1r.format(o.yt / o.posko) : '–', 'pk-r0') + nm(woS(j.P + j.S + (g || 0), o.posko)) + lisC(lisAgg(LN.filter((x) => x.uid === u))) + '</tr>'; }).join('') +
      `<tr class="pk-utot pk-urow${uid ? '' : ' on'}"><td><button type="button" class="pk-ubtn pk-ubsum" data-u="" aria-pressed="${!uid}" title="Tampilkan seluruh Sumkal">Sumkal</button></td>${nm(f0.format(D.kab.length))}${nm(f0.format(D.posko.length))}${nm(f0.format(D.posko.reduce((a, x) => a + x.yt, 0)) + '*')}${nm(f0.format(D.kab.filter((k) => !k.posko.length).length), D.kab.some((k) => !k.posko.length) ? 'bad' : 'z')}` +
        `${nm(KJ ? f0.format(tP) : '–', 'pk-g0')}${nm(KJ ? f0.format(tS) : '–')}${nm(KJ ? f0.format(tP + tS) : '–', 'pk-tj')}${nm(KG ? f0.format(tG) : '–', 'pk-kg')}${nm(KJ && KG ? f0.format(tP + tS + tG) : '–', 'pk-tjg')}${nm(D.posko.length ? f1r.format(D.posko.reduce((a, x) => a + x.yt, 0) / D.posko.length) : '–', 'pk-r0')}${nm(woS(tWO, D.posko.length))}${lisC(lisAgg(LN))}</tr></tbody></table></div>` +
      `<p class="pk-ufoot">${D.posko.some((x) => !x.yt) ? `* ${f0.format(D.posko.filter((x) => !x.yt).length)} posko belum mengisi jumlah yantek. ` : ''}Rasio WO/posko/shift = (gangguan kode J + kode G) ÷ 365 hari ÷ 3 shift ÷ jumlah posko. Kode J: gangguan penyulang bidang Distribusi (database Event Padam Penyulang)${kjB ? ', ' + kjB + ' 2026' : ''}. Kode G: laporan gangguan pelanggan APKT (Rekapitulasi Gangguan All, laporan total)${KG ? ', ' + esc(KG.periode.replace(/-/g, ' ').replace(' SD TGL ', ' s.d. ')) : ''}.</p>`;
    drawMap(); drawTable(); drawPData(); drawAset(); drawOpt();
    if (pView === 'flow') { drawFlow(); drawMeth(); }
    drawYtk();
    if (window.poskoKalk) window.poskoKalk.draw({ UIDS, UNAME, UCOL, per: D.per, uid, kj: kodeJ(), kg: window.__D.posko_kodeg || null, kk: window.__D.posko_kalk || null });
  }

  // kebutuhan yantek per kategori (posko-yantek.js): butuh waktu tempuh gardu (rtDist) dan posko terdekat (optim)
  function drawYtk() {
    if (pView !== 'ytk' || !cur || !window.poskoYantek) return; const { D, uid } = cur; const O = optim(D); const rt = rtDist(D, O);
    window.poskoYantek.draw({ UIDS, UNAME, UCOL, uid, D, g: gardu(), t0: rt.t0, np: O.np, gk: gW().gk || null, hv, eta: etaU(D, O) });
  }
  // gangguan kode J bidang Distribusi per UID, kumulatif Januari s.d. bulan terakhir di database Event Padam Penyulang (gangguan_ps.js)
  let kjC = null;
  function kodeJ() {
    const A = (window.__D && window.__D.gangguan_ps) || null; if (!A || !A.length) return null; if (kjC && kjC.src === A) return kjC;
    const v = {}; let mx = 0;
    A.forEach((r) => { if (r.KODE !== 'J' || r.BIDANG !== 'DISTRIBUSI' || (r.PS !== 'Permanen' && r.PS !== 'Sesaat')) return; const m = +r.BULAN_NO; if (!(m >= 1 && m <= 12)) return; mx = Math.max(mx, m);
      const o = v[r.UNIT] || (v[r.UNIT] = { P: 0, S: 0 }); o[r.PS === 'Permanen' ? 'P' : 'S'] += Number(r.JUMLAH) || 0; });
    return (kjC = { src: A, v, m: mx });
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

  // ---------- peta (Leaflet, gaya sama dengan peta Hirarki Aset Jaringan: peta dasar Esri/OSM, zoom, lapisan, layar penuh) ----------
  // Seluruh Sumkal = batas kab/kota diwarnai per UID; UID terpilih = warna kab/kota menurut jumlah posko.
  // Titik gardu digambar di satu canvas (ratusan ribu titik); arahkan kursor ke gardu untuk posko dalam jangkauan.
  const LCSS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
  const LJS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
  const BASE = {
    abu: { u: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', a: 'Tiles © Esri — Esri, DeLorme, NAVTEQ', max: 16 },
    topo: { u: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', a: 'Tiles © Esri — Esri, HERE, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors', max: 19 },
    citra: { u: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', a: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community', max: 19 },
    jalan: { u: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', a: '© OpenStreetMap contributors', max: 19 },
  };
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } } };
  let lfState = 0; // 0 belum, 1 memuat, 2 siap, 3 gagal
  const needLeaflet = () => {
    if (window.L && window.L.map) return true;
    if (lfState) return false; lfState = 1;
    if (!document.querySelector(`link[href="${LCSS}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LCSS; document.head.appendChild(l); }
    const done = (ok) => { lfState = ok ? 2 : 3; render(); };
    const ex = document.querySelector(`script[src="${LJS}"]`); // bisa sudah dimuat oleh peta Hirarki
    if (ex) { ex.addEventListener('load', () => done(true)); ex.addEventListener('error', () => done(false)); return false; }
    const s = document.createElement('script'); s.src = LJS; s.onload = () => done(true); s.onerror = () => done(false); document.head.appendChild(s); return false;
  };
  const MS = { base: store.get('pk-base', 'abu'), lay: { batas: true, gardu: true, posko: false, usulan: false, aset: true } };
  let map = null, baseL = null, RK = null, RO = null, gLayer = null, kabG = null, labG = null, ovL = null, kfL = null, psL = null, tbL = null; let asL = null;
  let kabFor = null, kabPoly = new Map(), viewKey = '', hovKab = null, hovU = '', hovMark = null, tipEl = null;
  const latlngs = (g) => g.map((poly) => poly.map((ring) => ring.map(([x, y]) => [y, x])));
  // proyeksi Web Mercator pada zoom 0 (piksel), dihitung sekali untuk semua gardu
  let PX = null;
  const gProj = () => { if (PX && PX.n === G.n) return PX; const x = new Float64Array(G.n), y = new Float64Array(G.n), r = Math.PI / 180;
    for (let k = 0; k < G.n; k++) { x[k] = 128 / Math.PI * (G.lon[k] * r + Math.PI); y[k] = 128 / Math.PI * (Math.PI - Math.log(Math.tan(Math.PI / 4 + G.lat[k] * r / 2))); } PX = { n: G.n, x, y }; return PX; };
  // titik gardu digambar di canvas (ratusan ribu titik); indeks layar untuk mendeteksi gardu di bawah kursor
  let scr = null;
  function drawGardu() {
    if (!gLayer || !gLayer._c || !cur) return; const m = map, cv = gLayer._c; const O = optim(cur.D);
    const sz = m.getSize(), tl = m.containerPointToLayerPoint([0, 0]); L.DomUtil.setPosition(cv, tl);
    const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(sz.x * dpr); cv.height = Math.round(sz.y * dpr); cv.style.width = sz.x + 'px'; cv.style.height = sz.y + 'px';
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const z = m.getZoom(), sc = 2 ** z, org = m.getPixelOrigin(), ox = -org.x - tl.x, oy = -org.y - tl.y; const P = gProj();
    const r = z < 6 ? 0.9 : z < 7.5 ? 1.2 : z < 9 ? 1.7 : z < 11 ? 2.3 : 3; const ui = cur.uid && selK < 0 ? UIDS.indexOf(cur.uid) : -1; const dark = MS.base === 'citra';
    const xs = new Float32Array(G.n).fill(-1e9), ys = new Float32Array(G.n); const grid = new Map();
    const draw = (cover) => { ctx.fillStyle = cover ? (dark ? 'rgba(170,210,255,.75)' : z < 7 ? 'rgba(20,50,95,.4)' : 'rgba(20,50,95,.6)') : 'rgba(232,121,26,.95)'; ctx.beginPath();
      for (let k = 0; k < G.n; k++) { if (ui >= 0 && G.uid[k] !== ui) continue; if ((O.np[k] >= 0) !== cover) continue; const x = P.x[k] * sc + ox, y = P.y[k] * sc + oy; if (x < -4 || y < -4 || x > sz.x + 4 || y > sz.y + 4) continue;
        xs[k] = x; ys[k] = y; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); const c = (x >> 3) * 4096 + (y >> 3); let a = grid.get(c); if (!a) grid.set(c, a = []); a.push(k); } ctx.fill(); };
    if (MS.lay.gardu) { draw(true); draw(false); scr = { xs, ys, grid }; } else scr = null;
  }
  const pickGardu = (x, y, rad) => { if (!scr) return -1; let b = -1, bd = rad * rad; const cx = x >> 3, cy = y >> 3;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) { const a = scr.grid.get(i * 4096 + j); if (a) for (const k of a) { const d = (scr.xs[k] - x) ** 2 + (scr.ys[k] - y) ** 2; if (d < bd) { bd = d; b = k; } } }
    return b; };
  function setBase() {
    if (!map) return; const b = BASE[MS.base] || BASE.abu;
    if (baseL) map.removeLayer(baseL);
    baseL = L.tileLayer(b.u, { attribution: b.a, maxZoom: 18, maxNativeZoom: b.max, crossOrigin: true }).addTo(map); baseL.bringToBack();
    $('pk-base').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.b === MS.base)));
    $('pk-body').classList.toggle('hxm-dark', MS.base === 'citra'); drawGardu();
  }
  function initMap() {
    if (map) return;
    map = L.map($('pk-map'), { zoomSnap: 0.25, zoomDelta: 0.5, zoomControl: false, minZoom: 4, maxZoom: 18 }).setView([-0.8, 107], 5);
    L.control.zoom({ position: 'topright', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    map.createPane('pkKab').style.zIndex = 410; map.createPane('pkG').style.zIndex = 440; map.createPane('pkO').style.zIndex = 460;
    map.getPane('pkG').style.pointerEvents = 'none';
    RK = L.canvas({ pane: 'pkKab', padding: 0.2, tolerance: 1 }); RO = L.svg({ pane: 'pkO' });
    const GL = L.Layer.extend({ onAdd(m) { this._c = L.DomUtil.create('canvas', 'pk-gcv leaflet-zoom-hide'); m.getPane('pkG').appendChild(this._c); m.on('moveend zoomend resize viewreset', drawGardu); drawGardu(); },
      onRemove(m) { this._c.remove(); this._c = null; m.off('moveend zoomend resize viewreset', drawGardu); scr = null; } });
    gLayer = new GL().addTo(map); ovL = L.layerGroup().addTo(map); kfL = L.layerGroup().addTo(map);
    setBase();
    if (($('pk-body').clientWidth || 0) < 1300) { $('pk-panel').classList.remove('open'); $('pk-panel-t').setAttribute('aria-expanded', 'false'); }
    tipEl = $('pk-tip');
    map.on('mousemove', onMove); map.on('mouseout', () => { tipEl.hidden = true; showG(-1); });
    map.on('movestart zoomstart', () => { tipEl.hidden = true; showG(-1); });
    map.on('mousemove', (e) => { $('pk-coord').textContent = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`; });
  }
  // kontrol peta
  $('pk-panel').addEventListener('change', (e) => { const t = e.target; if (t.name === 'pk-lay') { MS.lay[t.value] = t.checked; drawMap(true); } });
  $('pk-base').addEventListener('click', (e) => { const b = e.target.closest('button[data-b]'); if (!b) return; MS.base = b.dataset.b; store.set('pk-base', MS.base); setBase(); });
  $('pk-panel-t').addEventListener('click', () => { const p = $('pk-panel'); const open = p.classList.toggle('open'); $('pk-panel-t').setAttribute('aria-expanded', String(open)); });
  $('pk-full').addEventListener('click', () => { const b = $('pk-body'); if (document.fullscreenElement) document.exitFullscreen(); else if (b.requestFullscreen) b.requestFullscreen(); });
  document.addEventListener('fullscreenchange', () => { setTimeout(() => map && map.invalidateSize(), 120); });
  $('pk-home').addEventListener('click', () => { if (selK >= 0) { clearKab(cur.uid ? 'uid' : 'all'); return; } viewKey = ''; fitView(); });

  // gaya batas kab/kota menurut keadaan (Sumkal / UID terpilih / kab/kota disorot dari tabel / UID disorot)
  const COLH = (n) => (n === 0 ? '#E07A70' : n === 1 ? '#cfe8c9' : n <= 3 ? '#9fd19a' : n <= 9 ? '#5fae6a' : '#2f7d45');
  function kabStyle(k) {
    const uid = cur.uid, kf = selK >= 0 ? cur.D.kab[selK] : null; const line = MS.base === 'citra' ? '#ffffff' : '#ffffff';
    if (kf) return k === kf ? { color: '#1E3A5F', weight: 2.6, opacity: 1, fillColor: UCOL[k.uid], fillOpacity: 0.1 } : { color: '#6b7785', weight: 0.6, opacity: 0.6, fillColor: '#8a96a3', fillOpacity: 0.04 };
    if (uid) return k.uid === uid ? { color: line, weight: 0.8, opacity: 0.9, fillColor: COLH(k.posko.length), fillOpacity: 0.5 } : { color: '#8a96a3', weight: 0.4, opacity: 0.5, fillColor: '#8a96a3', fillOpacity: 0.05 };
    if (hovU) return k.uid === hovU ? { color: line, weight: 0.8, opacity: 0.95, fillColor: k.posko.length ? UCOL[k.uid] : '#D6453D', fillOpacity: k.posko.length ? 0.45 : 0.7 } : { color: line, weight: 0.4, opacity: 0.4, fillColor: UCOL[k.uid], fillOpacity: 0.08 };
    return { color: line, weight: 0.6, opacity: 0.8, fillColor: UCOL[k.uid], fillOpacity: 0.3 };
  }
  const restyle = () => { if (cur) kabPoly.forEach((pl, k) => pl.setStyle(kabStyle(k))); };
  const hoverU = (u) => { if (u === hovU) return; hovU = u; if (cur && !cur.uid && selK < 0) restyle(); };
  function kabLayers(D) {
    if (kabFor === D) return; kabFor = D; if (kabG) map.removeLayer(kabG); if (labG) map.removeLayer(labG); kabPoly = new Map();
    kabG = L.layerGroup(); D.kab.forEach((k) => {
      const pl = L.polygon(latlngs(k.g), { renderer: RK, smoothFactor: 0.8, ...kabStyle(k) })
        .on('mouseover', () => { hovKab = k; if (!cur.uid && selK < 0) hoverU(k.uid); })
        .on('mouseout', () => { if (hovKab === k) hovKab = null; })
        .on('click', () => { if (!cur.uid && selK < 0) { set({ pk_uid: k.uid }); return; } { const ki = cur.D.kab.indexOf(k); showList(true, false); focusKab(ki, true); const tr = $('pk-tbody').querySelector(`tr[data-ki="${ki}"]`), sc = tr && tr.closest('.pk-tblscroll'); if (sc) sc.scrollTop += tr.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 2; } }); // gulir di dalam tabel saja, halaman tidak ikut bergeser
      kabPoly.set(k, pl); pl.addTo(kabG); });
    labG = L.layerGroup(UIDS.map((u) => L.marker([ULAB[u][1], ULAB[u][0]], { pane: 'pkO', interactive: false, keyboard: false, icon: L.divIcon({ className: 'pk-ulab', html: `<span style="--uc:${UCOL[u]}">${esc(UNAME[u])}</span>`, iconSize: null }) })));
  }
  // gardu disorot: garis ke posko dalam jangkauan, titik posko; lingkaran radius hanya bila jarak masih garis lurus
  let hovG = -1;
  function showG(k) {
    if (k === hovG || !ovL) return; hovG = k; ovL.clearLayers(); if (k < 0 || !cur) return;
    const D = cur.D, O = optim(D); const g = [G.lat[k], G.lon[k]]; const x = gPosko(k, D, O);
    if (!x.jalan) L.circle(g, { renderer: RO, radius: rG(k) * 1000, interactive: false, color: '#14325F', weight: 1, dashArray: '4 3', fillColor: '#14325F', fillOpacity: 0.06 }).addTo(ovL);
    x.ids.forEach(([i]) => { const p = D.posko[i]; L.polyline([g, [p.lat, p.lon]], { renderer: RO, interactive: false, color: '#14325F', weight: 1.2, opacity: 0.7 }).addTo(ovL);
      L.circleMarker([p.lat, p.lon], { renderer: RO, interactive: false, radius: 5, color: '#14325F', weight: 1.3, fillColor: '#F2C230', fillOpacity: 1 }).addTo(ovL); });
    L.circleMarker(g, { renderer: RO, interactive: false, radius: 6, color: '#14325F', weight: 2, fill: false }).addTo(ovL);
  }
  function onMove(e) {
    if (!cur) return; const D = cur.D, O = optim(D); const p = e.containerPoint; let head = '', rows = [];
    const gk = hovMark ? -1 : pickGardu(p.x, p.y, 6);
    if (hovMark) { [head, rows] = hovMark; showG(-1); }
    else if (gk >= 0) { showG(gk); [head, rows] = gTip(gk, D, O); }
    else { showG(-1); if (hovKab && MS.lay.batas) { const t = kabTip(hovKab); head = t[0]; rows = t[1].map((r) => [r[1], r[2]]); } }
    if (!head) { tipEl.hidden = true; return; }
    tipEl.innerHTML = `<b>${esc(head)}</b>` + rows.map(([a, b]) => `<div><span>${esc(a)}</span>${esc(b)}</div>`).join('');
    const bx = $('pk-body'); tipEl.hidden = false; const tw = tipEl.offsetWidth, th = tipEl.offsetHeight; let x = p.x + 14, y = p.y + 14;
    if (x + tw > bx.clientWidth) x = p.x - tw - 14; if (y + th > bx.clientHeight) y = Math.max(0, p.y - th - 14);
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  const pTip = (p) => [['UID', UNAME[p.uid]], ['UP3 · ULP', `${p.up3 || '–'} · ${p.ulp || '–'}`], ['Yantek', p.yt ? f0.format(p.yt) + ' orang' : 'belum diisi'], ['Vendor pelaksana', p.vendor || 'belum diisi'], ['Kab/kota', p.kab ? short(p.kab.n) : 'di luar batas kab/kota'], ['Kecamatan', p.kec ? p.kec.n : '–'], ['Gardu dilayani', f0.format(optim(cur.D).load[p.i]) + ` gardu (≤ ${RL()} tempuh)`]].concat(p.prof ? [
    ['Laporan selesai', `${f1.format(p.prof[2])}% dari ${f0.format(p.prof[0])} laporan${p.prof[5] === 'up3' ? ' (rata-rata UP3)' : ' (ULP)'}`], ['Response time', `${f1.format(p.prof[4])} menit rata-rata`]] : [['Profil gangguan', 'tidak ada di rekap']]);
  const markTip = (m, head, rows) => m.on('mouseover', () => { hovMark = [head, rows]; }).on('mouseout', () => { hovMark = null; });
  function fitView() {
    if (!map || !cur) return; const { D, uid } = cur; const kf = selK >= 0 ? D.kab[selK] : null;
    const key = [uid, kf ? kf.id : ''].join('|'); if (key === viewKey) return; viewKey = key;
    let b = null; const add = (q2) => { if (!b) b = q2.slice(); else { b[0] = Math.min(b[0], q2[0]); b[1] = Math.min(b[1], q2[1]); b[2] = Math.max(b[2], q2[2]); b[3] = Math.max(b[3], q2[3]); } };
    (kf ? [kf] : uid ? D.kab.filter((k) => k.uid === uid) : D.kab).forEach((k) => add(k.bb));
    if (b) map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { padding: [24, 24], maxZoom: kf ? 13 : 11, animate: !kf });
  }
  function drawMap(layersOnly) {
    if (!cur) return;
    if (!needLeaflet()) { if (lfState === 3) $('pk-msg').textContent = 'Pustaka peta (Leaflet) tidak dapat dimuat. Periksa koneksi internet lalu muat ulang halaman.'; return; }
    fitCard(); initMap(); map.invalidateSize(); if (!map.getSize().x) { viewKey = ''; return; }
    const { D, uid } = cur; const O = optim(D); kabLayers(D);
    if (MS.lay.batas) { if (!map.hasLayer(kabG)) kabG.addTo(map); } else if (map.hasLayer(kabG)) map.removeLayer(kabG);
    const showLab = MS.lay.batas && !uid && selK < 0; if (showLab) { if (!map.hasLayer(labG)) labG.addTo(map); } else if (map.hasLayer(labG)) map.removeLayer(labG);
    if (MS.lay.gardu) { if (!map.hasLayer(gLayer)) gLayer.addTo(map); } else if (map.hasLayer(gLayer)) map.removeLayer(gLayer);
    restyle();
    // semua posko (lapisan opsional)
    if (psL) { map.removeLayer(psL); psL = null; }
    if (MS.lay.posko) { psL = L.layerGroup(); D.posko.forEach((p) => { if (uid && p.uid !== uid && selK < 0) return; markTip(L.circleMarker([p.lat, p.lon], { renderer: RO, radius: 4, color: '#14325F', weight: 1, fillColor: '#F2C230', fillOpacity: 1 }), p.nama, pTip(p)).addTo(psL); }); psL.addTo(map); }
    // usulan posko baru (lapisan opsional)
    if (tbL) { map.removeLayer(tbL); tbL = null; }
    if (MS.lay.usulan) { tbL = L.layerGroup(); O.tambah.forEach((t) => { if (uid && t.uid !== uid && selK < 0) return; markTip(L.circleMarker([t.lat, t.lon], { renderer: RO, radius: Math.min(11, 4 + Math.sqrt(t.gardu) / 3), color: '#fff', weight: 1.5, fillColor: '#7B3FC4', fillOpacity: 0.9 }), `Usulan posko baru #${t.no}`, [['UID', UNAME[t.uid]], ['Kab/kota', t.kab ? short(t.kab.n) : '–'], ['Menjangkau', f0.format(t.gardu) + ' gardu belum terjangkau'], ['Posko terdekat', t.p ? `${t.p.nama} (± ${f1.format(t.km)} km garis lurus)` : '–'], ['Diisi dari', t.from ? `relokasi ${t.from.nama}` : 'posko baru']]).addTo(tbL); }); tbL.addTo(map); }
    // GI dan pembangkit (koordinat sheet GI hirarki aset): biru = GI, oranye = pembangkit, abu-abu = tipe lain
    if (asL) { map.removeLayer(asL); asL = null; }
    if (MS.lay.aset) { asL = L.layerGroup(); asetAll().forEach((a) => { if (a.lat == null || (uid && a.uid !== uid && selK < 0)) return;
      const c = a.k === 'gi' ? '#1D4E89' : a.k === 'pb' ? '#D9480F' : '#868E96';
      markTip(L.circleMarker([a.lat, a.lon], { renderer: RO, radius: a.k === 'lain' ? 4 : 5.5, color: '#fff', weight: 1.5, fillColor: c, fillOpacity: 1 }), a.nama,
        [['Tipe aset', a.t], ['UID', UNAME[a.uid] || a.uid || '–'], ['UP3 · ULP', `${a.up3 || '–'} · ${a.ulp || '–'}`], ['Penambahan yantek', a.yt ? `+${a.yt} orang (yantek ${a.k === 'gi' ? 'GI' : 'pembangkit'})` : 'belum ada aturan'], ['Koordinat', `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)}`]]).addTo(asL); });
      asL.addTo(map); }
    // lokasi desa lisdes s.d. tahun proyeksi (pulse): hijau = dalam radius posko saat ini, merah = belum
    if (lsL) { map.removeLayer(lsL.layer); lsL.stop(); lsL = null; }
    if (OPT.Y > GP.y0) { const it = lisNow(D, O, OPT.Y).filter((x) => !(uid && x.uid !== uid && selK < 0));
      lsL = lisCluster(map, it, (x) => { const ok = x.d <= x.R; return ltip(`Desa ${x.desa} · lisdes ${x.a}`, [UNAME[x.uid] + ' · Kec. ' + x.kec + ', ' + x.kab, `${f0.format(x.gardu)} gardu baru · ${f0.format(x.plg)} calon pelanggan`, ok ? `dalam ${RL()} posko saat ini (± ${f1.format(x.d)} km, ${x.p ? x.p.nama : ''})` : `belum terjangkau posko saat ini (± ${f1.format(x.d)} km)`]); }); lsL.layer.addTo(map); }
    // kab/kota disorot dari tabel: posko di kab/kota itu dan sekitarnya, gardu dengan posko terbanyak
    kfL.clearLayers(); const kf = selK >= 0 ? D.kab[selK] : null;
    if (kf) {
      const w = kf.bb[2] - kf.bb[0], h = kf.bb[3] - kf.bb[1]; const lonA = kf.bb[0] - w * 0.6 - 0.3, lonB = kf.bb[2] + w * 0.6 + 0.3, latA = kf.bb[1] - h * 0.6 - 0.3, latB = kf.bb[3] + h * 0.6 + 0.3;
      D.posko.forEach((p) => { if (p.lon < lonA || p.lon > lonB || p.lat < latA || p.lat > latB) return; const inn = p.kab === kf;
        markTip(L.circleMarker([p.lat, p.lon], { renderer: RO, radius: inn ? 6 : 4.5, color: inn ? '#1E3A5F' : '#8A97A8', weight: inn ? 1.6 : 1.3, fillColor: inn ? '#F5C518' : '#fff', fillOpacity: 1 }), p.nama, pTip(p)).addTo(kfL); });
      const o = tblSt && tblSt[selK]; if (o && o.best >= 0) L.circleMarker([G.lat[o.best], G.lon[o.best]], { renderer: RO, interactive: false, radius: 10, color: '#C81E1E', weight: 2.6, fill: false }).addTo(kfL);
    }
    if (!layersOnly) { fitView(); drawGardu(); }
    else drawGardu();
    drawMapHead(); hovG = -2; showG(-1);
    // legenda (di panel lapisan) dan catatan
    const sw = (c, t, cls) => `<span class="hxm-lg"><i class="${cls || ''}" style="background:${c}"></i>${t}</span>`;
    let lg = '';
    if (MS.lay.batas) lg += kf ? sw(UCOL[kf.uid], 'Kab/kota disorot', 'pk-lg-a') : uid ? '<b class="pk-lgh">Posko per kab/kota</b>' + LEG.map(([n, l]) => sw(COLH(n), l, 'pk-lg-a')).join('') : UIDS.map((u) => sw(UCOL[u], UNAME[u], 'pk-lg-a')).join('') + sw('#D6453D', 'Kab/kota tanpa posko (saat UID disorot)', 'pk-lg-a');
    if (MS.lay.gardu) lg += sw('rgba(20,50,95,.7)', `Gardu dengan posko ≤ ${RL()} tempuh`, 'dot pk-lg-d') + sw('#E8791A', 'Gardu belum terjangkau posko', 'dot pk-lg-d');
    lg += sw('#F2C230', kf ? 'Posko di kab/kota ini (putih: sekitar)' : MS.lay.posko ? 'Posko yantek' : 'Posko (saat gardu disorot)', 'dot');
    if (kf && tblSt && tblSt[selK] && tblSt[selK].best >= 0) lg += sw('transparent', 'Gardu dengan posko terbanyak', 'dot pk-lg-best');
    if (MS.lay.usulan) lg += sw('#7B3FC4', `Usulan posko baru (${RL()})`, 'dot');
    if (MS.lay.aset) lg += sw('#1D4E89', 'GI (GI, GI 150 kV, GITET 275 kV, GIS)', 'dot') + sw('#D9480F', 'Pembangkit (PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH)', 'dot') + sw('#868E96', 'Tipe aset lain', 'dot');
    if (OPT.Y > GP.y0) lg += `<b class="pk-lgh">Desa lisdes s.d. ${OPT.Y}</b>` + sw('#2F9E5B', `Dalam ${RL()} posko saat ini`, 'dot') + sw('#D0453A', 'Belum terjangkau posko (berdenyut)', 'dot pk-lg-pulse') + '<span class="hxm-lg"><i class="pk-lg-clu"></i>Kelompok desa: angka = gardu lisdes, cincin = porsi hijau/merah; klik untuk memperbesar</span>';
    $('pk-legend').innerHTML = lg;
    $('pk-note').textContent = `Titik = ${f0.format(G.n)} gardu distribusi (Database Aset, ALL DATA ASET JARINGAN sheet Gardu). Arahkan kursor ke gardu untuk menampilkan posko dalam ${RL()} dan jumlahnya; jarak = jarak tempuh lewat jalan, sungai, dan penyeberangan (OpenStreetMap); ` + (uid ? 'arahkan ke kab/kota untuk jumlah posko atau posko terdekat; klik kab/kota untuk memperbesar ke kab/kota itu, lalu kembali lewat tombol di atas peta, tombol beranda, atau Esc.' : 'klik wilayah UID untuk memperbesar.') + ' Peta dasar, lapisan posko dan usulan posko baru bisa diatur di tombol Lapisan.' + (D.tanpaKab.length ? ` ${D.tanpaKab.length} titik posko berada di luar batas kab/kota Sumkal dan tidak dihitung.` : '');
  }

  // posko untuk gardu k: jarak tempuh (jalan + sungai + kapal); garis lurus bila data jarak tempuh tidak ada
  function gPosko(k, D, O) {
    const t = jTop(k);
    if (t) { const ids = t.filter(([, d]) => d <= rG(k)); return { jalan: true, ids, n: ids.length < t.length || t.length < jalan().K ? ids.length : Math.max(O.pc[k], ids.length), near: t[0] || null, air: !!(O.viaAir[k] & 1), jauh: !!(O.viaAir[k] & 2) }; }
    const ids = []; within(O.pg, O.pLat, O.pLon, G.lat[k], G.lon[k], rG(k), (i, d) => ids.push([i, d])); ids.sort((a, b) => a[1] - b[1]);
    let near = null; if (!ids.length) { let bd = Infinity, bp = -1; D.posko.forEach((p, i) => { const d = hv(G.lat[k], G.lon[k], p.lat, p.lon); if (d < bd) { bd = d; bp = i; } }); if (bp >= 0) near = [bp, bd]; }
    return { jalan: false, ids, n: ids.length, near };
  }
  function gTip(k, D, O) {
    const gi = gInfo(k), x = gPosko(k, D, O); const u = x.jalan ? ' km tempuh' : ' km';
    const rows = [['Kode', gi.kode || '–'], ['Penyulang', gi.peny || '–'], ['UID', UNAME[UIDS[G.uid[k]]]], [`Posko ≤ ${rG(k)}${u}`, x.n ? f0.format(x.n) + ' posko' : 'belum terjangkau posko']];
    const fmt = ([i, d]) => `${D.posko[i].nama} (${f1.format(d)}${u}${x.jalan ? ', ± ' + menit(d) + ' menit' : ''})`;
    if (x.ids.length) rows.push(['Posko', x.ids.slice(0, 5).map(fmt).join(', ') + (x.n > 5 ? `, +${x.n - 5} lainnya` : '')]);
    else if (x.near) rows.push(['Posko terdekat', fmt(x.near)]);
    else if (x.jalan) rows.push(['Posko terdekat', 'lebih dari 50 km tempuh']);
    if (x.jalan && x.near) rows.push(['Jarak', x.air ? 'jalan + perahu/kapal (rute tercepat melewati sungai atau penyeberangan)' : 'lewat jalan']);
    if (x.jauh) rows.push(['Catatan', 'gardu lebih dari 2 km dari jalan di OpenStreetMap']);
    return [gi.nama || gi.kode || 'Gardu', rows, x];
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
  // tabel kab/kota mengikuti UID terpilih (klik), bukan kursor: tanpa UID terpilih tabel berisi seluruh Sumkal
  let hovTU = '';
  const setTableUid = (u) => { if (!u || u === hovTU || (cur && cur.uid)) return; hovTU = u; drawTable(); };
  $('pk-tbl-all').addEventListener('click', () => { hovTU = ''; drawTable(); });
  function drawTable() {
    if (!cur) return; const { D } = cur; const tu = cur.uid || hovTU; const O = optim(D); const KG = gardKab(D);
    const idx = new Map(D.kab.map((k, i) => [k, i]));
    const st = D.kab.map(() => ({ n: 0, cov: 0, unc: 0, best: -1 }));
    for (let j = 0; j < G.n; j++) { const ki = KG[j]; if (ki < 0) continue; const o = st[ki]; o.n++; if (O.np[j] >= 0) o.cov++; else o.unc++; if (O.pc[j] && (o.best < 0 || O.pc[j] > O.pc[o.best] || (O.pc[j] === O.pc[o.best] && O.nd[j] < O.nd[o.best]))) o.best = j; }
    let K = D.kab.filter((k) => !tu || k.uid === tu);
    if (q) K = K.filter((k) => (short(k.n) + ' ' + k.n + ' ' + UNAME[k.uid]).toUpperCase().includes(q));
    K.sort((a, b) => st[idx.get(b)].unc - st[idx.get(a)].unc || st[idx.get(b)].n - st[idx.get(a)].n);
    $('pk-tbl-h').textContent = 'Kabupaten/kota' + (tu ? ' · ' + UNAME[tu] : ' · Sumkal');
    $('pk-tbl-all').hidden = !hovTU || !!cur.uid;
    $('pk-count').textContent = `${f0.format(K.length)} kab/kota · urut dari gardu tanpa posko terbanyak` + (cur.uid ? '' : '; klik wilayah di peta atau nama UID di tabel atas untuk memilih UID');
    $('pk-tbody').innerHTML = K.map((k) => { const o = st[idx.get(k)]; const n = k.posko.length; const bg = o.best >= 0 ? gInfo(o.best) : null;
      // tabel ringkas di samping peta: nama kab/kota (+ UID bila seluruh Sumkal) dan gardu dengan posko terbanyak sebagai baris kedua
      return `<tr class="${o.unc ? 'nol' : ''}" data-ki="${idx.get(k)}"><td><b>${esc(short(k.n))}</b>${tu ? '' : ` <span class="pk-muted">· ${esc(UNAME[k.uid])}</span>`}
        <small class="pk-best" title="${bg ? esc(`Gardu dengan posko terbanyak: ${bg.nama || bg.kode} · ${bg.peny} · ${O.pc[o.best]} posko`) : ''}">${bg ? `Terbanyak <b>${f0.format(O.pc[o.best])} posko</b>: ${esc(bg.nama || bg.kode)} · ${esc(bg.peny)}` : 'Belum ada gardu dengan posko'}</small></td>
        <td class="num">${n ? f0.format(n) : '<span class="pk-zero">0</span>'}</td>
        <td class="num"><b>${f0.format(o.cov)}</b>${o.n ? `<small class="pk-muted" title="${f0.format(o.cov)} dari ${f0.format(o.n)} gardu">${f1.format(o.cov / o.n * 100)}%</small>` : ''}</td>
        <td class="num">${o.unc ? `<b class="pk-zero">${f0.format(o.unc)}</b>` : '–'}</td></tr>`; }).join('') || '<tr><td colspan="4" class="pk-muted">Tidak ada kab/kota yang cocok.</td></tr>';
    tblSt = st; markRow(); drawMapHead();
  }
  // kab/kota disorot di tabel -> peta utama memperbesar ke kab/kota itu (klik baris = kunci, tetap saat kursor keluar tabel)
  let tblSt = null, selK = -1, kfPin = false, kfT;
  const markRow = () => { $('pk-tbody').querySelectorAll('tr.sel').forEach((r) => r.classList.remove('sel')); const tr = selK >= 0 && $('pk-tbody').querySelector(`tr[data-ki="${selK}"]`); if (tr) tr.classList.add('sel'); };
  const focusKab = (ki, pin) => { if (pin !== undefined) kfPin = pin; if (ki === selK) { markRow(); drawMapHead(); return; } clearTimeout(kfT); selK = ki; markRow(); kfT = setTimeout(() => drawMap(), 70); };
  $('pk-tbody').addEventListener('mouseover', (e) => { const tr = e.target.closest('tr[data-ki]'); if (tr && !kfPin) focusKab(+tr.dataset.ki); });
  $('pk-tbody').addEventListener('mouseleave', () => { if (!kfPin && selK >= 0) { clearTimeout(kfT); kfT = setTimeout(() => { if (!kfPin) { selK = -1; markRow(); drawMap(); } }, 350); } });
  $('pk-tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-ki]'); if (!tr) return; focusKab(+tr.dataset.ki, true); const r = $('pk-body').getBoundingClientRect(); if (r.bottom < 80 || r.top > innerHeight - 80) $('pk-body').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  function drawMapHead() { const el = $('pk-kfbar'); if (!el) return; const k = selK >= 0 && cur ? cur.D.kab[selK] : null; el.hidden = !k; if (!k) return; const o = tblSt && tblSt[selK];
    el.innerHTML = `<b>${esc(short(k.n))}</b> · ${esc(UNAME[k.uid])}` + (o ? ` · ${f0.format(k.posko.length)} posko · ${f0.format(o.cov)} gardu dengan posko · <span class="pk-zero">${f0.format(o.unc)}</span> gardu tanpa posko` : '') + `<div class="pk-kfnav"><button type="button" class="pk-kfb" data-kb="uid">← Peta ${esc(cur.uid ? UNAME[cur.uid] : 'UID ' + UNAME[k.uid])}</button><button type="button" class="pk-kfb" data-kb="all">Peta Sumatera & Kalimantan</button></div>`; }
  // keluar dari kab/kota yang disorot: kembali ke peta UID atau seluruh Sumkal (juga tombol beranda dan Esc)
  function clearKab(to) {
    const k = selK >= 0 && cur ? cur.D.kab[selK] : null; kfPin = false; selK = -1; markRow(); clearTimeout(kfT); viewKey = '';
    if (to === 'all') { if (cur.uid) set({ pk_uid: null }); else drawMap(); }
    else if (to === 'uid' && k && cur.uid !== k.uid) set({ pk_uid: k.uid }); else drawMap();
  }
  $('pk-kfbar').addEventListener('click', (e) => { const b = e.target.closest('[data-kb]'); if (b) clearKab(b.dataset.kb); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selK >= 0 && !$('posko').hidden) clearKab(cur.uid ? 'uid' : 'all'); });

  // ---------- optimasi posko ----------
  let optTab = 'tambah', oq = '', optU = ''; // optU: UID yang dipilih di tabel per UID (menyaring peta dan tabel detail)
  const OPOP = Object.assign({"tambah": "Usulan penambahan: lokasi posko baru yang paling menurunkan Response Time Yantek, yaitu yang menjangkau gardu belum terjangkau dengan bobot kali gangguan × pelanggan terbesar (minimal 10 gardu). Lokasi yang diisi posko relokasi tidak termasuk di sini.", "hapus": "Perlu relokasi (tidak ada gardu terdekat): posko yang tidak menjadi posko terdekat bagi gardu mana pun. Dipindah sekali ke lokasi terdekat di UID yang sama yang menjangkau gardu belum terjangkau (termasuk gardu lisdes). Posko yang nanti dibutuhkan gardu lisdes sampai 2029 dipertahankan.", "relok": "Perlu relokasi (terdapat posko berdekatan): dari dua posko yang berdekatan, posko dengan gardu lebih sedikit. Dipindah sekali ke lokasi terdekat di UID yang sama yang menjangkau gardu belum terjangkau (termasuk gardu lisdes). Bila kepindahannya membuat gardu lisdes sampai 2029 tidak terjangkau, atau Response Time posko penampung memburuk (gardu terjauh × 2 ÷ kecepatan kelas jalan), posko dipertahankan."}, {
    jangkau: 'Gardu terjangkau posko sesudah optimasi: gardu yang sekarang terjangkau ditambah gardu yang dijangkau lokasi usulan posko baru dan lokasi tambahan tujuan relokasi. Persentase = penambahan dibanding kondisi sebelum.',
    posko: 'Total posko yantek sesudah optimasi: posko sekarang ditambah lokasi usulan yang tidak diisi relokasi (posko baru). Posko yang direlokasi tidak menambah jumlah.',
    yantek: 'Penambahan personel yantek: jumlah kebutuhan personel di setiap lokasi usulan posko baru (rasio per posko UID × gardu yang dijangkau, minimal 1 orang), dinaikkan bila perlu agar rasio per posko sesudah optimasi sama dengan atau lebih baik dari kondisi sebelum. Posko yang direlokasi membawa personelnya sendiri.',
    rasio: 'Rasio per posko = personel yantek / gardu yang dilayani. Sesudah optimasi dihitung dengan penambahan personel; persentase = perbaikan dibanding kondisi sebelum.',
    asetyt: 'Penambahan personil yantek GI & pembangkit: 4 orang per GI (GI, GI 150 kV, GITET 275 kV, GIS) dan 8 orang per pembangkit (PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH), dari sheet GI data aset jaringan. Rincian per UID ada di tabel Rekap penambahan yantek GI dan pembangkit di bawah Detail posko.',
    kab: 'Kab/kota tanpa posko sesudah optimasi: dihitung dari posko sekarang dikurangi posko yang pindah keluar, ditambah posko baru dan posko relokasi yang masuk ke kab/kota itu.',
    rt: 'Response Time Yantek: sebelum = response time rekap ULP (Excel, rata-rata tertimbang jumlah laporan). Sesudah = rata-rata response time after per ULP: rekap ULP + perubahan waktu tempuh model rata-rata gardu ULP itu, hanya untuk ULP yang dioptimasi (ULP tanpa relokasi atau posko baru tetap sama dengan before) (sekali jalan ke posko terdekat ÷ kecepatan kelas jalan: kota padat 20, lintas antar kota 50, perbukitan 30, jalan rusak/desa 15 km/jam; gardu belum terjangkau ikut dihitung, jarak dibatasi 50 km). Waktu non-perjalanan dianggap tetap.',
    lisdes: 'Usulan posko lisdes: rencana listrik desa (sheet GAB) sampai tahun proyeksi. Desa lisdes yang lebih dari radius posko dari posko hasil optimasi dikelompokkan; lokasi dengan bobot kali gangguan × pelanggan terbesar (minimal 10 gardu lisdes) menjadi usulan posko di tahun operasi desanya. Jarak = garis lurus × faktor jalan UID + 2/3 radius desa.',
    desa: 'Desa lisdes: desa GRID dengan gardu baru dari rencana listrik desa sampai tahun proyeksi, dengan status terjangkau posko (≤ radius) sesudah optimasi dan usulan posko lisdes. Pelanggan lisdes tumbuh 0,35 × laju pelanggan UID.' });
  // ---------- peta optimasi: usulan penambahan = titik oranye; relokasi = animasi pindah dari lokasi lama ke lokasi usulan ----------
  let lsL = null, oLis = null, oDesa = [], oLP = [], oItems = [], omap = null, oBase = null, oLayer = null, oMoves = [], oAnim = 0, oKey = '', oMarks = [];
  function drawOptMap() {
    if (!window.L || !window.L.map || $('pk-opt-wrap').hidden) return;
    if (!omap) {
      omap = L.map($('pk-opt-map'), { zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 4, maxZoom: 16 }).setView([-0.8, 107], 5);
      L.control.scale({ position: 'bottomleft', imperial: false }).addTo(omap);
      omap.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      oLayer = L.layerGroup().addTo(omap);
    }
    const b0 = BASE[MS.base] || BASE.abu; if (!oBase || oBase._pkB !== MS.base) { if (oBase) omap.removeLayer(oBase); oBase = L.tileLayer(b0.u, { attribution: b0.a, maxZoom: 18, maxNativeZoom: b0.max, crossOrigin: true }).addTo(omap); oBase._pkB = MS.base; }
    omap.invalidateSize(); oLayer.clearLayers(); oMoves = []; oMarks = []; if (oLis) { oLis.stop(); oLis = null; }
    const pts = []; const tip = (h, rows) => `<b>${esc(h)}</b>` + rows.filter(Boolean).map((r) => `<br>${esc(r)}`).join('');
    if (optTab === 'lisdes' || optTab === 'desa') {
      // desa lisdes: hijau = terjangkau, merah = belum terjangkau; usulan posko lisdes = kotak ungu
      const dl = optTab === 'desa' ? oItems : oDesa; if (optTab === 'desa') dl.forEach((x) => pts.push([x.lat, x.lon]));
      oLis = lisCluster(omap, dl, (x) => { const ok = x.d <= x.R; return tip(`Desa ${x.desa} (${x.a})`, [UNAME[x.uid] + ' · Kec. ' + x.kec + ', ' + x.kab, `${f0.format(x.gardu)} gardu · ${f0.format(Math.round(x.plgT || x.plg))} pelanggan`, ok ? `terjangkau ${f1.format(x.d)} km` : `belum terjangkau (${f1.format(x.d)} km)`]); }); oLis.layer.addTo(oLayer);
      (optTab === 'lisdes' ? oItems : oLP).forEach((x) => { const a = [x.lat, x.lon]; if (optTab === 'lisdes') pts.push(a);
        const mk = L.marker(a, { icon: L.divIcon({ className: 'pk-lisp', html: '<i></i>', iconSize: [14, 14] }), keyboard: false, zIndexOffset: 400 })
          .bindTooltip(tip(`Usulan posko lisdes ${x.y}`, [`Desa ${x.desa}, Kec. ${x.kec}`, UNAME[x.uid] + ' · ' + x.kab, `menjangkau ${f0.format(x.nDesa)} desa · ${f0.format(x.gardu)} gardu lisdes`]), { direction: 'top', offset: [0, -8] }).addTo(oLayer);
        if (optTab === 'lisdes') oMarks.push(mk); });
    } else if (optTab === 'tambah') {
      oItems.forEach((t) => { const a = [t.lat, t.lon]; pts.push(a);
        const mk = L.circleMarker(a, { radius: 6, color: '#fff', weight: 1.5, fillColor: '#E8791A', fillOpacity: 1 })
          .bindTooltip(tip(`Usulan posko baru #${t.no}`, [UNAME[t.uid] + (t.kab ? ' · ' + short(t.kab.n) : ''), `menjangkau ${f0.format(t.gardu)} gardu belum terjangkau`, t.from ? `diisi relokasi ${t.from.nama}` : 'posko baru']), { direction: 'top', offset: [0, -8] }).addTo(oLayer);
        oMarks.push(mk); });
    } else {
      oItems.forEach((x) => { const a = [x.p.lat, x.p.lon]; pts.push(a);
        if (x.to) {
          const b = [x.to.t.lat, x.to.t.lon]; pts.push(b);
          L.polyline([a, b], { className: 'pk-mvline', color: '#7B3FC4', weight: 2, opacity: 0.85, dashArray: '6 6', interactive: false }).addTo(oLayer);
          L.marker(b, { icon: L.divIcon({ className: 'pk-mvdest', html: '<i></i>', iconSize: [16, 16] }), keyboard: false })
            .bindTooltip(tip(x.to.t.kind === 'usulan' ? 'Tujuan relokasi: lokasi baru' : 'Tujuan relokasi: lokasi tambahan', [x.to.t.kab ? short(x.to.t.kab.n) : '', `menjangkau ${f0.format(x.to.t.gardu)} gardu`, `${f1.format(x.to.km)} km dari ${x.p.nama}`]), { direction: 'top', offset: [0, -6] }).addTo(oLayer);
        }
        const o = L.circleMarker(a, { radius: 5, color: '#14325F', weight: 1.5, fillColor: x.to ? '#fff' : '#9aa5b1', fillOpacity: 1 })
          .bindTooltip(tip(x.p.nama, [UNAME[x.p.uid] + (x.p.kab ? ' · ' + short(x.p.kab.n) : ''), x.q ? `berdekatan dengan ${x.q.nama} (${f1.format(x.km)} km)` : 'tidak ada gardu terdekat', x.to ? `tujuan: ${x.to.t.kind === 'usulan' ? 'lokasi baru' : 'lokasi tambahan'} (${f1.format(x.to.km)} km)` : 'tidak ada lokasi tujuan']), { direction: 'top', offset: [0, -4] }).addTo(oLayer);
        oMarks.push(o);
        if (x.to) { const mv = L.marker(a, { icon: L.divIcon({ className: 'pk-mvdot', html: '<i></i>', iconSize: [14, 14] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(oLayer); oMoves.push({ mv, a, b: [x.to.t.lat, x.to.t.lon] }); }
      });
    }
    const key = [optTab, cur.uid, optU, oq, rKey(), OPT.TH, OPT.Y].join('|');
    if (key !== oKey) { oKey = key; if (pts.length) omap.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 10 }); }
    $('pk-opt-leg').innerHTML = optTab === 'lisdes' || optTab === 'desa'
      ? '<span><i class="lg-lisp"></i>Usulan posko lisdes</span><span><i class="lg-dok"></i>Desa lisdes terjangkau</span><span><i class="lg-dno"></i>Desa lisdes belum terjangkau</span><span><i class="lg-clu"></i>Kelompok desa (angka = gardu)</span>'
      : optTab === 'tambah'
      ? '<span><i class="lg-blink"></i>Usulan lokasi posko baru</span>'
      : '<span><i class="lg-from"></i>Lokasi posko saat ini</span><span><i class="lg-mv"></i>Arah relokasi (bergerak)</span><span><i class="lg-to"></i>Lokasi tujuan</span>';
    if (oMoves.length && !oAnim) oAnim = requestAnimationFrame(animOpt);
  }
  function animOpt(ts) {
    if (!oMoves.length || $('pk-opt-wrap').hidden || $('posko').hidden) { oAnim = 0; return; }
    const T = 2400, P = 700, ph = (ts % (T + P)) / T, f = Math.min(1, ph), e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
    oMoves.forEach(({ mv, a, b }) => mv.setLatLng([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]));
    oAnim = requestAnimationFrame(animOpt);
  }
  $('pk-opt-uid').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-ou]'); if (!tr) return; const u = tr.dataset.ou; optU = optU === u ? '' : u; oKey = ''; drawOpt(); });
  // ---------- flowchart skema optimasi (angka mengikuti cakupan dan pilihan radius saat ini) ----------
  function drawFlow() {
    // simbol flowchart standar: terminal (mulai/selesai), jajar genjang (input/output), persegi panjang (proses), belah ketupat (keputusan ya/tidak)
    const { D, uid } = cur; const O = optim(D); const sc = optU || uid; const SO = optSummary(D, O, sc);
    const inU = (u) => !sc || u === sc; const nH = O.hapus.filter((h) => inU(h.p.uid)).length, nR = O.relok.filter((r) => inU(r.p.uid)).length;
    const Tall = O.tambah.filter((t) => inU(t.uid)); const toU = [...O.hapus, ...O.relok].filter((x) => inU(x.p.uid) && x.to && x.to.t.kind !== 'usulan').length;
    const nTetap = SO.nP - nH - nR; const nTL = (O.tetap || []).filter((x) => inU(x.p.uid)).length;
    const N = (v) => f0.format(v), P = (a2, b2) => f1.format(b2 ? a2 / b2 * 100 : 0) + '%';
    const L = 165, M = 490, Rc = 815, W = 980; const S = {}; const shapes = [], arrows = [];
    const add = (id, kind, cx, y, w, h, title, rows = [], cls = '') => { S[id] = { id, kind, cx, y, w, h, title: [].concat(title), rows, cls, l: cx - w / 2, r: cx + w / 2, b: y + h, m: y + h / 2 }; shapes.push(S[id]); };
    const go = (pts, lab, lp, nh) => arrows.push({ pts, lab, lp, nh });
    add('start', 'term', M, 10, 170, 42, 'Mulai');
    const BB = window.__D.posko_beban; const nGIin = BB && BB.gi ? BB.gi.filter((x) => !sc || x[3] === sc).length : 0;
    add('in', 'io', M, 80, 640, 66, 'Input data', [`${N(SO.nG)} gardu distribusi · ${N(SO.nP)} posko (${N(SO.Y)} personel yantek)` + (nGIin ? ` · ${N(nGIin)} GI dan pembangkit` : ''), 'peta jalan, sungai, dan penyeberangan (OpenStreetMap)']);
    // tahap 1-3 digambar sebagai sub-flowchart di dalam kotak grup bernomor (garis putus-putus)
    const NW = new Set(); const nw = (id, ...r) => { add(id, ...r); NW.add(id); };
    const gg = gardu(), Jl = jalan(), fs = new Set(), nk = [0, 0, 0, 0], KPI = { 15: 0, 20: 1, 30: 2, 40: 3 }; let nNo = 0; const RX = rMax();
    for (let k = 0; k < gg.n; k++) { const u = UIDS[gg.uid[k]]; if (!inU(u)) continue; fs.add(Math.floor(gg.ref[k] / 65536));
      const jg = Jl && Jl.g[u]; const kp = jg && jg.r && gg.li[k] < jg.n ? jg.r[gg.li[k]] : densKp(gg.lat[k], gg.lon[k]); nk[KPI[kp] ?? 1]++; if (jg && gg.li[k] < jg.n) { const o = gg.li[k] * Jl.K; if (jg.p[o] < 0 || jg.d[o] / 10 > RX) nNo++; } }
    const KJ = kodeJ(), KG = window.__D.posko_kodeg || null; let tJ = 0, tG = 0;
    UIDS.forEach((u) => { if (!inU(u)) return; const j = (KJ && KJ.v[u]) || { P: 0, S: 0 }; tJ += j.P + j.S; tG += (KG && KG.uid[u]) || 0; });
    const PP = D.posko.filter((p) => inU(p.uid)); let nDk = 0; PP.forEach((p) => { if (PP.some((q) => q !== p && q.uid === p.uid && hv(p.lat, p.lon, q.lat, q.lon) < OPT.TH)) nDk++; });
    const gm0 = rtSum(D, O, sc, GP.y0).gm0; const rr = (km) => `radius ${OPT.S ? km : OPT.R} km`;
    nw('G1', 'grp', M, 176, 990, 302, '1 · Identifikasi gardu');
    nw('ga', 'proc', 165, 202, 270, 78, 'Data gardu', [`${N(SO.nG)} gardu · ${N(fs.size)} penyulang`, 'koordinat, UID, ULP, penyulang']);
    nw('gb', 'proc', M, 202, 290, 78, 'Hitung bobot gangguan gardu', ['permanen 100% · sesaat 15% · + kode G', 'dikalikan jumlah pelanggan gardu', `${N(tJ)} kode J · ${N(tG)} kode G`]);
    nw('gc', 'proc', Rc, 202, 270, 78, 'Hitung kepadatan gardu', ['jumlah gardu dalam radius 10 km']);
    nw('dA', 'dec', 130, 300, 210, 84, ['Kepadatan', '≥ 600 gardu?']); nw('dB', 'dec', 400, 300, 210, 84, ['Kepadatan', '≥ 150 gardu?']); nw('dC', 'dec', 670, 300, 210, 84, ['Kepadatan', '≥ 30 gardu?']);
    nw('c0', 'proc', 130, 406, 190, 64, 'Padat', [`${N(nk[0])} gardu`, rr(15)]); nw('c1', 'proc', 400, 406, 190, 64, 'Sedang', [`${N(nk[1])} gardu`, rr(20)]);
    nw('c2', 'proc', 670, 406, 190, 64, 'Jarang', [`${N(nk[2])} gardu`, rr(30)]); nw('c3', 'proc', 880, 406, 190, 64, 'Sangat jarang', [`${N(nk[3])} gardu`, rr(40)]);
    nw('G2', 'grp', M, 506, 990, 112, '2 · Identifikasi posko');
    nw('pA', 'proc', 165, 536, 270, 62, 'Data posko', [`${N(SO.nP)} posko · ${N(SO.Y)} personel`, `rata-rata ${f1.format(SO.nP ? SO.Y / SO.nP : 0)} personel per posko`]);
    nw('pB', 'proc', M, 536, 270, 62, 'Hitung WO/posko/shift', ['(kode J + kode G) ÷ 365 ÷ 3 shift ÷ posko', `= ${f1.format(SO.nP ? (tJ + tG) / 365 / 3 / SO.nP : 0)} WO`]);
    nw('pC', 'proc', Rc, 536, 270, 62, 'Cek posko berdekatan', [`UID sama, garis lurus < ${OPT.TH} km`, `${N(nDk)} posko`]);
    nw('G3', 'grp', M, 640, 990, 326, '3 · Perhitungan jarak tempuh');
    nw('ta', 'proc', 165, 670, 270, 62, 'Hubungkan ke titik jalan', ['semua gardu dan posko → jalan terdekat', 'jalan, sungai, penyeberangan (OSM)']);
    nw('dR', 'dec', M, 659, 250, 84, [`Ada posko ≤ ${RX} km setara`, '(radius maksimum)?']);
    nw('tc', 'proc', Rc, 670, 270, 62, 'Di luar radius maksimum', [`${N(nNo)} gardu`, `tidak ada posko ≤ ${RX} km setara (${f0.format(RX * 1.5)} menit)`], 'warn');
    nw('tb', 'proc', M, 770, 300, 94, 'Cari rute tercepat', ['jalan · perahu sungai · penyeberangan', 't = Σ (ruas ÷ v kelas ruas) × 60', 'v: kota 20 · antar kota 50', 'perbukitan 30 · desa 15 km/jam']);
    nw('td', 'proc', M, 890, 340, 62, 'Jarak tempuh gardu → posko terdekat', ['UID sama · km setara = t × 40 km/jam', `rata-rata waktu tempuh saat ini ${f1.format(gm0)} menit`], 'ok');
    add('q1', 'dec', M, 258, 250, 92, ['Jarak tempuh', OPT.S ? '≤ radius kepadatan?' : `≤ ${OPT.R} km?`]);
    add('g1', 'proc', L, 380, 280, 54, 'Gardu terjangkau', [`${N(SO.nJ)} gardu (${P(SO.nJ, SO.nG)}) · cek tiap posko`], 'ok');
    add('g2', 'proc', Rc, 380, 280, 54, 'Gardu belum terjangkau', [`${N(SO.nG - SO.nJ)} gardu`], 'warn');
    add('q2', 'dec', L, 466, 250, 92, ['Posko melayani', '≥ 1 gardu?']);
    add('k1', 'proc', Rc, 476, 280, 88, 'Kelompokkan gardu belum terjangkau', ['pilih lokasi dengan bobot gangguan', '(kode J dan G), ≥ 10 gardu per lokasi', `→ ${N(Tall.length)} lokasi usulan`]);
    add('q3', 'dec', L, 590, 250, 92, ['Ada posko lain di UID', `sama < ${OPT.TH} km?`]);
    add('rl', 'proc', M, 488, 260, 168, 'Posko perlu relokasi', [`tidak melayani gardu: ${N(nH)}`, `berdekatan: ${N(nR)}`, '(yang gardunya lebih sedikit)'], 'bad');
    add('tp', 'proc', L, 706, 280, 70, 'Posko tetap di lokasi', [`${N(nTetap)} posko`, `termasuk ${N(nTL)} dipertahankan untuk lisdes`]);
    add('pi', 'proc', M, 684, 320, 102, 'Tempatkan posko relokasi', ['ke kelompok gardu belum terjangkau:', 'lokasi usulan terdekat dalam 1 UID', 'tidak ada posko berdekatan', `${N(SO.filled)} posko ditempatkan`]);
    add('q5', 'dec', M, 812, 300, 96, ['Masih ada posko relokasi', 'belum dapat kelompok gardu?']);
    add('ps', 'proc', L, 817, 280, 86, 'Relokasi ke lokasi sisa', ['kelompok gardu belum terjangkau lain', '→ gardu lisdes → wilayah gardu terjauh', `${N(toU)} posko`]);
    add('q7', 'dec', M, 950, 300, 96, ['Sesudah relokasi, masih ada', 'gardu belum terjangkau?']);
    add('q8', 'dec', M, 1080, 300, 96, ['Membentuk kelompok', '≥ 10 gardu?']);
    add('pb', 'proc', Rc, 1096, 300, 64, 'Penambahan posko baru', ['di lokasi usulan yang tidak terisi relokasi', `${N(SO.baru)} posko · butuh ${N(SO.ytNew)} personel yantek`], 'add');
    add('out', 'io', M, 1220, 760, 132, 'Output: hasil optimasi', [`gardu terjangkau ${N(SO.nJt)} (${P(SO.nJt, SO.nGt)}) · posko ${N(SO.nPt)} · +${N(SO.addYt)} personel yantek${OPT.Y > GP.y0 ? ` · termasuk lisdes s.d. ${OPT.Y}` : ''}`,
      `masih belum terjangkau ± ${N(SO.nGt - SO.nJt)} gardu, karena: jalan memutar / menyeberang sungai sehingga`, `jarak tempuh > ${OPT.S ? 'radius' : OPT.R + ' km'}, tidak ada rute di peta (pulau, pedalaman),`, '> 2 km dari jalan yang tercatat di peta, atau tersebar (< 10 gardu)']);
    // tahap 4: kebutuhan yantek per kategori (posko-yantek.js); satu posko menampung tiga kategori
    const YP = window.poskoYantek ? window.poskoYantek.P() : null; const RT = rtDist(D, O);
    const YS = window.poskoYantek ? window.poskoYantek.ringkas({ UIDS, UNAME, UCOL, uid: sc, D, g: gardu(), t0: RT.t0, np: O.np, gk: gW().gk || null, hv, eta: etaU(D, O) }) : null;
    add('G4', 'grp', M, 1378, 990, 330, '4 · Kebutuhan yantek per kategori (satu posko, tiga kategori)');
    add('yz', 'proc', M, 1408, 560, 62, 'Beban kerja per posko', ['gardu → posko terdekat (waktu tempuh t) · kode J per penyulang, kode G per gardu', 'GI dan pembangkit → posko terdekat']);
    if (YP) {
      add('yo', 'proc', L, 1500, 300, 110, 'Yantek Operasional (kode J)', [(YP.opMode === 'ulp' ? 'regu backup bersama per ULP' : `${N(YP.reguJ)} regu backup per shift per posko`) + ` × ${N(YP.orangJ)} orang`, 'respons = tempuh + tunggu + penanganan', `permanen ${f1.format(YP.permanen)} jam · sesaat ${f1.format(YP.sesaat)} jam`, `cek: selesai ≤ ${f1.format(YP.targetJ)} jam (Erlang C)`]);
      add('yl', 'proc', M, 1500, 300, 110, 'Yantek Layanan (kode G)', [`SLA tempuh posko → pelanggan ≤ ${N(YP.sla)} menit`, `tugas = 2t + ${f1.format(YP.perbG)} jam perbaikan`, `regu siaga Erlang C, tunggu ≤ ${N(YP.tunggu)}%`, `× ${N(YP.regu)} orang × ${N(YP.shift)} shift`]);
      add('yg', 'proc', Rc, 1500, 300, 110, 'Yantek GI / pembangkit', [`tempuh posko → GI/pembangkit ≤ ${N(YP.jangkau)} menit`, `jam = gangguan × (2t + ${f1.format(YP.perbGI)} jam)`, '÷ kapasitas jam per personel', 'semua UID; lebih banyak di wilayah beban tinggi']);
    }
    add('yout', 'io', M, 1632, 760, 66, 'Output: kebutuhan personel per kategori', YS ? [`Operasional ${N(YS.op)} · Layanan ${N(YS.lay)} · GI/pembangkit ${N(YS.gi)} · total ${N(YS.op + YS.lay + YS.gi)} (sekarang ${N(YS.yt)})`, `${N(YS.giOut)} dari ${N(YS.nGI)} GI/pembangkit > ${N(YP.jangkau)} menit · rincian di sub tab Kebutuhan Yantek`] : ['lihat sub tab Kebutuhan Yantek']);
    add('end', 'term', M, 1730, 170, 42, 'Selesai');
    const CH = 722; shapes.forEach((o) => { if (!NW.has(o.id) && o.y >= 258) { o.y += CH; o.b += CH; o.m += CH; } });
    const s0 = S; const X = (id, side) => { const o = s0[id]; return side === 'b' ? [o.cx, o.b] : side === 't' ? [o.cx, o.y] : side === 'l' ? [o.l, o.m] : [o.r, o.m]; };
    go([X('start', 'b'), X('in', 't')]); go([X('in', 'b'), [M, 190], [260, 190], [260, s0.ga.y]]);
    go([X('ga', 'r'), X('gb', 'l')]); go([X('gb', 'r'), X('gc', 'l')]); go([X('gc', 'b'), [Rc, 290], [130, 290], X('dA', 't')]);
    go([X('dA', 'b'), X('c0', 't')], 'Ya', [136, s0.dA.b + 14]); go([X('dA', 'r'), X('dB', 'l')], 'Tidak', [s0.dA.r + 4, s0.dA.m - 6]);
    go([X('dB', 'b'), X('c1', 't')], 'Ya', [406, s0.dB.b + 14]); go([X('dB', 'r'), X('dC', 'l')], 'Tidak', [s0.dB.r + 4, s0.dB.m - 6]);
    go([X('dC', 'b'), X('c2', 't')], 'Ya', [676, s0.dC.b + 14]); go([X('dC', 'r'), [880, s0.dC.m], X('c3', 't')], 'Tidak', [s0.dC.r + 4, s0.dC.m - 6]);
    ['c0', 'c1', 'c2', 'c3'].forEach((id) => go([X(id, 'b'), [s0[id].cx, 490]], '', null, 1)); go([[130, 490], [880, 490]], '', null, 1); go([[260, 490], [260, s0.pA.y]]);
    go([X('pA', 'r'), X('pB', 'l')]); go([X('pB', 'r'), X('pC', 'l')]); go([X('pC', 'b'), [Rc, 624], [260, 624], [260, s0.ta.y]]);
    go([X('ta', 'r'), X('dR', 'l')]); go([X('dR', 'r'), X('tc', 'l')], 'Tidak', [s0.dR.r + 4, s0.dR.m - 6]); go([X('dR', 'b'), X('tb', 't')], 'Ya', [M + 6, s0.dR.b + 14]);
    go([X('tb', 'b'), X('td', 't')]); go([X('td', 'b'), X('q1', 't')]); go([[Rc + 60, s0.tc.b], [Rc + 60, s0.g2.y]], 'langsung', [Rc + 66, s0.tc.b + 40]);
    go([X('q1', 'l'), [L, s0.q1.m], X('g1', 't')], 'Ya', [L + 8, s0.q1.m - 6]); go([X('q1', 'r'), [Rc, s0.q1.m], X('g2', 't')], 'Tidak', [Rc - 44, s0.q1.m - 6]);
    go([X('g1', 'b'), X('q2', 't')]); go([X('g2', 'b'), X('k1', 't')]);
    go([X('q2', 'r'), [s0.rl.l, s0.q2.m]], 'Tidak', [s0.q2.r + 6, s0.q2.m - 6]);
    go([X('q2', 'b'), X('q3', 't')], 'Ya', [L + 6, s0.q2.b + 14]);
    go([X('q3', 'r'), [s0.rl.l, s0.q3.m]], 'Ya', [s0.q3.r + 6, s0.q3.m - 6]);
    go([X('q3', 'b'), X('tp', 't')], 'Tidak', [L + 6, s0.q3.b + 14]);
    go([X('rl', 'b'), X('pi', 't')]); go([X('k1', 'b'), [Rc, s0.pi.m], X('pi', 'r')], 'lokasi usulan', [Rc + 6, s0.pi.m - 40]);
    go([X('pi', 'b'), X('q5', 't')]);
    go([X('q5', 'l'), X('ps', 'r')], 'Ya', [s0.ps.r + 9, s0.q5.m - 8]);
    go([X('q5', 'b'), X('q7', 't')], 'Tidak', [M + 6, s0.q5.b + 13]); go([X('ps', 'b'), [L, s0.q7.y - 14], [M, s0.q7.y - 14]], '', null, 1);
    go([X('tp', 'l'), [L - 150, s0.tp.m], [L - 150, s0.q7.m], X('q7', 'l')]);
    go([X('q7', 'b'), X('q8', 't')], 'Ya', [M + 6, s0.q7.b + 14]);
    go([X('q7', 'r'), [W - 8, s0.q7.m], [W - 8, s0.out.y + 40], [s0.out.r - 14, s0.out.y + 40]], 'Tidak', [s0.q7.r + 6, s0.q7.m - 6]);
    go([X('q8', 'r'), X('pb', 'l')], 'Ya', [s0.q8.r + 6, s0.q8.m - 6]); go([X('pb', 'b'), [Rc, s0.out.y]]);
    go([X('q8', 'b'), X('out', 't')], 'Tidak (tersebar)', [M + 6, s0.q8.b + 16]);
    go([X('out', 'b'), X('yz', 't')]);
    if (YP) { go([X('yz', 'b'), [M, 1484 + CH], [L, 1484 + CH], X('yo', 't')]); go([[M, 1484 + CH], X('yl', 't')]); go([[M, 1484 + CH], [Rc, 1484 + CH], X('yg', 't')]);
      ['yo', 'yg'].forEach((id) => go([X(id, 'b'), [s0[id].cx, 1622 + CH], [M, 1622 + CH]], '', null, 1)); go([X('yl', 'b'), X('yout', 't')]); }
    else go([X('yz', 'b'), X('yout', 't')]);
    go([X('yout', 'b'), X('end', 't')]);
    const H = 1786 + CH;
    let svg = `<svg viewBox="-24 0 ${W + 32} ${H}" width="100%" role="img" aria-label="Flowchart skema optimasi posko"><defs><marker id="pkar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#4b5b6e"/></marker></defs>`;
    arrows.forEach((a2) => { svg += `<polyline class="fl-ln" points="${a2.pts.map((p2) => p2.join(',')).join(' ')}"${a2.nh ? '' : ' marker-end="url(#pkar)"'}/>`; if (a2.lab) svg += `<text class="fl-lab" x="${a2.lp[0]}" y="${a2.lp[1]}">${esc(a2.lab)}</text>`; });
    shapes.forEach((o) => {
      const k = o.kind;
      if (k === 'grp') { svg += `<rect x="${o.l}" y="${o.y}" width="${o.w}" height="${o.h}" rx="8" fill="none" stroke="#8a99ab" stroke-dasharray="6 4"/><text class="fl-t" x="${o.l + 12}" y="${o.y + 20}" fill="#1E3A5F">${esc(o.title[0])}</text>`; return; }
      if (k === 'term') svg += `<rect class="fl-b fl-term" x="${o.l}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.h / 2}"/>`;
      else if (k === 'io') { const sk = 18; svg += `<path class="fl-b fl-io" d="M${o.l + sk} ${o.y}H${o.r}L${o.r - sk} ${o.b}H${o.l}Z"/>`; }
      else if (k === 'dec') svg += `<path class="fl-b fl-dec" d="M${o.cx} ${o.y}L${o.r} ${o.m}L${o.cx} ${o.b}L${o.l} ${o.m}Z"/>`;
      else svg += `<rect class="fl-b fl-proc ${o.cls ? 'fl-' + o.cls : ''}" x="${o.l}" y="${o.y}" width="${o.w}" height="${o.h}" rx="3"/>`;
      const nl = o.title.length + o.rows.length; let y = o.m - (nl - 1) * 8 + 5;
      o.title.forEach((t2) => { svg += `<text class="fl-t" x="${o.cx}" y="${y}" text-anchor="middle">${esc(t2)}</text>`; y += 16; });
      o.rows.forEach((t2) => { svg += `<text class="fl-s" x="${o.cx}" y="${y}" text-anchor="middle">${esc(t2)}</text>`; y += 16; });
    });
    const lg = [['term', 'Terminal (mulai/selesai)'], ['io', 'Input / output'], ['proc', 'Proses'], ['dec', 'Keputusan (ya/tidak)']];
    svg += '</svg>';
    $('pk-flow-body').innerHTML = `<div class="fl-legend">${lg.map(([k, t2]) => `<span><i class="fl-i-${k}"></i>${t2}</span>`).join('')}</div>` + svg;
    $('pk-flow-sub').textContent = `${sc ? UNAME[sc] : 'Seluruh Sumkal'} · ${OPT.S ? 'radius sesuai kepadatan gardu (padat 15, sedang 20, jarang 30, sangat jarang 40 km)' : 'radius ' + OPT.R + ' km'} jarak tempuh · posko berdekatan < ${OPT.TH} km`;
  }
  // baris tabel -> sorot di peta optimasi
  $('pk-opt-tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-oi]'); if (!tr || !omap) return; const x = oItems[+tr.dataset.oi]; if (!x) return;
    const a = optTab === 'desa' || optTab === 'lisdes' || !x.p ? [x.lat, x.lon] : [x.p.lat, x.p.lon]; const pts = x.to ? [a, [x.to.t.lat, x.to.t.lon]] : [a];
    omap.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 11 }); const oi = +tr.dataset.oi; setTimeout(() => { const mk = optTab === 'desa' && oLis ? oLis.mk(oItems[oi]) : oMarks[oi]; if (mk) mk.openTooltip(); }, 450);
    $('pk-opt-tbody').querySelectorAll('tr.sel').forEach((r) => r.classList.remove('sel')); tr.classList.add('sel'); });
  // pop-up penjelasan saat kursor di atas pilihan kategori / combo box
  const pop = document.createElement('div'); pop.className = 'pk-pop'; pop.hidden = true; document.body.appendChild(pop);
  const showPop = (el) => { const t = el.getAttribute('data-pop'); if (!t) return; pop.innerHTML = t; pop.hidden = false; const r = el.getBoundingClientRect(); const w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; pop.style.top = (r.bottom + 8 + scrollY) + 'px'; };
  $('pk-opt-wrap').addEventListener('mouseover', (e) => { const el = e.target.closest('[data-pop]'); if (el) showPop(el); });
  $('pk-opt-wrap').addEventListener('mouseout', (e) => { const el = e.target.closest('[data-pop]'); if (el && !el.contains(e.relatedTarget)) pop.hidden = true; });
  $('pk-opt-wrap').addEventListener('focusin', (e) => { const el = e.target.closest('[data-pop]'); if (el) showPop(el); });
  $('pk-opt-wrap').addEventListener('focusout', () => { pop.hidden = true; });
  $('pk-opt-wrap').addEventListener('change', (e) => { if (e.target.id === 'pk-opt-r') { const v = e.target.value; if (v === 'kp') { OPT.S = 'kp'; OPT.R = 20; } else { OPT.S = ''; OPT.R = +v; } oKey = ''; render(); } if (e.target.id === 'pk-opt-th') { OPT.TH = +e.target.value; render(); } });
  $('pk-opt-wrap').addEventListener('click', (e) => { const b = e.target.closest('button[data-ot]'); if (b) { optTab = b.dataset.ot; drawOpt(); } });
  $('pk-opt-q').addEventListener('input', (e) => { oq = e.target.value.trim().toUpperCase(); drawOpt(); });
  function drawOpt() {
    if (!cur || $('pk-opt-wrap').hidden) return; const { D, uid } = cur; const O = optim(D);
    const inU = (u) => !uid || u === uid;
    if (uid && optU && optU !== uid) optU = '';
    const T = O.tambah.filter((t) => inU(t.uid) && !t.from), H = O.hapus.filter((h) => inU(h.p.uid)), RL = O.relok.filter((r) => inU(r.p.uid)); // usulan penambahan = posko baru saja
    const inD = (u) => !optU || u === optU; const TD = T.filter((t) => inD(t.uid)), HD = H.filter((h) => inD(h.p.uid)), RD = RL.filter((r) => inD(r.p.uid));
    const sumU = (f) => (uid ? [uid] : UIDS).reduce((a, u) => a + O.per[u][f], 0);
    const nG = sumU('gardu'), nJ = sumU('jangkau'), nB = sumU('belum'), nP = sumU('posko');
    const SO = optSummary(D, O, optU || uid); // ikut UID yang dipilih di tabel per UID
    const t = OPT.Y, LY = t > GP.y0, Lz = SO.L; if (!LY && (optTab === 'lisdes' || optTab === 'desa')) optTab = 'tambah';
    const o3 = document.querySelector('#posko .pk-o3'); if (o3) o3.classList.toggle('pk-ly', LY);
    const lisTxt = LY ? ` · termasuk ${f0.format(Lz.gLJ)} dari ${f0.format(Lz.gL)} gardu lisdes s.d. ${t}` : '';
    $('pk-opt-sum').innerHTML = [
      ['Gardu terjangkau posko', `${f1.format(SO.nGt ? SO.nJt / SO.nGt * 100 : 0)}%`, `${sg(pct(SO.nJt, SO.nJ))}% dari sebelum (${f0.format(SO.nJ)} → ${f0.format(SO.nJt)} gardu)${lisTxt}`, 'good', 'jangkau'],
      ['Total posko yantek', f0.format(SO.nPt), `${sg(pct(SO.nPt, SO.nP))}% dari sebelum (${f0.format(SO.nP)}): +${f0.format(SO.baru)} posko baru${LY ? `, +${f0.format(Lz.nLP)} posko lisdes` : ''}, ${f0.format(SO.nM)} posko direlokasi`, '', 'posko'],
      ['Penambahan personel yantek', `+${f0.format(SO.addYt)}`, `${sg(pct(SO.Y + SO.addYt, SO.Y))}% dari ${f0.format(SO.Y)} personel, untuk ${f0.format(SO.baru)} posko baru${LY ? ` dan ${f0.format(Lz.gLJ)} gardu lisdes` : ''}; rasio per posko tidak turun`, 'warn', 'yantek'],
      ['Rasio per posko', f3.format(SO.r1t), `${sg(pct(SO.r1t, SO.r0), 2)}% dari sebelum (${f3.format(SO.r0)} personel / gardu dilayani)`, 'good', 'rasio'],
      ['Kab/kota tanpa posko', f0.format(SO.k1), SO.k0 ? (SO.k1 <= SO.k0 ? `perbaikan ${f1.format(-pct(SO.k1, SO.k0) || 0)}% dari sebelum (${f0.format(SO.k0)})` : `memburuk ${f1.format(pct(SO.k1, SO.k0))}% dari sebelum (${f0.format(SO.k0)})`) : (SO.k1 ? `sebelumnya 0; ${f0.format(SO.k1)} kab/kota kehilangan posko karena relokasi` : 'sebelum dan sesudah: semua kab/kota punya posko'), SO.k1 > SO.k0 ? 'bad' : '', 'kab'],
      (() => { const A2 = asetAll().filter((a) => !(optU || uid) || a.uid === (optU || uid)); const g = A2.filter((a) => a.k === 'gi').length, b = A2.filter((a) => a.k === 'pb').length; return ['Penambahan personil yantek GI & pembangkit', `+${f0.format(g * YT_GI + b * YT_PB)}`, `${f0.format(g)} GI × ${YT_GI} orang (+${f0.format(g * YT_GI)}) dan ${f0.format(b)} pembangkit × ${YT_PB} orang (+${f0.format(b * YT_PB)})`, 'warn', 'asetyt']; })(),
      ['Response Time Yantek', `${Lz.rtE1 != null ? f1.format(Lz.rtE1) : f1.format(Lz.gm1)} menit`, Lz.rtE0 != null ? `${sg(Lz.rtE1 - Lz.rtE0)} menit dari sebelum (${f1.format(Lz.rtE0)} menit, rekap ULP ${((((window.__D.posko_profil || {}).periode) || '').match(/([A-Za-z]+ \d{4})\s*$/) || ['', ''])[1]}) · waktu tempuh model rata-rata gardu ${f1.format(Lz.gm0)} → ${f1.format(Lz.gm1)} menit` : `waktu tempuh model rata-rata gardu ${f1.format(Lz.gm0)} → ${f1.format(Lz.gm1)} menit`, (Lz.rtE1 ?? Lz.gm1) <= (Lz.rtE0 ?? Lz.gm0) ? 'good' : 'warn', 'rt'],

    ].map(([l, v, s2, c, pp]) => `<div class="pk-k ${c}" data-pop="${esc(OPOP[pp])}" tabindex="0"><span>${esc(l)}</span><b>${v}</b><small>${esc(s2)}</small></div>`).join('');
    const LS = lisdes(D, O, t); const LPd = LS.posko.filter((x) => (uid ? x.uid === uid : 1) && inD(x.uid)), DSd = LS.desa.filter((x) => (uid ? x.uid === uid : 1) && inD(x.uid)); oDesa = DSd; oLP = LPd;
    $('pk-opt-cats').innerHTML = [['tambah', 'Usulan penambahan', TD.length], ['hapus', 'Perlu relokasi (tidak ada gardu terdekat)', HD.length], ['relok', 'Perlu relokasi (terdapat posko berdekatan)', RD.length]]
      .concat(LY ? [['lisdes', `Usulan posko lisdes s.d. ${t}`, LPd.length], ['desa', `Desa lisdes s.d. ${t}`, DSd.length]] : [])
      .map(([ot, l, nn]) => `<button type="button" class="ss-chip" data-ot="${ot}" aria-pressed="${ot === optTab}" data-pop="${esc(OPOP[ot])}">${esc(l)} <em>${f0.format(nn)}</em></button>`).join('');
    const RT = (u) => rtSum(D, O, u, t);
    // kolom: UID, total gardu, total posko, gardu terjangkau before/after, response time before (rekap ULP) / after
    const SU = (u) => optSummary(D, O, u || '', t); const f1x = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const row = (u, lab, cls, attr) => { const S2 = SU(u), R2 = RT(u); const jb = S2.nG ? S2.nJ / S2.nG * 100 : 0, ja = S2.nGt ? S2.nJt / S2.nGt * 100 : 0;
      return `<tr ${attr} class="${cls}"><td>${lab}</td><td class="num">${f0.format(S2.nG)}</td><td class="num" title="sesudah optimasi ${f0.format(S2.nPt)} posko">${f0.format(S2.nP)}</td><td class="num">${f1x.format(jb)}%</td><td class="num ${ja > jb + 0.05 ? 'pk-good' : ''}">${f1x.format(ja)}%</td>` +
        `<td class="num">${R2.rtE0 != null ? f1x.format(R2.rtE0) : '–'}</td><td class="num ${R2.rtE0 != null && R2.rtE1 < R2.rtE0 - 0.05 ? 'pk-good' : ''}">${R2.rtE1 != null ? f1x.format(R2.rtE1) : '–'}</td></tr>`; };
    $('pk-opt-uid').innerHTML = `<tr><th>UID</th><th class="num">Total gardu</th><th class="num" title="posko sebelum optimasi; arahkan kursor ke angka untuk jumlah sesudah optimasi">Total posko</th><th class="num">Gardu terjang­kau before</th><th class="num" title="${LY ? `termasuk gardu lisdes s.d. ${t}` : 'sesudah optimasi'}">Gardu terjang­kau after</th><th class="num" title="response time rekap ULP (Excel), menit">RT before (menit)</th><th class="num" title="response time sesudah optimasi: rekap ULP + perubahan waktu tempuh model untuk ULP yang dioptimasi, menit">RT after (menit)</th></tr>` +
      (uid ? [uid] : UIDS).map((u) => row(u, `<span class="pk-un" style="--uc:${UCOL[u]}"><i></i>${esc(UNAME[u])}</span>`, optU === u ? 'sel' : '', `data-ou="${u}" title="Klik untuk menampilkan detail ${esc(UNAME[u])}"`)).join('') +
      (uid ? '' : row('', '<b>Sumkal</b>', `pk-tot${optU ? '' : ' sel'}`, 'data-ou="" title="Klik untuk menampilkan detail seluruh Sumkal"'));
    $('pk-opt-h').textContent = { tambah: 'Detail usulan penambahan posko', hapus: 'Detail perlu relokasi (tidak ada gardu terdekat)', relok: 'Detail perlu relokasi (terdapat posko berdekatan)', lisdes: `Detail usulan posko lisdes s.d. ${t}`, desa: `Detail desa lisdes s.d. ${t}` }[optTab] + ' · ' + (optU ? UNAME[optU] : uid ? UNAME[uid] : 'Sumkal');
    const m = (s2) => !oq || s2.toUpperCase().includes(oq);
    const loc = (p) => [p.kec ? 'Kec. ' + p.kec.n : '', p.kab ? short(p.kab.n) : ''].filter(Boolean).join(', ');
    const ll = (la, lo) => `${la.toFixed(4)}, ${lo.toFixed(4)}`;
    const TUJ = { usulan: (t) => `Usulan posko baru No. ${t.no}`, sisa: () => 'Lokasi tambahan (gardu belum terjangkau)', lisdes: () => 'Lokasi tambahan (gardu lisdes belum terjangkau)', jauh: () => 'Lokasi tambahan (gardu terjauh dari posko)' };
    const tuj = (x) => (x.to ? `${TUJ[x.to.t.kind || 'usulan'](x.to.t)} · ${ll(x.to.t.lat, x.to.t.lon)}${x.to.t.kab ? ' · ' + esc(short(x.to.t.kab.n)) : ''} <span class="pk-muted">(${x.to.t.kind === 'jauh' ? f0.format(x.to.t.gardu) + ' gardu di sekitarnya' : 'menjangkau ' + f0.format(x.to.t.gardu) + (x.to.t.kind === 'lisdes' ? ' gardu lisdes' : ' gardu')})</span>` : '<span class="pk-muted">tidak ada lokasi tujuan di UID ini</span>');
    // urutan: posko yang sudah punya usulan tujuan lebih dulu (tujuan terdekat di atas), lalu yang belum
    const byTuj = (rest) => (a, b) => (!!b.to - !!a.to) || (a.to && b.to ? a.to.km - b.to.km : rest(a, b));
    let head = '', rows = [], ytTot = 0; oItems = [];
    // daftar ringkas (dua baris per butir) agar muat di kolom samping peta
    const tujS = (x) => (x.to ? `→ ${x.to.t.kind === 'usulan' ? 'lokasi baru' : x.to.t.kind === 'jauh' ? 'lokasi tambahan (gardu terjauh)' : x.to.t.kind === 'lisdes' ? 'lokasi tambahan (lisdes)' : 'lokasi tambahan'} ${x.to.t.kab ? esc(short(x.to.t.kab.n)) : ''} · <b>${f1.format(x.to.km)} km</b>` : '→ tidak ada lokasi tujuan');
    if (optTab === 'tambah') {
      const ytB = (t) => (t.from ? 0 : ytNeed(D, O, t));
      head = '<th>Usulan lokasi posko baru</th><th class="num">Gardu terjangkau</th><th class="num" title="Personel yantek dibutuhkan = rasio per posko UID × gardu yang dijangkau (minimal 1)">Yantek dibutuh­kan</th>';
      oItems = TD.filter((t) => m(UNAME[t.uid] + ' ' + (t.kab ? t.kab.n : '') + ' ' + (t.p ? t.p.nama : '')));
      ytTot = oItems.reduce((a, t) => a + ytB(t), 0);
      rows = oItems.map((t, oi) => `<tr data-oi="${oi}"><td><b>No. ${t.no} · ${esc(t.kab ? short(t.kab.n) : ll(t.lat, t.lon))}</b><small class="pk-l2">${esc(UNAME[t.uid])} · ${ll(t.lat, t.lon)}</small><small class="pk-l2">posko terdekat ${t.p ? esc(t.p.nama) : '–'} · ${f1.format(t.km)} km</small></td><td class="num"><b>${f0.format(t.gardu)}</b></td><td class="num"><b>${f0.format(ytB(t))}</b></td></tr>`);
    } else if (optTab === 'hapus') {
      head = '<th>Posko → usulan tujuan</th><th class="num" title="Estimasi gardu yang dilayani di lokasi tujuan (gardu di sekitar lokasi tujuan)">Gardu dilayani</th>';
      oItems = HD.filter((h) => m(h.p.nama + ' ' + UNAME[h.p.uid] + ' ' + h.p.up3 + ' ' + h.p.ulp + ' ' + loc(h.p))).sort(byTuj((a, b) => (isFinite(b.km) ? b.km : 1e9) - (isFinite(a.km) ? a.km : 1e9)));
      rows = oItems.map((h, oi) => `<tr data-oi="${oi}"><td><b>${esc(h.p.nama)}</b><small class="pk-l2">${esc(UNAME[h.p.uid])} · ${esc(loc(h.p) || '–')} · gardu terdekat ${isFinite(h.km) ? f1.format(h.km) + ' km' : '&gt; ' + OPT.R + ' km'}</small><small class="pk-l2 pk-tuj">${tujS(h)}</small></td><td class="num">${h.to ? '± ' + f0.format(h.to.t.gardu) : '–'}</td></tr>`);
    } else if (optTab === 'lisdes') {
      head = '<th>Usulan posko lisdes</th><th class="num">Gardu lisdes terjangkau</th><th class="num" title="Personel yantek dibutuhkan = rasio per posko UID × gardu lisdes yang dijangkau (minimal 1)">Yantek dibutuh­kan</th>';
      oItems = LPd.filter((x) => m(UNAME[x.uid] + ' ' + x.desa + ' ' + x.kec + ' ' + x.kab)).sort((a2, b2) => a2.y - b2.y || b2.gardu - a2.gardu);
      const yN = (x) => Math.max(1, Math.ceil(uidRatio(D, O, x.uid) * x.gardu)); ytTot = oItems.reduce((a2, x) => a2 + yN(x), 0);
      rows = oItems.map((x, oi) => `<tr data-oi="${oi}"><td><b>${x.y} · Desa ${esc(x.desa)}</b><small class="pk-l2">${esc(UNAME[x.uid])} · Kec. ${esc(x.kec)}, ${esc(x.kab)} · ${ll(x.lat, x.lon)}</small><small class="pk-l2">menjangkau ${f0.format(x.nDesa)} desa lisdes · ${f0.format(x.plg)} calon pelanggan</small></td><td class="num"><b>${f0.format(x.gardu)}</b></td><td class="num"><b>${f0.format(yN(x))}</b></td></tr>`);
    } else if (optTab === 'desa') {
      head = '<th>Desa lisdes</th><th class="num">Gardu</th><th class="num" title="Jarak ke posko terdekat sesudah optimasi (garis lurus × faktor jalan + 2/3 radius desa)">Jarak posko</th>';
      oItems = DSd.filter((x) => m(UNAME[x.uid] + ' ' + x.desa + ' ' + x.kec + ' ' + x.kab)).sort((a2, b2) => (b2.d > b2.R) - (a2.d > a2.R) || b2.gardu - a2.gardu);
      rows = oItems.map((x, oi) => `<tr data-oi="${oi}"><td><b>${esc(x.desa)}</b> <span class="pk-muted">(${x.a})</span><small class="pk-l2">${esc(UNAME[x.uid])} · Kec. ${esc(x.kec)}, ${esc(x.kab)}${x.kf ? ' · koordinat pusat kecamatan' : ''}</small><small class="pk-l2 ${x.d > OPT.R ? 'pk-warn' : 'pk-tuj'}">${x.d > OPT.R ? 'belum terjangkau posko' : x.p && x.p.src === 'lisdes' ? `dilayani usulan posko lisdes Desa ${esc(x.p.desa)}` : 'terjangkau posko hasil optimasi'} · ${f0.format(Math.round(x.plgT || x.plg))} pelanggan</small></td><td class="num">${f0.format(x.gardu)}</td><td class="num ${x.d > OPT.R ? 'pk-warn' : ''}">${f1.format(x.d)} km</td></tr>`);
    } else {
      head = '<th>Posko → usulan tujuan</th><th class="num">Gardu dilayani</th>';
      oItems = RD.filter((r) => m(r.p.nama + ' ' + r.q.nama + ' ' + UNAME[r.p.uid])).sort(byTuj((a, b) => a.km - b.km));
      rows = oItems.map((r, oi) => `<tr data-oi="${oi}"><td><b>${esc(r.p.nama)}</b><small class="pk-l2">${esc(UNAME[r.p.uid])} · ${f1.format(r.km)} km dari ${esc(r.q.nama)}</small><small class="pk-l2 pk-tuj">${tujS(r)}</small></td><td class="num">${f0.format(r.gl)}</td></tr>`);
    }
    $('pk-opt-thead').innerHTML = `<tr>${head}</tr>`; drawOptMap(); drawULP(); drawPData('o'); drawAsetRekap();
    $('pk-opt-tbody').innerHTML = rows.join('') || `<tr><td colspan="2" class="pk-muted">Tidak ada data.</td></tr>`;
    const tetapN = (al) => (O.tetap || []).filter((x) => x.alasan === al && (uid ? x.p.uid === uid : 1) && inD(x.p.uid));
    const tNote = optTab === 'hapus' || optTab === 'relok' ? (() => { const T2 = tetapN(optTab === 'hapus' ? 'tanpa' : 'dekat'); return T2.length ? ` · ${f0.format(T2.length)} posko dipertahankan karena melayani ${f0.format(T2.reduce((a2, x) => a2 + x.gL, 0))} gardu lisdes s.d. ${O.HZ}` : ''; })() : '';
    $('pk-opt-count').textContent = `${f0.format(rows.length)} baris` + tNote + (optTab === 'tambah' || optTab === 'lisdes' ? ` · butuh ${f0.format(ytTot)} personel yantek` : '') + (optTab === 'desa' ? ` · ${f0.format(oItems.filter((x) => x.d > OPT.R).reduce((a2, x) => a2 + x.gardu, 0))} gardu lisdes belum terjangkau (kelompok < ${GP.min} gardu)` : '') + (optTab === 'tambah' && O.sisa && !optU && !uid ? ` · ${f0.format(O.sisa)} gardu belum terjangkau tersebar (< 10 gardu per lokasi), tidak diusulkan` : '');
  }

  // ---------- tabel Data GI dan pembangkit (halaman Pemantauan Posko) ----------
  const AS_ST = { sort: { k: 'uid', d: 1 } };
  function drawAset() {
    if (!cur || !$('pk-aset-tb')) return; const uid = cur.uid; const q = ($('pk-aset-q').value || '').trim().toLowerCase();
    const A = asetAll().filter((a) => !uid || a.uid === uid);
    const n = (k) => A.filter((a) => a.k === k).length; const nxy = A.filter((a) => a.lat != null).length;
    $('pk-aset-h').textContent = `Data GI dan pembangkit · ${uid ? UNAME[uid] : 'Sumkal'}`;
    $('pk-aset-sub').textContent = `${f0.format(n('gi'))} GI (+${f0.format(n('gi') * YT_GI)} yantek GI) · ${f0.format(n('pb'))} pembangkit (+${f0.format(n('pb') * YT_PB)} yantek pembangkit) · ${f0.format(n('kosong'))} tipe belum diisi · ${f0.format(nxy)} dari ${f0.format(A.length)} berkoordinat`;
    const KO = { gi: 0, pb: 1, lain: 2, kosong: 3 }; const { k: sk, d } = AS_ST.sort;
    const val = { uid: (a) => UIDS.indexOf(a.uid), up3: (a) => a.up3 || '', nama: (a) => a.nama || '', t: (a) => a.t, k: (a) => KO[a.k], xy: (a) => (a.lat == null ? 1 : 0) };
    const rows = A.filter((a) => !q || [a.nama, a.t, a.up3, a.ulp, UNAME[a.uid], AS_K[a.k]].join(' ').toLowerCase().includes(q))
      .sort((a, b) => { const x = val[sk](a), y = val[sk](b); return (x < y ? -1 : x > y ? 1 : 0) * d || UIDS.indexOf(a.uid) - UIDS.indexOf(b.uid) || KO[a.k] - KO[b.k] || String(a.nama).localeCompare(b.nama); });
    const th = (k, t, num) => `<th data-sk="${k}" tabindex="0" class="${num ? 'num' : ''}" aria-sort="${sk === k ? (d > 0 ? 'ascending' : 'descending') : 'none'}">${t}${sk === k ? (d > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('pk-aset-th').innerHTML = `<tr>${th('uid', 'UID')}${th('up3', 'UP3 · ULP')}${th('nama', 'Nama aset')}${th('t', 'Tipe aset')}${th('k', 'Kelompok')}${th('xy', 'Koordinat')}<th>Catatan</th></tr>`;
    const note = (a) => (a.k === 'kosong' ? 'Tipe aset (NAMA_ASSET) belum diisi: perlu pemutakhiran data aset' : a.k === 'lain' ? 'Belum ada aturan penambahan yantek untuk tipe ini' : '') + (a.lat == null ? (a.k === 'kosong' || a.k === 'lain' ? '; ' : '') + 'koordinat belum diisi' : '');
    $('pk-aset-tb').innerHTML = rows.map((a) => `<tr${a.lat != null ? ` data-ll="${a.lat},${a.lon}"` : ''} class="${a.k === 'kosong' ? 'pk-as-upd' : ''}"><td>${esc(UNAME[a.uid] || a.uid || '–')}</td><td>${esc(a.up3 || '–')}<small class="pk-l2">${esc(a.ulp || '')}</small></td><td><b>${esc(a.nama || a.kode)}</b></td><td>${esc(a.t)}</td><td><span class="pk-as-k pk-as-${a.k}">${AS_K[a.k]}</span></td><td>${a.lat != null ? `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)}` : '<span class="pk-muted">–</span>'}</td><td class="pk-muted">${esc(note(a))}</td></tr>`).join('') || '<tr><td colspan="7" class="pk-muted">Tidak ada data.</td></tr>';
    $('pk-aset-note').textContent = `Sumber: sheet GI data aset jaringan (kolom NAMA_ASSET sebagai tipe aset, koordinat LATITUDE/LONGITUDE). Kelompok GI: GI, GI 150 kV, GITET 275 kV, GIS; kelompok pembangkit: PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH. Tipe "Tidak diisi" perlu pemutakhiran data. Tipe lain (GH) belum punya aturan penambahan yantek. Klik baris untuk melihat lokasinya di peta.`;
  }
  $('pk-aset-q').addEventListener('input', drawAset);
  { const by = (t) => { const k = t.dataset.sk, o = AS_ST.sort; AS_ST.sort = { k, d: o.k === k ? -o.d : k === 'yt' ? -1 : 1 }; drawAset(); };
    $('pk-aset-th').addEventListener('click', (e) => { const t = e.target.closest('th[data-sk]'); if (t) by(t); });
    $('pk-aset-th').addEventListener('keydown', (e) => { const t = e.target.closest('th[data-sk]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); by(t); } }); }
  $('pk-aset-tb').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-ll]'); if (!tr || !map) return; const [la, lo] = tr.dataset.ll.split(',').map(Number);
    if (!MS.lay.aset) { MS.lay.aset = true; const cb = document.querySelector('#pk-panel input[name="pk-lay"][value="aset"]'); if (cb) cb.checked = true; drawMap(true); }
    map.setView([la, lo], 11); $('pk-map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  // ---------- rekap penambahan yantek GI dan pembangkit per UID (halaman Optimasi, di bawah Detail posko) ----------
  function drawAsetRekap() {
    if (!cur || !$('pk-oaset-tb')) return; const { D, uid } = cur; const O = optim(D); const t = OPT.Y; const A = asetAll();
    const cnt = (u, k) => A.filter((a) => (!u || a.uid === u) && a.k === k).length;
    const line = (u, lab, cls) => { const gi = cnt(u, 'gi'), pb = cnt(u, 'pb'), ko = cnt(u, 'kosong'), la = cnt(u, 'lain'); const yG = gi * YT_GI, yP = pb * YT_PB; const yPos = optSummary(D, O, u || '', t).addYt;
      return `<tr class="${cls}"><td>${lab}</td><td class="num">${f0.format(gi)}</td><td class="num">+${f0.format(yG)}</td><td class="num">${f0.format(pb)}</td><td class="num">+${f0.format(yP)}</td><td class="num"><b>+${f0.format(yG + yP)}</b></td><td class="num">+${f0.format(yPos)}</td><td class="num"><b>+${f0.format(yPos + yG + yP)}</b></td><td class="num ${ko ? 'pk-as-warn' : ''}">${f0.format(ko)}</td><td class="num">${f0.format(la)}</td></tr>`; };
    $('pk-oaset-th').innerHTML = `<tr><th>UID</th><th class="num">GI</th><th class="num" title="${YT_GI} orang per GI (GI, GI 150 kV, GITET 275 kV, GIS)">Yantek GI</th><th class="num">Pembangkit</th><th class="num" title="${YT_PB} orang per pembangkit (PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH)">Yantek pembangkit</th><th class="num">Total yantek GI + pembangkit</th><th class="num" title="Penambahan personel yantek posko hasil optimasi (sama dengan kotak Penambahan personel yantek)">Penambahan yantek posko</th><th class="num">Total penambahan yantek</th><th class="num" title="Aset dengan tipe (NAMA_ASSET) belum diisi: perlu pemutakhiran data">Tipe belum diisi</th><th class="num" title="GH: belum ada aturan penambahan">Tipe lain</th></tr>`;
    $('pk-oaset-tb').innerHTML = (uid ? [uid] : UIDS).map((u) => line(u, `<span class="pk-un" style="--uc:${UCOL[u]}"><i></i>${esc(UNAME[u])}</span>`, '')).join('') + (uid ? '' : line('', '<b>Sumkal</b>', 'pk-tot'));
    $('pk-oaset-sub').textContent = `${uid ? UNAME[uid] : 'Sumkal'}${t > GP.y0 ? ` · penambahan yantek posko termasuk lisdes s.d. ${t}` : ''}`;
    const K = A.filter((a) => (!uid || a.uid === uid) && a.k === 'kosong');
    $('pk-oaset-note').textContent = `Yantek GI = ${YT_GI} orang × jumlah GI (GI, GI 150 kV, GITET 275 kV, GIS); yantek pembangkit = ${YT_PB} orang × jumlah pembangkit (PLTD, PLTMG, PLTU, PLTBM, PLTA, PLTG, PLTBG, PLTMH), dari sheet GI data aset jaringan. Total penambahan yantek = penambahan yantek posko + yantek GI + yantek pembangkit.`
      + (K.length ? ` Catatan pemutakhiran data: ${f0.format(K.length)} aset belum diisi tipenya (NAMA_ASSET): ${K.slice(0, 8).map((a) => `${a.nama} (${UNAME[a.uid] || a.uid})`).join(', ')}${K.length > 8 ? `, dan ${f0.format(K.length - 8)} lainnya (lihat tabel Data GI dan pembangkit)` : ''}.` : '');
  }

  SSD.onData(render);
  // tinggi kartu peta = sisa layar di bawah kepala halaman (posisi saat halaman di paling atas), agar peta tidak terpotong di tampilan awal
  function fitCard() {
    const om = $('posko').classList.contains('pk-optmode'); const c = document.querySelector(om ? '#posko .pk-o3' : '#posko .pk-mapcard.pk-main'); if (!c || $('posko').hidden) return;
    if (innerWidth <= 1280 && matchMedia('(max-width:60rem)').matches) { c.style.height = ''; return; }
    // halaman utama: kartu kab/kota + peta berada di bawah tabel per UID, tingginya setinggi layar di bawah menu
    const top = c.getBoundingClientRect().top + scrollY; const h = Math.max(420, Math.round(om ? innerHeight - top - 14 : innerHeight - 132));
    if (c.style.height !== h + 'px') { c.style.height = h + 'px'; if (map) map.invalidateSize(); if (omap) omap.invalidateSize(); }
  }
  // kepala halaman bisa berubah tinggi setelah angka KPI terisi: ukur ulang kartu peta
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(fitCard)); document.querySelectorAll('#posko .pk-hero').forEach((h) => ro.observe(h)); }
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { fitCard(); if (map) map.invalidateSize(); }, 200); });
  new MutationObserver(() => { if (!$('posko').hidden) render(); }).observe($('posko'), { attributes: true, attributeFilter: ['hidden'] });
  render();
})();
