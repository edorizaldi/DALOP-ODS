// Toolbar filter menempel: saat kelompok filter halaman tergulir ke atas header, toolbar filter ringkas muncul tepat di
// bawah header. Toolbar menyalin kontrol asli (chip, tab overview, select, kotak cari) dan meneruskan setiap perubahan ke
// kontrol asli, sehingga keduanya selalu sama. Bila halaman punya beberapa kelompok filter, yang tampil adalah kelompok
// terakhir yang sudah dilewati saat menggulir.
(() => {
  const TABS = ['saidi', 'gangguan', 'kc', 'dp', 'workplan', 'anomali', 'hi', 'hirarki'];
  const $ = (id) => document.getElementById(id);
  const head = $('ss-head'), top = $('topbar');
  if (!head || !top) return;
  const wide = window.matchMedia ? window.matchMedia('(min-width: 52.01rem)') : { matches: true };
  const bar = document.createElement('div');
  bar.className = 'ss-fbar'; bar.id = 'ss-fbar'; bar.hidden = true;
  bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Filter halaman');
  const inner = document.createElement('div'); inner.className = 'ss-fbar-in'; bar.append(inner);
  head.append(bar);

  const vis = (el) => !!(el && el.offsetParent && !el.closest('[hidden]'));
  const rowItems = (root) => [...root.querySelectorAll('.ss-frow')].filter(vis).map((r) => ({ label: (r.querySelector('.ss-flabel') || {}).textContent || '', el: r.querySelector('.ss-chips, select') })).filter((x) => x.el);
  const byId = (id, label) => { const el = $(id); return vis(el) ? [{ label, el }] : []; };
  // kelompok filter per halaman: anchor = elemen yang harus lewat ke atas header, items = kontrol yang disalin
  const ZONES = {
    anomali: () => { const f = $('hi-filter'); return vis(f) ? [{ anchor: $('hi-an-ctl'), items: [...rowItems(f), ...byId('hi-an-tabs', 'Overview'), ...(vis($('hi-an-masuk')) ? rowItems($('hi-an-ctl')) : [])] }] : []; },
    hirarki: () => {
      const z = []; const u = $('hxm-f-uid');
      if (vis(u)) z.push({ anchor: u.parentElement, items: [...byId('hxm-f-uid', 'Unit (UID)'), ...byId('hxm-f-tipe', 'Tipe aset'), ...byId('hxm-q', 'Cari')] });
      const f = [...document.querySelectorAll('#ss-shell [data-tab~="hirarki"] .ss-filters')].find(vis);
      if (f) z.push({ anchor: f, items: rowItems(f) });
      return z;
    },
  };
  const curTab = () => (window.dash && dash.params().tab) || 'saidi';
  const zones = () => {
    const t = curTab(); if (!TABS.includes(t)) return [];
    if (ZONES[t]) return ZONES[t]().filter((z) => z.anchor && z.items.length);
    return [...document.querySelectorAll('#ss-shell [data-tab] .ss-filters')].filter((f) => vis(f) && f.closest('[data-tab]').dataset.tab.split(' ').includes(t)).map((f) => ({ anchor: f, items: rowItems(f) })).filter((z) => z.items.length);
  };

  let cur = null, sig = '', obs = [], raf = 0;
  const watch = () => {
    obs.forEach((o) => o.disconnect()); obs = [];
    if (!cur) return;
    cur.items.forEach(({ el }) => { const o = new MutationObserver(schedule); o.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-selected', 'disabled', 'hidden'] }); obs.push(o); el.addEventListener('change', schedule); el.addEventListener('input', schedule); });
  };
  function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!bar.hidden && !bar.contains(document.activeElement && document.activeElement.tagName !== 'BUTTON' ? document.activeElement : null)) render(); }); }

  function render() {
    inner.replaceChildren();
    if (!cur) return;
    cur.items.forEach(({ label, el }) => {
      const g = document.createElement('div'); g.className = 'ss-fbar-g';
      const lab = document.createElement('span'); lab.className = 'ss-fbar-l'; lab.textContent = label; g.append(lab);
      if (el.tagName === 'SELECT') {
        const s = document.createElement('select'); s.className = 'ss-fbar-s'; s.setAttribute('aria-label', el.getAttribute('aria-label') || label);
        [...el.options].forEach((o) => { const n = document.createElement('option'); n.value = o.value; n.textContent = o.textContent; n.disabled = o.disabled; s.append(n); });
        s.value = el.value;
        s.addEventListener('change', () => { el.value = s.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); schedule(); });
        g.append(s);
      } else if (el.tagName === 'INPUT') {
        const s = document.createElement('input'); s.type = 'search'; s.className = 'ss-fbar-s ss-fbar-q'; s.value = el.value; s.placeholder = el.placeholder || label; s.setAttribute('aria-label', el.getAttribute('aria-label') || label);
        s.addEventListener('input', () => { el.value = s.value; el.dispatchEvent(new Event('input', { bubbles: true })); });
        s.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
        g.append(s);
      } else {
        const seg = document.createElement('div'); seg.className = 'ss-fbar-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', label);
        el.querySelectorAll('button').forEach((b) => {
          if (b.hidden) return;
          const c = document.createElement('button'); c.type = 'button'; c.className = 'ss-fbar-c'; c.textContent = b.textContent.trim();
          if (b.title) c.title = b.title;
          const on = b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true';
          c.setAttribute('aria-pressed', on ? 'true' : 'false'); c.disabled = b.disabled;
          c.addEventListener('click', () => { b.click(); setTimeout(() => { update(true); }, 0); });
          seg.append(c);
        });
        g.append(seg);
      }
      inner.append(g);
    });
  }

  function update(force) {
    let pick = null;
    if (wide.matches) { const lim = top.getBoundingClientRect().bottom + 4; zones().forEach((z) => { if (z.anchor.getBoundingClientRect().bottom < lim) pick = z; }); }
    const s = pick ? pick.items.map((i) => i.el.id || i.label).join('|') : '';
    if (s !== sig || force === true) { sig = s; cur = pick; watch(); if (pick) render(); }
    bar.hidden = !pick;
    head.classList.toggle('has-fbar', !!pick);
  }
  window.addEventListener('scroll', () => update(), { passive: true });
  window.addEventListener('resize', () => update());
  if (wide.addEventListener) wide.addEventListener('change', () => update());
  if (window.dash && dash.onData) dash.onData(() => setTimeout(update, 0));
  document.addEventListener('click', () => setTimeout(update, 0), true);
  update();
})();
