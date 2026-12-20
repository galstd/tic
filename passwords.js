'use strict';
// Penyimpanan sandi lokal. Setiap sandi dienkripsi dengan safeStorage (Windows DPAPI: terikat akun Windows-mu),
// lalu file passwords.json per profil ikut dienkripsi lagi bila profil berpassword. Sandi tidak pernah dikirim ke UI Tic.
const { safeStorage } = require('electron');

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const MAX_ITEMS = 3000;
const originOf = (u) => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };
const hostOfOrigin = (o) => { try { return new URL(o).host; } catch { return o; } };

class Passwords {
  constructor({ read, write }) { this.read = read; this.write = write; this.items = []; this.never = []; }
  // isEncryptionAvailable() sudah usang: pakai versi async, hasilnya disimpan agar available() tetap sinkron.
  available() { return this._ok === true; }
  warm() {
    if (this._warm) return this._warm;
    const f = safeStorage.isAsyncEncryptionAvailable;
    this._warm = (typeof f === 'function' ? f.call(safeStorage) : Promise.resolve(safeStorage.isEncryptionAvailable()))
      .then((v) => { this._ok = v === true; return this._ok; }, () => { this._ok = false; return false; });
    return this._warm;
  }
  load() {
    this.items = []; this.never = [];
    try {
      const d = this.read();
      for (const it of Array.isArray(d.items) ? d.items : []) {
        const origin = originOf(it && it.origin);
        if (!origin || typeof it.pw !== 'string' || it.pw.length > 4000 || typeof it.user !== 'string') continue;
        this.items.push({ id: String(it.id || uid()), origin, user: it.user.slice(0, 300), pw: it.pw, at: Number(it.at) || 0 });
      }
      this.never = (Array.isArray(d.never) ? d.never : []).filter((h) => typeof h === 'string' && /^[a-z0-9.:\-[\]]{1,100}$/i.test(h)).slice(0, 500);
    } catch { /* belum ada */ }
  }
  _save() { try { this.write({ v: 1, items: this.items, never: this.never }); } catch { /* abaikan */ } }
  _enc(p) { return safeStorage.encryptString(p).toString('base64'); }
  _dec(b) { return safeStorage.decryptString(Buffer.from(b, 'base64')); }

  publicList() {
    return this.items.map((i) => ({ id: i.id, host: hostOfOrigin(i.origin), user: i.user }))
      .sort((a, b) => a.host.localeCompare(b.host) || a.user.localeCompare(b.user));
  }
  creds(origin) { return this.items.filter((i) => i.origin === origin).map((i) => ({ id: i.id, username: i.user })); }
  get(id) { return this.items.find((i) => i.id === id); }
  secret(id) { const it = this.get(id); if (!it) return null; try { return this._dec(it.pw); } catch { return null; } }
  check(origin, user, pw) {
    const it = this.items.find((i) => i.origin === origin && i.user === user);
    if (!it) return 'new';
    return this.secret(it.id) === pw ? 'same' : 'update';
  }
  save(origin, user, pw) {
    if (!this.available()) return false;
    const enc = this._enc(pw);
    const it = this.items.find((i) => i.origin === origin && i.user === user);
    if (it) { it.pw = enc; it.at = Date.now(); }
    else if (this.items.length < MAX_ITEMS) this.items.push({ id: uid(), origin, user, pw: enc, at: Date.now() });
    else return false;
    this._save();
    return true;
  }
  remove(id) { this.items = this.items.filter((i) => i.id !== id); this._save(); }
  clear() { this.items = []; this._save(); }
  isNever(host) { return this.never.includes(host); }
  addNever(host) { if (!this.never.includes(host) && this.never.length < 500) { this.never.push(host); this._save(); } }

  // rows: [{ url, username, password }]
  importRows(rows) {
    if (!this.available()) return { ok: false, error: 'Penyimpanan aman Windows tidak tersedia' };
    let added = 0, updated = 0, skipped = 0;
    for (const r of rows) {
      const origin = originOf(r.url);
      const user = String(r.username || '').slice(0, 300), pw = String(r.password || '');
      if (!origin || !pw || pw.length > 1000) { skipped++; continue; }
      const it = this.items.find((i) => i.origin === origin && i.user === user);
      if (it) {
        if (this.secret(it.id) === pw) { skipped++; continue; }
        it.pw = this._enc(pw); it.at = Date.now(); updated++;
      } else if (this.items.length < MAX_ITEMS) { this.items.push({ id: uid(), origin, user, pw: this._enc(pw), at: Date.now() }); added++; }
      else skipped++;
    }
    this._save();
    return { ok: true, added, updated, skipped };
  }
}

// CSV sederhana tapi benar: tanda kutip, koma & baris baru di dalam kutip
function parseCsv(text) {
  const s = String(text).replace(/^\uFEFF/, '');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}
// Ekspor Google Password Manager / Chrome / Edge (name,url,username,password,note), Firefox, Bitwarden, dll.
function csvToCreds(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names) => head.findIndex((h) => names.includes(h));
  const iu = col('url', 'login_uri', 'origin', 'website', 'web site', 'hostname');
  const iun = col('username', 'login_username', 'user', 'login name', 'login');
  const ip = col('password', 'login_password', 'pass');
  if (iu < 0 || ip < 0) return null;
  return rows.slice(1).map((r) => ({ url: r[iu] || '', username: iun >= 0 ? r[iun] || '' : '', password: r[ip] || '' }));
}
module.exports = { Passwords, parseCsv, csvToCreds, originOf };
