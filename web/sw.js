// service worker للإشعارات بس — من غير أي كاش للـJS أو الصفحة.
// (الكاش القديم كان بيسيب نسخة قديمة من التطبيق على الأجهزة، فاتشال خلاص.)
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });

// الضغط على الإشعار: بيفتح التطبيق على الشاشة اللي تخص الإشعار.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const tab = (event.notification.data && event.notification.data.tab) || 'mine';
    const scope = self.registration.scope;
    event.waitUntil((async () => {
        const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of all) {
            if (c.url.indexOf(scope) === 0) {
                try { c.postMessage({ type: 'faa-open-tab', tab }); } catch (e) { /* عميل قديم */ }
                return c.focus();
            }
        }
        const url = new URL(scope);
        url.searchParams.set('tab', tab);
        return self.clients.openWindow(url.href);
    })());
});

// إشعار جاي من السيرفر (Web Push) — بيتعرض فورًا من غير أي شبكة.
// مهم: showNotification لازم تتنادى على كل push. على iOS لو الـservice worker استلم
// push وما عرضش إشعار، النظام بيلغي إذن الإشعارات للتطبيق نهائيًا.
self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
    const scope = self.registration.scope; // /fantasy-al-arab/ أو /
    const options = {
        body: typeof data.body === 'string' ? data.body : '',
        icon: scope + 'icons/icon-192.png',
        badge: scope + 'icons/icon-96.png',
        tag: typeof data.tag === 'string' ? data.tag : 'faa',
        renotify: false,
        dir: 'rtl',
        lang: 'ar',
        data: data.data && typeof data.data === 'object' ? data.data : { tab: 'points' },
    };
    event.waitUntil(self.registration.showNotification(
        typeof data.title === 'string' && data.title ? data.title : 'فانتزي العرب',
        options,
    ));
});
