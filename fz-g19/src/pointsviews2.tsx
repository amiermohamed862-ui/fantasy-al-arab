import React, { useRef } from 'react';
import { Player, Pos } from './data';
import { POS_LABEL, Pitch } from './pitchkit';
import { FREE_TRANSFERS_PER_ROUND } from './gameweek';
import { FEED_EVENTS_COMPLETE, STAT_SOURCES } from './statsfeed';
import { SCORE_ROWS } from './scoring';
import { PointsViewCtx } from './pointsviews';

// الدفعة التانية من أشكال «نقاطي»: تلات اتجاهات مختلفة في الفكرة نفسها، مش تعديل على
// نفس التخطيط. الملعب زي ما هو، والألوان هي ألوان التطبيق.

const num = (v: number | null | undefined) => (typeof v === 'number' ? `${v}` : '—');
const arRound = (n: number) => `الجولة ${n}`;

type History = { round: number; total: number | null }[];

function PitchBlock({ ctx, points }: { ctx: PointsViewCtx; points?: Record<string, number | null> }) {
    return <Pitch picked={ctx.xi} need={ctx.need} captain={ctx.captain} vice={ctx.vice}
        points={points || ctx.points} showClub onOpenPlayer={ctx.onOpenPlayer} onOpenSlot={ctx.onOpenSlot} />;
}

function Tail({ ctx, extra }: { ctx: PointsViewCtx; extra?: React.ReactNode }) {
    return <div className="fz-pvx-tail">
        {extra}
        <details className="fz-pv-rules">
            <summary>إيه اللي محسوب وإيه مصدره</summary>
            <ul className="fz-pvx-src">
                {STAT_SOURCES.map((s) => <li key={s.id}>{`${s.label}: ${s.source}`}</li>)}
            </ul>
            <p className="fz-pvx-src-note">
                {FEED_EVENTS_COMPLETE ? 'قايمة أحداث الماتش كاملة، فغياب حدث «جزاء مهدر» معناه صفر.' : 'قايمة الأحداث مش كاملة، فإهدار الجزاء «—».'}
            </p>
            <div className="fz-pt-table">
                <div className="fz-pt-tr is-head"><span>الخاصية</span><span>حارس</span><span>مدافع</span><span>وسط</span><span>مهاجم</span></div>
                {SCORE_ROWS.map((r) => <div className="fz-pt-tr" key={r.id}>
                    <span>{r.label}</span><span>{r.gk ?? '—'}</span><span>{r.df ?? '—'}</span><span>{r.mf ?? '—'}</span><span>{r.fw ?? '—'}</span>
                </div>)}
            </div>
            <p className="fz-pt-rule-note">{`الكابتن ×٢، ونائبه ياخد الشارة لو الكابتن مالعبش. انتقال مجاني ${FREE_TRANSFERS_PER_ROUND} لكل جولة والزيادة خصم (المقدار مش منشور).`}</p>
        </details>
    </div>;
}

// ─── ٤) كروت الجولات: عرض أفقي، كل جولة كارت كامل فيه الملعب والنقاط ───
export function PointsViewDeck({ ctx }: { ctx: PointsViewCtx }) {
    const track = useRef<HTMLDivElement | null>(null);
    const cards = ctx.deck && ctx.deck.length > 0 ? ctx.deck : [{ round: ctx.round, total: ctx.total, points: ctx.points, stateLabel: ctx.stateLabel, lockLine: ctx.lockLine }];
    const idx = Math.max(0, cards.findIndex((c) => c.round === ctx.round));
    return <div className="fz-screen fz-pvx fz-pv4">
        <div className="fz-pv4-head">
            <span className="fz-pv4-title">نقاطي</span>
            <span className="fz-pv4-dots" aria-hidden="true">
                {cards.map((c, i) => <i key={c.round} className={i === idx ? 'is-on' : ''} />)}
            </span>
        </div>
        <div className="fz-pv4-track" ref={track}>
            {cards.map((c) => <article className={c.round === ctx.round ? 'fz-pv4-card is-on' : 'fz-pv4-card'} key={c.round}
                onClick={() => ctx.setRound(c.round)}>
                <header className="fz-pv4-cardhead">
                    <span className="fz-pv4-round">{arRound(c.round)}</span>
                    <span className="fz-pv4-state">{c.stateLabel}</span>
                </header>
                <div className="fz-pv4-totalrow">
                    <span className="fz-pv4-total">{num(c.total)}</span>
                    <span className="fz-pv4-unit">نقطة</span>
                    <span className="fz-pv4-captain">{`الكابتن ${ctx.captainName}`}</span>
                </div>
                <PitchBlock ctx={ctx} points={c.points} />
                <footer className="fz-pv4-cardfoot">
                    <span>{c.lockLine}</span>
                    <span>{`انتقالات ${ctx.transfers.used}/${ctx.transfers.free}`}</span>
                </footer>
            </article>)}
        </div>
        <p className="fz-pv4-hint">اسحب على الجنب تتنقّل بين الجولات · إجمالي الموسم {num(ctx.season.total)}</p>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ٥) لوحة تحكم: مؤشرات فوق، ومنحنى نقاط الجولات، والملعب كارت عايم ───
export function PointsViewDash({ ctx }: { ctx: PointsViewCtx }) {
    const hist: History = (ctx.history && ctx.history.length > 0) ? ctx.history : [{ round: ctx.round, total: ctx.total }];
    const values = hist.map((h) => (typeof h.total === 'number' ? h.total : 0));
    const max = Math.max(1, ...values);
    const pts = hist.map((h, i) => {
        const x = hist.length === 1 ? 50 : (i / (hist.length - 1)) * 100;
        const y = 100 - (values[i] / max) * 88;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const area = `0,100 ${pts} 100,100`;
    const best = ctx.rows.slice().sort((a, b) => (b.points ?? -99) - (a.points ?? -99))[0];
    return <div className="fz-screen fz-pvx fz-pv5">
        <div className="fz-pv5-hero">
            <div className="fz-pv5-hero-top">
                <span className="fz-pv5-kicker">{`${arRound(ctx.round)} · ${ctx.stateLabel}`}</span>
                <span className="fz-pv5-nav">
                    <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي قبل" onClick={() => ctx.setRound(Math.max(ctx.rounds[0], ctx.round - 1))} disabled={ctx.round <= ctx.rounds[0]}>‹</button>
                    <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي بعد" onClick={() => ctx.setRound(Math.min(ctx.rounds[ctx.rounds.length - 1], ctx.round + 1))} disabled={ctx.round >= ctx.rounds[ctx.rounds.length - 1]}>›</button>
                </span>
            </div>
            <div className="fz-pv5-hero-num">{num(ctx.total)}</div>
            <div className="fz-pv5-kpis">
                <span><b>{num(ctx.season.total)}</b>الموسم</span>
                <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
                <span><b>{ctx.transfers.hit === null ? '—' : ctx.transfers.hit}</b>مخصوم</span>
                <span><b>{best ? num(best.points) : '—'}</b>أفضل لاعب</span>
            </div>
            <svg className="fz-pv5-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polygon points={area} />
                <polyline points={pts} />
            </svg>
            <div className="fz-pv5-sparklabels">
                {hist.map((h) => <span key={h.round} className={h.round === ctx.round ? 'is-on' : ''}>{h.round}</span>)}
            </div>
        </div>
        <div className="fz-pv5-float">
            <div className="fz-pv5-floathead">
                <span>تشكيلة الجولة</span>
                <span>{`${ctx.xi.length} لاعب`}</span>
            </div>
            <PitchBlock ctx={ctx} />
        </div>
        <p className="fz-pv5-line">{`${ctx.lockLine} · ${ctx.feed ? `${ctx.feed.matches} ماتش · ${ctx.feed.players} لاعب بإحصائيات` : ''}`}</p>
        <Tail ctx={ctx} extra={ctx.benchPlayers.length > 0 ? <div className="fz-pvx-bench">
            {ctx.benchPlayers.map((p) => <span key={p.id}>{`${p.name} ${num(ctx.points[p.id])}`}</span>)}
        </div> : null} />
    </div>;
}

// ─── ٦) كارت اللاعب: الشاشة كلها كارت واحد بإطار وشارة ورقم تايبوجرافي ───
export function PointsViewCard2({ ctx }: { ctx: PointsViewCtx }) {
    const lines = (['GK', 'DF', 'MF', 'FW'] as Pos[]).map((pos) => ({
        pos,
        sum: ctx.xi.filter((p) => p.pos === pos).reduce((s, p) => s + (ctx.points[p.id] ?? 0), 0),
    }));
    return <div className="fz-screen fz-pvx fz-pv6">
        <div className="fz-pv6-card">
            <span className="fz-pv6-corner is-a" aria-hidden="true" />
            <span className="fz-pv6-corner is-b" aria-hidden="true" />
            <span className="fz-pv6-corner is-c" aria-hidden="true" />
            <span className="fz-pv6-corner is-d" aria-hidden="true" />
            <div className="fz-pv6-band">
                <span className="fz-pv6-badge">{arRound(ctx.round)}</span>
                <span className="fz-pv6-state">{ctx.stateLabel}</span>
            </div>
            <div className="fz-pv6-numwrap">
                <span className="fz-pv6-num">{num(ctx.total)}</span>
                <span className="fz-pv6-numlabel">نقطة الجولة</span>
            </div>
            <div className="fz-pv6-rule" aria-hidden="true" />
            <div className="fz-pv6-figures">
                <span><b>{num(ctx.season.total)}</b>الموسم</span>
                <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
                <span><b>{ctx.captainName}</b>الكابتن ×٢</span>
            </div>
            <div className="fz-pv6-pitch"><PitchBlock ctx={ctx} /></div>
            <div className="fz-pv6-lines">
                {lines.map((l) => <span key={l.pos}>{`${POS_LABEL[l.pos]} ${l.sum}`}</span>)}
            </div>
            <div className="fz-pv6-nav">
                <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي قبل" onClick={() => ctx.setRound(Math.max(ctx.rounds[0], ctx.round - 1))} disabled={ctx.round <= ctx.rounds[0]}>‹</button>
                <span>{ctx.lockLine}</span>
                <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي بعد" onClick={() => ctx.setRound(Math.min(ctx.rounds[ctx.rounds.length - 1], ctx.round + 1))} disabled={ctx.round >= ctx.rounds[ctx.rounds.length - 1]}>›</button>
            </div>
        </div>
        <Tail ctx={ctx} />
    </div>;
}
