// The service worker. The build fills in the version and the list of files.
/* global VERSION, FILES */

const CACHE = `skadi-${VERSION}`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

const META = "skadi-meta";

/**
 * Drop the caches of older versions, but keep the one of the version before this. A page that is still
 * open from that version can ask for a part of the app that it has not loaded yet.
 */
async function clean() {
  const meta = await caches.open(META);
  const before = await (await meta.match("/current"))?.text();
  await meta.put("/current", new Response(CACHE));
  const keep = new Set([CACHE, META, before]);
  const names = await caches.keys();
  await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
  await self.clients.claim();
}

self.addEventListener("activate", (event) => {
  event.waitUntil(clean());
});

/** Keep files that never change under their name. */
async function fromCache(request) {
  const found = await caches.match(request);
  if (found) {
    return found;
  }
  const answer = await fetch(request);
  if (answer.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, answer.clone());
  }
  return answer;
}

/** Without a connection, the app opens from the cache and shows what it can. */
async function page(request) {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match("/")) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Answers of the API are private, so they never reach a cache.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(page(request));
  } else if (url.pathname.startsWith("/assets/") || FILES.includes(url.pathname)) {
    event.respondWith(fromCache(request));
  }
});

/** Read the newest notice. A push has no content, so nobody on the way can read it. */
async function newest() {
  try {
    const answer = await fetch("/api/v1/me/notices", { credentials: "same-origin" });
    const { items } = await answer.json();
    return items.find((item) => !item.read)?.text;
  } catch {
    return undefined;
  }
}

self.addEventListener("push", (event) => {
  const show = async () => {
    const body = (await newest()) ?? "Há novidades na tua equipa.";
    await self.registration.showNotification("Skadi", {
      body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "skadi",
      lang: "pt-PT",
    });
  };
  event.waitUntil(show());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const go = async () => {
    const [open] = await self.clients.matchAll({ type: "window" });
    if (open) {
      await open.focus();
      await open.navigate("/avisos");
    } else {
      await self.clients.openWindow("/avisos");
    }
  };
  event.waitUntil(go());
});
