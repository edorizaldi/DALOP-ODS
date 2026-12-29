// Panel "Sorotan": paragraf penjelasan singkat di samping tabel/grafik (kalimat utama tebal + paragraf fakta; angka bertanda warna).
// SSInsight.render(el, { lead: parts, facts: [{ tone: 'bad'|'ok'|'info', parts }] })
// parts = daftar teks; ['b', teks] untuk tebal, ['bad', teks] / ['ok', teks] untuk angka berwarna.
(() => {
  const IC = {
    head: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/></svg>',
    bad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11v6M12 7.5v.5"/></svg>',
  };
  const fill = (el, parts) => (parts || []).forEach((p) => {
    if (p == null || p === '') return;
    if (typeof p === 'string') { el.append(p); return; }
    const b = document.createElement('b'); b.textContent = (p[0] === 'bad' ? '▲\u00a0' : p[0] === 'ok' ? '▼\u00a0' : '') + p[1]; if (p[0] !== 'b') b.className = 'ss-ins-' + p[0]; el.append(b);
  });
  function render(el, o) {
    if (!el) return;
    if (!o || !o.lead) { el.hidden = true; el.replaceChildren(); return; }
    el.hidden = false; el.classList.add('ss-ins'); el.setAttribute('role', 'note'); el.setAttribute('aria-label', 'Sorotan');
    const hd = document.createElement('div'); hd.className = 'ss-ins-hd';
    const ic = document.createElement('span'); ic.className = 'ss-ins-ic'; ic.innerHTML = IC.head;
    const k = document.createElement('span'); k.className = 'ss-ins-k'; k.textContent = 'Sorotan';
    hd.append(ic, k);
    const lead = document.createElement('p'); lead.className = 'ss-ins-lead'; fill(lead, o.lead);
    const out = [hd, lead];
    const facts = (o.facts || []).filter((f) => f && f.parts && f.parts.length);
    if (facts.length) { const p = document.createElement('p'); p.className = 'ss-ins-p'; facts.forEach((f, i) => { if (i) p.append(' '); fill(p, f.parts); }); out.push(p); }
    el.replaceChildren(...out);
    el.querySelectorAll('.ss-ins-lead, .ss-ins-p').forEach(split);
    watch(el); fit(el);
    if (el.classList.contains('is-on')) type(el, 900);
  }
  // efek mesin ketik: setiap huruf dibungkus span (tata letak tetap), lalu dimunculkan satu per satu dengan kursor berkedip
  function split(node) {
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); const list = [];
    while (walk.nextNode()) list.push(walk.currentNode);
    list.forEach((t) => { const f = document.createDocumentFragment(); for (const c of t.nodeValue) { const sp = document.createElement('span'); sp.className = 'ss-ch'; sp.textContent = c; f.append(sp); } t.replaceWith(f); });
  }
  const timers = new WeakMap();
  function type(el, minMs) {
    const ch = [...el.querySelectorAll('.ss-ch')]; if (!ch.length) return;
    cancelAnimationFrame(timers.get(el));
    if (reduce) { ch.forEach((c) => c.classList.add('on')); return; }
    ch.forEach((c) => c.classList.remove('on', 'cur'));
    const dur = Math.max(minMs || 1200, Math.min(3200, ch.length * 16)); let t0 = 0, k = 0;
    const step = (ts) => {
      if (!t0) t0 = ts; const n = Math.min(ch.length, Math.ceil(((ts - t0) / dur) * ch.length));
      if (k) ch[k - 1].classList.remove('cur');
      for (; k < n; k++) ch[k].classList.add('on');
      if (k < ch.length) { ch[k - 1] && ch[k - 1].classList.add('cur'); timers.set(el, requestAnimationFrame(step)); }
      else { ch[k - 1].classList.add('cur', 'end'); }
    };
    timers.set(el, requestAnimationFrame(step));
  }
  // muncul saat bagian tabel/grafik terlihat di layar
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canIO = 'IntersectionObserver' in window && !reduce;
  const seen = new WeakSet();
  function watch(el) {
    if (seen.has(el)) return; seen.add(el);
    const row = el.closest('.ss-insrow') || el.parentElement || el;
    if (!canIO) { el.classList.add('is-on'); el.querySelectorAll('.ss-ch').forEach((c) => c.classList.add('on')); }
    else { const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { el.classList.add('is-on'); type(el); o.disconnect(); } }), { threshold: 0.2, rootMargin: '0px 0px -10% 0px' }); o.observe(row); }
    const main = row && row.querySelector(':scope > .ss-insmain, :scope > .ss-note');
    if (main && 'ResizeObserver' in window) new ResizeObserver(() => fit(el)).observe(main);
  }
  // ukuran teks menyesuaikan tinggi tabel/grafik di sampingnya (13-25 px), agar tidak ada ruang kosong
  function fit(el) {
    const row = el.parentElement;
    el.style.removeProperty('--ins-fs');
    if (!row || !row.classList.contains('ss-insrow') || el.hidden) return;
    const main = row.querySelector(':scope > .ss-insmain, :scope > .ss-note');
    if (!main || getComputedStyle(row).gridTemplateColumns.split(' ').length < 2) return;
    const target = main.getBoundingClientRect().height; if (!target) return;
    let lo = 13, hi = 25, best = 13;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; el.style.setProperty('--ins-fs', mid + 'px'); if (el.scrollHeight <= target) { best = mid; lo = mid; } else hi = mid; }
    el.style.setProperty('--ins-fs', best.toFixed(1) + 'px');
  }
  window.addEventListener('resize', () => document.querySelectorAll('.ss-ins:not([hidden])').forEach(fit));
  window.SSInsight = { render, fit };
})();
