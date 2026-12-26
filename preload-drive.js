'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('drive', {
    send: (c, v) => { if (['ready', 'setup', 'answer', 'reset', 'install'].includes(c)) ipcRenderer.send('drive:' + c, v); },
    on: (cb) => ipcRenderer.on('drive:state', (_e, m) => cb(m)),
  });
}
