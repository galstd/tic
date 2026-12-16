'use strict';
// Profil lokal (tanpa login). Data per profil: favorit, pin, dan penyimpanan cookie sendiri.
// Password opsional hanya mengunci pembukaan/pergantian profil di aplikasi ini; BUKAN enkripsi data di disk.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { app, dialog, nativeImage } = require('electron');

const COLORS = ['#7a4a6e', '#4a6e7a', '#6e7a4a', '#7a5a4a', '#5a4a7a', '#4a7a5a'];
const ID_RE = /^[a-z0-9]{1,24}$/i;
const AV_MAX = 80000;   // karakter dataURL

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 32).toString('hex');
const okAvatar = (a) => typeof a === 'string' && (a === '' || (a.startsWith('data:image/png;base64,') && a.length < AV_MAX && /^[A-Za-z0-9+/=]+$/.test(a.slice(22))));

class Profiles {
  constructor() { this.data = { active: 'default', list: [] }; this.fails = new Map(); }
  get file() { return path.join(app.getPath('userData'), 'profiles.json'); }
  load() {
    let d = null;
    try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* baru */ }
    const list = [];
    for (const p of (d && Array.isArray(d.list) ? d.list : [])) {
      if (!p || !ID_RE.test(String(p.id)) || list.some((x) => x.id === p.id)) continue;
      const pass = p.pass && /^[0-9a-f]{32}$/.test(p.pass.salt) && /^[0-9a-f]{64}$/.test(p.pass.hash) ? { salt: p.pass.salt, hash: p.pass.hash, esalt: /^[0-9a-f]{32}$/.test(p.pass.esalt || '') ? p.pass.esalt : '' } : null;
      list.push({ id: String(p.id), name: String(p.name || 'Profil').slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : COLORS[list.length % COLORS.length], avatar: okAvatar(p.avatar) ? p.avatar : '', pass });
    }
    if (!list.some((p) => p.id === 'default')) list.unshift({ id: 'default', name: 'Utama', color: COLORS[0], avatar: '', pass: null });
    this.data = { active: d && list.some((p) => p.id === d.active) ? d.active : 'default', list };
    this.save();
  }
  save() { try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch { /* abaikan */ } }
  get active() { return this.data.active; }
  get(id) { return this.data.list.find((p) => p.id === id); }
  setActive(id) { if (this.get(id)) { this.data.active = id; this.save(); } }
  publicList() { return this.data.list.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, hasPass: !!p.pass })); }
  // file data profil: profil utama memakai lokasi lama (kompatibel dengan versi sebelumnya)
  dir(id) { return id === 'default' ? app.getPath('userData') : path.join(app.getPath('userData'), 'profiles', id); }
  file_(id, name) { const d = this.dir(id); if (id !== 'default') fs.mkdirSync(d, { recursive: true }); return path.join(d, name); }
  partition(id) { return id === 'default' ? 'persist:browser' : 'persist:p-' + id; }

  verify(id, pw) {
    const p = this.get(id);
    if (!p) return { ok: false, error: 'Profil tidak ditemukan' };
    if (!p.pass) return { ok: true };
    const f = this.fails.get(id) || { n: 0, at: 0 };
    const wait = f.n ? Math.min(8000, 500 * 2 ** (f.n - 1)) : 0;
    if (Date.now() - f.at < wait) return { ok: false, error: 'Terlalu cepat, coba lagi sebentar' };
    let good = false;
    try {
      const a = Buffer.from(hashPw(typeof pw === 'string' ? pw.slice(0, 200) : '', p.pass.salt), 'hex');
      good = crypto.timingSafeEqual(a, Buffer.from(p.pass.hash, 'hex'));
    } catch { good = false; }
    if (good) { this.fails.delete(id); return { ok: true }; }
    this.fails.set(id, { n: f.n + 1, at: Date.now() });
    return { ok: false, error: 'Password salah' };
  }
  _mkPass(pw) { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hashPw(pw, salt), esalt: crypto.randomBytes(16).toString('hex') }; }
  // kunci enkripsi data profil (berbeda dari hash verifikasi); profil lama tanpa esalt dimigrasikan saat pertama dibuka
  keyFor(id, pw) {
    const p = this.get(id);
    if (!p || !p.pass) return null;
    if (!p.pass.esalt) { p.pass.esalt = crypto.randomBytes(16).toString('hex'); this.save(); }
    return crypto.scryptSync(String(pw), Buffer.from(p.pass.esalt, 'hex'), 32);
  }
  _checkName(n) { const s = String(n || '').trim().slice(0, 24); return s || null; }
  _checkPw(pw) { return typeof pw === 'string' && pw.length >= 4 && pw.length <= 64; }

  create(d) {
    const name = this._checkName(d.name);
    if (!name) return { ok: false, error: 'Nama wajib diisi' };
    if (this.data.list.length >= 12) return { ok: false, error: 'Maksimal 12 profil' };
    if (!okAvatar(d.avatar || '')) return { ok: false, error: 'Foto tidak valid' };
    let pass = null;
    if (d.password) { if (!this._checkPw(d.password)) return { ok: false, error: 'Password 4-64 karakter' }; pass = this._mkPass(d.password); }
    const p = { id: uid(), name, color: COLORS[this.data.list.length % COLORS.length], avatar: d.avatar || '', pass };
    this.data.list.push(p); this.save();
    return { ok: true, id: p.id };
  }
  update(d) {
    const p = this.get(d.id);
    if (!p) return { ok: false, error: 'Profil tidak ditemukan' };
    const v = this.verify(p.id, d.password);
    if (!v.ok) return v;
    const name = this._checkName(d.name);
    if (!name) return { ok: false, error: 'Nama wajib diisi' };
    if (!okAvatar(d.avatar || '')) return { ok: false, error: 'Foto tidak valid' };
    let pass = p.pass;
    if (d.removePassword) pass = null;
    else if (d.newPassword) { if (!this._checkPw(d.newPassword)) return { ok: false, error: 'Password 4-64 karakter' }; pass = this._mkPass(d.newPassword); }
    Object.assign(p, { name, avatar: d.avatar || '', pass });
    this.save();
    return { ok: true };
  }
  remove(d) {
    const p = this.get(d.id);
    if (!p) return { ok: false, error: 'Profil tidak ditemukan' };
    if (p.id === this.data.active) return { ok: false, error: 'Tidak bisa menghapus profil yang sedang dipakai' };
    const v = this.verify(p.id, d.password);
    if (!v.ok) return v;
    this.data.list = this.data.list.filter((x) => x.id !== p.id);
    this.save();
    try {
      if (p.id === 'default') { for (const n of ['favorites.json', 'pins.json']) fs.rmSync(path.join(app.getPath('userData'), n), { force: true }); }
      else fs.rmSync(this.dir(p.id), { recursive: true, force: true });
    } catch { /* abaikan */ }
    return { ok: true };
  }

  // Pilih foto dari komputer -> dipotong persegi, 96x96 PNG
  async pickAvatar(win) {
    const r = await dialog.showOpenDialog(win, { title: 'Pilih foto profil', properties: ['openFile'], filters: [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    try {
      if (fs.statSync(r.filePaths[0]).size > 15 * 1024 * 1024) return { ok: false, error: 'Gambar terlalu besar (maks 15MB)' };
      let img = nativeImage.createFromPath(r.filePaths[0]);
      if (img.isEmpty()) return { ok: false, error: 'Gambar tidak bisa dibaca' };
      const { width, height } = img.getSize();
      const s = Math.min(width, height);
      img = img.crop({ x: Math.floor((width - s) / 2), y: Math.floor((height - s) / 2), width: s, height: s }).resize({ width: 96, height: 96, quality: 'best' });
      const url = 'data:image/png;base64,' + img.toPNG().toString('base64');
      if (url.length >= AV_MAX) return { ok: false, error: 'Gambar terlalu kompleks, pilih yang lain' };
      return { ok: true, dataUrl: url };
    } catch { return { ok: false, error: 'Gambar tidak bisa dibaca' }; }
  }
}
module.exports = { Profiles };
