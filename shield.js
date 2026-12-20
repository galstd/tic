'use strict';
// Perisai: blokir iklan/pelacak (daftar domain ringkas), popup tanpa klik, redirect lintas-situs tanpa klik,
// upgrade http -> https, header Do-Not-Track/GPC. YouTube sengaja tidak difilter (iklannya dibiarkan).
// Tambah domain sendiri di userData/blocklist-extra.txt (satu domain per baris).
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DOMAINS = `doubleclick.net googlesyndication.com googleadservices.com adservice.google.com pagead2.googlesyndication.com
google-analytics.com ssl.google-analytics.com analytics.google.com stats.g.doubleclick.net
amazon-adsystem.com adnxs.com adsrvr.org rubiconproject.com pubmatic.com openx.net casalemedia.com indexww.com
criteo.com criteo.net smartadserver.com advertising.com yieldmo.com teads.tv sharethrough.com bidswitch.net lijit.com sovrn.com
33across.com media.net adform.net adroll.com moatads.com scorecardresearch.com quantserve.com quantcount.com
outbrain.com taboola.com revcontent.com mgid.com zedo.com adcolony.com applovin.com unityads.unity3d.com
popads.net popcash.net propellerads.com propeller-tracking.com adsterra.com highperformanceformat.com
exoclick.com exosrv.com exdynsrv.com juicyads.com trafficjunky.net trafficfactory.biz clickadu.com hilltopads.net adcash.com
adspyglass.com ad-maven.com admaven.com a-ads.com bidvertiser.com richpush.co pushwoosh.com onesignal.com
monetag.com onclickads.net onclkds.com clickaine.com adskeeper.com adxpansion.com evadav.com
hotjar.com hotjar.io mouseflow.com crazyegg.com fullstory.com clarity.ms luckyorange.com inspectlet.com
static.ads-twitter.com analytics.twitter.com ads.linkedin.com px.ads.linkedin.com analytics.tiktok.com ads.tiktok.com
ads.yahoo.com analytics.yahoo.com sc-static.net tr.snapchat.com ads.pinterest.com ct.pinterest.com
bat.bing.com ads.bing.com googletagservices.com mathtag.com bluekai.com krxd.net demdex.net everesttech.net omtrdc.net 2o7.net
chartbeat.com chartbeat.net parsely.com
adthrive.com mediavine.com ezoic.net ezoic.com cdn.ezodn.com tynt.com disqusads.com
`.split(/\s+/).filter(Boolean);

const set = new Set(DOMAINS);
try {
  const extra = fs.readFileSync(path.join(app.getPath('userData'), 'blocklist-extra.txt'), 'utf8');
  for (const l of extra.split(/\r?\n/)) { const d = l.trim().toLowerCase(); if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) set.add(d); }
} catch { /* tidak ada */ }

const SKIP_TOP = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com|ytimg\.com)$/i;
const isLocal = (h) => h === 'localhost' || /^(127\.|10\.|192\.168\.|169\.254\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith('.local') || /^\[?::1\]?$/.test(h);
// domain yang "dipelajari" otomatis (tab yang berulang kali ditutup pengguna)
const learned = new Set();
const learnFile = () => path.join(app.getPath('userData'), 'blocklist-learned.txt');
try { for (const l of fs.readFileSync(learnFile(), 'utf8').split(/\r?\n/)) { const d = l.trim().toLowerCase(); if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) learned.add(d); } } catch { /* belum ada */ }
const saveLearned = () => { try { fs.writeFileSync(learnFile(), [...learned].join('\n')); } catch { /* abaikan */ } };
function learn(h) { h = String(h || '').toLowerCase(); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || isLocal(h) || learned.has(h)) return false; learned.add(h); saveLearned(); return true; }
function clearLearned() { learned.clear(); saveLearned(); }
function blockedHost(h) {
  let d = h.toLowerCase();
  while (d) {
    if (set.has(d) || learned.has(d)) return true;
    const i = d.indexOf('.');
    if (i < 0) return false;
    d = d.slice(i + 1);
  }
  return false;
}
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };

// CSS kosmetik: hanya penanda iklan yang spesifik (supaya tidak merusak halaman)
const COSMETIC = `ins.adsbygoogle,.adsbygoogle,[id^="google_ads_"],[id^="div-gpt-ad"],iframe[src*="doubleclick.net"],iframe[src*="googlesyndication.com"],
[id*="taboola"],[class*="taboola"],[id^="outbrain"],.OUTBRAIN,[data-ad-slot],[data-google-query-id],a[href*="doubleclick.net/"],
iframe[src*="adsterra"],iframe[src*="exoclick"],iframe[src*="popads"],iframe[src*="mgid.com"]{display:none!important}`;

function install(ses, { enabled, onBlock, upgrades, httpOk, challenge, extraHeaders }) {
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    let u;
    try { u = new URL(d.url); } catch { return cb({}); }
    const main = d.resourceType === 'mainFrame';
    let top = '', topUrl = d.url;
    if (!main) { try { if (d.webContents) { topUrl = d.webContents.getURL(); top = hostOf(topUrl); } } catch { /* abaikan */ } }
    if (!enabled(topUrl)) return cb({});
    if (main) {
      // http -> https (kembali ke http hanya jika https gagal; lihat did-fail-load di main.js)
      if (u.protocol === 'http:' && !isLocal(u.hostname) && !httpOk.has(u.hostname)) {
        const to = new URL(d.url); to.protocol = 'https:';
        if (to.port === '80') to.port = '';
        upgrades.set(to.href, d.url);
        return cb({ redirectURL: to.href });
      }
      return cb({});
    }
    if (SKIP_TOP.test(top) || SKIP_TOP.test(u.hostname)) return cb({});
    if (blockedHost(u.hostname) && u.hostname !== top && !top.endsWith('.' + u.hostname)) { onBlock(d.url); return cb({ cancel: true }); }
    cb({});
  });
  ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    let tu = d.url; try { if (d.webContents) tu = d.webContents.getURL() || d.url; } catch { /* abaikan */ }
    // header yang seharusnya dikirim browser Chromium asli (client hints) dan tidak dikirim Electron; independen dari perisai
    let base = d.requestHeaders, extra = null;
    if (extraHeaders) { try { extra = extraHeaders(d); } catch { extra = null; } if (extra) base = { ...base, ...extra }; }
    if (!enabled(tu)) return cb(extra ? { requestHeaders: base } : {});
    // Chrome asli tidak mengirim DNT/GPC secara bawaan: jangan tambahkan pada tantangan Cloudflare (supaya permintaan tampak biasa).
    if ((challenge && challenge(d.webContents)) || /(^|\.)cloudflare\.com$/i.test(hostOf(d.url))) return cb(extra ? { requestHeaders: base } : {});
    const h = { ...base, DNT: '1', 'Sec-GPC': '1' };
    cb({ requestHeaders: h });
  });
}
module.exports = { learn, clearLearned, learnedCount: () => learned.size, install, COSMETIC, SKIP_TOP, isLocal, blockedHost, hostOf };
