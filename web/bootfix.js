/* ===== إصلاح ذاتي وقت الفتح (بيتحقن inline في index.html و control.html) =====
   ليه inline؟ لأن أهم حالة هي إن الباندل نفسه ميوصلش — ساعتها أي كود جوه الباندل
   مش هيشتغل. السكربت ده بيلاحظ إن الشاشة مافتحتش، وبيمسح الـservice worker والكاش،
   بيصلّح أي مفتاح محفوظ بايظ (بنسخة .bak الأول)، وبيريلود مرة واحدة برقم جديد.
   الحد الأقصى محاولتين — بعدهم بيقف على شاشة عربية فيها «صلّح التطبيق» و«افتح نسخة احتياطية».
   الحد الأمين: بيصلّح كاش/نسخة قديمة/تخزين بايظ. عطل حقيقي في الكود مش بيتصلح من جوه. */
(function () {
    var ATT = 'fantasy-arab.bootfix.v1';
    var LOG = 'fantasy-arab.errors.v1';
    var MAX = 2;
    var WAIT = 10000;
    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
    function log(msg, where) {
        try {
            var raw = lsGet(LOG);
            var list = raw ? JSON.parse(raw) : [];
            if (!(list instanceof Array)) list = [];
            list.unshift({ at: new Date().toISOString(), msg: String(msg).slice(0, 300), where: String(where || 'bootfix').slice(0, 300) });
            lsSet(LOG, JSON.stringify(list.slice(0, 10)));
        } catch (e) {}
        try { console.warn('[faa]', msg); } catch (e) {}
    }
    function attempts() { return Number(lsGet(ATT) || '0') || 0; }
    function mounted() {
        var r = document.getElementById('root');
        if (!r || r.childElementCount === 0) return false;
        // شاشة التصليح أو شاشة الخطأ مش معناها إن التطبيق فتح — ممنوع نقول «تم الإصلاح»
        if (document.querySelector('[data-faa-repair]')) return false;
        return !document.querySelector('[data-faa-crash]');
    }
    var SHAPES = {
        'fantasy-arab.scout.v1': function (v) { return Object.prototype.toString.call(v) === '[object Array]'; },
        'fantasy-arab.scoutlineup.v1': function (v) { return !!v && typeof v === 'object' && Object.prototype.toString.call(v.xi) === '[object Array]' && Object.prototype.toString.call(v.bench) === '[object Array]'; },
        'fantasy-arab.squad.v1': function (v) { return !!v && typeof v === 'object' && Object.prototype.toString.call(v.ids) === '[object Array]'; },
        'fantasy-arab.extras.v1': function (v) { return Object.prototype.toString.call(v) === '[object Array]'; }
    };
    function healKeys() {
        var fixed = [];
        for (var k in SHAPES) {
            if (!Object.prototype.hasOwnProperty.call(SHAPES, k)) continue;
            var raw = lsGet(k);
            if (raw === null) continue;
            var val, bad = false;
            try { val = JSON.parse(raw); } catch (e) { bad = true; }
            if (!bad && SHAPES[k](val)) continue;
            lsSet(k + '.bak', raw);
            lsDel(k);
            fixed.push(k);
        }
        if (fixed.length) log('بيانات محفوظة بايظة اتصححت: ' + fixed.join(', ') + ' (النسخة في .bak)');
    }
    function restoreBackups() {
        var back = [];
        try {
            for (var i = localStorage.length - 1; i >= 0; i -= 1) {
                var k = localStorage.key(i);
                if (k && k.slice(-4) === '.bak') {
                    var raw = lsGet(k);
                    if (raw !== null) { lsSet(k.slice(0, -4), raw); back.push(k.slice(0, -4)); }
                }
            }
        } catch (e) {}
        if (back.length) log('رجّعنا نسخة احتياطية: ' + back.join(', '));
        location.reload();
    }
    function btn(text, bg, color, border, fn) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = 'width:100%;padding:12px;border-radius:12px;font:900 13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;'
            + 'margin-top:8px;background:' + bg + ';color:' + color + ';border:' + border + ';cursor:pointer';
        b.onclick = fn;
        return b;
    }
    function repairScreen(reason) {
        try {
            var root = document.getElementById('root') || document.body;
            var wrap = document.createElement('div');
            wrap.setAttribute('data-faa-repair', '1');
            wrap.dir = 'rtl';
            wrap.style.cssText = 'padding:26px 16px;min-height:100vh;background:#08090b;color:#eaf2f8;'
                + 'font-family:system-ui,-apple-system,"Segoe UI",sans-serif;direction:rtl';
            var card = document.createElement('div');
            card.style.cssText = 'max-width:420px;margin:0 auto;border:1px solid rgba(212,255,63,.35);border-radius:18px;padding:20px 16px;background:#101216';
            var h = document.createElement('p');
            h.textContent = 'التطبيق محتاج تصليح';
            h.style.cssText = 'margin:0 0 8px;font-size:16px;font-weight:800';
            var p = document.createElement('p');
            p.textContent = 'جرّبنا نصلّح التطبيق مرتين والمشكلة لسه. بياناتك كلها محفوظة ومش بنمسح حاجة.';
            p.style.cssText = 'margin:0 0 12px;font-size:12.5px;line-height:1.85;color:#9aa4b0;word-break:normal;overflow-wrap:break-word';
            var why = document.createElement('p');
            why.textContent = 'آخر سبب: ' + reason;
            why.style.cssText = 'margin:12px 0 0;font-size:10.5px;line-height:1.7;color:#6b7480';
            card.appendChild(h); card.appendChild(p);
            card.appendChild(btn('صلّح التطبيق', '#d4ff3f', '#0a0b0d', '0', function () { lsSet(ATT, '0'); repair('طلب من شاشة التصليح', true); }));
            card.appendChild(btn('افتح نسخة احتياطية', 'transparent', '#c7ced7', '1px solid #2a3038', restoreBackups));
            card.appendChild(why);
            wrap.appendChild(card);
            root.innerHTML = '';
            root.appendChild(wrap);
        } catch (e) {}
    }
    function repair(reason, force) {
        if (force) lsSet(ATT, '0');
        var n = attempts() + 1;
        lsSet(ATT, String(n));
        log('إصلاح ذاتي #' + n + ': ' + reason);
        var finished = false;
        var done = function () {
            if (finished) return;
            finished = true;
            healKeys();
            if (n <= MAX) {
                var u = location.href.split('#')[0].replace(/[?&](fix|v)=\d+/g, '');
                var sep = u.indexOf('?') >= 0 ? '&' : '?';
                location.replace(u + sep + 'fix=' + n + '&v=' + String(Date.now()).slice(-6));
                return;
            }
            repairScreen(reason);
        };
        var jobs = [];
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
                jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
                    for (var i = 0; i < rs.length; i += 1) rs[i].unregister();
                }));
            }
        } catch (e) {}
        try {
            if (window.caches && caches.keys) {
                jobs.push(caches.keys().then(function (ks) { for (var i = 0; i < ks.length; i += 1) caches.delete(ks[i]); }));
            }
        } catch (e) {}
        if (!jobs.length) { done(); return; }
        setTimeout(done, 1600);
        var all = Promise.all(jobs);
        if (all && all.then) all.then(done, done);
    }
    // حارس تحميل الملفات (chunks): لو نسخة قديمة من الصفحة بتطلب ملف مش موجود
    // (أشهر سبب للشاشة السودا بعد أي نشر) بنصلّح فورًا بدل ما نستنى الـ10 ثواني،
    // وبنجيب الصفحة من الشبكة برقم جديد + كاش نضيف — مرة واحدة لكل تحميل.
    var CHUNK_RE = /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Loading CSS chunk/i;
    var chunkTried = false;
    function chunkGuard(reason) {
        if (chunkTried) return;
        chunkTried = true;
        repair(reason);
    }
    try {
        window.addEventListener('error', function (e) {
            var t = e && e.target;
            if (t && t.tagName === 'SCRIPT') chunkGuard('ملف من التطبيق مش بيوصل: ' + String(t.src || '').slice(-70));
        }, true);
        window.addEventListener('unhandledrejection', function (e) {
            var r = e && e.reason;
            var m = String((r && (r.message || r)) || '');
            if (CHUNK_RE.test(m)) chunkGuard('استيراد فشل: ' + m.slice(0, 90));
        });
    } catch (e) { /* مفيش addEventListener */ }

    // رسالة «التطبيق جاهز» بعد إصلاح ناجح — مرة واحدة لكل إصلاح.
    var MSG_KEY = 'fantasy-arab.bootfix.msg.v1';
    function thanksToast(n) {
        try {
            if (lsGet(MSG_KEY) === String(n)) return;
            lsSet(MSG_KEY, String(n));
            var t = document.createElement('div');
            t.setAttribute('role', 'status');
            t.dir = 'rtl';
            t.textContent = 'التطبيق دلوقتي جاهز، تم إصلاح العطل ❤️';
            t.style.cssText = 'position:fixed;z-index:2147483000;inset-inline:10px;bottom:calc(70px + env(safe-area-inset-bottom));'
                + 'background:#101216;color:#eaf2f8;border:1px solid rgba(212,255,63,.45);border-radius:14px;'
                + 'padding:12px 14px;font:800 13px/1.7 system-ui,-apple-system,"Segoe UI",sans-serif;'
                + 'box-shadow:0 12px 30px rgba(0,0,0,.55);text-align:center;opacity:0;transition:opacity .35s';
            t.onclick = function () { t.style.opacity = '0'; setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 400); };
            document.body.appendChild(t);
            setTimeout(function () { t.style.opacity = '1'; }, 60);
            setTimeout(function () { t.style.opacity = '0'; setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 400); }, 7000);
        } catch (e) {}
    }
    // المراقبة: فتح سليم = #root فيه حاجة ومفيش كارت خطأ.
    var ok = false;
    var poll = setInterval(function () {
        if (mounted()) {
            ok = true;
            clearInterval(poll);
            clearTimeout(timer);
            var n = attempts();
            if (n > 0) thanksToast(n);
            setTimeout(function () { lsSet(ATT, '0'); }, 4000);
        }
    }, 300);
    var timer = setTimeout(function () {
        if (ok || mounted()) return;
        clearInterval(poll);
        if (document.readyState !== 'complete') {
            setTimeout(function () { if (!mounted()) repair('الصفحة لسه بتحمّل والشاشة مافتحتش'); }, 6000);
            return;
        }
        repair('الشاشة ما فتحتش في ' + Math.round(WAIT / 1000) + ' ثواني');
    }, WAIT);
})();
