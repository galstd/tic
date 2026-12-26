'use strict';
// Detektor video (gaya Video DownloadHelper).
//  - Semua frame: melaporkan elemen <video> (termasuk di shadow DOM, blob/MSE, dan yang diproteksi DRM) ke proses utama.
//  - Frame utama: menampilkan tab di tepi kanan halaman (autohide, hilang bila tidak ada video) berisi daftar video terdeteksi + tombol Unduh.
//  - Semua frame: paksa menu klik kanan + mencatat video di bawah kursor untuk "Simpan video sebagai".
// UI memakai shadow DOM tertutup dan stylesheet konstruktabel (tidak diblokir CSP situs). Tidak mengubah fungsi bawaan halaman.
const { ipcRenderer } = require('electron');

try {
  const TOP = window === window.top;
  let cfg = { on: false, force: false, fx: 0.92, fy: 0.3 };
  let ctxVid = null;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  /* ------------------------------------------------------------------ */
  /*  Pelaporan video di halaman                                         */
  /* ------------------------------------------------------------------ */
  const vkey = new WeakMap(), byKey = new Map(), drmSet = new WeakSet();
  let vseq = 0, lastSig = '', tick = 0, schedT = 0;
  const keyOf = (v) => {
    let k = vkey.get(v);
    if (!k) { k = 'v' + (++vseq); vkey.set(v, k); byKey.set(k, new WeakRef(v)); }
    return k;
  };
  const videoOf = (k) => { const r = byKey.get(k); const v = r && r.deref(); return v && v.isConnected ? v : null; };
  function* allVideos(root, deep) {
    for (const v of root.querySelectorAll('video')) yield v;
    if (deep) for (const el of root.querySelectorAll('*')) if (el.shadowRoot) yield* allVideos(el.shadowRoot, true);
  }
  function snapshot(deep) {
    const items = [];
    for (const v of allVideos(document, deep)) {
      if (!v.isConnected) continue;
      const src = v.currentSrc || v.src || '';
      const w = v.videoWidth || 0, h = v.videoHeight || 0;
      const big = w >= 160 || (v.clientWidth >= 160 && v.clientHeight >= 90);
      if (!big || (!src && !w)) continue;
      items.push({
        k: keyOf(v), src: src.slice(0, 3000), w, h, dur: Number.isFinite(v.duration) ? Math.round(v.duration) : 0,
        drm: !!v.mediaKeys || drmSet.has(v), playing: !v.paused && !v.ended,
      });
      if (items.length >= 12) break;
    }
    return items;
  }
  function report(force, deep) {
    if (!cfg.on) {
      if (lastSig) { lastSig = ''; ipcRenderer.send('vdl:dom', { items: [], page: location.href, title: document.title || '' }); }
      return;
    }
    const items = snapshot(deep);
    const sig = JSON.stringify(items);
    if (sig === lastSig && !force) return;
    lastSig = sig;
    ipcRenderer.send('vdl:dom', { items, page: location.href, title: document.title || '' });
  }
  const schedule = () => { clearTimeout(schedT); schedT = setTimeout(() => report(false, false), 250); };
  for (const t of ['loadedmetadata', 'loadeddata', 'playing', 'pause', 'ended', 'emptied', 'durationchange', 'resize']) document.addEventListener(t, schedule, true);
  for (const t of ['encrypted', 'waitingforkey']) document.addEventListener(t, (e) => { if (e.target && e.target.tagName === 'VIDEO') { drmSet.add(e.target); schedule(); } }, true);
  setInterval(() => { if (!document.hidden) report(false, ++tick % 3 === 0); }, 3000);   // pemindaian dalam (shadow DOM) tiap 9 dtk

  async function refresh() {
    try { const c = await ipcRenderer.invoke('vdl:cfg'); if (c) { cfg = c; ui && ui.cfgChanged(); } } catch (x) { /* abaikan */ }
  }

  /* ------------------------------------------------------------------ */
  /*  Unduh dari elemen video (menu klik kanan, blob, tombol "coba")      */
  /* ------------------------------------------------------------------ */
  const notify = (msg) => { if (ui) ui.toast(msg); else ipcRenderer.send('vdl:say', String(msg).slice(0, 220)); };
  function stream(url) {
    ipcRenderer.send('vdl:stream', { url, page: location.href, title: document.title || '' });
    notify('Mencari dan menyiapkan unduhan streaming…');
  }
  async function download(v) {
    const src = v && (v.currentSrc || v.src || '');
    if (!src) return stream('');
    if (/\.(m3u8|mpd)(\?|#|$)/i.test(src)) return stream(src);
    if (/^blob:/i.test(src)) {
      try {
        const r = await fetch(src);
        if (!r.ok) throw new Error('x');
        const type = (r.headers.get('content-type') || '').toLowerCase();
        try { r.body && r.body.cancel(); } catch (x) { /* abaikan */ }
        const ext = /webm/.test(type) ? 'webm' : /ogg/.test(type) ? 'ogv' : /quicktime/.test(type) ? 'mov' : 'mp4';
        const a = document.createElement('a');
        a.href = src; a.download = ((document.title || 'video').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 80) || 'video') + '.' + ext;
        (document.body || document.documentElement).appendChild(a); a.click(); a.remove();
        return notify('Mengunduh video… lihat daftar Unduhan.');
      } catch (x) { return stream(''); }   // blob MediaSource (hls.js/dash.js/shaka): alamat manifest dicari main dari lalu lintas jaringan
    }
    if (!/^https?:\/\//i.test(src)) return notify('Jenis sumber video ini belum didukung.');
    ipcRenderer.send('vdl:get', { url: src, page: location.href });
    notify('Mengunduh video… lihat daftar Unduhan.');
  }
  ipcRenderer.on('vdl:save', (_e, key) => { download((key && videoOf(key)) || (ctxVid && ctxVid.isConnected ? ctxVid : null)); });

  /* ------------------------------------------------------------------ */
  /*  Paksa klik kanan + video di bawah kursor                            */
  /* ------------------------------------------------------------------ */
  window.addEventListener('contextmenu', (e) => {
    if (!e.isTrusted) return;
    if (e.ctrlKey && !e.shiftKey && !e.altKey) {   // Ctrl+klik kanan pada tautan: buka di panel kanan ukuran HP
      let a = null;
      try { a = e.composedPath().find((n) => n && n.tagName === 'A' && n.href); } catch (x) { /* abaikan */ }
      if (a && /^https?:/i.test(a.href)) { e.preventDefault(); e.stopImmediatePropagation(); ipcRenderer.send('split:link', a.href); return; }
    }
    let vid = null;
    try {
      vid = e.composedPath().find((n) => n && n.tagName === 'VIDEO') || null;
      if (!vid) vid = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.tagName === 'VIDEO') || null;
    } catch (x) { /* abaikan */ }
    ctxVid = vid;
    const src = vid ? (vid.currentSrc || vid.src || '') : '';
    if (src) ipcRenderer.send('vdl:ctx', { src, page: location.href });
    if (cfg.force) e.stopImmediatePropagation();   // tidak memanggil preventDefault: menu bawaan Tic tetap muncul
  }, true);

  /* ------------------------------------------------------------------ */
  /*  UI tab di kanan (hanya frame utama)                                 */
  /* ------------------------------------------------------------------ */
  const CSS = `
    *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
    .tab{position:fixed;right:0;width:38px;height:60px;border-radius:14px 0 0 14px;background:rgba(36,26,35,.95);color:#fff;
      border:1px solid rgba(255,255,255,.2);border-right:none;border-left:3px solid #d0668f;display:flex;align-items:center;justify-content:center;
      cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45);touch-action:none;user-select:none;transition:transform .24s cubic-bezier(.2,.8,.2,1),opacity .2s}
    .tab::before{content:'';position:absolute;left:-14px;top:-6px;bottom:-6px;width:14px}   /* area sorot lebih lebar saat autohide */
    .tab[data-s="hidden"]{transform:translateX(130%);opacity:0;pointer-events:none}
    .tab[data-s="peek"]{transform:translateX(28px);opacity:.85}
    .tab[data-s="pill"],.tab[data-s="open"]{transform:none;opacity:1}
    .tab.drag{transition:none;cursor:grabbing}
    .badge{position:absolute;left:-9px;top:-7px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#d0668f;color:#fff;font:700 11px/19px system-ui,sans-serif;text-align:center}
    .panel{position:fixed;right:46px;width:350px;max-width:calc(100vw - 64px);overflow:hidden;display:flex;flex-direction:column;border-radius:16px;
      background:rgba(30,21,29,.98);color:#f4ecf3;border:1px solid rgba(255,255,255,.14);box-shadow:0 16px 48px rgba(0,0,0,.55)}
    .panel[hidden]{display:none}
    .hd{display:flex;align-items:center;gap:8px;padding:11px 14px;font-size:13px;font-weight:650;border-bottom:1px solid rgba(255,255,255,.1)}
    .hd .n{opacity:.6;font-weight:500}
    .hd .x{margin-left:auto;background:none;border:none;color:#fff;opacity:.6;cursor:pointer;font-size:18px;line-height:1;padding:2px 6px;border-radius:6px}
    .hd .x:hover{opacity:1;background:rgba(255,255,255,.1)}
    .list{overflow-y:auto;padding:6px;display:flex;flex-direction:column;gap:4px;scrollbar-width:thin}
    .it{display:flex;gap:10px;align-items:center;padding:9px;border-radius:11px;background:rgba(255,255,255,.05)}
    .it:hover{background:rgba(255,255,255,.09)}
    .ico{flex:none;width:34px;height:34px;border-radius:9px;background:rgba(208,102,143,.22);color:#f0a8c3;display:flex;align-items:center;justify-content:center}
    .it.drm .ico{background:rgba(220,80,80,.2);color:#ff9a9a}
    .mid{flex:1;min-width:0}
    .t{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .m{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;font-size:11px;color:rgba(244,236,243,.72)}
    .c{padding:1px 6px;border-radius:6px;background:rgba(255,255,255,.1)}
    .c.k{background:rgba(208,102,143,.3);color:#ffd3e3;font-weight:650}
    .c.w{background:rgba(220,80,80,.28);color:#ffc2c2}
    .note{margin-top:4px;font-size:11px;color:rgba(244,236,243,.6)}
    select{margin-top:5px;max-width:100%;background:#3a2c38;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:7px;font-size:11px;padding:3px 5px}
    .dl{flex:none;border:none;border-radius:9px;background:#d0668f;color:#fff;font-weight:650;font-size:12px;padding:8px 11px;cursor:pointer}
    .dl:hover{background:#e0789f}
    .dl:disabled{background:rgba(255,255,255,.14);color:rgba(255,255,255,.55);cursor:default}
    .toast{position:fixed;right:8px;max-width:280px;padding:9px 12px;border-radius:11px;background:rgba(30,21,29,.97);color:#fff;font-size:12px;line-height:1.45;
      border:1px solid rgba(255,255,255,.15);box-shadow:0 8px 24px rgba(0,0,0,.45);opacity:0;pointer-events:none;transition:opacity .2s;transform:translateY(0)}
    .toast.on{opacity:1}
  `;
  const ICONS = {
    film: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M3 15h18M8 4v16M16 4v16"/></svg>',
    lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>',
    play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 001.5.86l10.5-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z"/></svg>',
  };
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmtDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const fmtSize = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(b >= 1.0e8 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const KIND = { hls: 'HLS', dash: 'DASH', blob: 'Blob', drm: 'DRM', unknown: 'Video' };

  function makeUi() {
    const TAB_H = 60;
    let host = null, root = null, tab = null, badge = null, panel = null, listEl = null, cntEl = null, toastEl = null;
    let items = [], open = false, hover = false, flash = false, count = 0, drag = false;
    let flashT = 0, idleT = 0, toastT = 0, sig = '';
    const qcache = new Map(), sel = new Map(), prog = new Map(), busy = new Set();

    function build() {
      if (host) return;
      host = document.createElement('div');
      host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647';
      const sh = host.attachShadow({ mode: 'closed' });
      try { const s = new CSSStyleSheet(); s.replaceSync(CSS); sh.adoptedStyleSheets = [s]; } catch (x) { const st = document.createElement('style'); st.textContent = CSS; sh.appendChild(st); }
      root = mk('div');
      tab = mk('div', 'tab'); tab.dataset.s = 'hidden'; tab.title = 'Video terdeteksi';
      const ic = mk('div'); ic.innerHTML = ICONS.film; badge = mk('span', 'badge', '0');
      tab.append(ic, badge);
      panel = mk('div', 'panel'); panel.hidden = true;
      const hd = mk('div', 'hd'); const ttl = mk('span', '', 'Video terdeteksi'); cntEl = mk('span', 'n', '');
      const x = mk('button', 'x', '×'); x.title = 'Tutup'; x.onclick = () => { open = false; apply(); idle(); };
      hd.append(ttl, cntEl, x);
      listEl = mk('div', 'list');
      panel.append(hd, listEl);
      toastEl = mk('div', 'toast');
      root.append(tab, panel, toastEl);
      sh.appendChild(root);
      wire();
      mount();
    }
    function mount() {
      if (!host) return;
      const fs = document.fullscreenElement;
      const parent = fs && fs.tagName !== 'VIDEO' ? fs : document.documentElement;
      if (host.parentNode !== parent) parent.appendChild(host);
    }
    function tabTop() { return Math.round(clamp(cfg.fy, 0, 1) * Math.max(0, innerHeight - TAB_H)); }
    function layout() {
      if (!host) return;
      const top = tabTop();
      tab.style.top = top + 'px';
      const maxH = Math.min(innerHeight - 24, 480);
      panel.style.maxHeight = maxH + 'px';
      if (top > innerHeight / 2) { panel.style.top = 'auto'; panel.style.bottom = Math.max(12, innerHeight - top - TAB_H) + 'px'; }
      else { panel.style.bottom = 'auto'; panel.style.top = Math.max(12, top) + 'px'; }
      toastEl.style.top = Math.min(top + TAB_H + 8, Math.max(8, innerHeight - 70)) + 'px';
    }
    function apply() {
      if (!host) return;
      const has = cfg.on && items.length > 0;
      const s = 'hidden';   // tombolnya ada di bilah atas
      tab.dataset.s = s;
      panel.hidden = !(open && has);
      badge.textContent = String(items.length);
      cntEl.textContent = items.length ? '(' + items.length + ')' : '';
      layout();
      Object.assign(panel.style, { top: '8px', bottom: 'auto', right: '8px', maxHeight: 'calc(100vh - 16px)' });
    }
    function idle() { clearTimeout(idleT); idleT = setTimeout(() => { hover = false; apply(); }, 3500); }
    function pop() { flash = true; clearTimeout(flashT); flashT = setTimeout(() => { flash = false; apply(); }, 5000); apply(); }

    function wire() {
      let sx = 0, sy = 0, oy = 0, moved = false, down = false;
      tab.addEventListener('pointerenter', () => { hover = true; clearTimeout(idleT); apply(); });
      tab.addEventListener('pointerleave', () => { if (!down) idle(); });
      tab.addEventListener('pointerdown', (e) => {
        if (!e.isTrusted || e.button !== 0) return;
        down = true; moved = false; sx = e.clientX; sy = e.clientY; oy = tab.getBoundingClientRect().top;
        tab.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
      });
      tab.addEventListener('pointermove', (e) => {
        if (!down) return;
        if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 5) return;
        moved = true; drag = true; tab.classList.add('drag');
        const y = clamp(oy + e.clientY - sy, 0, innerHeight - TAB_H);
        cfg.fy = innerHeight > TAB_H ? y / (innerHeight - TAB_H) : 0;
        apply();
      });
      const end = (e) => {
        if (!down) return;
        down = false; drag = false; tab.classList.remove('drag');
        try { tab.releasePointerCapture(e.pointerId); } catch (x) { /* abaikan */ }
        if (moved) ipcRenderer.send('vdl:pos', { fx: cfg.fx, fy: cfg.fy });
        else if (e.isTrusted && e.type === 'pointerup') { open = !open; if (open) loadQualities(); apply(); }
        idle();
      };
      tab.addEventListener('pointerup', end);
      tab.addEventListener('pointercancel', end);
      for (const t of ['click', 'mousedown', 'dblclick', 'contextmenu']) { tab.addEventListener(t, (e) => e.stopPropagation()); panel.addEventListener(t, (e) => e.stopPropagation()); }
      document.addEventListener('pointerdown', (e) => {
        if (open && !e.composedPath().includes(host)) { open = false; apply(); idle(); }
      }, true);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; apply(); } }, true);
      document.addEventListener('fullscreenchange', mount, true);
      window.addEventListener('resize', layout);
    }

    function loadQualities() {
      for (const it of items) {
        if ((it.kind !== 'hls' && it.kind !== 'dash') || qcache.has(it.id)) continue;
        qcache.set(it.id, null);
        ipcRenderer.invoke('vdl:q', it.id).then((l) => { qcache.set(it.id, Array.isArray(l) ? l : []); sig = ''; render(); }, () => qcache.set(it.id, []));
      }
    }
    function row(it) {
      const r = mk('div', 'it' + (it.kind === 'drm' ? ' drm' : ''));
      const ico = mk('div', 'ico'); ico.innerHTML = it.kind === 'drm' ? ICONS.lock : ICONS.play;
      const mid = mk('div', 'mid');
      const t = mk('div', 't', it.title || 'Video'); t.title = it.title || '';
      const m = mk('div', 'm');
      m.append(mk('span', 'c k', it.kind === 'file' ? (it.ext || 'VIDEO').toUpperCase() : KIND[it.kind] || 'Video'));
      if (it.w && it.h) m.append(mk('span', 'c', it.w + '×' + it.h));
      if (it.dur) m.append(mk('span', 'c', fmtDur(it.dur)));
      if (it.size) m.append(mk('span', 'c', fmtSize(it.size)));
      mid.append(t, m);
      const note = it.kind === 'drm' ? 'Diproteksi DRM: terdeteksi, tetapi tidak bisa diunduh.'
        : it.kind === 'blob' ? 'Streaming tanpa berkas langsung, tombol mencoba mencarinya.' : '';
      if (note) mid.append(mk('div', 'note', note));
      const p = prog.get(it.id);
      if (p) mid.append(mk('div', 'note', p));
      const q = qcache.get(it.id);
      if (q && q.length > 1) {
        const s = document.createElement('select');
        q.forEach((o, i) => { const op = document.createElement('option'); op.value = String(i); op.textContent = o.label; s.appendChild(op); });
        s.value = String(sel.get(it.id) ?? Math.max(0, qcache.get(it.id).findIndex((q) => q.def)));
        s.onchange = () => sel.set(it.id, Number(s.value));
        mid.append(s);
      }
      const b = mk('button', 'dl', it.kind === 'drm' ? 'Terkunci' : busy.has(it.id) ? 'Berjalan…' : it.kind === 'blob' || it.kind === 'unknown' ? 'Coba unduh' : 'Unduh');
      b.disabled = it.kind === 'drm' || busy.has(it.id);
      b.onclick = () => { busy.add(it.id); prog.set(it.id, 'Memulai…'); sig = ''; render(); ipcRenderer.send('vdl:dl', { id: it.id, q: sel.get(it.id) }); };
      r.append(ico, mid, b);
      return r;
    }
    function render() {
      if (!host) return;
      const s = JSON.stringify([items, [...prog], [...busy], [...qcache].map(([k, v]) => [k, v && v.length]), [...sel]]);
      if (s === sig) return; sig = s;
      listEl.textContent = '';
      for (const it of items) listEl.appendChild(row(it));
    }
    return {
      cfgChanged() { if (host) apply(); },
      toggle() { open = !open; apply(); },
      setList(list) {
        build();
        const prev = items.length;
        items = Array.isArray(list) ? list.slice(0, 30) : [];
        if (items.length > prev) pop();
        if (open) loadQualities();
        render(); apply();
      },
      setProg(p) {
        if (!p || typeof p.id !== 'string') return;
        if (p.done) { busy.delete(p.id); }
        if (p.text) prog.set(p.id, String(p.text).slice(0, 160)); else prog.delete(p.id);
        sig = ''; render();
      },
      toast(msg) {
        build(); layout();
        toastEl.textContent = String(msg);
        toastEl.classList.add('on');
        clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 4200);
      },
    };
  }
  const ui = TOP ? makeUi() : null;
  if (TOP) {
    ipcRenderer.on('vdl:list', (_e, list) => ui.setList(list));
    ipcRenderer.on('vdl:open', () => ui.toggle());
    ipcRenderer.on('vdl:prog', (_e, p) => ui.setProg(p));
    ipcRenderer.on('vdl:toast', (_e, m) => ui.toast(String(m).slice(0, 220)));
  }

  window.addEventListener('focus', refresh);
  refresh().then(() => report(true, false));
} catch (e) { /* abaikan */ }
