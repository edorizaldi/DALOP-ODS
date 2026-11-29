// Peran pengguna dari login Cloudflare Access.
// - Email di SS_CONFIG.admins: boleh masuk mode admin (tetap perlu password admin untuk membuka token GitHub).
// - Email lain: pembaca. Tombol admin dan menu unggah disembunyikan, sesi admin yang tersisa dihapus.
// - Bila identitas Access tidak bisa dibaca (mis. dibuka di komputer sendiri, bukan lewat Cloudflare), perilaku lama dipakai.
// Penegakan yang sebenarnya ada di Cloudflare Access (admin-keys.js dan admin-setup hanya untuk email admin) dan token GitHub.
(() => {
  'use strict';
  const CFG = window.SS_CONFIG || {};
  const ADMINS = (CFG.admins || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean);
  const KEY = 'ss-role-s';
  const root = document.documentElement;
  const ss = {
    get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* abaikan */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* abaikan */ } },
  };
  const css = document.createElement('style');
  css.textContent = `html.ss-reader #ss-admin, html.ss-reader #tab-update, html.ss-reader #h-btn-update, html.ss-reader #ks-btn-update, html.ss-reader #h-upload, html.ss-reader #ks-upload, html.ss-reader [data-admin-only] { display: none !important; }`;
  document.head.appendChild(css);

  // info = { email, role: 'admin' | 'reader' | 'open' }
  function apply(info) {
    root.classList.toggle('ss-reader', info.role === 'reader');
    root.classList.toggle('ss-admin-ok', info.role === 'admin');
    if (info.role === 'reader') {
      // pembaca tidak boleh membawa sesi admin
      if (ss.get('ss-gh-token-s')) { ss.del('ss-gh-token-s'); ss.del('ss-admin-name-s'); if (window.SSAdmin) { location.reload(); return info; } }
      const leaveUpdate = () => { const d = window.dash; if (d && d.params && d.params().tab === 'update') d.setParams({ tab: 'saidi' }); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', leaveUpdate); else leaveUpdate();
    }
    return info;
  }
  const roleOf = (email) => (!email ? 'open' : ADMINS.includes(email.toLowerCase()) ? 'admin' : 'reader');

  let cached = null; try { cached = JSON.parse(ss.get(KEY) || 'null'); } catch (e) { cached = null; }
  if (cached && cached.email) apply(cached);

  const ready = fetch('/cdn-cgi/access/get-identity', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const email = j && typeof j.email === 'string' ? j.email : '';
      const info = { email, role: roleOf(email) };
      if (email) ss.set(KEY, JSON.stringify(info)); else ss.del(KEY);
      return apply(info);
    })
    .catch(() => apply(cached && cached.email ? cached : { email: '', role: 'open' }));

  window.SSRole = {
    ready,
    isReader: () => root.classList.contains('ss-reader'),
    logoutUrl: '/cdn-cgi/access/logout',
  };
})();
