// Kotak "Sorotan": paragraf penjelasan singkat di atas tabel (kalimat utama + 2-3 poin fakta bertanda warna).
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
    const b = document.createElement('b'); b.textContent = p[1]; if (p[0] !== 'b') b.className = 'ss-ins-' + p[0]; el.append(b);
  });
  function render(el, o) {
    if (!el) return;
    if (!o || !o.lead) { el.hidden = true; el.replaceChildren(); return; }
    el.hidden = false; el.className = 'ss-ins'; el.setAttribute('role', 'note'); el.setAttribute('aria-label', 'Sorotan');
    const ic = document.createElement('span'); ic.className = 'ss-ins-ic'; ic.innerHTML = IC.head;
    const body = document.createElement('div'); body.className = 'ss-ins-b';
    const k = document.createElement('span'); k.className = 'ss-ins-k'; k.textContent = 'Sorotan';
    const lead = document.createElement('p'); lead.className = 'ss-ins-lead'; fill(lead, o.lead);
    body.append(k, lead);
    const facts = (o.facts || []).filter((f) => f && f.parts && f.parts.length);
    if (facts.length) {
      const ul = document.createElement('ul'); ul.className = 'ss-ins-f';
      facts.forEach((f) => { const li = document.createElement('li'); li.className = 'ss-ins-' + (f.tone || 'info'); const i = document.createElement('i'); i.innerHTML = IC[f.tone] || IC.info; const s = document.createElement('span'); fill(s, f.parts); li.append(i, s); ul.append(li); });
      body.append(ul);
    }
    el.replaceChildren(ic, body);
    el.classList.remove('ss-ins-in'); void el.offsetWidth; el.classList.add('ss-ins-in');
  }
  window.SSInsight = { render };
})();
