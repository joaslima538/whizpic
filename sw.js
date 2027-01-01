const CACHE = 'whizpic-studio-33';
const files = [
  ...(self.clientFiles || []),
  './assets/piloto/styles.js','./assets/piloto/face-realista.webp',
  './index.html','./style.css','./app.js','./reader.js','./stories.js','./manifest.webmanifest',
  './assets/piloto/admin.js','./assets/piloto/editions.js','./assets/piloto/queue.js','./assets/piloto/shop.js','./assets/piloto/proofs.js','./assets/piloto/admin.css','./assets/piloto/upload.js',
  './assets/piloto/studio.js','./assets/piloto/studio.css','./assets/piloto/pilot.css','./assets/piloto/panel.html',
  './assets/piloto/pilot.js','./assets/piloto/cover.js','./assets/piloto/book-pdf.js','./assets/piloto/interview.js','./assets/piloto/voice.js','./assets/piloto/realtime-voice.js',
  './assets/kingdom.webp','./assets/castle.webp','./assets/space.webp','./assets/dino.webp','./assets/forest.webp',
  './assets/icon-192.png','./assets/icon-512.png','./assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2'
];

self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(files)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(names =>
  Promise.all(names.filter(name => name.startsWith('whizpic-studio-') && name !== CACHE).map(name => caches.delete(name)))
).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.headers.has('range')) return;
  const fallback = () => caches.match(request.mode === 'navigate' ? './index.html' : request);
  event.respondWith(fetch(request).then(async response => {
    if (![502, 503, 504].includes(response.status)) return response;
    return (await fallback()) || response;
  }, async () => (await fallback()) || Response.error()));
});
