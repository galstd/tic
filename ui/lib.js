/* Ikon SVG, color picker, dan editor folder - dipakai bersama oleh semua view */
(function () {
  const P = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    reload: '<path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 4v5h-5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>',
    pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
    pinoff: '<path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/>',
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    /* ikon yang bisa dipilih untuk folder */
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/>',
    book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1 1 0 00.6.6h9.5a1 1 0 001-.8L21 7H6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    cloud: '<path d="M7 18a4 4 0 01-.5-8 6 6 0 0111.5 1.5A3.5 3.5 0 0117.5 18z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
    game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10v5M4.5 12.5h5M16 11h.01M18.5 13.5h.01"/>',
    coffee: '<path d="M4 8h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5z"/><path d="M17 10h2a2 2 0 010 4h-2M8 3v2M12 3v2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
    map: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 21h4"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    sliders: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    pause: '<path d="M9 6v12M15 6v12"/>',
    play: '<path d="M8 5.5v13l11-6.5z"/>',
    folderopen: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    split: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  };
  const FOLDER_ICONS = ['folder', 'star', 'heart', 'bookmark', 'home', 'briefcase', 'code', 'music', 'video', 'image',
    'book', 'globe', 'cart', 'mail', 'cloud', 'bolt', 'flame', 'game', 'coffee', 'user', 'shield', 'chat'];
  const PRESETS = ['#7a4a6e', '#422f3e', '#a14b6b', '#c2410c', '#a16207', '#4d7c0f', '#0f766e', '#1d4ed8', '#6d28d9', '#475569'];

  const icon = (id) => '<svg viewBox="0 0 24 24">' + (P[id] || P.folder) + '</svg>';
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s);
  function textOn(hex) {
    const [r, g, b] = hexToRgb(hex).split(',').map(Number);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#1a1018' : '#ffffff';
  }

  /* color picker: swatch + kode hex (tanpa dialog bawaan OS supaya fokus tidak hilang) */
  function colorPicker(value, onChange) {
    const root = document.createElement('div');
    root.className = 'cp';
    let cur = value;
    const hex = document.createElement('input');
    hex.className = 'in hex'; hex.maxLength = 7; hex.spellcheck = false;
    const sws = PRESETS.map((c) => {
      const b = document.createElement('button');
      b.className = 'sw'; b.style.background = c; b.title = c;
      b.onclick = () => set(c, true);
      root.appendChild(b);
      return b;
    });
    root.appendChild(hex);
    function set(c, fire) {
      cur = c; hex.value = c;
      sws.forEach((b, i) => b.classList.toggle('on', PRESETS[i].toLowerCase() === c.toLowerCase()));
      if (fire) onChange(c);
    }
    hex.addEventListener('input', () => {
      let v = hex.value.trim(); if (v && v[0] !== '#') v = '#' + v;
      if (isHex(v)) { cur = v; sws.forEach((b, i) => b.classList.toggle('on', PRESETS[i].toLowerCase() === v.toLowerCase())); onChange(v); }
    });
    hex.addEventListener('blur', () => { hex.value = cur; });
    set(value, false);
    return { el: root, set: (c) => { if (document.activeElement !== hex) set(c, false); } };
  }

  /* editor folder: nama + ikon + warna */
  function folderEditor(o) {
    const st = {
      name: o.folder ? o.folder.name : '',
      icon: o.folder ? o.folder.icon : 'folder',
      color: o.folder ? o.folder.color : PRESETS[0],
    };
    const root = document.createElement('div');
    root.className = 'editor';
    root.innerHTML = '<div class="ed-title"></div>' +
      '<div class="ed-prev"><span class="chipf"></span><input class="in ed-name" maxlength="40" placeholder="Nama folder"></div>' +
      '<div class="lbl">Ikon</div><div class="ed-icons"></div>' +
      '<div class="lbl">Warna latar folder</div><div class="ed-color"></div>' +
      '<div class="ed-actions"><button class="btn ed-cancel">Batal</button><button class="btn primary ed-save"></button></div>';
    root.querySelector('.ed-title').textContent = o.title || 'Folder baru';
    root.querySelector('.ed-save').textContent = o.saveLabel || 'Simpan';
    const chip = root.querySelector('.chipf'), name = root.querySelector('.ed-name'), grid = root.querySelector('.ed-icons');
    name.value = st.name;

    function paint() {
      chip.style.background = st.color; chip.style.color = textOn(st.color); chip.innerHTML = icon(st.icon);
      grid.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.i === st.icon));
    }
    FOLDER_ICONS.forEach((id) => {
      const b = document.createElement('button');
      b.dataset.i = id; b.innerHTML = icon(id); b.title = id;
      b.onclick = () => { st.icon = id; paint(); };
      grid.appendChild(b);
    });
    const cp = colorPicker(st.color, (c) => { st.color = c; paint(); });
    root.querySelector('.ed-color').appendChild(cp.el);
    paint();

    const save = () => o.onSave({ id: o.folder && o.folder.id, name: name.value.trim() || 'Folder', icon: st.icon, color: st.color });
    root.querySelector('.ed-save').onclick = save;
    root.querySelector('.ed-cancel').onclick = () => o.onCancel();
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') o.onCancel(); });
    setTimeout(() => name.focus(), 30);
    return root;
  }

  window.UI = { icon, FOLDER_ICONS, hexToRgb, textOn, colorPicker, folderEditor, isHex };
})();
