// Lets the site open without internet: newest files when online, saved copies when not
const CACHE='task-tracker-1';
const FILES=['./','css/fonts.css','css/style.css','js/theme.js','js/store.js','js/app.js','manifest.webmanifest','icons/icon.svg',...[400,500,600].map(w=>`fonts/poppins-latin-${w}-normal.woff2`)];
addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>skipWaiting())));
// The github.io address can be shared with other sites, so only clear this app's own caches
addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('task-tracker-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)))}return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('./'):undefined)).then(r=>r||Response.error())));
});
