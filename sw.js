/* KV62 — service worker
   VERSION : à incrémenter à chaque modification de index.html */
const VERSION = 'kv62-v12';

const SHELL   = VERSION + '-shell';   // coque de l'application
const MEDIA   = VERSION + '-media';   // photographies Wikimedia
const FONTS   = VERSION + '-fonts';   // Google Fonts

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './version.json'
];

/* ---------- installation ---------- */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL)
      .then(c => c.addAll(SHELL_FILES).catch(() => c.add('./index.html')))
      .then(() => self.skipWaiting())
  );
});

/* ---------- activation : purge des anciennes versions ---------- */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ---------- stratégies ---------- */
const isMedia = url =>
  url.hostname.endsWith('wikimedia.org') || url.hostname.endsWith('wikipedia.org');

const isFont = url =>
  url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }

  /* photographies : cache d'abord, réseau ensuite.
     Les réponses cross-origin sont opaques : on les stocke telles quelles. */
  if (isMedia(url)) {
    e.respondWith(
      caches.open(MEDIA).then(cache =>
        cache.match(req).then(hit => {
          if (hit) return hit;
          return fetch(req).then(res => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => hit || Response.error());
        })
      )
    );
    return;
  }

  /* polices : cache d'abord */
  if (isFont(url)) {
    e.respondWith(
      caches.open(FONTS).then(cache =>
        cache.match(req).then(hit =>
          hit || fetch(req).then(res => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          }).catch(() => hit || Response.error())
        )
      )
    );
    return;
  }

  /* coque : réseau d'abord pour capter les mises à jour, repli sur le cache */
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(SHELL).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() =>
        caches.match(req).then(hit => hit || caches.match('./index.html'))
      )
    );
  }
});
