// Bêre Bietjie service worker: makes the app installable, shows alerts as
// phone notifications and lets the app open without a signal. Pages are
// always fetched from the network first, so the app stays current; the copy
// kept here is only used offline.

const SHELL_CACHE = "bb-shell-v1"
// Page files have their content hash in the name, so a stored copy never goes stale
const ASSET_CACHE = "bb-assets-v1"
const MAX_ASSETS = 80

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

// Keeps the asset cache from growing with every release
async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)))
}

self.addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  // The API lives elsewhere and is never cached; nor is anything but reading
  if (request.method !== "GET" || url.origin !== self.location.origin) return

  // Every page is the same app, so one stored copy opens any address offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy))
          }
          return response
        })
        .catch(() => caches.match("/", { cacheName: SHELL_CACHE }).then((cached) => cached || Response.error()))
    )
    return
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request, { cacheName: ASSET_CACHE }).then((cached) => cached || fetch(request).then((response) => {
        // A missing file can come back as the app's page; never store that as code
        const isPage = (response.headers.get("Content-Type") || "").includes("text/html")
        if (response.ok && !isPage) {
          const copy = response.clone()
          caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy)).then(trimAssets)
        }
        return response
      }))
    )
    return
  }

  // Icons, logo and the manifest: fresh when online, stored copy when not.
  // Anything else (such as the development server's files) is left alone.
  if (!/^\/(icons\/|logo\.svg|favicon\.svg|manifest\.webmanifest)/.test(url.pathname)) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(() => caches.match(request, { cacheName: SHELL_CACHE }).then((cached) => cached || Response.error()))
  )
})

self.addEventListener("push", (event) => {
  let data = { title: "Bêre Bietjie", body: "", link: "/" }
  try {
    data = { ...data, ...event.data.json() }
  } catch {
    if (event.data) data.body = event.data.text()
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: "/icons/icon-192-v2.png",
      badge: "/icons/icon-192-v2.png",
      // Buttons such as Mark paid on a bill reminder
      actions: (data.actions || []).map(({ action, title }) => ({ action, title })),
      data: { link: data.link || "/", actions: data.actions || [] },
    })
  )
})

// Opening a notification shows the page it is about, reusing an open window
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  // A button opens its own link, the notification itself opens the page it is about
  const action = (event.notification.data?.actions || []).find((a) => a.action === event.action)
  const target = new URL(action?.link || event.notification.data?.link || "/", self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          client.navigate(target)
          return client.focus()
        }
      }
      return self.clients.openWindow(target)
    })
  )
})
