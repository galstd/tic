'use strict';
// TicDrive: proses Python tersembunyi + satu view di area halaman (bukan tab).
const { app, WebContentsView, ipcMain, safeStorage, session } = require('electron');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = 18766, IDLE = 5 * 60, PART = 'persist:ticdrive';
let host, view, proc, visible = false, ready = false, hiddenAt = 0, attached = false;

const home = () => path.join(app.getPath('userData'), 'ticdrive');
const secretFile = () => path.join(home(), 'secret.bin');
const code = () => app.isPackaged ? path.join(process.resourcesPath, 'ticdrive') : path.join(__dirname, 'ticdrive');

function load() { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(secretFile()))); } catch { return null; } }
function save(d) {
  if (!safeStorage.isEncryptionAvailable()) return ui('error', 'Enkripsi sistem tidak tersedia; data tidak disimpan.');
  fs.mkdirSync(home(), { recursive: true });
  fs.writeFileSync(secretFile(), safeStorage.encryptString(JSON.stringify(d)));
}
function ui(ev, msg, extra) { if (view) view.webContents.send('drive:state', { ev, msg, ...extra }); }
function python() {
  for (const [cmd, pre] of [['py', ['-3']], ['python', []], ['python3', []]]) {
    if (spawnSync(cmd, [...pre, '-c', 'import sys'], { windowsHide: true }).status === 0) return [cmd, pre];
  }
  return null;
}

async function start() {
  const cfg = load();
  if (proc) return;
  if (!cfg) return ui('setup');
  const py = python();
  if (!py) return ui('error', 'Python 3 belum terpasang. Pasang dari python.org lalu coba lagi.');
  ui('info', 'Menghubungkan ke Telegram...');
  const key = crypto.randomBytes(24).toString('hex');
  await session.fromPartition(PART).cookies.set({ url: `http://127.0.0.1:${PORT}`, name: 'tic', value: key, sameSite: 'lax' });
  if (proc) return;
  fs.mkdirSync(home(), { recursive: true });
  const p = proc = spawn(py[0], [...py[1], '-u', path.join(code(), 'headless.py')], {
    windowsHide: true,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', TGDRIVE_HOME: home(), TGDRIVE_PORT: '18765', GALDRIVE_WEB_PORT: String(PORT) },
  });
  p.stderr.pipe(fs.createWriteStream(path.join(home(), 'log.txt')));
  p.stdin.on('error', () => {});
  p.stdin.write(JSON.stringify({ ...cfg, key }) + '\n');
  let buf = '';
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      let m; try { m = JSON.parse(buf.slice(0, i)); } catch { m = {}; }
      buf = buf.slice(i + 1);
      if (p !== proc) return;
      if (m.ev === 'session') save({ ...cfg, session: m.s });
      else if (m.ev === 'ready') { ready = true; if (view) view.webContents.loadURL(`http://127.0.0.1:${PORT}/`); }
      else if (m.ev === 'status') { if (!visible && !m.busy && m.idle > IDLE && Date.now() - hiddenAt > IDLE * 1000) sleep(); }
      else if (m.ev) ui(m.ev, m.msg || m.error, { what: m.what });
    }
  });
  const gone = () => { if (p === proc) { proc = null; ready = false; ui('error', 'TicDrive berhenti. Cek log.txt di folder data TicDrive.'); } };
  p.on('exit', gone); p.on('error', gone);
}

function stop() {
  const p = proc; proc = null; ready = false;
  if (p) p.stdin.end();   // Python menyimpan cadangan indeks lalu keluar sendiri
}
function sleep() {
  stop();
  if (view) { view.webContents.close(); view = null; }
}

function create() {
  view = new WebContentsView({ webPreferences: { partition: PART, preload: path.join(__dirname, 'preload-drive.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  view.setBackgroundColor('#141014');
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.webContents.on('before-input-event', host.onKey);
  if (!attached) { attached = true; host.attach(session.fromPartition(PART)); }
  view.webContents.loadFile(path.join(__dirname, 'ui', 'drive.html'));
}

function toggle() {
  if (visible) return hide();
  if (!view) { if (proc) stop(); create(); }
  visible = true;
  host.show();
}
function hide() {
  if (!visible) return;
  visible = false; hiddenAt = Date.now();
  host.hide(view);
}

function init(h) {
  host = h;
  const local = (e) => view && e.sender === view.webContents && e.senderFrame.url.startsWith('file:');
  ipcMain.on('drive:ready', (e) => { if (local(e)) { if (ready) view.webContents.loadURL(`http://127.0.0.1:${PORT}/`); else start(); } });
  ipcMain.on('drive:setup', (e, d) => {
    if (!local(e) || !d || !/^\d+$/.test(d.api_id) || !/^[0-9a-f]{32}$/i.test(d.api_hash) || !d.phone) return ui('setup', 'Periksa lagi api_id (angka), api_hash (32 karakter), dan nomor HP.');
    save({ api_id: d.api_id, api_hash: d.api_hash, phone: d.phone });
    start();
  });
  ipcMain.on('drive:answer', (e, v) => { if (local(e) && proc) proc.stdin.write(JSON.stringify({ value: String(v) }) + '\n'); });
  ipcMain.on('drive:reset', (e) => { if (local(e)) { stop(); fs.rmSync(secretFile(), { force: true }); ui('setup'); } });
  setInterval(() => { if (proc && ready && !visible) proc.stdin.write('status\n'); }, 30000);
  app.on('will-quit', stop);
}

module.exports = { init, toggle, hide, view: () => (visible ? view : null) };
