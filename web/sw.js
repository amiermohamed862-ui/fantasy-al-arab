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
