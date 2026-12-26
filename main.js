'use strict';
const { powerMonitor, app, BaseWindow, WebContentsView, ipcMain, Menu, session, clipboard, screen, dialog, net, shell, nativeImage } = require('electron');
const shield = require('./shield');
const vault = require('./vault');
const { Profiles } = require('./profiles');
const { Downloads, uniquePath, safeName, RISKY } = require('./downloads');
const streamdl = require('./streamdl');
const ticdrive = require('./ticdrive');
const videopop = require('./videopop');
const { isWebApp } = require('./webapps');
const { Passwords, csvToCreds } = require('./passwords');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const http = require('http');
const { BrowserWindow } = require('electron');

/* ------------------------------------------------------------------ */
/*  Konstanta                                                          */
/* ------------------------------------------------------------------ */
const M = 3;                    // margin antar elemen
const ICON = 26;                // ukuran tombol/tab
const TOP_H = ICON + 2 * M;     // tinggi bar atas = 32
const COL_W = ICON + 2 * M;     // lebar kolom kiri = 32
const HOT_W = 8;                // lebar zona pemicu favorit di tepi kiri
const RAIL_TOP = 112;           // bagian atas halaman dibiarkan bebas (tombol kembali milik situs ada di sana)
const RAIL_EDGE = 3;            // tab samping baru muncul bila kursor benar-benar mentok di tepi kiri...
const RAIL_DWELL = 200;         // ...dan diam di sana selama ini (ms)
const UI_DIR = path.join(__dirname, 'ui');

// DNS-over-HTTPS: DNS terenkripsi, melewati pemblokiran situs yang hanya dilakukan lewat DNS oleh ISP.
// Hanya server tetap ini yang diizinkan (tanpa input URL bebas).
const DNS_SERVERS = {
  system: null,
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  'cloudflare-aman': 'https://security.cloudflare-dns.com/dns-query',   // + blokir situs malware
  google: 'https://dns.google/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',                              // + blokir situs malware
};
let appliedDns = null;
function applyDns() {
  if (appliedDns === settings.dns) return;
  appliedDns = settings.dns;
  const url = DNS_SERVERS[settings.dns];
  try {
    if (url) app.configureHostResolver({ secureDnsMode: 'automatic', secureDnsServers: [url] });
    else app.configureHostResolver({ secureDnsMode: 'off', secureDnsServers: [] });
  } catch { /* versi lama: abaikan */ }
}
const ENGINES = {
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  ddg: 'https://duckduckgo.com/?q=',
  brave: 'https://search.brave.com/search?q=',
};
const FOLDER_ICONS = ['folder', 'star', 'heart', 'bookmark', 'home', 'briefcase', 'code', 'music', 'video', 'image',
  'book', 'globe', 'cart', 'mail', 'cloud', 'bolt', 'flame', 'game', 'coffee', 'user', 'shield', 'chat'];

const DEFAULTS = {
  newTabUrl: 'https://homepage.masgal.workers.dev',
  searchEngine: 'google',
  windowOpacity: 1,     // 0.4 - 1
  material: 'acrylic',  // acrylic | mica | tabbed | none
  tint: 55,             // 0 - 100
  accent: '#422f3e',
  tabMode: 'auto',      // auto | always | hidden
  edgeLine: true,       // garis penanda kecil di tepi kiri saat tab samping tersembunyi
  pwSave: true,         // tawarkan simpan & isi sandi
  driveBtn: true,
  gearAlways: false,    // tombol pengaturan selalu tampil (kalau false: ikut hide seperti tab)
  favMode: 'auto',      // auto | always | hidden (favorit pojok kiri bawah)
  dns: 'cloudflare',    // system | cloudflare | cloudflare-aman | google | quad9 (DNS-over-HTTPS)
  autoUpdate: true,     // cek pembaruan Chromium/Electron otomatis (saat mulai & tiap 12 jam)
  lang: 'id',           // bahasa situs (Accept-Language) & bahasa menu Chromium (berlaku penuh setelah restart)
  notifMute: false,     // bisukan semua notifikasi situs
  sleepMin: 5,          // tab latar belakang tidur setelah N menit (0 = mati)
  noSleep: [],          // situs yang tidak pernah ditidurkan
  askPerms: true,       // tanya dulu sebelum situs memakai kamera/mikrofon/lokasi/notifikasi
  unlock: true,         // izinkan salin teks & klik kanan walau situs melarang
  shieldOff: [],        // situs yang dikecualikan dari perisai
  shield: true,         // blokir iklan/pelacak/popup, upgrade https, konfirmasi file program
  forceMenu: true,      // paksa menu klik kanan di situs yang memblokirnya (kecuali aplikasi web)
  videoDl: true,        // tombol unduh video mengambang di atas video yang diputar
  vdlPos: { fx: 0.92, fy: 0.14 },   // posisi tombol (pecahan 0..1 dari area halaman), bisa digeser
  defaultAsked: false,  // pop-up "jadikan browser default" sudah pernah ditampilkan (sekali saja)
};

/* ------------------------------------------------------------------ */
/*  Pengaturan                                                         */
/* ------------------------------------------------------------------ */
let settings = { ...DEFAULTS };
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function toUrl(text) {
  const t = String(text || '').trim();
  if (!t || /\s/.test(t)) return null;
  if (/^https?:\/\//i.test(t)) { try { return new URL(t).href; } catch { return null; } }
  if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?([/?#].*)?$/i.test(t)) return 'http://' + t;
  if (/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t)) return 'https://' + t;
  return null;
}

function sanitize(s) {
  const o = { ...DEFAULTS };
  const nt = toUrl(s.newTabUrl);
  if (nt && !/^https:\/\/(www\.google\.com|www\.homepage\.masgal\.workers\.dev)\/?$/i.test(nt)) o.newTabUrl = nt;   // bawaan lama (Google) & alamat www yang salah otomatis diganti ke homepage
  if (ENGINES[s.searchEngine]) o.searchEngine = s.searchEngine;
  const op = Number(s.windowOpacity);
  if (Number.isFinite(op)) o.windowOpacity = Math.min(1, Math.max(0.4, op));
  if (['acrylic', 'mica', 'tabbed', 'none'].includes(s.material)) o.material = s.material;
  const t = Number(s.tint);
  if (Number.isFinite(t)) o.tint = Math.min(100, Math.max(0, t));
  if (typeof s.accent === 'string' && /^#[0-9a-f]{6}$/i.test(s.accent)) o.accent = s.accent;
  if (['auto', 'always', 'hidden'].includes(s.tabMode)) o.tabMode = s.tabMode;
  if (['auto', 'always', 'hidden'].includes(s.favMode)) o.favMode = s.favMode;
  else if (s.showFavorites === false) o.favMode = 'hidden';   // migrasi dari versi lama
  if (o.favMode === 'always') o.favMode = 'auto';   // favorit kini bagian dari tab samping: tampil / sembunyi
  o.edgeLine = s.edgeLine !== false;
  o.pwSave = s.pwSave !== false;
  o.gearAlways = s.gearAlways === true;
  o.driveBtn = s.driveBtn !== false;
  o.shield = s.shield !== false;
  o.unlock = s.unlock !== false;
  o.askPerms = s.askPerms !== false;
  o.notifMute = s.notifMute === true;
  if (['id', 'en-US'].includes(s.lang)) o.lang = s.lang;
  o.autoUpdate = s.autoUpdate !== false;
  o.defaultAsked = s.defaultAsked === true;
  o.videoDl = s.videoDl !== false;
  o.forceMenu = s.forceMenu !== false;
  { const p = s.vdlPos || {}, c = (n, d) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : d); o.vdlPos = { fx: c(p.fx, 0.92), fy: c(p.fy, 0.14) }; }
  o.sleepMin = [0, 5, 15, 30, 60].includes(s.sleepMin) ? s.sleepMin : 5;
  o.noSleep = (Array.isArray(s.noSleep) ? s.noSleep : []).filter((h) => typeof h === 'string' && /^[a-z0-9.-]{3,100}$/i.test(h)).slice(0, 100);
  if (Object.keys(DNS_SERVERS).includes(s.dns)) o.dns = s.dns;
  o.shieldOff = (Array.isArray(s.shieldOff) ? s.shieldOff : []).filter((h) => typeof h === 'string' && /^[a-z0-9.-]{3,100}$/i.test(h)).slice(0, 100);
  return o;
}
function loadSettings() {
  try { settings = sanitize({ ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }); }
  catch { settings = { ...DEFAULTS }; }
}
function saveSettings() { try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch { /* abaikan */ } }
function updateSettings(patch) { const old = settings.lang; settings = sanitize({ ...settings, ...patch }); saveSettings(); applySettings(); if (settings.lang !== old) applyLang(); }

const normalizeInput = (t) => toUrl(t) || ENGINES[settings.searchEngine] + encodeURIComponent(String(t).trim());

/* ------------------------------------------------------------------ */
/*  Favorit (folder + situs)                                           */
/* ------------------------------------------------------------------ */
let favorites = { folders: [] };
if (process.platform === 'win32') app.setAppUserModelId('local.tic');   // wajib agar notifikasi Windows tampil
const profiles = new Profiles();
// Data profil (favorit, pin, izin, sesi tab) dienkripsi bila profil berpassword. Kunci hanya di memori.
let profKey = null;
const readJsonP = (file) => vault.dec(profKey, fs.readFileSync(file, 'utf8')).obj;
function writeJsonP(file, obj) {
  const p = profiles.get(profiles.active);
  if (p && p.pass && !profKey) return;   // profil terkunci: jangan menimpa file terenkripsi
  fs.writeFileSync(file, profKey ? vault.enc(profKey, obj) : JSON.stringify(obj, null, 2));
}
const PROFILE_FILES = ['favorites.json', 'pins.json', 'permissions.json', 'session.json', 'passwords.json'];
// Ubah bentuk simpanan satu profil: dari kunci lama (atau teks biasa) ke kunci baru (atau teks biasa)
function reencryptProfile(id, oldKey, newKey) {
  for (const name of PROFILE_FILES) {
    const f = profiles.file_(id, name);
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    let obj;
    try { obj = vault.dec(oldKey, text).obj; } catch { try { obj = vault.dec(newKey, text).obj; } catch { continue; } }
    try { fs.writeFileSync(f, newKey ? vault.enc(newKey, obj) : JSON.stringify(obj, null, 2)); } catch { /* abaikan */ }
  }
}
const favFile = () => profiles.file_(profiles.active, 'favorites.json');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const isHttpOrData = (u) => typeof u === 'string' && /^(https?:\/\/|data:image\/)/i.test(u);
const isHttp = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

function sanitizeFavs(d) {
  const folders = [];
  for (const f of (d && Array.isArray(d.folders) ? d.folders : [])) {
    if (!f || typeof f !== 'object') continue;
    const items = [];
    for (const it of Array.isArray(f.items) ? f.items : []) {
      if (it && isHttp(it.url)) items.push({ id: String(it.id || uid()), title: String(it.title || it.url).slice(0, 200), url: it.url });
    }
    folders.push({
      id: String(f.id || uid()),
      name: String(f.name || 'Folder').slice(0, 40),
      icon: FOLDER_ICONS.includes(f.icon) ? f.icon : 'folder',
      color: /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#7a4a6e',
      items,
    });
  }
  return { folders };
}
function loadFavs() {
  try { favorites = sanitizeFavs(readJsonP(favFile())); } catch { favorites = { folders: [] }; }
}
function saveFavs() { try { writeJsonP(favFile(), favorites); } catch { /* abaikan */ } }

function currentPage() {
  const t = tabs.get(activeId);
  return t && isHttp(t.url) ? { title: t.title || t.url, url: t.url } : null;
}
function addCurrentTo(folder, title) {
  const p = currentPage();
  if (!p || folder.items.some((i) => i.url === p.url)) return;
  const name = String(title || '').trim() || String(p.title);
  folder.items.push({ id: uid(), title: name.slice(0, 200), url: p.url });
}

/* ------------------------------------------------------------------ */
/*  Pin (maks 5) + badge notifikasi                                    */
/* ------------------------------------------------------------------ */
const MAX_PINS = 5;
let pins = [];
const pinFile = () => profiles.file_(profiles.active, 'pins.json');
const normUrl = (u) => { try { const x = new URL(u); x.hash = ''; return x.href; } catch { return String(u); } };
const hostOfUrl = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
function loadPins() {
  try {
    const d = readJsonP(pinFile());
    pins = (Array.isArray(d) ? d : []).filter((x) => x && isHttp(x.url)).slice(0, MAX_PINS).map((x) => ({
      id: String(x.id || uid()), url: x.url, title: String(x.title || x.url).slice(0, 120),
      favicon: typeof x.favicon === 'string' && /^(https?:|data:image\/)/i.test(x.favicon) ? x.favicon : '',
    }));
  } catch { pins = []; }
}
function savePins() { try { writeJsonP(pinFile(), pins); } catch { /* abaikan */ } }
// Jumlah notifikasi dibaca dari judul halaman, mis. "(3) WhatsApp", "(12) Gmail", "[2] Discord"
function parseBadge(title) {
  const m = /^\s*[([]\s*(\d{1,4})\s*\+?\s*[)\]]/.exec(String(title || ''));
  return m ? Number(m[1]) : 0;
}

/* ------------------------------------------------------------------ */
/*  State                                                              */
/* ------------------------------------------------------------------ */
let win = null, ui = null, rail = null, favs = null;
const tabs = new Map();
let order = [];
let activeId = null;
let nextId = 1;
let fsTab = null;
let railSize = { w: 0, h: 0 };
// Split: halaman kiri = tab aktif, halaman kanan = tab lain (opsional ukuran HP) dengan pembatas yang bisa digeser
let divV = null, split = null;            // split = { id, frac, divX }
const SPLIT_GAP = 8, PHONE_W = 390;
const phoneWc = new Set();
const mobileUA = () => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split('.')[0]}.0.0.0 Mobile Safari/537.36`;
let railPanel = false;          // panel Pengaturan/Unduhan terbuka: view rail boleh setinggi halaman
let favsSize = { w: 0, h: 0 };
let favsMode = 'closed';        // closed | menu | add
let favsAnchorX = 100;
let blockedCount = 0;
const blockLog = [];
// Izin situs: selalu tanya. "Selalu izinkan" disimpan per profil & per situs (permissions.json) dan bisa dicabut di Pengaturan > Izin.
const PERM_LABEL = { camera: 'kamera', microphone: 'mikrofon', geolocation: 'lokasi', notifications: 'notifikasi', 'clipboard-read': 'isi clipboard', 'local-fonts': 'font lokal' };
let grants = {};
const permFile = () => profiles.file_(profiles.active, 'permissions.json');
function loadPerms() {
  grants = {};
  try {
    const d = readJsonP(permFile());
    for (const [h, v] of Object.entries(d)) if (/^[a-z0-9.:\-\[\]]{1,100}$/i.test(h) && Array.isArray(v)) grants[h] = v.filter((k) => PERM_LABEL[k]);
  } catch { /* belum ada */ }
}
const pwFile = () => profiles.file_(profiles.active, 'passwords.json');
const passwords = new Passwords({ read: () => readJsonP(pwFile()), write: (o) => writeJsonP(pwFile(), o) });
const savePerms = () => { try { writeJsonP(permFile(), grants); } catch { /* abaikan */ } };
const granted = (h, k) => !!(grants[h] && grants[h].includes(k));
function permKeys(permission, details) {
  if (permission === 'media') {
    const m = (details && (details.mediaTypes || (details.mediaType ? [details.mediaType] : []))) || [];
    const k = [];
    if (m.includes('video')) k.push('camera');
    if (m.includes('audio')) k.push('microphone');
    return k.length ? k : ['camera', 'microphone'];
  }
  return PERM_LABEL[permission] ? [permission] : [];
}
const permQ = [];
let permCur = null;
function nextPerm() {
  if (permCur || !permQ.length || !ui || ui.webContents.isDestroyed()) return;
  permCur = permQ.shift();
  ui.webContents.send('perm:ask', { id: permCur.id, host: permCur.host, keys: permCur.keys.map((k) => PERM_LABEL[k]) });
  const id = permCur.id;
  permCur.timer = setTimeout(() => answerPerm(id, 'deny'), 90000);
}
function answerPerm(id, ans) {
  if (!permCur || permCur.id !== id) return;
  clearTimeout(permCur.timer);
  const r = permCur; permCur = null;
  if (ans === 'always') { grants[r.host] = [...new Set([...(grants[r.host] || []), ...r.keys])]; savePerms(); }
  try { r.cb(ans === 'always' || ans === 'once'); } catch { /* tab sudah ditutup */ }
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('perm:close', { id });
  push(); nextPerm();
}
function dropPerms(wc) {
  for (let i = permQ.length - 1; i >= 0; i--) if (permQ[i].wc === wc) { try { permQ[i].cb(false); } catch { /* abaikan */ } permQ.splice(i, 1); }
  if (permCur && permCur.wc === wc) answerPerm(permCur.id, 'deny');
}
// Situs login/pembayaran: popup & redirect-nya dibiarkan (login Google/Apple/Microsoft dll. memakai popup yang butuh window.opener)
const AUTH_HOSTS = ['accounts.google.com', 'accounts.youtube.com', 'appleid.apple.com', 'idmsa.apple.com', 'login.microsoftonline.com', 'login.live.com', 'login.microsoft.com',
  'github.com', 'gitlab.com', 'discord.com', 'www.facebook.com', 'm.facebook.com', 'facebook.com', 'x.com', 'twitter.com', 'api.twitter.com', 'www.linkedin.com',
  'auth0.com', 'okta.com', 'clerk.com', 'clerk.accounts.dev', 'stripe.com', 'paypal.com', 'claude.ai', 'anthropic.com', 'openai.com', 'chatgpt.com', 'cloudflare.com', 'challenges.cloudflare.com'];
const isAuthHost = (h) => !!h && AUTH_HOSTS.some((x) => h === x || h.endsWith('.' + x));
const isAuthUrl = (u) => { const h = hostOfUrl(u); return isAuthHost(h) || (/\/(oauth2?|authorize|signin|sign-in|sso|login)(\/|\?|$)/i.test(u) && !shield.blockedHost(h)); };
const shieldOn = (u) => { if (!settings.shield) return false; const h = hostOfUrl(u); return !settings.shieldOff.some((x) => h === x || h.endsWith('.' + x)); };
function noteBlock(kind, url) {
  blockedCount++;
  blockLog.push({ kind, url: String(url).slice(0, 140) }); if (blockLog.length > 8) blockLog.shift();
  push();
}
const upgrades = new Map(), httpOk = new Set();
let locked = false;             // profil berpassword dikunci saat aplikasi dibuka
let uiH = TOP_H;                // tinggi view bar atas (membesar sebentar untuk tooltip pin)

const views = () => [ui, rail, favs];
function viewOf(e) {
  if (e.sender === ui?.webContents) return 'ui';
  if (e.sender === rail?.webContents) return 'rail';
  if (e.sender === favs?.webContents) return 'favs';
  return null;
}
const isUi = (e) => viewOf(e) !== null;
const activeTab = () => tabs.get(activeId);

/* ------------------------------------------------------------------ */
/*  Kirim state ke UI                                                  */
/* ------------------------------------------------------------------ */
let pushPending = false;
function push() {
  if (pushPending) return;
  pushPending = true;
  setImmediate(() => { pushPending = false; broadcast(); });
}
function broadcast() {
  if (!ui || views().some((v) => v.webContents.isDestroyed())) return;
  const t = activeTab();
  const wc = t && t.view && !t.view.webContents.isDestroyed() ? t.view.webContents : null;
  const state = {
    tabs: order.map((id) => {
      const x = tabs.get(id);
      return { id, title: x.title, favicon: x.favicon, url: x.url, loading: x.loading, badge: parseBadge(x.title), sleeping: !x.view };
    }),
    activeId,
    driveOn: !!ticdrive.view(),
    videos: settings.videoDl === false ? 0 : (vm.get((tabs.get(activeId) && tabs.get(activeId).view) ? tabs.get(activeId).view.webContents.id : -1)?.list?.size || 0),
    canGoBack: !!wc && wc.navigationHistory.canGoBack(),
    settings,
    favorites,
    favsMode,
    pins: pins.map((p) => {
      const h = hostOfUrl(p.url);
      const badge = Math.max(0, ...order.map((id) => tabs.get(id)).filter((t) => hostOfUrl(t.url) === h).map((t) => parseBadge(t.title)));
      return { id: p.id, url: p.url, title: p.title, favicon: p.favicon, badge };
    }),
    pinnedId: (() => { const p = currentPage(); const k = p && normUrl(p.url); const f = k && pins.find((x) => normUrl(x.url) === k); return f ? f.id : null; })(),
    pinsFull: pins.length >= MAX_PINS,
    media,
    blocked: blockedCount,
    blockLog,
    permGrants: Object.entries(grants).map(([host, keys]) => ({ host, keys })),
    pwList: passwords.publicList(),
    pwOk: passwords.available(),
    learned: shield.learnedCount(),
    appUpd: { ...appUpd, current: app.getVersion(), chromium: process.versions.chrome },
    siteHost: (() => { const t = activeTab(); return t && isHttp(t.url) ? hostOfUrl(t.url) : ''; })(),
    activeProfile: profiles.active,
    locked,
    downloads: dl.list(),
    isDefault: defaultState,
    split: split ? { id: split.id, phone: !!(tabs.get(split.id) || {}).phone } : null,
  };
  for (const v of views()) v.webContents.send('state', state);
}

/* ------------------------------------------------------------------ */
/*  Layout                                                             */
/* ------------------------------------------------------------------ */
let lastAvail = -1;
function layout() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  const full = fsTab !== null;
  const avail = Math.max(0, h - TOP_H);

  ui.setVisible(!full);
  rail.setVisible(!full && !locked);
  favs.setVisible(!full && !locked && favsMode === 'add');

  const t = activeTab();
  const st = split && !full ? tabs.get(split.id) : null;
  const sp = st && st.view && st !== t ? st : null;
  let lw = w;
  if (sp) {
    const rw = Math.round(Math.max(Math.min(200, w / 3), Math.min(split.frac * w, w - Math.min(320, w / 2) - SPLIT_GAP)));
    split.frac = rw / w;
    lw = w - rw - SPLIT_GAP;
    split.divX = lw;
    divV.setBounds({ x: lw, y: TOP_H, width: SPLIT_GAP, height: avail });
    sp.view.setBounds({ x: lw + SPLIT_GAP, y: TOP_H, width: rw, height: avail });
    if (sp.phone) {
      const k = rw + 'x' + avail;
      if (sp.emu !== k) { sp.emu = k; try { sp.view.webContents.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: { width: rw, height: avail }, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: 0, viewSize: { width: rw, height: avail }, scale: 1 }); } catch { /* abaikan */ } }
    }
  }
  if (divV) divV.setVisible(!!sp);
  const dv = ticdrive.view();
  if (dv) { dv.setBounds({ x: 0, y: TOP_H, width: w, height: avail }); dv.setVisible(!full && !locked); }
  if (t && t.view) t.view.setBounds({ x: 0, y: full ? 0 : TOP_H, width: lw, height: full ? h : avail });
  ui.setBounds({ x: 0, y: 0, width: w, height: locked ? h : Math.min(h, Math.max(TOP_H, uiH)) });

  if (avail !== lastAvail && rail && !rail.webContents.isDestroyed()) { lastAvail = avail; rail.webContents.send('rail:avail', avail); }
  const reserve = 0;
  const off = railPanel ? 0 : Math.min(RAIL_TOP, Math.max(0, avail - 160));
  rail.setBounds({
    x: 0, y: TOP_H + off,
    width: Math.min(w, Math.max(1, railSize.w)),
    height: Math.min(Math.max(1, avail - off - reserve), Math.max(1, railSize.h)),
  });

  const fw = Math.min(w, Math.max(1, favsSize.w));
  const fh = Math.min(avail, Math.max(1, favsSize.h));
  if (favsMode === 'add') favs.setBounds({ x: Math.max(0, Math.min(favsAnchorX, w - fw)), y: TOP_H + 2, width: fw, height: fh });
  else favs.setBounds({ x: 0, y: h - 1, width: 1, height: 1 });
}

function front() {
  const st = split && tabs.get(split.id);
  if (st && st.view) win.contentView.addChildView(st.view);
  if (divV) win.contentView.addChildView(divV);
  const dv = ticdrive.view();
  if (dv) win.contentView.addChildView(dv);
  for (const v of views()) win.contentView.addChildView(v);   // UI selalu di atas halaman
}

/* ------------------------------------------------------------------ */
/*  Tab                                                                */
/* ------------------------------------------------------------------ */
function peekRail() {
  if (rail && !rail.webContents.isDestroyed()) rail.webContents.send('peek');
}

function createTab(url, { background = false, popup = false, phone = false, lazy = false } = {}) {
  if (locked) return null;
  const id = nextId++;
  const tab = { id, view: null, lastActive: Date.now(), sleeping: false, firstUrl: url || '', openerUrl: (activeTab() && activeTab().url) || '', title: 'Tab baru', favicon: '', url: url || '', loading: false, gesture: 0, popup, born: Date.now(), phone, emu: '' };
  tabs.set(id, tab);
  order.push(id);
  if (lazy && isHttp(url)) {   // dipulihkan dalam keadaan tidur: tidak memakai RAM sampai tabnya dibuka
    tab.sleeping = true; tab.title = hostOfUrl(url) || tab.title;
    push();
    return tab;
  }
  buildView(tab);
  tab.view.webContents.loadURL(url || settings.newTabUrl).catch(() => {});
  if (background) push(); else activate(id);
  peekRail();
  return tab;
}

function buildView(tab) {
  const view = new WebContentsView({
    webPreferences: { partition: profiles.partition(profiles.active), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  view.setBackgroundColor('#ffffff');
  try { view.webContents.setWebRTCIPHandlingPolicy('default_public_interface_only'); } catch { /* abaikan */ }
  tab.view = view;
  if (tab.phone) { phoneWc.add(view.webContents.id); view.webContents.setUserAgent(mobileUA()); }
  wireTab(tab);
}
function setPhone(t, on) {
  if (!t || !!t.phone === on) return;
  t.phone = on; t.emu = '';
  if (!t.view) return;
  const wc = t.view.webContents;
  if (on) { phoneWc.add(wc.id); wc.setUserAgent(mobileUA()); return; }
  phoneWc.delete(wc.id);
  wc.setUserAgent(cleanUA());
  try { wc.disableDeviceEmulation(); } catch { /* abaikan */ }
  if (isHttp(t.url)) wc.reload();
}
function openSplit(url, phone) {
  if (locked || fsTab !== null || !win) return;
  const [w] = win.getContentSize();
  let st = split && tabs.get(split.id);
  if (!st || st === activeTab()) {
    st = createTab(url || settings.newTabUrl, { background: true, phone });
    split = { id: st.id, frac: phone ? (PHONE_W + SPLIT_GAP) / w : 0.5, divX: 0 };
  } else {
    wake(st);
    setPhone(st, phone);
    if (url) st.view.webContents.loadURL(url).catch(() => {});
    if (phone) split.frac = (PHONE_W + SPLIT_GAP) / w;
  }
  front(); layout(); push();
}
function endSplit() {
  if (!split) return;
  const st = tabs.get(split.id);
  split = null;
  if (st) { setPhone(st, false); if (st.view) { try { win.contentView.removeChildView(st.view); } catch { /* abaikan */ } } }
  if (divV) divV.setVisible(false);
  layout(); push();
}
// Tab tidur: halaman dibuang dari memori, entri tab tetap ada dan dimuat ulang saat dibuka.
function wake(tab) {
  if (tab.view) return;
  buildView(tab);
  tab.sleeping = false;
  if (isHttp(tab.url)) tab.view.webContents.loadURL(tab.url).catch(() => {});
}
function sleepTab(t) {
  if (!t.view || t.id === activeId) return;
  const wc = t.view.webContents;
  if (!wc.isDestroyed()) dropPerms(wc);
  try { win.contentView.removeChildView(t.view); } catch { /* abaikan */ }
  if (!wc.isDestroyed()) wc.close();
  t.view = null; t.sleeping = true; t.loading = false; t.click = null;
  push();
}
const hostMatch = (h, x) => h === x || h.endsWith('.' + x);
function canSleep(t, now) {
  if (!t.view || t.id === activeId || t.view.webContents.isDestroyed() || (split && split.id === t.id)) return false;
  if (now - (t.lastActive || 0) < settings.sleepMin * 60000) return false;
  const wc = t.view.webContents;
  if (!isHttp(t.url) || t.loading || wc.isLoading() || wc.isCurrentlyAudible() || wc.isDevToolsOpened()) return false;
  if (media && media.tabId === t.id) return false;
  if (fsTab === t.id) return false;
  const h = hostOfUrl(t.url);
  if (!h || settings.noSleep.some((x) => hostMatch(h, x))) return false;
  if (pins.some((p) => hostMatch(h, hostOfUrl(p.url)))) return false;   // situs yang di-pin tetap hidup
  if (granted(h, 'notifications')) return false;                         // situs dengan izin notifikasi tetap hidup
  return true;
}
function sweepSleep() {
  if (!win || !settings.sleepMin) return;
  const now = Date.now();
  for (const t of [...tabs.values()]) if (canSleep(t, now)) sleepTab(t);
}

function wireTab(tab) {
  const wc = tab.view.webContents;
  wc.on('page-title-updated', (_e, title) => { tab.title = title || tab.title; push(); });
  wc.on('page-favicon-updated', (_e, icons) => {
    tab.favicon = icons[0] || '';
    const h = hostOfUrl(tab.url);
    let changed = false;
    for (const p of pins) if (tab.favicon && !p.favicon && hostOfUrl(p.url) === h) { p.favicon = tab.favicon; changed = true; }
    if (changed) savePins();
    push();
  });
  wc.on('did-start-loading', () => { tab.loading = true; push(); });
  wc.on('did-stop-loading', () => { tab.loading = false; tab.url = wc.getURL(); push(); });
  wc.on('did-navigate', (_e, url) => {
    tab.url = url; tab.favicon = '';
    try { tab.title = new URL(url).host; } catch { /* abaikan */ }
    push();
  });
  wc.on('did-navigate-in-page', (_e, url, isMain) => { if (isMain) { tab.url = url; push(); pwOnNav(wc); } });
  wc.on('did-navigate', () => pwOnNav(wc));

  // "gesture" = klik/ketikan pengguna terakhir di tab ini; popup & pindah halaman lintas-situs tanpa gesture dianggap iklan
  const stamp = () => { tab.gesture = Date.now(); };
  // klik asli (kiri / Enter) di frame utama, dilaporkan preload-media.js; klik kanan & klik di iframe tidak dihitung
  wc.ipc.on('gb:click', (e, d) => {
    if (!d || e.senderFrame !== wc.mainFrame) return;
    stamp(); if (rail && !rail.webContents.isDestroyed()) rail.webContents.send('panel:autoclose');
    tab.click = { t: Date.now(), interactive: !!d.interactive, href: typeof d.href === 'string' ? d.href : '' };
  });
  // klik notifikasi -> situs memanggil window.focus(): buka tab-nya (hanya situs ber-izin notifikasi, maks 1x/10 dtk)
  let lastFocus = 0;
  wc.ipc.on('gb:focus', (e) => {
    if (e.senderFrame !== wc.mainFrame || settings.notifMute || Date.now() - lastFocus < 10000) return;
    if (!granted(hostOfUrl(tab.url), 'notifications') || !tabs.has(tab.id)) return;
    lastFocus = Date.now();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
    if (activeId !== tab.id && !locked) activate(tab.id);
  });
  const recent = (ms) => Date.now() - tab.gesture < ms;
  const site = (h) => h.split('.').slice(-2).join('.');
  const norm = (u) => { try { const x = new URL(u); x.hash = ''; return x.href; } catch { return String(u); } };
  let tarpitNext = false, authNext = false;
  // Popup iklan "ditelan": jendela disembunyikan lalu dihancurkan, sehingga skrip iklan mengira popup berhasil
  // (kalau dijawab "gagal", skrip biasanya mengalihkan halaman ini sendiri ke iklan).
  const tarpit = (kind, url) => { noteBlock(kind, url); tarpitNext = true; return { action: 'allow', overrideBrowserWindowOptions: { show: false, width: 1, height: 1, webPreferences: { sandbox: true, javascript: false } } }; };
  wc.on('did-create-window', (child) => {
    if (tarpitNext) { tarpitNext = false; setImmediate(() => { try { child.destroy(); } catch { /* abaikan */ } }); return; }
    if (authNext) {   // popup login: jendela sungguhan (window.opener tetap hidup agar hasil login kembali ke halaman asal)
      authNext = false;
      try { child.setMenuBarVisibility(false); child.webContents.setWindowOpenHandler(({ url }) => { if (isHttp(url)) child.webContents.loadURL(url).catch(() => {}); return { action: 'deny' }; }); } catch { /* abaikan */ }
    }
  });
  wc.setWindowOpenHandler(({ url, features, disposition }) => {
    const blank = !url || url === 'about:blank';   // login sering membuka jendela kosong dulu lalu mengarahkannya
    if (!isHttp(url) && !blank) return { action: 'deny' };
    const authWin = { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 700, autoHideMenuBar: true, show: true, webPreferences: { sandbox: true, contextIsolation: true } } };
    if (blank) {
      if (!shieldOn(tab.url) || (isAuthHost(hostOfUrl(tab.url)) && tab.click && Date.now() - tab.click.t < 60000)) { authNext = true; return authWin; }
      return tarpit('popup kosong', 'about:blank');
    }
    // jendela popup sungguhan (window.open dengan ukuran/fitur) atau URL login harus tetap terhubung ke halaman asal (window.opener);
    // kalau dijadikan tab biasa, hasil login tidak kembali dan situs menampilkan "Popup was blocked".
    const asWindow = disposition === 'new-window' || /width|height|popup/i.test(features || '') || isAuthUrl(url);
    const open = () => { if (asWindow) { authNext = true; return authWin; } createTab(url, { popup: true }); return { action: 'deny' }; };
    if (!shieldOn(tab.url)) return open();
    const host = hostOfUrl(url);
    if (shield.blockedHost(host)) return tarpit('popup iklan', url);
    // popup login (Google dll.): izinkan bila ada klik asli dalam 60 dtk terakhir (login bisa memanggil popup setelah jeda jaringan)
    if (isAuthUrl(url) && tab.click && Date.now() - tab.click.t < 60000) {
      authNext = true;
      return authWin;
    }
    const c = tab.click;
    const fresh = c && c.interactive && Date.now() - c.t < 1500;
    if (!fresh) return tarpit('popup', url);
    // klik pada tautan A tetapi skrip malah membuka situs lain B = iklan yang menumpang klik
    if (c.href && site(host) !== site(hostOfUrl(c.href)) && site(host) !== site(hostOfUrl(tab.url)) && norm(url) !== norm(c.href)) return tarpit('popup tumpangan', url);
    return open();
  });
  wc.on('will-navigate', (e, url) => {
    if (!isHttp(url)) { e.preventDefault(); return; }
    if (!shieldOn(tab.url)) return;
    const cross = tab.url && site(hostOfUrl(url)) !== site(hostOfUrl(tab.url));
    if (!cross) return;
    if (isAuthHost(hostOfUrl(url)) || isAuthHost(hostOfUrl(tab.url))) return;   // alur login: dari/ke situs login tidak dihalangi
    const c = tab.click;
    const hijack = c && c.href && Date.now() - c.t < 30000 && site(hostOfUrl(url)) !== site(hostOfUrl(c.href));
    if (shield.blockedHost(hostOfUrl(url)) || !recent(30000) || hijack) { e.preventDefault(); noteBlock('pindah halaman', url); }
  });
  // Renderer mati/macet (mis. situs berat seperti Photopea memuat ribuan font): muat ulang otomatis agar tab tidak blank selamanya
  let crashes = 0, lastCrash = 0;
  wc.on('render-process-gone', (_e, d) => {
    if (!d || d.reason === 'clean-exit' || d.reason === 'killed' || wc.isDestroyed() || !isHttp(tab.url)) return;
    const now = Date.now();
    crashes = now - lastCrash < 60000 ? crashes + 1 : 1; lastCrash = now;
    if (crashes <= 2) setTimeout(() => { if (!wc.isDestroyed()) wc.loadURL(tab.url).catch(() => {}); }, 500);
  });
  wc.on('did-fail-load', (_e, code, _d, vurl, isMain) => {
    if (!isMain || code === -3) return;
    const orig = upgrades.get(vurl);
    if (orig) { upgrades.delete(vurl); httpOk.add(hostOfUrl(orig)); wc.loadURL(orig).catch(() => {}); }
  });
  wc.on('dom-ready', () => {
    if (shieldOn(wc.getURL()) && !shield.SKIP_TOP.test(hostOfUrl(wc.getURL()))) wc.insertCSS(shield.COSMETIC).catch(() => {});
    if (settings.unlock && isHttp(wc.getURL()) && !isWebApp(hostOfUrl(wc.getURL()))) {
      const keep = ':not(input):not(textarea):not(.monaco-editor *):not(.CodeMirror *):not(.cm-editor *):not(.ace_editor *)';
      wc.insertCSS(`html,body,body *${keep}{-webkit-user-select:text!important;user-select:text!important}`).catch(() => {});
    }
  });

  wc.on('did-stop-loading', () => { const u = hintRetryWc.get(wc.id); if (u) { hintRetryWc.delete(wc.id); if (!wc.isDestroyed() && wc.getURL() === u) wc.reload(); } });
  wc.on('did-start-navigation', (ev) => { if (ev.isMainFrame && !ev.isSameDocument) { const v = vm.get(wc.id); if (v) { clearTimeout(v.t); vm.delete(wc.id); } cfChallenge.delete(wc.id); try { wc.mainFrame.send('vdl:list', []); } catch { /* abaikan */ } } });
  wc.on('enter-html-full-screen', () => { if (tab.id === activeId) { fsTab = tab.id; win.setFullScreen(true); layout(); } });
  wc.on('leave-html-full-screen', () => { if (fsTab === tab.id) { fsTab = null; win.setFullScreen(false); layout(); } });
  wc.on('before-input-event', onKey);

  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (isHttp(p.linkURL)) {
      items.push(
        { label: 'Buka tautan di tab baru', click: () => createTab(p.linkURL) },
        { label: 'Salin alamat tautan', click: () => clipboard.writeText(p.linkURL) },
        { type: 'separator' },
      );
    }
    const cv = tab.ctxVideo && Date.now() - tab.ctxVideo.at < 2000 ? tab.ctxVideo : null;
    tab.ctxVideo = null;
    const vsrc = cv ? cv.src : (p.mediaType === 'video' ? p.srcURL : '');
    if (vsrc && settings.videoDl !== false) {
      const saveVideo = () => {
        try { if (cv && cv.frame && !cv.frame.detached) return cv.frame.send('vdl:save'); } catch { /* lanjut ke unduh langsung */ }
        if (isHttp(vsrc)) { try { wc.downloadURL(vsrc, { headers: cv && cv.page ? { Referer: cv.page } : {} }); } catch { wc.downloadURL(vsrc); } }
      };
      items.push(
        { label: 'Simpan video sebagai...', click: saveVideo },
        { label: 'Salin alamat video', enabled: isHttp(vsrc), click: () => clipboard.writeText(vsrc) },
        { label: 'Buka video di tab baru', enabled: isHttp(vsrc), click: () => createTab(vsrc) },
        { type: 'separator' },
      );
    }
    if (p.mediaType === 'image' && isHttpOrData(p.srcURL)) {
      items.push(
        { label: 'Simpan gambar...', click: () => wc.downloadURL(p.srcURL) },
        { label: 'Salin gambar', click: () => wc.copyImageAt(p.x, p.y) },
        { label: 'Buka gambar di tab baru', enabled: isHttp(p.srcURL), click: () => createTab(p.srcURL) },
        { label: 'Salin alamat gambar', enabled: isHttp(p.srcURL), click: () => clipboard.writeText(p.srcURL) },
        { type: 'separator' },
      );
    }
    if (isHttp(p.linkURL)) items.splice(items.findIndex((x) => x.type === 'separator'), 0, { label: 'Unduh tautan', click: () => wc.downloadURL(p.linkURL) });
    if (p.selectionText) items.push({ role: 'copy', label: 'Salin' });
    if (p.isEditable) items.push({ role: 'paste', label: 'Tempel' });
    if (items.length && items[items.length - 1].type !== 'separator') items.push({ type: 'separator' });
    items.push(
      { label: 'Kembali', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: 'Muat ulang', click: () => wc.reload() },
      { type: 'separator' },
      { label: 'Inspect', click: () => wc.inspectElement(p.x, p.y) },
    );
    Menu.buildFromTemplate(items).popup();
  });
}

function activate(id) {
  const t = tabs.get(id);
  if (!t) return;
  ticdrive.hide();
  videopop.close();
  if (split && split.id === id) endSplit();   // tab panel kanan dipilih: jadikan tab utama
  const prev = tabs.get(activeId);
  if (prev && prev !== t) { prev.lastActive = Date.now(); if (prev.view) win.contentView.removeChildView(prev.view); }
  wake(t);
  t.lastActive = Date.now();
  activeId = id;
  win.contentView.addChildView(t.view);
  front();
  layout();
  t.view.webContents.focus();
  push();
}

const popupCloses = new Map();
function closeTab(id) {
  const t = tabs.get(id);
  if (!t) return;
  // tab yang dibuka otomatis oleh halaman lalu langsung ditutup pengguna berulang kali -> dipelajari sebagai iklan
  if (t.popup && settings.shield && Date.now() - t.born < 25000) {
    const opener = hostOfUrl(t.openerUrl || '');
    for (const h of new Set([hostOfUrl(t.url), hostOfUrl(t.firstUrl || '')])) {
      if (!h || h === opener) continue;
      const n = (popupCloses.get(h) || 0) + 1; popupCloses.set(h, n);
      if (n >= 3 && shield.learn(h)) noteBlock('dipelajari', h);
    }
  }
  if (split && split.id === id) { split = null; if (divV) divV.setVisible(false); }
  if (t.view) dropPerms(t.view.webContents);
  const idx = order.indexOf(id);
  order.splice(idx, 1);
  tabs.delete(id);
  if (fsTab === id) { fsTab = null; win.setFullScreen(false); }
  if (t.view) {
    win.contentView.removeChildView(t.view);
    if (!t.view.webContents.isDestroyed()) t.view.webContents.close();
  }
  if (!order.length) { activeId = null; createTab(settings.newTabUrl); return; }
  if (activeId === id) { activeId = null; activate(order[Math.min(idx, order.length - 1)]); }
  else push();
}

function switchBy(delta) {
  if (order.length < 2) return;
  activate(order[(order.indexOf(activeId) + delta + order.length) % order.length]);
  peekRail();
}

function navigate(url, newTab) {
  ticdrive.hide();
  const t = activeTab();
  if (newTab || !t) { createTab(url); return; }
  t.view.webContents.loadURL(url).catch(() => {});
  t.view.webContents.focus();
}
function focusAddress() { ui.webContents.focus(); ui.webContents.send('focus-address'); }
function togglePanel() { rail.webContents.focus(); rail.webContents.send('panel:toggle'); }
function goBack() { const t = activeTab(); if (t) t.view.webContents.navigationHistory.goBack(); }
function goForward() { const t = activeTab(); if (t) t.view.webContents.navigationHistory.goForward(); }
function reloadOrStop() {
  const t = activeTab(); if (!t) return;
  if (t.loading) t.view.webContents.stop(); else t.view.webContents.reload();
}

/* ------------------------------------------------------------------ */
/*  Pintasan keyboard                                                  */
/* ------------------------------------------------------------------ */
// Screenshot halaman aktif: disimpan ke folder Unduhan (tercatat di daftar unduhan) dan disalin ke clipboard
async function takeShot() {
  const t = tabs.get(activeId);
  if (!t || t.view.webContents.isDestroyed()) return;
  try {
    const img = await t.view.webContents.capturePage();
    if (img.isEmpty()) return;
    const d = new Date(), pad = (n) => String(n).padStart(2, '0');
    const name = `Screenshot ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}.png`;
    const dir = app.getPath('downloads');
    fs.mkdirSync(dir, { recursive: true });
    const p = uniquePath(dir, name);
    fs.writeFileSync(p, img.toPNG());
    dl.addFile(p);
    try { clipboard.writeImage(img); } catch { /* clipboard tidak tersedia */ }
    if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('shot:done');
  } catch { /* abaikan */ }
}
ipcMain.on('split:toggle', (e) => { if (viewOf(e) === 'ui') { if (split) endSplit(); else openSplit(null, false); } });
ipcMain.on('split:close', (e) => {   // klik kanan pada pembatas: tutup panel kanan sekaligus tab-nya
  if (!divV || e.sender !== divV.webContents || !split) return;
  const id = split.id;
  closeTab(id);
  if (split) endSplit();
  layout(); push();
});
ipcMain.on('split:drag', (e, sx) => {
  if (!divV || e.sender !== divV.webContents || !split || !win || !Number.isFinite(sx)) return;
  const [w] = win.getContentSize();
  if (sx === -1) split.frac = 0.5;
  else split.frac = (w - (sx - win.getContentBounds().x) - SPLIT_GAP / 2) / w;
  layout();
});
ipcMain.on('split:link', (e, url) => { if (senderTab(e) && typeof url === 'string' && url.length < 4000 && isHttp(url)) openSplit(url, true); });
ipcMain.on('shot:take', (e) => { if (isUi(e)) takeShot(); });

function onKey(e, input) {
  if (input.type !== 'keyDown' || locked) return;
  const mac = process.platform === 'darwin';
  const mod = mac ? input.meta : input.control;
  const k = input.key;
  const lk = k.toLowerCase();
  let handled = true;

  if (mod && !input.alt && lk === 't') createTab(settings.newTabUrl);
  else if (mod && lk === 'w') closeTab(activeId);
  else if ((mod && lk === 'l') || k === 'F6' || (!mac && input.alt && lk === 'd')) focusAddress();
  else if ((mod && lk === 'r') || k === 'F5') reloadOrStop();
  else if (mod && !input.shift && lk === 'd') ui.webContents.send('open-add-fav');
  else if (mod && !input.shift && lk === 'b') updateSettings({ tabMode: settings.tabMode === 'hidden' ? 'auto' : 'hidden' });
  else if (mod && input.shift && lk === 'b') updateSettings({ favMode: settings.favMode === 'hidden' ? 'auto' : 'hidden' });
  else if ((!mac && input.alt && k === 'ArrowLeft') || (mac && input.meta && k === '[')) goBack();
  else if ((!mac && input.alt && k === 'ArrowRight') || (mac && input.meta && k === ']')) goForward();
  else if (input.control && k === 'Tab') switchBy(input.shift ? -1 : 1);
  else if (mod && /^[1-9]$/.test(k)) {
    const i = k === '9' ? order.length - 1 : Number(k) - 1;
    if (order[i] !== undefined) { activate(order[i]); peekRail(); }
  }
  else if (mod && input.shift && lk === 's') takeShot();
  else if (mod && k === ',') togglePanel();
  else if (mod && !input.shift && lk === 'j') { rail.webContents.focus(); rail.webContents.send('dl:toggle'); }
  else if (k === 'F12' || (mod && input.shift && lk === 'i')) { const t = activeTab(); if (t) t.view.webContents.toggleDevTools(); }
  else handled = false;

  if (handled) e.preventDefault();
}

/* ------------------------------------------------------------------ */
/*  Pengaturan -> terapkan                                             */
/* ------------------------------------------------------------------ */
function applyMaterial() {
  const m = settings.material;
  if (process.platform === 'win32') win.setBackgroundMaterial(m);
  if (process.platform === 'darwin') win.setVibrancy(m === 'none' ? null : 'under-window');
  win.setBackgroundColor(m === 'none' || process.platform === 'linux' ? '#1a1018' : '#00000000');
}
function applySettings() {
  if (!settings.driveBtn) ticdrive.hide();
  applyDns();
  win.setOpacity(settings.windowOpacity);
  applyMaterial();
  if (settings.favMode === 'hidden' && favsMode === 'menu') favsMode = 'closed';
  layout();
  broadcast();
}

/* ------------------------------------------------------------------ */
/*  Zona pemicu tab di tepi kiri (dibaca dari posisi kursor)           */
/* ------------------------------------------------------------------ */
let hotRail = false, hotFavs = false, edgeSince = 0;
function pollHot() {
  let r = false, f = false;
  if (win && !win.isDestroyed() && fsTab === null && !locked) {
    const p = screen.getCursorScreenPoint();
    const cb = win.getContentBounds();
    const rx = p.x - cb.x, ry = p.y - cb.y;
    if (win.isFocused() && rx >= 0 && rx <= HOT_W && ry >= TOP_H && ry <= cb.height) {
      if (ry >= TOP_H + RAIL_TOP && (hotRail || rx <= RAIL_EDGE)) {
        if (!edgeSince) edgeSince = Date.now();
        r = hotRail || Date.now() - edgeSince >= RAIL_DWELL;
      }
    }
    if (!r && !(rx >= 0 && rx <= RAIL_EDGE)) edgeSince = 0;
    // kursor ke bar atas (area drag tidak mengirim event mouse ke halaman, jadi tooltip pin perlu info ini)
    if (uiH > TOP_H && ui && !ui.webContents.isDestroyed()) ui.webContents.send('cursor', { x: rx, y: ry });
  }
  if (r !== hotRail) { hotRail = r; if (rail && !rail.webContents.isDestroyed()) rail.webContents.send('rail:hot', r); }
  if (f !== hotFavs) { hotFavs = f; if (favs && !favs.webContents.isDestroyed()) favs.webContents.send('favs:hot', f); }
}

/* ------------------------------------------------------------------ */
/*  Kontrol musik (YouTube dan platform lain lewat Media Session)      */
/* ------------------------------------------------------------------ */
const FIND_MEDIA = "const els=[...document.querySelectorAll('video,audio')];const m=els.find(x=>!x.paused&&!x.ended)||els.find(x=>x.currentTime>0)||els[0];";
const PROBE_JS = "(()=>{" + FIND_MEDIA + "const ms=navigator.mediaSession,md=ms&&ms.metadata;if(!m&&!md)return null;" +
  "return{title:String((md&&md.title)||document.title||'').slice(0,200),artist:String((md&&md.artist)||'').slice(0,120)," +
  "playing:m?(!m.paused&&!m.ended):!!(ms&&ms.playbackState==='playing'),loop:!!(m&&m.loop)};})()";
const CTL_JS = {
  toggle: "(()=>{" + FIND_MEDIA + "if(m){m.paused?m.play():m.pause();}})()",
  repeat: "(()=>{" + FIND_MEDIA + "if(m){m.loop=!m.loop;}})()",
  prev: "(()=>{" + FIND_MEDIA + "const h=(window.__gbMS||{}).previoustrack;if(h){h({action:'previoustrack'});return;}" +
    "const b=document.querySelector('.ytp-prev-button');if(b&&b.offsetParent&&getComputedStyle(b).display!=='none'){b.click();return;}if(m){m.currentTime=0;}})()",
  next: "(()=>{" + FIND_MEDIA + "const h=(window.__gbMS||{}).nexttrack;if(h){h({action:'nexttrack'});return;}" +
    "const b=document.querySelector('.ytp-next-button');if(b&&b.offsetParent&&getComputedStyle(b).display!=='none'){b.click();return;}" +
    "if(m&&Number.isFinite(m.duration)){m.currentTime=m.duration;}})()",
};
let media = null;
const lastAudible = new Map();
let mediaBusy = false;
async function pollMedia() {
  if (mediaBusy || !win) return;
  mediaBusy = true;
  try {
    const now = Date.now();
    const audible = [];
    for (const [id, t] of tabs) {
      if (!t.view || t.view.webContents.isDestroyed()) continue;
      if (t.view.webContents.isCurrentlyAudible()) { lastAudible.set(id, now); audible.push(id); }
    }
    for (const id of [...lastAudible.keys()]) if (!tabs.has(id)) lastAudible.delete(id);
    let cand = null;
    if (audible.length) cand = audible.includes(activeId) ? activeId : audible[audible.length - 1];
    else {
      const recent = [...lastAudible].filter(([, ts]) => now - ts < 60000).sort((a, b) => b[1] - a[1])[0];
      if (recent) cand = recent[0];
    }
    let next = null;
    if (cand && tabs.get(cand) && tabs.get(cand).view) {
      try {
        const r = await tabs.get(cand).view.webContents.executeJavaScript(PROBE_JS);
        if (r) next = { tabId: cand, ...r };
      } catch { /* halaman sedang berpindah */ }
    }
    if (JSON.stringify(next) !== JSON.stringify(media)) { media = next; push(); }
  } finally { mediaBusy = false; }
}

/* ------------------------------------------------------------------ */
/*  Jendela                                                            */
/* ------------------------------------------------------------------ */
// Paksa lapisan tampilan digambar ulang (obat "blank" setelah minimize/restore/resize/kunci layar)
let repaintT = null;
function repaint() {
  clearTimeout(repaintT);
  repaintT = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    try {
      layout(); front();
      const t = tabs.get(activeId);
      for (const v of [...views(), ...(t && t.view ? [t.view] : [])]) { if (!v.webContents.isDestroyed()) v.webContents.invalidate(); }
    } catch { /* abaikan */ }
  }, 60);
}

function createWindow() {
  const opts = {
    width: 1280, height: 820, minWidth: 640, minHeight: 420,
    show: false,
    title: 'Tic',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    backgroundColor: process.platform === 'linux' ? '#1a1018' : '#00000000',
  };
  if (process.platform === 'win32') opts.backgroundMaterial = settings.material;
  if (process.platform === 'darwin') { opts.vibrancy = 'under-window'; opts.trafficLightPosition = { x: 12, y: 9 }; }
  else opts.titleBarOverlay = { color: '#00000000', symbolColor: '#f6eef4', height: TOP_H };

  win = new BaseWindow(opts);

  const prefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false };
  ui = new WebContentsView({ webPreferences: prefs });
  rail = new WebContentsView({ webPreferences: prefs });
  favs = new WebContentsView({ webPreferences: prefs });
  divV = new WebContentsView({ webPreferences: prefs });
  divV.setBackgroundColor('#00000000'); divV.setVisible(false);
  divV.webContents.on('will-navigate', (e) => e.preventDefault());
  divV.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  divV.webContents.loadFile(path.join(UI_DIR, 'divider.html'));
  for (const v of views()) {
    v.setBackgroundColor('#00000000');
    v.webContents.on('before-input-event', onKey);
    v.webContents.on('will-navigate', (e) => e.preventDefault());
    v.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  }
  ui.webContents.loadFile(path.join(UI_DIR, 'topbar.html'));
  rail.webContents.loadFile(path.join(UI_DIR, 'rail.html'));
  favs.webContents.loadFile(path.join(UI_DIR, 'favs.html'));
  front();

  win.on('resize', layout);
  win.on('enter-full-screen', () => { layout(); repaint(); });
  win.on('leave-full-screen', () => { layout(); repaint(); });
  for (const ev of ['restore', 'show', 'focus', 'maximize', 'unmaximize', 'resized', 'moved']) win.on(ev, repaint);
  win.on('focus', () => { checkDefault(); });   // status "browser default" diperbarui setelah kembali dari Pengaturan Windows
  for (const ev of ['unlock-screen', 'resume', 'display-metrics-changed']) { try { (ev === 'display-metrics-changed' ? screen : powerMonitor).on(ev, repaint); } catch { /* abaikan */ } }
  win.on('closed', () => { win = null; app.quit(); });

  applySettings();
  ui.webContents.once('did-finish-load', () => { if (win) { win.show(); repaint(); setTimeout(repaint, 400); setTimeout(repaint, 1500); } });
  if (!locked) {
    let restored = false;
    try {
      if (fs.existsSync(restoreFlag())) {
        fs.rmSync(restoreFlag(), { force: true });
        const ses = readSession(profiles.active);
        if (ses.urls.length) { ses.urls.forEach((u, i) => createTab(u, { background: true, lazy: i !== ses.active })); activate(order[Math.min(ses.active, order.length - 1)]); restored = true; }
      }
    } catch { /* abaikan */ }
    if (!restored) createTab(settings.newTabUrl);
  }
  setInterval(pollHot, 100);
  setInterval(pollMedia, 1000);
}

/* ------------------------------------------------------------------ */
/*  IPC                                                                */
/* ------------------------------------------------------------------ */
ipcMain.on('ui:ready', (e) => { if (isUi(e)) { if (viewOf(e) === 'rail') lastAvail = -1; layout(); broadcast(); if (viewOf(e) === 'ui') { sendProfiles(); if (permCur) ui.webContents.send('perm:ask', { id: permCur.id, host: permCur.host, keys: permCur.keys.map((k) => PERM_LABEL[k]) }); } } });

ipcMain.on('view:size', (e, s) => {
  const v = viewOf(e);
  if (!v || !s || !Number.isFinite(s.w) || !Number.isFinite(s.h)) return;
  const size = { w: Math.round(Math.min(2000, s.w)), h: Math.round(Math.min(4000, s.h)) };
  if (v === 'rail') { railSize = size; railPanel = !!s.panel; } else if (v === 'favs') favsSize = size; else if (v === 'ui') uiH = Math.max(TOP_H, Math.min(560, size.h));
  layout();
});
ipcMain.on('view:focus', (e) => { if (isUi(e)) e.sender.focus(); });

ipcMain.on('nav:go', (e, text) => {
  if (!isUi(e) || typeof text !== 'string' || !text.trim()) return;
  navigate(normalizeInput(text), false);
});
ipcMain.on('vdl:open', (e) => { if (isUi(e)) videopop.toggle(); });
const mb = (b) => (b > 0 ? (b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB') : '');
const videoHost = {
  top: TOP_H,
  win: () => win,
  source: () => { const t = tabs.get(activeId); return t && t.view ? { wc: t.view.webContents, list: [...(vm.get(t.view.webContents.id)?.list?.values() || [])] } : null; },
  async describe(it) {
    const wc = tabs.get(activeId).view.webContents, stream = it.kind === 'hls' || it.kind === 'dash';
    let qs = [];
    if (stream) { try { qs = await Promise.race([streamdl.listQualities(wc.session, it.url, isHttp(it.page) ? it.page : undefined), new Promise((r) => setTimeout(() => r([]), 4000))]); } catch { /* tanpa pilihan */ } }
    const qualities = qs.map((q) => ({ label: q.label.split(' · ')[0], size: q.bw && it.dur ? '±' + mb(q.bw * it.dur / 8) : '' }));
    const def = Math.max(0, qs.findIndex((q) => q.def));
    const size = mb(it.size) || (qualities[def] && qualities[def].size) || 'ukuran belum diketahui';
    const dur = it.dur ? Math.floor(it.dur / 60) + ':' + String(Math.floor(it.dur % 60)).padStart(2, '0') : '';
    return { source: it, title: String(it.title || 'Video'), url: isHttp(it.url) ? it.url : '', drm: it.kind === 'drm', qualities, def,
      meta: it.kind === 'drm' ? 'DRM, tidak bisa diunduh' : [size, dur, it.h ? it.h + 'p' : ''].filter(Boolean).join(' · '),
      canOpen: isHttp(it.url) && (it.kind === 'file' || it.kind === 'hls') };
  },
  open(it) {   // tab baru yang hanya berisi videonya
    const t = tabs.get(createTab('about:blank'));
    if (t && t.view) t.view.webContents.loadURL(it.url, isHttp(it.page) ? { httpReferrer: it.page } : {}).catch(() => {});
  },
  get(it, q) {
    const t = tabs.get(activeId);
    if (!t || !t.view) return;
    const wc = t.view.webContents, say = (x) => { try { wc.mainFrame.send('vdl:toast', x); } catch { /* abaikan */ } };
    if (it.kind === 'file') { try { wc.downloadURL(it.url, { headers: isHttp(it.page) ? { Referer: it.page } : {} }); } catch { wc.downloadURL(it.url); } }
    else if (it.kind === 'hls' || it.kind === 'dash') runStream(wc, { url: it.url, page: it.page, title: it.title, pick: q }, { progress: () => {}, say });
    else { try { it.frame.send('vdl:save', it.dk); } catch { say('Video ini sudah tidak ada di halaman.'); } }
    rail.webContents.send('dl:show');
  },
};
ipcMain.on('drive:toggle', (e) => { if (isUi(e)) ticdrive.toggle(); });
ipcMain.on('nav:back', (e) => { if (isUi(e)) goBack(); });
ipcMain.on('nav:forward', (e) => { if (isUi(e)) goForward(); });
ipcMain.on('nav:reload', (e) => { if (isUi(e)) reloadOrStop(); });

ipcMain.on('tab:new', (e) => { if (isUi(e)) createTab(settings.newTabUrl); });
ipcMain.on('tab:close', (e, id) => { if (isUi(e) && Number.isInteger(id)) closeTab(id); });
ipcMain.on('tab:activate', (e, id) => { if (isUi(e) && Number.isInteger(id)) activate(id); });

ipcMain.on('settings:set', (e, patch) => {
  if (!isUi(e) || !patch || typeof patch !== 'object') return;
  updateSettings(patch);
});

/* --- favorit --- */
function setFavsMode(mode) {
  if (!['closed', 'add'].includes(mode)) return;
  favsMode = mode;
  layout();
  if (mode !== 'closed') favs.webContents.focus();
  push();
}
ipcMain.on('favs:mode', (e, d) => { if (isUi(e) && d) setFavsMode(d.mode); });
ipcMain.on('favs:open-add', (e, d) => {
  if (!isUi(e) || !d || !Number.isFinite(d.x) || !currentPage()) return;
  favsAnchorX = Math.max(0, Math.round(d.x) - 6);
  setFavsMode('add');
});
ipcMain.on('favs:folder-save', (e, d) => {
  if (!isUi(e) || !d || typeof d !== 'object') return;
  const clean = {
    name: String(d.name || '').trim().slice(0, 40) || 'Folder',
    icon: FOLDER_ICONS.includes(d.icon) ? d.icon : 'folder',
    color: /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#7a4a6e',
  };
  let folder = favorites.folders.find((f) => f.id === d.id);
  if (folder) Object.assign(folder, clean);
  else { folder = { id: uid(), ...clean, items: [] }; favorites.folders.push(folder); }
  if (d.addCurrent) addCurrentTo(folder, d.title);
  saveFavs(); push();
});
ipcMain.on('favs:folder-delete', (e, id) => {
  if (!isUi(e)) return;
  favorites.folders = favorites.folders.filter((f) => f.id !== id);
  saveFavs(); push();
});
ipcMain.on('favs:toggle-current', (e, d) => {
  if (!isUi(e) || !d) return;
  const folder = favorites.folders.find((f) => f.id === d.folderId);
  const p = currentPage();
  if (!folder || !p) return;
  const i = folder.items.findIndex((x) => x.url === p.url);
  if (i >= 0) folder.items.splice(i, 1); else addCurrentTo(folder, d.title);
  saveFavs(); push();
});
ipcMain.on('favs:remove-current', (e) => {
  const p = currentPage();
  if (!isUi(e) || !p) return;
  for (const f of favorites.folders) f.items = f.items.filter((x) => x.url !== p.url);
  saveFavs(); push();
});
ipcMain.on('favs:item-remove', (e, d) => {
  if (!isUi(e) || !d) return;
  const folder = favorites.folders.find((f) => f.id === d.folderId);
  if (folder) { folder.items = folder.items.filter((x) => x.id !== d.itemId); saveFavs(); push(); }
});
ipcMain.on('favs:item-rename', (e, d) => {
  if (!isUi(e) || !d) return;
  const item = favorites.folders.find((f) => f.id === d.folderId)?.items.find((x) => x.id === d.itemId);
  const title = String(d.title || '').trim().slice(0, 200);
  if (item && title) { item.title = title; saveFavs(); push(); }
});
ipcMain.on('favs:open', (e, d) => {
  if (!isUi(e) || !d || !isHttp(d.url)) return;
  navigate(d.url, !!d.newTab);
});

/* --- musik --- */
ipcMain.on('media:cmd', (e, cmd) => {
  if (!isUi(e) || !CTL_JS[cmd] || !media) return;
  const t = tabs.get(media.tabId);
  if (!t || t.view.webContents.isDestroyed()) return;
  t.view.webContents.executeJavaScript(CTL_JS[cmd]).catch(() => {});
  setTimeout(pollMedia, 350);
});

/* --- pin, scroll tab, reset --- */
ipcMain.on('pin:toggle', (e) => {
  const p = currentPage();
  if (!isUi(e) || !p) return;
  const key = normUrl(p.url);
  const i = pins.findIndex((x) => normUrl(x.url) === key);
  if (i >= 0) pins.splice(i, 1);
  else {
    if (pins.length >= MAX_PINS) return;
    const t = activeTab();
    pins.push({ id: uid(), url: p.url, title: String(p.title).slice(0, 120), favicon: (t && t.favicon) || '' });
  }
  savePins(); push();
});
ipcMain.on('pin:remove', (e, id) => {
  if (!isUi(e)) return;
  pins = pins.filter((x) => x.id !== id);
  savePins(); push();
});
ipcMain.on('pin:open', (e, id) => {
  const p = pins.find((x) => x.id === id);
  if (!isUi(e) || !p) return;
  const list = order.map((i) => tabs.get(i));
  const t = list.find((x) => normUrl(x.url) === normUrl(p.url)) || list.find((x) => hostOfUrl(x.url) === hostOfUrl(p.url));
  if (t) activate(t.id); else createTab(p.url);
});
ipcMain.on('perm:answer', (e, d) => { if (viewOf(e) === 'ui' && d && ['once', 'always', 'deny'].includes(d.answer)) answerPerm(String(d.id), d.answer); });
ipcMain.on('perm:revoke', (e, d) => {
  if (!isUi(e) || !d || typeof d.host !== 'string' || !grants[d.host]) return;
  grants[d.host] = typeof d.key === 'string' ? grants[d.host].filter((k) => k !== d.key) : [];
  if (!grants[d.host].length) delete grants[d.host];
  savePerms(); push();
});
ipcMain.on('perm:revoke-all', (e) => { if (isUi(e)) { grants = {}; savePerms(); push(); } });
ipcMain.on('gb:cfg', (e) => { e.returnValue = { unlock: !!settings.unlock && !isWebApp(hostOfUrl(e.senderFrame?.url || '')) }; });
ipcMain.on('shield:clear-learned', (e) => { if (isUi(e)) { shield.clearLearned(); push(); } });
ipcMain.on('shield:site', (e) => {
  const t = activeTab();
  if (!isUi(e) || !t || !isHttp(t.url)) return;
  const h = hostOfUrl(t.url);
  const off = settings.shieldOff.includes(h) ? settings.shieldOff.filter((x) => x !== h) : [...settings.shieldOff, h];
  updateSettings({ shieldOff: off });
  t.view.webContents.reload();
});
/* --- Pembaruan aplikasi (electron-updater, Rilis GitHub) ---
   Hanya jalan di versi TERPASANG (installer NSIS). Mengunduh otomatis di latar belakang, lalu menanyakan restart. */
const appUpd = { supported: false, state: 'idle', version: '', percent: 0, error: '', note: '', checkedAt: 0 };
let autoUpdater = null;
const restoreFlag = () => path.join(app.getPath('userData'), 'restore-after-update.flag');
function initAppUpdater() {
  if (!app.isPackaged) { appUpd.note = 'Aktif setelah dibuild & dipasang (installer .exe)'; return; }
  if (process.env.PORTABLE_EXECUTABLE_DIR) { appUpd.note = 'Versi portabel tidak bisa memperbarui diri. Pakai installer (npm run dist).'; return; }
  try { ({ autoUpdater } = require('electron-updater')); } catch { appUpd.note = 'Modul electron-updater tidak ada. Jalankan npm install lalu build ulang.'; return; }
  appUpd.supported = true;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;     // "Nanti" = terpasang otomatis saat browser ditutup
  autoUpdater.logger = null;
  autoUpdater.on('checking-for-update', () => { appUpd.state = 'checking'; appUpd.error = ''; push(); });
  autoUpdater.on('update-available', (i) => { appUpd.state = 'downloading'; appUpd.version = i.version; appUpd.percent = 0; push(); });
  autoUpdater.on('update-not-available', () => { appUpd.state = 'latest'; appUpd.checkedAt = Date.now(); push(); });
  autoUpdater.on('download-progress', (p) => { appUpd.state = 'downloading'; appUpd.percent = Math.round(p.percent || 0); push(); });
  autoUpdater.on('update-downloaded', (i) => { appUpd.state = 'ready'; appUpd.version = i.version; appUpd.percent = 100; push(); askRestart(); });
  autoUpdater.on('error', (e) => {
    const m = String((e && e.message) || e);
    appUpd.state = 'error';
    appUpd.error = /404|latest\.yml|Cannot find/i.test(m) ? 'Rilis belum ada di GitHub (repo belum dibuat/privat, atau rilis masih draft)'
      : /ENOTFOUND|ETIMEDOUT|ECONNRESET|net::|network/i.test(m) ? 'Tidak ada koneksi internet'
      : m.split('\n')[0].slice(0, 120);
    push();
  });
}
function checkAppUpdate() {
  if (!autoUpdater || ['checking', 'downloading', 'ready'].includes(appUpd.state)) return;
  autoUpdater.checkForUpdates().catch(() => {});
}
function installNow() {
  if (!autoUpdater || appUpd.state !== 'ready') return;
  try { if (!locked) { saveSession(profiles.active); fs.writeFileSync(restoreFlag(), '1'); } } catch { /* abaikan */ }
  setImmediate(() => autoUpdater.quitAndInstall(false, true));   // jangan diam-diam; buka lagi setelah terpasang
}
let askingRestart = false;
async function askRestart() {
  if (askingRestart || !win || win.isDestroyed()) return;
  askingRestart = true;
  try {
    const r = await dialog.showMessageBox(win, {
      type: 'info', title: 'Pembaruan siap', buttons: ['Restart sekarang', 'Nanti'], defaultId: 0, cancelId: 1, noLink: true,
      message: 'Tic ' + appUpd.version + ' sudah diunduh.',
      detail: 'Restart untuk memasang. Tab yang terbuka akan dibuka lagi. Bila memilih "Nanti", pembaruan terpasang otomatis saat browser ditutup.',
    });
    if (r.response === 0) installNow();
  } catch { /* abaikan */ }
  askingRestart = false;
}
ipcMain.on('appupdate:check', (e) => { if (isUi(e)) checkAppUpdate(); });
ipcMain.on('appupdate:install', (e) => { if (isUi(e)) installNow(); });

ipcMain.on('sleep:site', (e) => {
  const t = activeTab();
  if (!isUi(e) || !t || !isHttp(t.url)) return;
  const h = hostOfUrl(t.url);
  updateSettings({ noSleep: settings.noSleep.includes(h) ? settings.noSleep.filter((x) => x !== h) : [...settings.noSleep, h] });
});
// Hapus data (cookie, localStorage, IndexedDB, cache, service worker) HANYA untuk situs di tab aktif lalu muat ulang.
// Berguna bila data situs rusak (mis. browser ditutup saat Photopea masih memuat font -> halaman error/blank).
ipcMain.on('site:clear', async (e) => {
  const t = activeTab();
  if (!isUi(e) || !t || !t.view || !isHttp(t.url)) return;
  const wc = t.view.webContents;
  try {
    const origin = new URL(t.url).origin;
    await wc.session.clearStorageData({ origin });
    await wc.session.clearCache();
  } catch { /* abaikan */ }
  if (!wc.isDestroyed()) wc.loadURL(t.url).catch(() => {});
});
ipcMain.on('tab:step', (e, d) => { if (isUi(e) && (d === 1 || d === -1)) switchBy(d); });
ipcMain.on('settings:reset', (e) => {
  if (!isUi(e)) return;
  settings = { ...DEFAULTS, defaultAsked: settings.defaultAsked };
  saveSettings(); applySettings();
});

/* --- profil --- */
const uiOnly = (e) => viewOf(e) === 'ui';
function sendProfiles() { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('profiles:data', profiles.publicList()); }
const reply = (r) => { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('profile:result', r); };
const setupped = new Set();
const cfChallenge = new Set();

/* ------------------------------------------------------------------ */
/*  Client Hints (Sec-CH-UA*)                                          */
/* ------------------------------------------------------------------ */
/* Electron tidak mengirim header Sec-CH-UA* sama sekali, padahal Chrome/Chromium asli selalu mengirimnya ke setiap situs HTTPS, dan Cloudflare
   mencocokkannya dengan user-agent + navigator.userAgentData. User-agent berklaim Chrome tanpa header itu = tantangan verifikasi yang tak pernah selesai.
   Nilainya diambil dari navigator.userAgentData milik mesin Chromium ini sendiri (jujur, sama dengan yang dilihat JavaScript halaman). */
let uaHints = null, probing = false;
const hintReq = new Map();      // origin -> Set nama hint (dari header Accept-CH / Critical-CH situs itu)
const hintRetry = new Set(), hintRetryWc = new Map();
const hq = (v) => '"' + String(v == null ? '' : v).replace(/["\\]/g, '') + '"';
const brandList = (l) => (l || []).map((b) => `"${b.brand}";v="${b.version}"`).join(', ');
function buildHints(p) {
  const he = p.he || {};
  const H = {
    ua: brandList(p.brands), platform: hq(p.platform), he: {
      'sec-ch-ua-arch': hq(he.architecture), 'sec-ch-ua-bitness': hq(he.bitness), 'sec-ch-ua-model': hq(he.model),
      'sec-ch-ua-platform-version': hq(he.platformVersion), 'sec-ch-ua-full-version': hq(he.uaFullVersion),
      'sec-ch-ua-full-version-list': brandList(he.fullVersionList), 'sec-ch-ua-wow64': he.wow64 ? '?1' : '?0',
      'sec-ch-ua-form-factors': (he.formFactors || ['Desktop']).map((f) => hq(f)).join(', '), 'sec-ch-ua-mobile': p.mobile ? '?1' : '?0', 'sec-ch-ua-platform': hq(p.platform),
    },
  };
  return H;
}
function probeUaHints() {
  return new Promise((resolve) => {
    let done = false, srv = null, w = null;
    probing = true;
    const fin = (v) => {
      if (done) return; done = true;
      try { if (srv) srv.close(); } catch { /* abaikan */ }
      try { if (w && !w.isDestroyed()) w.destroy(); } catch { /* abaikan */ }
      setTimeout(() => { probing = false; }, 500);
      resolve(v);
    };
    setTimeout(() => fin(null), 4000);
    srv = http.createServer((_q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>p</title>'); });
    srv.listen(0, '127.0.0.1', async () => {
      try {
        w = new BrowserWindow({ show: false, width: 100, height: 100, webPreferences: { sandbox: true, contextIsolation: true } });
        await w.loadURL('http://localhost:' + srv.address().port + '/');
        const v = await w.webContents.executeJavaScript(`(async () => {
          const u = navigator.userAgentData; if (!u) return null;
          let he = {};
          try { he = await u.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'uaFullVersion', 'fullVersionList', 'wow64', 'formFactors']); }
          catch (e) { try { he = await u.getHighEntropyValues(['architecture', 'bitness', 'model', 'platformVersion', 'uaFullVersion', 'fullVersionList', 'wow64']); } catch (e2) {} }
          return { brands: u.brands.map((b) => ({ brand: b.brand, version: b.version })), mobile: u.mobile, platform: u.platform, he };
        })()`);
        fin(v);
      } catch { fin(null); }
    });
  });
}
const originOfUrl = (u) => { try { return new URL(u).origin; } catch { return ''; } };
function clientHintHeaders(d) {
  if (!uaHints || !/^https:/i.test(d.url)) return null;
  const ph = !!(d.webContents && phoneWc.has(d.webContents.id));
  const o = { 'sec-ch-ua': uaHints.ua, 'sec-ch-ua-mobile': ph ? '?1' : uaHints.he['sec-ch-ua-mobile'], 'sec-ch-ua-platform': ph ? '"Android"' : uaHints.platform };
  const want = hintReq.get(originOfUrl(d.url));
  if (want) for (const n of want) if (uaHints.he[n] && !(n in o)) o[n] = uaHints.he[n];
  return o;
}
function noteAcceptCh(d) {
  const h = d.responseHeaders || {};
  let accept = '', crit = '';
  for (const k of Object.keys(h)) { const lk = k.toLowerCase(); if (lk === 'accept-ch') accept = [].concat(h[k]).join(','); else if (lk === 'critical-ch') crit = [].concat(h[k]).join(','); }
  if (!accept && !crit) return;
  const o = originOfUrl(d.url); if (!o) return;
  const set = hintReq.get(o) || new Set();
  const before = set.size;
  for (const n of (accept + ',' + crit).split(',')) { const x = n.trim().toLowerCase(); if (x.startsWith('sec-ch-ua')) set.add(x); }
  hintReq.set(o, set);
  // Critical-CH: Chrome mengulang permintaan sekali dengan hint yang diminta; lakukan hal yang sama untuk dokumen utama
  if (crit && d.resourceType === 'mainFrame' && d.method === 'GET' && set.size > before && d.webContents && !hintRetry.has(o)) {
    hintRetry.add(o); hintRetryWc.set(d.webContents.id, d.url);
  }
}
// Chrome asli mengirim versi yang dipangkas (Chrome/156.0.0.0), bukan versi build penuh; Cloudflare memeriksa konsistensinya dengan Client Hints.
const cleanUA = () => app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(new RegExp(`\\s${app.getName()}/\\S+`), '').replace(/(Chrome\/\d+)\.\d+\.\d+\.\d+/, '$1.0.0.0');
// Electron menambahkan nilai q sendiri: daftar yang sudah memuat ";q=" menghasilkan header cacat ("id;q=0.9;q=0.9") yang ditandai Cloudflare.
// Satu bahasa polos, sama dengan navigator.languages (dari switch --lang), menghasilkan header yang rapi dan konsisten.
const acceptLang = () => (settings.lang === 'en-US' ? 'en-US' : 'id');
function applyLang() { for (const part of setupped) { try { session.fromPartition(part).setUserAgent(cleanUA(), acceptLang()); } catch { /* abaikan */ } } }
function setupSession(part) {
  if (setupped.has(part)) return;
  setupped.add(part);
  const ses = session.fromPartition(part);
  ses.setUserAgent(cleanUA(), acceptLang());
  const mediaPreload = path.join(__dirname, 'preload-media.js');
  const pwPreload = path.join(__dirname, 'preload-pw.js');
  const vdlPreload = path.join(__dirname, 'preload-video.js');
  if (typeof ses.registerPreloadScript === 'function') {
    ses.registerPreloadScript({ type: 'frame', filePath: mediaPreload });
    ses.registerPreloadScript({ type: 'frame', filePath: pwPreload });
    ses.registerPreloadScript({ type: 'frame', filePath: vdlPreload });
  } else ses.setPreloads([mediaPreload, pwPreload, vdlPreload]);
  const allowed = new Set(['fullscreen', 'clipboard-sanitized-write']);
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    if (allowed.has(permission)) return cb(true);
    if (permission === 'notifications' && settings.notifMute) return cb(false);
    const keys = permKeys(permission, details);
    const rurl = (details && details.requestingUrl) || (wc && wc.getURL()) || '';
    const secure = /^https:\/\//i.test(rurl) || /^http:\/\/(localhost|127\.0\.0\.1)[:/]/i.test(rurl);
    if (!keys.length || !settings.askPerms || !secure) return cb(false);
    const host = hostOfUrl(rurl);
    if (keys.every((k) => granted(host, k))) return cb(true);
    permQ.push({ id: uid(), host, keys, cb, wc });
    nextPerm();
  });
  ses.setPermissionCheckHandler((_wc, permission, origin, details) => {   // pengecekan diam-diam
    if (allowed.has(permission)) return true;
    if (!settings.askPerms || (permission === 'notifications' && settings.notifMute)) return false;
    // Electron tak punya status "prompt": false = "denied". Situs (Photopea, Figma) yang menjalankan permissions.query('local-fonts')
    // lalu menyerah bila hasilnya denied, sehingga dialog tanya tak pernah muncul. Jadi di sini dilaporkan bukan-denied;
    // izin sebenarnya tetap ditanyakan lewat setPermissionRequestHandler saat queryLocalFonts() dipanggil.
    // Tapi hanya bila pengguna baru saja mengklik di tab itu (atau situs sudah "Selalu izinkan"): tanpa klik (mis. Photopea saat baru dibuka)
    // tetap dijawab ditolak, supaya situs tidak otomatis menyedot ribuan font + memunculkan dialog sementara halamannya menunggu (tampak blank).
    if (permission === 'local-fonts') {
      if (!/^https:\/\//i.test(origin || '')) return false;
      if (granted(hostOfUrl(origin), 'local-fonts')) return true;
      const t = [...tabs.values()].find((x) => x.view && !x.view.webContents.isDestroyed() && x.view.webContents === _wc);
      return !!t && Date.now() - t.gesture < 8000;
    }
    const keys = permKeys(permission, details), host = hostOfUrl(origin || '');
    return keys.length > 0 && (permission === 'media' ? keys.some((k) => granted(host, k)) : keys.every((k) => granted(host, k)));
  });
  ses.setDevicePermissionHandler(() => false);                                    // USB/serial/HID/Bluetooth ditolak
  dl.attach(ses);
  // Tantangan Cloudflare (header cf-mitigated: challenge): halaman itu tidak boleh dimodifikasi apa pun oleh preload kami.
  ses.webRequest.onHeadersReceived({ urls: ['https://*/*', 'http://*/*'] }, (d, cb) => {
    try {
      noteAcceptCh(d);
      noteMedia(d);
      if (d.resourceType === 'mainFrame' && d.webContents) {
        const h = d.responseHeaders || {}, k = Object.keys(h).find((x) => x.toLowerCase() === 'cf-mitigated');
        if (k && /challenge/i.test(String(h[k]))) cfChallenge.add(d.webContents.id); else cfChallenge.delete(d.webContents.id);
      }
    } catch { /* abaikan */ }
    cb({});
  });
  shield.install(ses, { enabled: (u) => shieldOn(u), onBlock: (u) => noteBlock('permintaan', u), upgrades, httpOk, challenge: (wc) => !!wc && cfChallenge.has(wc.id), extraHeaders: clientHintHeaders });
}
// Tab dipulihkan HANYA saat berpindah profil: tab profil yang ditinggalkan disimpan, lalu dibuka lagi saat kembali ke profil itu.
const sessFile = (id) => profiles.file_(id, 'session.json');
function saveSession(id) {
  const list = order.map((i) => tabs.get(i)).filter((t) => t && isHttp(t.url));
  const cur = tabs.get(activeId);
  const active = Math.max(0, list.findIndex((t) => cur && t.id === cur.id));
  try { writeJsonP(sessFile(id), { urls: list.map((t) => ({ url: t.url })), active }); } catch { /* abaikan */ }
}
function readSession(id) {
  try {
    const d = readJsonP(sessFile(id));
    const urls = (Array.isArray(d.urls) ? d.urls : []).map((u) => u && u.url).filter((u) => typeof u === 'string' && isHttp(u)).slice(0, 300);
    return { urls, active: Number.isInteger(d.active) ? d.active : 0 };
  } catch { return { urls: [], active: 0 }; }
}
function enterProfile(id, { restore = false } = {}) {
  for (const t of tabs.values()) {
    if (!t.view) continue;
    dropPerms(t.view.webContents);
    try { win.contentView.removeChildView(t.view); } catch { /* abaikan */ }
    if (!t.view.webContents.isDestroyed()) t.view.webContents.close();
  }
  tabs.clear(); order = []; activeId = null; media = null; lastAudible.clear();
  if (fsTab !== null) { fsTab = null; win.setFullScreen(false); }
  profiles.setActive(id);
  setupSession(profiles.partition(id));
  loadFavs(); loadPins(); loadPerms(); passwords.load();
  pwPending.clear(); pwOffer = null;
  locked = false; favsMode = 'closed'; uiH = TOP_H;
  const ses = restore ? readSession(id) : { urls: [], active: 0 };
  if (ses.urls.length) {
    ses.urls.forEach((u, i) => createTab(u, { background: true, lazy: i !== ses.active }));
    activate(order[Math.min(ses.active, order.length - 1)]);
  } else createTab(settings.newTabUrl);
  layout(); push(); sendProfiles(); repaint();
}
ipcMain.on('profile:switch', (e, d) => {
  if (!uiOnly(e) || !d || typeof d.id !== 'string') return;
  const p = profiles.get(d.id);
  if (!p) return reply({ op: 'switch', ok: false, id: d.id, error: 'Profil tidak ditemukan' });
  if (d.id === profiles.active && !locked) return reply({ op: 'switch', ok: true, id: d.id });
  const v = profiles.verify(d.id, d.password);
  if (!v.ok) return reply({ op: 'switch', ok: false, id: d.id, error: v.error });
  const switching = d.id !== profiles.active;
  if (switching && !locked) saveSession(profiles.active);
  profKey = p.pass ? profiles.keyFor(d.id, d.password) : null;
  if (profKey) reencryptProfile(d.id, profKey, profKey);   // migrasi: profil lama yang masih teks biasa dienkripsi saat dibuka
  enterProfile(d.id, { restore: switching });
  reply({ op: 'switch', ok: true, id: d.id });
});
ipcMain.on('profile:create', (e, d) => {
  if (!uiOnly(e) || !d || typeof d !== 'object') return;
  const r = profiles.create(d);
  if (r.ok) sendProfiles();
  reply({ op: 'create', ...r });
});
ipcMain.on('profile:update', (e, d) => {
  if (!uiOnly(e) || !d || typeof d.id !== 'string') return;
  const p0 = profiles.get(d.id);
  const oldKey = p0 && p0.pass ? profiles.keyFor(d.id, d.password || '') : null;   // dipakai hanya bila update berhasil (password lama terverifikasi di profiles.update)
  const r = profiles.update(d);
  if (r.ok) {
    const p1 = profiles.get(d.id);
    const newKey = !p1.pass ? null : d.newPassword ? profiles.keyFor(d.id, d.newPassword) : oldKey;
    reencryptProfile(d.id, oldKey, newKey);
    if (d.id === profiles.active) profKey = newKey;
    sendProfiles(); push();
  }
  reply({ op: 'update', id: d.id, ...r });
});
ipcMain.on('profile:delete', (e, d) => {
  if (!uiOnly(e) || !d || typeof d.id !== 'string') return;
  const part = profiles.partition(d.id);
  const r = profiles.remove(d);
  if (r.ok) { try { session.fromPartition(part).clearStorageData(); } catch { /* abaikan */ } sendProfiles(); }
  reply({ op: 'delete', id: d.id, ...r });
});
ipcMain.on('profile:pick-avatar', async (e) => {
  if (!uiOnly(e)) return;
  const r = await profiles.pickAvatar(win);
  if (r.ok) ui.webContents.send('profile:avatar', r.dataUrl);
  else if (!r.canceled) reply({ op: 'avatar', ok: false, error: r.error });
  else reply({ op: 'avatar', ok: false, canceled: true });
});

/* --- password manager (ui/preload-pw.js menangkap & mengisi; di sini penyimpanan dan keputusannya) --- */
const pwSecure = (o) => /^https:\/\//i.test(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(o);
const senderTab = (e) => { for (const t of tabs.values()) if (t.view && !t.view.webContents.isDestroyed() && t.view.webContents === e.sender) return t; return null; };
const frameOrigin = (e) => { try { return new URL(e.senderFrame.url).origin; } catch { return ''; } };
const pwReady = () => settings.pwSave && !locked && passwords.available();
const pwPending = new Map();
let pwOffer = null, pwOfferT = null;
ipcMain.handle('pw:creds', (e) => {
  const o = frameOrigin(e);
  if (!senderTab(e) || !pwReady() || !pwSecure(o)) return [];
  return passwords.creds(o);
});
// Sandi hanya diberikan ke frame dengan origin yang SAMA PERSIS dengan yang tersimpan
ipcMain.handle('pw:fill', (e, id) => {
  const o = frameOrigin(e), it = typeof id === 'string' ? passwords.get(id) : null;
  if (!senderTab(e) || !pwReady() || !it || it.origin !== o || !pwSecure(o)) return null;
  const password = passwords.secret(id);
  return password == null ? null : { username: it.user, password };
});
ipcMain.on('pw:submit', (e, d) => {
  const t = senderTab(e), o = frameOrigin(e);
  if (!t || !pwReady() || !pwSecure(o) || !d || typeof d.password !== 'string' || !d.password || d.password.length > 500) return;
  const user = typeof d.username === 'string' ? d.username.slice(0, 300) : '';
  const host = hostOfUrl(o);
  if (passwords.isNever(host)) return;
  const kind = passwords.check(o, user, d.password);
  if (kind === 'same') return;
  const wcId = t.view.webContents.id;
  pwPending.set(wcId, { origin: o, host, user, password: d.password, kind, t: Date.now(), seen: false, nav: false });
  setTimeout(() => { const p = pwPending.get(wcId); if (p && Date.now() - p.t >= 29000) pwPending.delete(wcId); }, 30000);
});
// Tawaran simpan baru muncul setelah login tampak berhasil: halaman berpindah dan form login tidak muncul lagi (atau form lenyap di halaman yang sama)
ipcMain.on('pw:formseen', (e) => { const t = senderTab(e); const p = t && pwPending.get(t.view.webContents.id); if (p && p.nav) p.seen = true; });
ipcMain.on('pw:gone', (e) => { const t = senderTab(e); if (t) pwDecide(t.view.webContents.id); });
function pwOnNav(wc) {
  const p = pwPending.get(wc.id);
  if (!p || Date.now() - p.t > 25000) return;
  p.nav = true; p.seen = false;
  setTimeout(() => pwDecide(wc.id), 1200);
}
function pwDecide(wcId) {
  const p = pwPending.get(wcId);
  if (!p) return;
  pwPending.delete(wcId);
  if (p.nav && p.seen) return;   // form login muncul lagi = login gagal
  if (!ui || ui.webContents.isDestroyed() || locked) return;
  pwOffer = { id: uid(), ...p };
  clearTimeout(pwOfferT);
  const id = pwOffer.id;
  pwOfferT = setTimeout(() => closeOffer(id), 60000);
  ui.webContents.send('pw:offer', { id, host: p.host, user: p.user, update: p.kind === 'update' });
}
function closeOffer(id) {
  if (!pwOffer || pwOffer.id !== id) return;
  pwOffer = null; clearTimeout(pwOfferT);
  if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('pw:close', { id });
}
ipcMain.on('pw:answer', (e, d) => {
  if (viewOf(e) !== 'ui' || !d || !pwOffer || pwOffer.id !== d.id) return;
  const o = pwOffer;
  pwOffer = null; clearTimeout(pwOfferT);
  if (d.answer === 'save') passwords.save(o.origin, o.user, o.password);
  else if (d.answer === 'never') passwords.addNever(o.host);
  push();
});
ipcMain.on('pw:delete', (e, id) => { if (isUi(e) && typeof id === 'string') { passwords.remove(id); push(); } });
ipcMain.on('pw:clear', (e) => { if (isUi(e)) { passwords.clear(); push(); } });
ipcMain.on('pw:open-google', (e) => { if (isUi(e)) createTab('https://passwords.google.com/'); });
ipcMain.on('pw:copy', (e, id) => {
  if (!isUi(e) || typeof id !== 'string') return;
  const s = passwords.secret(id);
  if (s == null) return;
  clipboard.writeText(s);
  setTimeout(() => { try { if (clipboard.readText() === s) clipboard.clear(); } catch { /* abaikan */ } }, 30000);   // bersihkan clipboard setelah 30 detik
});
const pwResult = (r) => { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('pw:result', r); };
ipcMain.on('pw:import', async (e) => {
  if (!isUi(e) || locked) return;
  try {
    const r = await dialog.showOpenDialog(win, { title: 'Impor sandi (CSV)', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] });
    if (r.canceled || !r.filePaths[0]) return;
    const file = r.filePaths[0];
    if (fs.statSync(file).size > 8 * 1024 * 1024) return pwResult({ ok: false, error: 'File terlalu besar' });
    const rows = csvToCreds(fs.readFileSync(file, 'utf8'));
    if (!rows) return pwResult({ ok: false, error: 'Format CSV tidak dikenali (butuh kolom url dan password)' });
    const out = passwords.importRows(rows);
    push();
    pwResult(out);
    if (out.ok) {
      const q = await dialog.showMessageBox(win, {
        type: 'warning', buttons: ['Pindahkan ke Sampah', 'Biarkan'], defaultId: 0, cancelId: 1, noLink: true,
        title: 'Hapus file CSV?', message: 'File CSV berisi sandi dalam teks biasa.',
        detail: 'Sandi sudah diimpor ke Tic. Sebaiknya file ini dihapus agar tidak bisa dibaca orang lain.\n\n' + file,
      });
      if (q.response === 0) await shell.trashItem(file).catch(() => {});
    }
  } catch { pwResult({ ok: false, error: 'Gagal membaca file' }); }
});

/* --- unduhan --- */
const dl = new Downloads({
  onChange: () => push(),
  onNew: (download) => {
    if (!download) return peekRail();   // screenshot: cukup intip tab, panel tidak dibuka
    if (rail && !rail.webContents.isDestroyed()) rail.webContents.send('dl:show');
  },
  onDone: (p) => cacheDragIcon(p),
  confirmRisky: (name, url) => {
    if (!settings.shield) return Promise.resolve(true);
    return dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Batal', 'Tetap unduh'], defaultId: 0, cancelId: 0, noLink: true,
      title: 'File program berisiko', message: `"${name}" adalah file program.`,
      detail: `Dari: ${hostOfUrl(url) || url}\n\nFile seperti ini bisa berisi virus. Unduh hanya jika kamu percaya situsnya, dan pindai dulu dengan antivirus sebelum membukanya.`,
    }).then((r) => r.response === 1).catch(() => false);
  },
});
for (const [ch, fn] of [['dl:pause', 'pause'], ['dl:resume', 'resume'], ['dl:cancel', 'cancel'], ['dl:remove', 'remove'], ['dl:reveal', 'reveal']]) {
  ipcMain.on(ch, (e, id) => { if (isUi(e) && typeof id === 'string') dl[fn](id); });
}
// Seret file ke situs/aplikasi lain. Ikon disiapkan lebih dulu karena startDrag harus dipanggil seketika.
const dragIcons = new Map();
function cacheDragIcon(p) {
  app.getFileIcon(p, { size: 'normal' }).then((img) => { if (!img.isEmpty()) dragIcons.set(p, img); }).catch(() => {});
}
ipcMain.on('dl:drag', (e, id) => {
  const p = isUi(e) && typeof id === 'string' ? dl.donePath(id) : null;
  if (!p) return;
  const icon = dragIcons.get(p) || nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 32, height: 32 });
  e.sender.startDrag({ file: p, icon });
});
ipcMain.on('dl:open', async (e, id) => {
  const p = isUi(e) && typeof id === 'string' ? dl.donePath(id) : null;
  if (!p) return;
  if (RISKY.test(p)) {
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Batal', 'Jalankan'], defaultId: 0, cancelId: 0, noLink: true,
      title: 'Jalankan file program?', message: path.basename(p), detail: 'Jalankan hanya jika kamu percaya sumbernya.',
    });
    if (r.response !== 1) return;
  }
  if (await shell.openPath(p)) shell.showItemInFolder(p);   // tidak ada aplikasi pembuka
});

/* ------------------------------------------------------------------ */
/*  Start                                                              */
/* ------------------------------------------------------------------ */
// Mode portabel: bila ada berkas "portable.txt" di sebelah .exe, semua data disimpan di folder "data" di sebelahnya (mudah dipindah).
try {
  const base = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
  if (app.isPackaged && fs.existsSync(path.join(base, 'portable.txt'))) app.setPath('userData', path.join(base, 'data'));
} catch { /* abaikan */ }
try { const l = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')).lang; app.commandLine.appendSwitch('lang', l === 'en-US' ? 'en-US' : 'id'); } catch { app.commandLine.appendSwitch('lang', 'id'); }
// Hemat RAM/jaringan latar: fitur Chromium yang tidak dipakai browser ini dimatikan
app.commandLine.appendSwitch('disable-features', 'MediaRouter,DialMediaRouteProvider,GlobalMediaControls,WebBluetooth,CalculateNativeWinOcclusion,Translate,OptimizationHints,AutofillServerCommunication,InterestFeedContentSuggestions,PrivacySandboxSettings4,BackForwardCache');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('log-level', '3');   // sembunyikan log error Chromium yang tidak berbahaya di konsol (mis. mojo WidgetHost)
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('disable-sync');
// mencegah jendela/view "blank" setelah minimize, ditutupi jendela lain, atau saat baru dibuka
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disk-cache-size', String(150 * 1024 * 1024));   // hemat disk & RAM cache
app.commandLine.appendSwitch('media-cache-size', String(50 * 1024 * 1024));
app.commandLine.appendSwitch('js-flags', '--max-lazy --optimize-for-size');
app.commandLine.appendSwitch('disable-background-networking');
/* ------------------------------------------------------------------ */
/*  Browser default                                                    */
/* ------------------------------------------------------------------ */
/* Windows 10/11 tidak mengizinkan aplikasi mengganti default sendiri. Yang bisa dilakukan: mendaftarkan Tic sebagai
   browser (registry HKCU, tanpa admin) lalu membuka Pengaturan > Aplikasi default langsung di halaman Tic. */
const WIN_KEY = 'Software\\Clients\\StartMenuInternet\\Tic';
let defaultState = false;
let pendingUrl = process.argv.slice(1).find((a) => /^https?:\/\//i.test(a)) || null;
const argvUrl = (argv) => (argv || []).slice(1).find((a) => /^https?:\/\//i.test(a)) || null;
function openFromOs(url) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  if (!win || locked) { if (!win) pendingUrl = url; return; }
  createTab(url);
}
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
const regRun = (args) => new Promise((res) => execFile('reg', args, { windowsHide: true }, (err, out) => res(err ? '' : String(out))));
const regAdd = (key, name, val) => regRun(['add', 'HKCU\\' + key, ...(name ? ['/v', name] : ['/ve']), '/t', 'REG_SZ', '/d', val, '/f']);
async function registerWindowsBrowser() {
  const exe = exePath(), K = WIN_KEY;
  await Promise.all([
    regAdd(K, null, 'Tic'),
    regAdd(K + '\\Capabilities', 'ApplicationName', 'Tic'),
    regAdd(K + '\\Capabilities', 'ApplicationDescription', 'Tic, browser pribadi ringan'),
    regAdd(K + '\\Capabilities', 'ApplicationIcon', exe + ',0'),
    regAdd(K + '\\Capabilities\\URLAssociations', 'http', 'TicURL'),
    regAdd(K + '\\Capabilities\\URLAssociations', 'https', 'TicURL'),
    regAdd(K + '\\DefaultIcon', null, exe + ',0'),
    regAdd(K + '\\shell\\open\\command', null, '"' + exe + '"'),
    regAdd('Software\\RegisteredApplications', 'Tic', K + '\\Capabilities'),
    regAdd('Software\\Classes\\TicURL', null, 'Tic URL'),
    regAdd('Software\\Classes\\TicURL', 'URL Protocol', ''),
    regAdd('Software\\Classes\\TicURL\\DefaultIcon', null, exe + ',0'),
    regAdd('Software\\Classes\\TicURL\\shell\\open\\command', null, '"' + exe + '" "%1"'),
  ]);
}
async function checkDefault() {
  let v = false;
  try {
    if (process.platform === 'win32') {
      const q = (p) => regRun(['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\' + p + '\\UserChoice', '/v', 'ProgId']);
      const [a, b] = await Promise.all([q('http'), q('https')]);
      v = /TicURL/.test(a) && /TicURL/.test(b);
    } else v = app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https');
  } catch { v = false; }
  if (v !== defaultState) { defaultState = v; push(); }
  return v;
}
async function makeDefaultBrowser() {
  if (process.platform === 'win32') {
    if (app.isPackaged) await registerWindowsBrowser();
    const open = (u) => shell.openExternal(u);
    try { await open('ms-settings:defaultapps?registeredAppUser=Tic'); } catch { try { await open('ms-settings:defaultapps'); } catch { /* abaikan */ } }
  } else {
    const a = process.defaultApp && process.argv[1] ? [process.execPath, [path.resolve(process.argv[1])]] : [];
    try { app.setAsDefaultProtocolClient('http', ...a); app.setAsDefaultProtocolClient('https', ...a); } catch { /* abaikan */ }
  }
  setTimeout(checkDefault, 1500);
}
let askingDefault = false;
async function askDefaultBrowser() {
  if (settings.defaultAsked || askingDefault || !win || win.isDestroyed()) return;
  if (locked) { setTimeout(askDefaultBrowser, 5000); return; }   // tunggu profil dibuka
  if (await checkDefault()) { updateSettings({ defaultAsked: true }); return; }
  askingDefault = true;
  try {
    const r = await dialog.showMessageBox(win, {
      type: 'question', title: 'Browser default', buttons: ['Jadikan default', 'Nanti'], defaultId: 0, cancelId: 1, noLink: true,
      message: 'Jadikan Tic sebagai browser default?',
      detail: 'Tautan dari aplikasi lain (chat, email, dokumen) akan terbuka di Tic. Kamu juga bisa mengubahnya kapan saja di Pengaturan > Umum.',
    });
    updateSettings({ defaultAsked: true });
    if (r.response === 0) makeDefaultBrowser();
  } catch { /* abaikan */ }
  askingDefault = false;
}
/* --- tombol unduh video mengambang (preload-video.js) --- */
ipcMain.handle('vdl:cfg', (e) => {
  const t = senderTab(e);
  if (!t) return null;
  return { on: settings.videoDl !== false, force: settings.forceMenu !== false && !isWebApp(hostOfUrl(t.url)), fx: settings.vdlPos.fx, fy: settings.vdlPos.fy };
});
/* ------------------------------------------------------------------ */
/*  Detektor video (preload-video.js): daftar video per tab              */
/* ------------------------------------------------------------------ */
/* Sumber: (1) elemen <video> yang dilaporkan tiap frame, (2) lalu lintas jaringan (berkas video, manifest HLS/DASH) tanpa mengubah halaman.
   Video yang diproteksi DRM tetap DITAMPILKAN (terdeteksi) tetapi ditandai tidak bisa diunduh. */
const vm = new Map();   // wc.id -> { dom: Map(frameKey -> {frame, items, page, title}), net: [...], list: Map(id -> item), t: timer }
const vmOf = (id) => { let s = vm.get(id); if (!s) { s = { dom: new Map(), net: [], list: new Map(), t: null }; vm.set(id, s); } return s; };
const tabOfWc = (id) => { for (const t of tabs.values()) if (t.view && !t.view.webContents.isDestroyed() && t.view.webContents.id === id) return t; return null; };
const MEDIA_EXT = /\.(mp4|m4v|webm|mkv|mov|flv|avi|wmv|3gp|ogv|mp3|m4a|ogg|opus|wav|flac)$/i;
const SEG_EXT = /\.(ts|m4s|cmfv|cmfa|aac|vtt|webvtt|srt|jpg|jpeg|png|webp|gif)$/i;
const pathOf = (u) => { try { return new URL(u).pathname; } catch { return String(u).split('?')[0]; } };
const extOf = (u) => { const m = /\.([a-z0-9]{2,5})$/i.exec(pathOf(u)); return m ? m[1].toLowerCase() : ''; };
const hash10 = (x) => require('crypto').createHash('sha1').update(String(x)).digest('hex').slice(0, 10);

function noteMedia(d) {
  if (!d.webContents || d.statusCode >= 400) return;
  const h = d.responseHeaders || {};
  const g = (n) => { const k = Object.keys(h).find((x) => x.toLowerCase() === n); return k ? String([].concat(h[k])[0]) : ''; };
  const ct = g('content-type').toLowerCase().split(';')[0].trim(), url = d.url, p = pathOf(url);
  let kind = '';
  if (/mpegurl/.test(ct) || /\.m3u8$/i.test(p)) kind = 'hls';
  else if (/dash\+xml/.test(ct) || /\.mpd$/i.test(p)) kind = 'dash';
  else if (/mp2t/.test(ct) || SEG_EXT.test(p)) return;
  else if (/^video\//.test(ct) || (/^audio\//.test(ct) && (d.resourceType === 'media' || MEDIA_EXT.test(p))) || (/octet-stream/.test(ct) && MEDIA_EXT.test(p))) kind = 'file';
  if (!kind) return;
  let size = 0;
  if (kind === 'file') {
    size = Number(g('content-length')) || 0;
    const m = /bytes (\d+)-\d+\/(\d+)/.exec(g('content-range'));
    if (m) { if (Number(m[1]) > 0) return; size = Number(m[2]); }   // potongan tengah (range) bukan berkas utuh
    if (size && size < 150 * 1024) return;                           // terlalu kecil: bukan video sungguhan
  }
  const s = vmOf(d.webContents.id);
  const i = s.net.findIndex((x) => x.url === url);
  const prev = i >= 0 ? s.net.splice(i, 1)[0] : null;
  const item = { url, kind, size: size || (prev && prev.size) || 0, ct, at: Date.now(), master: prev ? prev.master : undefined };
  s.net.push(item);
  while (s.net.length > 24) s.net.shift();
  if (kind === 'hls' && item.master === undefined) classifyHls(d.webContents, item);   // master playlist atau playlist kualitas tunggal?
  scheduleList(d.webContents.id);
}
async function classifyHls(wc, item) {
  item.master = null;
  try {
    const r = await wc.session.fetch(item.url, { headers: wc.getURL() ? { Referer: wc.getURL() } : {} });
    const text = (await r.text()).slice(0, 200000);
    item.master = /#EXT-X-STREAM-INF/.test(text);
  } catch { item.master = null; }
  if (!wc.isDestroyed()) scheduleList(wc.id);
}
const latestManifest = (s) => {
  const l = s.net.filter((x) => x.kind === 'hls' || x.kind === 'dash');
  return [...l].reverse().find((x) => x.master === true || x.kind === 'dash') || l[l.length - 1] || null;
};
function niceTitle(url, fallback) {
  try {
    const f = decodeURIComponent(pathOf(url).split('/').pop() || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim();
    if (f.length >= 4 && !/^[0-9a-f-]{16,}$/i.test(f) && !/^\d+$/.test(f)) return f.slice(0, 90);
  } catch { /* abaikan */ }
  return String(fallback || '').trim().slice(0, 90) || 'Video';
}
function buildList(wcId) {
  const s = vm.get(wcId);
  if (!s) return [];
  const t = tabOfWc(wcId), pageTitle = (t && t.title) || '', pageUrl = (t && t.url) || '';
  const out = [], used = new Set();
  const man = latestManifest(s);
  const add = (o) => {
    const key = o.url || (o.fk + o.dk);
    if (used.has(key)) return; used.add(key);
    o.id = hash10(o.kind + '|' + o.url + '|' + (o.fk || '') + '|' + (o.dk || ''));
    out.push(o);
  };
  for (const [fk, f] of s.dom) {
    if (f.frame && f.frame.detached) { s.dom.delete(fk); continue; }
    for (const d of f.items) {
      const src = d.src || '';
      let kind = 'unknown', url = '';
      if (/^https?:\/\//i.test(src)) { url = src; kind = /\.m3u8$/i.test(pathOf(src)) ? 'hls' : /\.mpd$/i.test(pathOf(src)) ? 'dash' : 'file'; }
      else if (/^blob:/i.test(src)) { if (man) { kind = man.kind; url = man.url; } else kind = 'blob'; }
      if (d.drm) kind = 'drm';
      const n = url && s.net.find((x) => x.url === url);
      add({ kind, url, w: d.w, h: d.h, dur: d.dur, size: (n && n.size) || 0, ext: extOf(url), title: kind === 'file' ? niceTitle(url, f.title || pageTitle) : (f.title || pageTitle || 'Video').slice(0, 90), fk, dk: d.k, frame: f.frame, page: f.page || pageUrl });
    }
  }
  const hasDomStream = out.some((o) => o.kind === 'hls' || o.kind === 'dash');
  const nets = s.net.filter((x) => !used.has(x.url));
  const masters = nets.filter((x) => x.kind === 'hls' && x.master === true);
  for (const n of nets) {
    if (n.kind === 'hls' && !n.master && (masters.length || hasDomStream)) continue;   // playlist varian: cukup yang master
    if (n.kind === 'hls' && n.master === null && n !== man) continue;
    add({ kind: n.kind, url: n.url, size: n.size, ext: extOf(n.url), title: n.kind === 'file' ? niceTitle(n.url, pageTitle) : (pageTitle || 'Video').slice(0, 90), page: pageUrl, frame: null });
  }
  return out.slice(0, 30);
}
function scheduleList(wcId) {
  const s = vmOf(wcId);
  if (s.t) return;
  s.t = setTimeout(() => {
    s.t = null;
    const t = tabOfWc(wcId);
    if (!t) { vm.delete(wcId); return; }
    const list = settings.videoDl === false ? [] : buildList(wcId);
    s.list = new Map(list.map((x) => [x.id, x]));
    push();
    const pub = list.map(({ id, kind, title, ext, w, h, dur, size }) => ({ id, kind, title, ext, w: w || 0, h: h || 0, dur: dur || 0, size: size || 0 }));
    try { t.view.webContents.mainFrame.send('vdl:list', pub); } catch { /* frame belum siap */ }
  }, 250);
}
ipcMain.on('vdl:dom', (e, d) => {
  const t = senderTab(e);
  if (!t || !d || !Array.isArray(d.items) || !e.senderFrame) return;
  const s = vmOf(e.sender.id), fk = e.senderFrame.processId + '-' + e.senderFrame.routingId;
  const num = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1e7, v)) : 0);
  const items = d.items.slice(0, 12).filter((x) => x && typeof x === 'object').map((x) => ({ k: String(x.k || '').slice(0, 20), src: typeof x.src === 'string' ? x.src.slice(0, 3000) : '', w: num(x.w), h: num(x.h), dur: num(x.dur), drm: x.drm === true, playing: x.playing === true }));
  if (items.length) s.dom.set(fk, { frame: e.senderFrame, items, page: typeof d.page === 'string' ? d.page.slice(0, 2000) : '', title: typeof d.title === 'string' ? d.title.slice(0, 200) : '' });
  else s.dom.delete(fk);
  scheduleList(e.sender.id);
});
ipcMain.on('vdl:say', (e, m) => { const t = senderTab(e); if (t && typeof m === 'string') { try { e.sender.mainFrame.send('vdl:toast', m.slice(0, 220)); } catch { /* abaikan */ } } });

/* --- unduh streaming HLS/DASH --- */
const streamJobs = new Set();
async function runStream(wc, { url, page, title, pick }, { progress, say }) {
  const key = url + '#' + (pick || 0);
  if (streamJobs.has(key)) { say('Unduhan streaming ini sedang berjalan.'); return false; }
  streamJobs.add(key);
  const dir = app.getPath('downloads');
  const name = safeName(String(title || '').trim() || hostOfUrl(String(page || url)) || 'video').slice(0, 80);
  let last = 0, seen = 0;
  const row = dl.external(name + '.mp4');
  try {
    let files = await streamdl.downloadStream(wc.session, url, {
      referer: typeof page === 'string' && isHttp(page) ? page : undefined, pick,
      cache: path.join(app.getPath('userData'), 'seg-cache'),
      target: (tag, ext) => uniquePath(dir, name + tag + ext),
      progress: (p, bytes) => {
        row.update(p, bytes);
        const now = Date.now(); if (now - last <= 1200) return;
        const speed = last ? ' · ' + ((bytes - seen) / 1048576 / ((now - last) / 1000)).toFixed(1) + ' MB/s' : '';
        last = now; seen = bytes; progress('Mengunduh… ' + Math.round(p * 100) + '%' + speed);
      },
    });
    progress('Mengubah ke MP4…');
    files = await streamdl.toMp4(files, uniquePath(dir, name + '.mp4'));
    row.remove();
    for (const f of files) dl.addFile(f);
    say('Selesai: ' + files.map((f) => path.basename(f)).join(', ') + ' (folder Unduhan)');
    progress('Selesai: ' + files.map((f) => path.basename(f)).join(', '));
    try { shell.showItemInFolder(files[0]); } catch { /* abaikan */ }
    return true;
  } catch (err) {
    row.fail();
    const m = 'Gagal: ' + (err && err.user ? err.message : 'unduhan terhenti. Klik Unduh lagi untuk melanjutkan.');
    say(m); progress(m);
    return false;
  } finally { streamJobs.delete(key); }
}
ipcMain.on('vdl:stream', (e, d) => {   // dari menu klik kanan / elemen blob: alamat manifest dicari dari lalu lintas jaringan
  const t = senderTab(e);
  if (!t || settings.videoDl === false || !d) return;
  const wc = e.sender, say = (m) => { try { wc.mainFrame.send('vdl:toast', m); } catch { /* abaikan */ } };
  let url = typeof d.url === 'string' && /^https?:\/\//i.test(d.url) && /\.(m3u8|mpd)(\?|#|$)/i.test(d.url) ? d.url : '';
  if (!url) { const m = latestManifest(vmOf(wc.id)); url = m ? m.url : ''; }
  if (!url) return say('Alamat streaming video ini tidak ditemukan. Putar videonya beberapa detik dulu, lalu coba lagi.');
  runStream(wc, { url, page: d.page, title: d.title }, { progress: say, say });
});
ipcMain.handle('vdl:q', async (e, id) => {
  const t = senderTab(e), s = t && vm.get(e.sender.id), it = s && s.list.get(String(id));
  if (!it || (it.kind !== 'hls' && it.kind !== 'dash') || !it.url) return [];
  try { return await Promise.race([streamdl.listQualities(e.sender.session, it.url, isHttp(it.page) ? it.page : undefined), new Promise((_r, rej) => setTimeout(() => rej(new Error('t')), 8000))]); } catch { return []; }
});
ipcMain.on('vdl:dl', async (e, d) => {
  const t = senderTab(e);
  if (!t || !d || e.senderFrame !== e.sender.mainFrame) return;
  const wc = e.sender, s = vm.get(wc.id), it = s && s.list.get(String(d.id));
  const top = wc.mainFrame;
  const prog = (text, done) => { try { top.send('vdl:prog', { id: String(d.id), text, done: !!done }); } catch { /* abaikan */ } };
  const say = (m) => { try { top.send('vdl:toast', m); } catch { /* abaikan */ } };
  if (!it) return prog('', true);
  if (it.kind === 'drm') { say('Video ini diproteksi DRM: terdeteksi, tetapi tidak bisa diunduh.'); return prog('', true); }
  if (it.kind === 'file') {
    try { wc.downloadURL(it.url, { headers: isHttp(it.page) ? { Referer: it.page } : {} }); } catch { try { wc.downloadURL(it.url); } catch { /* abaikan */ } }
    say('Mengunduh… lihat daftar Unduhan.');
    return prog('Dikirim ke daftar Unduhan', true);
  }
  if (it.kind === 'hls' || it.kind === 'dash') {
    await runStream(wc, { url: it.url, page: it.page, title: it.title, pick: d.q == null ? undefined : Number(d.q) || 0 }, { progress: (p) => prog(p), say });
    return prog(undefined, true);
  }
  // blob / tidak dikenal: minta frame pemiliknya mencoba (berkas blob utuh, atau manifest dari lalu lintas jaringan)
  try { if (it.frame && !it.frame.detached) it.frame.send('vdl:save', it.dk); else say('Video ini sudah tidak ada di halaman.'); } catch { say('Video ini sudah tidak ada di halaman.'); }
  prog('Dicoba…', true);
});
ipcMain.on('gb:cfchallenge', (e) => { e.returnValue = cfChallenge.has(e.sender.id); });
ipcMain.on('vdl:ctx', (e, d) => {
  const t = senderTab(e);
  if (!t || !d || typeof d.src !== 'string') return;
  t.ctxVideo = { src: d.src.slice(0, 4000), page: typeof d.page === 'string' ? d.page.slice(0, 2000) : '', frame: e.senderFrame || null, at: Date.now() };
});
ipcMain.on('vdl:pos', (e, p) => {
  if (!senderTab(e) || !p || !Number.isFinite(p.fx) || !Number.isFinite(p.fy)) return;
  updateSettings({ vdlPos: { fx: p.fx, fy: p.fy } });
});
ipcMain.on('vdl:get', (e, d) => {
  if (!senderTab(e) || settings.videoDl === false || !d || typeof d.url !== 'string' || !/^https?:\/\//i.test(d.url) || d.url.length > 4000) return;
  const headers = {};
  if (typeof d.page === 'string' && /^https?:\/\//i.test(d.page)) headers.Referer = d.page.slice(0, 2000);
  try { e.sender.downloadURL(d.url, { headers }); } catch { try { e.sender.downloadURL(d.url); } catch { /* abaikan */ } }
});
ipcMain.on('default:set', (e) => { if (isUi(e)) makeDefaultBrowser(); });

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    openFromOs(argvUrl(argv));
  });
  app.on('open-url', (e, url) => { e.preventDefault(); openFromOs(url); });   // macOS

  app.whenReady().then(async () => {
    try { const p = await probeUaHints(); if (p && p.brands) uaHints = buildHints(p); } catch { /* tanpa client hints */ }
    loadSettings();
    passwords.warm().then(() => push());   // status penyimpanan sandi aman (safeStorage async)
    setInterval(sweepSleep, 60000);
    initAppUpdater();
    setTimeout(() => { if (settings.autoUpdate) checkAppUpdate(); }, 8000);
    setInterval(() => { if (settings.autoUpdate) checkAppUpdate(); }, 12 * 3600 * 1000);
    profiles.load();
    loadFavs();
    loadPins();
    loadPerms();
    passwords.load();
    dl.load();
    for (const d of dl.list()) { const p = dl.donePath(d.id); if (p) cacheDragIcon(p); }
    locked = !!profiles.get(profiles.active).pass;

    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
    } else {
      Menu.setApplicationMenu(null);
    }

    applyDns();
    setupSession(profiles.partition(profiles.active));

    createWindow();
    videopop.init(videoHost);
    ticdrive.init({
      show: () => { front(); layout(); ticdrive.view().webContents.focus(); push(); },
      hide: (v) => { if (win && !win.isDestroyed() && v) { win.contentView.removeChildView(v); push(); } },
      onKey,
      attach: (ses) => dl.attach(ses),
    });
    openFromOs(pendingUrl); pendingUrl = null;
    setTimeout(askDefaultBrowser, 2500);
  });

  app.on('window-all-closed', () => { if (!probing) app.quit(); });
}
