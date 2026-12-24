const CACHE_NAME = 'nexus-web-shell-v71';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './drawing-studio.css',
  './password-security.css',
  './scientific-calculator.css',
  './currency-data.js',
  './nexus-tools.css',
  './text-tools.css',
  './text-tools-core.js',
  './text-tools.js',
  './nexus-converter.css',
  './nexus-code-workbench.css',
  './nexus-code-project.js',
  './nexus-code-console.js',
  './nexus-runtime-worker.js',
  './nexus-code-workbench.js',
  './nexus-source-studio.css',
  './vendor/acorn.js',
  './nexus-source-studio.js',
  './nexus-source-editor.js',
  './nexus-converter-core.js',
  './nexus-game-formats.js',
  './nexus-mesh-formats.js',
  './nexus-converter.js',
  './vendor/xlsx.full.min.js',
  './nexus-drive.css',
  './nexus-drive-previews.css',
  './nexus-drive-previews.js',
  './nexus-drive.js',
  './drawing-format.js',
  './drawing-geometry.js',
  './workspace-import.js',
  './nexus-dialogs.js',
  './app.js',
  './vendor/zxcvbn.js',
  './password-brands.js',
  './password-strength-model.js',
  './password-security.js',
  './scientific-calculator.js',
  './nexus-controls.js',
  './worker.js',
  './spreadsheet-engine.js',
  './manifest.webmanifest',
  './nexus-icon.svg'
];
const RUNTIME_ASSETS = [
  './vendor/pyodide/pyodide.mjs','./vendor/pyodide/pyodide.asm.mjs','./vendor/pyodide/pyodide.asm.wasm','./vendor/pyodide/python_stdlib.zip','./vendor/pyodide/pyodide-lock.json',
  './vendor/sqljs/sql-wasm.js','./vendor/sqljs/sql-wasm.wasm','./vendor/wasmoon/index.js','./vendor/wasmoon/glue.wasm','./vendor/typescript/typescript.js'
];
const APP_SHELL_URLS = new Set([...APP_SHELL,...RUNTIME_ASSETS].map(path => new URL(path, self.location.href).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('nexus-browser-shell-') || key.startsWith('nexus-web-shell-')) && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !APP_SHELL_URLS.has(url.href)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) await (await caches.open(CACHE_NAME)).put(request, response.clone());
      return response;
    } catch {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const offlinePage = await caches.match(new URL('./index.html', self.location.href).href);
        if (offlinePage) return offlinePage;
      }
      return Response.error();
    }
  })());
});

