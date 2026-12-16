'use strict';
// Dijalankan electron-builder setelah aplikasi dikemas: membuang berkas yang tidak dibutuhkan browser ini.
const fs = require('fs');
const path = require('path');
const REMOVE = ['LICENSES.chromium.html'];   // teks lisensi (tetap ada di LICENSE bawaan Electron di repo resmi)
exports.default = async (ctx) => {
  let freed = 0;
  for (const name of REMOVE) {
    const p = path.join(ctx.appOutDir, name);
    try { freed += fs.statSync(p).size; fs.rmSync(p); } catch { /* tidak ada */ }
  }
  console.log('afterPack: dibuang ' + (freed / 1048576).toFixed(1) + ' MB');
};
