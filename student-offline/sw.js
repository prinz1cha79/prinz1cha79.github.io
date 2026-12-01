/* Only this route's static shell. Never cache protected account pages or other routes. */
const SHELL = 'jincharo-student-offline-shell-v1';
const base = new URL(self.registration.scope);
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self'; worker-src 'self' blob:; connect-src 'self' https://huggingface.co https://*.hf.co; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const files = {
  'offline-shell.json':'application/json', 'app.mjs':'javascript', 'logic.mjs':'javascript',
  'app.css':'text/css', 'manifest.webmanifest':'json', 'icon-192.png':'image/png', 'icon-512.png':'image/png',
  'deps.mjs':'javascript', 'engine.wasm':'application/wasm', 'safari.wasm':'application/wasm', 'rules.mjs':'javascript',
  'safety/session.mjs':'javascript', 'safety/classify.mjs':'javascript', 'safety/output-check.mjs':'javascript', 'safety/guidance.mjs':'javascript',
  'shared/tool-contract.mjs':'javascript', 'packs/trust.json':'application/json',
};
const allow = new Map(Object.entries(files).map(([path,type]) => [new URL(path, base).href, type]));
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  for (const [url, type] of allow) {
    const response = await fetch(url,{redirect:'error',cache:'no-store'});
    if (!response.ok || response.url !== url || !response.headers.get('content-type')?.includes(type)) throw Error('shell_asset');
    if (url.endsWith('/offline-shell.json') && !(await response.clone().json()).html?.includes('data-offline-shell="jincharo-v1"')) throw Error('shell_html');
    await cache.put(url,response);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const req=event.request, url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==base.origin) return;
  if(req.mode==='navigate' && (url.href===base.href||url.href===new URL('index.html',base).href)) {
    event.respondWith((async()=>{
      const shell=await (await caches.open(SHELL)).match(new URL('offline-shell.json',base));
      return shell ? new Response((await shell.json()).html,{headers:{
        'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':POLICY,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'
      }}) : fetch(req);
    })()); return;
  }
  if(allow.has(url.href)) event.respondWith((async()=> (await (await caches.open(SHELL)).match(req)) ?? fetch(req))());
});
