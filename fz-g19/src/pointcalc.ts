// نقاط اللاعب: جدول أمير حرفيًا، دالة نقية على إحصائيات لاعب في ماتش واحد.
// الجدول نفسه موجود في scoring.ts (SCORE_ROWS) وده اللي بيتعرض في تاب «نقاطي».
// القواعد اللي بتيجي من رسالة ٢٤ ديسمبر ٢٠٢٦:
//   مشاركة ١ · أكتر من ٦٠ دقيقة ٢ (٦٠ بالظبط مش داخلة) · هدف حارس ٧ مدافع ٦ وسط ٥ مهاجم ٤
//   وأهداف الجزاء بتتحسب هدف عادي (الفيد بيبعتها منفصلة فبتتجمع) · صناعة ٣
//   نظافة شباك ٤ للحارس والمدافع، وتُشتق: ٦٠ دقيقة أو أكتر وصفر أهداف مستقبَلة
//   تصدي جزاء ٥ · استقبال هدف -١ للحارس والمدافع
//   إهدار جزاء -٢ · أصفر -١ · أحمر -٣ · عكسي -٢
// إهدار الجزاء والكروت والهدف العكسي مش في الفيد، فبتفضل null («—») ومبتتحولش صفر.
// أي خانة مصدرها null بتخلي مجموع الماتش null كمان: مفيش رقم ناقص بيتعرض كأنه كامل.
import { Pos } from './data';

export type PPos = Pos | 'UNK';

export type MatchStats = {
    minutes?: number | null;
    goals?: number | null;           // أهداف من اللعب (من غير الجزاء)
    penaltyGoals?: number | null;    // الفيد بيبعتها منفصلة، وبتتجمع على الأهداف
    assists?: number | null;
    goalsConceded?: number | null;
    penaltiesSaved?: number | null;
    penaltiesMissed?: number | null; // مش في الفيد → null
    yellow?: number | null;          // مش في الفيد → null
    red?: number | null;             // مش في الفيد → null
    ownGoals?: number | null;        // مش في الفيد → null
};

export type CellState = 'scored' | 'zero' | 'na' | 'missing';
export type PointCell = { id: string; label: string; count: number | null; value: number | null; state: CellState };
export type MatchPoints = { points: number | null; cells: PointCell[]; missing: string[]; na: string[] };

const GOAL_UNIT: Record<PPos, number | null> = { GK: 7, DF: 6, MF: 5, FW: 4, UNK: null };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// نقاط لاعب في ماتش واحد.
export function playerPoints(stats: MatchStats, position: PPos): MatchPoints {
    const cells: PointCell[] = [];
    const missing: string[] = [];
    const na: string[] = [];

    const push = (id: string, label: string, unit: number | null, count: number | null, applicable = true) => {
        if (!applicable) {
            cells.push({ id, label, count: null, value: null, state: 'na' });
            na.push(label);
            return;
        }
        if (unit === null || count === null) {
            cells.push({ id, label, count: null, value: null, state: 'missing' });
            missing.push(label);
            return;
        }
        const value = count * unit;
        cells.push({ id, label, count, value, state: value === 0 ? 'zero' : 'scored' });
    };

    const minutes = num(stats.minutes);
    const conceded = num(stats.goalsConceded);
    const goals = num(stats.goals);
    const penGoals = num(stats.penaltyGoals);
    const goalCount = goals === null || penGoals === null ? null : goals + penGoals;
    const cleanSheet = position === 'GK' || position === 'DF';

    push('played', 'المشاركة في المباراة', 1, minutes === null ? null : (minutes > 0 ? 1 : 0));
    push('sixty', 'اللعب أكتر من ٦٠ دقيقة', 2, minutes === null ? null : (minutes > 60 ? 1 : 0));
    push('goal', 'تسجيل هدف (مع أهداف الجزاء)', GOAL_UNIT[position], goalCount);
    push('assist', 'صناعة هدف', 3, num(stats.assists));
    push('clean', 'نظافة الشباك (٦٠+ دقيقة وصفر أهداف)', 4,
        minutes === null || conceded === null ? null : (minutes >= 60 && conceded === 0 ? 1 : 0), cleanSheet);
    push('penSave', 'التصدي لركلة جزاء', 5, num(stats.penaltiesSaved));
    push('conceded', 'استقبال هدف', -1, conceded, cleanSheet);
    push('penMiss', 'إهدار ركلة جزاء', -2, num(stats.penaltiesMissed));
    push('yellow', 'بطاقة صفراء', -1, num(stats.yellow));
    push('red', 'بطاقة حمراء', -3, num(stats.red));
    push('own', 'هدف عكسي', -2, num(stats.ownGoals));

    const points = missing.length > 0 ? null : cells.reduce((sum, c) => sum + (c.value ?? 0), 0);
    return { points, cells, missing, na };
}

// ─── مستوى الجولة ────────────────────────────────────────────────────────────

export type RoundFix = { ids: string[]; captain: string; vice: string; bench: string[]; at?: string };
export type PlayerMatch = { matchId: string; stats: MatchStats };

export type PlayerRoundResult = {
    id: string;
    matches: number;
    points: number | null;   // مجموع ماتشات اللاعب في الجولة
    bench: boolean;
    captain: boolean;
    vice: boolean;
    armband: boolean;        // الشارة اللي اتضاعفت فعلًا
    perMatch: { matchId: string; points: number | null }[];
};

export type RoundResult = {
    round: number;
    at: string;
    fix: { ids: string[]; captain: string; vice: string; bench: string[] };
    players: PlayerRoundResult[];
    total: number | null;
    complete: boolean;
    missing: string[];
};

// نقاط الجولة: مجموع ماتشات كل لاعب، الكابتن ضعف، النائب بياخد الشارة لو الكابتن
// مالعبش ولا دقيقة، والبدلاء نقاطهم بتتحسب وبتتضاف (قراره، ١٩ ديسمبر ٢٠٢٦).
export function roundPoints(input: {
    round: number;
    at: string;
    fix: RoundFix;
    positions: Record<string, PPos>;
    stats: { playerId: string; matchId: string; stats: MatchStats }[];
    // الجولة اللي خلصت وكل ماتشاتها عندنا: اللاعب اللي مالوش صف أصلاً ملعبش، ونقاطه صفر.
    absentIsZero?: boolean;
}): RoundResult {
    const { round, at, fix, positions, stats, absentIsZero } = input;
    const byPlayer = new Map<string, { matchId: string; stats: MatchStats }[]>();
    for (const s of stats) {
        const list = byPlayer.get(s.playerId) || [];
        list.push({ matchId: s.matchId, stats: s.stats });
        byPlayer.set(s.playerId, list);
    }

    const bench = fix.bench.filter((id) => fix.ids.indexOf(id) < 0);
    const order = [...fix.ids, ...bench];
    const players: PlayerRoundResult[] = [];

    for (const id of order) {
        const matches = byPlayer.get(id) || [];
        const perMatch = matches.map((m) => ({
            matchId: m.matchId,
            points: playerPoints(m.stats, positions[id] || 'UNK').points,
        }));
        // لاعب مالوش ولا ماتش في الجولة: لو الجولة كاملة وخلصت يبقى ملعبش (صفر)،
        // وغير كده مش معروف — مش بنحسبه صفر.
        const absent = perMatch.length === 0;
        const known = absent ? Boolean(absentIsZero) : perMatch.every((p) => p.points !== null);
        players.push({
            id,
            matches: perMatch.length,
            points: known ? perMatch.reduce((sum, p) => sum + (p.points ?? 0), 0) : null,
            bench: bench.indexOf(id) >= 0,
            captain: id === fix.captain,
            vice: id === fix.vice,
            armband: false,
            perMatch,
        });
    }

    // الشارة: الكابتن لو لعب، وإلا النائب.
    const captain = players.find((p) => p.captain);
    const vice = players.find((p) => p.vice);
    const captainPlayed = Boolean(captain && captain.matches > 0 &&
        (byPlayer.get(captain.id) || []).some((m) => (num(m.stats.minutes) ?? 0) > 0));
    const armband = captainPlayed ? captain : (vice && vice.matches > 0 ? vice : captain);
    if (armband) {
        armband.armband = true;
        if (armband.points !== null) armband.points = armband.points * 2;
    }

    const missing = players.filter((p) => p.points === null).map((p) => p.id);
    const total = missing.length > 0 ? null : players.reduce((sum, p) => sum + (p.points ?? 0), 0);
    return {
        round,
        at,
        fix: { ids: fix.ids.slice(), captain: fix.captain, vice: fix.vice, bench: fix.bench.slice() },
        players,
        total,
        complete: total !== null,
        missing,
    };
}

// ─── تخزين نتيجة كل جولة ─────────────────────────────────────────────────────

export type RoundResults = Record<string, RoundResult>;

// كل جولة بتتخزن في نسخة مستقلة ومعاها نسخة من تشكيلتها المثبتة، فتغيير تشكيلة
// جولة تانية (أو تعديل الفريق دلوقتي) مش بيمسح ولا بيغيّر نتيجة جولة قديمة.
// النتيجة اللي اتخزنت مش بتتكتب تاني غير بـ replace صريح (تصحيح بيانات).
export function storeRoundResult(store: RoundResults | undefined, result: RoundResult, opts?: { replace?: boolean }): RoundResults {
    const key = String(result.round);
    const existing = store && store[key];
    if (existing && !(opts && opts.replace)) return { ...(store || {}) };
    const next: RoundResults = { ...(store || {}) };
    next[key] = {
        ...result,
        fix: { ids: result.fix.ids.slice(), captain: result.fix.captain, vice: result.fix.vice, bench: result.fix.bench.slice() },
        players: result.players.map((p) => ({ ...p, perMatch: p.perMatch.map((m) => ({ ...m })) })),
    };
    return next;
}

export function roundResultFor(store: RoundResults | undefined, round: number): RoundResult | undefined {
    return store ? store[String(round)] : undefined;
}

// إجمالي الموسم = مجموع الجولات اللي نتيجتها كاملة بس. لو فيه جولة ناقصة بنقول كام
// جولة داخلة في المجموع، مش بنحسب الناقص صفر.
export function seasonPoints(store: RoundResults | undefined): { total: number | null; rounds: number; incomplete: number[] } {
    const all = Object.values(store || {});
    const complete = all.filter((r) => r.complete);
    const incomplete = all.filter((r) => !r.complete).map((r) => r.round).sort((a, b) => a - b);
    if (complete.length === 0) return { total: null, rounds: 0, incomplete };
    return { total: complete.reduce((sum, r) => sum + (r.total ?? 0), 0), rounds: complete.length, incomplete };
}
