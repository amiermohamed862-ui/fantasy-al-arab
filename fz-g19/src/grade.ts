// تصحيح التوقعات بعد ما الماتش يخلص.
//
// اللي بيتحسب بس اللي المصدر بيثبته: النتيجة النهائية، الهدافين، وأول هداف.
// رجل المباراة والمعلق مالهمش بيانات في المصدر، فبيظهروا «—» ومش داخلين في العدّ،
// لأن «مش معروف» مش معناها «غلط».
import { PLAYERS, Player } from './data';
import type { FactGoal, MatchFacts } from './livefeed';

export type Verdict = 'ok' | 'bad' | 'na';

export type GradePickInput = {
    home: number | null;
    away: number | null;
    first: string;
    motm: string;
    scorers: { home: string[]; away: string[] };
};

export type Grade = {
    gameId: string;
    home: string;
    away: string;
    homeScore: number;
    awayScore: number;
    items: { score: Verdict; scorers: Verdict; first: Verdict; motm: Verdict; commentator: Verdict };
    scorerRows: { name: string; ok: boolean }[];
    correct: number;
    counted: number;
    at: number;
};

const BY_ID = new Map<string, Player>();
PLAYERS.forEach((p) => BY_ID.set(p.id, p));

const AR = ['صفر', 'واحد', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة'];

export function arDigit(n: number) {
    return AR[n] !== undefined ? AR[n] : String(n);
}

function norm(s: string) {
    return (s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** هل الجون ده سجّله اللاعب اللي اختاره؟ بالأرقام الأول (نفس المصدر)، وبعدها بالاسم. */
function scored(goal: FactGoal, pickId: string): boolean {
    if (!pickId) return false;
    if (goal.playerId === pickId) return true;
    if (goal.athleteId && goal.athleteId === pickId) return true;
    const p = BY_ID.get(pickId);
    if (!p) return false;
    const a = norm(p.nameEn || '');
    const b = norm(goal.name);
    if (!a || !b) return false;
    if (a === b) return true;
    const at = a.split(' ');
    const bt = b.split(' ');
    const shared = at.filter((t) => t.length > 2 && bt.indexOf(t) >= 0);
    return shared.length >= 2;
}

export function gradePick(pick: GradePickInput, facts: MatchFacts): Grade {
    const items: Grade['items'] = { score: 'na', scorers: 'na', first: 'na', motm: 'na', commentator: 'na' };

    if (pick.home !== null && pick.away !== null) {
        items.score = pick.home === facts.homeScore && pick.away === facts.awayScore ? 'ok' : 'bad';
    }

    const named: { id: string; name: string; ok: boolean }[] = [];
    (['home', 'away'] as const).forEach((side) => {
        (pick.scorers[side] || []).forEach((id) => {
            if (!id) return;
            const p = BY_ID.get(id);
            named.push({ id, name: p ? p.name : '', ok: facts.goals.some((g) => g.side === side && scored(g, id)) });
        });
    });
    if (named.length > 0) items.scorers = named.every((x) => x.ok) ? 'ok' : 'bad';

    const firstGoal = facts.goals[0];
    if (pick.first && firstGoal) {
        items.first = scored(firstGoal, pick.first) ? 'ok' : 'bad';
    }

    // رجل المباراة والمعلق: مفيش مصدر يحكم عليهم، فبيفضلوا «—» ومش بيتحسبوا.
    const counted = (Object.keys(items) as (keyof Grade['items'])[]).filter((k) => items[k] !== 'na').length;
    const correct = (Object.keys(items) as (keyof Grade['items'])[]).filter((k) => items[k] === 'ok').length;

    return {
        gameId: facts.gameId,
        home: facts.home,
        away: facts.away,
        homeScore: facts.homeScore,
        awayScore: facts.awayScore,
        items,
        scorerRows: named.map((x) => ({ name: x.name, ok: x.ok })),
        correct,
        counted,
        at: Date.now(),
    };
}

export function playerById(id: string | null | undefined): Player | undefined {
    return id ? BY_ID.get(String(id)) : undefined;
}

export const VERDICT_MARK: Record<Verdict, string> = { ok: '✓', bad: '✕', na: '—' };
