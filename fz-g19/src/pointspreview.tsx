import React, { useMemo, useState } from 'react';
import { GAMEWEEKS, PLAYERS, Player, Pos } from './data';
import { PPos, roundPoints } from './pointcalc';
import { GW_STATE_LABEL, arClock, arDay, gwState, lockAt } from './gameweek';
import { hasRoundFeed, roundFeed } from './statsfeed';
import { PointsView, PointsViewCtx } from './pointsviews';
import { PointsViewCard2, PointsViewDash, PointsViewDeck } from './pointsviews2';
import { PointsViewCover, PointsViewCoverCard, PointsViewJourney, PointsViewMetal, PointsViewMetalCover, PointsViewStadium } from './pointscreative';
import { Points } from './Points';

// معاينة أشكال «نقاطي» للاختيار: بتفتح بـ?points=1|2|3 على نسخة المعاينة بس،
// ومش بتتنشر كافتراضي. بتستخدم تشكيلة تجريبية (لاعب من كل نادي من الستة اللي
// لعبت جولة ١٢) عشان الأرقام تبان حقيقية قبل ما أمير يختار.

const DEMO_IDS = ['79873', '72314', '122225', '86852', '245368', '73232', '52953', '121801', '140352', '123849', '129968'];
const DEMO_CAPTAIN = '245368';
const DEMO_VICE = '86852';
const NEED_442: Record<Pos, number> = { GK: 1, DF: 4, MF: 4, FW: 2 };

export function PointsPreview({ variant }: { variant: number }) {
    const byId = useMemo(() => new Map(PLAYERS.map((p) => [p.id, p] as const)), []);
    const positions = useMemo(() => {
        const m: Record<string, PPos> = {};
        PLAYERS.forEach((p) => { m[p.id] = p.posUnknown ? 'UNK' : p.pos; });
        return m;
    }, []);
    const withFeed = GAMEWEEKS.filter((g) => hasRoundFeed('egypt', g.round)).map((g) => g.round);
    const latest = withFeed.length > 0 ? Math.max(...withFeed) : GAMEWEEKS[GAMEWEEKS.length - 1].round;
    const [round, setRound] = useState<number>(latest);
    const rounds = GAMEWEEKS.map((g) => g.round);
    const gw = GAMEWEEKS.find((g) => g.round === round);
    const feed = hasRoundFeed('egypt', round) ? roundFeed('egypt', round) : undefined;
    const xi = DEMO_IDS.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));

    const complete = Boolean(gw && gw.total > 0 && gw.done >= gw.total && feed && feed.matches >= gw.total);
    const result = feed
        ? roundPoints({
            round, at: '2026-12-25T09:00:00+02:00',
            fix: { ids: DEMO_IDS, captain: DEMO_CAPTAIN, vice: DEMO_VICE, bench: [] },
            positions, stats: feed.stats, absentIsZero: complete,
        })
        : undefined;

    const points: Record<string, number | null> = {};
    (result ? result.players : []).forEach((p) => { points[p.id] = p.points; });

    // كل جولة ليها إحصائيات: نتيجتها ونقاط لاعيبيها (لكروت الجولات وللمنحنى).
    const deck = withFeed.slice().sort((a, b) => a - b).map((r) => {
        const f = roundFeed('egypt', r)!;
        const g = GAMEWEEKS.find((x) => x.round === r);
        const done = Boolean(g && g.total > 0 && g.done >= g.total && f.matches >= g.total);
        const res = roundPoints({ round: r, at: '2026-12-25T09:00:00+02:00', fix: { ids: DEMO_IDS, captain: DEMO_CAPTAIN, vice: DEMO_VICE, bench: [] }, positions, stats: f.stats, absentIsZero: done });
        const pm: Record<string, number | null> = {};
        res.players.forEach((p) => { pm[p.id] = p.points; });
        const stt = g ? gwState(g, Date.now()) : 'open';
        return {
            round: r, total: res.total, points: pm, stateLabel: GW_STATE_LABEL[stt],
            lockLine: g ? `${stt === 'open' ? 'القفل' : 'اتقفلت'} ${arDay(lockAt(g))} الساعة ${arClock(lockAt(g))}` : '',
        };
    });
    const history = deck.map((d) => ({ round: d.round, total: d.total }));

    const now = Date.now();
    const st = gw ? gwState(gw, now) : 'open';
    const ctx: PointsViewCtx = {
        round, rounds, setRound,
        gw,
        stateLabel: GW_STATE_LABEL[st],
        stateKey: st,
        lockLine: gw
            ? `${st === 'open' ? 'القفل' : 'اتقفلت'} ${arDay(lockAt(gw))} الساعة ${arClock(lockAt(gw))}`
            : '',
        shown: result,
        total: result ? result.total : null,
        season: { total: null, rounds: 0 },
        xi,
        benchPlayers: [],
        need: NEED_442,
        captain: DEMO_CAPTAIN,
        captainName: (byId.get(DEMO_CAPTAIN) || ({ name: '' } as Player)).name,
        vice: DEMO_VICE,
        points,
        transfers: { free: 1, used: 0, hit: null },
        rows: (result ? result.players : []).map((p) => ({ id: p.id, name: (byId.get(p.id) || ({ name: '' } as Player)).name, pos: ((byId.get(p.id) || ({ pos: 'MF' } as Player)).pos), points: p.points, bench: p.bench })),
        deck, history,
        feed: feed ? { matches: feed.matches, players: feed.players } : undefined,
        onOpenPlayer: () => {},
        onOpenSlot: () => {},
    };

    // ١٣) الشاشة الحقيقية «نقاطي» بتشكيلة تجريبية — بتتحقق من الكود اللي بينشر نفسه.
    if (variant === 13) {
        return <div className="fz-app"><div className="fz-shell">
            <Points ids={DEMO_IDS} captain={DEMO_CAPTAIN} vice={DEMO_VICE} bench={[]}
                players={PLAYERS} byId={byId} positions={positions} />
        </div></div>;
    }
    const body = variant === 7 ? <PointsViewStadium ctx={ctx} />
        : variant === 8 ? <PointsViewCover ctx={ctx} />
            : variant === 9 ? <PointsViewMetal ctx={ctx} />
                : variant === 10 ? <PointsViewJourney ctx={ctx} />
                    : variant === 11 ? <PointsViewMetalCover ctx={ctx} />
                        : variant === 12 ? <PointsViewCoverCard ctx={ctx} />
                    : variant === 4 ? <PointsViewDeck ctx={ctx} />
                        : variant === 5 ? <PointsViewDash ctx={ctx} />
                            : variant === 6 ? <PointsViewCard2 ctx={ctx} />
                                : <PointsView variant={variant as 1 | 2 | 3} ctx={ctx} />;
    return <div className="fz-app"><div className="fz-shell">{body}</div></div>;
}
