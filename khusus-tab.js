/* Tab Khusus: gangguan harian UID Sumatera Utara dari database Event Padam Penyulang (APKT).
   Data: khusus_sumut = satu baris per tanggal {tgl, bulan, J, G, P, cause: {penyebab: jumlah}, top: [[jam, kode, penyulang, ulp, penyebab, ps], …]}
   - J/G/P   : jumlah No. Laporan unik per kode pada tanggal itu
   - cause   : penyebab gangguan kode J bidang Distribusi
   - top     : 5 padam terlama pada tanggal itu (lama padam dalam jam)
   Dibentuk saat file Event Padam Penyulang diunggah di tab Update Data (upd-core khususMerge). */
(() => {
  const $ = (id) => document.getElementById(id);
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const f0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }), f1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KODE = [['J', 'Kode J', 'Gangguan', '#B3261E'], ['G', 'Kode G', 'Laporan pelanggan', '#E9A23B'], ['P', 'Kode P', 'Pemeliharaan', '#2F6FB2']];
  const LC = ['#B3261E', '#2F6FB2', '#E9A23B', '#4C6E1A', '#7B4FA0', '#00897B'];
  const tglTxt = (t) => { const d = new Date(t + 'T00:00:00'); return `${HARI[d.getDay()]}, ${+t.slice(8)} ${BLN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`; };
  const dur = (j) => { const m = Math.round(j * 60); return m >= 60 ? `${Math.floor(m / 60)} jam ${m % 60} mnt` : `${m} mnt`; };
  const S = { m: null, t: '' };

  function rows() { const d = (window.SSD || window.dash).data('khusus_sumut'); return d && d.status === 'ok' ? d.data || [] : []; }

  function render() {
    const R = rows(); const empty = !R.length;
    $('ks2-empty').hidden = !empty; $('ks2-body').hidden = empty;
    if (empty) { $('ks2-take').textContent = 'Belum ada data harian UID Sumut.'; $('ks2-f-bulan').innerHTML = ''; $('ks2-f-tgl').innerHTML = ''; return; }
    const months = [...new Set(R.map((r) => +r.bulan))].sort((a, b) => a - b);
    if (!months.includes(S.m)) S.m = months[months.length - 1];
    $('ks2-f-bulan').innerHTML = months.map((m) => `<option value="${m}"${m === S.m ? ' selected' : ''}>${BLN[m - 1]} 2026</option>`).join('');
    const MR = R.filter((r) => +r.bulan === S.m);
    if (S.t && !MR.some((r) => r.tgl === S.t)) S.t = '';
    $('ks2-f-tgl').innerHTML = `<option value="">Semua tanggal (${MR.length} hari)</option>` + MR.map((r) => `<option value="${r.tgl}"${r.tgl === S.t ? ' selected' : ''}>${+r.tgl.slice(8)} ${BLN[S.m - 1].slice(0, 3)} · ${f0.format(r.J + r.G + r.P)} laporan</option>`).join('');
    const sel = S.t ? MR.filter((r) => r.tgl === S.t) : MR;
    const per = S.t ? tglTxt(S.t) : `${BLN[S.m - 1]} 2026 (${+MR[0].tgl.slice(8)}–${+MR[MR.length - 1].tgl.slice(8)} ${BLN[S.m - 1]})`;
    const tot = { J: 0, G: 0, P: 0 }; sel.forEach((r) => { tot.J += r.J; tot.G += r.G; tot.P += r.P; });
    const all = tot.J + tot.G + tot.P;
    // penyebab (kode J distribusi) pada pilihan
    const cs = {}; sel.forEach((r) => Object.entries(r.cause || {}).forEach(([c, n]) => { cs[c] = (cs[c] || 0) + n; }));
    const csS = Object.entries(cs).sort((a, b) => b[1] - a[1]); const csT = csS.reduce((a, x) => a + x[1], 0);
    // padam terlama
    const top = sel.flatMap((r) => (r.top || []).map((x) => ({ tgl: r.tgl, jam: x[0], kode: x[1], peny: x[2], ulp: x[3], cause: x[4], ps: x[5] }))).sort((a, b) => b.jam - a.jam).slice(0, S.t ? 5 : 10);
    $('ks2-take').innerHTML = `${esc(per)}: <b>${f0.format(all)} laporan</b> — kode J ${f0.format(tot.J)}, kode G ${f0.format(tot.G)}, kode P ${f0.format(tot.P)}.` +
      (csS.length ? ` Penyebab gangguan terbanyak <b>${esc(csS[0][0])}</b> (${f0.format(csS[0][1])} dari ${f0.format(csT)} gangguan kode J distribusi).` : '') +
      (top.length ? ` Padam terlama ${esc(dur(top[0].jam))} di penyulang ${esc(top[0].peny || '–')}.` : '');
    $('ks2-kpi').innerHTML = KODE.map(([k, t, ket, c]) => `<div class="ss-tile"><div class="ss-tile-label"><i class="ks2-dot" style="background:${c}"></i>${t} · ${ket}</div><div class="ss-big">${f0.format(tot[k])}<span class="ss-unit">laporan</span></div><div class="ss-tile-sub">${all ? f1.format(tot[k] / all * 100) : '0'}% dari ${f0.format(all)} laporan</div></div>`).join('');
    pie(tot, all); longest(top); line(MR, csS);
  }

  // ---------- pie kode J / G / P ----------
  function pie(tot, all) {
    const R0 = 86, r0 = 52, cx = 100, cy = 100; let a0 = -Math.PI / 2, h = '';
    const pt = (a, r) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    KODE.forEach(([k, t, , c]) => {
      const v = tot[k]; if (!v) return; const a1 = a0 + (v / all) * Math.PI * 2 - (v === all ? 1e-4 : 0);
      const [x0, y0] = pt(a0, R0), [x1, y1] = pt(a1, R0), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0), L = a1 - a0 > Math.PI ? 1 : 0;
      h += `<path d="M${x0},${y0} A${R0},${R0} 0 ${L} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${L} 0 ${x3},${y3} Z" fill="${c}"><title>${t}: ${f0.format(v)} (${f1.format(v / all * 100)}%)</title></path>`;
      a0 = a1;
    });
    h += `<text x="${cx}" y="${cy - 4}" text-anchor="middle" class="ks2-pv">${f0.format(all)}</text><text x="${cx}" y="${cy + 16}" text-anchor="middle" class="ks2-pl">laporan</text>`;
    $('ks2-pie').innerHTML = all ? `<svg viewBox="0 0 200 200" role="img" aria-label="Komposisi kode J, G, P">${h}</svg>` : '<p class="ss-note">Tidak ada laporan.</p>';
    $('ks2-pie-leg').innerHTML = KODE.map(([k, t, ket, c]) => `<li><i class="ks2-dot" style="background:${c}"></i><b>${t}</b> <span>${ket}</span><em>${f0.format(tot[k])} · ${all ? f1.format(tot[k] / all * 100) : '0'}%</em></li>`).join('');
  }

  // ---------- durasi padam terlama ----------
  function longest(top) {
    $('ks2-long-sub').textContent = S.t ? '5 padam terlama pada tanggal terpilih' : '10 padam terlama pada bulan terpilih';
    $('ks2-long').innerHTML = top.length ? `<thead><tr><th>#</th>${S.t ? '' : '<th>Tanggal</th>'}<th>Penyulang</th><th>ULP</th><th>Kode</th><th>Penyebab</th><th class="num">Durasi</th></tr></thead><tbody>` +
      top.map((x, i) => `<tr><td>${i + 1}</td>${S.t ? '' : `<td>${+x.tgl.slice(8)} ${BLN[+x.tgl.slice(5, 7) - 1].slice(0, 3)}</td>`}<td><b>${esc(x.peny || '–')}</b></td><td>${esc(x.ulp || '–')}</td><td><span class="ks2-kd ks2-kd-${esc(x.kode)}">${esc(x.kode)}${x.ps ? ' · ' + esc(x.ps.charAt(0) + x.ps.slice(1).toLowerCase()) : ''}</span></td><td>${esc(x.cause || '–')}</td><td class="num"><b>${esc(dur(x.jam))}</b></td></tr>`).join('') + '</tbody>'
      : '<tbody><tr><td class="ss-note">Data lama padam tidak ada di file yang diunggah.</td></tr></tbody>';
  }

  // ---------- line chart penyebab dominan per hari ----------
  function line(MR, csS) {
    // 5 penyebab terbanyak sebulan (bukan hanya tanggal terpilih), supaya garis bisa dibandingkan antar hari
    const mc = {}; MR.forEach((r) => Object.entries(r.cause || {}).forEach(([c, n]) => { mc[c] = (mc[c] || 0) + n; }));
    const TOP = Object.entries(mc).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
    const el = $('ks2-line');
    if (!TOP.length) { el.innerHTML = '<p class="ss-note">Tidak ada penyebab gangguan kode J distribusi pada bulan ini.</p>'; $('ks2-line-leg').innerHTML = ''; return; }
    const days = new Date(2026, S.m, 0).getDate(); const by = new Map(MR.map((r) => [+r.tgl.slice(8), r]));
    const ser = TOP.map((c) => [...Array(days)].map((_, i) => { const r = by.get(i + 1); return r ? (r.cause || {})[c] || 0 : null; }));
    const W = 1200, H = 300, L = 34, Rr = 12, T = 12, B = 28, mx = Math.max(1, ...ser.flat().filter((v) => v != null));
    const step = mx <= 5 ? 1 : Math.ceil(mx / 5); const top = Math.ceil(mx / step) * step;
    const X = (d) => L + (d - 1) / Math.max(1, days - 1) * (W - L - Rr), Y = (v) => T + (1 - v / top) * (H - T - B);
    let h = '';
    for (let v = 0; v <= top; v += step) h += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" class="ks2-grid"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" class="ks2-ax">${v}</text>`;
    for (let d = 1; d <= days; d++) if (d === 1 || d % 5 === 0 || d === days) h += `<text x="${X(d)}" y="${H - 8}" text-anchor="middle" class="ks2-ax">${d}</text>`;
    if (S.t) { const d = +S.t.slice(8); h += `<rect x="${X(d) - 7}" y="${T}" width="14" height="${H - T - B}" class="ks2-sel"/>`; }
    ser.forEach((a, i) => {
      let p = '', on = false; a.forEach((v, d) => { if (v == null) { on = false; return; } p += `${on ? 'L' : 'M'}${X(d + 1)},${Y(v)}`; on = true; });
      h += `<path d="${p}" fill="none" stroke="${LC[i]}" stroke-width="2.2" stroke-linejoin="round"/>`;
      a.forEach((v, d) => { if (v != null && v > 0) h += `<circle cx="${X(d + 1)}" cy="${Y(v)}" r="2.6" fill="${LC[i]}"><title>${esc(TOP[i])} · ${d + 1} ${BLN[S.m - 1]}: ${v}</title></circle>`; });
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Penyebab gangguan dominan per hari">${h}</svg>`;
    const sel = S.t ? (MR.find((r) => r.tgl === S.t) || {}).cause || {} : null;
    $('ks2-line-leg').innerHTML = TOP.map((c, i) => `<span><i class="ks2-sw" style="background:${LC[i]}"></i>${esc(c)} <em>${f0.format(mc[c])}${sel ? ` · tgl ${+S.t.slice(8)}: ${f0.format(sel[c] || 0)}` : ''}</em></span>`).join('');
  }

  $('ks2-f-bulan').addEventListener('change', (e) => { S.m = +e.target.value; S.t = ''; render(); });
  $('ks2-f-tgl').addEventListener('change', (e) => { S.t = e.target.value; render(); });
  (window.SSD || window.dash).onData(render);
})();
