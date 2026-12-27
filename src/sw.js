// Uso sem internet. Cada versão do visualizador fica inteira numa caixa própria e a página abre sempre por ela: nunca com metade de uma versão e metade de outra.
// Quando sai versão nova, ela é baixada por trás; a página aberta avisa e a pessoa troca quando quiser.
const CAIXA = 'thorus-__VERSAO__', LISTA = '__LISTA__', NOTA = './lista.json'; // LISTA: { arquivo: assinatura do conteúdo }
const assinar = async (r) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
// Baixa só o que mudou: o que é igual vem da versão anterior. Se o sinal cair no meio, a próxima vez continua de onde parou.
async function completar() {
  const c = await caches.open(CAIXA), tem = new Set((await c.keys()).map((r) => r.url)), falta = Object.entries(LISTA).filter(([u]) => !tem.has(new URL(u, location).href)), outras = [];
  if (!falta.length) return; for (const k of await caches.keys()) if (k.startsWith('thorus-') && k !== CAIXA) { const x = await caches.open(k), n = await x.match(NOTA); if (n) outras.push([x, await n.json()]); }
  const um = async ([u, s]) => { for (const [x, l] of outras) if (l[u] === s) { const r = await x.match(u); if (r) return c.put(u, r); } const r = await fetch(new Request(u, { cache: 'reload' })); if (!r.ok || (await assinar(r.clone())) !== s) throw new Error('Não veio como esperado: ' + u); await c.put(u, r); };
  await Promise.all([1, 2, 3, 4].map(async () => { for (let x; (x = falta.shift()); ) await um(x); })); await c.put(NOTA, new Response(JSON.stringify(LISTA)));
}
self.addEventListener('install', (e) => e.waitUntil(completar().then(() => self.skipWaiting())));
// A versão anterior fica guardada: pode haver aba aberta nela, ainda precisando de um pedaço.
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of (await caches.keys()).filter((k) => k.startsWith('thorus-') && k !== CAIXA).slice(0, -1)) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data?.tem) e.ports[0]?.postMessage(e.data.tem in LISTA); if (e.data?.completar) e.waitUntil(completar().then(() => true, () => false).then((ok) => e.ports[0]?.postMessage(ok))); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return; const minha = caches.open(CAIXA).catch(() => null); // aparelho que não abre a caixa: vai pela rede
  if (e.request.mode === 'navigate') { if (u.pathname === new URL('./', location).pathname) e.respondWith(minha.then((c) => c?.match('./')).catch(() => null).then((r) => r ?? fetch(e.request))); return; }
  e.respondWith(minha.then((c) => c?.match(e.request, { ignoreSearch: true })).then((r) => r ?? caches.match(e.request, { ignoreSearch: true })).catch(() => null).then((r) => r ?? fetch(e.request).then((n) => { if (n.ok && u.pathname.includes('/pdfjs/')) { const c = n.clone(); minha.then((x) => x?.put(e.request, c)).catch(() => {}); } return n; })));
});
