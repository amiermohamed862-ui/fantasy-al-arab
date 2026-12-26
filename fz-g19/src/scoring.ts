// Scoring for فانتزي العرب, taken row by row from the product document's table
// (https://files.instinct.com/bpf6jipqp7kw, «نقاط اللاعب في الجولة، مقترحة»).
// Nothing here is invented: where the document is silent the row is left out and the
// screen says so instead of filling the gap with a guess.
import { Player, Pos } from './data';

// One row per property, with the value for each position. null means the document
// does not score that property for that position.
export type ScoreRow = {
    id: string;
    label: string;
    gk: number | null; df: number | null; mf: number | null; fw: number | null;
};

export const SCORE_ROWS: ScoreRow[] = [
    { id: 'played', label: 'المشاركة في المباراة', gk: 1, df: 1, mf: 1, fw: 1 },
    { id: 'sixty', label: 'اللعب أكتر من 60 دقيقة', gk: 2, df: 2, mf: 2, fw: 2 },
    { id: 'goal', label: 'تسجيل هدف', gk: 7, df: 6, mf: 5, fw: 4 },
    { id: 'assist', label: 'صناعة هدف', gk: 3, df: 3, mf: 3, fw: 3 },
    { id: 'clean', label: 'الحفاظ على نظافة الشباك', gk: 4, df: 4, mf: null, fw: null },
    { id: 'penSave', label: 'التصدي لركلة جزاء', gk: 5, df: null, mf: null, fw: null },
    { id: 'conceded', label: 'استقبال هدف', gk: -1, df: -1, mf: null, fw: null },
    { id: 'penMiss', label: 'إهدار ركلة جزاء', gk: -2, df: -2, mf: -2, fw: -2 },
    { id: 'yellow', label: 'بطاقة صفراء', gk: -1, df: -1, mf: -1, fw: -1 },
    { id: 'red', label: 'بطاقة حمراء', gk: -3, df: -3, mf: -3, fw: -3 },
    { id: 'own', label: 'هدف عكسي', gk: -2, df: -2, mf: -2, fw: -2 },
];

// The events one player produced in one match. Every field is optional on purpose:
// a missing field is unknown, and unknown is never scored as zero.
export type MatchEvent = {
    minutes?: number | null;
    goals?: number | null;
    assists?: number | null;
    cleanSheet?: boolean | null;
    penaltiesSaved?: number | null;
    penaltiesMissed?: number | null;
    goalsConceded?: number | null;
    yellow?: number | null;
    red?: number | null;
    ownGoals?: number | null;
};

export type ScoreLine = { id: string; label: string; count: number; value: number };

export function scoreFor(pos: Pos, ev: MatchEvent): { total: number; lines: ScoreLine[] } {
    const col = pos === 'GK' ? 'gk' : pos === 'DF' ? 'df' : pos === 'MF' ? 'mf' : 'fw';
    const lines: ScoreLine[] = [];
    const played = typeof ev.minutes === 'number' ? ev.minutes > 0 : null;
    for (const row of SCORE_ROWS) {
        const unit = row[col];
        if (unit === null) continue;
        let count = 0;
        switch (row.id) {
            case 'played': count = played === true ? 1 : 0; break;
            case 'sixty': count = typeof ev.minutes === 'number' && ev.minutes > 60 ? 1 : 0; break;
            case 'clean': count = ev.cleanSheet === true ? 1 : 0; break;
            case 'goal': count = ev.goals ?? 0; break;
            case 'assist': count = ev.assists ?? 0; break;
            case 'penSave': count = ev.penaltiesSaved ?? 0; break;
            case 'conceded': count = ev.goalsConceded ?? 0; break;
            case 'penMiss': count = ev.penaltiesMissed ?? 0; break;
            case 'yellow': count = ev.yellow ?? 0; break;
            case 'red': count = ev.red ?? 0; break;
            case 'own': count = ev.ownGoals ?? 0; break;
        }
        if (count !== 0) lines.push({ id: row.id, label: row.label, count, value: count * unit });
    }
    return { total: lines.reduce((sum, l) => sum + l.value, 0), lines };
}

export type SquadForPoints = { ids: string[]; captain: string; vice: string; bench?: string[] };
export type PlayerScore = { player: Player; points: number; lines: ScoreLine[]; captain: boolean; vice: boolean; known: boolean; bench: boolean };

// Points for one gameweek. The captain doubles once; the vice takes the armband when
// the captain did not play. Bench players score their own points too (his decision,
// 19 Dec 2026). Auto-substitution is NOT applied: the document does not say how it
// works, so the screen says that instead of guessing.
export function gameweekScores(squad: SquadForPoints, events: Record<string, MatchEvent | undefined>, byId: Map<string, Player>) {
    const scores: PlayerScore[] = [];
    let captainPlayed = false;
    for (const id of squad.ids) {
        const player = byId.get(id);
        if (!player) continue;
        const ev = events[id];
        const isCaptain = id === squad.captain;
        if (isCaptain && ev && typeof ev.minutes === 'number' && ev.minutes > 0) captainPlayed = true;
        const known = Boolean(ev);
        const { total, lines } = ev ? scoreFor(player.pos, ev) : { total: 0, lines: [] };
        scores.push({ player, points: total, lines, captain: isCaptain, vice: id === squad.vice, known, bench: false });
    }
    // البدلاء بياخدوا نقاطهم برضه. مش بيتضاعف لهم حاجة، والشارة بتبقى على الأساسي بس.
    for (const id of squad.bench ?? []) {
        if (squad.ids.indexOf(id) >= 0) continue;
        const player = byId.get(id);
        if (!player) continue;
        const ev = events[id];
        const known = Boolean(ev);
        const { total, lines } = ev ? scoreFor(player.pos, ev) : { total: 0, lines: [] };
        scores.push({ player, points: total, lines, captain: false, vice: false, known, bench: true });
    }
    const captain = scores.find((s) => s.captain);
    const vice = scores.find((s) => s.vice);
    // The armband: captain when he played, otherwise the vice.
    const armband = captainPlayed ? captain : (vice && vice.known ? vice : captain);
    if (armband && armband.known) {
        armband.points = armband.points * 2;
        armband.lines = [...armband.lines, { id: 'captain', label: 'شارة الكابتن (مرة واحدة في الجولة)', count: 1, value: armband.points / 2 }];
    }
    const total = scores.reduce((sum, s) => sum + (s.known ? s.points : 0), 0);
    const allKnown = scores.length > 0 && scores.every((s) => s.known);
    return { scores, total, allKnown, armband: armband?.player.id ?? '' };
}

// What the screen needs before it can show real points. These are the fields the
// calculation above reads and the promoted dataset does not carry yet.
export const MISSING_EVENT_FIELDS = [
    'دقايق كل لاعب في الماتش',
    'أهداف كل لاعب في الماتش',
    'صناعة الأهداف',
    'نظافة الشباك (ماتش كامل للنادي)',
    'الأهداف اللي دخلت مرمى كل حارس ومدافع',
    'الركلات الجزاء: تصدي وإهدار',
    'الكروت الصفراء والحمراء',
    'الأهداف العكسية',
];
