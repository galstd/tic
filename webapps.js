'use strict';
// Aplikasi web yang punya pintasan keyboard / seleksi sendiri: fitur "paksa salin teks" tidak boleh ikut campur di sini.
const HOSTS = ['script.google.com', 'docs.google.com', 'drive.google.com', 'mail.google.com', 'colab.research.google.com',
  'console.cloud.google.com', 'vscode.dev', 'github.dev', 'github.com', 'codepen.io', 'jsfiddle.net', 'codesandbox.io', 'stackblitz.com',
  'replit.com', 'dash.cloudflare.com', 'figma.com', 'photopea.com', 'canva.com', 'notion.so'];
const isWebApp = (h) => !!h && HOSTS.some((x) => h === x || h.endsWith('.' + x));
module.exports = { isWebApp };
