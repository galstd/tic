'use strict';
// Enkripsi data profil (AES-256-GCM). Kunci diturunkan dari password profil (scrypt + salt khusus) dan hanya ada di memori.
const crypto = require('crypto');
const b64 = (b) => b.toString('base64');

function enc(key, obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({ gb: 1, iv: b64(iv), tag: b64(c.getAuthTag()), ct: b64(ct) });
}
// Mengembalikan objek; melempar error bila terenkripsi tetapi kunci kosong/salah. File lama (teks biasa) tetap terbaca.
function dec(key, text) {
  const o = JSON.parse(text);
  if (!o || o.gb !== 1) return { obj: o, encrypted: false };
  if (!key) throw new Error('terkunci');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(o.iv, 'base64'));
  d.setAuthTag(Buffer.from(o.tag, 'base64'));
  const pt = Buffer.concat([d.update(Buffer.from(o.ct, 'base64')), d.final()]).toString('utf8');
  return { obj: JSON.parse(pt), encrypted: true };
}
module.exports = { enc, dec };
