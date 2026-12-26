'use strict';
// Preload untuk semua view UI lokal (bar atas, rail kiri, favorit). Whitelist ketat.
const { contextBridge, ipcRenderer } = require('electron');

const SEND = new Set([
  'ui:ready', 'view:size', 'view:focus',
  'nav:go', 'nav:back', 'nav:forward', 'nav:reload',
  'tab:new', 'tab:close', 'tab:activate',
  'settings:set', 'settings:reset', 'pin:toggle', 'media:cmd', 'pin:remove', 'pin:open', 'tab:step',
  'favs:mode', 'favs:open-add', 'favs:folder-save', 'favs:folder-delete',
  'favs:toggle-current', 'favs:remove-current', 'favs:item-remove', 'favs:open',
  'profile:switch', 'profile:create', 'profile:update', 'profile:delete', 'profile:pick-avatar',
  'shot:take', 'perm:answer', 'perm:revoke', 'perm:revoke-all', 'shield:site', 'sleep:site', 'site:clear', 'appupdate:check', 'appupdate:install', 'shield:clear-learned', 'dl:pause', 'dl:resume', 'dl:cancel', 'dl:remove', 'dl:reveal', 'dl:open', 'dl:drag', 'favs:item-rename', 'pw:answer', 'pw:delete', 'pw:clear', 'pw:copy', 'pw:import', 'pw:open-google', 'default:set', 'split:toggle', 'split:drag', 'split:end', 'split:close', 'drive:toggle', 'vdl:open', 'vp:ready', 'vp:act',
]);
const RECV = new Set(['state', 'focus-address', 'peek', 'rail:hot', 'favs:hot', 'panel:toggle', 'open-add-fav', 'cursor', 'profiles:data', 'shot:done', 'perm:ask', 'perm:close', 'profile:result', 'profile:avatar', 'dl:show', 'dl:toggle', 'vp:data', 'panel:autoclose', 'pw:offer', 'pw:close', 'pw:result', 'rail:avail']);

contextBridge.exposeInMainWorld('host', {
  platform: process.platform,
  send: (channel, ...args) => { if (SEND.has(channel)) ipcRenderer.send(channel, ...args); },
  on: (channel, cb) => { if (RECV.has(channel)) ipcRenderer.on(channel, (_e, ...a) => cb(...a)); },
});
