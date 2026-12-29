// Lets the installed web app open quickly, and on a poor connection.
// The page is fetched fresh whenever the network answers, so a new release
// shows at once; only build files, whose names change with their content, are
// answered from the phone. Calls to the server are never touched.
// It also shows the server's pushes as notifications. In development
// (/sw.js?dev) it does only that, so that no page or build is answered from it.
const CACHE = 'khelnabedu-1';
const DEV = new URL(self.location.href).searchParams.has('dev');

const SERVER = /^\/(api|ws|healthz)(\/|$)/;
const BUILT = /^\/(_expo|assets)\//;

// The build files a page loads, each once.
const loads = (html) => [...new Set([...html.matchAll(/(?:src|href)="(\/_expo\/[^"]+)"/g)].map((m) => m[1]))];

const isPage = (res) => res.status === 200 && (res.headers.get('content-type') || '').startsWith('text/html');

self.addEventListener('install', (event) => {
  if (DEV) return event.waitUntil(self.skipWaiting());
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('/', { cache: 'no-store' });
      if (!isPage(page)) throw new Error('no page to keep');
      await cache.addAll(loads(await page.clone().text()));
      await cache.put('/', page);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// Keeps the newest page for when there is no network. Its build files are kept
// first: if one cannot be fetched, the last release stays whole. Then the files
// of releases before it are dropped.
async function keepPage(page) {
  const cache = await caches.open(CACHE);
  const files = loads(await page.clone().text());
  for (const file of files) if (!(await cache.match(file))) await cache.add(file);
  await cache.put('/', page);
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/_expo/') && !files.includes(pathname)) await cache.delete(request);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (DEV || request.method !== 'GET' || url.origin !== self.location.origin || SERVER.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(
        (res) => {
          if (isPage(res)) event.waitUntil(keepPage(res.clone()));
          return res;
        },
        async () => (await caches.match('/')) || Response.error(),
      ),
    );
  } else if (BUILT.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (kept) =>
          kept ||
          fetch(request).then((res) => {
            if (res.status === 200 && !isPage(res)) {
              const copy = res.clone();
              event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
            }
            return res;
          }),
      ),
    );
  }
});

// A push from the server (server/internal/api/webpush.go). Every one is shown:
// browsers require it.
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {}
  event.waitUntil(
    self.registration.showNotification(message.title || 'KhelNaBedu', {
      body: message.body,
      data: message.data,
      tag: message.tag,
      renotify: !!message.tag,
      icon: '/icons/icon-192.png',
    }),
  );
});

// Tapping a notification brings up the app, on the screen it is about.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const kind = event.notification.data?.kind || 'friends';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => w.focused) || windows[0];
      if (!open) return self.clients.openWindow('/?open=' + encodeURIComponent(kind));
      open.postMessage({ type: 'push-tap', kind });
      return open.focus();
    })(),
  );
});
