import React from 'react';
import { Player, Pos } from './data';
import { CLUB_COLOR } from './clubColors';
import { CLUB_CREST } from './crests';

// The pitch and the shirt are shared by فريقي and اسكاوتنج, so they live here once.

export const POS_LABEL: Record<Pos, string> = { GK: 'حراسة', DF: 'دفاع', MF: 'وسط', FW: 'هجوم' };
export const ROW_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
export const ROW_PAD: Record<Pos, string> = { GK: '30%', DF: '14%', MF: '9%', FW: '4%' };

// A player whose position is missing from the source is never called by a guessed position.
export function posText(pos: Pos, unknown?: boolean) {
    return unknown ? 'مركزه مش معروف' : POS_LABEL[pos];
}

const CONNECTORS = ['عبد', 'أبو', 'ابو', 'بن', 'أمين'];
// Family names that are really given names: a chip reading «أحمد» alone tells nobody who it is.
const GENERIC = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'حسن', 'حسين', 'علي', 'سيد', 'إبراهيم', 'خالد', 'عمر', 'يوسف', 'كريم', 'طارق', 'سامي', 'رضا', 'سعد', 'سعيد'];

export function shortName(full: string) {
    const parts = full.trim().split(/\s+/);
    if (parts.length === 1) return full;
    const last = parts[parts.length - 1];
    const before = parts[parts.length - 2];
    if (CONNECTORS.indexOf(before) >= 0) return `${before} ${last}`;
    if (GENERIC.indexOf(last) >= 0) return `${before} ${last}`;
    return last;
}

export function millions(n: number) {
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? `${r}M` : `${r.toFixed(1)}M`;
}

export function isLight(hex: string) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.82;
}

export function lum(hex: string) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function rgba(hex: string, a: number) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// Text colour that stays readable on top of a club colour.
export function inkFor(hex: string) {
    return lum(hex) > 0.55 ? '#0a0c10' : '#ffffff';
}

export function Kit({ club, empty }: { club?: string; empty?: boolean }) {
    if (empty) {
        return <span className="fz-kit-svg" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="100%" height="100%">
                <path d="M21 7 L9 13.5 L4.5 24.5 L13.5 28.5 L13.5 57 L50.5 57 L50.5 28.5 L59.5 24.5 L55 13.5 L43 7 C40 12.5 24 12.5 21 7 Z"
                    fill="#ffffff" stroke="rgba(10,20,16,0.55)" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M9 13.5 L4.5 24.5 L13.5 28.5 L13.5 19 Z" fill="rgba(0,0,0,0.07)" />
                <path d="M55 13.5 L59.5 24.5 L50.5 28.5 L50.5 19 Z" fill="rgba(0,0,0,0.07)" />
                <path d="M21 7 C24 12.5 40 12.5 43 7" fill="none" stroke="rgba(16,28,44,0.2)" strokeWidth="1.7" />
                <path d="M32 26 V48 M22 37 H42" stroke="rgba(16,28,44,0.18)" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
        </span>;
    }
    const color = CLUB_COLOR[club || ''] || '#585254';
    const light = isLight(color);
    const stroke = light ? 'rgba(14,18,26,0.72)' : 'rgba(0,0,0,0.4)';
    return <span className="fz-kit-svg" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="100%" height="100%">
            <path d="M21 7 L9 13.5 L4.5 24.5 L13.5 28.5 L13.5 57 L50.5 57 L50.5 28.5 L59.5 24.5 L55 13.5 L43 7 C40 12.5 24 12.5 21 7 Z"
                fill={color} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M9 13.5 L4.5 24.5 L13.5 28.5 L13.5 19 Z" fill="rgba(0,0,0,0.16)" />
            <path d="M55 13.5 L59.5 24.5 L50.5 28.5 L50.5 19 Z" fill="rgba(0,0,0,0.16)" />
            <path d="M21 7 C24 12.5 40 12.5 43 7" fill="none" stroke={light ? 'rgba(20,24,38,0.3)' : 'rgba(255,255,255,0.45)'} strokeWidth="1.8" />
            <path d="M13.5 30 H50.5 V57 H13.5 Z" fill="rgba(0,0,0,0.1)" />
            <path d="M13.5 30 H50.5 V38 H13.5 Z" fill="rgba(255,255,255,0.12)" />
        </svg>
    </span>;
}

// Shirt badge for players whose number is not published: a simple crest drawn
// from the club's own colour, so the shirt never reads as blank.
export function ClubCrest({ club, small }: { club?: string; small?: boolean }) {
    const c = CLUB_COLOR[club || ''] || '#585254';
    const ink = isLight(c) ? '#0d1117' : '#ffffff';
    const src = CLUB_CREST[club || ''];
    // The badge sits on a plate that flips with the kit, so a white crest stays
    // readable on a white shirt and a dark crest on a dark one.
    const plate = isLight(c) ? 'rgba(10,14,20,0.88)' : 'rgba(255,255,255,0.95)';
    const cls = small ? 'fz-crest fz-crest-sm' : 'fz-crest';
    if (src) {
        return <span className={cls} style={{ background: plate }} aria-hidden="true">
            <img loading="lazy" decoding="async" src={src} alt="" />
        </span>;
    }
    return <span className={cls} aria-hidden="true">
        <svg viewBox="0 0 20 22" width="100%" height="100%">
            <path d="M10 1.4 L18.3 4.2 V11.4 C18.3 16.3 14.7 19.8 10 21.2 C5.3 19.8 1.7 16.3 1.7 11.4 V4.2 Z"
                fill={ink} stroke={c} strokeWidth="2.1" strokeLinejoin="round" />
            <path d="M3.4 9.5 H16.6 V12.8 H3.4 Z" fill={c} opacity="0.95" />
            <circle cx="10" cy="5.8" r="1.85" fill={c} opacity="0.95" />
        </svg>
    </span>;
}

// The shirt mark: the player's number when it is published, the club crest when it is not.
// Shared so every pitch draws the same shirt.
// The shirt mark: the player's number when it is published, the club crest when it is not.
// Shared so every pitch draws the same shirt.
export function ShirtMark({ club, num, small }: { club?: string; num?: number; small?: boolean }) {
    if (num) {
        return <span className="fz-kit-num"
            style={{ color: isLight(CLUB_COLOR[club || ''] || '#585254') ? '#10141c' : '#ffffff' }}>{num}</span>;
    }
    return <ClubCrest club={club} small={small} />;
}

export function Dots() {
    return <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden="true">
        <circle cx="2" cy="6" r="1.2" fill="#c9ced6" />
        <circle cx="6" cy="6" r="1.2" fill="#c9ced6" />
        <circle cx="10" cy="6" r="1.2" fill="#c9ced6" />
    </svg>;
}

// نقاط اللاعب في الجولة بتتحط على القميص لما تتبعت، والملعب نفسه ما بيتغيرش من غيرها.
export function PlayerSlot({ player, captain, vice, points, club, bench, onOpen, drag, plain }: {
    player: Player; captain: boolean; vice: boolean; points?: number | null; club?: boolean; bench?: boolean; onOpen: () => void;
    // مقبض السحب: النقطة الصغيرة اللي بتمسك منها الكارت وتحرّكه (زي الفيديو).
    drag?: boolean;
    // نقاطي: الكارت بنقاط اللاعب بس — من غير سعر ومن غير نقطة السحب فوق.
    plain?: boolean;
}) {
    return <button type="button" className={bench ? 'fz-slot is-bench' : 'fz-slot'} data-pid={player.id} onClick={onOpen}
        aria-label={`${player.name}، ${player.clubName}، ${millions(player.price)}. افتح قائمة اللاعب`}>
        {drag && !plain ? <span className="fz-drag-dot" data-drag-id={player.id} aria-hidden="true" /> : null}
        {plain
            ? null
            : <span className="fz-price-row">
                <span className="fz-price">{millions(player.price)}</span>
                {bench ? null : <span className="fz-dots"><Dots /></span>}
            </span>}
        <span className="fz-kit-wrap">
            <Kit club={player.club} />
            <ShirtMark club={player.club} num={player.num} />
            {captain ? <span className="fz-cap">C</span> : null}
            {vice ? <span className="fz-vice">V</span> : null}
            {points === undefined ? null : <span className="fz-slot-pts">{points === null ? '—' : points}</span>}
        </span>
        <span className="fz-name">{player.name}</span>
        {club ? <span className="fz-club">{player.clubName}</span> : null}
    </button>;
}

export function EmptySlot({ pos, onOpen }: { pos: Pos; onOpen: () => void }) {
    return <button type="button" className="fz-slot fz-kit-empty" data-pos={pos} onClick={onOpen}
        aria-label={`خانة فاضية في ${POS_LABEL[pos]}. اضغط لاختيار لاعب`}>
        <span className="fz-spacer" aria-hidden="true" />
        <span className="fz-kit-wrap"><Kit empty /></span>
    </button>;
}

// The turf, the box, the goal and the flags: everything behind the players.
export function PitchChrome() {
    return <>
        <div className="fz-turf" aria-hidden="true">
            <span className="fz-turf-stripe" />
        </div>
        <svg className="fz-pbox" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="fz-pbox-halo" vectorEffect="non-scaling-stroke" d="M27 0 H73 L81.24 40.8 H18.76 Z" />
            <path className="fz-pbox-line" vectorEffect="non-scaling-stroke" d="M27 0 H73 L81.24 40.8 H18.76 Z" />
            <path className="fz-pbox-halo" vectorEffect="non-scaling-stroke" d="M39 40.8 Q50 45 61 40.8" />
            <path className="fz-pbox-line" vectorEffect="non-scaling-stroke" d="M39 40.8 Q50 45 61 40.8" />
        </svg>
        <svg className="fz-goal" viewBox="0 0 150 50" preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <linearGradient id="fzGoalFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
                    <stop offset="100%" stopColor="rgba(255,255,255,0.03)" />
                </linearGradient>
                <filter id="fzGoalGlow" x="-20%" y="-40%" width="140%" height="180%">
                    <feGaussianBlur stdDeviation="1.1" result="b" />
                    <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
            </defs>
            <path d="M9 47 V17 Q9 13 13 13 H137 Q141 13 141 17 V47 Z" fill="url(#fzGoalFill)" stroke="none" />
            <g stroke="rgba(255,255,255,0.26)" strokeWidth="1.05" fill="none" strokeLinecap="round">
                <path d="M24 15 Q24.8 31 24 47 M42 15 Q42.8 31 42 47 M60 15 Q60.8 31 60 47 M78 15 Q78.8 31 78 47 M96 15 Q96.8 31 96 47 M114 15 Q114.8 31 114 47 M132 15 Q132.8 31 132 47" />
                <path d="M9 26 Q75 26.9 141 26 M9 35 Q75 35.9 141 35 M9 43 Q75 43.9 141 43" />
            </g>
            <path d="M9 48 V17 Q9 13 13 13 H137 Q141 13 141 17 V48" fill="none"
                stroke="rgba(255,255,255,0.78)" strokeWidth="3" strokeLinecap="round" filter="url(#fzGoalGlow)" />
        </svg>
        <span className="fz-flag fz-flag-a" aria-hidden="true"><i /></span>
        <span className="fz-flag fz-flag-b" aria-hidden="true"><i /></span>
    </>;
}

export function Pitch({ picked, need, captain, vice, points, pad, variant, showClub, benchIds, onOpenPlayer, onOpenSlot, drag, plain }: {
    picked: Player[];
    need: Record<Pos, number>;
    captain: string;
    vice: string;
    points?: Record<string, number | null>;
    pad?: Record<Pos, string>;
    variant?: 'xv';
    showClub?: boolean;
    benchIds?: string[];
    onOpenPlayer: (id: string) => void;
    onOpenSlot: (pos: Pos) => void;
    drag?: boolean;
    plain?: boolean;
}) {
    const pads = pad || ROW_PAD;
    return <div className={variant === 'xv' ? 'fz-pitch fz-pitch-xv' : 'fz-pitch'}>
        <PitchChrome />
        <div className="fz-lines">
            {ROW_ORDER.map((pos) => {
                const inPos = picked.filter((p) => p.pos === pos).slice(0, need[pos]);
                const empty = Math.max(0, need[pos] - inPos.length);
                // The halfway line and the centre circle hang on the midfield row, so the
                // midfield line always stands inside the circle instead of near it.
                return <div className={pos === 'MF' ? 'fz-line-wrap fz-line-mid' : 'fz-line-wrap'} key={pos}
                    style={pos === 'DF' ? { marginTop: -8, marginBottom: 8 } : undefined}>
                    {pos === 'MF'
                        ? <>
                            <span className="fz-mark fz-mark-half" aria-hidden="true" />
                            <span className="fz-mark fz-mark-circle" aria-hidden="true" />
                        </>
                        : null}
                    <div className="fz-line" style={{ paddingInline: pads[pos] }}>
                        {inPos.map((p) => <PlayerSlot key={p.id} player={p}
                            captain={captain === p.id} vice={vice === p.id}
                            points={points ? points[p.id] : undefined}
                            club={showClub}
                            bench={benchIds ? benchIds.indexOf(p.id) >= 0 : false}
                            drag={drag}
                            plain={plain}
                            onOpen={() => onOpenPlayer(p.id)} />)}
                        {Array.from({ length: empty }).map((_, i) => <EmptySlot key={`e-${pos}-${i}`}
                            pos={pos} onOpen={() => onOpenSlot(pos)} />)}
                    </div>
                </div>;
            })}
        </div>
    </div>;
}

export function Bench({ bench, points, captain, vice, onOpenPlayer, onOpenSlot, drag, plain }: {
    bench: Player[];
    // نقاط الجولة على البدلاء: نفس مصدر نقاط الأساسيين، و«—» لما النقاط مش متاحة.
    points?: Record<string, number | null>;
    // الشارة ممكن تكون على بديل، فبتظهر على كارت الدكة زي الأساسي.
    captain?: string;
    vice?: string;
    plain?: boolean;
    onOpenPlayer: (id: string) => void;
    onOpenSlot: () => void;
    drag?: boolean;
}) {
    const empty = Math.max(0, 4 - bench.length);
    return <div className="fz-bench">
        <div className="fz-bench-head">
            <span className="fz-bench-title">البدلاء</span>
            <span className="fz-bench-count">{`${bench.length}/4`}</span>
            <span className="fz-bench-rule" />
        </div>
        <div className="fz-bench-row">
            {bench.map((p) => <button type="button" className="fz-bench-slot" key={p.id} data-pid={p.id} data-pos={p.pos} onClick={() => onOpenPlayer(p.id)}
                aria-label={`${p.name}، ${p.clubName}، ${millions(p.price)}، بديل. افتح قائمة اللاعب`}>
                {drag && !plain ? <span className="fz-drag-dot" data-drag-id={p.id} aria-hidden="true" /> : null}
                <span className="fz-bench-kit">
                    <Kit club={p.club} />
                    <ShirtMark club={p.club} num={p.num} small />
                    {points && p.id in points
                        ? <span className="fz-bench-pts">{points[p.id] === null ? '—' : points[p.id]}</span>
                        : null}
                    {captain === p.id ? <span className="fz-bench-cap">C</span> : null}
                    {vice === p.id ? <span className="fz-bench-cap is-vice">V</span> : null}
                </span>
                <span className="fz-bench-name">{p.name}</span>
                <span className="fz-bench-club">{p.clubName}</span>
                {plain ? null : <span className="fz-bench-price">{millions(p.price)}</span>}
            </button>)}
            {Array.from({ length: empty }).map((_, i) => <button type="button" className="fz-bench-slot fz-bench-empty"
                key={`b-${i}`} data-pos="BENCH" onClick={onOpenSlot}
                aria-label="خانة فاضية في البدلاء. اضغط لاختيار لاعب">
                <span className="fz-bench-kit"><Kit empty /></span>
            </button>)}
        </div>
    </div>;
}

// السحب: في «انتقالات» بنمسك النقطة الصغيرة على الكارت. في «فريقي» مفيش نقطة —
// بنمسك تيشيرت اللاعب نفسه، والنقل بيبدأ بعد ما الصباع يتحرك ٩ بكسل، فالدوسة العادية
// (والصباع اللي واقف مكانه) تفضل تفتح اللاعب وتطلّع صورته.
// touch-action:none على التيشيرت بس في «فريقي»، فالتمرير في باقي الصفحة زي ما هو.
export function attachTeamDrag(root: HTMLElement, opts: {
    byId: Map<string, Player>;
    onSwap?: (starterId: string, benchId: string) => void;
    onPromote?: (benchId: string) => void;
    onDemote?: (starterId: string) => void;
    onMessage: (msg: string | null) => void;
    onDone?: () => void;
    // فريقي: التيشيرت هو المقبض، والنقل بيبدأ بعد حركة واضحة مش من أول لمسة.
    shirt?: boolean;
}): () => void {
    const { byId, onSwap, onPromote, onDemote, onMessage, onDone, shirt } = opts;
    // نفس عتبة الضغطة المطوّلة في App (٩ بكسل): حركة أكبر = سحب، أقل = دوسة/ضغطة مطوّلة.
    const DRAG_THRESHOLD = 9;
    let pending: { id: string; card: HTMLElement; x: number; y: number } | null = null;
    let ghost: HTMLElement | null = null;
    let srcId: string | null = null;
    let srcEl: HTMLElement | null = null;
    let w = 0, h = 0;

    const cleanup = () => {
        if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
        if (srcEl) srcEl.classList.remove('is-dragging');
        ghost = null; srcId = null; srcEl = null; pending = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
    };
    // بيبدأ النقل من التيشيرت: أول ما الصباع يتحرك أكتر من العتبة بنطلّع نسخة من الكارت.
    const startGhost = (card: HTMLElement, x: number, y: number) => {
        const r = card.getBoundingClientRect();
        w = r.width; h = r.height;
        ghost = card.cloneNode(true) as HTMLElement;
        ghost.classList.add('fz-drag-ghost');
        ghost.style.width = `${w}px`; ghost.style.height = `${h}px`;
        ghost.style.left = `${r.left}px`; ghost.style.top = `${r.top}px`;
        document.body.appendChild(ghost);
        card.classList.add('is-dragging');
        if (ghost) { ghost.style.left = `${x - w / 2}px`; ghost.style.top = `${y - h / 2}px`; }
    };
    const onMove = (ev: PointerEvent) => {
        if (pending && !ghost) {
            const dx = ev.clientX - pending.x;
            const dy = ev.clientY - pending.y;
            if (Math.abs(dx) <= DRAG_THRESHOLD && Math.abs(dy) <= DRAG_THRESHOLD) return;
            srcId = pending.id;
            srcEl = pending.card;
            startGhost(pending.card, ev.clientX, ev.clientY);
            pending = null;
        }
        if (!ghost) return;
        ghost.style.left = `${ev.clientX - w / 2}px`;
        ghost.style.top = `${ev.clientY - h / 2}px`;
    };
    const onCancel = () => cleanup();
    const onUp = (ev: PointerEvent) => {
        if (!ghost || !srcId) { cleanup(); return; }
        // السحب خلص: بنمنع الدوسة اللي جاية بعد رفع الصباع إنها تفتح اللاعب كمان.
        suppressClick();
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
                onMessage('الاتنين في نفس الصف — اسحب بديل على أساسي أو العكس.');
                return;
            }
            if (tp.pos !== dp.pos) {
                onMessage(`مش ينفع: ${dp.name} ${POS_LABEL[dp.pos]} و${tp.name} ${POS_LABEL[tp.pos]} — لازم نفس المركز.`);
                return;
            }
            if (isBenchSrc) onSwap?.(tid, dragged); else onSwap?.(dragged, tid);
            onMessage(`${dp.name} ${isBenchSrc ? 'دخل مكان' : 'نزل مكان'} ${tp.name} · نفس المركز (${POS_LABEL[dp.pos]})`);
            onDone?.();
            return;
        }
        const emptySlot = targetSlot && (targetSlot.classList.contains('fz-kit-empty') || targetSlot.classList.contains('fz-bench-empty'));
        if (targetSlot && emptySlot) {
            const pos = targetSlot.getAttribute('data-pos');
            if (pos !== dp.pos) {
                onMessage(`مش ينفع: ${dp.name} ${POS_LABEL[dp.pos]} والخانة ${pos === 'BENCH' ? 'بدلاء' : POS_LABEL[pos as Pos] || ''} — لازم نفس المركز.`);
                return;
            }
            if (pos === 'BENCH' && !isBenchSrc) { onDemote?.(dragged); onMessage(`${dp.name} نزل للبدلاء.`); return; }
            if (pos !== 'BENCH' && isBenchSrc) { onPromote?.(dragged); onMessage(`${dp.name} طلع للأساسي.`); return; }
            onMessage('اللاعب في مكانه بالفعل.');
            return;
        }
        onMessage(null);
    };
    const suppressClick = () => {
        const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener('click', stop, true), 350);
    };
    const onDown = (ev: PointerEvent) => {
        if (shirt) {
            // فريقي: التيشيرت هو المقبض. بنستنى الحركة، فالدوسة والضغطة المطوّلة زي ما هما.
            const kit = (ev.target as HTMLElement).closest('.fz-kit-wrap, .fz-bench-kit') as HTMLElement | null;
            if (!kit) return;
            const card = kit.closest('[data-pid]') as HTMLElement | null;
            const id = card ? card.getAttribute('data-pid') || '' : '';
            if (!card || !id) return;
            pending = { id, card, x: ev.clientX, y: ev.clientY };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onCancel);
            return;
        }
        const handle = (ev.target as HTMLElement).closest('[data-drag-id]') as HTMLElement | null;
        if (!handle) return;
        const id = handle.getAttribute('data-drag-id') || '';
        const card = handle.closest('[data-pid]') as HTMLElement | null;
        if (!id || !card) return;
        ev.preventDefault();
        srcId = id; srcEl = card;
        startGhost(card, ev.clientX, ev.clientY);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
    };
    root.addEventListener('pointerdown', onDown);
    return () => { root.removeEventListener('pointerdown', onDown); cleanup(); };
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arDig = (n: number) => String(n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);

// الحفظ بيقول إيه الناقص قبل ما يحفظ أي حاجة — نفس الفحص في «فريقي» و«نقاطي».
export function teamSaveError(xi: Player[], bench: Player[], need: Record<Pos, number>): string | null {
    const have: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
    xi.forEach((p) => { have[p.pos] = (have[p.pos] || 0) + 1; });
    const gaps: string[] = [];
    (['GK', 'DF', 'MF', 'FW'] as Pos[]).forEach((pos) => {
        const d = need[pos] - have[pos];
        if (d > 0) gaps.push(`${arDig(d)} ${POS_LABEL[pos]}`);
    });
    if (gaps.length) return `التشكيلة ناقصة: ${gaps.join(' · ')}`;
    if (bench.length < 4) return `ناقص ${arDig(4 - bench.length)} بديل على الدكة`;
    return null;
}
