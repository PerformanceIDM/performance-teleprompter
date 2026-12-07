/* Performance Teleprompter — service worker.
 * Cache-first apenas para assets estáticos da aplicação (JS/CSS/ícones).
 * NUNCA cacheia dados de usuário, roteiros ou respostas de API:
 * roteiros ficam no localStorage / Supabase e são sempre buscados da rede.
 */

const CACHE_NAME = "performance-teleprompter-v1";
const STATIC_ASSETS = ["/", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Nunca intercepta chamadas ao Supabase ou a outras APIs externas.
  if (url.origin !== self.location.origin) return;

  // Apenas assets estáticos do Next.js e ícones entram no cache.
  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.ico";

  if (!isStatic) return; // páginas e dados: sempre rede (com fallback ao cache se offline)

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
