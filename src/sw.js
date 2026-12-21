const SHELL_CACHE = 'nissy-glow-shell-v5';
const ASSETS_CACHE = 'nissy-glow-assets-v5';
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE]);

const STATIC_SHELL_PATHS = new Set([
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/icon.svg',
  '/favicon.ico',
]);

function isHtmlResponse(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

function isRedirectResponse(response) {
  return (
    !response ||
    response.type === 'opaqueredirect' ||
    response.redirected ||
    (response.status >= 300 && response.status < 400)
  );
}

function isGenuineAppShell(html) {
  if (!html) return false;
  if (html.includes('<title>Cookie check</title>') || html.includes('__cookie_check')) {
    return false;
  }
  return html.includes('id="root"') && html.includes('Nissy Glow');
}

function isAiStudioProxyHost(hostname) {
  return /^ais-(pre|dev)-/i.test(hostname || '');
}

function shouldBypassUrl(url) {
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith('/__')) return true;
  if (url.searchParams.has('return_url')) return true;
  for (const key of url.searchParams.keys()) {
    if (key.startsWith('__')) return true;
  }
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return true;
  if (url.pathname === '/sw.js') return true;
  return false;
}

async function cacheShellIfGenuine(response) {
  if (!response || response.status !== 200 || isRedirectResponse(response) || !isHtmlResponse(response)) {
    return;
  }
  try {
    const html = await response.clone().text();
    if (!isGenuineAppShell(html)) return;
    const cache = await caches.open(SHELL_CACHE);
    await cache.put('/', response);
  } catch {
    // ignore cache write issues
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        if (!isAiStudioProxyHost(self.location.hostname)) {
          const response = await fetch('/', {
            cache: 'no-cache',
            credentials: 'same-origin',
            redirect: 'manual',
          });
          await cacheShellIfGenuine(response);
        }
      } catch {
        // ignore offline/redirect install failures; never poison cache
      } finally {
        self.skipWaiting();
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  const url = new URL(request.url);
  if (shouldBypassUrl(url)) return;

  // On AI Studio preview/shared proxy hosts (ais-pre / ais-dev), let navigations
  // go straight to the browser so platform cookie checks and redirects never
  // interact with Service Worker interception.
  if (request.mode === 'navigate' && isAiStudioProxyHost(url.hostname)) {
    return;
  }

  // Navigation requests (index.html): use fetch(request) directly so native
  // browser redirect/cookie behavior stays intact and never triggers loops.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (isRedirectResponse(response)) {
            return response;
          }
          if (response.status === 200 && isHtmlResponse(response)) {
            const copy = response.clone();
            event.waitUntil(cacheShellIfGenuine(copy));
          }
          return response;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          const cached = await cache.match('/');
          if (cached) {
            try {
              const html = await cached.clone().text();
              if (isGenuineAppShell(html)) {
                return cached;
              }
              await cache.delete('/');
            } catch {
              await cache.delete('/').catch(() => {});
            }
          }
          return Response.error();
        }
      })()
    );
    return;
  }

  // Content-hashed Vite build assets (/assets/*.js, /assets/*.css)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (
          response &&
          response.status === 200 &&
          !isRedirectResponse(response) &&
          !isHtmlResponse(response)
        ) {
          const copy = response.clone();
          caches.open(ASSETS_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })()
    );
    return;
  }

  // Static PWA icons, splash images & manifest: Stale-While-Revalidate
  if (STATIC_SHELL_PATHS.has(url.pathname) || url.pathname.startsWith('/splash/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (
              response &&
              response.status === 200 &&
              !isRedirectResponse(response) &&
              !isHtmlResponse(response)
            ) {
              const copy = response.clone();
              caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkPromise;
      })()
    );
  }
});
