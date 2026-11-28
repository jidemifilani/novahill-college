/*
 * Service worker (recommendation 44): the site keeps working on patchy data.
 *
 *  - Build assets (/_next/static) are content-hashed, so they are served from
 *    the cache first and never go stale.
 *  - Public pages and a pupil's report cards and timetable are fetched from
 *    the network first. The last good copy is kept and shown when the network
 *    fails, under a banner that says it is a saved copy.
 *  - Anything else that fails offline gets the /offline page.
 *  - Staff pages, sign-in pages and every API call are never cached.
 *
 * Private copies live in their own cache, which is emptied at every sign-in
 * and sign-out, so a shared family phone never shows one child's report to
 * another account.
 */

const VERSION = 'v1';
const SHELL = `nhc-shell-${VERSION}`;
const STATIC = `nhc-static-${VERSION}`;
const PAGES = `nhc-pages-${VERSION}`;
const PRIVATE = 'nhc-private';
const OFFLINE_URL = '/offline';

const PUBLIC_PAGES = [
  /^\/$/,
  /^\/(about|academics|admissions|student-life|news|events|contact|gallery|credits|privacy)(\/|$)/,
];
const PRIVATE_PAGES = [
  /^\/portal\/results\/[^/]+$/,
  /^\/portal\/timetable$/,
  /^\/parent\/results\/[^/]+\/[^/]+$/,
  /^\/parent\/children\/[^/]+\/timetable$/,
];
const NEVER = [/^\/api\//, /^\/admin(\/|$)/, /^\/staff(\/|$)/, /\/login$/, /^\/pay(\/|$)/];

const LIMITS = { [PAGES]: 40, [PRIVATE]: 8, [STATIC]: 200 };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL, STATIC, PAGES, PRIVATE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'clear-private') {
    event.waitUntil(caches.delete(PRIVATE));
  }
});

const trim = async (name) => {
  const limit = LIMITS[name];
  if (!limit) return;
  const cache = await caches.open(name);
  const keys = await cache.keys();
  // Oldest first: Cache API keeps insertion order.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
};

const store = async (name, key, response) => {
  const cache = await caches.open(name);
  await cache.delete(key);
  await cache.put(key, response);
  await trim(name);
};

const cacheFirst = async (request) => {
  const cached = await caches.match(request, { cacheName: STATIC });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await store(STATIC, request, response.clone());
  return response;
};

const navigate = async (request, url) => {
  const isPrivate = PRIVATE_PAGES.some((pattern) => pattern.test(url.pathname));
  const isPublic = !isPrivate && PUBLIC_PAGES.some((pattern) => pattern.test(url.pathname));
  const cacheName = isPrivate ? PRIVATE : isPublic ? PAGES : null;
  // One copy per page, whatever the query string.
  const key = new Request(new URL(url.pathname, url.origin).toString());
  try {
    const response = await fetch(request);
    // A redirect means the session ended: do not keep the sign-in page.
    if (cacheName && response.ok && !response.redirected) {
      await store(cacheName, key, response.clone());
    }
    return response;
  } catch (error) {
    if (cacheName) {
      const cached = await caches.match(key, { cacheName });
      if (cached) return cached;
    }
    const offline = await caches.match(OFFLINE_URL, { cacheName: SHELL });
    if (offline) return offline;
    throw error;
  }
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode !== 'navigate') return;
  if (NEVER.some((pattern) => pattern.test(url.pathname))) return;
  event.respondWith(navigate(request, url));
});
