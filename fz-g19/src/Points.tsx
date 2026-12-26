import React, { useEffect, useMemo, useState } from 'react';
import { Gameweek, GAMEWEEKS, Player, Pos } from './data';
import { gameweekScores, MISSING_EVENT_FIELDS, MatchEvent, SCORE_ROWS } from './scoring';
import { FORMATIONS, FREE_TRANSFERS_PER_ROUND, GW_STATE_LABEL, RoundFix, arClock, arDay, formationById, gwState, lockAt, transfersForRound } from './gameweek';
import { PPos, RoundResult, RoundResults, roundPoints, roundResultFor, seasonPoints } from './pointcalc';
import { FEED_EVENTS_COMPLETE, STAT_SOURCES, hasRoundFeed, roundFeed } from './statsfeed';
import { Bench, Pitch } from './pitchkit';

// تاريخ غلاف العدد بأرقام عربية، وشكل الغلاف المعدني (mix-v12) اللي أمير اختاره.
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const arNum = (v: number | string) => String(v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
function issueDate(ts: number) {
    const d = new Date(ts);
    return `${arNum(d.getDate())} ${AR_MONTHS[d.getMonth()]} ${arNum(d.getFullYear())}`;
}
const FULL_NEED: Record<Pos, number> = { GK: 1, DF: 4, MF: 4, FW: 2 };
const POS_AR: Record<Pos, string> = { GK: 'حراسة', DF: 'دفاع', MF: 'وسط', FW: 'هجوم' };

// نقاطي: نقاط تشكيلته في كل جولة، محسوبة من إحصائيات كل لاعب في كل ماتش.
// اللي مصدره مش موجود بيتعرض «—» ومجموع الجولة يبقى «—» كمان لو ناقص.
export function Points({ ids, captain, vice, bench, formation, players, byId, positions, fixed, roundResults, onStoreRound, onSwap, onPromote, onDemote, onSaveTeam }: {
    ids: string[];
    captain: string;
    vice: string;
    bench: string[];
    formation?: string;
    players: Player[];
    byId: Map<string, Player>;
    positions: Record<string, PPos>;
    fixed?: Record<string, RoundFix>;
    roundResults?: RoundResults;
    onStoreRound?: (result: RoundResult) => void;
    // تبديل بديل بأساسي في نفس المركز، وحفظ التشكيلة.
    onSwap?: (starterId: string, benchId: string) => void;
    onPromote?: (benchId: string) => void;
    onDemote?: (starterId: string) => void;
    onSaveTeam?: () => string;
}) {
    const rounds = useMemo(() => GAMEWEEKS.slice().reverse(), []);
    const latestWithSquad = rounds.find((g) => g.done > 0) || rounds[0];
    const [round, setRound] = useState<number>(latestWithSquad ? latestWithSquad.round : 0);
    const gw: Gameweek | undefined = GAMEWEEKS.find((g) => g.round === round);

    const fix = fixed ? fixed[String(round)] : undefined;
    const squadForRound = fix
        ? { ids: fix.ids, captain: fix.captain, vice: fix.vice, bench: fix.bench }
        : { ids, captain, vice, bench };
    const feed = hasRoundFeed('egypt', round) ? roundFeed('egypt', round) : undefined;
    // الجولة تبقى «كاملة» لما نتايجها كلها موجودة وإحصائيات كل ماتشاتها وصلت.
    const roundComplete = Boolean(gw && gw.total > 0 && gw.done >= gw.total && feed && feed.matches >= gw.total);
    const live = feed && squadForRound.ids.length > 0
        ? roundPoints({ round, at: new Date().toISOString(), fix: squadForRound, positions, stats: feed.stats, absentIsZero: roundComplete })
        : undefined;
    const stored = roundResultFor(roundResults, round);
    // الجولة المثبتة نتيجتها المحفوظة هي المرجع، وغير كده بنحسب من الداتا الحالية.
    const shown = fix && stored ? stored : (live || stored);
    const season = seasonPoints(roundResults);

    // النتيجة الكاملة بس هي اللي بتتحفظ، في نسخة مربوطة بتشكيلة الجولة المثبتة.
    const complete = Boolean(live && live.complete);
    useEffect(() => {
        if (!onStoreRound || !fix || !live || !complete || stored) return;
        onStoreRound(live);
    }, [onStoreRound, round, Boolean(fix), complete, Boolean(stored)]);

    const hasSquad = squadForRound.ids.length > 0;
    const arRound = (n: number) => `الجولة ${n}`;
    const num = (v: number | null | undefined) => (typeof v === 'number' ? v : '—');
    const nameOf = (id: string) => (byId.get(id) ? (byId.get(id) as Player).name : id);
    const waiting = shown ? shown.missing.map(nameOf) : [];

    // الصفوف: من نتيجة الجولة لما تكون محسوبة، وإلا من التشكيلة الحالية بخانات «—».
    const rows = shown
        ? shown.players.map((p) => {
            const player = byId.get(p.id);
            return {
                id: p.id,
                pos: player ? player.pos : ('MF' as const),
                name: player ? player.name : p.id,
                club: player ? player.clubName : '',
                points: p.points,
                bench: p.bench,
                captain: p.captain,
                vice: p.vice,
                matches: p.matches,
                known: p.points !== null,
            };
        })
        : gameweekScores({ ids, captain, vice, bench }, {} as Record<string, MatchEvent | undefined>, byId).scores.map((s) => ({
            id: s.player.id,
            pos: s.player.pos,
            name: s.player.name,
            club: s.player.clubName,
            points: null as number | null,
            bench: s.bench,
            captain: s.captain,
            vice: s.vice,
            matches: 0,
            known: false,
        }));

    const gwSt = gw ? gwState(gw, Date.now()) : 'open';
    const lockLine = gw
        ? `${gwSt === 'open' ? 'القفل' : 'اتقفلت'} ${arDay(lockAt(gw))} الساعة ${arClock(lockAt(gw))}`
        : '';
    const captainId = squadForRound.captain;
    const captainName = captainId ? nameOf(captainId) : '';
    const xi = squadForRound.ids.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    // الملعب مرآة لانتقالات: نفس خطة الفريق بكل خاناتها، واللاعب بينزل في خط مركزه بس.
    // الخانات الفاضية بتفضل قمصان بيضا، فالمشهد ما بيتغيرش لما تضيف لاعب.
    const pitchNeed = formationById(formation || '4-4-2').need;
    const benchPlayers = squadForRound.bench.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    // تبديل البدلاء بالأساسيين: دوسة على البديل ثم دوسة على الأساسي في نفس المركز.
    const [selBench, setSelBench] = useState<string | null>(null);
    const [swapMsg, setSwapMsg] = useState<string | null>(null);
    const [saveMsg, setSaveMsg] = useState<string | null>(null);
    const [saveOk, setSaveOk] = useState(false);

    const pickBench = (id: string) => {
        const bp = byId.get(id);
        setSelBench(id);
        setSaveMsg(null);
        setSwapMsg(bp ? `اخترت ${bp.name} (${POS_AR[bp.pos]}) — دوس على أساسي في نفس المركز.` : null);
    };
    const pickStarter = (id: string) => {
        if (!selBench) {
            const st = byId.get(id);
            setSwapMsg(st ? `${st.name} أساسي — للتبديل: دوس على بديل من تحت الأول.` : null);
            return;
        }
        const st = byId.get(id);
        const bp = byId.get(selBench);
        if (!st || !bp) return;
        if (st.pos !== bp.pos) {
            setSwapMsg(`مش ينفع: ${bp.name} ${POS_AR[bp.pos]} و${st.name} ${POS_AR[st.pos]} — لازم نفس المركز.`);
            return;
        }
        onSwap?.(st.id, bp.id);
        setSwapMsg(`${bp.name} دخل مكان ${st.name} · نفس المركز (${POS_AR[st.pos]})`);
        setSelBench(null);
    };

    // السحب: بنمسك النقطة الصغيرة على الكارت، الكارت يتحرك مع الصباع، ولما نسيب فوق سلوت تاني بيتم التبديل.
    // touch-action:none على النقطة بس، فالتمرير في باقي الصفحة زي ما هو.
    useEffect(() => {
        const root = document.querySelector('.fz-cv12-win') as HTMLElement | null;
        if (!root) return;
        let ghost: HTMLElement | null = null;
        let srcId: string | null = null;
        let srcEl: HTMLElement | null = null;
        let w = 0, h = 0;

        const cleanup = () => {
            if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
            if (srcEl) srcEl.classList.remove('is-dragging');
            ghost = null; srcId = null; srcEl = null;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
        };
        const onMove = (ev: PointerEvent) => {
            if (!ghost) return;
            ghost.style.left = `${ev.clientX - w / 2}px`;
            ghost.style.top = `${ev.clientY - h / 2}px`;
        };
        const onCancel = () => cleanup();
        const onUp = (ev: PointerEvent) => {
            if (!ghost || !srcId) { cleanup(); return; }
            const dragged = srcId;
            const under = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
            const targetCard = under ? under.closest('[data-pid]') as HTMLElement | null : null;
            const targetSlot = under ? under.closest('.fz-slot, .fz-bench-slot') as HTMLElement | null : null;
            const isBenchSrc = !!(srcEl && srcEl.classList.contains('fz-bench-slot'));
            const dp = byId.get(dragged);
            cleanup();
            if (!dp) return;
            if (targetCard && targetCard !== srcEl) {
                const tid = targetCard.getAttribute('data-pid') || '';
                const tp = byId.get(tid);
                if (!tp) return;
                const isBenchTgt = targetCard.classList.contains('fz-bench-slot');
                if (isBenchTgt === isBenchSrc) {
                    setSwapMsg('الاتنين في نفس الصف — اسحب بديل على أساسي أو العكس.');
                    return;
                }
                if (tp.pos !== dp.pos) {
                    setSwapMsg(`مش ينفع: ${dp.name} ${POS_AR[dp.pos]} و${tp.name} ${POS_AR[tp.pos]} — لازم نفس المركز.`);
                    return;
                }
                if (isBenchSrc) onSwap?.(tid, dragged); else onSwap?.(dragged, tid);
                setSwapMsg(`${dp.name} ${isBenchSrc ? 'دخل مكان' : 'نزل مكان'} ${tp.name} · نفس المركز (${POS_AR[dp.pos]})`);
                setSelBench(null);
                return;
            }
            if (targetSlot && targetSlot.classList.contains('fz-kit-empty')) {
                const pos = targetSlot.getAttribute('data-pos');
                if (pos !== dp.pos) {
                    setSwapMsg(`مش ينفع: ${dp.name} ${POS_AR[dp.pos]} والخانة ${pos === 'BENCH' ? 'بدلاء' : POS_AR[pos as Pos] || ''} — لازم نفس المركز.`);
                    return;
                }
                if (pos === 'BENCH' && !isBenchSrc) { onDemote?.(dragged); setSwapMsg(`${dp.name} نزل للبدلاء.`); return; }
                if (pos !== 'BENCH' && isBenchSrc) { onPromote?.(dragged); setSwapMsg(`${dp.name} طلع للأساسي.`); return; }
                setSwapMsg('اللاعب في مكانه بالفعل.');
                return;
            }
            setSwapMsg(null);
        };
        const onDown = (ev: PointerEvent) => {
            const handle = (ev.target as HTMLElement).closest('[data-drag-id]') as HTMLElement | null;
            if (!handle) return;
            const id = handle.getAttribute('data-drag-id') || '';
            const card = handle.closest('[data-pid]') as HTMLElement | null;
            if (!id || !card) return;
            ev.preventDefault();
            srcId = id; srcEl = card;
            const r = card.getBoundingClientRect();
            w = r.width; h = r.height;
            ghost = card.cloneNode(true) as HTMLElement;
            ghost.classList.add('fz-drag-ghost');
            ghost.style.width = `${w}px`; ghost.style.height = `${h}px`;
            ghost.style.left = `${r.left}px`; ghost.style.top = `${r.top}px`;
            document.body.appendChild(ghost);
            card.classList.add('is-dragging');
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onCancel);
        };
        root.addEventListener('pointerdown', onDown);
        return () => { root.removeEventListener('pointerdown', onDown); cleanup(); };
    }, [byId, onSwap, onPromote, onDemote, JSON.stringify(squadForRound.ids), JSON.stringify(squadForRound.bench)]);

    // الحفظ بيقول إيه الناقص قبل ما يحفظ أي حاجة — مش بيحفظ بصمت.
    const saveTeam = () => {
        const have: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        xi.forEach((p) => { have[p.pos] = (have[p.pos] || 0) + 1; });
        const gaps: string[] = [];
        (['GK', 'DF', 'MF', 'FW'] as Pos[]).forEach((pos) => {
            const d = pitchNeed[pos] - have[pos];
            if (d > 0) gaps.push(`${arNum(d)} ${POS_AR[pos]}`);
        });
        if (gaps.length) {
            setSaveOk(false);
            setSaveMsg(`التشكيلة ناقصة: ${gaps.join(' · ')}`);
            return;
        }
        if (benchPlayers.length < 4) {
            setSaveOk(false);
            setSaveMsg(`ناقص ${arNum(4 - benchPlayers.length)} بديل على الدكة`);
            return;
        }
        const res = onSaveTeam ? onSaveTeam() : 'اتحفظت التشكيلة';
        setSaveOk(true);
        setSaveMsg(res);
    };
    // أندية ماتشاتها لسه ما خلصتش: نقاط لاعيبتها «—» لحد صافرة النهاية، مش صفر.
    const pendingClubs = feed ? feed.pendingClubs : [];
    const waitingMatch = (club: string) => pendingClubs.indexOf(club) >= 0;
    const pointMap: Record<string, number | null> = {};
    (shown ? shown.players : []).forEach((p) => { pointMap[p.id] = p.points; });
    const transfersUsed = transfersForRound(fixed, round, squadForRound.ids);

    return <div className="fz-screen fz-points">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">نقاطي</span>
            <span className="fz-screen-icons" aria-hidden="true">★</span>
        </div>

        <div className="fz-screen fz-cv fz-cv12">
            <div className="fz-cv12-card">
                <span className="fz-cv12-edge" aria-hidden="true" />
                <div className="fz-cv12-top">
                    <span className="fz-cv12-logo">فانتزي العرب</span>
                    <span className="fz-cv12-issue">{gw ? `العدد ${round} · ${issueDate(lockAt(gw))}` : `العدد ${round}`}</span>
                </div>
                <div className="fz-cv12-rule" aria-hidden="true" />
                <div className="fz-cv12-head">
                    <span className="fz-cv12-kicker">{`غلاف العدد · نقاط ${arRound(round)}`}</span>
                    <span className="fz-cv12-state">{gw ? GW_STATE_LABEL[gwSt] : ''}</span>
                </div>
                <div className="fz-cv12-num">{num(shown ? shown.total : null)}</div>
                <div className="fz-cv12-sub">نقطة في جولة واحدة</div>
                <div className="fz-cv12-win">
                    <Pitch picked={xi} need={pitchNeed} captain={squadForRound.captain} vice={squadForRound.vice}
                        points={pointMap}
                        drag onOpenPlayer={(id) => pickStarter(id)} onOpenSlot={() => {}} />
                    {benchPlayers.length > 0
                        ? <Bench drag bench={benchPlayers} onOpenPlayer={(id) => pickBench(id)} onOpenSlot={() => {}} />
                        : null}
                    <span className="fz-cv12-caption">
                        {captainName ? `تشكيلة الجولة · الكابتن ${captainName}` : 'تشكيلة الجولة'}
                    </span>
                    <p className="fz-team-hint">للتبديل: امسك النقطة الصغيرة على الكارت واسحب اللاعب لحد ما يبقى فوق اللاعب التاني، وسيب — لازم نفس المركز.</p>
                    {swapMsg ? <p className="fz-team-swap-msg">{swapMsg}</p> : null}
                    <button type="button" className={saveOk ? 'fz-team-save is-ok' : 'fz-team-save'} onClick={saveTeam}>
                        {saveOk ? 'اتحفظت ✓' : 'حفظ التشكيلة'}
                    </button>
                    {saveMsg ? <p className={saveOk ? 'fz-team-save-msg is-ok' : 'fz-team-save-msg'}>{saveMsg}</p> : null}
                </div>
                <div className="fz-cv12-facts">
                    <span><b>{num(season.total)}</b>{season.rounds > 0 ? `الموسم (${season.rounds} جولة)` : 'الموسم'}</span>
                    <span><b>{`${transfersUsed}/${FREE_TRANSFERS_PER_ROUND}`}</b>انتقالات</span>
                    <span><b>—</b>مخصوم</span>
                </div>
                <div className="fz-cv12-foot">
                    <span className="fz-cv12-barcode" aria-hidden="true" />
                    <span className="fz-cv12-arrows">
                        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي قبل"
                            onClick={() => setRound(Math.max(rounds[rounds.length - 1].round, round - 1))}
                            disabled={round <= rounds[rounds.length - 1].round}>‹</button>
                        <button type="button" className="fz-pv-arrow" aria-label="الجولة اللي بعد"
                            onClick={() => setRound(Math.min(rounds[0].round, round + 1))}
                            disabled={round >= rounds[0].round}>›</button>
                    </span>
                    <span className="fz-cv12-page">{`صفحة ${round}`}</span>
                </div>
            </div>
            <p className="fz-cv12-line">{lockLine}</p>
        </div>

        <div className="fz-pt-rounds" role="group" aria-label="الجولات">
            {rounds.map((g) => <button type="button" key={g.round} className="fz-pt-round"
                aria-pressed={g.round === round} onClick={() => setRound(g.round)}>
                <span className="fz-pt-round-num">{g.round}</span>
                <span className="fz-pt-round-sub">{g.done}/{g.total}</span>
            </button>)}
        </div>

        <p className="fz-pt-roundline">
            {gw ? `${arRound(gw.round)} · ${gw.total} ماتش · ${gw.done} خلصوا` : 'اختار جولة'}
        </p>

        {gw ? <p className="fz-pt-roundline">{`انتقال مجاني ${FREE_TRANSFERS_PER_ROUND} لكل جولة، والزيادة عليها خصم (المقدار مش منشور)`}</p> : null}

        {!hasSquad
            ? <div className="fz-pt-note">
                <p className="fz-pt-note-title">لسه مفيش تشكيل</p>
                <p className="fz-pt-note-text">ابنِ فريقك من تاب «فريقي»، والنقاط هتتحسب على التشكيل اللي بتحفظه.</p>
            </div>
            : <>
                {feed && shown
                    ? <p className="fz-pt-roundline">
                        {fix
                            ? `محسوبة على التشكيلة المثبتة للجولة ${round} (${fix.at ? fix.at.slice(0, 10) : ''})`
                            : `محسوبة على تشكيلتك الحالية — الجولة ${round} مش مثبتة`}
                        {` · ${feed.matches} ماتش · ${feed.players} لاعب بإحصائيات`}
                    </p>
                    : null}

                {feed && feed.pending > 0
                    ? <p className="fz-pt-roundline">{`${feed.pending} ماتش في الجولة لسه ما خلصش — نقاط لاعبيه بتظهر «—» بعد صافرة النهاية.`}</p>
                    : null}

                {!feed
                    ? <div className="fz-pt-wait">
                        <p className="fz-pt-wait-title">النقاط مستنية إحصائيات الماتشات</p>
                        <p className="fz-pt-wait-text">
                            حساب النقاط جاهز ومبني على جدول نقاط المستند، بس مفيش إحصائيات لاعبين للجولة دي لسه.
                            عشان كده الأرقام هنا فاضية بدل ما تكون تخمين.
                        </p>
                        <p className="fz-pt-wait-sub">الحقول الناقصة:</p>
                        <ul className="fz-pt-wait-list">
                            {MISSING_EVENT_FIELDS.map((f) => <li key={f}>{f}</li>)}
                        </ul>
                    </div>
                    : null}

                {feed && shown && !shown.complete
                    ? <p className="fz-pt-roundline">مجموع الجولة «—» لأن فيه لاعبين لسه من غير بيانات، ومش بنحسبهم صفر.</p>
                    : null}

                {waiting.length > 0
                    ? <p className="fz-pt-roundline">{`مستني بيانات: ${waiting.join('، ')}`}</p>
                    : null}

                <div className="fz-pt-list">
                    {rows.filter((s) => !s.bench).map((s) => <div className="fz-pt-row" key={s.id}>
                        <span className={`fz-pt-pos is-${s.pos}`}>{s.pos}</span>
                        <span className="fz-pt-name">
                            {s.name}
                            {s.captain ? <span className="fz-pt-badge">C</span> : null}
                            {s.vice ? <span className="fz-pt-badge is-vice">V</span> : null}
                            {s.points === null && waitingMatch(s.club) ? <span className="fz-pt-pend">ماتشه لسه</span> : null}
                            <span className="fz-pt-club">{s.club}</span>
                        </span>
                        <span className="fz-pt-val">{num(s.points)}</span>
                    </div>)}
                    {rows.some((s) => s.bench) ? <>
                        <p className="fz-pt-bench-head">البدلاء</p>
                        {rows.filter((s) => s.bench).map((s) => <div className="fz-pt-row is-bench" key={s.id}>
                            <span className={`fz-pt-pos is-${s.pos}`}>{s.pos}</span>
                            <span className="fz-pt-name">
                                {s.name}
                                {s.points === null && waitingMatch(s.club) ? <span className="fz-pt-pend">ماتشه لسه</span> : null}
                                <span className="fz-pt-club">{s.club}</span>
                            </span>
                            <span className="fz-pt-val">{num(s.points)}</span>
                        </div>)}
                    </> : null}
                </div>

                {feed
                    ? <div className="fz-pt-wait">
                        <p className="fz-pt-wait-title">إيه اللي محسوب وإيه مصدره</p>
                        <ul className="fz-pt-wait-list">
                            {STAT_SOURCES.map((s) => <li key={s.id}>{`${s.label}: ${s.source}`}</li>)}
                        </ul>
                        <p className="fz-pt-wait-text">
                            {FEED_EVENTS_COMPLETE
                                ? 'قايمة أحداث الماتش كاملة، فغياب حدث «جزاء مهدر» معناه صفر فعليًا.'
                                : 'قايمة أحداث الماتش مش كاملة، فإهدار الجزاء بيتحسب «—».'}
                        </p>
                    </div>
                    : null}
            </>}

        <details className="fz-pt-rules">
            <summary>جدول النقاط من المستند</summary>
            <div className="fz-pt-table">
                <div className="fz-pt-tr is-head">
                    <span>الخاصية</span><span>حارس</span><span>مدافع</span><span>وسط</span><span>مهاجم</span>
                </div>
                {SCORE_ROWS.map((r) => <div className="fz-pt-tr" key={r.id}>
                    <span>{r.label}</span>
                    <span>{r.gk ?? '—'}</span>
                    <span>{r.df ?? '—'}</span>
                    <span>{r.mf ?? '—'}</span>
                    <span>{r.fw ?? '—'}</span>
                </div>)}
            </div>
            <p className="fz-pt-rule-note">الكابتن تتضاعف نقاطه مرة واحدة في الجولة، ونائبه ياخد الشارة لو الكابتن مالعبش. البدلاء بياخدوا نقاطهم برضه وبتتضاف على إجمالي الجولة.</p>
            <p className="fz-pt-rule-note">التبديل التلقائي وقيمة خصم الانتقالات الزيادة لسه المستند ساكت عنهم — مستنيين قرارك، ومش مطبّقين أي قاعدة من عندنا.</p>
        </details>
    </div>;
}
