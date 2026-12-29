// موسيقى كل دوري: ١٠ ثواني، ١٦٠k، جوه التطبيق نفسه (public/sounds) مش لينك خارجي.
// المصرية = التراك اللي أمير بعته. السعودية والمغربية تراكين مختلفين، كل واحد بطابع مختلف.
//
// المشغّل واحد وثابت طول عمر التطبيق: عنصر <audio> واحد بيتحط في App بره شجرة الشاشات،
// فالتنقّل بين التابات أو الدخول لابداع والرجوع مش بيعمل unmount ولا إعادة تشغيل للصوت.
// والملف بيتحمّل كامل مرة واحدة كـblob وبعدها التشغيل من الذاكرة — مفيش buffering ولا قطع.
// المتصفح بيمنع الصوت قبل أول تفاعل، فلو رفض التشغيل بيرجع يتشغّل مع أول لمسة.
const TRACKS: Record<string, string> = {
    egypt: '/sounds/egypt.mp3',
    saudi: '/sounds/saudi.mp3',
    morocco: '/sounds/morocco.mp3',
};

// الـ?lease بتاع نسخة الملف لازم يمشي مع الطلب زي الصور، وإلا الملف بيرفضه.
const Q = typeof window === 'undefined' ? '' : window.location.search;

let player: HTMLAudioElement | null = null;
let current = '';
const blobUrl: Record<string, string> = {};
const fetching: Record<string, Promise<string | null>> = {};

// App بيمرّر عنصر الصوت الوحيد (بره الشاشات) من أول رسم.
export function attachMusicPlayer(el: HTMLAudioElement | null) {
    if (!el) return;
    try { el.preload = 'auto'; } catch (e) { /* مش مهم */ }
    el.setAttribute('data-fz-music', '1');
    player = el;
}

// احتياطي: لو الصوت اتطلب قبل ما App يركّبه، بنعمل عنصر مخفي واحد ونستخدمه هو كمان.
function getPlayer(): HTMLAudioElement | null {
    if (player) return player;
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    try {
        const a = document.createElement('audio');
        a.preload = 'auto';
        a.setAttribute('data-fz-music', '1');
        a.style.display = 'none';
        document.body.appendChild(a);
        player = a;
        return a;
    } catch (e) {
        return null;
    }
}

// تحميل الملف كامل مرة واحدة كـblob: بعد كده التشغيل من الذاكرة، مفيش نت ولا انتظار ولا قطع.
function blobFor(league: string): Promise<string | null> {
    if (blobUrl[league]) return Promise.resolve(blobUrl[league]);
    if (fetching[league]) return fetching[league];
    const src = TRACKS[league];
    if (!src || typeof fetch !== 'function') return Promise.resolve(null);
    fetching[league] = fetch(src + Q, { cache: 'force-cache' })
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('http ' + r.status))))
        .then((b) => { const u = URL.createObjectURL(b); blobUrl[league] = u; return u; })
        .catch(() => null);
    return fetching[league];
}

// تحميل هادي بعد أول رسم: كل ملف ~٢٠٠ كيلوبايت، فمش بيأثر على الفتحة الأولى.
export function preloadLeagueIntro(league: string) {
    if (typeof window === 'undefined' || !league || !TRACKS[league]) return;
    getPlayer();
    blobFor(league);
}

// بترجع true لو الموسيقى اتشغّلت فعلًا. مش بتعيد نفس الدوري لو هو شغال،
// وبتحترم زرار الصوت: لو مقفول مفيش موسيقى.
export function playLeagueIntro(league: string, on: boolean): boolean {
    if (typeof window === 'undefined' || !on || !league || !TRACKS[league]) return false;
    if (current === league) return false;
    stopLeagueIntro();
    const a = getPlayer();
    if (!a) return false;
    current = league;
    try {
        a.src = blobUrl[league] || (TRACKS[league] + Q);
    } catch (e) {
        current = '';
        return false;
    }
    try { a.currentTime = 0; } catch (e) { /* لسه بيحمّل */ }
    try {
        const p = a.play();
        if (p && typeof p.catch === 'function') {
            // لو المتصفح رفض (autoplay قبل أول تفاعل) بنفضّي الحالة عشان أول لمسة تشغّلها.
            p.catch(() => { if (current === league) current = ''; });
        }
    } catch (e) {
        current = '';
        return false;
    }
    // لو الملف لسه بيتحمّل: التشغيل بيكمل من الشبكة، والـblob بيتحفظ للمرة الجاية من غير ما نقطع اللي شغال.
    if (!blobUrl[league]) blobFor(league);
    return true;
}

export function stopLeagueIntro() {
    current = '';
    if (!player) return;
    try { player.pause(); player.currentTime = 0; } catch (e) { /* مفيش صوت شغال */ }
}
