// شعارات أندية برّه مصر، ملفات محلية في الباندل (144×144) — الصفحة ملهاش سيرفر ومبتعملش
// بحث حي على الإنترنت. كل نادي بيتطابق بالاسم العربي أو الإنجليزي أو اختصاراته.
// لإضافة نادي ناقص: حط ملف PNG اسمه <key>.png في public/crests وضيف سطر هنا. خلاص.

export type WorldClub = { key: string; ar: string[]; en: string[] };

export const WORLD_CLUBS: WorldClub[] = [
    { key: 'realmadrid', ar: ['ريال مدريد', 'ريال'], en: ['real madrid', 'realmadrid', 'rm'] },
    { key: 'barcelona', ar: ['برشلونة', 'بارسا', 'برشا'], en: ['barcelona', 'barca', 'fcb', 'fc barcelona'] },
    { key: 'atletico', ar: ['أتلتيكو مدريد', 'اتلتيكو مدريد', 'أتلتيكو'], en: ['atletico madrid', 'atletico', 'atleti'] },
    { key: 'mancity', ar: ['مانشستر سيتي', 'مان سيتي'], en: ['manchester city', 'man city', 'mancity', 'mcfc'] },
    { key: 'manutd', ar: ['مانشستر يونايتد', 'مان يونايتد'], en: ['manchester united', 'man united', 'manutd', 'man utd', 'mufc'] },
    { key: 'liverpool', ar: ['ليفربول'], en: ['liverpool', 'lfc'] },
    { key: 'arsenal', ar: ['أرسنال', 'ارسنال'], en: ['arsenal', 'afc'] },
    { key: 'chelsea', ar: ['تشيلسي', 'تشلسي'], en: ['chelsea', 'cfc'] },
    { key: 'tottenham', ar: ['توتنهام', 'توتنهام هوتسبير'], en: ['tottenham', 'tottenham hotspur', 'spurs', 'thfc'] },
    { key: 'bayern', ar: ['بايرن ميونخ', 'بايرن ميونيخ', 'بايرن'], en: ['bayern munich', 'bayern', 'fc bayern', 'fcb munich'] },
    { key: 'dortmund', ar: ['بوروسيا دورتموند', 'دورتموند'], en: ['borussia dortmund', 'dortmund', 'bvb'] },
    { key: 'psg', ar: ['باريس سان جيرمان', 'سان جيرمان'], en: ['paris saint germain', 'psg', 'paris sg'] },
    { key: 'juventus', ar: ['يوفنتوس', 'يوفي'], en: ['juventus', 'juve', 'juv'] },
    { key: 'inter', ar: ['إنتر ميلان', 'انتر ميلان', 'إنتر', 'انتر'], en: ['inter', 'inter milan', 'internazionale'] },
    { key: 'acmilan', ar: ['ميلان', 'إيه سي ميلان'], en: ['ac milan', 'milan', 'acm'] },
    { key: 'napoli', ar: ['نابولي'], en: ['napoli', 'ssc napoli'] },
    { key: 'benfica', ar: ['بنفيكا'], en: ['benfica', 'sl benfica'] },
    { key: 'porto', ar: ['بورتو'], en: ['porto', 'fc porto'] },
    { key: 'ajax', ar: ['أياكس', 'اياكس'], en: ['ajax', 'afc ajax'] },
    { key: 'galatasaray', ar: ['غلطة سراي', 'غلاطة سراي'], en: ['galatasaray', 'gala'] },
    { key: 'fenerbahce', ar: ['فنربخشة', 'فنرباتشه'], en: ['fenerbahce', 'fenerbahçe', 'fener'] },
    { key: 'besiktas', ar: ['بشكتاش'], en: ['besiktas', 'beşiktaş'] },
    { key: 'alhilal', ar: ['الهلال', 'الهلال السعودي'], en: ['al hilal', 'alhilal', 'hilal'] },
    { key: 'alnassr', ar: ['النصر', 'النصر السعودي'], en: ['al nassr', 'alnassr', 'nassr'] },
    { key: 'alahli_sa', ar: ['الأهلي السعودي', 'الاهلي السعودي'], en: ['al ahli saudi', 'al ahli', 'alahli'] },
    { key: 'alduhail', ar: ['الدحيل', 'لخويا'], en: ['al duhail', 'duhail', 'lekhiwya'] },
    { key: 'alsadd', ar: ['السد'], en: ['al sadd', 'sadd'] },
    { key: 'alain', ar: ['العين', 'العين الإماراتي'], en: ['al ain', 'alain'] },
    { key: 'aljazira', ar: ['الجزيرة'], en: ['al jazira', 'jazira'] },
    { key: 'esperance', ar: ['الترجي', 'الترجي التونسي'], en: ['esperance', 'est', 'esperance tunis'] },
    { key: 'raja', ar: ['الرجاء', 'الرجاء البيضاوي'], en: ['raja', 'raja casablanca', 'raja ca'] },
    { key: 'wydad', ar: ['الوداد', 'الوداد البيضاوي'], en: ['wydad', 'wydad casablanca', 'wac'] },
    { key: 'sundowns', ar: ['صن داونز', 'ماميلودي صن داونز'], en: ['sundowns', 'mamelodi sundowns'] },
];

const AR_FIX = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function norm(s: string) {
    return AR_FIX((s || '').toLowerCase())
        .replace(/[^\p{L}\p{N}]+/gu, '')
        .replace(/^(نادي|فريق)/u, '');
}

// English words that carry no identity in a typed name.
const NOISE = ['fc', 'cf', 'sc', 'afc', 'club', 'football', 'sporting', 'sport', 'sports'];

function normEn(s: string) {
    let t = norm(s);
    let changed = true;
    while (changed) {
        changed = false;
        for (const w of NOISE) {
            if (t.length > w.length && t.endsWith(w)) { t = t.slice(0, -w.length); changed = true; }
            if (t.length > w.length && t.startsWith(w)) { t = t.slice(w.length); changed = true; }
        }
    }
    return t;
}

const INDEX = new Map<string, string>();
WORLD_CLUBS.forEach((c) => {
    [c.key, ...c.ar, ...c.en].forEach((alias) => {
        INDEX.set(norm(alias), c.key);
        INDEX.set(normEn(alias), c.key);
    });
});

// The file the page can actually load: the viewer serves a revision's files with its token in the query.
function fileFor(key: string) {
    return `crests/${key}.png${typeof window === 'undefined' ? '' : window.location.search}`;
}

export function worldCrestFor(name: string): { key: string; src: string } | null {
    const raw = (name || '').trim();
    if (!raw) return null;
    const key = INDEX.get(norm(raw)) || INDEX.get(normEn(raw));
    if (!key) return null;
    return { key, src: fileFor(key) };
}

// Unknown club: the initials of what he typed, never an empty badge.
export function initialsFor(name: string) {
    const words = (name || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '؟';
    if (words.length === 1) return words[0].slice(0, 2);
    return `${words[0][0]}${words[1][0]}`;
}
