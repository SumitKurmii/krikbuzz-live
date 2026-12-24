// Cache only the public app shell. Score snapshots are stored separately.
const cacheName='krikbuzz-shell-v1';
self.addEventListener('install',event=>event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    const page=await fetch('/',{cache:'reload'});
    if(!page.ok)throw Error('Shell unavailable');
    const html=await page.clone().text();
    const assets=Array.from(html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g),m=>m[1]);
    await cache.addAll([...assets,'/ball.svg','/manifest.webmanifest']);
    await cache.put('/',page);
    await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
    const url=new URL(event.request.url);
    if(url.origin!==location.origin||event.request.method!=='GET'||
        (!['/','/ball.svg','/manifest.webmanifest'].includes(url.pathname)&&!url.pathname.startsWith('/assets/')))return;
    event.respondWith((async()=>{
        const cache=await caches.open(cacheName);
        try{
            const r=await fetch(event.request);
            if(r.ok)await cache.put(event.request,r.clone());
            return r;
        }catch{return (await cache.match(event.request))||Response.error()}
    })());
});
