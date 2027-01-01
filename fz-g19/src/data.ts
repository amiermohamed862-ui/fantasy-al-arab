// الداتا بقت ملف لوحده (/data/liveData.js) بيتحمّل بالتوازي مع main.js بدل ما تبقى جوه الباندل،
// فالباندل بيصغر والصفحة الأولى بتبدأ أسرع. الملف بيتولّد في web/build.mjs.
const LIVE: any = (window as any).__LIVE__ || { leagues: [], egyptPlayers: [], generatedAt: '' };

export type Pos = 'GK' | 'DF' | 'MF' | 'FW';
export type Club = { id: string; name: string; tier: number };
export type Player = { id: string; name: string; nameEn?: string; pos: Pos; club: string; clubName: string; price: number; num?: number; pid?: string; posUnknown?: boolean;
    // مراجعة المراكز: مجموعة المركز النهائية (GK/DF/MF/FW)، وهل ينفع يختار، وإيه اللي كان قبل كده.
    posSelectable?: boolean; posChangedFrom?: Pos | null; posConfidence?: string | null;
    goals?: number | null; assists?: number | null; rating?: number | null; mv?: number | null };


// Real league data (Egyptian Premier League, season 2026/27) pulled from the
// dataset in liveData.json. Club ids stay the ones the crests and colours use.
const EGYPT = LIVE.leagues.find((l) => l.key === 'egypt')!;

// تاريخ آخر نسخة بيانات وصلت التطبيق، بيتكتب في الشاشات بدل تاريخ ثابت بيفضل قديم.
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
// تاريخ التوليد الخام زي ما السيرفر بيبعته — الريفريش بيقارن بيه يعرف إذا كان فيه بيانات أحدث.
export const DATA_GENERATED_AT: string = String((LIVE as { generatedAt?: string }).generatedAt || '');

export const DATA_DATE_AR = (() => {
    const d = new Date((LIVE as { generatedAt?: string }).generatedAt || '');
    if (Number.isNaN(d.getTime())) return '';
    const cairo = new Date(d.getTime() + 2 * 3600 * 1000);
    return `${cairo.getUTCDate()} ${AR_MONTHS[cairo.getUTCMonth()]} ${cairo.getUTCFullYear()}`;
})();

export const CLUBS: Club[] = EGYPT.table.map((row) => {
    const club = EGYPT.clubs.find((c) => c.id === row.clubId)!;
    return { id: club.appId || club.id, name: club.name, tier: row.rank <= 6 ? 1 : 2 };
});

// ترتيب الأندية في جدول الدوري: بيراميدز ١، الأهلي ٢، … (نفس ترتيب الداتا، مش ترتيب أبجدي).
export const CLUB_RANK: Record<string, number> = {};
EGYPT.table.forEach((row) => {
    const club = EGYPT.clubs.find((c) => c.id === row.clubId);
    if (club) CLUB_RANK[club.appId || club.id] = row.rank;
});

// ربط أندية التطبيق بأرقامها في 365scores، عشان البث اللحظي يعرف مين مين.
export const CLUB_365: Record<string, string> = {};
EGYPT.clubs.forEach((c) => { if (c.appId) CLUB_365[String(c.id)] = c.appId; });

// الدمج في بول اللاعبين بيغيّر pid بعض الصفوف (نفس اللاعب مسجل مرتين). التشكيلات
// المحفوظة على الأجهزة لسه على الـpid القديم، ودي الخريطة اللي بيلد الداتا بيبعتها
// (pidAliases) عشان التطبيق يحوّل القديم للجديد قبل الرسم — وإلا الخانة تفضل فاضية.
export const PID_ALIASES: Record<string, string> =
    ((LIVE as { pidAliases?: Record<string, string> }).pidAliases) || {};

export function remapPid(id: string): string {
    return PID_ALIASES[id] || id;
}

export const PLAYERS: Player[] = LIVE.egyptPlayers.map((p) => ({
    id: p.id,
    name: p.name,
    nameEn: (p as { nameEn?: string }).nameEn,
    pos: p.pos as Pos,
    club: p.club,
    clubName: p.clubName,
    price: p.price,
    num: p.num ?? undefined,
    pid: (p as { pid?: string }).pid,
    posUnknown: (p as { posUnknown?: boolean }).posUnknown === true,
    posSelectable: (p as { posSelectable?: boolean }).posSelectable !== false,
    posChangedFrom: ((p as { posChangedFrom?: string | null }).posChangedFrom || null) as Pos | null,
    posConfidence: (p as { posConfidence?: string | null }).posConfidence ?? null,
    goals: (p as { goals?: number | null }).goals ?? null,
    assists: (p as { assists?: number | null }).assists ?? null,
    rating: (p as { rating?: number | null }).rating ?? null,
    mv: (p as { mv?: number | null }).mv ?? null,
}));

// The Cairo calendar day of a kickoff, so "today" always means today in his timezone.
const CAIRO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
export function cairoDay(d: Date) {
    return CAIRO_DAY.format(d);
}

// Kickoff in Cairo wall-clock time, so a match card always shows when the match starts.
export function cairoTime(iso: string) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(iso));
    const h = Number(parts.find((x) => x.type === 'hour')?.value ?? '0') % 24;
    const m = parts.find((x) => x.type === 'minute')?.value ?? '00';
    const suffix = h < 12 ? 'ص' : 'م';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${suffix}`;
}

// The real upcoming fixtures, so the match cards carry true kickoff times. Every one is kept,
// so the list can open on today's matches and still reach the rest of the round.
export const FIXTURES: { id: string; home: string; away: string; at: string; round: number; time: string }[] =
    EGYPT.upcoming
        .filter((g) => g.homeApp && g.awayApp)
        .map((g) => ({
            id: `fx-${g.id}`, home: g.homeApp as string, away: g.awayApp as string,
            at: g.kickoff, round: g.round, time: cairoTime(g.kickoff),
        }));

// ---- Gameweeks: the round each fixture belongs to, straight from the same dataset.
export type GameweekFixture = {
    id: string; round: number; kickoff: string; home: string; away: string;
    homeGoals: number | null; awayGoals: number | null;
};
export type Gameweek = {
    round: number; fixtures: GameweekFixture[]; first: string; last: string;
    done: number; total: number;
};

function gameweekFixture(g: { id: string; round: number; kickoff: string; homeApp?: string | null; awayApp?: string | null; homeGoals: number | null; awayGoals: number | null }): GameweekFixture | null {
    if (!g.homeApp || !g.awayApp) return null;
    return { id: g.id, round: g.round, kickoff: g.kickoff, home: g.homeApp, away: g.awayApp, homeGoals: g.homeGoals, awayGoals: g.awayGoals };
}

export const GAMEWEEKS: Gameweek[] = (() => {
    const byRound = new Map<number, GameweekFixture[]>();
    for (const g of [...EGYPT.results, ...EGYPT.upcoming]) {
        const f = gameweekFixture(g as GameweekFixture & { homeApp?: string | null; awayApp?: string | null });
        if (!f) continue;
        const list = byRound.get(f.round) || [];
        if (!list.some((x) => x.id === f.id)) list.push(f);
        byRound.set(f.round, list);
    }
    return [...byRound.entries()]
        .map(([round, fixtures]) => {
            const sorted = fixtures.slice().sort((a, b) => a.kickoff.localeCompare(b.kickoff));
            const done = sorted.filter((f) => f.homeGoals !== null && f.awayGoals !== null).length;
            return { round, fixtures: sorted, first: sorted[0].kickoff, last: sorted[sorted.length - 1].kickoff, done, total: sorted.length };
        })
        .sort((a, b) => a.round - b.round);
})();
