// قواعد الجولة من فانتازي في الجول الرسمي (filgoal.com/articles/535151، ١٧ أغسطس ٢٠٢٦):
// «يختار المستخدم تشكيلته الأساسية قبل موعد غلق الجولة، المحدد بساعة واحدة قبل انطلاق أول مباراة فيها»،
// و«يُسمح لكل مستخدم بإجراء انتقال مجاني واحد في كل جولة، بينما تؤدي أي انتقالات إضافية إلى خصم نقاط».
// مقدار الخصم نفسه غير منشور في القواعد، فما بنخترعش رقم.
import { Gameweek } from './data';

export const LOCK_LEAD_MS = 60 * 60 * 1000;
export const FREE_TRANSFERS_PER_ROUND = 1;
export const EXTRA_TRANSFER_HIT: number | null = null;

export type GwState = 'open' | 'locked' | 'live' | 'finished';

export const GW_STATE_LABEL: Record<GwState, string> = {
    open: 'مفتوحة',
    locked: 'مقفولة',
    live: 'جارية',
    finished: 'خلصت',
};

export function lockAt(gw: Gameweek): number {
    return new Date(gw.first).getTime() - LOCK_LEAD_MS;
}

export function gwState(gw: Gameweek, now: number): GwState {
    if (gw.total > 0 && gw.done >= gw.total) return 'finished';
    // جارية من أول ضربة بداية في الجولة، مش من آخر ماتش.
    if (now >= new Date(gw.first).getTime()) return 'live';
    if (now >= lockAt(gw)) return 'locked';
    return 'open';
}

// الجولة اللي بيتعدّل عليها دلوقتي: الحالية لو لسه مفتوحة، وإلا اللي بعدها.
export function editingGameweek(list: Gameweek[], now: number): Gameweek | undefined {
    const cur = currentGameweek(list, now);
    if (!cur) return undefined;
    if (gwState(cur, now) === 'open') return cur;
    return list.find((g) => g.round === cur.round + 1) || cur;
}

// انتقالات الجولة = اللاعبين الجداد اللي دخلوا مقارنة بتشكيلة الجولة اللي قبلها المثبتة.
export function transfersForRound(fixed: Record<string, { ids: string[] }> | undefined, round: number, ids: string[]): number {
    const prev = fixed && fixed[String(round - 1)];
    if (!prev) return 0;
    return transfersSince(prev.ids, ids);
}

// الجولة الحالية: أول جولة لسه ما خلصتش، ولو كله خلص بنرجع لآخر جولة.
export function currentGameweek(list: Gameweek[], now: number): Gameweek | undefined {
    return list.find((g) => gwState(g, now) !== 'finished') || list[list.length - 1];
}

export function arClock(ts: number): string {
    const d = new Date(ts);
    const h = d.getHours();
    const m = d.getMinutes();
    const hh = h % 12 === 0 ? 12 : h % 12;
    const mm = m < 10 ? `0${m}` : `${m}`;
    return `${hh}:${mm} ${h < 12 ? 'ص' : 'م'}`;
}

export function arDay(ts: number): string {
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const d = new Date(ts);
    return `${days[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

// عدد الانتقالات: كل لاعب جديد دخل التشكيلة بعد التثبيت بانتقال واحد.
export function transfersSince(fixed: string[] | undefined, ids: string[]): number {
    if (!fixed) return 0;
    const before = new Set(fixed);
    return ids.filter((id) => !before.has(id)).length;
}

// نسخة مثبتة لكل جولة: التشكيلة والكابتن والنائب والدكة وقت التثبيت.
export type RoundFix = { ids: string[]; captain: string; vice: string; bench: string[]; at: string };

export function applyFix(
    fixed: Record<string, RoundFix> | undefined,
    round: number,
    squad: { ids: string[]; captain: string; vice: string; bench?: string[] },
    at: string,
): Record<string, RoundFix> {
    const next: Record<string, RoundFix> = { ...(fixed || {}) };
    next[String(round)] = {
        ids: squad.ids.slice(),
        captain: squad.captain,
        vice: squad.vice,
        bench: (squad.bench || []).slice(),
        at,
    };
    return next;
}

// خطط الموسم: نفس الأرقام اللي بتتحسب في الملعب وفي شاشة «نقاطي»، عشان الاسم والأرقام يطابقوا.
export type Formation = { id: string; need: Record<'GK' | 'DF' | 'MF' | 'FW', number> };
export const FORMATIONS: Formation[] = [
    { id: '4-4-2', need: { GK: 1, DF: 4, MF: 4, FW: 2 } },
    { id: '4-3-3', need: { GK: 1, DF: 4, MF: 3, FW: 3 } },
    { id: '3-5-2', need: { GK: 1, DF: 3, MF: 5, FW: 2 } },
    { id: '3-4-3', need: { GK: 1, DF: 3, MF: 4, FW: 3 } },
];
export const DEFAULT_FORMATION = FORMATIONS[0].id;
export function formationById(id: string): Formation {
    return FORMATIONS.find((f) => f.id === id) || FORMATIONS[0];
}
