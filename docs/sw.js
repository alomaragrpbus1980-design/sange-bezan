// Keeps the app itself on the device, so it opens without internet. Shop data is never stored here.
const V = 'sange-bezan-701010a0c6';
const FILES = ['./', 'index.html', 'app.css', 'theme.js', 'splash.js', 'config.js', 'boot.js', 'app.js', 'font.woff2', 'icon.svg', 'icon-192.png', 'manifest.webmanifest', 'vendor/supabase.js', 'vendor/xlsx.js', 'vendor/exceljs.js', 'vendor/jspdf.js', 'vendor/pdf.js', 'vendor/pdf.worker.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(async f => { // the version in the address, so no old copy on the way is taken
  const r = await fetch(f + '?v=' + V, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r);
}))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sange-bezan-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Supabase calls go straight to the internet
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
