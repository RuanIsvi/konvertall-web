// Guarda o app para abrir sem internet. Os arquivos do app vêm da rede quando há conexão.
const C = 'konvertall-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const rede = () => fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(C).then(k => k.put(e.request, c))); } return r; });
  e.respondWith(u.pathname.includes('/vendor/') ? caches.match(e.request).then(r => r || rede()) : rede().catch(() => caches.match(e.request, {ignoreSearch:true}))); });
