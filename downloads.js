'use strict';
// Pengelola unduhan ringkas: 5 unduhan terakhir. File yang sudah tersimpan TIDAK pernah dihapus saat daftar dipangkas.
// File besar (>= 4MB) dari server yang mendukung Range diunduh lewat beberapa koneksi sekaligus
// (teknik yang sama dengan download manager seperti Mister Download Manager - kode ditulis sendiri, bukan salinan).
// Lainnya memakai unduhan bawaan Chromium (cookie/login tetap ikut).
const fs = require('fs');
const path = require('path');
const { app, shell } = require('electron');

const MAX = 5;
const SEG_MIN = 4 * 1024 * 1024;
const SEG_MAX = 6;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RISKY = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|vbe|js|jse|wsf|jar|hta|lnk|reg|dll|apk|dmg|pkg|sh|appimage|iso)$/i;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

function safeName(n) {
  let s = String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 150);
  if (!s) s = 'unduhan';
  if (RESERVED.test(s)) s = '_' + s;
  return s;
}
function uniquePath(dir, name) {
  const ext = path.extname(name), base = path.basename(name, ext);
  let p = path.join(dir, name), i = 1;
  while (fs.existsSync(p) || fs.existsSync(p + '.part')) p = path.join(dir, `${base} (${i++})${ext}`);
  return p;
}

class Downloads {
  constructor({ onChange, onNew, onDone, confirmRisky }) {
    this.onDone = onDone || (() => {});
    this.confirmRisky = confirmRisky || null;
    this.entries = [];
    this.rt = new Map();
    this.onChange = onChange || (() => {});
    this.onNew = onNew || (() => {});
    this._t = 0;
    setInterval(() => this._tick(), 1000).unref();
  }
  get file() { return path.join(app.getPath('userData'), 'downloads.json'); }
  load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.entries = (Array.isArray(d) ? d : []).slice(-MAX).map((e) => ({
        id: String(e.id), name: String(e.name || '').slice(0, 150), path: String(e.path || ''), url: String(e.url || '').slice(0, 500),
        total: Number(e.total) || 0, received: Number(e.received) || 0, speed: 0, at: Number(e.at) || 0, seg: false,
        state: ['done', 'cancelled'].includes(e.state) ? e.state : 'failed',   // yang belum selesai saat aplikasi ditutup = terhenti
      }));
    } catch { this.entries = []; }
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.entries, null, 2)); } catch { /* abaikan */ } }
  list() {
    return this.entries.map((e) => ({ id: e.id, name: e.name, state: e.state, received: e.received, total: e.total, speed: e.speed, at: e.at, multi: !!e.seg, resumable: !!e.resumable && this.rt.has(e.id), external: !!e.external }));
  }
  active() { return this.entries.filter((e) => e.state === 'progress' || e.state === 'paused').length; }
  changed(force) {
    const now = Date.now();
    if (!force && now - this._t < 350) return;
    this._t = now; this.onChange();
  }
  _prune() {
    while (this.entries.length > MAX) {
      const i = this.entries.findIndex((e) => e.state !== 'progress' && e.state !== 'paused');
      if (i < 0) break;
      this.entries.splice(i, 1);   // hanya entri daftar; file di disk tidak disentuh
    }
  }
  _tick() {
    let any = false;
    const now = Date.now();
    for (const e of this.entries) {
      const rt = this.rt.get(e.id);
      if (!rt || e.state !== 'progress') { if (e.speed) { e.speed = 0; any = true; } continue; }
      const dt = (now - rt.lastT) / 1000 || 1;
      e.speed = Math.max(0, (e.received - rt.lastR) / dt);
      rt.lastT = now; rt.lastR = e.received; any = true;
    }
    if (any) this.changed(true);
  }

  attach(ses) { ses.on('will-download', (_e, item, wc) => this._onItem(ses, item, wc)); }

  _onItem(ses, item, wc) {
    const dir = app.getPath('downloads');
    const target = uniquePath(dir, safeName(item.getFilename()));
    item.setSavePath(target);   // tanpa dialog simpan
    const en = { id: uid(), name: path.basename(target), path: target, url: item.getURL().slice(0, 500), total: item.getTotalBytes(), received: 0, speed: 0, at: Date.now(), state: 'progress', seg: false };
    const rt = { item, ses, lastT: Date.now(), lastR: 0, token: 0, parts: null, fh: null, ctrls: [], switching: false, referrer: '' };
    try { if (wc && !wc.isDestroyed()) rt.referrer = wc.getURL(); } catch { /* abaikan */ }
    this.entries.push(en); this.rt.set(en.id, rt); this._prune(); this.save();
    this.onNew(true); this.changed(true);

    let retry = 0;
    item.on('updated', (_e, st) => {
      if (rt.switching) return;
      if (st === 'interrupted' && item.canResume() && retry < 20) { retry++; setTimeout(() => { try { item.resume(); } catch { /* abaikan */ } }, 1500); return; }
      en.received = item.getReceivedBytes(); en.total = item.getTotalBytes() || en.total;
      en.state = st === 'interrupted' ? 'failed' : item.isPaused() ? 'paused' : 'progress';
      this.changed();
    });
    item.once('done', (_e, st) => {
      if (rt.switching) return;
      en.state = st === 'completed' ? 'done' : st === 'cancelled' ? 'cancelled' : 'failed';
      if (en.state === 'done') { en.received = en.total || en.received; this.onDone(en.path); }
      en.speed = 0; this.save(); this.changed(true);
    });
    if (this.confirmRisky && RISKY.test(en.name)) {
      try { item.pause(); } catch { /* abaikan */ }
      this.confirmRisky(en.name, en.url).then((ok) => { if (ok) { try { item.resume(); } catch { /* abaikan */ } } else { try { item.cancel(); } catch { /* abaikan */ } } });
      return;   // file program tidak memakai mesin multi-koneksi
    }
    this._maybeSegment(en, rt, item).catch(() => { /* tetap pakai unduhan bawaan */ });
  }

  async _maybeSegment(en, rt, item) {
    if (!/^https?:\/\//i.test(en.url) || en.total < SEG_MIN) return;
    if (/\.(mp4|m4v|webm|mkv|mov|ts|mp3|m4a)$/i.test(en.name)) return;   // media: satu koneksi seperti pemutar, tidak dibatasi server
    const opts = { headers: { Range: 'bytes=0-0' }, credentials: 'include' };
    if (/^https?:\/\//i.test(rt.referrer)) opts.referrer = rt.referrer;
    const r = await rt.ses.fetch(en.url, opts);
    const cr = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
    try { await r.body?.cancel(); } catch { /* abaikan */ }
    if (r.status !== 206 || !cr || Number(cr[1]) !== en.total) return;
    if (en.state !== 'progress' || item.isPaused() || item.getState() !== 'progressing') return;
    rt.switching = true;
    item.once('done', () => { fs.rm(en.path, { force: true }, () => this._startSeg(en, rt)); });
    item.cancel();
  }

  async _startSeg(en, rt) {
    try {
      const n = Math.max(2, Math.ceil(en.total / (4 * 1024 * 1024)));   // potongan kecil, diantrekan
      const size = Math.ceil(en.total / n);
      rt.parts = [];
      for (let i = 0; i < n; i++) { const s = i * size, e = Math.min(en.total - 1, s + size - 1); if (s <= e) rt.parts.push({ start: s, end: e, pos: s }); }
      rt.tmp = en.path + '.part';
      rt.fh = await fs.promises.open(rt.tmp, 'w+');
      await rt.fh.truncate(en.total);
      en.seg = true; en.received = 0; en.state = 'progress';
      this.save(); this._run(en, rt);
    } catch { await this._fail(en, rt); }
  }

  _run(en, rt) {
    const token = ++rt.token;
    rt.ctrls = [];
    en.state = 'progress'; en.received = rt.parts.reduce((a, p) => a + (p.pos - p.start), 0);
    rt.lastT = Date.now(); rt.lastR = en.received;
    this.changed(true);
    const worker = async (part) => {
      for (let attempt = 0; attempt < 6; attempt++) {
        if (rt.token !== token) return;
        if (part.pos > part.end) return;
        const ac = new AbortController(); rt.ctrls.push(ac);
        let stall = setTimeout(() => ac.abort(), 10000);   // macet 10 dtk: sambung ulang
        try {
          const opts = { headers: { Range: `bytes=${part.pos}-${part.end}` }, credentials: 'include', signal: ac.signal };
          if (/^https?:\/\//i.test(rt.referrer)) opts.referrer = rt.referrer;
          const r = await rt.ses.fetch(en.url, opts);
          if (r.status !== 206) throw new Error('range');
          const reader = r.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (rt.token !== token) return;
            clearTimeout(stall); stall = setTimeout(() => ac.abort(), 10000); attempt = 0;
            let buf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
            const room = part.end - part.pos + 1;
            if (buf.length > room) buf = buf.subarray(0, room);
            await rt.fh.write(buf, 0, buf.length, part.pos);
            part.pos += buf.length; en.received += buf.length;
            this.changed();
            if (part.pos > part.end) { ac.abort(); return; }
          }
          if (part.pos > part.end) return;
          throw new Error('putus');
        } catch (err) {
          if (rt.token !== token) return;
          if (part.pos > part.end) return;
          if (attempt >= 5) throw err;
          await sleep(500 * (attempt + 1));
        } finally { clearTimeout(stall); }
      }
    };
    let q = 0;   // koneksi yang selesai langsung mengambil potongan berikutnya
    const lane = async () => { while (q < rt.parts.length && rt.token === token) await worker(rt.parts[q++]); };
    Promise.all(Array.from({ length: Math.min(SEG_MAX, rt.parts.length) }, lane)).then(async () => {
      if (rt.token !== token) return;
      if (rt.parts.some((p) => p.pos <= p.end)) throw new Error('tidak lengkap');
      await rt.fh.close(); rt.fh = null;
      await fs.promises.rename(rt.tmp, en.path);
      this.onDone(en.path);
      en.state = 'done'; en.received = en.total; en.speed = 0; this.save(); this.changed(true);
    }).catch(() => { if (rt.token === token) this._fail(en, rt); });
  }

  async _fail(en, rt) {
    rt.token++; for (const c of rt.ctrls) c.abort();
    try { if (rt.fh) await rt.fh.close(); } catch { /* abaikan */ }
    rt.fh = null;
    en.resumable = !!(rt.parts && rt.tmp && fs.existsSync(rt.tmp));   // potongan disimpan untuk dilanjutkan
    en.state = 'failed'; en.speed = 0; this.save(); this.changed(true);
  }

  // baris kemajuan untuk unduhan yang dikerjakan di luar mesin ini (streaming)
  external(name) {
    const en = { id: uid(), name, path: path.join(app.getPath('downloads'), name), url: '', total: 0, received: 0, speed: 0, at: Date.now(), state: 'progress', seg: false, external: true };
    this.entries.push(en); this.rt.set(en.id, { lastT: Date.now(), lastR: 0 });
    this.onNew(true); this.changed(true);
    return {
      update: (p, bytes) => { en.received = bytes; en.total = p > 0 ? Math.round(bytes / p) : 0; this.changed(); },
      fail: () => { en.state = 'failed'; en.speed = 0; this.changed(true); },
      remove: () => this.remove(en.id, true),
    };
  }
  // catat file yang dibuat browser sendiri (mis. screenshot) sebagai unduhan selesai
  addFile(p) {
    let size = 0;
    try { size = fs.statSync(p).size; } catch { /* abaikan */ }
    this.entries.push({ id: uid(), name: path.basename(p), path: p, url: '', total: size, received: size, speed: 0, at: Date.now(), state: 'done', seg: false });
    this._prune(); this.save(); this.onDone(p); this.onNew(false); this.changed(true);
  }
  get(id) { const en = this.entries.find((e) => e.id === id); return en ? { en, rt: this.rt.get(id) } : null; }
  pause(id) {
    const x = this.get(id); if (!x || x.en.state !== 'progress') return;
    if (x.en.seg) { x.rt.token++; for (const c of x.rt.ctrls) c.abort(); x.en.state = 'paused'; x.en.speed = 0; this.changed(true); }
    else if (x.rt && !x.rt.item.isDestroyed?.()) { try { x.rt.item.pause(); } catch { /* abaikan */ } }
  }
  resume(id) {
    const x = this.get(id);
    if (x && x.en.state === 'failed' && x.en.resumable && x.rt) {
      x.en.resumable = false; x.en.state = 'progress';
      fs.promises.open(x.rt.tmp, 'r+').then((fh) => { x.rt.fh = fh; this._run(x.en, x.rt); }).catch(() => this._fail(x.en, x.rt));
      return;
    }
    if (!x || x.en.state !== 'paused') return;
    if (x.en.seg) this._run(x.en, x.rt);
    else if (x.rt) { try { if (x.rt.item.canResume()) x.rt.item.resume(); } catch { /* abaikan */ } }
  }
  cancel(id) {
    const x = this.get(id); if (!x || (x.en.state !== 'progress' && x.en.state !== 'paused')) return;
    if (x.en.seg) {
      x.rt.token++; for (const c of x.rt.ctrls) c.abort();
      const fh = x.rt.fh; x.rt.fh = null;
      Promise.resolve(fh && fh.close().catch(() => {})).then(() => fs.rm(x.rt.tmp, { force: true }, () => {}));
      x.en.state = 'cancelled'; x.en.speed = 0; this.save(); this.changed(true);
    } else if (x.rt) { try { x.rt.item.cancel(); } catch { /* abaikan */ } }
  }
  remove(id, finished) {   // hapus dari daftar saja (file tetap ada)
    const x = this.get(id); if (!x) return;
    if (x.en.external && x.en.state === 'progress' && !finished) return;   // streaming berjalan: biarkan tampil
    if (x.en.state === 'progress' || x.en.state === 'paused') this.cancel(id);
    if (x.en.state === 'failed' && x.rt && x.rt.tmp) fs.rm(x.rt.tmp, { force: true }, () => {});
    this.entries = this.entries.filter((e) => e.id !== id); this.rt.delete(id);
    this.save(); this.changed(true);
  }
  donePath(id) {
    const x = this.get(id);
    return x && x.en.state === 'done' && fs.existsSync(x.en.path) ? x.en.path : null;
  }
  reveal(id) {
    const x = this.get(id); if (!x) return;
    const p = x.en.state === 'done' ? x.en.path : x.en.path + '.part';
    if (fs.existsSync(p)) shell.showItemInFolder(p);
    else shell.openPath(path.dirname(x.en.path));
  }
}
module.exports = { Downloads, safeName, uniquePath, RISKY };
