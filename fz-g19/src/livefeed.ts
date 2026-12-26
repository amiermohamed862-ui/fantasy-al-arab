// البث اللحظي من 365scores: النتايج والأهداف أول بأول.
//
// التطبيق موقع ساكن، فمفيش سيرفر يبعت إشعار والتطبيق مقفول. اللي شغال: وهو مفتوح بيسأل
// مصدر النتايج بنفسه كل ٤٥ ثانية. المصدر (365scores) بيرد على طلبات المتصفح من دومين
// الموقع نفسه، فمفيش حاجة لسيرفر وسيط ولا مفتاح.
//
// لو المصدر وقع أو رفض الطلب، الدالة بترجّع null والتطبيق بيكمّل عادي ببياناته المحفوظة.
import { cairoDay } from './data';

const BASE = 'https://webws.365scores.com/web';
// 552 = الدوري المصري الممتاز في 365scores
const Q = '?appTypeId=5&langId=1&timezoneName=Africa%2FCairo&userCountryId=63&competitions=552';
const TIMEOUT_MS = 7000;

async function getJson(url: string): Promise<any | null> {
    if (typeof fetch !== 'function') return null;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? window.setTimeout(() => ctl.abort(), TIMEOUT_MS) : 0;
    try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl ? ctl.signal : undefined });
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        return null;
    } finally {
        if (timer) window.clearTimeout(timer);
    }
}

export type FeedGame = {
    id: string;
    startTime: string;
    // 2 = لسه ما بدأش، 3 = جارية، 4 = خلصت
    statusGroup: number;
    statusText: string;
    gameTime: number;
    homeId: string; awayId: string;
    homeName: string; awayName: string;
    homeScore: number; awayScore: number;
};

function toGame(raw: any): FeedGame | null {
    if (!raw || !raw.id) return null;
    const h = raw.homeCompetitor || {};
    const a = raw.awayCompetitor || {};
    return {
        id: String(raw.id),
        startTime: String(raw.startTime || ''),
        statusGroup: Number(raw.statusGroup || 0),
        statusText: String(raw.statusText || ''),
        gameTime: Number(raw.gameTime || 0),
        homeId: String(h.id || ''),
        awayId: String(a.id || ''),
        homeName: String(h.name || ''),
        awayName: String(a.name || ''),
        homeScore: Number(h.score ?? -1),
        awayScore: Number(a.score ?? -1),
    };
}

/** ماتشات يوم واحد بتوقيت القاهرة. `day` بالشكل YYYY-MM-DD. */
export async function fetchDay(day: string): Promise<FeedGame[] | null> {
    const [y, m, d] = day.split('-');
    if (!y || !m || !d) return null;
    const url = `${BASE}/games/${Q}&startDate=${d}/${m}/${y}&endDate=${d}/${m}/${y}`;
    const json = await getJson(url);
    if (!json) return null;
    const list = Array.isArray(json.games) ? json.games : [];
    return list.map(toGame).filter(Boolean) as FeedGame[];
}

export type FactGoal = {
    order: number;
    minute: number;
    added: number;
    side: 'home' | 'away';
    playerId: string;
    athleteId: string | null;
    name: string;
    how: string;
};

export type MatchFacts = {
    gameId: string;
    home: string; away: string;
    homeScore: number; awayScore: number;
    ended: boolean;
    goals: FactGoal[];
    at: number;
};

/** تفاصيل ماتش واحد: كل الأهداف بمين سجلها وفي الدقيقة كام، والنتيجة. */
export async function fetchFacts(gameId: string): Promise<MatchFacts | null> {
    if (!/^\d+$/.test(gameId)) return null;
    const json = await getJson(`${BASE}/game/${Q}&gameId=${gameId}`);
    const g = json && json.game;
    if (!g) return null;
    const homeId = String((g.homeCompetitor || {}).id || '');
    const members: any[] = Array.isArray(g.members) ? g.members : [];
    const byPlayer = new Map<string, { athleteId: string | null; name: string }>();
    members.forEach((m) => {
        if (!m || m.id === undefined) return;
        byPlayer.set(String(m.id), { athleteId: m.athleteId !== undefined && m.athleteId !== null ? String(m.athleteId) : null, name: String(m.name || '') });
    });
    const goals: FactGoal[] = [];
    const events: any[] = Array.isArray(g.events) ? g.events : [];
    events.forEach((e) => {
        const type = e && e.eventType ? String(e.eventType.name || '') : '';
        if (type !== 'Goal') return;
        const pid = String(e.playerId || '');
        const who = byPlayer.get(pid);
        goals.push({
            order: Number(e.order || 0),
            minute: Number(e.gameTime || 0),
            added: Number(e.addedTime || 0),
            side: String(e.competitorId || '') === homeId ? 'home' : 'away',
            playerId: pid,
            athleteId: who ? who.athleteId : null,
            name: who ? who.name : '',
            how: String((e.eventType && e.eventType.subTypeName) || ''),
        });
    });
    goals.sort((a, b) => a.order - b.order);
    return {
        gameId,
        home: homeId,
        away: String((g.awayCompetitor || {}).id || ''),
        homeScore: Number((g.homeCompetitor || {}).score ?? -1),
        awayScore: Number((g.awayCompetitor || {}).score ?? -1),
        ended: Number(g.statusGroup || 0) === 4,
        goals,
        at: Date.now(),
    };
}

/** يوم القاهرة لوقت معيّن، بنفس الصيغة اللي البث بيستخدمها. */
export function todayCairo(offsetDays = 0): string {
    return cairoDay(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}
