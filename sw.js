/* Hält die App auf dem Gerät bereit, auch ohne Netz, und zeigt Mitteilungen. Eine neue Fassung kommt immer als Ganzes: Erst wenn alle ihre Dateien da sind,
   löst sie die alte ab. */
const FASSUNG = '1147054ac5df', DATEIEN = ["./","plan.js?v=1147054ac5df","heim.js?v=1147054ac5df","app.js?v=1147054ac5df","app.css?v=1147054ac5df","heim.css?v=1147054ac5df","schrift.css?v=1147054ac5df","manifest.webmanifest","einladung.webmanifest","symbol-180.png","symbol-192.png","symbol-512.png","symbol-maske.png","zeichen.png","schrift/atkinson-400.woff2","schrift/atkinson-700.woff2","schrift/fredoka-500.woff2","schrift/fredoka-600.woff2"], LAGER = 'betreuung-' + FASSUNG;

addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(LAGER); await c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })));
  // Kurz nach dem Hochladen liefert der Server manchmal noch einzelne Dateien im alten Stand. In jeder steht ihre Nummer. Passt eine nicht, lieber später noch einmal.
  for (const d of DATEIEN) if (d === './' || d.includes('?v=')) if (!(await (await c.match(d)).text()).includes(FASSUNG)) { await caches.delete(LAGER); throw new Error('Die neue Fassung ist noch nicht ganz da: ' + d); }
  await skipWaiting();
})()));
addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('betreuung-') && n !== LAGER) await caches.delete(n);
  await clients.claim();
})()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(LAGER).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request)).then(r => r || fetch(e.request)));
});

addEventListener('push', e => {
  let n = null; try { n = e.data.json().notification; } catch { /* Neuere iPhones haben sie schon gelesen */ }
  e.waitUntil(Promise.all([
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.forEach(c => c.postMessage('neu'))), // Ist die App offen, holt sie gleich den neuen Stand
    n && !e.notification && registration.showNotification(n.title, { body: n.body, tag: n.tag, lang: 'de', icon: 'symbol-192.png', badge: 'zeichen.png', data: n.navigate }) // e.notification: Das iPhone zeigt sie selbst
  ]));
});
addEventListener('notificationclick', e => {
  const ziel = e.notification.data || './'; e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(([c]) => c ? c.focus().then(() => c.postMessage({ ziel })) : clients.openWindow(ziel)));
});
