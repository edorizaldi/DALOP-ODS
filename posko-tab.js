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
  const LAZY = ['posko_yantek', 'wilayah_kab', 'wilayah_kec'];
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

  // ---------- interaksi ----------
  const set = (o) => dash.setParams(o);
  // daftar kab/kota: tersembunyi sampai link di bawah panel UID diklik
  const showList = (on, scroll) => { const w = $('pk-tbl-wrap'); w.hidden = !on; const l = $('pk-listlink'); if (l) { l.setAttribute('aria-expanded', String(on)); l.firstChild.textContent = (on ? 'Sembunyikan' : 'Lihat') + ' daftar kabupaten/kota' + (cur && cur.uid ? ' ' + UNAME[cur.uid] : '') + ' →'; } if (on) { drawTable(); if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  $('pk-uid').addEventListener('click', (e) => { if (e.target.closest('#pk-listlink')) { showList($('pk-tbl-wrap').hidden, true); return; } const b = e.target.closest('button[data-u]'); if (b) set({ pk_uid: b.dataset.u || null }); });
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
      `<button type="button" class="pk-listlink" id="pk-listlink" aria-controls="pk-tbl-wrap" aria-expanded="${!$('pk-tbl-wrap').hidden}">${$('pk-tbl-wrap').hidden ? 'Lihat daftar kabupaten/kota' : 'Sembunyikan daftar kabupaten/kota'}${uid ? ' ' + esc(UNAME[uid]) : ''} →</button>`;
    $('pk-filter').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v || '') === flt)));
    drawMap(); drawTable();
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
    const { D, uid } = cur; const box = $('pk-map');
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
      h += '<g class="pt">' + D.posko.filter((p) => p.kab && p.uid === u).map((p) => { const [x, y] = P([p.lon, p.lat]); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${uid ? 3.4 : 2.6}" data-p="${p.i}"/>`; }).join('') + '</g>';
      if (!uid) { const [lx, ly] = P(ULAB[u]); h += `<text class="ul" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc(UNAME[u])}</text>`; }
      h += '</g>';
    });
    h += '</svg>';
    box.innerHTML = h + '<div class="pk-tip" hidden></div>';
    tipEl = box.querySelector('.pk-tip');
    const svg = box.querySelector('svg');
    const kabById = new Map(D.kab.map((x) => [x.id, x]));
    svg.addEventListener('mousemove', (e) => {
      const c = e.target.closest('circle[data-p]'), pth = e.target.closest('path[data-k]'); let head = '', rows = [];
      if (c) { const p = D.posko[+c.dataset.p]; head = p.nama; rows = [['UID', UNAME[p.uid]], ['UP3 / ULP', [p.up3, p.ulp].filter(Boolean).join(' / ') || '–'], ['Yantek', p.yt ? f0.format(p.yt) : '–'], ['Lokasi', [p.kec ? 'Kec. ' + p.kec.n : '', short(p.kab.n)].filter(Boolean).join(', ')]]; }
      else if (pth) { const t = kabTip(kabById.get(pth.dataset.k)); head = t[0]; rows = t[1].map((r) => [r[1], r[2]]); }
      else { tipEl.hidden = true; return; }
      tipEl.innerHTML = `<b>${esc(head)}</b>` + rows.map(([a, b]) => `<div><span>${esc(a)}</span>${esc(b)}</div>`).join('');
      const r = box.getBoundingClientRect(); tipEl.hidden = false;
      const tw = tipEl.offsetWidth, th = tipEl.offsetHeight; let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
      if (x + tw > r.width) x = e.clientX - r.left - tw - 14; if (y + th > r.height) y = Math.max(0, e.clientY - r.top - th - 14);
      tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
    });
    svg.addEventListener('mouseleave', () => { tipEl.hidden = true; });
    svg.addEventListener('click', (e) => {
      const g = e.target.closest('.ug'), pth = e.target.closest('path[data-k]');
      if (!uid && g) { set({ pk_uid: g.dataset.u }); return; }
      if (uid && pth) { const x = kabById.get(pth.dataset.k); $('pk-search').value = short(x.n); q = short(x.n).toUpperCase(); showList(true, true); }
    });
    $('pk-legend').innerHTML = uid
      ? '<b>Jumlah posko per kab/kota</b>' + LEG.map(([n, l]) => `<span><i style="background:${COL(n)}"></i>${l}</span>`).join('') + '<span><i class="dot"></i>Posko yantek</span>'
      : UIDS.map((u) => `<span><i style="background:${UCOL[u]}"></i>${esc(UNAME[u])}</span>`).join('') + '<span><i class="dot"></i>Posko (saat UID disorot)</span><span><i style="background:var(--color-bad)"></i>Kab/kota tanpa posko</span>';
    $('pk-note').textContent = (uid ? 'Arahkan kursor ke kab/kota untuk jumlah posko atau posko terdekat; klik kab/kota untuk melihatnya di daftar kab/kota.' : 'Arahkan kursor ke wilayah UID (atau ke baris UID di kanan) untuk menampilkan lokasi posko dan kab/kota tanpa posko; klik UID untuk memperbesar.') + (D.tanpaKab.length ? ` ${D.tanpaKab.length} titik posko berada di luar batas kab/kota Sumkal dan tidak dihitung.` : '');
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

  SSD.onData(render);
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cur && !$('posko').hidden) drawMap(); }, 200); });
  new MutationObserver(() => { if (!$('posko').hidden) render(); }).observe($('posko'), { attributes: true, attributeFilter: ['hidden'] });
  render();
})();
