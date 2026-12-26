// موسيقى كل دوري: ١٠ ثواني، ١٦٠k، جوه التطبيق نفسه (public/sounds) مش لينك خارجي.
// المصرية = التراك اللي أمير بعته. السعودية والمغربية تراكين مختلفين، كل واحد بطابع مختلف.
// المتصفح بيمنع الصوت قبل أول تفاعل، فبنحمّل الملف بعد أول رسم وبنجهّزه،
// وبنشغّله عند فتح/تبديل الدوري لو الصوت مسموح؛ ولو المتصفح رفض، بيتشغّل مع أول لمسة.
const TRACKS: Record<string, string> = {
    egypt: '/sounds/egypt.mp3',
    saudi: '/sounds/saudi.mp3',
    morocco: '/sounds/morocco.mp3',
};

// الـ?lease بتاع نسخة الملف لازم يمشي مع الطلب زي الصور، وإلا الملف بيرفضه.
const Q = typeof window === 'undefined' ? '' : window.location.search;

const cache: Record<string, HTMLAudioElement> = {};
let current = '';

function make(league: string): HTMLAudioElement | null {
    const src = TRACKS[league];
    if (!src) return null;
    try {
        const a = new Audio(src + Q);
        a.preload = 'auto';
        a.volume = 1;
        return a;
    } catch (e) {
        return null;
    }
}

// الصوت كامل من غير أي fade أو قطع: الملف نفسه فيه الفيد في آخر ٦٠ مللي،
// والموسيقى بتكمل لحد آخره (ended) — مفيش مؤقت بيوقفها ولا تنقل بين التابات بيقطعها.
// تحميل هادي بعد أول رسم: كل ملف ~٢٠٠ كيلوبايت، فمش بيأثر على الفتحة الأولى.
export function preloadLeagueIntro(league: string) {
    if (typeof window === 'undefined' || !league || cache[league]) return;
    const a = make(league);
    if (!a) return;
    cache[league] = a;
    try { a.load(); } catch (e) { /* المتصفح رفض التحميل المسبق */ }
}

// بترجع true لو الموسيقى اتشغّلت فعلًا. مش بتعيد نفس الدوري لو هو شغال،
// وبتحترم زرار الصوت: لو مقفول مفيش موسيقى.
export function playLeagueIntro(league: string, on: boolean): boolean {
    if (typeof window === 'undefined' || !on || !league) return false;
    if (!TRACKS[league]) return false;
    if (current === league) return false;
    stopLeagueIntro();
    if (!cache[league]) cache[league] = make(league) as HTMLAudioElement;
    const el = cache[league];
    if (!el) return false;
    current = league;
    try {
        el.currentTime = 0;
        const p = el.play();
        if (p && typeof p.catch === 'function') {
            // لو المتصفح رفض (autoplay قبل أول تفاعل) بنفضّي الحالة عشان أول لمسة تشغّلها.
            p.catch(() => { if (current === league) current = ''; });
        }
        return true;
    } catch (e) {
        return false;
    }
}

export function stopLeagueIntro() {
    Object.keys(cache).forEach((k) => {
        const el = cache[k];
        if (el) { try { el.pause(); el.currentTime = 0; } catch (e) { /* مفيش صوت شغال */ } }
    });
    current = '';
}
