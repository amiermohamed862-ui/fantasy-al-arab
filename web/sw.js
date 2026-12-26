// service worker: بيدي فتحة تانية فورية من الكاش، وبيحدّث الداتا من الشبكة كل مرة.
// الأصول اللي اسمها فيه بصمة (main.HASH.js / chunk.HASH.js) عمرها ما بتتغير، فبتتخزن للأبد.
// index.html والداتا من الشبكة الأول عشان التحديث اليومي يوصل، والكاش بديل لو النت وقع.
const V = 'faa-v1';
const ASSETS = V + '-assets';
const DATA = V + '-data';
const SHELL = V + '-shell';

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.indexOf(V) !== 0).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

const isImmutable = (p) => /^\/(main|chunk|asset)\.[A-Za-z0-9]+\.(js|css)$/.test(p)
    || /^\/(crests|photos|leagues|fonts|icons)\//.test(p);

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                if (fresh && fresh.ok) {
                    const c = await caches.open(SHELL);
                    c.put('/', fresh.clone());
                }
                return fresh;
            } catch (e) {
                const hit = await caches.match('/');
                return hit || Response.error();
            }
        })());
        return;
    }

    if (url.pathname.indexOf('/data/') === 0) {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(req);
                if (fresh && fresh.ok) {
                    const c = await caches.open(DATA);
                    c.put(req, fresh.clone());
                }
                return fresh;
            } catch (e) {
                const hit = await caches.match(req);
                if (hit) return hit;
                throw e;
            }
        })());
        return;
    }

    if (isImmutable(url.pathname)) {
        event.respondWith((async () => {
            const hit = await caches.match(req);
            if (hit) return hit;
            const fresh = await fetch(req);
            if (fresh && fresh.ok) {
                const c = await caches.open(ASSETS);
                c.put(req, fresh.clone());
            }
            return fresh;
        })());
    }
});
