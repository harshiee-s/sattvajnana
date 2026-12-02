/*
 * Sri Hari Sattva Jnana — service worker (offline app shell)
 * Put this file next to index.html on the website (same folder).
 *
 * • The app page (index.html): network first, saved copy when offline.
 * • App libraries, fonts and icons (gstatic, Google Fonts, cdnjs):
 *   served from the saved copy, refreshed in the background.
 * • Firebase data (Firestore / Auth APIs) is never cached here —
 *   Firebase keeps its own offline copy.
 * Saved chapters themselves live in the app's own storage (IndexedDB).
 */
const VERSION = 'sj-v2';
const SHELL = `${VERSION}-shell`;
const LIBS = `${VERSION}-libs`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './index.html']).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const LIB_HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com'];
const NEVER = ['firestore.googleapis.com', 'identitytoolkit.googleapis.com', 'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com', 'content-firebaseappcheck.googleapis.com', 'www.google.com', 'www.recaptcha.net'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (NEVER.includes(url.hostname)) return;

  // The app page itself: try the network, fall back to the saved copy.
  if (req.mode === 'navigate' || (url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          // Only the app page itself is saved — never another page of the site
          // (e.g. a future register.html), which would replace the offline copy.
          if (res && res.ok && url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname) && !res.redirected) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Libraries, fonts, icons: saved copy first, refreshed in the background.
  if (LIB_HOSTS.includes(url.hostname) || (url.origin === self.location.origin && /\.(js|css|png|jpg|jpeg|svg|webp|woff2?|ico|json)$/i.test(url.pathname))) {
    e.respondWith(
      caches.open(LIBS).then((cache) =>
        cache.match(req).then((hit) => {
          const net = fetch(req)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});
