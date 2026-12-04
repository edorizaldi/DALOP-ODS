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
  const LAZY = ['posko_yantek', 'wilayah_kab', 'wilayah_kec', 'gi_identitas'];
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

  // ---------- gardu (GI dan sumber pasokan dari Database Aset) dan optimasi posko ----------
  // Gardu = titik GI/pembangkit di gi_identitas (Hirarki Aset) yang berkoordinat; titik kembar (< 0,5 km) digabung.
  // Posko masuk ke gardu terdekat bila jaraknya ≤ R km (bawaan 20 km); lebih dari itu = tidak masuk gardu mana pun.
  // Optimasi: posko tanpa gardu = bisa dihilangkan; gardu tanpa posko = usulan penambahan posko;
  // posko yang berjarak < TH km dari posko lain di gardu yang sama = perlu relokasi (usulan: gardu tanpa posko terdekat di UID yang sama).
  let G = null;
  function gardu() {
    if (G) return G;
    const raw = (window.__D.gi_identitas || []).filter((x) => typeof x.lat === 'number' && typeof x.lon === 'number' && x.lat > -11 && x.lat < 8 && x.lon > 94 && x.lon < 120 && UIDS.includes(x.uid));
    const out = []; raw.forEach((x) => { if (!out.some((g) => Math.abs(g.lat - x.lat) < 0.01 && Math.abs(g.lon - x.lon) < 0.01 && hv(g.lat, g.lon, x.lat, x.lon) < 0.5)) out.push({ i: out.length, nama: x.nama, uid: x.uid, up3: x.up3 || '', ulp: x.ulp || '', lat: x.lat, lon: x.lon }); });
    G = out; return G;
  }
  const OPT = { R: 20, TH: 3 }; const optCache = new Map();
  function optim(D) {
    const key = OPT.R + '|' + OPT.TH; if (optCache.has(key)) return optCache.get(key);
    const GS = gardu(); const gp = GS.map(() => []);
    const near = D.posko.map((p) => { let b = -1, bd = Infinity; GS.forEach((g, j) => { if (Math.abs(g.lat - p.lat) > 1.5 || Math.abs(g.lon - p.lon) > 1.5) return; const d = hv(p.lat, p.lon, g.lat, g.lon); if (d < bd) { bd = d; b = j; } }); if (b < 0) GS.forEach((g, j) => { const d = hv(p.lat, p.lon, g.lat, g.lon); if (d < bd) { bd = d; b = j; } }); return { g: b, km: bd }; });
    near.forEach((n, i) => { if (n.km <= OPT.R) gp[n.g].push(i); });
    const hapus = D.posko.filter((p, i) => near[i].km > OPT.R).map((p) => ({ p, g: GS[near[p.i].g], km: near[p.i].km }));
    const tambah = GS.filter((g) => !gp[g.i].length).map((g) => { let b = null, bd = Infinity; D.posko.forEach((p) => { const d = hv(g.lat, g.lon, p.lat, p.lon); if (d < bd) { bd = d; b = p; } }); return { g, p: b, km: bd }; });
    const relok = [];
    gp.forEach((ids, j) => { ids.forEach((i) => { const p = D.posko[i]; let b = null, bd = Infinity; ids.forEach((k) => { if (k === i) return; const d = hv(p.lat, p.lon, D.posko[k].lat, D.posko[k].lon); if (d < bd) { bd = d; b = D.posko[k]; } }); if (b && bd < OPT.TH) relok.push({ p, g: GS[j], q: b, km: bd }); }); });
    relok.forEach((r) => { let b = null, bd = Infinity; tambah.forEach((t) => { if (t.g.uid !== r.p.uid) return; const d = hv(r.p.lat, r.p.lon, t.g.lat, t.g.lon); if (d < bd) { bd = d; b = t.g; } }); r.to = b ? { g: b, km: bd } : null; });
    const per = {}; UIDS.forEach((u) => { per[u] = { gardu: 0, tambah: 0, posko: 0, masuk: 0, hapus: 0, relok: 0 }; });
    GS.forEach((g) => per[g.uid].gardu++); tambah.forEach((t) => per[t.g.uid].tambah++);
    D.posko.forEach((p, i) => { const o = per[p.uid]; if (!o) return; o.posko++; if (near[i].km <= OPT.R) o.masuk++; }); hapus.forEach((h) => per[h.p.uid] && per[h.p.uid].hapus++); relok.forEach((r) => per[r.p.uid] && per[r.p.uid].relok++);
    const R = { GS, gp, near, hapus, tambah, relok, per }; optCache.set(key, R); return R;
  }

  // ---------- interaksi ----------
  const set = (o) => dash.setParams(o);
  // daftar kab/kota: tersembunyi sampai link di bawah panel UID diklik
  const showList = (on, scroll) => { const w = $('pk-tbl-wrap'); w.hidden = !on; const l = $('pk-listlink'); if (l) { l.setAttribute('aria-expanded', String(on)); l.firstChild.textContent = (on ? 'Sembunyikan' : 'Lihat') + ' daftar kabupaten/kota' + (cur && cur.uid ? ' ' + UNAME[cur.uid] : '') + ' →'; } if (on) { drawTable(); if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  const showOpt = (on, scroll) => { const w = $('pk-opt-wrap'); w.hidden = !on; const l = $('pk-optlink'); if (l) { l.setAttribute('aria-expanded', String(on)); l.firstChild.textContent = (on ? 'Sembunyikan' : 'Lihat') + ' optimasi posko' + (cur && cur.uid ? ' ' + UNAME[cur.uid] : '') + ' →'; } if (on) { drawOpt(); if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  $('pk-uid').addEventListener('click', (e) => { if (e.target.closest('#pk-optlink')) { showOpt($('pk-opt-wrap').hidden, true); return; } if (e.target.closest('#pk-listlink')) { showList($('pk-tbl-wrap').hidden, true); return; } const b = e.target.closest('button[data-u]'); if (b) set({ pk_uid: b.dataset.u || null }); });
  // arahkan kursor ke baris UID: sorot UID itu di peta (tampilkan posko-nya)
  $('pk-uid').addEventListener('mouseover', (e) => { const b = e.target.closest('[data-hu]'); hoverU(b ? b.dataset.hu : ''); });
  $('pk-uid').addEventListener('mouseleave', () => hoverU(''));
  const hoverU = (u) => { const svg = $('pk-map').querySelector('svg'); if (!svg) return; svg.querySelectorAll('.ug').forEach((g) => g.classList.toggle('hov', g.dataset.u === u)); svg.classList.toggle('pk-hovering', !!u); };
  $('pk-filter').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) set({ pk_f: b.dataset.v || null }); });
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
    if (!need()) { $('pk-msg').textContent = 'Memuat data posko dan batas wilayah…'; return; }
    const D = build(); if (!D.kab.length || !D.posko.length) { $('pk-msg').textContent = 'Data posko atau batas wilayah belum tersedia.'; return; }
    $('pk-msg').textContent = '';
    const p = dash.params() || {}; const uid = UIDS.includes(p.pk_uid) ? p.pk_uid : ''; const flt = p.pk_f === 'nol' ? 'nol' : '';
    cur = { D, uid, flt };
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
    $('pk-filter').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v || '') === flt)));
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
  function drawMap() {
    const { D, uid } = cur; const box = $('pk-map'); const O = optim(D);
    const W = Math.max(320, box.clientWidth || 900);
    const show = uid ? D.kab.filter((k) => k.uid === uid) : D.kab;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    show.forEach((k) => { const [a, b] = merc([k.bb[0], k.bb[3]]), [c, d] = merc([k.bb[2], k.bb[1]]); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); });
    const H = Math.round(Math.max(340, Math.min(640, W * (y1 - y0) / (x1 - x0) + 24)));
    const pad = 12, k = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0));
    const ox = (W - k * (x1 - x0)) / 2 - k * x0, oy = (H - k * (y1 - y0)) / 2 - k * y0;
    const P = (c) => { const [x, y] = merc(c); return [ox + k * x, oy + k * y]; };
    const d = (g) => g.map((poly) => poly.map((ring) => 'M' + ring.map((c) => P(c).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('')).join('');
    let h = `<svg class="pk-svg${uid ? ' focus' : ''}" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Peta posko yantek ${uid ? UNAME[uid] : 'Sumatera dan Kalimantan'}">`;
    if (uid) h += `<g class="ctx">${D.kab.filter((x) => x.uid !== uid).map((x) => `<path d="${d(x.g)}"/>`).join('')}</g>`;
    (uid ? [uid] : UIDS).forEach((u) => {
      const ks = show.filter((x) => x.uid === u); if (!ks.length) return;
      h += `<g class="ug" data-u="${u}" style="--uc:${UCOL[u]}">` + ks.map((x) => `<path class="kb${x.posko.length ? '' : ' nol'}" data-k="${x.id}" d="${d(x.g)}"${uid ? ` style="fill:${COL(x.posko.length)}"` : ''}/>`).join('');
      if (!uid) { const [lx, ly] = P(ULAB[u]); h += `<text class="ul" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(UNAME[u])}</text>`; }
      // titik gardu; posko gardu itu baru tampil saat kursor di atas gardu
      h += '<g class="gd">' + O.GS.filter((g) => g.uid === u).map((g) => { const [x, y] = P([g.lon, g.lat]); return `<circle class="${O.gp[g.i].length ? '' : 'nol'}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${uid ? 4 : 3}" data-g="${g.i}"/>`; }).join('') + '</g>';
      h += '</g>';
    });
    h += '<g class="ov"></g></svg>';
    box.innerHTML = h + '<div class="pk-tip" hidden></div>';
    tipEl = box.querySelector('.pk-tip');
    const svg = box.querySelector('svg');
    const kabById = new Map(D.kab.map((x) => [x.id, x]));
    const ov = svg.querySelector('.ov'); let hovG = -1;
    // gardu disorot: lingkaran radius R km, garis ke posko-nya, dan titik posko
    const showG = (gi) => { if (gi === hovG) return; hovG = gi; if (gi < 0) { ov.innerHTML = ''; svg.classList.remove('gd-hov'); return; }
      const g = O.GS[gi]; const [cx, cy] = P([g.lon, g.lat]); const [, ry] = P([g.lon, g.lat + OPT.R / 111.32]); const rr = Math.abs(cy - ry);
      let o = `<circle class="rad" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}"/>`;
      O.gp[gi].forEach((i) => { const p = D.posko[i]; const [x, y] = P([p.lon, p.lat]); o += `<line x1="${cx.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><circle class="ps" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${uid ? 4 : 3.2}"/>`; });
      o += `<circle class="gsel" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${uid ? 6 : 5}"/>`; ov.innerHTML = o; svg.classList.add('gd-hov'); };
    svg.addEventListener('mousemove', (e) => {
      const gc = e.target.closest('circle[data-g]'), pth = e.target.closest('path[data-k]'); let head = '', rows = [];
      if (gc) { const gi = +gc.dataset.g; showG(gi); const g = O.GS[gi], ids = O.gp[gi]; head = g.nama; rows = [['UID', UNAME[g.uid]], ['UP3 / ULP', [g.up3, g.ulp].filter(Boolean).join(' / ') || '–'], [`Posko ≤ ${OPT.R} km`, ids.length ? f0.format(ids.length) + ' posko' : 'belum ada (usulan penambahan posko)']];
        if (ids.length) { const yt = ids.reduce((a, i) => a + D.posko[i].yt, 0); if (yt) rows.push(['Yantek', f0.format(yt)]); const ls = ids.map((i) => [D.posko[i].nama, O.near[i].km]).sort((a, b) => a[1] - b[1]); rows.push(['Posko', ls.slice(0, 6).map(([n, km]) => `${n} (${f1.format(km)} km)`).join(', ') + (ls.length > 6 ? `, +${ls.length - 6} lainnya` : '')]); } }
      else { showG(-1); }
      if (!gc && pth) { const t = kabTip(kabById.get(pth.dataset.k)); head = t[0]; rows = t[1].map((r) => [r[1], r[2]]); }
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
    const GLEG = `<span><i class="gd"></i>Gardu dengan posko</span><span><i class="gd nol"></i>Gardu tanpa posko ≤ ${OPT.R} km</span><span><i class="dot"></i>Posko (saat gardu disorot)</span>`;
    $('pk-legend').innerHTML = uid
      ? '<b>Jumlah posko per kab/kota</b>' + LEG.map(([n, l]) => `<span><i style="background:${COL(n)}"></i>${l}</span>`).join('') + GLEG
      : UIDS.map((u) => `<span><i style="background:${UCOL[u]}"></i>${esc(UNAME[u])}</span>`).join('') + GLEG + '<span><i style="background:var(--color-bad)"></i>Kab/kota tanpa posko (saat UID disorot)</span>';
    $('pk-note').textContent = `Titik = gardu (GI dan sumber pasokan, Database Aset). Arahkan kursor ke gardu untuk menampilkan posko yang masuk ke gardu itu (≤ ${OPT.R} km) dan jumlahnya; ` + (uid ? 'arahkan ke kab/kota untuk jumlah posko atau posko terdekat; klik kab/kota untuk melihatnya di daftar kab/kota.' : 'klik UID untuk memperbesar.') + (D.tanpaKab.length ? ` ${D.tanpaKab.length} titik posko berada di luar batas kab/kota Sumkal dan tidak dihitung.` : '');
  }

  function drawTable() {
    if (!cur || $('pk-tbl-wrap').hidden) return; const { D, uid, flt } = cur;
    let K = D.kab.filter((k) => (!uid || k.uid === uid) && (flt !== 'nol' || !k.posko.length));
    if (q) K = K.filter((k) => (short(k.n) + ' ' + k.n + ' ' + UNAME[k.uid]).toUpperCase().includes(q));
    K.sort((a, b) => (a.posko.length ? 1 : 0) - (b.posko.length ? 1 : 0) || (b.near ? b.near.km : 0) - (a.near ? a.near.km : 0) || b.posko.length - a.posko.length || a.n.localeCompare(b.n));
    $('pk-count').textContent = `${f0.format(K.length)} kab/kota`;
    $('pk-tbody').innerHTML = K.map((k) => { const n = k.posko.length;
      return `<tr class="${n ? '' : 'nol'}"><td><b>${esc(short(k.n))}</b></td><td>${esc(UNAME[k.uid])}</td><td class="num">${n ? f0.format(n) : '<span class="pk-zero">0</span>'}</td><td class="num">${n && k.yt ? f0.format(k.yt) : '–'}</td><td class="num">${n ? `${f0.format(k.kec.size)} / ${f0.format(k.nKec)}` : `0 / ${f0.format(k.nKec)}`}</td>
        <td>${n ? '<span class="pk-muted">–</span>' : k.near ? `${esc(k.near.p.nama)} <span class="pk-muted">(${esc(short(k.near.p.kab ? k.near.p.kab.n : ''))})</span>` : '–'}</td><td class="num">${!n && k.near ? `<b>${f1.format(k.near.km)}</b> km` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="pk-muted">Tidak ada kab/kota yang cocok.</td></tr>';
  }

  // ---------- optimasi posko ----------
  let optTab = 'tambah', oq = '';
  $('pk-opt-wrap').addEventListener('change', (e) => { if (e.target.id === 'pk-opt-r') { OPT.R = +e.target.value; render(); } if (e.target.id === 'pk-opt-th') { OPT.TH = +e.target.value; render(); } });
  $('pk-opt-wrap').addEventListener('click', (e) => { const b = e.target.closest('button[data-ot]'); if (b) { optTab = b.dataset.ot; drawOpt(); } });
  $('pk-opt-q').addEventListener('input', (e) => { oq = e.target.value.trim().toUpperCase(); drawOpt(); });
  function drawOpt() {
    if (!cur || $('pk-opt-wrap').hidden) return; const { D, uid } = cur; const O = optim(D);
    const inU = (u) => !uid || u === uid;
    const T = O.tambah.filter((t) => inU(t.g.uid)), H = O.hapus.filter((h) => inU(h.p.uid)), RL = O.relok.filter((r) => inU(r.p.uid));
    const GS = O.GS.filter((g) => inU(g.uid)), PS = D.posko.filter((p) => inU(p.uid));
    const masuk = PS.filter((p) => O.near[p.i].km <= OPT.R).length;
    $('pk-opt-sum').innerHTML = [
      ['Gardu', f0.format(GS.length), `${f0.format(GS.length - T.length)} sudah ada posko ≤ ${OPT.R} km`, ''],
      ['Usulan penambahan posko', f0.format(T.length), 'gardu tanpa posko', 'warn'],
      ['Posko masuk gardu', f0.format(masuk), `dari ${f0.format(PS.length)} posko`, ''],
      ['Posko bisa dihilangkan', f0.format(H.length), `> ${OPT.R} km dari gardu mana pun`, 'bad'],
      ['Posko perlu relokasi', f0.format(RL.length), `< ${OPT.TH} km dari posko lain di gardu yang sama`, 'warn'],
    ].map(([l, v, s, c]) => `<div class="pk-k ${c}"><span>${esc(l)}</span><b>${v}</b><small>${esc(s)}</small></div>`).join('');
    $('pk-opt-uid').innerHTML = '<tr><th>UID</th><th class="num">Gardu</th><th class="num">Usulan tambah</th><th class="num">Posko</th><th class="num">Masuk gardu</th><th class="num">Bisa dihilangkan</th><th class="num">Perlu relokasi</th></tr>' +
      (uid ? [uid] : UIDS).map((u) => { const o = O.per[u]; return `<tr><td><span class="pk-un" style="--uc:${UCOL[u]}"><i></i>${esc(UNAME[u])}</span></td><td class="num">${f0.format(o.gardu)}</td><td class="num">${o.tambah ? `<b class="pk-warn">${f0.format(o.tambah)}</b>` : '–'}</td><td class="num">${f0.format(o.posko)}</td><td class="num">${f0.format(o.masuk)}</td><td class="num">${o.hapus ? `<b class="pk-zero">${f0.format(o.hapus)}</b>` : '–'}</td><td class="num">${o.relok ? `<b class="pk-warn">${f0.format(o.relok)}</b>` : '–'}</td></tr>`; }).join('');
    $('pk-opt-tabs').querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.ot === optTab)); const n = { tambah: T.length, hapus: H.length, relok: RL.length }[b.dataset.ot]; b.querySelector('em').textContent = f0.format(n); });
    const m = (s) => !oq || s.toUpperCase().includes(oq);
    const loc = (p) => [p.kec ? 'Kec. ' + p.kec.n : '', p.kab ? short(p.kab.n) : ''].filter(Boolean).join(', ');
    let head = '', rows = [];
    if (optTab === 'tambah') {
      head = '<th>Gardu</th><th>UID</th><th>UP3 / ULP</th><th>Posko terdekat</th><th class="num">Jarak</th>';
      rows = T.filter((t) => m(t.g.nama + ' ' + UNAME[t.g.uid] + ' ' + t.g.up3 + ' ' + t.g.ulp)).sort((a, b) => b.km - a.km).map((t) => `<tr><td><b>${esc(t.g.nama)}</b></td><td>${esc(UNAME[t.g.uid])}</td><td>${esc([t.g.up3, t.g.ulp].filter(Boolean).join(' / ') || '–')}</td><td>${t.p ? esc(t.p.nama) + ` <span class="pk-muted">(${esc(UNAME[t.p.uid])})</span>` : '–'}</td><td class="num"><b>${f1.format(t.km)}</b> km</td></tr>`);
    } else if (optTab === 'hapus') {
      head = '<th>Posko</th><th>UID</th><th>UP3 / ULP</th><th>Lokasi</th><th>Gardu terdekat</th><th class="num">Jarak</th>';
      rows = H.filter((h) => m(h.p.nama + ' ' + UNAME[h.p.uid] + ' ' + h.p.up3 + ' ' + h.p.ulp + ' ' + loc(h.p))).sort((a, b) => b.km - a.km).map((h) => `<tr><td><b>${esc(h.p.nama)}</b></td><td>${esc(UNAME[h.p.uid])}</td><td>${esc([h.p.up3, h.p.ulp].filter(Boolean).join(' / ') || '–')}</td><td>${esc(loc(h.p) || '–')}</td><td>${h.g ? esc(h.g.nama) : '–'}</td><td class="num"><b>${f1.format(h.km)}</b> km</td></tr>`);
    } else {
      head = '<th>Posko</th><th>UID</th><th>Gardu</th><th>Posko berdekatan</th><th class="num">Jarak</th><th>Usulan relokasi ke gardu tanpa posko</th><th class="num">Jarak</th>';
      rows = RL.filter((r) => m(r.p.nama + ' ' + r.q.nama + ' ' + UNAME[r.p.uid] + ' ' + r.g.nama)).sort((a, b) => a.km - b.km).map((r) => `<tr><td><b>${esc(r.p.nama)}</b></td><td>${esc(UNAME[r.p.uid])}</td><td>${esc(r.g.nama)}</td><td>${esc(r.q.nama)}</td><td class="num">${f1.format(r.km)} km</td><td>${r.to ? esc(r.to.g.nama) : '<span class="pk-muted">tidak ada gardu tanpa posko di UID ini</span>'}</td><td class="num">${r.to ? `<b>${f1.format(r.to.km)}</b> km` : ''}</td></tr>`);
    }
    $('pk-opt-thead').innerHTML = `<tr>${head}</tr>`;
    $('pk-opt-tbody').innerHTML = rows.join('') || `<tr><td colspan="7" class="pk-muted">Tidak ada data.</td></tr>`;
    $('pk-opt-count').textContent = `${f0.format(rows.length)} baris`;
  }

  SSD.onData(render);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cur && !$('posko').hidden) drawMap(); }, 200); });
  new MutationObserver(() => { if (!$('posko').hidden) render(); }).observe($('posko'), { attributes: true, attributeFilter: ['hidden'] });
  render();
})();
