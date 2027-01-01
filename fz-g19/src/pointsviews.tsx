import React from 'react';
import { Gameweek, Player, Pos } from './data';
import { POS_LABEL, Pitch } from './pitchkit';
import { FREE_TRANSFERS_PER_ROUND } from './gameweek';
import { RoundResult } from './pointcalc';
import { FEED_EVENTS_COMPLETE, STAT_SOURCES } from './statsfeed';
import { SCORE_ROWS } from './scoring';

// ثلاث أشكال لشاشة «نقاطي» — كل واحدة بنفس الملعب ونفس الألوان، والفرق في الإطار حواليه.
// الشكل النهائي بيتختار من أمير، واللي بيتنشر هو اللي يختاره.

export type PointsViewCtx = {
    round: number;
    rounds: number[];
    setRound: (n: number) => void;
    gw?: Gameweek;
    stateLabel: string;
    stateKey: string;
    lockLine: string;
    shown?: RoundResult;
    total: number | null;
    season: { total: number | null; rounds: number };
    xi: Player[];
    benchPlayers: Player[];
    need: Record<Pos, number>;
    captain: string;
    captainName: string;
    vice: string;
    points: Record<string, number | null>;
    transfers: { free: number; used: number; hit: number | null };
    rows: { id: string; name: string; pos: Pos; points: number | null; bench: boolean }[];
    deck: { round: number; total: number | null; points: Record<string, number | null>; stateLabel: string; lockLine: string }[];
    history: { round: number; total: number | null }[];
    feed?: { matches: number; players: number };
    onOpenPlayer: (id: string) => void;
    onOpenSlot: (pos: Pos) => void;
};

const num = (v: number | null | undefined) => (typeof v === 'number' ? `${v}` : '—');
const arRound = (n: number) => `الجولة ${n}`;

function step(ctx: PointsViewCtx, dir: -1 | 1) {
    const i = ctx.rounds.indexOf(ctx.round);
    const next = ctx.rounds[i + dir];
    if (typeof next === 'number') ctx.setRound(next);
}

function roundNav(ctx: PointsViewCtx, cls: string) {
    const i = ctx.rounds.indexOf(ctx.round);
    return <div className={cls}>
        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي قبل" disabled={i <= 0} onClick={() => step(ctx, -1)}>‹</button>
        <span className="fz-pv-roundnum">{ctx.round}</span>
        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي بعد" disabled={i >= ctx.rounds.length - 1} onClick={() => step(ctx, 1)}>›</button>
    </div>;
}

function pointsOnPitch(ctx: PointsViewCtx) {
    return <Pitch picked={ctx.xi} need={ctx.need} captain={ctx.captain} vice={ctx.vice}
        points={ctx.points} showClub onOpenPlayer={ctx.onOpenPlayer} onOpenSlot={ctx.onOpenSlot} />;
}

function BenchRow({ ctx }: { ctx: PointsViewCtx }) {
    if (ctx.benchPlayers.length === 0) return null;
    return <div className="fz-pv-bench">
        <span className="fz-pv-bench-head">الدكة</span>
        <div className="fz-pv-bench-list">
            {ctx.benchPlayers.map((p) => <span className="fz-pv-benchchip" key={p.id}>
                <span className="fz-pv-benchpos">{p.pos}</span>
                <span className="fz-pv-benchname">{p.name}</span>
                <span className="fz-pv-benchpts">{num(ctx.points[p.id])}</span>
            </span>)}
        </div>
    </div>;
}

function Sources({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-pv-sources">
        <p className="fz-pv-sources-title">إيه اللي محسوب وإيه مصدره</p>
        <ul>
            {STAT_SOURCES.map((s) => <li key={s.id}>{`${s.label}: ${s.source}`}</li>)}
        </ul>
        <p className="fz-pv-sources-note">
            {FEED_EVENTS_COMPLETE
                ? 'قايمة أحداث الماتش كاملة، فغياب حدث «جزاء مهدر» معناه صفر فعليًا.'
                : 'قايمة أحداث الماتش مش كاملة، فإهدار الجزاء بيتحسب «—».'}
        </p>
        {ctx.feed ? <p className="fz-pv-sources-note">{`${ctx.feed.matches} ماتش · ${ctx.feed.players} لاعب بإحصائيات في الجولة`}</p> : null}
    </div>;
}

function Rules() {
    return <details className="fz-pv-rules">
        <summary>جدول النقاط وقواعد الجولة</summary>
        <div className="fz-pt-table">
            <div className="fz-pt-tr is-head"><span>الخاصية</span><span>حارس</span><span>مدافع</span><span>وسط</span><span>مهاجم</span></div>
            {SCORE_ROWS.map((r) => <div className="fz-pt-tr" key={r.id}>
                <span>{r.label}</span><span>{r.gk ?? '—'}</span><span>{r.df ?? '—'}</span><span>{r.mf ?? '—'}</span><span>{r.fw ?? '—'}</span>
            </div>)}
        </div>
        <p className="fz-pt-rule-note">الكابتن تتضاعف نقاطه مرة واحدة في الجولة، ونائبه ياخد الشارة لو الكابتن مالعبش. البدلاء نقاطهم بتتضاف على إجمالي الجولة.</p>
        <p className="fz-pt-rule-note">{`انتقال مجاني ${FREE_TRANSFERS_PER_ROUND} لكل جولة، والزيادة عليها خصم (المقدار مش منشور).`}</p>
    </details>;
}

function Foot({ ctx }: { ctx: PointsViewCtx }) {
    return <>
        <BenchRow ctx={ctx} />
        <Sources ctx={ctx} />
        <Rules />
    </>;
}

// ─── ١) بطاقة الجولة: كارت كبير للنقاط، تنقّل في النص، والملعب تحته ───
export function PointsViewCard(ctx: PointsViewCtx) {
    return <div className="fz-screen fz-pv fz-pv1">
        <div className="fz-pv1-head">
            <span className="fz-pv1-title">نقاطي</span>
            <span className={`fz-pv1-state is-${ctx.stateKey}`}>{ctx.stateLabel}</span>
        </div>
        <div className="fz-pv1-stepper">
            {roundNav(ctx, 'fz-pv1-nav')}
            <span className="fz-pv1-steplabel">{arRound(ctx.round)}</span>
        </div>
        <div className="fz-pv1-hero">
            <div className="fz-pv1-hero-main">
                <span className="fz-pv1-total">{num(ctx.total)}</span>
                <span className="fz-pv1-unit">نقطة</span>
            </div>
            <div className="fz-pv1-hero-side">
                <span className="fz-pv1-kv"><b>{num(ctx.season.total)}</b> إجمالي الموسم</span>
                <span className="fz-pv1-kv"><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b> انتقالات</span>
                <span className="fz-pv1-kv"><b>{ctx.captainName}</b> الكابتن ×٢</span>
            </div>
        </div>
        <p className="fz-pv1-line">{`${ctx.lockLine} · ${ctx.gw ? `${ctx.gw.done}/${ctx.gw.total} ماتش` : ''}`}</p>
        <div className="fz-pv1-pitch">{pointsOnPitch(ctx)}</div>
        <Foot ctx={ctx} />
    </div>;
}

// ─── ٢) شريط النتيجة: كل حاجة في شريط واحد فوق، والجولات شريط مسنّن ───
export function PointsViewBoard(ctx: PointsViewCtx) {
    return <div className="fz-screen fz-pv fz-pv2">
        <div className="fz-pv2-bar">
            <div className="fz-pv2-bar-right">
                <span className="fz-pv2-label">نقاط الجولة</span>
                <span className="fz-pv2-total">{num(ctx.total)}</span>
            </div>
            {roundNav(ctx, 'fz-pv2-nav')}
        </div>
        <div className="fz-pv2-strip" role="group" aria-label="الجولات">
            {ctx.rounds.map((r) => <button type="button" key={r} className={r === ctx.round ? 'fz-pv2-pill is-on' : 'fz-pv2-pill'}
                aria-pressed={r === ctx.round} onClick={() => ctx.setRound(r)}>{r}</button>)}
        </div>
        <div className="fz-pv2-facts">
            <span><b>{num(ctx.season.total)}</b> إجمالي الموسم</span>
            <span><b>{ctx.transfers.used}</b> انتقال مستخدم</span>
            <span><b>{ctx.transfers.hit === null ? '—' : ctx.transfers.hit}</b> مخصوم</span>
        </div>
        <p className="fz-pv2-line">{`${ctx.stateLabel} · ${ctx.lockLine}`}</p>
        <div className="fz-pv2-pitch">{pointsOnPitch(ctx)}</div>
        <Foot ctx={ctx} />
    </div>;
}

// ─── ٣) الملعب الليلي: الملعب هو البطل، كارت متوهّج والأسهم على حرفه ───
export function PointsViewNight(ctx: PointsViewCtx) {
    const byPos = (['GK', 'DF', 'MF', 'FW'] as Pos[]).map((pos) => ({
        pos,
        sum: ctx.xi.filter((p) => p.pos === pos).reduce((s, p) => s + (ctx.points[p.id] ?? 0), 0),
    }));
    const best = byPos.slice().sort((a, b) => b.sum - a.sum)[0];
    return <div className="fz-screen fz-pv fz-pv3">
        <div className="fz-pv3-head">
            <span className="fz-pv3-title">نقاطي</span>
            <span className="fz-pv3-season">{`الموسم ${num(ctx.season.total)}`}</span>
        </div>
        <div className="fz-pv3-stage">
            <button type="button" className="fz-pv3-edge is-prev" aria-label="الجولة اللي قبل"
                disabled={ctx.rounds.indexOf(ctx.round) <= 0} onClick={() => step(ctx, -1)}>‹</button>
            <div className="fz-pv3-card">
                {pointsOnPitch(ctx)}
                <div className="fz-pv3-badge">
                    <span className="fz-pv3-badge-num">{num(ctx.total)}</span>
                    <span className="fz-pv3-badge-label">{arRound(ctx.round)}</span>
                </div>
            </div>
            <button type="button" className="fz-pv3-edge is-next" aria-label="الجولة اللي بعد"
                disabled={ctx.rounds.indexOf(ctx.round) >= ctx.rounds.length - 1} onClick={() => step(ctx, 1)}>›</button>
        </div>
        <div className="fz-pv3-bars">
            {byPos.map((b) => <div className="fz-pv3-bar" key={b.pos}>
                <span className="fz-pv3-bar-pos">{POS_LABEL[b.pos]}</span>
                <span className="fz-pv3-bar-track"><i style={{ width: `${best && best.sum > 0 ? Math.max(6, (b.sum / best.sum) * 100) : 6}%` }} /></span>
                <span className="fz-pv3-bar-val">{b.sum}</span>
            </div>)}
        </div>
        <p className="fz-pv3-line">{`${ctx.stateLabel} · ${ctx.lockLine} · انتقالات ${ctx.transfers.used}/${ctx.transfers.free}`}</p>
        <Foot ctx={ctx} />
    </div>;
}

export function PointsView({ variant, ctx }: { variant: 1 | 2 | 3; ctx: PointsViewCtx }) {
    if (variant === 2) return <PointsViewBoard {...ctx} />;
    if (variant === 3) return <PointsViewNight {...ctx} />;
    return <PointsViewCard {...ctx} />;
}
