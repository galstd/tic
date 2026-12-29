/* Library (Movies, Series & Games) di dalam halaman TicDrive: sidebar, bar atas, dan footer milik TicDrive dipakai apa adanya. */
(() => {
const css = `
#lib{display:none;flex:1;min-width:0;overflow:hidden auto;padding:0 0 40px}
body.lib #lib{display:block}body.lib #center,body.lib #banner,body.lib #xfer+.menu{display:none!important}
body.lib .navi.on{background:none;font-weight:400}.navi.lbnav{text-decoration:none}body.lib .navi.lbnav{background:var(--ac);color:#fff;font-weight:600}
.lb-nav{display:none;gap:4px;flex:none}.lb-nav button,.lb-switch button{display:flex;align-items:center;gap:8px;height:38px;padding:0 13px;border-radius:11px;color:var(--muted);font-weight:600;white-space:nowrap}.lb-nav button:hover{background:var(--hover);color:#fff}.lb-nav button.on{background:var(--ac);color:#fff}
.lb-switch{display:flex;gap:3px;padding:3px;border-radius:14px;background:var(--card);border:1px solid var(--line);flex:none}.lb-switch button{height:34px}.lb-switch button.on{background:var(--ac);color:#fff}
.lbnav{display:none!important}body.lib .app{grid-template-columns:minmax(0,1fr)}body.lib aside.side{display:none}body.lib .lb-nav{display:flex}body.lib .top .search{max-width:420px}
@media(max-width:1250px){.lb-nav button span,.lb-switch button span{display:none}}@media(max-width:700px){body.lib .top .search{display:none}body.lib .top .sp{display:block}.lb-switch button{padding:0 8px}.lb-nav button{padding:0 9px}}
.lb-note{position:fixed;left:20px;bottom:18px;z-index:5;font-size:12px;color:var(--tint);background:var(--side);border:1px solid var(--line2);border-radius:10px;padding:8px 14px}.lb-note:empty{display:none}
.lb-filter{display:flex;gap:10px;flex-wrap:wrap;padding:14px 30px}
.lb-drop{position:relative}.lb-dbtn{display:flex;align-items:center;gap:10px;height:38px;padding:0 14px;border-radius:12px;background:var(--card);border:1px solid var(--line2);font-weight:600}.lb-dbtn.on{background:var(--ac);border-color:var(--edge)}
.lb-menu{position:absolute;top:44px;left:0;z-index:20;display:grid;grid-auto-flow:column;grid-auto-columns:max-content;gap:2px 6px;padding:8px;border-radius:14px;background:#1d1822;border:1px solid var(--line2);box-shadow:0 18px 50px #000d;max-width:calc(100vw - 80px);overflow-x:auto}.lb-menu button{min-width:140px;text-align:left;padding:7px 12px;border-radius:9px;white-space:nowrap}.lb-menu button:hover{background:var(--hover)}.lb-menu button.on{background:var(--ac);color:#fff}
.lb-hero{position:relative;height:clamp(340px,50vh,460px);margin:0 30px;border-radius:22px;overflow:hidden;border:1px solid var(--line)}.lb-stage{position:absolute;inset:0}
.lb-slide{position:absolute;inset:0;display:flex;align-items:center;gap:32px;padding:30px 56px;box-sizing:border-box;animation:lbin .6s ease}@keyframes lbin{from{opacity:0;transform:translateX(24px)}}
.lb-bg{position:absolute;inset:0;background:linear-gradient(120deg,var(--ac),var(--bg)) center 20%/cover}.lb-bg.blur{filter:blur(34px) brightness(.6);transform:scale(1.2)}
.lb-slide::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#100e13f2 25%,#100e13b0 55%,#100e1322)}
.lb-art{position:absolute!important;right:7%;top:-6%;height:112%;aspect-ratio:2/3;transform:rotate(6deg);opacity:.55;-webkit-mask-image:linear-gradient(90deg,transparent,#000 70%);background:none!important;border-radius:18px}
.lb-slide>.lb-side,.lb-slide>.lb-text{position:relative;z-index:1}.lb-text{flex:1;min-width:0;max-width:580px}.lb-text h1{font-size:clamp(26px,3vw,44px);line-height:1.1;margin:10px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.lb-text p{color:#ddd5e0;line-height:1.6;margin:10px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.lb-badge{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:4px 11px;border-radius:20px;background:var(--ac);border:1px solid var(--edge)}
.lb-hero>.lb-arrow{top:50%;bottom:auto;height:60px;margin-top:-30px}.lb-hero:hover>.lb-arrow{opacity:1}.lb-dots{position:absolute;right:22px;bottom:16px;display:flex;gap:6px;z-index:2}.lb-dots button{width:8px;height:8px;padding:0;border-radius:8px;background:#ffffff55;transition:width .3s}.lb-dots button.on{width:26px;background:var(--tint)}
.lb-side{width:clamp(140px,15vw,200px);flex:none}.lb-side .lb-pos{box-shadow:0 18px 40px #000a;border:1px solid var(--line2)}.lb-meta{font-size:13px;color:#c4bac9}.lb-acts{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px}.lb-acts .lb-sub{margin:0 0 0 auto;padding:3px;box-sizing:border-box;height:44px;background:#100e13cc}.lb-acts .lb-sub button{padding:0 18px;height:36px}.lb-right{display:flex;justify-content:flex-end;margin-top:18px}.lb-acts a{text-decoration:none;color:inherit}
.lb-pad{padding:0 30px}.lb-soon{position:absolute;left:8px;top:8px;z-index:1;font-size:11px;font-weight:700;padding:3px 9px;border-radius:20px;background:#100e13dd;color:var(--tint)}.lb-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.lb-chips .on{background:var(--ac);color:#fff;border-color:var(--edge)}.lb-h{font-size:18px;margin:24px 0 12px}
.lb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px 14px}
.lb-row{position:relative;margin-top:20px;content-visibility:auto;contain-intrinsic-size:auto 340px}.lb-rh{display:flex;align-items:baseline;gap:14px;padding:0 30px}.lb-rh h2{margin:0;font-size:18px}.lb-rh button{font-size:12px;font-weight:600;color:var(--tint)}
.lb-strip{display:flex;gap:12px;overflow-x:auto;padding:12px 30px 8px;scroll-padding:0 30px;scroll-snap-type:x proximity;scrollbar-width:none}.lb-strip::-webkit-scrollbar{display:none}.lb-strip .lb-card{width:154px;flex:none;scroll-snap-align:start}
.lb-arrow{position:absolute;top:36px;bottom:52px;width:30px;display:grid;place-items:center;background:#100e13d9;color:#fff;font-size:28px;opacity:0;transition:opacity .2s;z-index:3}.lb-arrow.l{left:0;border-radius:0 10px 10px 0}.lb-arrow.r{right:0;border-radius:10px 0 0 10px}.lb-row:hover .lb-arrow,.lb-arrow:focus-visible{opacity:1}
.lb-more{display:block;margin:20px auto 0}
.lb-card{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;min-width:0;transition:transform .2s}.lb-card:hover{transform:translateY(-5px)}.lb-card .lb-pos{box-shadow:0 8px 22px #0006}.lb-card:hover .lb-pos,.lb-card.sel .lb-pos{outline:2px solid var(--tint)}
.lb-pos{position:relative;aspect-ratio:2/3;border-radius:12px;overflow:hidden;background:var(--card);display:grid;place-items:center;color:var(--fold)}.lb-pos img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.lb-card b{display:block;margin-top:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lb-card small{color:var(--muted);line-height:1.45}.lb-card small i{font-style:normal;color:#f2c14e}.lb-end{height:1px}
.lb-st{font-size:11px;padding:3px 10px;border-radius:20px;background:#ffffff18}.lb-st.matched{background:#1f4d33}.lb-st.review{background:#6b541f}.lb-st.unmatched{background:#5a2733}
.lb-eps{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px}.lb-ep{display:flex;gap:8px;align-items:center;padding:8px 10px 8px 14px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.lb-ep>span{flex:1;min-width:0;display:flex;flex-direction:column}.lb-ep b,.lb-ep small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lb-ep small{color:var(--muted)}.lb-ep:hover{border-color:var(--edge)}button.lb-ep{text-align:left;padding:12px 16px}button.lb-ep.on{background:var(--ac);border-color:var(--tint)}button.lb-ep.on small{color:#ddd5e0}
.lb-skel{aspect-ratio:2/3;border-radius:12px;background:var(--card);animation:lbp 1.2s ease-in-out infinite alternate}@keyframes lbp{to{opacity:.4}}
.lb-spin{width:18px;height:18px;border-radius:50%;border:2px solid #fff3;border-top-color:var(--tint);animation:lbs .8s linear infinite;flex:none}@keyframes lbs{to{transform:rotate(1turn)}}
#ldlg{width:min(680px,94vw);max-height:90vh;padding:0;border:1px solid var(--line2);border-radius:18px;background:var(--side);color:var(--text)}#ldlg::backdrop{background:#000b;backdrop-filter:blur(3px)}
.lb-dh,.lb-df{display:flex;align-items:center;gap:10px;padding:16px 22px;position:sticky;background:var(--side);z-index:2}.lb-dh{top:0;border-bottom:1px solid var(--line);justify-content:space-between}.lb-dh h3{margin:0}.lb-df{bottom:0;border-top:1px solid var(--line);justify-content:flex-end}.lb-db{padding:6px 22px 20px}
.lb-db label{display:block;margin:14px 0 6px;font-size:12px;color:var(--muted)}.lb-db input,.lb-db select,.lb-db textarea{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:12px;background:var(--card);border:1px solid var(--line2);color:var(--text);font:inherit}.lb-db textarea{min-height:88px;resize:vertical}
.lb-line{display:flex;gap:10px}.lb-wait{display:flex;gap:10px;align-items:center;justify-content:center;padding:12px;color:var(--tint)}.lb-cand{display:flex;gap:12px;width:100%;text-align:left;padding:10px;margin-top:8px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.lb-cand:hover{border-color:var(--tint)}.lb-cand img{width:52px;height:76px;object-fit:cover;border-radius:8px;flex:none}
.lb-form{max-width:560px}video.lb-video{width:100%;max-height:70vh;border-radius:12px;background:#000}
.lb-sub{display:inline-flex;gap:4px;margin-top:20px;padding:4px;border-radius:14px;background:var(--card);border:1px solid var(--line)}.lb-sub button{padding:8px 20px;border-radius:10px;color:var(--muted);font-weight:600}.lb-sub .on{background:var(--ac);color:#fff}
.lb-new{aspect-ratio:2/3;border-radius:12px;border:2px dashed var(--edge);display:grid;place-content:center;justify-items:center;gap:10px;color:var(--tint);font-weight:600;text-align:center;padding:10px}.lb-card:hover .lb-new{background:var(--card)}
.lb-head{display:flex;gap:22px;align-items:flex-end;margin:20px 0}.lb-head>.lb-pos{width:140px;flex:none}.lb-head h2{margin:0 0 4px;font-size:26px}
.lb-back{margin-top:18px;color:var(--tint);font-weight:600}
.lb-tools{display:flex;gap:10px;align-items:center;padding:12px 0;position:sticky;top:71px;background:var(--side);z-index:1}.lb-tools input{flex:1}
.lb-list{display:flex;flex-direction:column;gap:6px}.lb-db .lb-pick{display:flex;gap:12px;align-items:center;margin:0;padding:10px 12px;border-radius:12px;background:var(--card);border:1px solid var(--line);color:var(--text);font-size:14px;cursor:pointer}.lb-db .lb-pick:has(:checked){border-color:var(--tint);background:#422f3e88}.lb-db .lb-pick input{width:18px;height:18px;flex:none;accent-color:var(--edge)}.lb-pick>span{min-width:0;flex:1}.lb-pick b{display:block;font-weight:600;overflow-wrap:anywhere}.lb-pick small{color:var(--muted)}.lb-pick small i{color:var(--tint);font-style:normal}
.lb-count{margin-right:auto;color:var(--muted)}
.lb-groups{display:flex;gap:8px;overflow-x:auto;padding:12px 0 0}.lb-groups .chip{flex:none;white-space:nowrap}
.lb-num{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;background:var(--card);border:1px solid var(--line)}.lb-db .lb-num input{width:76px;flex:none;text-align:center;padding:8px}.lb-num>span{flex:1;min-width:0;overflow-wrap:anywhere;font-size:13px}.lb-num .ib{width:32px;height:32px}
.lb-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}.lb-col{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px}.lb-col h3{display:flex;gap:9px;align-items:center;font-size:16px;color:var(--tint)}.lb-col>small{color:var(--muted)}.lb-col>input{margin:10px 0}.lb-col .lb-list{max-height:280px;overflow:auto}.lb-col .lb-pick{background:var(--bg)}.lb-pick[hidden]{display:none!important}
.lb-veil{position:fixed;inset:0;z-index:30;background:#0009;opacity:0;pointer-events:none;transition:opacity .25s}.lb-veil.show{opacity:1;pointer-events:auto}
.lb-panel{position:fixed;z-index:31;top:0;right:0;bottom:0;width:min(470px,100vw);overflow:hidden auto;background:var(--side);border-left:1px solid var(--line2);box-shadow:-30px 0 60px #000a;transform:translateX(105%);visibility:hidden;transition:transform .28s ease,visibility .28s}.lb-panel.show{transform:none;visibility:visible}
.lb-cover{height:210px;position:relative;background:linear-gradient(120deg,var(--ac),var(--bg)) center 25%/cover}.lb-cover::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,var(--side),transparent 75%)}.lb-x{position:absolute;right:12px;top:12px;z-index:1;background:#100e13cc}
.lb-sbody{position:relative;margin-top:-70px;padding:0 22px 30px}.lb-dtop{display:flex;gap:16px;align-items:flex-end}.lb-dtop>.lb-pos{width:104px;flex:none;box-shadow:0 10px 24px #000a}.lb-dtop>div:last-child{min-width:0}.lb-sbody h2{margin:8px 0 6px;font-size:23px;line-height:1.2;overflow-wrap:anywhere}
.lb-desc{color:#ddd5e0;line-height:1.65;margin:14px 0}.lb-gap{margin-top:12px}.lb-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:14px}.lb-tags span{font-size:12px;padding:3px 11px;border-radius:20px;border:1px solid var(--line2)}
@media(prefers-reduced-motion:reduce){.lb-panel,.lb-veil{transition:none}.lb-slide{animation:none}}
#lplay{width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:#fff;outline:0}
.lp{position:relative;width:100%;height:100%;background:#000;overflow:hidden}.lp video{width:100%;height:100%;object-fit:contain}.lp.idle{cursor:none}.lp.idle .lp-top,.lp.idle .lp-bottom{opacity:0;pointer-events:none}
.lp-top,.lp-bottom{position:absolute;left:0;right:0;padding:18px 26px;transition:opacity .3s}.lp-top{top:0;display:flex;gap:14px;align-items:center;background:linear-gradient(#000d,transparent)}.lp-top b{display:block;font-size:18px}.lp-top small{color:#c4bac9}.lp-bottom{bottom:0;background:linear-gradient(transparent,#000e)}
.lp-line,.lp-left,.lp-right{display:flex;align-items:center;gap:8px}.lp-line{justify-content:space-between;flex-wrap:wrap;margin-top:10px}
.lp-b{width:40px;height:40px;border-radius:50%;display:grid;place-items:center}.lp-b:hover{background:#ffffff22}.lp-time{font-size:13px;font-variant-numeric:tabular-nums;margin-left:8px}
.lp-seek,.lp-vol{-webkit-appearance:none;appearance:none;height:5px;border-radius:5px;background:#ffffff33;cursor:pointer;margin:0}.lp-seek{width:100%}.lp-vol{width:80px}.lp-seek::-webkit-slider-thumb,.lp-vol::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;border-radius:50%;background:#fff}
.lp select,.lp-next{height:34px;border-radius:10px;background:#ffffff1c;border:1px solid #ffffff2a;color:#fff;padding:0 10px}.lp select option{background:#1d1822}.lp-next{display:flex;align-items:center;gap:8px}
.lp-mid{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}.lp-mid>*{grid-area:1/1}.lp-big{width:76px;height:76px;border-radius:50%;background:var(--ac);border:1px solid var(--edge);display:none;place-items:center;pointer-events:auto}.lp-big svg{width:30px;height:30px}.lp.paused .lp-big{display:grid}.lp.paused.wait .lp-big{display:none}
.lp-spin{display:none;width:54px;height:54px;border-radius:50%;border:4px solid #fff3;border-top-color:var(--tint);animation:lbs .8s linear infinite}.lp.wait .lp-spin{display:block}
.lp-tip{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;white-space:nowrap;padding:10px 16px;border-radius:14px;background:#1d1822ee;border:1px solid var(--line2)}.lp-tip:empty{display:none}.lp-tip a{text-decoration:none;color:inherit}
.lb-sets .lb-h{margin-bottom:6px}.lb-sets .lb-cols{margin-top:12px}
@media(max-width:700px){.lb-side,.lb-head>.lb-pos,.lb-art{display:none!important}.lb-hero{margin:0 12px}.lb-slide{padding:20px 34px}}`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
const lib = Object.assign(document.createElement('div'), { id: 'lib' }), dlg = Object.assign(document.createElement('dialog'), { id: 'ldlg' });
const veil = Object.assign(document.createElement('div'), { className: 'lb-veil' }), side = Object.assign(document.createElement('aside'), { className: 'lb-panel' });
const player = Object.assign(document.createElement('dialog'), { id: 'lplay', tabIndex: -1 });
document.getElementById('body').append(lib); document.body.append(veil, side, dlg, player); side.inert = true;
const I = { gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>', drive: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', library: '<path d="M4 4v16M9 4v16M14 5l5 15"/>', chevron: '<path d="m6 9 6 6 6-6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>', pause: '<path d="M8 5v14M16 5v14"/>', volume: '<path d="M4 9v6h4l5 4V5L8 9zM17 8a6 6 0 0 1 0 8"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6m0-6-5 6"/>', back10: '<path d="M11 7 6 12l5 5M18 7l-5 5 5 5"/>', fwd10: '<path d="m13 7 5 5-5 5M6 7l5 5-5 5"/>', skip: '<path d="M5 5v14l10-7zM19 5v14"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5m11-5v5h-5"/>', arrow: '<path d="M20 12H4m6-6-6 6 6 6"/>', series: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>', play: '<path d="M7 4v16l13-8z"/>', down: '<path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>', movies: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 5l-2 5m8-5-2 5"/>', plus: '<path d="M12 5v14M5 12h14"/>', games: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.500 12.500h5M16 11h.01M18 14h.01"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>' };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const icon = (n, size = 17) => { const t = document.createElement('template'); t.innerHTML = svg(I[n], size); return t.content.firstChild; };
const btn = (label, fn, cls = 'btn', ic) => { const b = el('button', cls, label); b.type = 'button'; if (ic) b.prepend(icon(ic)); b.onclick = fn; return b; };
const LABEL = { matched: 'Matched', review: 'Review', unmatched: 'Unmatched' };
let cfg, items = [], view = 'movies', sel = null, genre = '', year = '', cons = '', kind = '', run = 0, note = '', settab = 'umum', open = null, chosenEp = null, timer = 0, opened = 0, slideId = null, lastDrive = '#home';
const soon = {};
const cat = () => view !== 'libset' ? view : settab === 'games' || settab === 'series' ? settab : 'movies';
let info = { dups: [], warn: [] };
const saved = {};          // isi tiap tab yang terakhir dilihat
const NAME = { movies: 'Movies', series: 'Series', games: 'Games' };
const picked = (c) => ((cfg && cfg.config[c]) || { groups: [] }).groups;
const active = (c) => picked(c).length || (c === 'series' && picked('movies').length);
const WORD = { movies: { pack: 'Series', part: 'episode', Part: 'Episode' }, series: { pack: 'Series', part: 'episode', Part: 'Episode' }, games: { pack: 'Game Pack', part: 'part', Part: 'Part' } };
const word = () => WORD[cat()];
async function call(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'X-GAL': '1' }, body: JSON.stringify(body) } : {});
  const j = await r.json(); if (!r.ok) throw new Error(j.error); return j;
}
const say = (t) => { note = t; document.querySelector('.lb-note').textContent = document.body.classList.contains('lib') ? t : ''; };
const data = (it) => (it.meta && it.meta.data) || {};
const title = (it) => data(it).title || it.name;
const status = (it) => (it.meta ? it.meta.status : 'unmatched');
const HOSTS = /^https:\/\/(upload\.wikimedia\.org|images\.metahub\.space|static\.tvmaze\.com|cdn\.cloudflare\.steamstatic\.com|cdn\.myanimelist\.net)\//;
const pic = (u) => HOSTS.test(u) ? '/api/lib/img?u=' + encodeURIComponent(u) : u;
// bila penyimpanan lokal gagal mengambilnya, coba langsung dari sumbernya
function picture(im, url, fail) { im.onerror = () => { if (im.getAttribute('src') !== url) im.src = url; else fail(); }; im.src = pic(url); }
const css_url = (...u) => u.filter(Boolean).map((x) => 'url("' + pic(String(x)).replace(/["\\\n]/g, encodeURIComponent) + '")').join(',');
const file = (it, name) => '/api/lib/file?m=' + encodeURIComponent(it.id) + (name ? '&n=' + encodeURIComponent(name) : '');
function poster(it, cls = 'lb-pos') {
  const p = el('div', cls), d = data(it), blank = () => { p.textContent = ''; p.append(icon(cat(), 38)); };
  if (!d.poster) { blank(); return p; }
  const im = el('img'), spare = d.poster2;
  im.loading = 'lazy'; im.decoding = 'async'; im.alt = '';
  picture(im, d.poster, () => { if (spare) picture(im, spare, blank); else blank(); });
  p.append(im); return p;
}
function dl(it, cls, label) { const a = el('a', cls, label); a.prepend(icon('down')); a.href = file(it); return a; }
function modal(head, body, foot = []) {
  dlg.textContent = '';
  const h = el('div', 'lb-dh'), b = el('div', 'lb-db'), f = el('div', 'lb-df');
  h.append(el('h3', '', head), btn('', () => dlg.close(), 'ib', 'close')); body(b);
  f.append(btn('Tutup', () => dlg.close()), ...foot); dlg.append(h, b, f);
  if (!dlg.open) dlg.showModal();
}
dlg.onclose = () => { if (!dlg.open) dlg.textContent = ''; };   // event close datang belakangan; jangan hapus dialog yang baru dibuka
// ---------- nama yang ditampilkan ----------
const known = (it) => status(it) !== 'unmatched';          // judul sudah terdaftar: nama file disembunyikan
const epLabel = (it, e) => (new Set(it.episodes.map((x) => x.season)).size > 1 ? 'S' + e.season + ' · ' : '') + word().Part + ' ' + e.n;
const count = (it) => it.episodes ? it.episodes.length + ' ' + word().part : '';
const facts = (it) => [status(it) === 'matched' ? data(it).year : LABEL[status(it)], cat() === 'games' ? it.console : '',
  it.season > 1 && !it.pack && cat() === 'series' ? 'Season ' + it.season : '', count(it)].filter(Boolean);
function caption(it) {
  const s = el('small'), r = status(it) === 'matched' && data(it).rating, text = facts(it).join(' · ');
  if (r) s.append(el('i', '', '★ ' + r), text ? ' · ' : '');
  s.append(text); return s;
}
const isVideo = () => view === 'movies' || view === 'series';
function card(it) {
  const c = btn('', () => openDetail(it.id), 'lb-card' + (sel === it.id ? ' sel' : '')), d = data(it);
  c.dataset.id = it.id;
  c.append(poster(it), el('b', '', title(it)), caption(it));
  return c;
}
// perbarui satu judul setelah infonya ketemu, tanpa menggambar ulang semuanya
function refresh(it) {
  for (const c of lib.querySelectorAll('.lb-card[data-id]')) if (c.dataset.id === String(it.id)) c.replaceWith(card(it));
  if (sel === it.id && side.classList.contains('show')) drawer();
}
// kartu ditambah sedikit demi sedikit saat digulir
function paged(list, make, size = 36, grid = el('div', 'lb-grid')) {
  const w = el('div'), more = btn('Muat lebih banyak', () => add(), 'btn lb-more');
  let n = 0;
  const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) add(); }, { root: lib, rootMargin: '600px' });
  const add = () => {
    grid.append(...list.slice(n, n + size).map(make)); n += size;
    seen.unobserve(more);
    if (n >= list.length) more.remove(); else requestAnimationFrame(() => seen.observe(more));
  };
  w.append(grid); if (list.length > size) w.append(more); add(); return w;
}
function row(name, list, all, make = card) {
  const w = el('section', 'lb-row'), head = el('div', 'lb-rh'), strip = el('div', 'lb-strip');
  head.append(el('h2', '', name));
  if (all && list.length > 6) head.append(btn('Lihat semua (' + list.length + ') ›', all, ''));
  strip.append(...list.slice(0, 20).map(make));
  const go = (dir) => strip.scrollBy({ left: dir * strip.clientWidth * .85, behavior: 'smooth' });
  const l = btn('‹', () => go(-1), 'lb-arrow l'), r = btn('›', () => go(1), 'lb-arrow r');
  l.title = 'Geser ke kiri'; r.title = 'Geser ke kanan';
  w.append(head, strip); if (list.length > 6) w.append(l, r);
  return w;
}

// ---------- filter kategori dan tahun: menu turun, 10 per kolom ----------
function dropdown(label, options, value, pick) {
  const w = el('div', 'lb-drop'), menu = el('div', 'lb-menu'), top = btn(value || label, () => {
    const show = menu.hidden; lib.querySelectorAll('.lb-menu').forEach((m) => { m.hidden = true; }); menu.hidden = !show;
  }, 'lb-dbtn' + (value ? ' on' : ''));
  top.append(icon('chevron', 14)); menu.hidden = true;
  menu.style.gridTemplateRows = 'repeat(' + Math.min(10, options.length + 1) + ', auto)';
  for (const o of ['', ...options]) menu.append(btn(o || 'Semua ' + label.toLowerCase(), () => pick(o), o === value ? 'on' : ''));
  w.append(top, menu); return w;
}

// ---------- banner yang bergeser sendiri ----------
function slide(it) {
  const h = el('div', 'lb-slide'), bg = el('div', 'lb-bg'), box = el('div', 'lb-text'), d = data(it), side_ = el('div', 'lb-side'), acts = el('div', 'lb-acts');
  if (d.backdrop) bg.style.backgroundImage = css_url(d.backdrop);
  else if (d.poster) { bg.style.backgroundImage = css_url(d.poster, d.poster2); bg.classList.add('blur'); }
  h.append(bg);
  if (!d.backdrop && d.poster) { const art = poster(it, 'lb-art'); h.append(art); }
  side_.append(poster(it));
  box.append(el('span', 'lb-badge', [view === 'games' ? 'Game' : view === 'series' ? 'Series' : 'Film', 'terbaru', d.year].filter(Boolean).join(' ')), el('h1', '', title(it)),
    el('div', 'lb-meta', [d.rating ? '★ ' + d.rating : '', d.year, view === 'games' ? it.console : '', (d.genres || []).join(', '), count(it)].filter(Boolean).join('  •  ')),
    el('p', '', d.overview || ''));
  if (view !== 'games') acts.append(btn('Play', () => playItem(it), 'btn primary', 'play'));
  else if (!it.episodes) acts.append(dl(it, 'btn primary', 'Download'));
  else acts.append(btn('Download', () => openDetail(it.id), 'btn primary', 'down'));
  acts.append(btn('Detail', () => openDetail(it.id), 'btn', 'info'));
  box.append(acts); h.append(side_, box);
  return h;
}
function carousel(list) {
  const newest = list.filter((i) => status(i) === 'matched' && data(i).poster).sort((a, b) => (Number(data(b).year) || 0) - (Number(data(a).year) || 0)).slice(0, 6);
  if (!newest.length) newest.push(...list.slice(0, 1));
  const w = el('div', 'lb-hero'), stage = el('div', 'lb-stage'), dots = el('div', 'lb-dots');
  let at = Math.max(0, newest.findIndex((i) => i.id === slideId));
  const show = (n) => {
    at = (n + newest.length) % newest.length; slideId = newest[at].id;
    stage.textContent = ''; stage.append(slide(newest[at]));
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
  };
  newest.forEach((it, i) => { const d = btn('', () => show(i), ''); d.title = title(it); dots.append(d); });
  w.append(stage);
  if (newest.length > 1) {
    const l = btn('‹', () => show(at - 1), 'lb-arrow l'), r = btn('›', () => show(at + 1), 'lb-arrow r');
    l.title = 'Sebelumnya'; r.title = 'Berikutnya'; w.append(l, r, dots);
    timer = setInterval(() => { if (!document.hidden && !w.matches(':hover') && !side.classList.contains('show') && !dlg.open && !player.open && lib.scrollTop < 300) show(at + 1); }, 6000);
  }
  show(at); return w;
}

// ---------- yang akan datang ----------
function soonCard(u) {
  const c = btn('', () => openSoon(u), 'lb-card'), p = el('div', 'lb-pos'), im = el('img');
  im.loading = 'lazy'; im.alt = ''; picture(im, u.poster, () => { im.remove(); p.append(icon(cat(), 38)); });
  p.append(im, el('span', 'lb-soon', u.year || 'Segera')); c.append(p, el('b', '', u.title), el('small', '', u.tag || 'Akan datang'));
  return c;
}
function soonRow() {
  const at = view, box = el('div'), put = () => { box.textContent = ''; const list = soon[at] || []; if (list.length) box.append(row('Upcoming', list, null, soonCard)); };
  if (soon[at]) put();
  else { soon[at] = []; call('/api/lib/upcoming?c=' + at).then((r) => { soon[at] = r.items; if (view === at) { for (const b of lib.querySelectorAll('[data-soon]')) { b.textContent = ''; if (r.items.length) b.append(row('Upcoming', r.items, null, soonCard)); } } }).catch(() => { delete soon[at]; }); }
  box.dataset.soon = '1'; return box;
}

// ---------- panel detail dari kanan ----------
function panel(cover, fill) {
  side.textContent = '';
  const head = el('div', 'lb-cover'), body = el('div', 'lb-sbody');
  if (cover) head.style.backgroundImage = css_url(...cover);
  const x = btn('', closeDetail, 'ib lb-x', 'close'); x.title = 'Tutup';
  head.append(x); fill(body); side.append(head, body);
  veil.classList.add('show'); side.classList.add('show'); side.inert = false;
}
function closeDetail() { sel = null; side.classList.remove('show'); veil.classList.remove('show'); side.inert = true; lib.querySelectorAll('.lb-card.sel').forEach((c) => c.classList.remove('sel')); }
function openDetail(id) {
  if (sel !== id) chosenEp = null;
  sel = id; drawer();
  for (const c of lib.querySelectorAll('.lb-card[data-id]')) c.classList.toggle('sel', c.dataset.id === String(id));
}
function drawer() {
  const it = items.find((i) => i.id === sel);
  if (!it) return closeDetail();
  const d = data(it), scroll = side.scrollTop, again = side.classList.contains('show') && side.dataset.id === String(it.id);
  side.dataset.id = it.id;
  panel(d.backdrop ? [d.backdrop] : d.poster ? [d.poster, d.poster2] : null, (b) => {
    const top = el('div', 'lb-dtop'), info = el('div'), acts = el('div', 'lb-acts');
    info.append(el('span', 'lb-st ' + status(it), LABEL[status(it)]), el('h2', '', title(it)),
      el('div', 'lb-meta', [d.rating ? '★ ' + d.rating : '', d.year, cat() === 'games' ? it.console : it.kind || '', d.runtime ? d.runtime + ' menit' : '', it.season > 1 && !it.pack ? 'Season ' + it.season : '', count(it), gb(it.size)].filter(Boolean).join('  •  ')));
    top.append(poster(it), info);
    const e = it.episodes && (it.episodes.find((x) => x.id === chosenEp) || it.episodes[0]);
    if (e && view !== 'games') acts.append(btn('Play ' + epLabel(it, e).toLowerCase(), () => playItem(it, e), 'btn primary', 'play'), dlv(it, e, 'btn', 'Download'));
    else if (e) acts.append(dlv(it, e, 'btn primary', 'Download ' + epLabel(it, e).toLowerCase()), btn('Download semua', () => downloadAll(it), 'btn', 'down'));
    else {
      if (view !== 'games') acts.append(btn('Play', () => playItem(it), 'btn primary', 'play'));
      acts.append(dlv(it, null, 'btn' + (view === 'games' ? ' primary' : ''), 'Download'));
    }
    acts.append(btn(status(it) === 'review' ? 'Pilih judul' : 'Ubah info', () => edit(it), 'btn', 'edit'));
    b.append(top, acts);
    const q = (e || it).variants;
    if (q && q.length > 1) b.append(el('div', 'lb-meta lb-gap', 'Kualitas tersedia: ' + q.map((v) => v.label + ' (' + gb(v.size) + ')').join(' · ')));
    if ((d.genres || []).length) { const g = el('div', 'lb-tags'); for (const x of d.genres) g.append(el('span', '', x)); b.append(g); }
    b.append(el('p', 'lb-desc', d.overview || 'Belum ada deskripsi.'));
    if (status(it) !== 'matched' && it.meta && it.meta.why) b.append(el('div', 'lb-meta', it.meta.why));
    for (const [k, v] of Object.entries(d.info || {})) if (v) b.append(el('div', 'lb-meta', k + ': ' + v));
    if (it.episodes) {
      const list = el('div', 'lb-list');
      for (const x of it.episodes) {
        const r = partRow(it, x, []), item = btn('', () => { chosenEp = x.id; drawer(); }, 'lb-ep' + (x.id === e.id ? ' on' : ''));
        item.append(...r.childNodes); list.append(item);
      }
      b.append(el('h3', 'lb-h', 'Daftar ' + word().part), list);
    }
  });
  side.scrollTop = again ? scroll : 0;
}
function openSoon(u) {
  sel = null; delete side.dataset.id;
  panel([u.poster], (b) => {
    const a = el('a', 'btn', 'Baca di ' + (u.source || 'Wikipedia')); a.href = u.url; a.target = '_blank'; a.rel = 'noreferrer';
    const acts = el('div', 'lb-acts'); acts.append(a);
    b.append(el('span', 'lb-badge', ['Upcoming', u.tag, u.year].filter(Boolean).join(' ')), el('h2', '', u.title), el('p', 'lb-desc', u.overview), acts);
  });
  side.scrollTop = 0;
}

// ---------- unduhan ----------
const nameFor = (it, e) => !known(it) || cat() === 'games' ? '' : title(it) + (e ? ' - ' + epLabel(it, e) : '');
function dlv(it, e, cls, label) { const a = dl(e || it, cls, label); a.href = file(e || it, nameFor(it, e)); return a; }
const gb = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : (n / 1048576).toFixed(0) + ' MB';
function downloadAll(it) {
  it.episodes.map((e) => [file(e), e.name]).forEach(([url, name], n) => setTimeout(() => { const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); }, n * 700));
  say('Memulai ' + it.episodes.length + ' unduhan...');
}
function partRow(it, e, extra) {
  const r = el('div', 'lb-ep'), name = el('span');
  name.append(el('b', '', epLabel(it, e)), el('small', '', gb(e.size) + (known(it) ? '' : ' · ' + e.name)));
  r.append(name, ...extra); return r;
}

// ---------- pemutar video ----------
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const clock = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
let stop = () => {};
player.onclose = () => stop();
function playItem(it, e) {
  stop();
  const x = e || (it.episodes ? it.episodes[0] : it), list = x.variants && x.variants.length > 1 ? x.variants : [{ id: x.id, label: '', size: x.size }];
  const want = store('lbq'), key = 'lbpos:' + (x.key || x.name + ':' + x.size), next = it.episodes && it.episodes[it.episodes.indexOf(x) + 1];
  let now = want === 'min' ? list[list.length - 1] : list.find((v) => v.label === want) || list[0], stalls = 0, hide, saved = Number(store(key)) || 0;
  player.textContent = '';
  const box = el('div', 'lp'), v = el('video'), top = el('div', 'lp-top'), mid = el('div', 'lp-mid'), bottom = el('div', 'lp-bottom'), seek = el('input'), vol = el('input'), time = el('span', 'lp-time'), tip = el('div', 'lp-tip');
  const name = el('div'); name.append(el('b', '', title(it)), el('small', '', it.episodes ? epLabel(it, x) : data(it).year || ''));
  const toggle = () => { v.paused ? v.play().catch(() => {}) : v.pause(); };
  const jump = (s) => { v.currentTime = Math.max(0, Math.min((v.duration || 0), v.currentTime + s)); };
  const full = () => { document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen().catch(() => {}); };
  const playBtn = btn('', toggle, 'lp-b', 'pause'), big = btn('', toggle, 'lp-big', 'play');
  const mute = btn('', () => { v.muted = !v.muted; }, 'lp-b', 'volume');
  const back = btn('', () => jump(-10), 'lp-b', 'back10'), fwd = btn('', () => jump(10), 'lp-b', 'fwd10');
  back.title = 'Mundur 10 detik'; fwd.title = 'Maju 10 detik'; playBtn.title = 'Putar / jeda'; mute.title = 'Bisukan';
  seek.type = vol.type = 'range'; seek.className = 'lp-seek'; vol.className = 'lp-vol'; seek.min = 0; seek.max = 1000; seek.value = 0; vol.min = 0; vol.max = 1; vol.step = .05; vol.value = store('lbvol') ?? 1;
  seek.oninput = () => { if (v.duration) v.currentTime = seek.value / 1000 * v.duration; };
  vol.oninput = () => { v.volume = vol.value; v.muted = false; store('lbvol', vol.value); };
  const speed = el('select'); for (const s of [.75, 1, 1.25, 1.5, 2]) speed.add(new Option(s + 'x', s)); speed.value = 1; speed.title = 'Kecepatan';
  speed.onchange = () => { v.playbackRate = Number(speed.value); };
  const load = (at) => {
    v.src = file(now); v.volume = vol.value;
    v.onloadedmetadata = () => { if (at > 5 && at < v.duration - 15) v.currentTime = at; v.playbackRate = Number(speed.value); v.play().catch(() => {}); };
  };
  let quality;
  if (list.length > 1) {
    quality = el('select'); quality.title = 'Kualitas';
    list.forEach((q, i) => quality.add(new Option(q.label + ' · ' + gb(q.size), i))); quality.value = list.indexOf(now);
    quality.onchange = () => { const at = v.currentTime; now = list[quality.value]; store('lbq', now === list[0] ? 'max' : now.label); tip.textContent = ''; stalls = 0; load(at); };
  }
  const right = el('div', 'lp-right'); right.append(...(quality ? [quality] : []), speed);
  if (next) { const n = btn(word().Part + ' berikutnya', () => playItem(it, next), 'lp-next', 'skip'); right.append(n); v.onended = () => playItem(it, next); }
  const fs = btn('', full, 'lp-b', 'full'); fs.title = 'Layar penuh'; right.append(fs);
  const left = el('div', 'lp-left'); left.append(playBtn, back, fwd, mute, vol, time);
  const line = el('div', 'lp-line'); line.append(left, right);
  bottom.append(seek, line); const close = btn('', () => player.close(), 'lp-b', 'arrow'); close.title = 'Kembali'; top.append(close, name);
  mid.append(el('div', 'lp-spin'), big);
  const wake = () => { box.classList.remove('idle'); clearTimeout(hide); hide = setTimeout(() => { if (!v.paused && !box.querySelector('select:focus')) box.classList.add('idle'); }, 2800); };
  const paint = () => {
    const d = v.duration || 0, p = d ? v.currentTime / d * 100 : 0, b = d && v.buffered.length ? v.buffered.end(v.buffered.length - 1) / d * 100 : 0;
    seek.value = p * 10; seek.style.background = 'linear-gradient(90deg,var(--tint) ' + p + '%,#ffffff55 ' + p + '%,#ffffff55 ' + Math.max(p, b) + '%,#ffffff22 ' + Math.max(p, b) + '%)';
    time.textContent = clock(v.currentTime) + ' / ' + clock(d);
  };
  v.onprogress = paint; v.onseeked = paint; v.ondurationchange = paint;
  v.ontimeupdate = () => { paint(); if (v.currentTime > 5) store(key, v.duration - v.currentTime < 60 ? 0 : Math.floor(v.currentTime)); };
  v.onplay = () => { playBtn.textContent = ''; playBtn.append(icon('pause')); box.classList.remove('paused'); wake(); };
  v.onpause = () => { playBtn.textContent = ''; playBtn.append(icon('play')); box.classList.add('paused'); box.classList.remove('idle'); };
  v.onvolumechange = () => { mute.textContent = ''; mute.append(icon(v.muted || !v.volume ? 'mute' : 'volume')); };
  v.onplaying = () => box.classList.remove('wait');
  v.onwaiting = () => {
    box.classList.add('wait');
    const low = list[list.indexOf(now) + 1];
    if (++stalls === 3 && low) { tip.textContent = ''; tip.append(el('span', '', 'Internet lambat?'), btn('Pindah ke ' + low.label, () => { quality.value = list.indexOf(low); quality.onchange(); }, 'btn primary')); }
  };
  v.onerror = () => {
    if (!v.getAttribute('src')) return;
    box.classList.remove('wait'); tip.textContent = ''; const a = dlv(it, e || (it.episodes ? x : null), 'btn primary', 'Download'); a.href = file(now, nameFor(it, it.episodes ? x : null));
    tip.append(el('span', '', 'Format video ini tidak bisa diputar di sini.'), a);
  };
  v.onclick = toggle; v.ondblclick = full; box.onmousemove = wake; box.onclick = wake;
  player.onkeydown = (k) => {
    if (k.target.tagName === 'SELECT' || k.target.type === 'range') return;
    const act = { ' ': toggle, k: toggle, ArrowLeft: () => jump(-10), ArrowRight: () => jump(10), f: full, m: () => { v.muted = !v.muted; } }[k.key];
    if (act) { k.preventDefault(); act(); wake(); }
  };
  stop = () => { clearTimeout(hide); v.onerror = v.onpause = v.onwaiting = v.ontimeupdate = null; v.pause(); v.removeAttribute('src'); v.load(); if (document.fullscreenElement) document.exitFullscreen(); stop = () => {}; };
  box.classList.add('wait'); box.append(v, mid, top, tip, bottom); player.append(box);
  if (!player.open) player.showModal();
  player.focus(); load(saved); wake(); paint();
}
function edit(it) {
  const q = el('input'), t = el('input'), o = el('textarea'), f = el('input'), u = el('input'), wait = el('div', 'lb-wait');
  u.placeholder = 'https://... (klik kanan gambar, salin alamat gambar)';
  const k = el('select');
  for (const v of ['', 'PC', 'Android', 'PSP', 'PS Vita', 'PS1', 'PS2', 'PS3', 'PS4', 'PS5', 'Switch', 'Wii', 'Wii U', 'GameCube', '3DS', 'NDS', 'GBA', 'Xbox', 'Xbox 360']) { const o2 = el('option', '', v || 'Otomatis dari nama file'); o2.value = v; k.append(o2); }
  k.value = data(it).console || '';
  const z = el('select');
  for (const v of ['', 'Anime', 'Drama Korea', 'Series lain']) { const o3 = el('option', '', v || 'Otomatis'); o3.value = v; z.append(o3); }
  z.value = data(it).kind || '';
  q.value = data(it).title || it.name; t.value = title(it); o.value = data(it).overview || ''; f.type = 'file'; f.accept = 'image/*'; wait.hidden = true;
  const busy = async (text, url, body) => {
    wait.hidden = false; wait.style.display = 'flex'; wait.textContent = ''; wait.append(el('div', 'lb-spin'), el('span', '', text));
    dlg.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { await call(url, { c: cat(), id: it.id, ...body }); dlg.close(); await load(false); }
    catch (e) { wait.textContent = e.message; dlg.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  };
  const save = btn('Simpan', async () => {
    const d = data(it); let img = d.poster && d.poster.startsWith('data:') ? d.poster : '';
    const link = u.value.trim();
    if (link && !/^https?:\/\//i.test(link)) { wait.style.display = 'flex'; wait.textContent = 'Link gambar harus diawali https://'; return; }
    if (f.files[0]) img = await shrinkImage(f.files[0]); else if (link) img = link;
    busy('Menyimpan...', '/api/lib/manual', { title: t.value, overview: o.value, poster: img, ...(cat() === 'games' ? { console: k.value } : {}), ...(cat() === 'series' ? { kind: z.value } : {}) });
  }, 'btn primary');
  modal(status(it) === 'review' ? 'Pilih judul yang benar' : 'Ubah info', (b) => {
    if (status(it) === 'review') it.meta.candidates.forEach((c, n) => {
      const row = btn(c.title + (c.year ? ' (' + c.year + ')' : ''), () => busy('Mengambil data...', '/api/lib/pick', { n }), 'lb-cand');
      if (c.poster) { const im = el('img'); im.src = c.poster; im.alt = ''; row.prepend(im); }
      b.append(row);
    });
    const line = el('div', 'lb-line'); line.append(q, btn('Cari', () => busy('Mencari data dan gambar...', '/api/lib/match', { query: q.value }), 'btn primary'));
    b.append(el('label', '', 'Cari ulang otomatis (ketik judul, atau tempel link halaman Wikipedia)'), line, wait, el('label', '', 'Atau isi sendiri: judul'), t, el('label', '', 'Deskripsi'), o, el('label', '', 'Ganti gambar poster (opsional)'), f, el('label', '', 'Atau tempel link gambar'), u);
    if (cat() === 'games') b.append(el('label', '', 'Console'), k);
    if (cat() === 'series') b.append(el('label', '', 'Jenis (anime, drama Korea, atau lainnya)'), z);
  }, [save]);
}
async function shrinkImage(blob) {
  const b = await createImageBitmap(blob), c = el('canvas'); c.width = 400; c.height = Math.round(400 * b.height / b.width);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8);
}
function waiting(box, text) {
  box.style.display = 'flex'; box.textContent = ''; box.append(el('div', 'lb-spin'), el('span', '', text));
  dlg.querySelectorAll('button').forEach((b) => { b.disabled = true; });
}
function failed(box, e) { box.style.display = 'flex'; box.textContent = e.message; dlg.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
// form-nya sama seperti "Ubah info": cari otomatis, atau isi sendiri
function addPack() {
  const c = cat(), q = el('input'), t = el('input'), o = el('textarea'), f = el('input'), wait = el('div', 'lb-wait');
  f.type = 'file'; f.accept = 'image/*'; wait.style.display = 'none';
  q.placeholder = c === 'games' ? 'Nama game' : 'Nama film / serial';
  const create = async (name, auto) => {
    if (!name) return failed(wait, new Error('Isi judulnya dulu.'));
    waiting(wait, auto ? 'Mencari data dan gambar...' : 'Menyimpan...');
    let id;
    try {
      const img = !auto && f.files[0] ? await shrinkImage(f.files[0]) : '', desc = auto ? '' : o.value;
      ({ id } = await call('/api/lib/pack/new', { c, title: name }));
      // pack sudah jadi; bila pencarian info gagal, info bisa diisi belakangan lewat "Ubah info"
      try {
        if (img || desc) await call('/api/lib/manual', { c, id, title: name, overview: desc, poster: img });
        else await call('/api/lib/match', { c, id, query: auto ? name : '' });
      } catch (e) { say(e.message); }
    } catch (e) { return failed(wait, e); }
    dlg.close(); open = id; await load(false);
    const it = items.find((i) => i.id === id);
    if (it) status(it) === 'review' ? edit(it) : picker(it);
  };
  modal('Tambahkan ' + WORD[c].pack, (b) => {
    const line = el('div', 'lb-line'); line.append(q, btn('Cari', () => create(q.value.trim(), true), 'btn primary'));
    q.onkeydown = (e) => { if (e.key === 'Enter') create(q.value.trim(), true); };
    b.append(el('label', '', 'Cari otomatis'), line, wait, el('label', '', 'Atau isi sendiri: judul'), t, el('label', '', 'Deskripsi'), o, el('label', '', 'Gambar poster (opsional)'), f);
  }, [btn('Simpan', () => create(t.value.trim() || q.value.trim(), false), 'btn primary')]);
}
// pilih banyak file sekaligus; yang dicentang pindah ke pack, yang dilepas kembali ke tampilan utama
async function picker(it) {
  const c = cat(), w = WORD[c], head = 'Tambah ' + w.part + ' · ' + title(it);
  modal(head, (b) => b.append(el('div', 'lb-wait', 'Memuat daftar file...')));
  let all;
  try { all = (await call('/api/lib/files?c=' + c)).files; }
  catch (e) { return modal(head, (b) => b.append(el('div', 'lb-wait', e.message))); }
  if (!dlg.open) return;
  const chosen = new Set(all.filter((x) => x.pack === it.id).map((x) => x.key));
  all.sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
  const groups = [...new Set(all.map((x) => x.group))], mineIn = (g) => all.filter((x) => x.group === g && chosen.has(x.key)).length;
  let group = groups.reduce((best, g) => mineIn(g) > mineIn(best) ? g : best, groups[0]);
  const bar = el('div', 'lb-groups');
  const q = el('input'), list = el('div', 'lb-list'), count = el('span', 'lb-count'), wait = el('div', 'lb-wait'); wait.style.display = 'none';
  q.placeholder = 'Cari judul file...';
  const shown = () => { const words = q.value.toLowerCase().split(/\s+/).filter(Boolean); return all.filter((x) => x.group === group && words.every((k) => (x.title + ' ' + x.name).toLowerCase().replace(/[._]/g, ' ').includes(k) || x.name.toLowerCase().includes(k))); };
  const tabsOf = () => {
    bar.textContent = '';
    for (const g of groups) bar.append(btn(g + (mineIn(g) ? ' · ' + mineIn(g) + ' ✓' : ''), () => { group = g; limit = 100; draw(); }, 'chip' + (g === group ? ' on' : '')));
  };
  const tally = () => { tabsOf(); count.textContent = chosen.size + ' dipilih'; const l = shown(); every.textContent = l.length && l.every((x) => chosen.has(x.key)) ? 'Lepas semua' : 'Pilih semua'; };
  let limit = 100;
  const draw = () => {
    list.textContent = '';
    const found = shown();
    for (const x of found.slice(0, limit)) {
      const row = el('label', 'lb-pick'), box = el('input'), text = el('span'), info = el('small', '', gb(x.size) + ' · ' + x.date);
      box.type = 'checkbox'; box.checked = chosen.has(x.key);
      box.onchange = () => { box.checked ? chosen.add(x.key) : chosen.delete(x.key); tally(); };
      if (x.pack && x.pack !== it.id) info.append(' · ', el('i', '', 'sekarang di ' + x.packTitle + ' (dipindah bila dicentang)'));
      text.append(el('b', '', x.title || x.name), info); row.append(box, text); list.append(row);
    }
    if (found.length > limit) list.append(btn('Muat lagi (' + (found.length - limit) + ' file)', () => { limit += 100; draw(); }, 'btn lb-more'));
    if (!list.children.length) list.append(el('p', 'lb-meta', all.length ? 'Tidak ada file yang cocok.' : 'Belum ada file di tempat forward.'));
    tally();
  };
  const every = btn('Pilih semua', () => { const l = shown(), off = l.every((x) => chosen.has(x.key)); l.forEach((x) => off ? chosen.delete(x.key) : chosen.add(x.key)); draw(); });
  q.oninput = (e) => { e.stopPropagation(); limit = 100; draw(); };
  const save = btn('Simpan', async () => {
    waiting(wait, 'Menyimpan...');
    try { await call('/api/lib/pack/members', { c, id: it.id, keys: [...chosen] }); } catch (e) { return failed(wait, e); }
    dlg.close(); await load(false);
  }, 'btn primary');
  modal(head, (b) => { const tools = el('div', 'lb-tools'); tools.append(q, every); b.append(bar, tools, wait, list); draw(); }, [save]);
  dlg.querySelector('.lb-df').prepend(count);
}
// series otomatis dijadikan series yang bisa diatur, saat pertama kali diubah
async function ensure(it) {
  if (it.pack) return it;
  const { id } = await call('/api/lib/pack/adopt', { c: cat(), id: it.id });
  open = id; await load(false);
  return items.find((i) => i.id === id);
}
const act = (it, fn) => async () => { try { const p = await ensure(it); if (p) await fn(p); } catch (e) { say(e.message); } };
function arrange(it) {
  const c = cat(), w = WORD[c], rows = it.episodes.map((e) => ({ key: e.key, name: e.name, n: e.n })), list = el('div', 'lb-list'), wait = el('div', 'lb-wait');
  wait.style.display = 'none';
  const draw = () => {
    list.textContent = '';
    rows.forEach((r, i) => {
      const row = el('div', 'lb-num'), num = el('input'), up = btn('▲', () => move(i, -1), 'ib'), down = btn('▼', () => move(i, 1), 'ib');
      num.type = 'number'; num.min = 0; num.value = r.n; num.oninput = () => { r.n = num.value === '' ? '' : Number(num.value); };
      up.disabled = !i; down.disabled = i === rows.length - 1; up.title = 'Naikkan'; down.title = 'Turunkan';
      row.append(num, el('span', '', r.name), up, down); list.append(row);
    });
  };
  // tukar posisi, nomornya tetap di tempat
  const move = (i, step) => { const a = rows[i], b = rows[i + step], n = a.n; a.n = b.n; b.n = n; rows[i] = b; rows[i + step] = a; draw(); };
  const renumber = btn('Nomori ulang 1, 2, 3...', () => { rows.forEach((r, i) => { r.n = i + 1; }); draw(); });
  const save = btn('Simpan', async () => {
    const bad = rows.some((r) => !Number.isInteger(r.n) || r.n < 0) || new Set(rows.map((r) => r.n)).size !== rows.length;
    if (bad) return failed(wait, new Error('Tiap ' + w.part + ' harus punya nomor yang berbeda.'));
    waiting(wait, 'Menyimpan...');
    try { await call('/api/lib/pack/order', { c, id: it.id, numbers: Object.fromEntries(rows.map((r) => [r.key, r.n])) }); } catch (e) { return failed(wait, e); }
    dlg.close(); await load(false);
  }, 'btn primary');
  modal('Atur ' + w.part + ' · ' + title(it), (b) => { const tools = el('div', 'lb-acts'); tools.append(renumber); b.append(el('p', 'lb-meta', 'Ketik nomornya, atau geser urutan dengan panah.'), tools, wait, list); draw(); }, [save]);
}
function removePack(it) {
  const c = cat(), wait = el('div', 'lb-wait'); wait.style.display = 'none';
  modal((it.adopted ? 'Kembalikan ke otomatis' : 'Hapus ' + WORD[c].pack) + '?', (b) => b.append(el('p', '', '"' + title(it) + (it.adopted ? '" kembali dikelompokkan otomatis; nomor yang kamu atur dibuang.' : '" dibubarkan. File-nya tidak dihapus, hanya kembali ke tampilan utama.')), wait), [btn('Lanjut', async () => {
    waiting(wait, 'Menghapus...');
    try { await call('/api/lib/pack/delete', { c, id: it.id }); } catch (e) { return failed(wait, e); }
    dlg.close(); open = null; await load(false);
  }, 'btn danger')]);
}
function packSettings() {
  const w = el('div', 'lb-pad'), it = items.find((i) => i.episodes && i.id === open);
  if (it) {
    const head = el('div', 'lb-head'), box = el('div'), acts = el('div', 'lb-acts'), list = el('div', 'lb-eps');
    acts.append(btn('Tambah ' + word().part, act(it, picker), 'btn primary', 'plus'), btn('Atur ' + word().part, act(it, arrange), 'btn', 'edit'), btn(status(it) === 'review' ? 'Pilih judul' : 'Ubah info', () => edit(it), 'btn'));
    if (it.pack) acts.append(btn(it.adopted ? 'Kembalikan otomatis' : 'Hapus ' + word().pack, () => removePack(it)));
    box.append(el('h2', '', title(it)), el('div', 'lb-meta', it.episodes.length + ' ' + word().part + (it.size ? '  •  ' + gb(it.size) : '')), acts);
    head.append(poster(it), box);
    for (const e of it.episodes) {
      const out = btn('', async () => {
        out.disabled = true;
        try {
          const p = await ensure(it), all = (await call('/api/lib/files?c=' + cat())).files;
          await call('/api/lib/pack/members', { c: cat(), id: p.id, keys: all.filter((x) => x.pack === p.id && x.key !== e.key).map((x) => x.key) });
          await load(false);
        } catch (x) { say(x.message); out.disabled = false; }
      }, 'ib', 'close');
      out.title = 'Keluarkan dari ' + word().pack; list.append(partRow(it, e, [out]));
    }
    w.append(btn('← Semua ' + word().pack, () => { open = null; render(); }, 'lb-back'), head, list);
    if (!it.episodes.length) w.append(el('p', 'lb-meta', 'Masih kosong. Klik "Tambah ' + word().part + '", centang file-nya, lalu Simpan. ' + word().pack + ' kosong belum tampil di halaman utama.'));
    return w;
  }
  const grid = el('div', 'lb-grid'), add = btn('', addPack, 'lb-card'), tile = el('div', 'lb-new');
  tile.append(icon('plus', 34), el('span', '', 'Tambahkan ' + word().pack)); add.append(tile); grid.append(add);
  const make = (p) => { const c = card(p); c.onclick = () => { open = p.id; render(); lib.scrollTop = 0; }; return c; };
  w.append(el('h2', 'lb-h', word().pack), el('p', 'lb-meta', cat() === 'games' ? 'Part dengan nama sama digabung otomatis. Klik pack untuk mengatur nomor atau isinya, atau buat sendiri.' : 'Episode dengan judul sama digabung otomatis. Klik series untuk mengatur nomor atau isinya, atau buat sendiri.'), paged(items.filter((i) => i.episodes), make, 36, grid));
  grid.style.marginTop = '18px';
  return w;
}
function subtabs() {
  const w = el('div', 'lb-pad'), n = el('div', 'lb-sub');
  for (const [v, l] of [['umum', 'Umum'], ['series', 'Series'], ['games', 'Game Pack']]) n.append(btn(l, () => { if (settab === v) return; settab = v; open = null; items = []; load(); }, v === settab ? 'on' : ''));
  w.append(n); return w;
}
function settings() {
  const f = el('div', 'lb-pad lb-db lb-sets'), boxes = {}, grid = el('div', 'lb-cols');
  const all = [{ id: 'same', name: 'Tempat yang sama dengan TicDrive' }, ...cfg.chats];
  f.append(el('h2', 'lb-h', 'Sumber file'), el('p', 'lb-meta', 'Centang satu atau beberapa grup; isinya digabung. Movies dan Series hanya memuat video, Games hanya arsip dan installer.'), grid);
  for (const c of ['movies', 'series', 'games']) {
    const col = el('div', 'lb-col'), q = el('input'), list = el('div', 'lb-list'), head = el('h3'), count = el('small');
    const on = new Set(picked(c).map((g) => String(g.id))); boxes[c] = on; q.placeholder = 'Cari grup...';
    const rows = [...picked(c).filter((g) => !all.some((a) => String(a.id) === String(g.id))), ...all, { id: 'new', name: '+ Buat grup baru (Tic ' + NAME[c] + ')' }];
    const tally = () => { count.textContent = on.size + ' dipilih'; };
    for (const g of rows) {
      const row = el('label', 'lb-pick'), box = el('input'); box.type = 'checkbox'; box.checked = on.has(String(g.id));
      box.onchange = () => { box.checked ? on.add(String(g.id)) : on.delete(String(g.id)); tally(); };
      row.append(box, el('span', '', g.name)); list.append(row);
    }
    q.oninput = () => { for (const r of list.children) r.hidden = !r.textContent.toLowerCase().includes(q.value.toLowerCase()); };
    head.append(icon(c, 18), NAME[c]); tally(); col.append(head, count, q, list); grid.append(col);
  }
  const key = el('input'); key.type = 'password'; key.placeholder = cfg.keys.includes('gemini') ? 'Sudah tersimpan' : 'Belum diisi';
  const api = el('div', 'lb-form'); api.append(el('h2', 'lb-h', 'Google AI (Gemini)'), el('p', 'lb-meta', 'Opsional. Nama file dan caption dikirim ke Google untuk dikenali. Tanpa key, judul dicocokkan lewat Wikipedia.'), key);
  const save = btn('Simpan', async () => {
    const places = {}; for (const c in boxes) places[c] = [...boxes[c]];
    save.disabled = true; save.textContent = 'Menyimpan...';
    try {
      await call('/api/lib/keys', { gemini: key.value }); await call('/api/lib/save', places); cfg = await call('/api/lib');
      for (const k of Object.keys(saved)) delete saved[k];
      location.hash = ['movies', 'series', 'games'].find((c) => picked(c).length) || 'libset'; say('Tersimpan');
    } catch (e) { say(e.message); save.disabled = false; save.textContent = 'Simpan'; }
  }, 'btn primary');
  const acts = el('div', 'lb-acts'); acts.append(save);
  f.append(api, acts);
  return f;
}
const NAV_TOP = [['movies', 'Movies'], ['series', 'Series'], ['games', 'Games'], ['libset', 'Pengaturan']];
const nav = el('nav', 'lb-nav'), swi = el('div', 'lb-switch'), toast = el('div', 'lb-note');
const tabBtn = (label, ic, fn) => { const b = btn('', fn, '', ic); b.append(el('span', '', label)); b.title = label; return b; };
for (const [v, l] of NAV_TOP) { const b = tabBtn(l, v === 'libset' ? 'gear' : v, () => { if (v !== view) location.hash = v; else { closeDetail(); lib.scrollTo({ top: 0, behavior: 'smooth' }); } }); b.dataset.v = v; nav.append(b); }
swi.append(tabBtn('Drive', 'drive', () => { location.hash = lastDrive; }), tabBtn('Library', 'library', () => { if (!document.body.classList.contains('lib')) location.hash = 'movies'; }));
const bell = document.getElementById('bBell'); bell.before(nav, swi); document.body.append(toast);
function chrome() {
  const on = document.body.classList.contains('lib');
  for (const b of nav.children) b.classList.toggle('on', b.dataset.v === view);
  swi.children[0].classList.toggle('on', !on); swi.children[1].classList.toggle('on', on);
  toast.textContent = on ? note : '';
}
function notices() {
  const w = el('div', 'lb-pad');
  for (const t of info.warn) w.append(el('p', 'lb-meta', t));
  return w;
}
function render(loading) {
  if (!document.body.classList.contains('lib')) return;
  clearInterval(timer); lib.textContent = ''; chrome();
  if (view === 'libset') {
    closeDetail();
    if (!cfg) return;
    lib.append(subtabs());
    if (settab === 'umum') lib.append(settings());
    else if (!active(cat())) lib.append(el('p', 'lb-pad', NAME[cat()] + ' belum punya grup. Pilih di tab Umum.'));
    else if (loading) lib.append(el('p', 'lb-pad', 'Memuat...'));
    else lib.append(packSettings());
    return;
  }
  if (loading) { const w = el('div', 'lb-pad'), g = el('div', 'lb-grid'); for (let i = 0; i < 12; i++) g.append(el('div', 'lb-skel')); w.append(el('h2', 'lb-h', 'Memuat...'), g); lib.append(w); return; }
  const shownItems = items.filter((i) => !i.pack || i.episodes.length);   // pack kosong hanya terlihat di Pengaturan
  if (!shownItems.length) { lib.append(notices(), el('p', 'lb-pad', active(view) ? 'Belum ada file. Forward file ke grup yang dipilih.' : 'Belum ada grup. Buka Pengaturan lalu centang grupnya.'), soonRow()); return; }
  const find = document.getElementById('q').value.trim().toLowerCase();
  const count = new Map(); for (const i of shownItems) for (const g of data(i).genres || []) count.set(g, (count.get(g) || 0) + 1);
  const cats = [...count.keys()].sort((a, b) => a.localeCompare(b, 'id'));
  const years = [...new Set(shownItems.map((i) => data(i).year).filter(Boolean))].sort().reverse();
  const unknown = shownItems.some((i) => status(i) !== 'matched');
  const pickCat = (g) => { genre = g; opened = 0; render(); lib.scrollTop = 0; };
  const filter = el('div', 'lb-filter');
  filter.append(dropdown('Kategori', unknown ? [...cats, 'Belum dikenali'] : cats, genre === '*' ? '' : genre, pickCat), dropdown('Tahun', years, year, (y) => { year = y; opened = 0; render(); lib.scrollTop = 0; }));
  if (view === 'games') filter.append(dropdown('Console', [...new Set(shownItems.map((i) => i.console).filter(Boolean))].sort(), cons, (v) => { cons = v; opened = 0; render(); lib.scrollTop = 0; }));
  const KINDS = ['Anime', 'Drama Korea', 'Series lain'].filter((k) => shownItems.some((i) => i.kind === k));
  if (view === 'series') filter.prepend(dropdown('Jenis', KINDS, kind, (v) => { kind = v; opened = 0; render(); lib.scrollTop = 0; }));
  lib.append(filter, notices());
  const inCat = (i, g) => g === '*' ? true : g === 'Anime' || g === 'Drama Korea' ? i.kind === g : g === 'Belum dikenali' ? status(i) !== 'matched' : g === 'Lainnya' ? status(i) === 'matched' && !(data(i).genres || []).length : (data(i).genres || []).includes(g);
  const grid = (name, list) => { const w = el('div', 'lb-pad'); w.append(el('h2', 'lb-h', name + ' (' + list.length + ')'), paged(list, card)); return w; };
  if (find || genre || year || cons || kind) {
    const list = shownItems.filter((i) => (!genre || inCat(i, genre)) && (!year || data(i).year === year) && (!cons || i.console === cons) && (!kind || i.kind === kind) && (!find || (title(i) + ' ' + i.name + ' ' + (i.episodes || []).map((e) => e.name).join(' ')).toLowerCase().includes(find)));
    lib.append(grid([find ? 'Hasil pencarian' : kind, genre === '*' ? 'Semua judul' : genre, year, cons].filter(Boolean).join(' · '), list));
  } else {
    lib.append(carousel(shownItems), soonRow());
    // per kategori, yang isinya terbanyak di atas; setiap judul muncul setidaknya di satu baris
    const rows = [...cats].sort((a, b) => count.get(b) - count.get(a));
    const queued = [...(view === 'series' ? ['Anime', 'Drama Korea'] : []), ...rows, 'Lainnya', 'Belum dikenali'].map((g) => [g, shownItems.filter((i) => inCat(i, g))]).filter(([, l]) => l.length);
    const end = el('div', 'lb-end'), want = Math.max(2, opened);
    let n = 0;
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) grow(n + 2); }, { root: lib, rootMargin: '300px' });
    const grow = (upto) => {
      for (const [g, l] of queued.slice(n, upto)) end.before(row(g, l, () => { if (g === 'Anime' || g === 'Drama Korea') { kind = g; opened = 0; render(); lib.scrollTop = 0; } else pickCat(g); }));
      n = Math.min(upto, queued.length); opened = n; seen.unobserve(end);
      if (n >= queued.length) end.remove(); else requestAnimationFrame(() => seen.observe(end));
    };
    lib.append(end); grow(want);
  }
  if (sel !== null) drawer();
}
async function load(first = true) {
  const at = view, mine = ++run;
  const late = () => mine !== run;
  try {
    if (first) render(true);
    if (!cfg) cfg = await call('/api/lib');
    if (!['movies', 'series', 'games'].some((c) => picked(c).length)) { view = 'libset'; settab = 'umum'; render(); return freshChats(); }
    if (late()) return;
    if (at === 'libset') {
      if (settab === 'umum') { render(); return first && freshChats(); }
      if (!active(cat())) return render();
      if (first) render(true);
    }
    const c = at === 'libset' ? cat() : at;
    const show = (r, force) => {
      saved[c] = r;
      const same = JSON.stringify([items, info.warn]) === JSON.stringify([r.items, r.warn]);
      items = r.items; info = r;
      if (force || !same) { const y = lib.scrollTop; render(); lib.scrollTop = y; }
    };
    let stale = first && at !== 'libset' && saved[at];
    if (stale) { items = stale.items; info = stale; render(); }
    else {
      const r = await call('/api/lib/items?cached=1&c=' + c); if (late()) return;
      show(r, true); stale = r.cached && first;
    }
    if (at !== 'libset') index(c, items);
    if (!stale) return;
    say('Memperbarui daftar...');
    const r = await call('/api/lib/items?c=' + c); if (late()) return;
    show(r);
    if (!working) say('');
    if (at !== 'libset') index(c, items);
  } catch (e) { say(e.message); if (!late() && !items.length) render(); }
}
// daftar grup diambil dari simpanan; yang terbaru menyusul di halaman Pengaturan
async function freshChats() {
  try {
    const r = await call('/api/lib?fresh=1'), changed = JSON.stringify(r.chats) !== JSON.stringify(cfg.chats);
    cfg = r;
    if (changed && view === 'libset' && settab === 'umum') render();
  } catch (e) { say(e.message); }
}

// ---------- pengenalan judul (Gemini) berjalan satu per satu, tidak berhenti saat pindah halaman ----------
let queue = [], working = false;
const tried = new Set();
// yang sudah matched dianggap selesai; yang unmatched dicoba lagi paling cepat sehari kemudian
const needs = (i) => (!i.pack || i.episodes.length) && (!i.meta || (i.meta.status !== 'matched' && Date.now() / 1000 - (i.meta.ts || 0) > 86400));
// judul matched yang belum punya rating/poster dilengkapi diam-diam (tanpa Gemini), setelah yang lain selesai
const bare = (i) => (!i.pack || i.episodes.length) && i.meta && i.meta.status === 'matched' && (data(i).stars !== 1 || (!data(i).poster && data(i).art !== 3));
function index(c, list) {
  const jobs = (test, quiet) => list.filter((i) => test(i) && !tried.has(c + ':' + i.id)).map((i) => ({ c, id: i.id, quiet }));
  queue = [...jobs(needs, false), ...jobs(bare, true), ...queue.filter((j) => j.c !== c)]          // halaman yang sedang dibuka didahulukan
    .sort((a, b) => a.quiet - b.quiet);
  work();
}
async function work() {
  if (working) return;
  working = true;
  let done = 0, errors = 0;
  while (queue.length) {
    const job = queue.shift(), key = job.c + ':' + job.id;
    if (tried.has(key)) continue;
    say(job.quiet ? '' : 'Mencari info ' + (done + 1) + '/' + (done + 1 + queue.filter((j) => !j.quiet).length));
    try {
      const got = await call('/api/lib/match', job);
      tried.add(key); errors = 0; if (!job.quiet) done++;
      for (const it of (saved[job.c] || { items: [] }).items) if (it.id === job.id) { it.meta = got.meta; if (got.kind) it.kind = got.kind; }
      const here = view === job.c && items.find((i) => i.id === job.id);
      if (here) { here.meta = got.meta; if (got.kind) here.kind = got.kind; if (document.body.classList.contains('lib')) refresh(here); }
    } catch (e) {
      if (/429/.test(e.message)) {
        say('Batas Gemini, menunggu 40 detik...'); queue.unshift(job);
        await new Promise((ok) => setTimeout(ok, 40000));
      } else {
        if (!job.quiet) say(e.message);
        tried.add(key);
        if (++errors >= 3) { queue = []; break; }
      }
    }
  }
  working = false;
  if (!errors) say('');
}
function route() {
  const h = location.hash.slice(1), on = ['movies', 'series', 'games', 'libset'].includes(h);
  document.body.classList.toggle('lib', on); run++; note = ''; dlg.open && dlg.close(); player.open && player.close(); closeDetail(); clearInterval(timer);
  if (on) view = h; else lastDrive = location.hash || '#home';
  chrome();
  if (!on) return;
  lib.scrollTop = 0; genre = ''; year = ''; cons = ''; kind = ''; slideId = null; opened = 0; open = null; items = []; info = { dups: [], warn: [] }; load();
}
// kotak pencarian TicDrive menyaring Library selama Library terbuka
document.addEventListener('input', (e) => { if (e.target.id === 'q' && document.body.classList.contains('lib')) { e.stopPropagation(); closeDetail(); clearTimeout(typing); typing = setTimeout(render, 200); } }, true);
// klik di luar menu menutupnya; Esc menutup panel detail
document.addEventListener('click', (e) => { if (!e.target.closest('.lb-drop')) lib.querySelectorAll('.lb-menu').forEach((m) => { m.hidden = true; }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.open && !player.open && side.classList.contains('show')) closeDetail(); });
veil.onclick = closeDetail;
let typing;
addEventListener('hashchange', route);
route();
})();
