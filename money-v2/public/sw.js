// Vandenizar Money service worker: opens offline and receives the evening reminder.
// The app is one HTML file and is always asked from the network first, so new versions arrive on the next open.
const VERSION = 'vz-money-v2'
const SHELL = ['./', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png']
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('vz-money-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  // Bank logos never change, so once seen they come from the phone and also show offline.
  const u = new URL(e.request.url)
  if (u.origin === self.location.origin && u.pathname.startsWith('/logos/') && u.pathname.endsWith('.svg')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy))) }
      return res
    })))
    return
  }
  if (e.request.mode !== 'navigate') return
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put('./', copy))) }
      return res
    }).catch(() => caches.match('./').then((hit) => hit || Response.error())),
  )
})
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || 'Vandenizar Money', { body: d.body || '', tag: d.tag || 'vz-money', icon: './icon-192.png', badge: './icon-192.png' }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const w = list[0]
    if (!w) return self.clients.openWindow('./')
    w.postMessage({ type: 'vz-go', view: 'home' })
    return w.focus()
  }))
})
