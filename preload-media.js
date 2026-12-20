'use strict';
// Dijalankan di halaman web sebelum skripnya: menangkap handler Media Session (next/prev)
// supaya tombol musik di bar atas bisa memanggilnya. Tidak mengekspos apa pun ke halaman selain variabel window.__gbMS.
const { webFrame, ipcRenderer } = require('electron');
// Halaman/iframe verifikasi Cloudflare (Turnstile, "Just a moment") memeriksa apakah fungsi bawaan browser diubah.
// Di sana kami tidak mengubah apa pun; di halaman lain, fungsi yang dibungkus memakai Proxy agar toString()-nya tetap "[native code]".
let SKIP = false;
try {
  if (/(^|\.)(challenges\.cloudflare\.com|turnstile\.cloudflare\.com)$/i.test(location.hostname)) SKIP = true;
  else if (window === window.top && ipcRenderer.sendSync('gb:cfchallenge') === true) SKIP = true;
} catch (e) { /* abaikan */ }
try {
  if (!SKIP) webFrame.executeJavaScript(`(() => {
    try {
      const ms = navigator.mediaSession;
      if (!ms || window.__gbMS) return;
      const proto = Object.getPrototypeOf(ms);
      const orig = proto.setActionHandler;
      const store = {};
      Object.defineProperty(window, '__gbMS', { value: store, enumerable: false });
      proto.setActionHandler = new Proxy(orig, { apply(t, th, a) { try { store[a[0]] = a[1]; } catch (e) {} return Reflect.apply(t, th, a); } });
    } catch (e) {}
  })();`);
} catch (e) { /* abaikan */ }

// Mencatat klik asli (isTrusted) pengguna di frame utama agar perisai bisa membedakan klik sungguhan
// dari popup iklan yang dipicu skrip (klik kanan, klik di mana saja, overlay transparan). Hanya mengirim ke proses utama.
try {
  if (window === window.top) {
    const INTERACTIVE = 'a[href],button,input[type=button],input[type=submit],[role=button],summary,label,select';
    const report = (e, rightOk) => {
      if (!e.isTrusted) return;
      if (e.type !== 'keydown' && e.button !== 0) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      let interactive = false, href = '';
      try {
        const t = e.target && e.target.closest ? e.target.closest(INTERACTIVE) : null;
        if (t) {
          const r = t.getBoundingClientRect();
          const big = r.width * r.height > 0.5 * innerWidth * innerHeight;   // overlay transparan seukuran halaman = bukan tombol sungguhan
          interactive = !big;
          if (t.href) href = String(t.href);
        }
      } catch (x) { /* abaikan */ }
      ipcRenderer.send('gb:click', { interactive, href });
    };
    for (const ev of ['mousedown', 'keydown']) window.addEventListener(ev, report, true);
  }
} catch (e) { /* abaikan */ }

// Setelah klik di dalam kotak kode (<pre>), Ctrl+A menyeleksi seluruh isi kotak itu saja.
try {
  let block = null;
  window.addEventListener('mousedown', (e) => {
    const t = e.composedPath()[0];
    const el = t && t.nodeType === 1 ? t : t && t.parentElement;
    block = el && !el.isContentEditable && !el.closest('.monaco-editor,.CodeMirror,.cm-editor,.ace_editor,input,textarea') ? el.closest('pre') : null;
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!e.isTrusted || !block || !block.isConnected || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key || '').toLowerCase() !== 'a') return;
    const a = document.activeElement;
    if (a && a !== document.body && !block.contains(a)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    window.getSelection().selectAllChildren(block);
  }, true);
} catch (e) { /* abaikan */ }

// Buka kunci salin teks / klik kanan / pintasan yang dimatikan situs (hanya bila diaktifkan di Pengaturan > Keamanan)
try {
  const cfg = ipcRenderer.sendSync('gb:cfg');
  if (cfg && cfg.unlock) {
    // Kolom teks dan editor kode (Monaco, CodeMirror, Ace) mengurus Ctrl+A / salin sendiri: jangan dicegat.
    const EDITOR = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],.monaco-editor,.CodeMirror,.cm-editor,.ace_editor';
    const inEditor = (e) => {
      const t = e.composedPath()[0];
      const el = t && t.nodeType === 1 ? t : t && t.parentElement;
      return document.designMode === 'on' || !!(el && (el.isContentEditable || el.closest(EDITOR)));
    };
    const stop = (e) => { if (e.isTrusted && !inEditor(e)) e.stopImmediatePropagation(); };
    for (const ev of ['contextmenu', 'selectstart', 'copy', 'cut']) window.addEventListener(ev, stop, true);
    window.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase();
      if (e.isTrusted && !inEditor(e) && ((e.ctrlKey || e.metaKey) && ['c', 'a', 'x', 'u', 's', 'p'].includes(k) || e.key === 'F12')) e.stopImmediatePropagation();
    }, true);
  }
} catch (e) { /* abaikan */ }

// Klik notifikasi situs biasanya memanggil window.focus(): teruskan ke browser agar tab itu dibuka (dibatasi & diperiksa di main).
try {
  if (window === window.top && !SKIP) {
    webFrame.executeJavaScript(`(() => { try { const f = window.focus; window.focus = new Proxy(f, { apply(t, th, a) { try { window.dispatchEvent(new CustomEvent('__gbfocus')); } catch (e) {} return Reflect.apply(t, th, a); } }); } catch (e) {} })()`);
    window.addEventListener('__gbfocus', () => { try { ipcRenderer.send('gb:focus'); } catch (e) { /* abaikan */ } });
  }
} catch (e) { /* abaikan */ }
