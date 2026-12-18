'use strict';
// Pengisi & penangkap sandi, berjalan di setiap frame halaman web (situs https atau localhost saja).
// - Saat pengguna mengirim form login, kirim username+sandi ke proses utama (yang memutuskan menawarkan simpan).
// - Saat pengguna mengklik kolom login, tampilkan daftar akun tersimpan; sandi baru diambil setelah KLIK ASLI pada pilihan.
// Sandi tidak pernah ditaruh di halaman sebelum pengguna memilih, dan proses utama hanya memberikannya ke asal (origin) yang sama persis.
const { ipcRenderer } = require('electron');

try {
  const secure = location.protocol === 'https:' || (location.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  if (secure) (() => {
    const isVisible = (el) => {
      try {
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
      } catch (e) { return false; }
    };
    const TEXTY = 'input:not([type]),input[type=text],input[type=email],input[type=tel]';
    const passFields = (root) => [...(root || document).querySelectorAll('input[type=password]')].filter(isVisible);
    // kolom nama pengguna = kolom teks terdekat sebelum kolom sandi (dalam form yang sama bila ada)
    function userFieldFor(pw) {
      const scope = pw.form || document;
      let best = null;
      for (const el of scope.querySelectorAll(TEXTY)) {
        if (el === pw || !isVisible(el) || el.disabled) continue;
        if (el.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING) best = el;
      }
      return best;
    }
    const setVal = (el, v) => {
      if (!el) return;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    /* ---------- tangkap pengiriman form ---------- */
    let lastKey = '', lastAt = 0;
    function grab(scope) {
      const filled = passFields(scope).filter((p) => p.value);
      if (!filled.length) return;
      const pw = filled.find((p) => /new-password/.test(p.autocomplete)) || filled[0];
      const uf = userFieldFor(pw);
      const username = uf ? uf.value.trim() : '';
      const key = username + '\u0000' + pw.value;
      if (key === lastKey && Date.now() - lastAt < 2000) return;
      lastKey = key; lastAt = Date.now();
      ipcRenderer.send('pw:submit', { username, password: pw.value });
      // login satu-halaman (tanpa pindah URL): bila kolom sandi lenyap, beri tahu proses utama
      let n = 0;
      const iv = setInterval(() => {
        if (++n > 16) return clearInterval(iv);
        if (!pw.isConnected || !isVisible(pw)) { clearInterval(iv); ipcRenderer.send('pw:gone'); }
      }, 500);
    }
    document.addEventListener('submit', (e) => { if (e.isTrusted) grab(e.target); }, true);
    document.addEventListener('click', (e) => {
      if (!e.isTrusted || e.button !== 0) return;
      const t = e.target && e.target.closest ? e.target.closest('button,input[type=submit],input[type=button],[role=button],a') : null;
      if (t) grab(t.form || document);
    }, true);
    document.addEventListener('keydown', (e) => {
      if (e.isTrusted && e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') grab(e.target.form || document);
    }, true);

    // halaman ini memuat form login: dipakai proses utama untuk membedakan login gagal (form muncul lagi) dari berhasil
    const seen = () => { if (passFields().length) ipcRenderer.send('pw:formseen'); };
    document.addEventListener('DOMContentLoaded', () => { seen(); setTimeout(seen, 700); });

    /* ---------- daftar akun tersimpan di bawah kolom login ---------- */
    let host = null;
    const hide = () => { if (host) { host.remove(); host = null; } };
    const CSS = ':host{all:initial}.box{font:12.5px/1.3 system-ui,"Segoe UI",sans-serif;color:#f6eef4;background:#3a2836;border:1px solid rgba(255,255,255,.14);' +
      'border-radius:10px;box-shadow:0 6px 22px rgba(0,0,0,.45);padding:4px;min-width:200px;max-width:360px}' +
      '.h{font-size:10.5px;opacity:.6;padding:4px 8px 3px}.it{padding:7px 8px;border-radius:7px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.it:hover{background:rgba(255,255,255,.14)}';
    function show(anchor, list, pwEl, userEl) {
      hide();
      const r = anchor.getBoundingClientRect();
      host = document.createElement('div');
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:' + Math.max(4, r.left) + 'px;top:' + (r.bottom + 3) + 'px;min-width:' + Math.round(r.width) + 'px';
      const root = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style'); style.textContent = CSS;
      const box = document.createElement('div'); box.className = 'box';
      const h = document.createElement('div'); h.className = 'h'; h.textContent = 'Sandi tersimpan · Tic';
      box.append(h);
      list.forEach((c) => {
        const it = document.createElement('div'); it.className = 'it'; it.textContent = c.username || '(tanpa nama pengguna)';
        it.addEventListener('mousedown', async (ev) => {
          ev.preventDefault();
          if (!ev.isTrusted || ev.button !== 0) return;
          hide();
          const got = await ipcRenderer.invoke('pw:fill', c.id).catch(() => null);
          if (!got) return;
          if (userEl) setVal(userEl, got.username);
          setVal(pwEl, got.password);
        });
        box.append(it);
      });
      root.append(style, box);
      document.documentElement.append(host);
    }
    document.addEventListener('focusin', async (e) => {
      const el = e.target;
      if (!e.isTrusted || !el || el.tagName !== 'INPUT' || el.value) return;
      let pwEl = null, userEl = null;
      if (el.type === 'password') { pwEl = el; userEl = userFieldFor(el); }
      else if (el.matches(TEXTY)) {
        const pws = passFields(el.form || document);
        pwEl = pws.find((p) => userFieldFor(p) === el) || null;
        userEl = el;
      }
      if (!pwEl || !isVisible(pwEl)) return;
      const list = await ipcRenderer.invoke('pw:creds').catch(() => []);
      if (!list || !list.length || document.activeElement !== el) return;
      show(el, list, pwEl, userEl);
    }, true);
    document.addEventListener('focusout', () => setTimeout(hide, 120), true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
  })();
} catch (e) { /* abaikan */ }
