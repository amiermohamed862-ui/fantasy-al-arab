// صفارة الافتتاح: التسجيل اللي أمير اختاره (public/sounds/whistle.mp3).
// المتصفح بيمنع الصوت قبل أول تفاعل، فبنحمّل الملف بعد أول رسم وبنشغّله مرة واحدة
// أول ما المستخدم يلمس الشاشة — مش أوتوماتيك، ومش مع كل دوسة.
// المسار بيتحول لمجلد المشروع على GitHub Pages وقت البيلد، والـ?lease بتاع نسخة الملف
// لازم يمشي مع الطلب زي الصور، وإلا الملف بيرفضه.
const SRC = '/sounds/whistle.mp3' + (typeof window === 'undefined' ? '' : window.location.search);

let el: HTMLAudioElement | null = null;
let played = false;

function make() {
    try {
        const a = new Audio(SRC);
        a.preload = 'auto';
        a.volume = 0.9;
        return a;
    } catch (e) {
        return null;
    }
}

// تحميل هادي بعد أول رسم: الملف ٢٢ كيلوبايت، فمش بيأثر على الفتحة الأولى.
export function preloadOpeningSound() {
    if (typeof window === 'undefined' || el) return;
    el = make();
    if (el) { try { el.load(); } catch (e) { /* المتصفح رفض التحميل المسبق */ } }
}

// بترجع true لو الصوت اتشغّل فعلًا. لو مكتوم أو اتشغّل قبل كده في نفس الفتحة، مش بتعمل حاجة.
export function playOpeningSound(on: boolean): boolean {
    if (typeof window === 'undefined' || !on || played) return false;
    played = true;
    if (!el) el = make();
    if (!el) return false;
    try {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => undefined);
        return true;
    } catch (e) {
        return false;
    }
}

// بيتنادى من زرار الكتم: الصوت يشتغل تاني بعد ما يتفتح، ولو المستخدم قفله يفضل مقفول.
export function stopOpeningSound() {
    if (el) { try { el.pause(); el.currentTime = 0; } catch (e) { /* مفيش صوت شغال */ } }
}
