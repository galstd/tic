'use strict';
// Panel kecil daftar video (kanan atas): thumbnail, ukuran, Download, buka di tab baru, salin link.
const { WebContentsView, ipcMain, clipboard } = require('electron');
const path = require('path');
let h, view = null, items = [], closedAt = 0;

function close() {
  if (!view) return;
  const v = view; view = null; closedAt = Date.now();
  const win = h.win();
  if (win && !win.isDestroyed()) win.contentView.removeChildView(v);
  setImmediate(() => { if (!v.webContents.isDestroyed()) v.webContents.close(); });
}

// cuplikan gambar video terbesar (atau bingkai pemutarnya) langsung dari layar
async function snapshot(wc) {
  try {
    const r = await wc.executeJavaScript(`(()=>{const e=[...document.querySelectorAll('video,iframe')].map(x=>[x.getBoundingClientRect(),x.tagName]).filter(([b])=>b.width>160&&b.height>90&&b.bottom>0&&b.top<innerHeight).sort((a,b)=>(b[1]==='VIDEO')-(a[1]==='VIDEO')||b[0].width*b[0].height-a[0].width*a[0].height)[0];return e&&{x:e[0].x,y:e[0].y,w:e[0].width,h:e[0].height}})()`);
    if (!r) return '';
    const z = wc.getZoomFactor();
    const img = await wc.capturePage({ x: Math.max(0, Math.round(r.x * z)), y: Math.max(0, Math.round(r.y * z)), width: Math.round(r.w * z), height: Math.round(r.h * z) });
    return img.isEmpty() ? '' : img.resize({ width: 192 }).toDataURL();
  } catch { return ''; }
}

async function toggle() {
  if (view) return close();
  if (Date.now() - closedAt < 300) return;   // klik tombol saat panel terbuka = tutup
  const src = h.source();
  if (!src) return;
  const win = h.win(), v = view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  v.setBackgroundColor('#00000000');
  const thumb = await snapshot(src.wc);
  items = await Promise.all(src.list.map((it) => h.describe(it)));
  if (view !== v) return;
  items.forEach((x, i) => { x.thumb = i === 0 ? thumb : ''; });
  const [w, ht] = win.getContentSize();
  const width = 360, height = Math.min(ht - h.top - 8, 46 + Math.max(1, items.length) * 118);
  v.setBounds({ x: w - width - 8, y: h.top + 4, width, height });
  win.contentView.addChildView(v);
  v.webContents.on('blur', () => { if (view === v) close(); });
  await v.webContents.loadFile(path.join(__dirname, 'ui', 'video.html'));
  if (view === v) v.webContents.focus();
}

function init(host) {
  h = host;
  const own = (e) => view && e.sender === view.webContents;
  ipcMain.on('vp:ready', (e) => { if (own(e)) e.sender.send('vp:data', items.map(({ source, ...x }) => x)); });
  ipcMain.on('vp:act', (e, d) => {
    if (!own(e) || !d) return;
    if (d.act === 'close') return close();
    const it = items[d.i];
    if (!it) return;
    if (d.act === 'copy') return clipboard.writeText(it.url);
    if (d.act === 'open' && it.canOpen) h.open(it.source);
    if (d.act === 'get') h.get(it.source, Number.isInteger(d.q) ? d.q : undefined);
    close();
  });
}
module.exports = { init, toggle, close };
