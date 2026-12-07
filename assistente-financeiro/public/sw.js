// Service worker do aplicativo: guarda apenas os arquivos do próprio site (telas, estilos, ícones)
// para abrir rápido e funcionar como app. NÃO guarda nem altera dados: tudo que é salvo continua
// indo direto para o Firebase (pedidos para outros endereços nunca passam por aqui).
const CACHE = "af-v1";
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(["/", "/manifest.webmanifest", "/icon-192.png"]))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/__/")) return;
  if (r.mode === "navigate") { // páginas: sempre a versão mais nova; sem internet, a última guardada
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put("/", c)); return res; }).catch(() => caches.match("/")));
    return;
  }
  if (u.pathname.startsWith("/assets/") || /\.(png|webmanifest)$/.test(u.pathname)) { // arquivos com nome versionado
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); } return res; })));
  }
});
