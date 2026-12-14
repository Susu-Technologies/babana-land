const prefix='banana-'+self.registration.scope+'-';
const nameCache=prefix+version;
self.addEventListener('install',event=>event.waitUntil(caches.open(nameCache).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==nameCache)await caches.delete(key);
 await clients.claim();
})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 event.respondWith((async()=>{
  const cache=await caches.open(nameCache);
  const url=new URL(event.request.url);
  if(url.href===self.registration.scope)url.pathname+='index.html';
  return await cache.match(url.href)||fetch(event.request);
 })());
});
