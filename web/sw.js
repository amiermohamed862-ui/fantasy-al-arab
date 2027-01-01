// service worker للإشعارات بس — من غير أي كاش للـJS أو الصفحة.
// (الكاش القديم كان بيسيب نسخة قديمة من التطبيق على الأجهزة، فاتشال خلاص.)
//
// مشكلة ١/١: أجهزة فيها worker قديم (قبل ٢٦ ديسمبر) كانت بتفضل تخدم نسخة قديمة من
// الصفحة والـJS، فالرابط يبان «مبيفتحش». فالـworker بقى بيصلّح نفسه:
//   • يستلم الشغل فورًا (install) ومش بيستنى الصفحات القديمة تقفل،
//   • يمسح كل الكاشات القديمة أول ما يشتغل (activate)،
//   • يمسك الصفحات المفتوحة على طول (clients.claim)،
//   • يسأل كل صفحة مفتوحة «إنت نسخة إيه؟»؛ الصفحة اللي مش بترد (يعني صفحة قديمة
//     متخزّنة من قبل الإصلاح) بيتعملها navigate لنسخة الشبكة — من غير ما أمير يعمل حاجة.
// رقم البيلد ده بيتحط وقت البيلد مكان __SWV__ في الملف وفي الصفحة، فالمقارنة تبقى دقيقة.
const SW_V = '__SWV__';

self.addEventListener('install', () => { self.skipWaiting(); });

// بنسأل صفحة عن نسختها؛ مفيش رد = صفحة قديمة.
function askVersion(client, ms) {
    return new Promise((resolve) => {
        let done = false;
        const ch = new MessageChannel();
        const timer = setTimeout(() => { if (!done) { done = true; resolve(null); } }, ms);
        ch.port1.onmessage = (e) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(e.data && e.data.v ? String(e.data.v) : null);
        };
        try { client.postMessage({ type: 'faa-sw-version' }, [ch.port2]); }
        catch (err) { clearTimeout(timer); resolve(null); }
    });
}

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        // أي كاش قديم بيتشال بالكامل — مفيش أي حاجة مخزّنة من نسخة سابقة.
        try {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
        } catch (e) { /* مفيش كاش أصلًا */ }
        await self.clients.claim();
        try {
            const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            for (const c of all) {
                let v = await askVersion(c, 1000);
                if (!v) v = await askVersion(c, 1000); // فرصة تانية للصفحات اللي لسه بتفتح
                if (!v) {
                    // صفحة قديمة من قبل الإصلاح: بنجيبها من الشبكة بالمرة.
                    try { await c.navigate(c.url); } catch (e) { /* مش قابلة للتنقل */ }
                }
            }
        } catch (e) { /* مفيش عملاء */ }
    })());
});

// الصفحة بتطلب من الـworker يستلم الشغل فورًا لو كان مستني (نسخة جديدة اتسجلت).
self.addEventListener('message', (event) => {
    const d = event.data || {};
    if (d.type === 'faa-skip-waiting') self.skipWaiting();
});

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
