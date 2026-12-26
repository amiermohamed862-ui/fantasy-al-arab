// service worker بسيط ومتحفظ: مش بيتدخل في تحميل الصفحة نفسها خالص.
// اللي بيعمله: الأصول اللي اسمها فيه بصمة (main.HASH.js / chunk.HASH.js / صور / فونت)
// بتتخزن من أول مرة، فالفتحة التانية بتجيبها من الكاش على طول. الداتا من الشبكة الأول
// والكاش بديل لو النت وقع. الصفحة (index.html) مالهاش علاقة بالـworker: المتصفح بيجيبها
// من الشبكة زي أي موقع عادي، عشان أي تحديث جديد يوصل من غير ما حد يعمل حاجة.
const V = 'faa-v2';
const ASSETS = V + '-assets';
const DATA = V + '-data';

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.indexOf(V) !== 0).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

// المسار ممكن يكون تحت مجلد المشروع (GitHub Pages) — بنشيل البادئة قبل المطابقة
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const strip = (p) => (BASE && p.indexOf(BASE) === 0 ? p.slice(BASE.length) || '/' : p);
const isImmutable = (p) => /^\/(main|chunk|asset)\.[A-Za-z0-9]+\.(js|css)$/.test(strip(p))
    || /^\/(crests|photos|leagues|fonts|icons|sounds)\//.test(strip(p));

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (url.origin !== self.location.origin) return;
    if (req.mode === 'navigate') return;          // الصفحة نفسها: المتصفح بيتصرف لوحده
    if (req.destination === 'document') return;

    const safe = (p) => p.catch(() => new Response('', { status: 504, statusText: 'offline' }));

    if (strip(url.pathname).indexOf('/data/') === 0) {
        event.respondWith(safe((async () => {
            try {
                const fresh = await fetch(url.href, { credentials: 'same-origin' });
                if (fresh && fresh.ok) {
                    const c = await caches.open(DATA);
                    c.put(url.href, fresh.clone());
                }
                return fresh;
            } catch (e) {
                const hit = await caches.match(url.href);
                if (hit) return hit;
                throw e;
            }
        })()));
        return;
    }

    if (isImmutable(url.pathname)) {
        event.respondWith(safe((async () => {
            const hit = await caches.match(url.href);
            if (hit) return hit;
            const fresh = await fetch(url.href, { credentials: 'same-origin' });
            if (fresh && fresh.ok) {
                const c = await caches.open(ASSETS);
                c.put(url.href, fresh.clone());
            }
            return fresh;
        })()));
    }
});
