// Scorer forecasts for the match-prediction panel. Everything here is an estimate
// built from data the app already holds: the league table, each player's position,
// market value and the goals he has actually scored this season.
import { PLAYERS, Player } from './data';
// الداتا بقت ملف لوحده (/data/liveData.js) بيتحمّل بالتوازي مع main.js بدل ما تبقى جوه الباندل،
// فالباندل بيصغر والصفحة الأولى بتبدأ أسرع. الملف بيتولّد في web/build.mjs.
const LIVE: any = (window as any).__LIVE__ || { leagues: [], egyptPlayers: [], generatedAt: '' };

type Row = { clubId: string; played: number; gf: number; ga: number };
const LEAGUE = LIVE.leagues[0];
const BY_APP = new Map<string, Row>();
LEAGUE.clubs.forEach((c) => {
    const row = (LEAGUE.table as Row[]).find((r) => String(r.clubId) === String(c.id));
    const appId = (c as { appId?: string | null }).appId;
    if (row && appId) BY_APP.set(appId, row);
});

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function side(club: string) {
    const r = BY_APP.get(club);
    const played = Math.max(1, r?.played ?? 1);
    return { attack: (r?.gf ?? 0) / played, defence: (r?.ga ?? 0) / played };
}

// Expected goals from goals-for and goals-against per game, with a small home edge.
export function forecastScore(home: string, away: string) {
    const h = side(home);
    const a = side(away);
    const xgHome = clamp(0.55 * h.attack + 0.45 * a.defence + 0.22, 0.2, 3.6);
    const xgAway = clamp(0.55 * a.attack + 0.45 * h.defence + 0.02, 0.15, 3.4);
    return { home: Math.max(0, Math.round(xgHome)), away: Math.max(0, Math.round(xgAway)), xgHome, xgAway };
}

const POS_WEIGHT: Record<Player['pos'], number> = { FW: 1, MF: 0.42, DF: 0.12, GK: 0.004 };

function mvWeight(p: Player, maxMv: number) {
    if (!p.mv || p.mv <= 0) return 0.6;
    const lo = Math.log10(50_000);
    const hi = Math.log10(Math.max(maxMv, 200_000));
    if (hi <= lo) return 0.9;
    return clamp(0.5 + 1.0 * (Math.log10(p.mv) - lo) / (hi - lo), 0.35, 1.5);
}

export type ScorerForecast = {
    player: Player;
    pct: number;
    why: string;
    hasGoalData: boolean;
};

/** The most likely scorers for `goals` goals by one club, best first. */
export function forecastScorers(club: string, goals: number): ScorerForecast[] {
    // الحراس مش هدافين: مش بيظهروا في اقتراحات «مين هيسجل الأهداف» (تعديل أمير، ٢٧ ديسمبر).
    const squad = PLAYERS.filter((p) => p.club === club && p.pos !== 'GK' && p.posSelectable !== false);
    if (squad.length === 0 || goals <= 0) return [];
    const maxMv = squad.reduce((m, p) => Math.max(m, p.mv || 0), 0);
    // Sharpen the weights a little: the first-choice forward starts every week and the
    // third-choice one comes off the bench, so their shares are further apart than the
    // raw position and value weights alone suggest.
    const scored = squad.map((p) => {
        const base = POS_WEIGHT[p.pos]
            * (1 + 1.4 * (p.goals || 0))
            * (1 + 0.25 * (p.assists || 0))
            * mvWeight(p, maxMv);
        return { p, w: Math.pow(base, 1.5) };
    }).sort((a, b) => b.w - a.w);
    const total = scored.reduce((s, x) => s + x.w, 0) || 1;
    return scored.slice(0, Math.min(goals, scored.length)).map(({ p, w }) => {
        const bits: string[] = [p.pos === 'FW' ? 'مهاجم' : p.pos === 'MF' ? 'وسط' : p.pos === 'DF' ? 'مدافع' : 'حارس'];
        if ((p.goals || 0) > 0) bits.push(`${p.goals} جون في الدوري`);
        if (p.mv) bits.push(`قيمته ${(p.mv / 1_000_000).toFixed(1)} مليون يورو`);
        const share = w / total;
        // Chance he scores at least one of the club's `goals` goals.
        const pct = Math.round(100 * (1 - Math.pow(1 - share, goals)));
        return { player: p, pct, why: bits.join(' · '), hasGoalData: p.goals !== null && p.goals !== undefined };
    });
}

/** How much real scoring data the two squads carry, so the panel can say how sure it is. */
export function goalDataCoverage(club: string) {
    const squad = PLAYERS.filter((p) => p.club === club);
    const known = squad.filter((p) => p.goals !== null && p.goals !== undefined).length;
    return { squad: squad.length, known };
}
