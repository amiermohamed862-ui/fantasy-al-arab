// إحصائيات اللاعبين في الماتشات: الطبقة اللي بتربط صفوف الفيد (365Scores) بلاعبينا.
// الملف matchstats.json متولّد بـadapter3.py من:
//   game.homeCompetitor.lineups.members[].stats + game.awayCompetitor.lineups.members[].stats
//   + الأحداث (الكروت، الأهداف العكسية).
// الربط بالاسم الإنجليزي/العربي مع النادي، والأسماء اللي اتطابقت بالتقريب اتراجعت واحدة واحدة.
// اللي مش في طبقة القوائم بيتساب بره — مش بنخمّن ربط.
// الأهداف المستقبَلة بتتاخد من نتيجة الماتش (نتيجة الخصم) لكل لاعب في الفريق، مش من عمود الحارس.
import FEED from './matchstats.json';
import { MatchStats, PPos, playerPoints } from './pointcalc';

type FeedRow = {
    id: string; min: number | null; g: number; pg: number; a: number;
    gc: number | null; ps: number | null; y: number; r: number; og: number; mp: number;
};
type FeedMatch = {
    gameId: number; kickoff: string | null; home: string; away: string;
    homeScore: number | null; awayScore: number | null; players: FeedRow[];
};
type FeedRound = { league: string; round: number; matches: FeedMatch[] };

const ROUNDS: FeedRound[] = (FEED as unknown as { rounds: FeedRound[] }).rounds;

export const FEED_GENERATED_AT: string = (FEED as unknown as { generatedAt?: string }).generatedAt || '';
export const FEED_EVENTS_COMPLETE: boolean = (FEED as unknown as { eventsComplete?: boolean }).eventsComplete === true;

export const STAT_SOURCES: { id: string; label: string; source: string }[] = [
    { id: 'minutes', label: 'الدقايق', source: 'إحصائيات اللاعب في الماتش' },
    { id: 'goals', label: 'الأهداف وأهداف الجزاء', source: 'إحصائيات اللاعب في الماتش (الجزاء منفصلة وبتتجمع)' },
    { id: 'assists', label: 'الصناعة', source: 'إحصائيات اللاعب في الماتش' },
    { id: 'clean', label: 'نظافة الشباك والأهداف المستقبَلة', source: 'دقايق اللاعب + نتيجة الماتش (نتيجة الخصم)' },
    { id: 'penSave', label: 'تصدي ركلة الجزاء', source: 'إحصائيات اللاعب في الماتش' },
    { id: 'cards', label: 'الكروت والأهداف العكسية', source: 'قايمة أحداث الماتش' },
    { id: 'penMiss', label: 'إهدار ركلة جزاء', source: 'قايمة أحداث الماتش — مفيش حدث «جزاء مهدر» يعني صفر' },
];

function toStats(r: FeedRow): MatchStats {
    return {
        minutes: r.min,
        goals: r.g,
        penaltyGoals: r.pg,
        assists: r.a,
        goalsConceded: r.gc,
        penaltiesSaved: r.ps,
        penaltiesMissed: r.mp,
        yellow: r.y,
        red: r.r,
        ownGoals: r.og,
    };
}

// قاعدة أمير (٢٦ ديسمبر): مفيش نقاط للاعب غير بعد ما ماتشه يخلص.
// صافرة النهاية = ٩٠ دقيقة + الوقت بدل الضائع + البريك، فبنستنى ١٣٠ دقيقة من ضربة البداية.
export const MATCH_FINISH_MS = 130 * 60 * 1000;
function finished(m: FeedMatch, now: number) {
    const t = m.kickoff ? Date.parse(m.kickoff) : NaN;
    // ماتش من غير موعد معروف مبيتحسبش لحد ما نتأكد إنه خلص.
    return Number.isFinite(t) && now >= t + MATCH_FINISH_MS;
}

export type RoundFeed = {
    matches: number;      // الماتشات اللي خلصت
    pending: number;      // ماتشات لسه ما خلصتش (نقاط لاعبينها مش بتتحسب)
    players: number;
    stats: { playerId: string; matchId: string; stats: MatchStats }[];
    /** الأندية اللي ماتشها خلص في الجولة. */
    clubsPlayed: string[];
    /** أندية ماتشها لسه ما خلصش — نقاط لاعبيها بتظهر «—» لحد صافرة النهاية. */
    pendingClubs: string[];
};

// إحصائيات كل لاعب في الجولة، مقسومة على الماتشات.
export function roundFeed(league: string, round: number, now: number = Date.now()): RoundFeed | undefined {
    const r = ROUNDS.find((x) => x.league === league && x.round === round);
    if (!r) return undefined;
    const stats: RoundFeed['stats'] = [];
    const clubs = new Set<string>();
    const pendClubs = new Set<string>();
    let done = 0;
    let pending = 0;
    for (const m of r.matches) {
        if (!finished(m, now)) {
            pending += 1;
            pendClubs.add(m.home);
            pendClubs.add(m.away);
            continue;
        }
        done += 1;
        clubs.add(m.home);
        clubs.add(m.away);
        for (const p of m.players) stats.push({ playerId: p.id, matchId: String(m.gameId), stats: toStats(p) });
    }
    return {
        matches: done,
        pending,
        players: stats.length,
        stats,
        clubsPlayed: [...clubs],
        pendingClubs: [...pendClubs].filter((c) => !clubs.has(c)),
    };
}

export function hasRoundFeed(league: string, round: number): boolean {
    return ROUNDS.some((x) => x.league === league && x.round === round);
}

/** اللاعبين اللي عندهم إحصائيات في الجولة (مفيد لمعرفة مين لسه مستني ماتشه). */
export function playersWithStats(league: string, round: number): Set<string> {
    const f = roundFeed(league, round);
    return new Set(f ? f.stats.map((s) => s.playerId) : []);
}

export type PlayerRoundPoints = { value: number | null; reason: string };

// نقاط كل لاعب في الجولة، ومعاها سبب «—» لو مفيش رقم.
// «مركزه مش معروف» غير «ماتشه لسه ما خلصش» غير «فيه خانة ناقصة» — كل واحد ليه سبب مكتوب.
export function roundPointsByPlayer(league: string, round: number, players: { id: string; pos: PPos }[], roundFinished = false): Map<string, PlayerRoundPoints> {
    const out = new Map<string, PlayerRoundPoints>();
    const f = roundFeed(league, round);
    if (!f) return out;
    const mine = new Map<string, MatchStats[]>();
    for (const s of f.stats) {
        const list = mine.get(s.playerId) || [];
        list.push(s.stats);
        mine.set(s.playerId, list);
    }
    for (const p of players) {
        const list = mine.get(p.id);
        if (!list || list.length === 0) {
            if (roundFinished) out.set(p.id, { value: 0, reason: 'ملعبش في الجولة' });
            else out.set(p.id, { value: null, reason: p.pos === 'UNK' ? 'مركزه مش معروف' : 'ماتشه في الجولة لسه ما خلصش' });
            continue;
        }
        const pts = list.map((st) => playerPoints(st, p.pos).points);
        if (pts.some((x) => x === null)) {
            out.set(p.id, { value: null, reason: p.pos === 'UNK' ? 'مركزه مش معروف' : 'فيه خانة في إحصائياته لسه من غير مصدر' });
            continue;
        }
        out.set(p.id, { value: pts.reduce((a, b) => a + (b ?? 0), 0), reason: '' });
    }
    return out;
}

// كروت حمرا في الجولة: كل لاعب أخد طرد، عشان «غيابات الجولة» تتعلم لوحدها.
// الحقل r في صف اللاعب هو عدد الكروت الحمرا في الماتش.
export type RedCard = { playerId: string; matchId: string; kickoff: string | null };

export function redCardsInRound(league: string, round: number): RedCard[] {
    const r = ROUNDS.find((x) => x.league === league && x.round === round);
    if (!r) return [];
    const out: RedCard[] = [];
    for (const m of r.matches) {
        for (const p of m.players) {
            if (p.r > 0) out.push({ playerId: p.id, matchId: String(m.gameId), kickoff: m.kickoff });
        }
    }
    return out;
}
