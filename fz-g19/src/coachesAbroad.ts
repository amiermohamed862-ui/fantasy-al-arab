// ===== مدربين مصريين شغالين بره مصر =====
// الداتا بتيجي من ملف واحد بيحطه agent البحث: data/coaches-egypt-abroad.json
// (بيتقرأ وقت التشغيل، فلو الملف لسه مش موجود الشاشة بتقول «لسه بيتم تجميع الأسماء»
// ومافيش أي اختراع). أي حقل ناقص بيظهر «غير متوفر» في الملف.
import type { CoachProfile, CoachStop } from './coachesProfiles';

export type AbroadStop = {
    club?: string | null; role?: string | null; matches?: number | null;
    from_season?: string | null; to_season?: string | null;
    from_date?: string | null; to_date?: string | null; ppm?: string | null;
};
export type AbroadCoach = {
    name?: string | null; club?: string | null; country?: string | null; league?: string | null;
    style?: string | null; age?: number | null; appointed?: string | null; contract_until?: string | null;
    formation?: string | null; notes?: string | null; source_url?: string | null;
    previous?: AbroadStop[] | null; trophies?: { title?: string | null; count?: number | null }[] | null;
    /** 'weak' = الاسم مصدره ضعيف ومحتاج تأكيد (بيتعرض بملاحظة، مش بيتشال) */
    confidence?: string | null;
};
export type AbroadFile = {
    generated_at?: string | null; source?: string | null;
    coaches?: AbroadCoach[] | null;
    /** اللي اشتغلوا بره وانتهت تجربتهم — بيتعرضوا في قسم صغير تحت */
    former?: AbroadCoach[] | null;
};
export type AbroadData = { list: AbroadCoach[]; former: AbroadCoach[]; at: string | null; source: string | null };
export function isWeak(a: AbroadCoach): boolean { return (a.confidence || '').toLowerCase() === 'weak'; }

const URL_JSON = 'data/coaches-egypt-abroad.json';

function clean(s: unknown): string | null {
    if (typeof s !== 'string') return null;
    const t = s.trim();
    return t ? t : null;
}
function num(v: unknown): number | null {
    return typeof v === 'number' && isFinite(v) ? v : null;
}

/** بيقرا الملف من الشبكة. أي فشل (ملف مش موجود/شبكة) = قايمة فاضية، مش خطأ. */
export async function loadAbroad(): Promise<AbroadData> {
    // المسار بيتحسب من الصفحة نفسها: على GitHub Pages الموقع تحت /fantasy-al-arab/،
    // وعلى Netlify على الجذر — والحالتين بيشتغلوا بنفس السطر.
    let url = URL_JSON;
    try { url = new URL(URL_JSON, window.location.href).href; } catch (e) { url = URL_JSON; }
    try {
        const res = await fetch(`${url}?v=${Math.floor(Date.now() / 3600000)}`, { cache: 'no-store' });
        if (!res.ok) return { list: [], former: [], at: null, source: null };
        const raw = (await res.json()) as AbroadFile | AbroadCoach[];
        const list = Array.isArray(raw) ? raw : (raw.coaches || []);
        const rows = (Array.isArray(list) ? list : []).filter((c) => c && clean(c.name));
        const old = Array.isArray(raw) ? [] : (raw.former || []);
        return {
            list: rows,
            former: (Array.isArray(old) ? old : []).filter((c) => c && clean(c.name)),
            at: Array.isArray(raw) ? null : clean(raw.generated_at),
            source: Array.isArray(raw) ? null : clean(raw.source),
        };
    } catch (e) {
        return { list: [], former: [], at: null, source: null };
    }
}

/** تحويل صف «بالخارج» لملف مدرب بنفس شكل باقي الملفات — الناقص null والشاشة بتكتب «غير متوفر». */
export function abroadProfile(a: AbroadCoach): CoachProfile {
    const stops: CoachStop[] = (a.previous || []).filter((s) => s && clean(s.club)).map((s) => ({
        club: clean(s.club) || '',
        role: clean(s.role),
        matches: num(s.matches),
        ppm: clean(s.ppm),
        from_date: clean(s.from_date),
        to_date: clean(s.to_date),
        from_season: clean(s.from_season),
        to_season: clean(s.to_season),
    }));
    const where = [clean(a.club), clean(a.league), clean(a.country)].filter(Boolean).join(' · ');
    return {
        coach: clean(a.name) || '',
        club: where || '',
        nationality: 'مصري',
        age: num(a.age),
        appointed: clean(a.appointed),
        contract_until: clean(a.contract_until),
        formation: clean(a.formation),
        season: null,
        seasonTotal: null,
        seasonLeague: null,
        careerMatches: null,
        careerWins: null,
        careerDraws: null,
        careerLosses: null,
        recordNote: 'السجل الرقمي للمدرب ده مش منشور في المصادر اللي عندنا، فمفيش أرقام هنا.',
        style: clean(a.style) ? { text: clean(a.style) as string, quote: null, date: null } : null,
        trophies: (a.trophies || []).filter((t) => t && clean(t.title)).map((t) => ({ title: clean(t.title) as string, count: num(t.count) })),
        previous: stops,
        notes: isWeak(a) ? `مصدر الاسم غير مؤكد ومحتاج تأكيد.${clean(a.notes) ? ' ' + clean(a.notes) : ''}` : clean(a.notes),
    };
}
