// sw.js — Service Worker de Code-Share (version sécurisée)
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDKWorker.js");

// Changer ce numéro force la suppression de l'ancien cache chez tous les utilisateurs
const CACHE_NAME = 'code-share-v2';
const STATIC_ASSETS = [
  '/index.html', '/login.html', '/signup.html', '/profile.html',
  '/community.html', '/tutorials.html', '/messages.html', '/forums.html',
  '/reputation.html', '/notifications.html', '/search.html', '/discover.html',
  '/status.html', '/settings.html', '/user-profile.html', '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // Un fichier absent ne bloque plus toute l'installation
      Promise.all(STATIC_ASSETS.map(url => cache.add(url).catch(() => null)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // 1) On ne touche qu'aux requêtes GET de notre propre site.
  //    Jamais les POST, ni Firebase / Google / OneSignal / les fonctions Netlify.
  if (req.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/.netlify/')) return;

  event.respondWith(
    fetch(req)
      .then(response => {
        // 2) On ne met en cache que les réponses normales (pas d'erreurs, pas de redirections)
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(req).then(cached => {
          if (cached) return cached;
          if (req.mode === 'navigate') return caches.match('/index.html');
          return Response.error();
        })
      )
  );
});
