const VERSION='tyontutkija-'+self.registration.scope+'-v2';
const ASSETS=['./','./index.html','./style.css','./icons.js','./app.js','./reports.js','./font.js','./manifest.webmanifest','./icon192.png','./icon512.png','./icon180.png','./tts.webp','./regular.ttf','./bold.ttf'];
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(ASSETS.map(a=>new Request(a,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(let k of await caches.keys())if(k.startsWith('tyontutkija-'+self.registration.scope+'-v')&&k!==VERSION)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith((async()=>{
 const c=await caches.open(VERSION);const res=await c.match(e.request,{ignoreSearch:true});
 return res||fetch(e.request)
 })())
});
