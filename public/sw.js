const _v=new URL(self.location.href).searchParams.get('v')||'v209';
const CACHE='jarves-'+_v; // v209: cache segue a versao registrada pela pagina, nunca fixa
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/manifest.json','/icon-192.png','/icon-512.png','/holo/moto.webp','/holo/capacete.webp','/holo/carro.webp','/holo/robo.webp'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).then(r=>{const copia=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copia));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))));
});
