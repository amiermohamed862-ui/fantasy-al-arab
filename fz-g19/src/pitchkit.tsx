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
export function PlayerSlot({ player, captain, vice, points, club, bench, onOpen, moveDir, onMove }: {
    player: Player; captain: boolean; vice: boolean; points?: number | null; club?: boolean; bench?: boolean; onOpen: () => void;
    moveDir?: 'up' | 'down' | null; onMove?: () => void;
}) {
    const card = <button type="button" className={bench ? 'fz-slot is-bench' : 'fz-slot'} data-pid={player.id} onClick={onOpen}
        aria-label={`${player.name}، ${player.clubName}، ${millions(player.price)}. افتح قائمة اللاعب`}>
        <span className="fz-price-row">
            <span className="fz-price">{millions(player.price)}</span>
            {bench ? null : <span className="fz-dots"><Dots /></span>}
        </span>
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
    // سهم صغير بينقل اللاعب بين الأساسي والبدلاء من غير ما يفتح القائمة.
    // بيظهر بس لما النقلة متاحة فعلاً (فيه مكان في الوجهة).
    if (!moveDir || !onMove) return card;
    return <div className="fz-slot-cell">
        {card}
        <button type="button" className="fz-slot-move" onClick={onMove}
            aria-label={moveDir === 'up' ? `حرّك ${player.name} للأساسي` : `حرّك ${player.name} للبدلاء`}>
            <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" fill="none"
                stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                {moveDir === 'up' ? <path d="M6 9.5V2.8M2.9 5.9 6 2.7l3.1 3.2" /> : <path d="M6 2.5v6.7M2.9 6.1 6 9.3l3.1-3.2" />}
            </svg>
        </button>
    </div>;
}

export function EmptySlot({ pos, onOpen }: { pos: Pos; onOpen: () => void }) {
    return <button type="button" className="fz-slot fz-kit-empty" onClick={onOpen}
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

export function Pitch({ picked, need, captain, vice, points, pad, variant, showClub, benchIds, onOpenPlayer, onOpenSlot, canMove, onMove }: {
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
    canMove?: (p: Player) => 'up' | 'down' | null;
    onMove?: (p: Player) => void;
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
                            moveDir={canMove ? canMove(p) : null}
                            onMove={onMove ? () => onMove(p) : undefined}
                            onOpen={() => onOpenPlayer(p.id)} />)}
                        {Array.from({ length: empty }).map((_, i) => <EmptySlot key={`e-${pos}-${i}`}
                            pos={pos} onOpen={() => onOpenSlot(pos)} />)}
                    </div>
                </div>;
            })}
        </div>
    </div>;
}

export function Bench({ bench, onOpenPlayer, onOpenSlot }: {
    bench: Player[];
    onOpenPlayer: (id: string) => void;
    onOpenSlot: () => void;
}) {
    const empty = Math.max(0, 4 - bench.length);
    return <div className="fz-bench">
        <div className="fz-bench-head">
            <span className="fz-bench-title">البدلاء</span>
            <span className="fz-bench-count">{`${bench.length}/4`}</span>
            <span className="fz-bench-rule" />
        </div>
        <div className="fz-bench-row">
            {bench.map((p) => <button type="button" className="fz-bench-slot" key={p.id} data-pid={p.id} onClick={() => onOpenPlayer(p.id)}
                aria-label={`${p.name}، ${p.clubName}، ${millions(p.price)}، بديل. افتح قائمة اللاعب`}>
                <span className="fz-bench-kit">
                    <Kit club={p.club} />
                    <ShirtMark club={p.club} num={p.num} small />
                </span>
                <span className="fz-bench-name">{p.name}</span>
                <span className="fz-bench-club">{p.clubName}</span>
                <span className="fz-bench-price">{millions(p.price)}</span>
            </button>)}
            {Array.from({ length: empty }).map((_, i) => <button type="button" className="fz-bench-slot fz-bench-empty"
                key={`b-${i}`} onClick={onOpenSlot}
                aria-label="خانة فاضية في البدلاء. اضغط لاختيار لاعب">
                <span className="fz-bench-kit"><Kit empty /></span>
            </button>)}
        </div>
    </div>;
}
