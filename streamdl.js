'use strict';
// Unduh video streaming HLS (.m3u8) dan DASH (.mpd) yang tidak diproteksi DRM.
// HLS -> satu berkas .ts (bisa diputar VLC/MPV, atau digabung ke mp4 dengan ffmpeg). Playlist AES-128 standar didekripsi memakai kunci yang
//   disediakan playlist-nya sendiri, sama seperti pemutar. SAMPLE-AES / Widevine / PlayReady / ContentProtection DITOLAK.
// DASH -> berkas video (.mp4) dan audio (.m4a) terpisah (tanpa ffmpeg tidak ada penggabungan).
// Siaran langsung tidak didukung.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_SEGS = 30000, CONC = 6, WINDOW = 24;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const abs = (base, u) => new URL(u, base).href;
const fail = (m) => { const e = new Error(m); e.user = true; return e; };

function attrs(s) {
  const o = {}; const re = /([A-Za-z0-9_-]+)=("[^"]*"|[^,]*)/g; let m;
  while ((m = re.exec(s))) o[m[1]] = m[2].replace(/^"|"$/g, '');
  return o;
}

function makeNet(ses, referer) {
  const headers = {};
  try { if (referer) { headers.Referer = referer; headers.Origin = new URL(referer).origin; } } catch { /* abaikan */ }
  const get = async (url, range) => {
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        const h = { ...headers }; if (range) h.Range = 'bytes=' + range;
        const r = await ses.fetch(url, { headers: h });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return Buffer.from(await r.arrayBuffer());
      } catch (e) { last = e; await sleep(400 * (i + 1)); }
    }
    throw last;
  };
  return { get, text: async (u) => (await get(u)).toString('utf8') };
}

/* ---------------- HLS ---------------- */
function parseMaster(text, base) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const variants = [], audio = {};
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    if (L.startsWith('#EXT-X-MEDIA:')) { const a = attrs(L.slice(13)); if (a.TYPE === 'AUDIO' && a.URI) audio[a['GROUP-ID']] = abs(base, a.URI); }
    else if (L.startsWith('#EXT-X-STREAM-INF:')) {
      const a = attrs(L.slice(18)); let j = i + 1;
      while (j < lines.length && (!lines[j] || lines[j].startsWith('#'))) j++;
      if (lines[j]) variants.push({ bw: Number(a.BANDWIDTH) || 0, res: a.RESOLUTION || '', url: abs(base, lines[j]), audio: a.AUDIO ? audio[a.AUDIO] || '' : '', gid: a.AUDIO || '' });
    }
  }
  // grup audio bisa didefinisikan setelah varian: resolusi ulang
  for (const v of variants) if (!v.audio && v.gid && audio[v.gid]) v.audio = audio[v.gid];
  return variants;
}
function parseMedia(text, base) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const segs = []; let key = null, map = null, seq = 0, endList = false, range = null, lastEnd = 0;
  for (const L of lines) {
    if (L.startsWith('#EXT-X-MEDIA-SEQUENCE:')) seq = Number(L.split(':')[1]) || 0;
    else if (L.startsWith('#EXT-X-ENDLIST')) endList = true;
    else if (L.startsWith('#EXT-X-KEY:')) {
      const a = attrs(L.slice(11));
      if (a.METHOD === 'NONE') key = null;
      else if (a.METHOD === 'AES-128' && a.URI && (!a.KEYFORMAT || a.KEYFORMAT === 'identity')) key = { uri: abs(base, a.URI), iv: a.IV || '' };
      else throw fail('Video ini diproteksi DRM/enkripsi khusus, tidak didukung.');
    } else if (L.startsWith('#EXT-X-MAP:')) { const a = attrs(L.slice(11)); map = { url: abs(base, a.URI), range: a.BYTERANGE ? byteRange(a.BYTERANGE, 0).spec : null }; }
    else if (L.startsWith('#EXT-X-BYTERANGE:')) { range = L.slice(17); }
    else if (L && !L.startsWith('#')) {
      let spec = null;
      if (range) { const r = byteRange(range, lastEnd); spec = r.spec; lastEnd = r.end; range = null; }
      segs.push({ url: abs(base, L), key, seq: seq++, range: spec });
    }
  }
  return { segs, map, endList };
}
function byteRange(s, prevEnd) {
  const [len, off] = String(s).split('@').map(Number);
  const start = Number.isFinite(off) ? off : prevEnd;
  return { spec: start + '-' + (start + len - 1), end: start + len };
}
function decrypt(buf, key, seq) {
  const iv = key.iv ? Buffer.from(key.iv.replace(/^0x/i, '').padStart(32, '0'), 'hex') : (() => { const b = Buffer.alloc(16); b.writeUInt32BE(seq >>> 0, 12); return b; })();
  const d = crypto.createDecipheriv('aes-128-cbc', key.data, iv);
  return Buffer.concat([d.update(buf), d.final()]);
}

async function writeSegments(net, items, outPath, progress) {
  // items: [{url, range, key?, seq?}], berurutan. Unduh paralel, tulis berurutan, memori dibatasi WINDOW segmen.
  const out = fs.createWriteStream(outPath);
  const keys = new Map(); let next = 0, written = 0, err = null; const done = new Map();
  const getKey = async (k) => { if (!keys.has(k.uri)) keys.set(k.uri, net.get(k.uri).then((b) => { if (b.length !== 16) throw fail('Kunci enkripsi tidak valid.'); return b; })); return keys.get(k.uri); };
  const worker = async () => {
    while (!err && next < items.length) {
      if (next - written >= WINDOW) { await sleep(25); continue; }
      const i = next++, it = items[i];
      try {
        let b = await net.get(it.url, it.range);
        if (it.key) b = decrypt(b, { data: await getKey(it.key), iv: it.key.iv }, it.seq);
        done.set(i, b);
      } catch (e) { err = e; }
    }
  };
  const pool = Array.from({ length: CONC }, worker);
  while (written < items.length && !err) {
    if (done.has(written)) {
      const b = done.get(written); done.delete(written);
      if (!out.write(b)) await new Promise((r) => out.once('drain', r));
      written++; progress(written, items.length);
    } else await sleep(20);
  }
  await Promise.allSettled(pool);
  await new Promise((r) => out.end(r));
  if (err) { try { fs.rmSync(outPath, { force: true }); } catch { /* abaikan */ } throw err; }
}

async function hls(net, url, text, o) {
  let mediaUrl = url, audioUrl = '';
  if (/#EXT-X-STREAM-INF/.test(text)) {
    const vs = parseMaster(text, url).sort((a, b) => b.bw - a.bw);
    if (!vs.length) throw fail('Playlist tidak berisi video.');
    const ch = vs[Math.max(0, Math.min(vs.length - 1, Number(o.pick) || 0))];
    mediaUrl = ch.url; audioUrl = ch.audio;
    text = await net.text(mediaUrl);
  }
  const files = [];
  const jobs = [{ url: mediaUrl, text, ext: '.ts', tag: '' }];
  if (audioUrl) jobs.push({ url: audioUrl, text: null, ext: '.ts', tag: ' (audio)' });
  for (let n = 0; n < jobs.length; n++) {
    const j = jobs[n];
    const pl = parseMedia(j.text || (await net.text(j.url)), j.url);
    if (!pl.endList) throw fail('Ini siaran langsung (live), belum didukung.');
    if (!pl.segs.length) throw fail('Playlist kosong.');
    if (pl.segs.length > MAX_SEGS) throw fail('Video terlalu panjang.');
    const items = [...(pl.map ? [{ url: pl.map.url, range: pl.map.range }] : []), ...pl.segs];
    if (pl.map) j.ext = '.mp4';
    const outPath = o.target(j.tag, j.ext);
    await writeSegments(net, items, outPath, (d, t) => o.progress((n + d / t) / jobs.length));
    files.push(outPath);
  }
  return files;
}

/* ---------------- DASH ---------------- */
const iso = (s) => { const m = /^P(?:(\d+)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(s || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const tag = (xml, name) => { const m = new RegExp('<' + name + '\\b([^>]*?)(/?)>', 'i').exec(xml); return m ? attrs(m[1]) : null; };
const blocks = (xml, name) => { const out = []; const re = new RegExp('<' + name + '\\b([^>]*?)(?:/>|>([\\s\\S]*?)</' + name + '>)', 'gi'); let m; while ((m = re.exec(xml))) out.push({ a: attrs(m[1]), inner: m[2] || '' }); return out; };
const sub = (tpl, vars) => tpl.replace(/\$(RepresentationID|Bandwidth|Number|Time)(?:%0(\d+)d)?\$/g, (_m, k, w) => { const v = String(vars[k]); return w ? v.padStart(Number(w), '0') : v; }).replace(/\$\$/g, '$');
const baseOf = (xml, cur) => { const m = /<BaseURL[^>]*>([^<]+)<\/BaseURL>/i.exec(xml); return m ? abs(cur, m[1].trim()) : cur; };

function dashTrack(set, rep, periodDur, base) {
  const inner = rep.inner, setInner = set.inner;
  base = baseOf(inner.replace(/<SegmentTemplate[\s\S]*?(<\/SegmentTemplate>|\/>)/i, ''), base);
  const tplB = blocks(inner, 'SegmentTemplate')[0] || blocks(setInner, 'SegmentTemplate')[0];
  const vars = { RepresentationID: rep.a.id || '', Bandwidth: rep.a.bandwidth || 0 };
  const items = [];
  if (tplB) {
    const t = tplB.a, ts = Number(t.timescale) || 1, start = t.startNumber != null ? Number(t.startNumber) : 1;
    if (t.initialization) items.push({ url: abs(base, sub(t.initialization, vars)) });
    const tl = blocks(tplB.inner, 'S');
    if (tl.length) {
      let time = 0, n = start;
      for (const s of tl) {
        if (s.a.t != null) time = Number(s.a.t);
        const rep_ = 1 + (Number(s.a.r) || 0), d = Number(s.a.d);
        for (let i = 0; i < rep_; i++) { items.push({ url: abs(base, sub(t.media, { ...vars, Number: n, Time: time })) }); n++; time += d; }
      }
    } else {
      const d = Number(t.duration) / ts;
      if (!d || !periodDur) throw fail('Manifest DASH ini tidak didukung (durasi segmen tidak diketahui).');
      const count = Math.ceil(periodDur / d);
      for (let i = 0; i < count; i++) items.push({ url: abs(base, sub(t.media, { ...vars, Number: start + i, Time: i * Number(t.duration) })) });
    }
    return items;
  }
  const list = blocks(inner, 'SegmentList')[0] || blocks(setInner, 'SegmentList')[0];
  if (list) {
    const ini = tag(list.inner, 'Initialization'); if (ini && ini.sourceURL) items.push({ url: abs(base, ini.sourceURL) });
    for (const s of blocks(list.inner, 'SegmentURL')) items.push({ url: abs(base, s.a.media) });
    return items;
  }
  if (/<BaseURL/i.test(inner)) return [{ url: base }];   // satu berkas utuh
  throw fail('Manifest DASH ini tidak didukung.');
}

async function dash(net, url, xml, o) {
  if (/type="dynamic"/i.test(xml)) throw fail('Ini siaran langsung (live), belum didukung.');
  if (/<ContentProtection/i.test(xml)) throw fail('Video ini diproteksi DRM, tidak bisa diunduh.');
  const period = blocks(xml, 'Period')[0];
  if (!period) throw fail('Manifest DASH tidak valid.');
  const mpd = tag(xml, 'MPD') || {};
  const pdur = iso(period.a.duration) || iso(mpd.mediaPresentationDuration);
  const base = baseOf(xml.split(/<Period\b/i)[0], url);
  const pbase = baseOf(period.inner.split(/<AdaptationSet\b/i)[0], base);
  const sets = blocks(period.inner, 'AdaptationSet');
  const reps = (kind) => {
    const l = [];
    for (const s of sets) for (const r of blocks(s.inner, 'Representation')) {
      const type = (s.a.contentType || r.a.contentType || '') + ' ' + (s.a.mimeType || r.a.mimeType || '');
      if (type.includes(kind)) l.push({ set: s, rep: r });
    }
    return l.sort((a, b) => (Number(b.rep.a.bandwidth) || 0) - (Number(a.rep.a.bandwidth) || 0));
  };
  const pick = (kind) => { const l = reps(kind); return kind === 'video' ? l[Math.max(0, Math.min(l.length - 1, Number(o.pick) || 0))] : l[0]; };
  const tracks = [['video', '.mp4', ''], ['audio', '.m4a', ' (audio)']].map(([k, ext, tg]) => ({ k, ext, tg, p: pick(k) })).filter((t) => t.p);
  if (!tracks.length) throw fail('Tidak ada trek video/audio yang bisa diunduh.');
  const files = [];
  for (let n = 0; n < tracks.length; n++) {
    const t = tracks[n];
    const items = dashTrack(t.p.set, t.p.rep, pdur, pbase);
    if (!items.length || items.length > MAX_SEGS) throw fail('Jumlah segmen tidak valid.');
    const outPath = o.target(tracks.length > 1 ? t.tg : '', t.ext);
    await writeSegments(net, items, outPath, (d, tt) => o.progress((n + d / tt) / tracks.length));
    files.push(outPath);
  }
  return files;
}

/** opts: { referer, target(tag, ext) -> path, progress(0..1) }. Mengembalikan daftar berkas yang tertulis. */
async function downloadStream(ses, url, opts) {
  const net = makeNet(ses, opts.referer);
  const text = await net.text(url);
  if (/^\s*#EXTM3U/.test(text)) return hls(net, url, text, opts);
  if (/<MPD\b/i.test(text)) return dash(net, url, text, opts);
  throw fail('Format streaming ini tidak dikenali.');
}
/** Daftar pilihan kualitas (urut dari tertinggi) untuk master HLS / MPD DASH; [] bila hanya satu. Indeksnya = opts.pick. */
async function listQualities(ses, url, referer) {
  const net = makeNet(ses, referer);
  const text = await net.text(url);
  const kb = (b) => (b ? Math.round(b / 1000) + ' kbps' : '');
  if (/^\s*#EXTM3U/.test(text)) {
    if (!/#EXT-X-STREAM-INF/.test(text)) return [];
    return parseMaster(text, url).sort((a, b) => b.bw - a.bw).map((v) => ({ label: [v.res, kb(v.bw)].filter(Boolean).join(' · ') || 'Varian' }));
  }
  if (/<MPD\b/i.test(text)) {
    const period = blocks(text, 'Period')[0]; if (!period) return [];
    const l = [];
    for (const s of blocks(period.inner, 'AdaptationSet')) for (const r of blocks(s.inner, 'Representation')) {
      const type = (s.a.contentType || r.a.contentType || '') + ' ' + (s.a.mimeType || r.a.mimeType || '');
      if (type.includes('video')) l.push({ bw: Number(r.a.bandwidth) || 0, w: r.a.width || s.a.width, h: r.a.height || s.a.height });
    }
    return l.sort((a, b) => b.bw - a.bw).map((v) => ({ label: [v.w && v.h ? v.w + '×' + v.h : '', kb(v.bw)].filter(Boolean).join(' · ') || 'Varian' }));
  }
  return [];
}
module.exports = { downloadStream, listQualities, parseMedia, parseMaster };
