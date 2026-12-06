// Only this site's nonsecret interface and fixed artwork may enter this cache.
const REVISION='__SITE_REVISION__',INDEX='./index.html';
const PREFIX='edm-electronicdancemusic-public-shell-',CACHE=PREFIX+'website-'+REVISION;
const LEGACY=new Set(["edm-appanalytics0312-v1","edm-electronicdancemusic-public-shell-20261030-public-01","edm-electronicdancemusic-public-shell-20261031-account038-01","edm-electronicdancemusic-public-shell-20261031-analytics035-01","edm-electronicdancemusic-public-shell-20261031-analytics035-02","edm-electronicdancemusic-public-shell-20261031-direct-download-01","edm-electronicdancemusic-public-shell-20261031-player039-01","edm-electronicdancemusic-public-shell-20261031-reset037-01","edm-electronicdancemusic-public-shell-20261031-responsive036-01","edm-livestart0311-v1","edm-onboarding0310-v1"]),SHELL=["./assets/site-app.js",...__SITE_STATIC_SHELL__],ALLOWED=new Set(["/assets/site-app.js","/manifest.webmanifest","/assets/mark.svg","/assets/icon-192.png","/assets/icon-512.png","/assets/house-64.48f3d98f1f68.webp","/assets/house-192.eb7e98b40bca.webp","/assets/house-384.245125615932.webp","/assets/house-640.2f70943ff61c.webp","/assets/techno-64.5fc6337f30e3.webp","/assets/techno-192.88c570f419f6.webp","/assets/techno-384.f11349c4d1e4.webp","/assets/techno-640.be664c723b09.webp","/assets/trance-64.c7d56450b402.webp","/assets/trance-192.3d5afd23c8cf.webp","/assets/trance-384.c3353b5ec809.webp","/assets/trance-640.d937d167934d.webp","/assets/dnb-64.69d83bdac170.webp","/assets/dnb-192.07cd129b230c.webp","/assets/dnb-384.ad6e184157a2.webp","/assets/dnb-640.3dec3b4d3360.webp","/assets/hero-640.edd240a20ad4.webp","/assets/hero-960.09f2d16e66c9.webp","/assets/hero-1600.ff693264dc4d.webp","/assets/icon-maskable-512.png","/assets/hero-phone-480.d38c9e8b3c60.webp","/assets/hero-phone-768.5b500d0bbf9a.webp","/assets/hero-phone-840.bf077a508efb.webp","/assets/hero-mobile-480.314a6da23476.avif","/assets/hero-mobile-640.c5ffd4e7f6b6.avif","/assets/hero-mobile-768.6c018f6e0194.avif","/assets/hero-mobile-840.8242b35fbb80.avif","/assets/hero-mobile-960.f7fcc5f08671.avif"]);
async function installShell(){
 const page=await fetch(INDEX,{cache:'reload',mode:'same-origin'});
 if(!page.ok||!(await page.clone().text()).includes('<html data-edm-release="'+REVISION+'"')){
  throw new Error('The offline homepage does not match this service worker.');
 }
 const cache=await caches.open(CACHE);
 await cache.addAll(SHELL.map(path=>new Request(path,{cache:'reload',mode:'same-origin'})));
 await cache.put(INDEX,page);
}
self.addEventListener('install',event=>event.waitUntil(installShell()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&(LEGACY.has(key)||key.startsWith(PREFIX))).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.search)return;
 if(request.mode==='navigate'){
  if(url.pathname!=='/'&&url.pathname!=='/index.html')return;
  // An online navigation can see a newer release before its matching bundle is installed.
  const offlinePage=()=>caches.match(INDEX,{cacheName:CACHE});
  event.respondWith(fetch(request).then(async response=>
   response.status>=500?(await offlinePage())||response:response
  ).catch(offlinePage));return;
 }
 if(!ALLOWED.has(url.pathname))return;
 event.respondWith(caches.open(CACHE).then(async cache=>{const existing=await cache.match(request);if(existing)return existing;const response=await fetch(request);if(response.ok){const copy=response.clone();event.waitUntil(cache.put(request,copy));}return response;}));
});
