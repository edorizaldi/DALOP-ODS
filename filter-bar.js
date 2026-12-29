// Toolbar filter menempel (menu Bulanan): saat panel filter halaman tergulir ke atas header, toolbar filter ringkas
// muncul tepat di bawah header. Toolbar membaca panel filter asli (chip .ss-chip dan select), dan setiap pilihan di toolbar
// meneruskan klik/ubah ke kontrol asli, sehingga keduanya selalu sama.
(() => {
  const TABS = ['saidi', 'gangguan', 'kc', 'dp', 'workplan'];
  const head = document.getElementById('ss-head'), top = document.getElementById('topbar');
  if (!head || !top) return;
  const wide = window.matchMedia ? window.matchMedia('(min-width: 52.01rem)') : { matches: true };
  const bar = document.createElement('div');
  bar.className = 'ss-fbar'; bar.id = 'ss-fbar'; bar.hidden = true;
  bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Filter halaman');
  const inner = document.createElement('div'); inner.className = 'ss-fbar-in'; bar.append(inner);
  head.append(bar);
  let src = null, mo = null, raf = 0;

  const curTab = () => { const t = (window.dash && dash.params().tab) || 'saidi'; return t; };
  const panel = () => {
    if (!TABS.includes(curTab())) return null;
    return [...document.querySelectorAll('#ss-shell [data-tab] .ss-filters')].find((f) => f.offsetParent && f.closest('[data-tab]') && !f.closest('[data-tab]').hidden) || null;
  };

  function render() {
    inner.replaceChildren();
    if (!src) return;
    src.querySelectorAll('.ss-frow').forEach((row) => {
      const chips = row.querySelector('.ss-chips'), sel = row.querySelector('select');
      if (!chips && !sel) return;
      const g = document.createElement('div'); g.className = 'ss-fbar-g';
      const lab = document.createElement('span'); lab.className = 'ss-fbar-l'; lab.textContent = (row.querySelector('.ss-flabel') || {}).textContent || '';
      g.append(lab);
      if (chips) {
        const seg = document.createElement('div'); seg.className = 'ss-fbar-seg'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', lab.textContent);
        chips.querySelectorAll('button').forEach((b) => {
          const c = document.createElement('button'); c.type = 'button'; c.className = 'ss-fbar-c'; c.textContent = b.textContent;
          if (b.title) c.title = b.title;
          c.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'true' : 'false');
          c.disabled = b.disabled;
          c.addEventListener('click', () => { b.click(); schedule(); });
          seg.append(c);
        });
        g.append(seg);
      } else {
        const s = document.createElement('select'); s.className = 'ss-fbar-s'; s.setAttribute('aria-label', sel.getAttribute('aria-label') || lab.textContent);
        [...sel.options].forEach((o) => { const n = document.createElement('option'); n.value = o.value; n.textContent = o.textContent; n.disabled = o.disabled; s.append(n); });
        s.value = sel.value;
        s.addEventListener('change', () => { sel.value = s.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); schedule(); });
        g.append(s);
      }
      inner.append(g);
    });
  }
  function schedule() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!bar.hidden) render(); }); }

  function update() {
    const f = wide.matches ? panel() : null;
    let show = false;
    if (f) { const lim = top.getBoundingClientRect().bottom; show = f.getBoundingClientRect().bottom < lim + 4; }
    if (f !== src) {
      if (mo) mo.disconnect();
      src = f;
      if (src) { mo = new MutationObserver(schedule); mo.observe(src, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'class', 'disabled'] }); src.addEventListener('change', schedule); }
    }
    if (show && bar.hidden) render();
    bar.hidden = !show;
    head.classList.toggle('has-fbar', show);
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if (wide.addEventListener) wide.addEventListener('change', update);
  if (window.dash && dash.onData) dash.onData(() => setTimeout(update, 0));
  document.addEventListener('click', () => setTimeout(update, 0), true);
  update();
})();
