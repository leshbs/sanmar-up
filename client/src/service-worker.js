/* Generated constants CACHE and ASSETS are prepended during the production build. */
self.addEventListener('install', event => {
 event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
 event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('sanmar-shell-') && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('message', event => {
 if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('fetch', event => {
 const request=event.request, url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')) return;
 if(request.mode==='navigate' && (url.pathname==='/' || url.pathname==='/index.html')) {
  event.respondWith(fetch(request).catch(async()=> (await caches.open(CACHE)).match('/index.html')));
  return;
 }
 if(!ASSETS.includes(url.pathname)) return;
 event.respondWith((async()=> (await caches.open(CACHE)).match(url.pathname) || fetch(request))());
});
