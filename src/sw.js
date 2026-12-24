const CAIXA = 'thorus-__VERSAO__', LISTA = '__LISTA__';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(LISTA.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('thorus-') && k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') return e.respondWith(Promise.race([fetch(e.request), new Promise((_, n) => setTimeout(n, 4000))]).catch(async () => (await caches.match('./')) ?? Response.error()));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request).then((n) => { if (n.ok && u.pathname.includes('/pdfjs/')) { const c = n.clone(); caches.open(CAIXA).then((x) => x.put(e.request, c)); } return n; })));
});
