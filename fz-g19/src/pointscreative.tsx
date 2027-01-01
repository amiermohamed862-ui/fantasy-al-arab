import React from 'react';
import { POS_LABEL, Pitch } from './pitchkit';
import { FREE_TRANSFERS_PER_ROUND } from './gameweek';
import { FEED_EVENTS_COMPLETE, STAT_SOURCES } from './statsfeed';
import { SCORE_ROWS } from './scoring';
import { PointsViewCtx } from './pointsviews';

// أربع اتجاهات كريتيف لشاشة «نقاطي»: ستاد بالليل، غلاف مجلة، كارت معدني، رحلة الموسم.
// الملعب زي ما هو، والألوان ألوان التطبيق.

const num = (v: number | null | undefined) => (typeof v === 'number' ? `${v}` : '—');
const arRound = (n: number) => `الجولة ${n}`;

function PitchBlock({ ctx, points }: { ctx: PointsViewCtx; points?: Record<string, number | null> }) {
    return <Pitch picked={ctx.xi} need={ctx.need} captain={ctx.captain} vice={ctx.vice}
        points={points || ctx.points} showClub onOpenPlayer={ctx.onOpenPlayer} onOpenSlot={ctx.onOpenSlot} />;
}

function Arrows({ ctx, cls }: { ctx: PointsViewCtx; cls: string }) {
    return <span className={cls}>
        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي قبل"
            onClick={() => ctx.setRound(Math.max(ctx.rounds[0], ctx.round - 1))} disabled={ctx.round <= ctx.rounds[0]}>‹</button>
        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي بعد"
            onClick={() => ctx.setRound(Math.min(ctx.rounds[ctx.rounds.length - 1], ctx.round + 1))} disabled={ctx.round >= ctx.rounds[ctx.rounds.length - 1]}>›</button>
    </span>;
}

function Tail({ ctx }: { ctx: PointsViewCtx }) {
    return <details className="fz-pv-rules fz-cv-tail">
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
        <p className="fz-pt-rule-note">{`الكابتن ×٢، ونائبه ياخد الشارة لو الكابتن مالعبش. انتقال مجاني ${FREE_TRANSFERS_PER_ROUND} لكل جولة والزيادة خصم.`}</p>
    </details>;
}

// ─── ٧) ستاد بالليل ───
export function PointsViewStadium({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-screen fz-cv fz-cv7">
        <div className="fz-cv7-sky" aria-hidden="true">
            <span className="fz-cv7-light is-l" />
            <span className="fz-cv7-light is-r" />
            <span className="fz-cv7-stand" />
        </div>
        <div className="fz-cv7-board">
            <span className="fz-cv7-board-label">نقاط الجولة</span>
            <span className="fz-cv7-board-num">{num(ctx.total)}</span>
            <span className="fz-cv7-board-side">
                <span className="fz-cv7-round">{ctx.round}</span>
                <span className="fz-cv7-state">{ctx.stateLabel}</span>
            </span>
            <span className="fz-cv7-scan" aria-hidden="true" />
        </div>
        <div className="fz-cv7-nav"><Arrows ctx={ctx} cls="fz-cv7-arrows" /></div>
        <div className="fz-cv7-floor"><PitchBlock ctx={ctx} /></div>
        <div className="fz-cv7-board2">
            <span><b>{ctx.captainName}</b>الكابتن ×٢</span>
            <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
            <span><b>{num(ctx.season.total)}</b>الموسم</span>
        </div>
        <p className="fz-cv7-line">{ctx.lockLine}</p>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ٨) غلاف مجلة ───
export function PointsViewCover({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-screen fz-cv fz-cv8">
        <div className="fz-cv8-masthead">
            <span className="fz-cv8-logo">فانتزي العرب</span>
            <span className="fz-cv8-issue">{`العدد ${ctx.round} · ٢٥ ديسمبر ٢٠٢٦`}</span>
        </div>
        <div className="fz-cv8-rule" aria-hidden="true" />
        <h2 className="fz-cv8-headline">
            <span className="fz-cv8-kicker">{`نقاط ${arRound(ctx.round)}`}</span>
            <span className="fz-cv8-big">{num(ctx.total)}</span>
            <span className="fz-cv8-sub">نقطة في جولة واحدة</span>
        </h2>
        <div className="fz-cv8-cover">
            <PitchBlock ctx={ctx} />
            <span className="fz-cv8-caption">{`تشكيلة الجولة · الكابتن ${ctx.captainName}`}</span>
            <span className="fz-cv8-barcode" aria-hidden="true" />
        </div>
        <div className="fz-cv8-facts">
            <span><b>{num(ctx.season.total)}</b>الموسم</span>
            <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
            <span><b>{ctx.stateLabel}</b>{ctx.lockLine}</span>
        </div>
        <div className="fz-cv8-navrow"><Arrows ctx={ctx} cls="fz-cv8-arrows" /><span className="fz-cv8-page">{`صفحة ${ctx.round}`}</span></div>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ٩) كارت معدني لامع ───
export function PointsViewMetal({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-screen fz-cv fz-cv9">
        <div className="fz-cv9-card">
            <span className="fz-cv9-sheen" aria-hidden="true" />
            <span className="fz-cv9-edge" aria-hidden="true" />
            <div className="fz-cv9-top">
                <span className="fz-cv9-chip">{arRound(ctx.round)}</span>
                <span className="fz-cv9-state">{ctx.stateLabel}</span>
            </div>
            <div className="fz-cv9-num">{num(ctx.total)}</div>
            <div className="fz-cv9-sub">نقطة</div>
            <div className="fz-cv9-win"><PitchBlock ctx={ctx} /></div>
            <div className="fz-cv9-foot">
                <span><b>{ctx.captainName}</b>الكابتن</span>
                <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
                <span><b>{num(ctx.season.total)}</b>الموسم</span>
            </div>
            <div className="fz-cv9-nav"><Arrows ctx={ctx} cls="fz-cv9-arrows" /></div>
        </div>
        <p className="fz-cv9-line">{ctx.lockLine}</p>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ١٠) رحلة الموسم ───
export function PointsViewJourney({ ctx }: { ctx: PointsViewCtx }) {
    const nodes = ctx.history.length > 0 ? ctx.history : [{ round: ctx.round, total: ctx.total }];
    return <div className="fz-screen fz-cv fz-cv10">
        <div className="fz-cv10-head">
            <span className="fz-cv10-title">رحلة الموسم</span>
            <span className="fz-cv10-sub">{`${nodes.length} جولة محسوبة`}</span>
        </div>
        <ol className="fz-cv10-path">
            {nodes.map((n) => <li key={n.round} className={n.round === ctx.round ? 'is-on' : ''}>
                <button type="button" onClick={() => ctx.setRound(n.round)} aria-pressed={n.round === ctx.round}>
                    <span className="fz-cv10-node">{n.round}</span>
                    <span className="fz-cv10-pts">{num(n.total)}</span>
                </button>
            </li>)}
        </ol>
        <div className="fz-cv10-card">
            <div className="fz-cv10-cardhead">
                <span className="fz-cv10-round">{arRound(ctx.round)}</span>
                <span className="fz-cv10-total">{num(ctx.total)}<i>نقطة</i></span>
            </div>
            <PitchBlock ctx={ctx} />
            <div className="fz-cv10-facts">
                <span>{`الكابتن ${ctx.captainName}`}</span>
                <span>{`انتقالات ${ctx.transfers.used}/${ctx.transfers.free}`}</span>
                <span>{`الموسم ${num(ctx.season.total)}`}</span>
            </div>
        </div>
        <p className="fz-cv10-line">{`${ctx.stateLabel} · ${ctx.lockLine}`}</p>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ١١) غلاف معدني (ميكس ٨ + ٩) ───
export function PointsViewMetalCover({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-screen fz-cv fz-cv11">
        <span className="fz-cv11-sheen" aria-hidden="true" />
        <div className="fz-cv11-in">
            <div className="fz-cv11-mast">
                <span className="fz-cv11-logo">فانتزي العرب</span>
                <span className="fz-cv11-issue">{`العدد ${ctx.round} · ٢٥ ديسمبر ٢٠٢٦`}</span>
            </div>
            <div className="fz-cv11-rule" aria-hidden="true" />
            <div className="fz-cv11-head">
                <div className="fz-cv11-titles">
                    <span className="fz-cv11-kicker">{`نقاط ${arRound(ctx.round)}`}</span>
                    <span className="fz-cv11-big">{num(ctx.total)}</span>
                    <span className="fz-cv11-sub">نقطة في جولة واحدة</span>
                </div>
                <span className="fz-cv11-badge">
                    <i>{ctx.round}</i>
                    <b>{ctx.stateLabel}</b>
                </span>
            </div>
            <div className="fz-cv11-cover">
                <PitchBlock ctx={ctx} />
                <span className="fz-cv11-caption">{`تشكيلة الجولة · الكابتن ${ctx.captainName}`}</span>
                <span className="fz-cv11-barcode" aria-hidden="true" />
            </div>
            <div className="fz-cv11-facts">
                <span><b>{num(ctx.season.total)}</b>الموسم</span>
                <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
                <span><b>{ctx.transfers.hit === null ? '—' : ctx.transfers.hit}</b>مخصوم</span>
                <span><b>{ctx.captainName}</b>الكابتن ×٢</span>
            </div>
            <div className="fz-cv11-navrow">
                <Arrows ctx={ctx} cls="fz-cv11-arrows" />
                <span className="fz-cv11-page">{`صفحة ${ctx.round}`}</span>
            </div>
            <p className="fz-cv11-line">{ctx.lockLine}</p>
        </div>
        <Tail ctx={ctx} />
    </div>;
}

// ─── ١٢) كارت الغلاف (ميكس ٩ + ٨) ───
export function PointsViewCoverCard({ ctx }: { ctx: PointsViewCtx }) {
    return <div className="fz-screen fz-cv fz-cv12">
        <div className="fz-cv12-card">
            <span className="fz-cv12-sheen" aria-hidden="true" />
            <span className="fz-cv12-edge" aria-hidden="true" />
            <div className="fz-cv12-top">
                <span className="fz-cv12-logo">فانتزي العرب</span>
                <span className="fz-cv12-issue">{`العدد ${ctx.round} · ٢٥ ديسمبر ٢٠٢٦`}</span>
            </div>
            <div className="fz-cv12-rule" aria-hidden="true" />
            <div className="fz-cv12-head">
                <span className="fz-cv12-kicker">{`غلاف العدد · نقاط ${arRound(ctx.round)}`}</span>
                <span className="fz-cv12-state">{ctx.stateLabel}</span>
            </div>
            <div className="fz-cv12-num">{num(ctx.total)}</div>
            <div className="fz-cv12-sub">نقطة في جولة واحدة</div>
            <div className="fz-cv12-win">
                <PitchBlock ctx={ctx} />
                <span className="fz-cv12-caption">{`تشكيلة الجولة · الكابتن ${ctx.captainName}`}</span>
            </div>
            <div className="fz-cv12-facts">
                <span><b>{num(ctx.season.total)}</b>الموسم</span>
                <span><b>{`${ctx.transfers.used}/${ctx.transfers.free}`}</b>انتقالات</span>
                <span><b>{ctx.transfers.hit === null ? '—' : ctx.transfers.hit}</b>مخصوم</span>
            </div>
            <div className="fz-cv12-foot">
                <span className="fz-cv12-barcode" aria-hidden="true" />
                <Arrows ctx={ctx} cls="fz-cv12-arrows" />
                <span className="fz-cv12-page">{`صفحة ${ctx.round}`}</span>
            </div>
        </div>
        <p className="fz-cv12-line">{ctx.lockLine}</p>
        <Tail ctx={ctx} />
    </div>;
}
