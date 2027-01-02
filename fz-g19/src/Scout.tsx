import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DataStamp } from './stamp';
import { CLUBS, GAMEWEEKS, PLAYERS, Club, Player, Pos } from './data';
import { PickerSheet } from './picker';
import { currentGameweek, editingGameweek } from './gameweek';
import { hasRoundFeed, roundPointsByPlayer } from './statsfeed';
import type { PPos } from './pointcalc';
import { CLUB_CREST } from './crests';
import { CLUB_COLOR } from './clubColors';
import { ageLabel, ageOf } from './ages';
import { ClubCrest, Dots, EmptySlot, Kit, POS_LABEL, PitchChrome, PlayerSlot, ROW_PAD, ShirtMark, millions, posText, shortName } from './pitchkit';
import { initialsFor, worldCrestFor } from './worldcrests';

// The scouting board: one button, three short steps, and his own nominations under it.
import { EMPTY_LINEUP, Nomination, ScoutExtra, ScoutLineup } from './scouttypes';
export type { Nomination, ScoutExtra, ScoutLineup };
export { EMPTY_LINEUP };

const POS_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
const PAGE = 20;

const XI_POS: Pos[] = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW'];
// بديل واحد في كل صف (زي «انتقالات»: ٢ حارس / ٥ دفاع / ٥ وسط / ٣ هجوم).
const BENCH_ROW: Record<Pos, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };
const PITCH_PAD: Record<Pos, string> = { GK: '28%', DF: '6%', MF: '6%', FW: '20%' };
const PITCH_ROWS: { pos: Pos; idx: number[] }[] = [
    { pos: 'GK', idx: [0] },
    { pos: 'DF', idx: [1, 2, 3, 4] },
    { pos: 'MF', idx: [5, 6, 7, 8] },
    { pos: 'FW', idx: [9, 10] },
];

type PoolEntry = { id: string; name: string; pos: Pos; clubId?: string; clubName: string; extra: boolean; age?: number; price?: number; num?: number };

// One line of the most-nominated ranking: his own nominations counted on this device.
type Ranked = {
    key: string; name: string; club: string; clubId?: string;
    playerId?: string; pos?: Pos; count: number; last: string;
};

// The most-nominated eleven: a read-only shirt, with the nomination count on it.
function RankSlot({ entry, pos, count, onOpen }: {
    entry: PoolEntry | null; pos: Pos; count: number; onOpen?: () => void;
}) {
    const body = !entry
        ? <>
            <span className="fz-spacer" aria-hidden="true" />
            <span className="fz-kit-wrap"><Kit empty /></span>
            <span className="fz-scout-slot-hint">{POS_LABEL[pos]}</span>
        </>
        : <>
            <span className="fz-price-row">
                {entry.price ? <span className="fz-price">{millions(entry.price)}</span> : <span className="fz-spacer" aria-hidden="true" />}
                <span className="fz-dots"><Dots /></span>
            </span>
            <span className="fz-kit-wrap">
                <Kit club={entry.clubId} />
                <ShirtMark club={entry.clubId} num={entry.num} />
            </span>
            <span className="fz-name">{shortName(entry.name)}</span>
            <span className="fz-club">{entry.clubName}</span>
        </>;
    // في «الأكثر ترشيحًا» القميص بيتدوس عليه: بيفتح تفصيل ترشيحات اللاعب (طلب أمير ١/١)
    if (onOpen && entry) {
        return <button type="button" className="fz-slot fz-scout-slot fz-rank-slot" onClick={onOpen}
            data-pid={entry.extra ? undefined : entry.id}
            aria-label={`${entry.name}، ${entry.clubName}، ${count} ترشيح. اعرض تفصيل الترشيح`}>{body}</button>;
    }
    if (!entry) return <span className="fz-slot fz-kit-empty fz-scout-slot">{body}</span>;
    return <span className="fz-slot fz-scout-slot" data-pid={entry.extra ? undefined : entry.id}>{body}</span>;
}

// أندية القمة: the big three first, then the rest of the top of the table.
const BIG_THREE = ['ahly', 'zamalek', 'pyramids'];
export const TOP_CLUBS: Club[] = (() => {
    const tier1 = CLUBS.filter((c) => c.tier === 1);
    const first = BIG_THREE.map((id) => tier1.find((c) => c.id === id)).filter((c): c is Club => Boolean(c));
    return [...first, ...tier1.filter((c) => BIG_THREE.indexOf(c.id) < 0)];
})();
const REST_CLUBS = CLUBS.filter((c) => c.tier !== 1);

// أهداف الترشيح اللي مش نادي واحد بعينه: الدوري كله، أو الاحتراف بره مصر.
// (كانوا مستخدمين في الشاشة من غير تعريف، فخطوة «ترشحه لمين؟» كانت بتقع.)
export const LEAGUE_TARGET = 'الدوري الممتاز';
export const ABROAD_TARGET = 'الاحتراف الخارجي';

// Scouting candidates are players from outside the big three: nominations are for players who are not already at the top.
export const SCOUT_OUT_CLUBS = BIG_THREE.slice();
const SCOUT_OUT_NAMES = CLUBS.filter((c) => SCOUT_OUT_CLUBS.indexOf(c.id) >= 0).map((c) => c.name);
// أندية القمة رجعت للقوايم (طلب أمير ٢٦ ديسمبر): لاعيبة الأهلي والزمالك وبيراميدز
// بيظهروا ويتختاروا عادي — اللي بيتغير هو أهداف الترشيح بتاعتهم، مش ظهورهم.
const outOfScout = () => false;
// «الأكثر ترشيحًا» بتعرض لاعيبة الدوري الممتاز بس (طلب أمير ٢٧ ديسمبر):
// أي لاعب من الدرجة التانية أو من بره الدوري مايظهرش في الشاشة دي خالص، حتى لو مترشح.
const inPremierLeague = (clubId?: string, clubName?: string) =>
    (!!clubId && CLUBS.some((c) => c.id === clubId)) || (!!clubName && CLUBS.some((c) => c.name === clubName));
// هل اللاعب من التلاتة؟ دول مالهمش غير الترشيح للاحتراف الخارجي.
const isBigThree = (clubId?: string, clubName?: string) =>
    SCOUT_OUT_CLUBS.indexOf(clubId || '') >= 0 || SCOUT_OUT_NAMES.indexOf(clubName || '') >= 0;

function normAr(s: string) {
    return s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652]/g, '');
}

function arDate(iso: string) {
    try {
        return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
    } catch {
        return '';
    }
}

const today = () => new Date().toISOString();
const newId = () => `nom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function Crest({ club }: { club: Club }) {
    const src = CLUB_CREST[club.id];
    if (src) return <img loading="lazy" decoding="async" className="fz-scout-crest" src={src} alt="" />;
    return <span className="fz-scout-dot" style={{ background: CLUB_COLOR[club.id] || '#585254' }} />;
}

type Draft = { name: string; from: string; clubId?: string; playerId?: string; pos?: Pos; typed?: boolean };
type FlowKind = 'typed-league' | 'squad-club' | 'typed-club' | 'abroad' | 'any';
type View = null | { kind: FlowKind; step: 1 | 2 | 3; draft?: Draft };

type Props = {
    noms: Nomination[];
    setNoms: (next: Nomination[]) => void;
    myClub: string;
    setMyClub: (id: string) => void;
    lineup: ScoutLineup;
    setLineup: (next: ScoutLineup) => void;
    extras: ScoutExtra[];
    setExtras: (next: ScoutExtra[]) => void;
    seed: Player | null;
    onSeedHandled: () => void;
};

// أربع رسمات طيّارة سفر صغيرة (طلب أمير ١/١: عايز يختار واحدة).
// الاختيار بيتقرا من التخزين عشان تتشاف كلها على الملعب قبل ما يتثبت واحد.
export function planeVariant(): number {
    try {
        const v = Number(window.localStorage.getItem('fantasy-arab.scout.plane.v1'));
        return v >= 1 && v <= 4 ? v : 1;
    } catch (e) { return 1; }
}

// طيّارة سفر صغيرة بأربع أشكال (أمير ١/١): كل واحدة بتظهر في مكانها على الملعب.
function PlaneMark({ v }: { v: number }) {
    const FA = 'M482.3 192c34.2 0 93.7 29 93.7 64 0 36-59.5 64-93.7 64l-116.6 0L265.2 495.9c-5.7 10-16.3 16.1-27.8 16.1l-56.2 0c-10.6 0-18.3-10.2-15.4-20.4l49-171.6L112 320 68.8 377.6c-3 4-7.8 6.4-12.8 6.4l-42 0c-7.8 0-14-6.3-14-14 0-1.3 .2-2.6 .5-3.9L32 256 .5 145.9c-.3-1.3-.5-2.6-.5-3.9 0-7.8 6.3-14 14-14l42 0c5 0 9.8 2.4 12.8 6.4L112 192l102.9 0-49-171.6C162.9 10.2 170.6 0 181.2 0l56.2 0c11.5 0 22.1 6.2 27.8 16.1L365.7 192l116.6 0z';
    const topView = <g fill="currentColor">
        <rect x="10.4" y="2" width="3.2" height="20" rx="1.6" />
        <path d="M12 8 2.6 14.6c-.7.5-.3 1.7.5 1.7h2.6L12 12.2z" />
        <path d="M12 8l9.4 6.6c.7.5.3 1.7-.5 1.7h-2.6L12 12.2z" />
        <path d="M12 18.4l-4 2.8h8z" />
    </g>;
    const sideView = <g>
        <g fill="currentColor">
            <rect x="2.4" y="10.8" width="19.2" height="4" rx="2" />
            <path d="M4.2 11 6.7 5.8h2.7l-1.3 5.2z" />
            <path d="M9.6 14.6 6.7 19.6h2.8l3.7-5z" />
            <path d="M15.4 14.6l1.3 4.4h2.5l-1.1-4.4z" opacity="0.9" />
        </g>
        <g fill="rgba(8,12,6,0.55)">
            <circle cx="17.2" cy="12.4" r="0.75" /><circle cx="14.7" cy="12.4" r="0.75" /><circle cx="12.2" cy="12.4" r="0.75" />
        </g>
    </g>;
    if (v === 2) {
        return <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">{topView}</svg>;
    }
    if (v === 3) {
        return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">{sideView}</svg>;
    }
    if (v === 4) {
        return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M2.4 22c1.4-6.6 5.6-11 12.2-13.2" fill="none" stroke="currentColor" strokeWidth="1.7"
                strokeLinecap="round" strokeDasharray="0.1 3.4" opacity="0.95" />
            <g transform="translate(10.6 2.4) rotate(38) scale(0.025) translate(-288 -256)" fill="currentColor">
                <path d={FA} />
            </g>
        </svg>;
    }
    // نفس شكل الاختيار الأول بالحرف (نفس الـpath ونفس المقاس)، واللون بس أبيض
    return <svg viewBox="0 0 576 512" width="16" height="16" aria-hidden="true" fill="#ffffff"><path d={FA} /></svg>;
}

// One slot on the scouting pitch: a shirt when it is filled, a dashed shirt with the position when it is not.
function ScoutSlot({ entry, pos, onOpen }: {
    entry: PoolEntry | null; pos: Pos; onOpen: () => void;
}) {
    if (!entry) {
        return <button type="button" className="fz-slot fz-kit-empty fz-scout-slot" onClick={onOpen}
            aria-label={`خانة فاضية في ${POS_LABEL[pos]}. اضغط لتحط لاعب`}>
            <span className="fz-spacer" aria-hidden="true" />
            <span className="fz-kit-wrap"><Kit empty /></span>
            <span className="fz-scout-slot-hint">{POS_LABEL[pos]}</span>
        </button>;
    }
    return <button type="button" className="fz-slot fz-scout-slot" onClick={onOpen} data-pid={entry.id}
        aria-label={`${entry.name}، ${entry.clubName}${entry.price ? `، ${millions(entry.price)}` : ''}، ${POS_LABEL[pos]}. اضغط لترشيحه`}>
        <span className="fz-price-row">
            {entry.price ? <span className="fz-price">{millions(entry.price)}</span> : <span className="fz-spacer" aria-hidden="true" />}
            <span className="fz-dots"><Dots /></span>
        </span>
        <span className="fz-kit-wrap">
            <Kit club={entry.clubId} />
            <ShirtMark club={entry.clubId} num={entry.num} />
        </span>
        <span className="fz-name">{shortName(entry.name)}</span>
        <span className="fz-club">{entry.clubName}</span>
    </button>;
}

// تشكيلته: ١٥ لاعب محفوظين في نفس مفتاح شاشة «انتقالات». بنقراه وقت الفتح
// عشان الأرقام تبقى من آخر تشكيلة عملها، ومفيش أي رقم بيتولّد لو التشكيلة فاضية.
function readSquadIds(): string[] {
    try {
        const raw = localStorage.getItem('fantasy-arab.squad.v1');
        if (!raw) return [];
        const parsed = JSON.parse(raw) as { ids?: unknown; bench?: unknown } | null;
        // التشكيلة = ١١ أساسي + ٤ بدلاء في نفس المفتاح، فبناخد الاتنين.
        const ids = parsed && Array.isArray(parsed.ids) ? parsed.ids : [];
        const bench = parsed && Array.isArray(parsed.bench) ? parsed.bench : [];
        return [...ids, ...bench].filter((x): x is string => typeof x === 'string' && x.length > 0);
    } catch (e) {
        return [];
    }
}

// قميص في «التشكيلة الترشيحية»: نفس قميص اسكاوتنج، ومعاه نقاط اللاعب.
// النقطة = شخص واحد رشّحه (قاعدة أمير: الشخص بيدي اللاعب ترشيح واحد، فالنقطة لكل شخص).
function SqSlot({ entry, pos, points, onOpen }: {
    entry: PoolEntry | null; pos: Pos; points: number; onOpen?: () => void;
}) {
    if (!entry) {
        return <span className="fz-slot fz-kit-empty fz-scout-slot">
            <span className="fz-spacer" aria-hidden="true" />
            <span className="fz-kit-wrap"><Kit empty /></span>
            <span className="fz-scout-slot-hint">{POS_LABEL[pos]}</span>
        </span>;
    }
    const body = <>
        <span className="fz-price-row">
            {entry.price ? <span className="fz-price">{millions(entry.price)}</span> : <span className="fz-spacer" aria-hidden="true" />}
            <span className="fz-dots"><Dots /></span>
        </span>
        <span className="fz-kit-wrap">
            <Kit club={entry.clubId} />
            <ShirtMark club={entry.clubId} num={entry.num} />
            {points > 0 ? <span className="fz-sq-points">{points}</span> : null}
        </span>
        <span className="fz-name">{shortName(entry.name)}</span>
        <span className="fz-club">{entry.clubName}</span>
    </>;
    if (onOpen) {
        return <button type="button" className="fz-slot fz-scout-slot" onClick={onOpen} data-pid={entry.id}
            aria-label={`${entry.name}، ${entry.clubName}، ${points} نقطة ترشيح. اعرض تفصيل ترشيحاته`}>{body}</button>;
    }
    return <span className="fz-slot fz-scout-slot" data-pid={entry.id}>{body}</span>;
}

function alpha(hex: string, a: number) {
    const h = (hex || '#585254').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(full.slice(0, 2), 16) || 88;
    const g = parseInt(full.slice(2, 4), 16) || 82;
    const b = parseInt(full.slice(4, 6), 16) || 84;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function NomCard({ nom, onNote, onRemove }: { nom: Nomination; onNote: (id: string, note: string) => void; onRemove: (id: string) => void }) {
    const [note, setNote] = useState(nom.note);
    useEffect(() => { setNote(nom.note); }, [nom.id]);
    const toClub = CLUBS.find((c) => c.name === nom.to);
    const fromClub = CLUBS.find((c) => c.name === nom.from);
    const age = ageOf({ playerId: nom.playerId, name: nom.player });
    // احتراف خارجي: the club he typed is what the card shows, with its crest or its initials.
    const typedTo = nom.to === ABROAD_TARGET ? (nom.target || '') : '';
    const typedCrest = typedTo ? worldCrestFor(typedTo) : null;
    const tint = toClub ? CLUB_COLOR[toClub.id] || '#585254' : '#d4ff3f';
    return <article className="fz-scout-card">
        <div className="fz-scout-card-top">
            <span className={toClub ? 'fz-scout-card-badge' : 'fz-scout-card-badge fz-scout-card-league'}
                style={{ background: `radial-gradient(circle at 50% 30%, ${alpha(tint, 0.3)}, rgba(255, 255, 255, 0.04))`, boxShadow: `inset 0 0 0 1px ${alpha(tint, 0.35)}` }}>
                {toClub
                    ? <Crest club={toClub} />
                    : typedTo
                        ? (typedCrest
                            ? <span className="fz-clubmark"><img loading="lazy" decoding="async" src={typedCrest.src} alt="" /></span>
                            : <span className="fz-clubmark fz-clubmark-ini">{initialsFor(typedTo)}</span>)
                        : <span aria-hidden="true">★</span>}
            </span>
            <span className="fz-scout-card-id">
                <span className="fz-scout-name">{nom.player}</span>
                <span className="fz-scout-move">
                    {fromClub ? <Crest club={fromClub} /> : null}
                    {nom.from && nom.from !== nom.to
                        ? <>
                            <span className="fz-scout-from">{nom.from}</span>
                            <span className="fz-scout-arrow" aria-hidden="true">←</span>
                            <span className="fz-scout-to">{typedTo || nom.to}</span>
                        </>
                        : <span className="fz-scout-to">{typedTo || nom.to}</span>}
                </span>
            </span>
            <button type="button" className="fz-scout-remove" onClick={() => onRemove(nom.id)} aria-label={`شيل ترشيح ${nom.player}`}>✕</button>
        </div>
        <div className="fz-scout-tags">
            {age ? <span className="fz-scout-tag fz-scout-tag-age">{ageLabel(age)}</span> : null}
            {nom.pos ? <span className="fz-scout-tag">{POS_LABEL[nom.pos]}</span> : null}
            {nom.playerId ? null : <span className="fz-scout-tag fz-scout-tag-hand">مضاف باليد</span>}
            <span className="fz-scout-tag fz-scout-tag-date">{arDate(nom.date)}</span>
        </div>
        <input className="fz-scout-note" type="text" value={note} placeholder="ملاحظة (اختياري)"
            aria-label={`ملاحظة على ${nom.player}`}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { if (note !== nom.note) onNote(nom.id, note); }} />
    </article>;
}

export function ScoutScreen({ noms, setNoms, myClub, setMyClub, lineup, setLineup, extras, setExtras, seed, onSeedHandled }: Props) {
    const [view, setView] = useState<View>(null);
    const [typed, setTyped] = useState(false);
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(PAGE);
    const [sheet, setSheet] = useState<'' | 'rank' | 'myclub' | 'noms' | 'player' | 'extras' | 'extraNew' | 'extraMenu' | 'top' | 'topExtras' | 'div2' | 'bd' | 'sq'>('');
    // تفصيل ترشيحات لاعب من «الأكثر ترشيحًا»: مين اترشح ليه وكام مرة (طلب أمير ١/١)
    const [bdKey, setBdKey] = useState('');
    // «عدد ترشيحات تشكيلك»: لاعيبة تشكيلته (fantasy-arab.squad.v1) بعدد ترشيحات كل واحد
    const [sqIds, setSqIds] = useState<string[]>([]);
    const [bdFrom, setBdFrom] = useState<'top' | 'topExtras' | 'sq'>('top');
    const [slot, setSlot] = useState<{ area: 'xi' | 'bench'; index: number } | null>(null);
    const [slotQuery, setSlotQuery] = useState('');
    const [slotLimit, setSlotLimit] = useState(PAGE);
    // «الأكثر ترشيحًا» بقت شاشتين: الدوري الممتاز والدرجة التانية (طلب أمير ٢٧ ديسمبر).
    const [topScope, setTopScope] = useState<'pl' | 'div2'>('pl');
    const [addMode, setAddMode] = useState<'' | 'pl' | 'div2'>('');
    const [plPos, setPlPos] = useState<Pos | ''>('');
    const [plQuery, setPlQuery] = useState('');
    const [plLimit, setPlLimit] = useState(PAGE);
    const [xName, setXName] = useState('');
    const [xPos, setXPos] = useState<Pos | ''>('');
    const [xAge, setXAge] = useState('');
    const [xClub, setXClub] = useState('');
    const [extraId, setExtraId] = useState('');
    const [allClubs, setAllClubs] = useState(false);
    const [status, setStatus] = useState('');
    const [tName, setTName] = useState('');
    const [tClub, setTClub] = useState('');
    const [tTo, setTTo] = useState('');
    const [tPos, setTPos] = useState<'' | Pos>('');
    const [clubFilter, setClubFilter] = useState('');
    const [openPlayer, setOpenPlayer] = useState('');
    const [nomFilter, setNomFilter] = useState<'' | 'league' | 'top' | 'other' | 'abroad'>('');
    // لوحة «ترشيح لاعب من الدرجة الثانية»: الخانة اللي فتحها، واسمه وناديه، وهدفه.
    const [d2Pos, setD2Pos] = useState<'' | Pos>('');
    const [d2Name, setD2Name] = useState('');
    const [d2Club, setD2Club] = useState('');
    const [d2To, setD2To] = useState('');
    const [d2Abroad, setD2Abroad] = useState('');
    // الكارت اللي فتحه في لوحة الدرجة التانية: بيشوف منه ترشيحاته ويشيلها.
    const [d2Sel, setD2Sel] = useState('');

    useEffect(() => {
        if (!status) return;
        const t = setTimeout(() => setStatus(''), 4500);
        return () => clearTimeout(t);
    }, [status]);

    useEffect(() => {
        if (!seed) return;
        setStatus('');
        setSheet('');
        setView({ kind: 'any', step: 3, draft: { name: seed.name, from: seed.clubName, playerId: seed.id, pos: seed.pos } });
        onSeedHandled();
    }, [seed]);

    const mine = CLUBS.find((c) => c.id === myClub);
    const topNames = TOP_CLUBS.map((c) => c.name);

    // ---------- the scouting lineup ----------
    const xi = useMemo(() => {
        const src = Array.isArray(lineup.xi) ? lineup.xi : [];
        return Array.from({ length: 11 }, (_, i) => (typeof src[i] === 'string' ? src[i] : null));
    }, [lineup.xi]);
    const benchIds = useMemo(() => {
        const src = Array.isArray(lineup.bench) ? lineup.bench : [];
        return Array.from({ length: 4 }, (_, i) => (typeof src[i] === 'string' ? src[i] : null));
    }, [lineup.bench]);

    const byIdAll = useMemo(() => {
        const m = new Map<string, PoolEntry>();
        PLAYERS.forEach((p) => m.set(p.id, { id: p.id, name: p.name, pos: p.pos, clubId: p.club, clubName: p.clubName, extra: false, price: p.price, num: p.num }));
        extras.forEach((e) => m.set(e.id, { id: e.id, name: e.name, pos: e.pos, clubId: e.clubId, clubName: e.club, extra: true, age: e.age }));
        return m;
    }, [extras]);

    // ترشيحاته: his own nominations for one player, grouped by target (club or the league),
    // biggest first. Nothing here is derived from anywhere else, and no rows means no section.
    // مين فيهم مترشح: بيتكتب كنص «مترشح» في كارت الخانة (مفيش أي نقطة أو شارة على القميص).
    const nominatedIds = useMemo(() => new Set(noms.map((n) => n.playerId).filter((x): x is string => Boolean(x))), [noms]);
    const nominatedNames = useMemo(() => new Set(noms.map((n) => n.player)), [noms]);
    const isNominated = (e: PoolEntry) => nominatedIds.has(e.id) || nominatedNames.has(e.name);
    const nomsFor = (e: PoolEntry) => {
        const mine = noms.filter((n) => (e.extra
            ? n.player === e.name
            : n.playerId ? n.playerId === e.id : n.player === e.name));
        const by = new Map<string, { name: string; count: number }>();
        mine.forEach((n) => {
            const raw = n.to === ABROAD_TARGET ? (n.target || ABROAD_TARGET) : (n.to || LEAGUE_TARGET);
            const k = targetKey(raw);
            const cur = by.get(k);
            if (cur) cur.count += 1; else by.set(k, { name: raw, count: 1 });
        });
        return Array.from(by.values())
            .map(({ name: to, count }) => ({
                to, count,
                club: CLUBS.find((c) => c.name === to) || null,
                world: worldCrestFor(to),
                abroad: to === ABROAD_TARGET || !CLUBS.some((c) => c.name === to),
            }))
            .sort((a, b) => b.count - a.count || a.to.localeCompare(b.to));
    };

    // A slot only ever takes a player of its own position. No reassignment, no fallback line.
    const placeIn = (area: 'xi' | 'bench', index: number, id: string) => {
        const entry = byIdAll.get(id) || null;
        if (!entry) {
            // مفيش سكوت: لو اللاعب مش في القايمة الحالية (اتشال أو اتدمج) بنقولها.
            setStatus('اللاعب ده مش في القايمة الحالية — اختار لاعب تاني من البيكر.');
            return;
        }
        if (area === 'xi' && entry.pos !== XI_POS[index]) {
            setStatus(`ده مركزه ${POS_LABEL[entry.pos]}، مش ${POS_LABEL[XI_POS[index]]}.`);
            return;
        }
        const nextXi = xi.map((x) => (x === id ? null : x));
        const nextBench = benchIds.map((x) => (x === id ? null : x));
        if (area === 'xi') nextXi[index] = id; else nextBench[index] = id;
        setLineup({ xi: nextXi, bench: nextBench });
    };
    const clearSlot = (area: 'xi' | 'bench', index: number) => {
        const nextXi = xi.slice();
        const nextBench = benchIds.slice();
        if (area === 'xi') nextXi[index] = null; else nextBench[index] = null;
        setLineup({ xi: nextXi, bench: nextBench });
    };
    const inLineup = (id: string) => xi.indexOf(id) >= 0 || benchIds.indexOf(id) >= 0;
    const firstFree = (pos: Pos) => XI_POS.findIndex((p, i) => p === pos && !xi[i]);

    const addExtra = (e: Omit<ScoutExtra, 'id'>) => {
        const id = `x-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const entry: ScoutExtra = { id, ...e };
        setExtras([entry, ...extras]);
        const free = firstFree(entry.pos);
        if (free >= 0) {
            const nextXi = xi.map((x) => (x === id ? null : x));
            nextXi[free] = id;
            setLineup({ xi: nextXi, bench: benchIds.slice() });
            setStatus(`${entry.name} اتضاف واتحط في التشكيل.`);
        } else {
            setStatus(`${entry.name} اتضاف في لاعيبة إضافية. مفيش مكان فاضي في ال${POS_LABEL[entry.pos]}.`);
        }
        setSheet('extras');
        setAddMode('');
    };

    const openNominate = (draft: Draft) => {
        setSheet('');
        setSlot(null);
        setView({ kind: 'any', step: 3, draft });
    };

    // اختيار لاعب من بيكر اسكاوتنج مابيحطش اللاعب في الخانة على طول: بيفتح خطوة «ترشحه لمين؟»،
    // وبعد ما يترشح ينزل الخانة. مفيش لاعب في التشكيلة من غير ترشيح.
    const [pendingPlace, setPendingPlace] = useState<{ area: 'xi' | 'bench'; index: number; id: string } | null>(null);
    const slotRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (slot && slotRef.current) slotRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [slot]);

    // خطوة الترشيح بتظهر فوق خيارات الشاشة، فلو المستخدم داس على كارت تحت (٢/٣/٤)
    // الشاشة كانت بتبان زي ما هي. بنوّدي الخطوة نفسها لمكانها في الشاشة.
    useEffect(() => {
        if (!view) return;
        const el = document.querySelector('.fz-scout-flow');
        if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, [view]);
    // دوسة موحّدة للكروت: click + pointerup، ومن غير تكرار لنفس الدوسة.
    const tapRef = useRef(0);
    const tapProps = (fn: () => void) => ({
        onClick: () => { const n = Date.now(); if (n - tapRef.current < 600) return; tapRef.current = n; fn(); },
        onPointerUp: (e: React.PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            const n = Date.now();
            if (n - tapRef.current < 600) return;
            tapRef.current = n;
            fn();
        },
    });

    const startSlotNominate = (pl: Player) => {
        if (!slot) return;
        if (slot.area === 'xi' && slotPos && pl.pos !== slotPos) {
            setStatus(`${pl.name} مركزه ${POS_LABEL[pl.pos]}، والخانة ${POS_LABEL[slotPos]}.`);
            return;
        }
        setPendingPlace({ area: slot.area, index: slot.index, id: pl.id });
        openNominate({ name: pl.name, from: pl.clubName, clubId: pl.club, playerId: pl.id, pos: pl.pos, typed: pl.id.indexOf('x-') === 0 });
    };

    // نقاط الجولة للبيكر: نفس اللي بتعرضه خانات انتقالات.
    // نفس منطق بيكر انتقالات: الجولة اللي بتتعدّل لو ليها إحصائيات، وإلا آخر جولة فيها إحصائيات.
    const scoutRound = useMemo(() => {
        const now = Date.now();
        const gwNow = currentGameweek(GAMEWEEKS, now);
        const gwEdit = gwNow ? editingGameweek(GAMEWEEKS, now) : undefined;
        const target = gwEdit ? gwEdit.round : gwNow ? gwNow.round : 0;
        if (hasRoundFeed('egypt', target)) return target;
        const withFeed = GAMEWEEKS.filter((g) => hasRoundFeed('egypt', g.round)).map((g) => g.round);
        return withFeed.length > 0 ? Math.max(...withFeed) : target;
    }, []);
    const scoutPoints = useMemo(() => {
        const map = new Map<string, { value: number | null; reason: string }>();
        if (!hasRoundFeed('egypt', scoutRound)) return map;
        const gw = GAMEWEEKS.find((g) => g.round === scoutRound);
        const finished = Boolean(gw && gw.total > 0 && gw.done >= gw.total);
        const res = roundPointsByPlayer('egypt', scoutRound, PLAYERS.map((pl) => ({ id: pl.id, pos: (pl.posUnknown ? 'UNK' : pl.pos) as PPos })), finished);
        res.forEach((v, k) => map.set(k, v));
        return map;
    }, [scoutRound]);
    // نفس مجموعة انتقالات: لاعيبة الدوري المتاحين + اللي ضافهم بنفسه.
    const poolPlayers = useMemo(() => {
        const base = PLAYERS.filter((pl) => !pl.posUnknown && !outOfScout(pl.club, pl.clubName));
        const ex = extras.map((e) => ({
            id: e.id, name: e.name, pos: e.pos, club: e.clubId || '', clubName: e.club,
            price: 0, num: undefined,
        } as Player));
        return base.concat(ex);
    }, [extras]);

    type Tally = { key: string; name: string; club: string; clubId: string; playerId?: string; league: number; top: number; other: number; abroad: number; total: number; noms: Nomination[] };
    const tallies = useMemo(() => {
        const rows = new Map<string, Tally>();
        noms.forEach((n) => {
            const key = n.playerId || n.player;
            let row = rows.get(key);
            if (!row) {
                row = { key, name: n.player, club: n.from, clubId: '', playerId: n.playerId, league: 0, top: 0, other: 0, abroad: 0, total: 0, noms: [] };
                rows.set(key, row);
            }
            if (!row.club && n.from) row.club = n.from;
            if (!row.clubId && n.from) row.clubId = CLUBS.find((c) => c.name === n.from)?.id || '';
            if (n.to === ABROAD_TARGET) row.abroad += 1;
            else if (n.to === LEAGUE_TARGET) row.league += 1;
            else if (topNames.indexOf(n.to) >= 0) row.top += 1;
            else row.other += 1;
            row.total += 1;
            row.noms.push(n);
        });
        return [...rows.values()]
            .filter((r) => !outOfScout(r.clubId, r.club) && inPremierLeague(r.clubId, r.club))
            .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ar'));
    }, [noms]);

    // The most-nominated players, from his own nominations on this device: count first, then the newest.
    const rankingAll = useMemo(() => {
        const rows = new Map<string, Ranked>();
        noms.forEach((n) => {
            const key = n.playerId || n.player;
            let row = rows.get(key);
            if (!row) {
                row = { key, name: n.player, club: n.from, playerId: n.playerId, pos: n.pos, count: 0, last: '' };
                rows.set(key, row);
            }
            if (!row.club && n.from) row.club = n.from;
            if (!row.clubId && n.from) row.clubId = CLUBS.find((c) => c.name === n.from)?.id || '';
            if (!row.pos && n.pos) row.pos = n.pos;
            row.count += 1;
            if (n.date > row.last) row.last = n.date;
        });
        return [...rows.values()]
            .filter((r) => !outOfScout(r.clubId, r.club))
            .sort((a, b) => b.count - a.count || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
    }, [noms]);

    // نسختين من الترتيب: لاعيبة الدوري الممتاز، ولاعيبة الدرجة التانية (أي نادي مش في الـ٢٠).
    const rankingPl = useMemo(() => rankingAll.filter((r) => inPremierLeague(r.clubId, r.club)), [rankingAll]);
    const rankingDiv2 = useMemo(() => rankingAll.filter((r) => !inPremierLeague(r.clubId, r.club)), [rankingAll]);
    const ranking = topScope === 'div2' ? rankingDiv2 : rankingPl;

    // لوحة «ترشيح لاعب من الدرجة الثانية»: ١١ خانة زي الملعب، كل خانة بمركزها.
    // اللي بيقعد فيها هو ترشيحاته للدرجة التانية نفسها اللي بتغذّي «الأكثر ترشيحًا من الدرجة
    // الثانية» — فكل ترشيح بيتحسب نقطة، واللاعب بيقعد في خانة واحدة مهما اتكرر ترشيحه.
    // دي لوحة ترشيح بس: مابتدخلش تشكيلة فريقي ولا انتقالات.
    const d2Slots = useMemo(() => {
        const out: (Ranked | null)[] = Array.from({ length: XI_POS.length }, () => null);
        const placed = new Set<string>();
        rankingDiv2.forEach((r) => {
            if (placed.has(r.key)) return;
            const want = r.pos || 'MF';
            let i = XI_POS.findIndex((p, idx) => p === want && out[idx] === null);
            if (i < 0) i = XI_POS.findIndex((p, idx) => out[idx] === null);
            if (i < 0) return;
            out[i] = r;
            placed.add(r.key);
        });
        return out;
    }, [rankingDiv2]);

    const rankedEntry = (r: Ranked): PoolEntry => byIdAll.get(r.key) || (() => {
        const real = r.playerId ? PLAYERS.find((p) => p.id === r.playerId) : undefined;
        return {
            id: r.key, name: r.name, pos: r.pos || 'MF', clubId: r.clubId, clubName: r.club, extra: true,
            price: real ? real.price : undefined, num: real ? real.num : undefined,
        };
    })();

    // Eleven shirts in 4-4-2 then four substitutes. A player with no position takes the closest free slot.
    const topLayout = useMemo(() => {
        const xi: (string | null)[] = [null, null, null, null, null, null, null, null, null, null, null];
        const bench: (string | null)[] = [null, null, null, null];
        const freeOf = (pos: Pos) => XI_POS.findIndex((p, i) => p === pos && !xi[i]);
        const closestFree = () => {
            const order: Pos[] = ['DF', 'MF', 'FW', 'GK'];
            for (const p of order) {
                const i = freeOf(p);
                if (i >= 0) return i;
            }
            return -1;
        };
        ranking.forEach((r) => {
            const slot = r.pos ? freeOf(r.pos) : closestFree();
            if (slot >= 0) { xi[slot] = r.key; return; }
            const b = bench.findIndex((x) => x === null);
            if (b >= 0) bench[b] = r.key;
        });
        return { xi, bench };
    }, [ranking]);

    const topCount = useMemo(() => {
        const m = new Map<string, number>();
        ranking.forEach((r) => m.set(r.key, r.count));
        return m;
    }, [ranking]);

    const topRest = ranking.filter((r) => topLayout.xi.indexOf(r.key) < 0 && topLayout.bench.indexOf(r.key) < 0);

    const bucketOf = (n: Nomination) => (n.to === ABROAD_TARGET ? 'abroad' : n.to === LEAGUE_TARGET ? 'league' : topNames.indexOf(n.to) >= 0 ? 'top' : 'other');
    const nomCounts = { league: 0, top: 0, other: 0, abroad: 0 };
    noms.forEach((n) => { nomCounts[bucketOf(n)] += 1; });
    const shownNoms = noms
        .filter((n) => nomFilter === '' || bucketOf(n) === nomFilter)
        .slice()
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    const shownTallies = clubFilter === ''
        ? tallies
        : tallies.filter((r) => r.noms.some((n) => n.to === clubFilter));
    const openRow = tallies.find((r) => r.key === openPlayer) || null;

    // A search that only matches a big-three player says why, instead of pretending nobody is there.
    const hiddenByTop = useMemo(() => {
        const term = normAr(query.trim());
        if (term === '') return false;
        return PLAYERS.some((p) => outOfScout(p.club, p.clubName)
            && (normAr(p.name).indexOf(term) >= 0 || normAr(p.clubName).indexOf(term) >= 0));
    }, [query]);

    // The abroad list is the whole league: the top-club exclusion is only for the club-to-club nominations.
    const abroadResults = useMemo(() => {
        const term = normAr(query.trim());
        const pool = PLAYERS.filter((p) => p.posSelectable !== false);
        if (term === '') return pool;
        return pool.filter((p) => normAr(p.name).indexOf(term) >= 0 || normAr(p.clubName).indexOf(term) >= 0);
    }, [query]);

    const results = useMemo(() => {
        const pool = PLAYERS.filter((p) => p.posSelectable !== false && !outOfScout(p.club, p.clubName));
        const term = normAr(query.trim());
        if (term === '') return pool;
        return pool.filter((p) => normAr(p.name).indexOf(term) >= 0 || normAr(p.clubName).indexOf(term) >= 0);
    }, [query]);

    const TOTAL: Record<FlowKind, number> = { 'typed-league': 2, 'squad-club': 2, 'typed-club': 3, abroad: 2, any: 3 };

    const close = () => {
        setView(null);
        setTyped(false);
        setQuery('');
        setTPos('');
    };

    const startFlow = (kind: FlowKind) => {
        setTyped(false);
        setTTo('');
        setQuery('');
        setLimit(PAGE);
        setTName('');
        setTClub('');
        setTTo('');
        setTPos('');
        setStatus('');
        setView({ kind, step: 1 });
    };

    // ترشيح واحد لكل نادي كحد أقصى: the same player can go to different clubs, but the same
    // club only once — and «الدوري الممتاز» counts as a target of its own.
    const targetKey = (t: string) => {
        const w = worldCrestFor(t);
        return w ? `w:${w.key}` : `t:${normAr((t || '').trim().toLowerCase())}`;
    };

    const alreadyNominated = (draft: Draft, to: string, target?: string) => noms.some((n) => n.to === to
        && (target ? targetKey(n.target || '') === targetKey(target) : !n.target)
        && (draft.playerId ? n.playerId === draft.playerId : normAr(n.player) === normAr(draft.name)));

    const save = (draft: Draft, to: string, target?: string) => {
        const named = (target || '').trim();
        if (alreadyNominated(draft, to, named || undefined)) {
            const t = named || to;
            const phrase = t.indexOf('ال') === 0 ? `لل${t.slice(2)}` : `لـ${t}`;
            // already nominated: the player still goes into the slot he was picked for.
            if (pendingPlace) {
                placeIn(pendingPlace.area, pendingPlace.index, pendingPlace.id);
                setPendingPlace(null);
            }
            // The flow closes so the refusal is visible on the board, not hidden behind the sheet.
            setStatus(`رشّحته ${phrase} خلاص.`);
            close();
            return;
        }
        const entry: Nomination = {
            id: newId(), player: draft.name, from: draft.from || 'مش معروف', to,
            date: today(), note: '', playerId: draft.playerId, pos: draft.pos,
            target: named || undefined,
        };
        setNoms([entry, ...noms]);
        if (pendingPlace) {
            placeIn(pendingPlace.area, pendingPlace.index, pendingPlace.id);
            setPendingPlace(null);
            setSlot(null);
        }
        const club = CLUBS.find((c) => c.name === to);
        if (club) setMyClub(club.id);
        setStatus(to === ABROAD_TARGET
            ? `تم ترشيح ${draft.name} ${named ? `إلى ${named}` : 'للاحتراف الخارجي'}`
            : `تم ترشيح ${draft.name} إلى ${to}`);
        close();
    };

    // حفظ ترشيح درجة تانية من اللوحة: نفس شكل الترشيح المحفوظ، من غير أي أثر على
    // تشكيلة فريقي أو انتقالات (مش بيتضاف في «لاعيبة إضافية» ولا في اللاين أب).
    const saveDiv2 = () => {
        const name = d2Name.trim();
        const club = d2Club.trim();
        const abroad = d2Abroad.trim();
        const to = abroad !== '' ? ABROAD_TARGET : d2To;
        if (d2Pos === '' || name === '' || club === '' || to === '') return;
        const dup = noms.some((n) => n.to === to
            && (abroad !== '' ? targetKey(n.target || '') === targetKey(abroad) : !n.target)
            && normAr(n.player) === normAr(name));
        if (dup) {
            setStatus(`رشّحت ${name} ${abroad !== '' ? `لـ${abroad}` : `لـ${to}`} خلاص.`);
            return;
        }
        const entry: Nomination = {
            id: newId(), player: name, from: club, to,
            date: today(), note: '', pos: d2Pos as Pos,
            target: abroad !== '' ? abroad : undefined,
        };
        setNoms([entry, ...noms]);
        setStatus(`تم ترشيح ${name} (${club}) ${abroad !== '' ? `إلى ${abroad}` : `إلى ${to}`}.`);
        setD2Name(''); setD2Club(''); setD2To(''); setD2Abroad(''); setD2Pos('');
    };

    // شيل ترشيح لاعب من لوحة الدرجة التانية: بيشيل كل ترشيحاته (كل نقطة جابها)،
    // فبيطلع من الملعب ومن عدّاد «الأكثر ترشيحًا من الدرجة الثانية».
    const removeDiv2 = (key: string) => {
        const mineNoms = noms.filter((n) => (n.playerId || n.player) === key);
        if (mineNoms.length === 0) return;
        const name = mineNoms[0].player;
        setNoms(noms.filter((n) => (n.playerId || n.player) !== key));
        setD2Sel('');
        setStatus(`شلت ترشيح ${name}${mineNoms.length > 1 ? ` و${mineNoms.length} نقطة` : ''}.`);
    };

    const stepNo = view ? view.step : 0;
    const total = view ? TOTAL[view.kind] : 0;
    const progress = view
        ? <div className="fz-scout-progress" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => <span key={n} className="fz-scout-dot-bar" data-on={n <= stepNo ? '1' : '0'} />)}
        </div>
        : null;

    const backTo = () => {
        if (!view) return;
        if (view.step === 1) { close(); return; }
        if (view.step === 2) { setView({ kind: view.kind, step: 1 }); return; }
        if (view.kind === 'squad-club') { setView({ kind: 'squad-club', step: 1 }); return; }
        if (view.kind === 'typed-club') { setView({ kind: 'typed-club', step: 2, draft: view.draft }); return; }
        const d = view.draft;
        if (d && (d.typed || !d.pos)) setView({ kind: 'any', step: 2, draft: d });
        else setView({ kind: 'any', step: 1 });
    };

    // ---------- step 1: who ----------
    const stepOne = view && view.step === 1
        ? (() => {
            const typedOnly = view.kind === 'typed-league' || view.kind === 'typed-club';
            const head = <div className="fz-scout-flow-head">
                <button type="button" className="fz-scout-back" onClick={backTo} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">مين اللاعب؟</span>
                <span className="fz-scout-flow-step">{`${stepNo} من ${total}`}</span>
            </div>;
            const typedForm = (withBack: boolean) => <>
                <input className="fz-search" type="text" value={tName} placeholder="اسم اللاعب"
                    aria-label="اسم اللاعب" onChange={(e) => setTName(e.target.value)} />
                <input className="fz-search fz-scout-gap" type="text" value={tClub} placeholder="ناديه الحالي"
                    aria-label="ناديه الحالي" onChange={(e) => setTClub(e.target.value)} />
                <button type="button" className="fz-save fz-scout-next" disabled={tName.trim() === ''}
                    onClick={() => setView({ kind: view.kind, step: 2, draft: { name: tName.trim(), from: tClub.trim(), typed: true } })}>
                    التالي
                </button>
                {withBack
                    ? <button type="button" className="fz-scout-link" onClick={() => setTyped(false)}>رجوع لبحث اللاعيبة</button>
                    : null}
            </>;

            if (typedOnly) return <div className="fz-scout-flow">{head}{progress}{typedForm(false)}</div>;

            // احتراف خارجي: the whole league, top clubs included, and a name typed by hand is fine.
            if (view.kind === 'abroad') {
                if (typed) {
                    return <div className="fz-scout-flow">
                        {head}{progress}
                        <input className="fz-search" type="text" value={tName} placeholder="اسم اللاعب"
                            aria-label="اسم اللاعب" onChange={(e) => setTName(e.target.value)} />
                        <input className="fz-search fz-scout-gap" type="text" value={tClub} placeholder="ناديه الحالي"
                            aria-label="ناديه الحالي" onChange={(e) => setTClub(e.target.value)} />
                        <input className="fz-search fz-scout-gap" type="text" value={tTo}
                            placeholder="النادي اللي هيترشح له (عربي أو إنجليزي)"
                            aria-label="النادي اللي هيترشح له" onChange={(e) => setTTo(e.target.value)} />
                        {tTo.trim() ? <div className="fz-scout-clubpreview">
                            <span className="fz-clubmark">
                                {worldCrestFor(tTo)
                                    ? <img loading="lazy" decoding="async" src={worldCrestFor(tTo)!.src} alt="" />
                                    : <span className="fz-clubmark-ini">{initialsFor(tTo)}</span>}
                            </span>
                            <span className="fz-scout-clubpreview-name">{tTo.trim()}</span>
                            {worldCrestFor(tTo) ? null : <span className="fz-scout-clubpreview-note">مش في المكتبة — هيظهر بالحروف الأولى</span>}
                        </div> : null}
                        <p className="fz-scout-flow-meta">مركزه (اختياري)</p>
                        <div className="fz-scout-posgrid">
                            {POS_ORDER.map((v) => <button type="button" key={v} className="fz-scout-posbtn"
                                aria-pressed={tPos === v} onClick={() => setTPos(tPos === v ? '' : v)}>{POS_LABEL[v]}</button>)}
                        </div>
                        <button type="button" className="fz-save fz-scout-next" disabled={tName.trim() === ''}
                            onClick={() => save({ name: tName.trim(), from: tClub.trim(), pos: tPos || undefined, typed: true }, ABROAD_TARGET, tTo.trim())}>
                            احفظ الترشيح
                        </button>
                        <p className="fz-scout-quiet">اللاعب ده هيتحفظ باسمه وناديه زي ما كتبتهم، من غير أرقام ولا صورة من التطبيق.</p>
                        <button type="button" className="fz-scout-link" onClick={() => setTyped(false)}>رجوع لبحث اللاعيبة</button>
                    </div>;
                }
                return <div className="fz-scout-flow">
                    {head}{progress}
                    <input className="fz-search" type="text" value={query} placeholder="ابحث باسم اللاعب أو النادي"
                        aria-label="ابحث باسم اللاعب أو النادي"
                        onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
                    {abroadResults.length === 0
                        ? <p className="fz-scout-quiet">مفيش لاعب بالاسم ده. تقدر تكتبه بنفسك تحت.</p>
                        : <ul className="fz-list fz-scout-list">
                            {abroadResults.slice(0, limit).map((p) => <li key={p.id}>
                                <button type="button" className="fz-scout-pick" onClick={() => setView({
                                    kind: 'abroad', step: 2,
                                    draft: { name: p.name, from: p.clubName, playerId: p.id, pos: p.pos },
                                })}>
                                    <span className="fz-club-bar" aria-hidden="true" style={{ background: CLUB_COLOR[p.club] || '#585254' }} />
                                    <span className="fz-player-main">
                                        <span className="fz-player-name">{p.name}</span>
                                        <span className="fz-player-meta">{p.clubName} · {POS_LABEL[p.pos]}</span>
                                    </span>
                                    <span className="fz-scout-go" aria-hidden="true">‹</span>
                                </button>
                            </li>)}
                        </ul>}
                    {abroadResults.length > limit
                        ? <button type="button" className="fz-more" onClick={() => setLimit(limit + PAGE)}>اعرض {PAGE} لاعب كمان</button>
                        : null}
                    <button type="button" className="fz-scout-link" onClick={() => { setTName(query); setTyped(true); }}>
                        اللاعب مش في التطبيق؟ اكتب اسمه وناديه
                    </button>
                </div>;
            }
            if (typed) return <div className="fz-scout-flow">{head}{progress}{typedForm(true)}</div>;

            return <div className="fz-scout-flow">
                {head}
                {progress}
                <input className="fz-search" type="text" value={query} placeholder="ابحث باسم اللاعب أو النادي"
                    aria-label="ابحث باسم اللاعب أو النادي"
                    onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
                {results.length === 0
                    ? <p className="fz-scout-quiet">{hiddenByTop
                        ? 'اللاعب ده من الأهلي أو الزمالك أو بيراميدز، والترشيحات للاعيبة برّه أندية القمة.'
                        : 'مفيش لاعب بالاسم ده. تقدر تكتبه بنفسك تحت.'}</p>
                    : <ul className="fz-list fz-scout-list">
                        {results.slice(0, limit).map((p) => {
                            const color = CLUB_COLOR[p.club] || '#585254';
                            return <li key={p.id}>
                                <button type="button" className="fz-scout-pick" onClick={() => {
                                    const draft: Draft = { name: p.name, from: p.clubName, playerId: p.id, pos: p.pos };
                                    if (view.kind === 'squad-club') setView({ kind: 'squad-club', step: 2, draft });
                                    else setView(p.pos ? { kind: 'any', step: 3, draft } : { kind: 'any', step: 2, draft });
                                }}>
                                    <span className="fz-club-bar" aria-hidden="true" style={{ background: color }} />
                                    <span className="fz-player-main">
                                        <span className="fz-player-name">{p.name}</span>
                                        <span className="fz-player-meta">{p.clubName} · {POS_LABEL[p.pos]}</span>
                                    </span>
                                    <span className="fz-scout-go" aria-hidden="true">‹</span>
                                </button>
                            </li>;
                        })}
                    </ul>}
                {results.length > limit
                    ? <button type="button" className="fz-more" onClick={() => setLimit(limit + PAGE)}>اعرض {PAGE} لاعب كمان</button>
                    : null}
                <button type="button" className="fz-scout-link" onClick={() => {
                    setTName(query);
                    if (view.kind === 'any') setTyped(true);
                    else setView({ kind: 'typed-club', step: 1 });
                }}>
                    اللاعب مش في التطبيق؟ اكتب اسمه
                </button>
            </div>;
        })()
        : null;

    // ---------- step 2: position ----------
    const stepTwo = view && view.step === 2 && view.draft && view.kind !== 'squad-club'
        ? <div className="fz-scout-flow">
            <div className="fz-scout-flow-head">
                <button type="button" className="fz-scout-back" onClick={backTo} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">مركزه إيه؟</span>
                <span className="fz-scout-flow-step">{`${stepNo} من ${total}`}</span>
            </div>
            {progress}
            <p className="fz-scout-flow-meta">{view.draft.name}{view.draft.from ? ` · ${view.draft.from}` : ''}</p>
            <div className="fz-scout-posgrid">
                {POS_ORDER.map((v) => <button type="button" key={v} className="fz-scout-posbtn"
                    onClick={() => {
                        const draft: Draft = { ...view.draft, pos: v };
                        if (view.kind === 'typed-league') save(draft, LEAGUE_TARGET);
                        else setView({ kind: view.kind, step: 3, draft });
                    }}>
                    {POS_LABEL[v]}
                </button>)}
            </div>
        </div>
        : null;

    // ---------- step 2 of احتراف خارجي: the club he is nominated to, typed by hand ----------
    const abroadClubStep = view && view.kind === 'abroad' && view.step === 2 && view.draft
        ? <div className="fz-scout-flow">
            <div className="fz-scout-flow-head">
                <button type="button" className="fz-scout-back" onClick={backTo} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">هيترشح لنادي إيه؟</span>
                <span className="fz-scout-flow-step">{`${stepNo} من ${total}`}</span>
            </div>
            {progress}
            <p className="fz-scout-flow-meta">{view.draft.name}{view.draft.from ? ` · ${view.draft.from}` : ''}</p>
            <input className="fz-search" type="text" value={tTo}
                placeholder="اسم النادي (عربي أو إنجليزي)"
                aria-label="اسم النادي" onChange={(e) => setTTo(e.target.value)} />
            {tTo.trim() ? <div className="fz-scout-clubpreview">
                <span className="fz-clubmark">
                    {worldCrestFor(tTo)
                        ? <img loading="lazy" decoding="async" src={worldCrestFor(tTo)!.src} alt="" />
                        : <span className="fz-clubmark-ini">{initialsFor(tTo)}</span>}
                </span>
                <span className="fz-scout-clubpreview-name">{tTo.trim()}</span>
                {worldCrestFor(tTo) ? null : <span className="fz-scout-clubpreview-note">مش في المكتبة — هيظهر بالحروف الأولى</span>}
            </div> : null}
            <button type="button" className="fz-save fz-scout-next" disabled={tTo.trim() === ''}
                onClick={() => save(view.draft!, ABROAD_TARGET, tTo.trim())}>
                احفظ الترشيح
            </button>
            <button type="button" className="fz-scout-link" onClick={() => save(view.draft!, ABROAD_TARGET)}>
                من غير نادي محدد
            </button>
        </div>
        : null;

    // ---------- step 3: the club ----------
    const pickerStep = !!view && !!view.draft && ((view.kind === 'squad-club' && view.step === 2) || view.step === 3);
    const stepThree = view && pickerStep && view.draft
        ? <div className="fz-scout-flow">
            <div className="fz-scout-flow-head">
                <button type="button" className="fz-scout-back" onClick={backTo} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">ترشحه لنادي إيه؟</span>
                <span className="fz-scout-flow-step">{`${stepNo} من ${total}`}</span>
            </div>
            {progress}
            <p className="fz-scout-flow-meta">
                {view.draft.name}
                {view.draft.pos ? ` · ${POS_LABEL[view.draft.pos]}` : ''}
                {view.draft.from ? ` · ${view.draft.from}` : ''}
            </p>
            {mine && !isBigThree(view.draft.clubId, view.draft.from)
                ? <button type="button" className="fz-scout-last" onClick={() => save(view.draft, mine.name)}>
                    <span className="fz-scout-last-label">آخر نادي</span>
                    <Crest club={mine} />
                    <span className="fz-scout-last-name">{mine.name}</span>
                </button>
                : null}
            {isBigThree(view.draft.clubId, view.draft.from)
                ? <div className="fz-scout-abroad-only">
                    <p className="fz-scout-label">احتراف خارجي — اكتب اسم النادي</p>
                    <input className="fz-search" type="text" value={tTo} placeholder="اسم النادي اللي هيترشح له"
                        aria-label="اسم النادي اللي هيترشح له" onChange={(e) => setTTo(e.target.value)} />
                    <button type="button" className="fz-save fz-scout-next" disabled={tTo.trim() === ''}
                        onClick={() => save(view.draft!, ABROAD_TARGET, tTo.trim())}>
                        احفظ الترشيح
                    </button>
                    <button type="button" className="fz-scout-link" onClick={() => save(view.draft!, ABROAD_TARGET)}>
                        من غير نادي محدد
                    </button>
                </div>
                : null}
            {isBigThree(view.draft.clubId, view.draft.from) ? null : <>
            <p className="fz-scout-label">أندية القمة</p>
            <div className="fz-scout-clubs">
                {TOP_CLUBS.map((c) => <button type="button" className="fz-scout-club" key={c.id}
                    onClick={() => save(view.draft, c.name)}>
                    <Crest club={c} />
                    <span>{c.name}</span>
                </button>)}
            </div>
            <button type="button" className="fz-scout-allclubs" aria-pressed={allClubs} onClick={() => setAllClubs(!allClubs)}>
                {allClubs ? 'اقفل باقي الأندية' : 'كل الأندية'}
            </button>
            {allClubs
                ? <div className="fz-scout-clubs fz-scout-clubs-rest">
                    {REST_CLUBS.map((c) => <button type="button" className="fz-scout-club" key={c.id}
                        onClick={() => save(view.draft, c.name)}>
                        <Crest club={c} />
                        <span>{c.name}</span>
                    </button>)}
                </div>
                : null}
            {view.kind === 'any'
                ? <button type="button" className="fz-scout-league fz-scout-league-alt"
                    onClick={() => save(view.draft, LEAGUE_TARGET)}>
                    <span className="fz-scout-league-title">{LEAGUE_TARGET}</span>
                    <span className="fz-scout-league-sub">من غير نادي معين</span>
                </button>
                : null}
            </>}
        </div>
        : null;

    // ---------- the ترتيب sheet ----------
    const rankSheet = sheet === 'rank'
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">أكتر اللاعبين المرشحين</span>
                <span className="fz-scout-rank-tag">ترشيحاتك</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            <div className="fz-chips fz-scout-rank-chips" role="group" aria-label="فلتر الهدف">
                <button type="button" className="fz-chip" aria-pressed={clubFilter === ''}
                    onClick={() => setClubFilter('')}>كل الترشيحات</button>
                <button type="button" className="fz-chip" aria-pressed={clubFilter === LEAGUE_TARGET}
                    onClick={() => setClubFilter(LEAGUE_TARGET)}>{LEAGUE_TARGET}</button>
                {TOP_CLUBS.map((c) => <button type="button" className="fz-chip" key={c.id}
                    aria-pressed={clubFilter === c.name} onClick={() => setClubFilter(c.name)}>
                    {c.name}
                </button>)}
            </div>
            {shownTallies.length === 0
                ? <p className="fz-scout-quiet">
                    {clubFilter === '' ? 'لسه مفيش ترشيحات. رشّح لاعب من فوق والأرقام هتظهر هنا.' : `لسه مفيش ترشيح لـ ${clubFilter}.`}
                </p>
                : <ul className="fz-scout-votes">
                    {shownTallies.map((row, i) => <li key={row.key}>
                        <button type="button" className="fz-scout-vote-row"
                            onClick={() => { setOpenPlayer(row.key); setSheet('player'); }}
                            aria-label={`${row.name} · ${row.total} ترشيح. اعرض ترشيحاته`}>
                            <span className="fz-scout-vote-n">{i + 1}</span>
                            <span className="fz-scout-vote-ava">
                                {row.clubId
                                    ? <Crest club={{ id: row.clubId, name: row.club, tier: 0 }} />
                                    : <span className="fz-scout-dot" style={{ background: '#585254' }} />}
                            </span>
                            <span className="fz-scout-vote-body">
                                <span className="fz-scout-vote-name">{row.name}</span>
                                {row.club ? <span className="fz-scout-vote-club">
                                    {row.club}
                                    {ageOf({ playerId: row.playerId }) ? <span className="fz-scout-vote-age">{` · ${ageLabel(ageOf({ playerId: row.playerId }))}`}</span> : null}
                                </span> : null}
                                <span className="fz-scout-vote-counts">
                                    <span className="fz-scout-vote-cell" data-on={row.league > 0 ? '1' : '0'}>
                                        <b>{row.league}</b><i>الدوري الممتاز</i>
                                    </span>
                                    <span className="fz-scout-vote-cell" data-on={row.top > 0 ? '1' : '0'}>
                                        <b>{row.top}</b><i>أندية القمة</i>
                                    </span>
                                    <span className="fz-scout-vote-cell" data-on={row.other > 0 ? '1' : '0'}>
                                        <b>{row.other}</b><i>فريق تاني</i>
                                    </span>
                                    <span className="fz-scout-vote-cell" data-on={row.abroad > 0 ? '1' : '0'}>
                                        <b>{row.abroad}</b><i>خارجي</i>
                                    </span>
                                </span>
                            </span>
                            <span className="fz-scout-go" aria-hidden="true">‹</span>
                        </button>
                    </li>)}
                </ul>}
            <p className="fz-scout-quiet">الأرقام دي من ترشيحاتك انت، لأن التطبيق شغال من غير سيرفر.</p>
        </div>
        : null;

    // ---------- one player's nominations ----------
    const playerSheet = sheet === 'player' && openRow
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <button type="button" className="fz-x fz-scout-sheet-back" onClick={() => setSheet('rank')} aria-label="رجوع للترتيب">→</button>
                <span className="fz-sheet-title">{openRow.name}</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            {openRow.club ? <p className="fz-scout-flow-meta">{openRow.club}</p> : null}
            <ul className="fz-scout-votes">
                {openRow.noms.map((n) => <li key={n.id} className="fz-scout-nomline">
                    <span className="fz-scout-nomline-to">{n.to}</span>
                    <span className="fz-scout-nomline-meta">
                        {n.pos ? `${POS_LABEL[n.pos]} · ` : ''}{arDate(n.date)}
                    </span>
                </li>)}
            </ul>
            <p className="fz-scout-quiet">ترشيحاته محفوظة على الجهاز ده بس.</p>
        </div>
        : null;

    // ---------- his nominations ----------
    const nomsSheet = sheet === 'noms'
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">ترشيحاتك</span>
                <span className="fz-scout-rank-tag">{`${noms.length}`}</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            <div className="fz-scout-sum">
                <div className="fz-scout-sum-total">
                    <b>{noms.length}</b>
                    <span>ترشيح</span>
                </div>
                <div className="fz-scout-sum-tiles">
                    <div className="fz-scout-stat" data-on={nomCounts.league > 0 ? '1' : '0'}>
                        <b>{nomCounts.league}</b><i>الدوري الممتاز</i>
                    </div>
                    <div className="fz-scout-stat" data-on={nomCounts.top > 0 ? '1' : '0'}>
                        <b>{nomCounts.top}</b><i>أندية القمة</i>
                    </div>
                    <div className="fz-scout-stat" data-on={nomCounts.other > 0 ? '1' : '0'}>
                        <b>{nomCounts.other}</b><i>فريق تاني</i>
                    </div>
                    <div className="fz-scout-stat" data-on={nomCounts.abroad > 0 ? '1' : '0'}>
                        <b>{nomCounts.abroad}</b><i>خارجي</i>
                    </div>
                </div>
            </div>
            <div className="fz-chips fz-scout-rank-chips" role="group" aria-label="فلتر الترشيحات">
                {([['', 'الكل'], ['league', 'الدوري الممتاز'], ['top', 'أندية القمة'], ['other', 'فريق تاني'], ['abroad', 'احتراف خارجي']] as const).map(([v, label]) =>
                    <button type="button" className="fz-chip" key={v} aria-pressed={nomFilter === v}
                        onClick={() => setNomFilter(v)}>{label}</button>)}
            </div>
            {shownNoms.length === 0
                ? <p className="fz-scout-quiet">
                    {noms.length === 0
                        ? 'لسه مفيش ترشيحات. ابدأ من واحد من الأوبشنز اللي فوق.'
                        : 'مفيش ترشيحات في القسم ده.'}
                </p>
                : <div className="fz-scout-cards">
                    {shownNoms.map((n) => <NomCard key={n.id} nom={n}
                        onNote={(id, note) => setNoms(noms.map((x) => (x.id === id ? { ...x, note } : x)))}
                        onRemove={(id) => {
                            const gone = noms.find((x) => x.id === id);
                            const rest = noms.filter((x) => x.id !== id);
                            setNoms(rest);
                            if (!gone || !gone.playerId) return;
                            const still = rest.some((n) => n.playerId === gone.playerId);
                            if (still || !inLineup(gone.playerId)) return;
                            setLineup({
                                xi: xi.map((x) => (x === gone.playerId ? null : x)),
                                bench: benchIds.map((x) => (x === gone.playerId ? null : x)),
                            });
                            setStatus(`${gone.player} خرج من التشكيلة، لأن مبقاش له ترشيح. رشّحه تاني عشان يرجع.`);
                        }} />)}
                </div>}
            <p className="fz-scout-quiet">الترشيحات محفوظة على الجهاز ده، وبتفضل موجودة لما تقفل التطبيق وتفتحه تاني.</p>
        </div>
        : null;

    // ---------- the ناديي sheet ----------
    const myClubSheet = sheet === 'myclub'
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">آخر نادي</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            <div className="fz-scout-clubs">
                {CLUBS.map((c) => <button type="button" key={c.id} className="fz-scout-club"
                    aria-pressed={c.id === myClub}
                    onClick={() => { setMyClub(c.id); setSheet(''); }}>
                    <Crest club={c} />
                    <span>{c.name}</span>
                </button>)}
            </div>
            {myClub
                ? <button type="button" className="fz-scout-allclubs" onClick={() => { setMyClub(''); setSheet(''); }}>امسح آخر نادي</button>
                : null}
        </div>
        : null;

    // ---------- a slot on the scouting pitch ----------
    const slotEntry = slot ? byIdAll.get((slot.area === 'xi' ? xi[slot.index] : benchIds[slot.index]) || '') || null : null;
    const slotPos: Pos | null = slot && slot.area === 'xi' ? XI_POS[slot.index] : null;

    const slotCandidates = useMemo(() => {
        if (!slot || slotEntry) return [] as PoolEntry[];
        const term = normAr(slotQuery.trim());
        const hit = (name: string, club: string) => term === '' || normAr(name).indexOf(term) >= 0 || normAr(club).indexOf(term) >= 0;
        const out: PoolEntry[] = [];
        extras.forEach((e) => {
            if ((!slotPos || e.pos === slotPos) && hit(e.name, e.club)) out.push(byIdAll.get(e.id)!);
        });
        PLAYERS.forEach((p) => {
            // No position in the source means no position slot: he is never placed by guess.
            if (p.posUnknown) return;
            if (outOfScout(p.club, p.clubName)) return;
            if ((!slotPos || p.pos === slotPos) && hit(p.name, p.clubName)) out.push(byIdAll.get(p.id)!);
        });
        return out;
    }, [slot, slotEntry, slotPos, slotQuery, extras, byIdAll]);

    // البيكر إنلاين تحت الملعب زي انتقالات بالظبط: مفيش شاشة منفصلة ولا سهم رجوع.
    const slotView = slot
        ? <div className="fz-scout-inline" ref={slotRef}>
            <div className="fz-scout-inline-head">
                <span className="fz-scout-inline-title">
                    {slotEntry ? slotEntry.name : `مين في ال${POS_LABEL[slotPos || 'MF']}؟`}
                </span>
                <span className="fz-scout-inline-step">{slot.area === 'bench' ? 'بدلاء' : POS_LABEL[slotPos || 'MF']}</span>
                <button type="button" className="fz-x" onClick={() => { setSlot(null); setSlotQuery(''); }} aria-label="إغلاق">✕</button>
            </div>
            {slotEntry
                ? <>
                    <p className="fz-scout-flow-meta">{`${slotEntry.clubName} · ${POS_LABEL[slotEntry.pos]}`}{isNominated(slotEntry) ? ' · مترشح' : ''}</p>
                    <div className="fz-scout-slotacts">
                        <button type="button" className="fz-scout-act" onClick={() => openNominate({
                            name: slotEntry.name, from: slotEntry.clubName,
                            playerId: slotEntry.extra ? undefined : slotEntry.id, pos: slotEntry.pos, typed: slotEntry.extra,
                        })}>
                            <span className="fz-scout-act-title">رشّحه</span>
                            <span className="fz-scout-act-sub">{isBigThree(slotEntry.clubId, slotEntry.clubName) ? 'احتراف خارجي بس' : 'الدوري الممتاز أو نادي'}</span>
                        </button>
                        <button type="button" className="fz-scout-act fz-scout-act-quiet"
                            onClick={() => { clearSlot(slot.area, slot.index); setSlot(null); }}>
                            <span className="fz-scout-act-title">شيله من التشكيل</span>
                            <span className="fz-scout-act-sub">الخانة ترجع فاضية</span>
                        </button>
                    </div>
                    {(() => {
                        const rows = nomsFor(slotEntry);
                        if (rows.length === 0) return null;
                        return <div className="fz-scout-nomcount">
                            <span className="fz-scout-nomcount-title">ترشيحاته</span>
                            {rows.map((r) => <div className="fz-scout-nomrow" key={r.to}>
                                {r.club
                                    ? <span className="fz-scout-nommark">
                                        {CLUB_CREST[r.club.id]
                                            ? <img loading="lazy" decoding="async" src={CLUB_CREST[r.club.id]} alt="" />
                                            : <span className="fz-scout-dot" style={{ background: CLUB_COLOR[r.club.id] || '#585254' }} />}
                                    </span>
                                    : r.world
                                    ? <span className="fz-scout-nommark"><img loading="lazy" decoding="async" src={r.world.src} alt="" /></span>
                                    : r.abroad
                                    ? <span className="fz-scout-nommark fz-scout-nommark-ini" aria-hidden="true">{initialsFor(r.to)}</span>
                                    : <span className="fz-scout-nommark fz-scout-nommark-league" aria-hidden="true">
                                        <svg viewBox="0 0 20 20" width="100%" height="100%">
                                            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
                                            <path d="M10 4.6 12.2 8 10 11.4 7.8 8 Z" fill="currentColor" />
                                            <path d="M4.6 11.2 7.8 12.4 M15.4 11.2 12.2 12.4 M8.2 16 9.6 13.2 M11.8 16 10.4 13.2"
                                                fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                                        </svg>
                                    </span>}
                                <span className="fz-scout-nomname">{r.to}</span>
                                <span className="fz-scout-nomnum">{r.count}</span>
                            </div>)}
                        </div>;
                    })()}
                </>
                : <>
                    {/* نفس بيكر انتقالات بالحرف. اللاعب ماينزلش الخانة غير بعد ما يترشح لنادي. */}
                    <PickerSheet
                        pos={slotPos || 'all'}
                        target={slot.area === 'xi' ? 'xi' : 'bench'}
                        players={poolPlayers}
                        inSquad={inLineup}
                        onAdd={startSlotNominate}
                        onScout={() => undefined}
                        onClose={() => { setSlot(null); setSlotQuery(''); }}
                        onPosChange={() => undefined}
                        query={slotQuery}
                        onQuery={(q) => { setSlotQuery(q); setSlotLimit(PAGE); }}
                        limit={slotLimit}
                        onMore={() => setSlotLimit(slotLimit + PAGE)}
                        points={scoutPoints}
                        pointsRound={scoutRound}
                    />
                    <button type="button" className="fz-scout-link" onClick={() => { setSlot(null); setSlotQuery(''); setSheet('extras'); }}>
                        اللاعب مش في القايمة؟ ضيفه في لاعيبة إضافية
                    </button>
                </>}
        </div>
        : null;

    const statusEl = status ? <p className="fz-status fz-scout-status" role="status">{status}</p> : null;

    // ---------- the extra players board ----------
    const plCandidates = useMemo(() => {
        if (plPos === '') return [] as Player[];
        const term = normAr(plQuery.trim());
        return PLAYERS.filter((p) => p.pos === plPos && !outOfScout(p.club, p.clubName)
            && (term === '' || normAr(p.name).indexOf(term) >= 0 || normAr(p.clubName).indexOf(term) >= 0));
    }, [plPos, plQuery]);

    const extraMenuEntry = extras.find((e) => e.id === extraId) || null;

    const extrasBoard = sheet === 'extras'
        ? <div className="fz-extras">
            <div className="fz-scout-flow-head fz-extras-head">
                <button type="button" className="fz-scout-back" onClick={() => setSheet('')} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">لاعيبة إضافية</span>
                <span className="fz-scout-flow-step">{`${extras.length}`}</span>
            </div>
            <p className="fz-extras-sub">لاعيبة من بره القايمة. ضيفهم هنا، وبعدين حطهم في التشكيل.</p>
            <div className="fz-extras-board">
                <div className="fz-extras-grid">
                    <button type="button" className="fz-extras-card fz-extras-new"
                        onClick={() => { setAddMode(''); setSheet('extraNew'); }}>
                        <span className="fz-extras-shirt"><Kit empty /></span>
                        <span className="fz-extras-name">ضيف لاعب</span>
                        <span className="fz-extras-meta">من الدوري أو من الدرجة التانية</span>
                    </button>
                    {extras.map((e) => <button type="button" key={e.id} className="fz-extras-card" data-pid={e.id}
                        onClick={() => { setExtraId(e.id); setSheet('extraMenu'); }}
                        aria-label={`${e.name}، ${e.club}. افتح خياراته`}>
                        <span className="fz-extras-shirt">
                            <Kit club={e.clubId} />
                            <ShirtMark club={e.clubId} />
                            {inLineup(e.id) ? <span className="fz-extras-in" aria-hidden="true">✓</span> : null}
                        </span>
                        <span className="fz-extras-name">{shortName(e.name)}</span>
                        <span className="fz-extras-meta">{POS_LABEL[e.pos]}{e.age ? ` · ${e.age} سنة` : ''}</span>
                        <span className="fz-extras-club">{e.club}</span>
                    </button>)}
                </div>
            </div>
            {statusEl}
        </div>
        : null;


    // تفصيل ترشيح لاعب واحد: الطيّارة (الاحتراف الخارجي) وكل نادي بعدد ترشيحاته، تنازلي.
    const bdPlayer = bdKey ? rankingAll.find((r) => r.key === bdKey) || null : null;
    const bdRows = useMemo(() => {
        const rows: { kind: 'plane' | 'club' | 'word'; clubId?: string; label: string; n: number }[] = [];
        if (!bdKey) return rows;
        let abroad = 0;
        const clubs = new Map<string, number>();
        noms.forEach((n) => {
            if ((n.playerId || n.player) !== bdKey) return;
            if (n.to === ABROAD_TARGET) abroad += 1;
            else clubs.set(n.to, (clubs.get(n.to) || 0) + 1);
        });
        if (abroad > 0) rows.push({ kind: 'plane', label: 'الاحتراف الخارجي', n: abroad });
        clubs.forEach((count, name) => {
            const club = CLUBS.find((c) => c.name === name);
            rows.push(club
                ? { kind: 'club', clubId: club.id, label: name, n: count }
                : { kind: 'word', label: name === LEAGUE_TARGET ? 'الدوري' : name, n: count });
        });
        // الترتيب بعدد الترشيحات تنازلي — الطيّارة داخلة في الترتيب زي أي نادي (طلب أمير ١/١)
        return rows.sort((a, b) => b.n - a.n
            || (a.kind === 'plane' ? -1 : b.kind === 'plane' ? 1 : a.label.localeCompare(b.label, 'ar')));
    }, [noms, bdKey]);

    // ---------- one player's nomination breakdown ----------
    const bdSheet = sheet === 'bd' && bdPlayer
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <button type="button" className="fz-x fz-scout-sheet-back" onClick={() => setSheet(bdFrom)} aria-label="رجوع">→</button>
                <span className="fz-sheet-title">{bdPlayer.name}</span>
                <span className="fz-scout-rank-tag">{`${bdPlayer.count}`}</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            {bdPlayer.club ? <p className="fz-scout-flow-meta">{bdPlayer.club}{bdPlayer.pos ? ` · ${POS_LABEL[bdPlayer.pos]}` : ''}</p> : null}
            <ul className="fz-scout-votes fz-bd-list">
                {bdRows.map((row, i) => <li key={`${row.kind}-${row.clubId || row.label}-${i}`} className="fz-bd-row">
                    <span className="fz-bd-mark" aria-hidden="true">
                        {row.kind === 'plane'
                            ? <PlaneMark v={planeVariant()} />
                            : row.kind === 'club' && row.clubId && CLUB_CREST[row.clubId]
                                ? <img loading="lazy" decoding="async" src={CLUB_CREST[row.clubId]} alt="" />
                                : <span className="fz-bd-dot" style={{ background: CLUB_COLOR[row.clubId || ''] || '#585254' }} />}
                    </span>
                    <span className="fz-bd-label">{row.label}</span>
                    <span className="fz-bd-own" aria-label="ترشيحك">✓</span>
                    <b className="fz-bd-n">{row.n}</b>
                </li>)}
            </ul>
            <p className="fz-bd-total">الإجمالي <b>{`${bdRows.reduce((a, r) => a + r.n, 0)}`}</b></p>
            <p className="fz-scout-quiet">كل سطر هنا ترشيح منك انت، والعدد هو كام مرة رشّحته للجهة دي.</p>
        </div>
        : null;

    // رقم كارت الدخول = كام لاعب في تشكيلته عنده ترشيح (مش حجم التشكيلة).
    const sqCardCount = useMemo(() => {
        const seen = new Set<string>();
        let n = 0;
        readSquadIds().forEach((id) => {
            if (seen.has(id)) return;
            seen.add(id);
            const e = byIdAll.get(id);
            if (!e) return;
            if (nomsFor(e).length > 0) n += 1;
        });
        return n;
    }, [sheet, noms]);

    // ---------- التشكيلة الترشيحية: تشكيلته على الملعب ونقاط كل لاعب ----------
    // النقاط = عدد الناس اللي رشّحوا اللاعب. اللي على الجهاز هو ترشيحاته هو،
    // والشخص بيدي اللاعب ترشيح واحد بس (قاعدة أمير)، فالنقطة = ١ لأي لاعب رشّحه.
    const sqRows = useMemo(() => {
        const order: Record<Pos, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };
        const seen = new Set<string>();
        const rows: { e: PoolEntry; points: number; clubs: { label: string; clubId?: string; n: number }[]; abroad: number }[] = [];
        sqIds.forEach((id) => {
            if (seen.has(id)) return;
            const e = byIdAll.get(id);
            if (!e) return;
            seen.add(id);
            const list = nomsFor(e);
            const abroad = list.filter((r) => r.abroad).reduce((a, r) => a + r.count, 0);
            const clubs = list.filter((r) => !r.abroad).map((r) => ({ label: r.to, clubId: r.club ? r.club.id : undefined, n: r.count }));
            // النقاط = مجموع كل سجلات ترشيحه على كل الجهات (قرار أمير ٢/١):
            // أبو السعود مثلاً ٣ خارجي + ٥ أهلي + ٢ زمالك + ١ بيراميدز = ١١.
            rows.push({ e, points: list.reduce((a, r) => a + r.count, 0), clubs, abroad });
        });
        return rows.sort((a, b) => (order[a.e.pos] ?? 9) - (order[b.e.pos] ?? 9));
    }, [sqIds, noms]);

    const sqByPos = useMemo(() => {
        const m: Record<Pos, { e: PoolEntry; points: number }[]> = { GK: [], DF: [], MF: [], FW: [] };
        sqRows.forEach((r) => { m[r.e.pos].push({ e: r.e, points: r.points }); });
        return m;
    }, [sqRows]);

    const sqScreen = sheet === 'sq'
        ? <div className="fz-top fz-sq">
            <div className="fz-scout-flow-head fz-extras-head">
                <button type="button" className="fz-scout-back" onClick={() => setSheet('')} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">عدد ترشيحات تشكيلك</span>
            </div>
            <p className="fz-extras-sub">التشكيلة الترشيحية: نقاط كل لاعب = مجموع ترشيحاته على كل الجهات. دوس على اللاعب تشوف كل جهة بعددها والإجمالي.</p>
            {sqRows.length === 0
                ? <p className="fz-scout-quiet">تشكيلتك لسه فاضية. اعمل تشكيلة من «انتقالات» وهيظهر هنا كل لاعب بنقاطه.</p>
                : <div className="fz-pitch fz-pitch-xv fz-sq-pitch" role="img" aria-label="التشكيلة الترشيحية">
                    <PitchChrome />
                    <div className="fz-lines">
                        {PITCH_ROWS.map((row) => <div className={row.pos === 'MF' ? 'fz-line-wrap fz-line-mid' : 'fz-line-wrap'} key={`sq-${row.pos}`}
                            style={row.pos === 'DF' ? { marginTop: -8, marginBottom: 8 } : undefined}>
                            {row.pos === 'MF'
                                ? <>
                                    <span className="fz-mark fz-mark-half" aria-hidden="true" />
                                    <span className="fz-mark fz-mark-circle" aria-hidden="true" />
                                </>
                                : null}
                            <div className="fz-line" style={{ paddingInline: PITCH_PAD[row.pos] }}>
                                {sqByPos[row.pos].map(({ e, points }) => <SqSlot key={`sq-${e.id}`} entry={e} pos={row.pos} points={points}
                                    onOpen={points > 0 ? () => { setBdKey(e.id); setBdFrom('sq'); setSheet('bd'); } : undefined} />)}
                            </div>
                        </div>)}
                    </div>
                </div>}
            {sqRows.length > 0
                ? <p className="fz-scout-quiet">النقاط من ترشيحاتك على الجهاز ده. اللاعب اللي من غير ترشيح مفيش عليه رقم.</p>
                : null}
        </div>
        : null;

    // ---------- the most-nominated eleven ----------
    const topScreen = sheet === 'top'
        ? <div className="fz-top">
            <div className="fz-scout-flow-head fz-extras-head">
                <button type="button" className="fz-scout-back" onClick={() => setSheet('')} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">{topScope === 'div2' ? 'الأكثر ترشيحًا من الدرجة الثانية' : 'الأكثر ترشيحًا من الدوري الممتاز'}</span>
                <span className="fz-scout-flow-step">{`${ranking.length}`}</span>
            </div>
            <p className="fz-extras-sub">{topScope === 'div2'
                ? 'ترشيحاتك للاعيبة الدرجة التانية، في كل مركز، والبدلاء اللي بعدهم.'
                : 'الأكتر ترشيحًا في كل مركز من لاعيبة الدوري الممتاز، والبدلاء اللي بعدهم.'}</p>
            {ranking.length === 0
                ? <p className="fz-scout-quiet">{topScope === 'div2'
                    ? 'مفيش ترشيحات للدرجة التانية لسه. رشّح لاعب من الدرجة التانية وهو هيظهر هنا.'
                    : 'لسه مفيش ترشيحات في الدوري الممتاز. رشّح لاعبين والترتيب هيظهر هنا.'}</p>
                : null}
            <div className="fz-pitch fz-pitch-xv fz-scout-pitch" role="img" aria-label="تشكيل الأكثر ترشيحًا">
                <PitchChrome />
                <div className="fz-lines">
                    {PITCH_ROWS.map((row) => <div className={row.pos === 'MF' ? 'fz-line-wrap fz-line-mid' : 'fz-line-wrap'} key={row.pos}
                        style={row.pos === 'DF' ? { marginTop: -8, marginBottom: 8 } : undefined}>
                        {row.pos === 'MF'
                            ? <>
                                <span className="fz-mark fz-mark-half" aria-hidden="true" />
                                <span className="fz-mark fz-mark-circle" aria-hidden="true" />
                            </>
                            : null}
                        <div className="fz-line">
                            {row.idx.map((i) => {
                                const key = topLayout.xi[i];
                                const r = key ? ranking.find((x) => x.key === key) || null : null;
                                return <RankSlot key={`top-${i}`} pos={XI_POS[i]}
                                    entry={r ? rankedEntry(r) : null} count={r ? r.count : 0}
                                    onOpen={r ? () => { setBdKey(r.key); setBdFrom('top'); setSheet('bd'); } : undefined} />;
                            })}
                            {(() => {
                                const bIdx = BENCH_ROW[row.pos];
                                const key = topLayout.bench[bIdx];
                                const r = key ? ranking.find((x) => x.key === key) || null : null;
                                return <RankSlot key={`top-b-${bIdx}`} pos={row.pos}
                                    entry={r ? rankedEntry(r) : null} count={r ? r.count : 0}
                                    onOpen={r ? () => { setBdKey(r.key); setBdFrom('top'); setSheet('bd'); } : undefined} />;
                            })()}
                        </div>
                    </div>)}
                </div>
            </div>
            <button type="button" className="fz-scout-extras-btn" onClick={() => setSheet('topExtras')}>
                <span className="fz-scout-extras-ic" aria-hidden="true"><Kit empty /></span>
                <span className="fz-scout-extras-body">
                    <span className="fz-scout-extras-title">لاعيبة إضافية الأكثر ترشيحًا</span>
                    <span className="fz-scout-extras-sub">
                        {topRest.length === 0 ? 'مفيش حد برّه التشكيل' : `${topRest.length} لاعب`}
                    </span>
                </span>
                <span className="fz-scout-go" aria-hidden="true">‹</span>
            </button>
        </div>
        : null;

    // ---------- the most-nominated players who did not make the eleven ----------
    const topExtrasBoard = sheet === 'topExtras'
        ? <div className="fz-extras">
            <div className="fz-scout-flow-head fz-extras-head">
                <button type="button" className="fz-scout-back" onClick={() => setSheet('top')} aria-label="رجوع">→</button>
                <span className="fz-scout-flow-title">لاعيبة إضافية الأكثر ترشيحًا</span>
                <span className="fz-scout-flow-step">{`${topRest.length}`}</span>
            </div>
            <p className="fz-extras-sub">المترشحين اللي مش في التشكيل، مرتبين بعدد الترشيحات.</p>
            <div className="fz-extras-board">
                {topRest.length === 0
                    ? <p className="fz-extras-empty">كل المترشحين في التشكيل.</p>
                    : <div className="fz-extras-grid">
                        {topRest.map((r) => {
                            const e = rankedEntry(r);
                            return <button type="button" key={r.key} className="fz-extras-card fz-extras-card-btn"
                                onClick={() => { setBdKey(r.key); setBdFrom('topExtras'); setSheet('bd'); }}
                                aria-label={`${r.name}، ${r.count} ترشيح. اعرض تفصيل الترشيح`}>
                                <span className="fz-extras-shirt">
                                    <Kit empty />
                                    <span className="fz-extras-in" aria-hidden="true">{r.count}</span>
                                </span>
                                <span className="fz-extras-name">{shortName(e.name)}</span>
                                <span className="fz-extras-meta">{POS_LABEL[e.pos]}</span>
                                <span className="fz-extras-club">{e.clubName}</span>
                            </button>;
                        })}
                    </div>}
            </div>
        </div>
        : null;

    // ---------- adding an extra player ----------
    const extraNewSheet = sheet === 'extraNew'
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <button type="button" className="fz-x fz-scout-sheet-back"
                    onClick={() => {
                        if (addMode === 'pl' && plPos !== '') { setPlPos(''); return; }
                        if (addMode !== '') { setAddMode(''); return; }
                        setSheet('extras');
                    }}
                    aria-label="رجوع">→</button>
                <span className="fz-sheet-title">
                    {addMode === 'pl' ? 'من الدوري الممتاز' : addMode === 'div2' ? 'من الدرجة التانية' : 'ضيف لاعب'}
                </span>
                <button type="button" className="fz-x" onClick={() => { setSheet(''); setAddMode(''); }} aria-label="إغلاق">✕</button>
            </div>
            {addMode === ''
                ? <div className="fz-extras-ways">
                    <button type="button" className="fz-scout-opt" onClick={() => { setAddMode('pl'); setPlPos(''); setPlQuery(''); }}>
                        <span className="fz-scout-opt-body">
                            <span className="fz-scout-opt-title">إضافة لاعب في الدوري الممتاز</span>
                            <span className="fz-scout-opt-sub">اختار مركزه، وبعدها اختاره من لاعيبة الدوري.</span>
                        </span>
                        <span className="fz-scout-opt-go" aria-hidden="true">‹</span>
                    </button>
                    <button type="button" className="fz-scout-opt" onClick={() => { setAddMode('div2'); setXPos(''); }}>
                        <span className="fz-scout-opt-body">
                            <span className="fz-scout-opt-title">إضافة لاعب في الدرجة التانية</span>
                            <span className="fz-scout-opt-sub">اكتب اسمه ومركزه وسنه وناديه.</span>
                        </span>
                        <span className="fz-scout-opt-go" aria-hidden="true">‹</span>
                    </button>
                </div>
                : null}
            {addMode === 'pl' && plPos === ''
                ? <>
                    <p className="fz-scout-label">مركزه إيه؟</p>
                    <div className="fz-scout-posgrid">
                        {POS_ORDER.map((v) => <button type="button" key={v} className="fz-scout-posbtn"
                            onClick={() => setPlPos(v)}>{POS_LABEL[v]}</button>)}
                    </div>
                </>
                : null}
            {addMode === 'pl' && plPos !== ''
                ? <>
                    <p className="fz-scout-flow-meta">{`لاعيبة ${POS_LABEL[plPos]}`}</p>
                    <input className="fz-search" type="text" value={plQuery} placeholder="ابحث باسم اللاعب أو النادي"
                        aria-label="ابحث باسم اللاعب أو النادي"
                        onChange={(e) => { setPlQuery(e.target.value); setPlLimit(PAGE); }} />
                    {plCandidates.length === 0
                        ? <p className="fz-scout-quiet">مفيش لاعب بالاسم ده.</p>
                        : <ul className="fz-list fz-scout-list">
                            {plCandidates.slice(0, plLimit).map((p) => <li key={p.id}>
                                <button type="button" className="fz-scout-pick" onClick={() => {
                                    addExtra({ name: p.name, pos: p.pos, club: p.clubName, clubId: p.club, league: 'pl' });
                                }}>
                                    <span className="fz-club-bar" aria-hidden="true" style={{ background: CLUB_COLOR[p.club] || '#585254' }} />
                                    <span className="fz-player-main">
                                        <span className="fz-player-name">{p.name}</span>
                                        <span className="fz-player-meta">{p.clubName} · {POS_LABEL[p.pos]}</span>
                                    </span>
                                    <span className="fz-scout-go" aria-hidden="true">‹</span>
                                </button>
                            </li>)}
                        </ul>}
                    {plCandidates.length > plLimit
                        ? <button type="button" className="fz-more" onClick={() => setPlLimit(plLimit + PAGE)}>اعرض {PAGE} لاعب كمان</button>
                        : null}
                    <button type="button" className="fz-scout-link" onClick={() => setPlPos('')}>رجوع للمراكز</button>
                </>
                : null}
            {addMode === 'div2'
                ? <>
                    <input className="fz-search" type="text" value={xName} placeholder="اسم اللاعب"
                        aria-label="اسم اللاعب" onChange={(e) => setXName(e.target.value)} />
                    <p className="fz-scout-label">مركزه</p>
                    <div className="fz-scout-posgrid">
                        {POS_ORDER.map((v) => <button type="button" key={v} className="fz-scout-posbtn"
                            aria-pressed={xPos === v} onClick={() => setXPos(v)}>{POS_LABEL[v]}</button>)}
                    </div>
                    <input className="fz-search fz-scout-gap" type="number" inputMode="numeric" value={xAge} placeholder="سنه"
                        aria-label="سن اللاعب" onChange={(e) => setXAge(e.target.value)} />
                    <input className="fz-search fz-scout-gap" type="text" value={xClub} placeholder="ناديه في الدرجة التانية"
                        aria-label="ناديه في الدرجة التانية" onChange={(e) => setXClub(e.target.value)} />
                    <button type="button" className="fz-save fz-scout-next"
                        disabled={xName.trim() === '' || xPos === '' || xClub.trim() === ''}
                        onClick={() => {
                            addExtra({
                                name: xName.trim(), pos: xPos as Pos, club: xClub.trim(),
                                age: xAge.trim() ? Number(xAge) : undefined, league: 'div2',
                            });
                            setXName(''); setXPos(''); setXAge(''); setXClub('');
                        }}>
                        ضيف اللاعب
                    </button>
                </>
                : null}
        </div>
        : null;

    // ---------- one extra player ----------
    const extraMenuSheet = sheet === 'extraMenu' && extraMenuEntry
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <button type="button" className="fz-x fz-scout-sheet-back" onClick={() => setSheet('extras')} aria-label="رجوع">→</button>
                <span className="fz-sheet-title">{extraMenuEntry.name}</span>
                <button type="button" className="fz-x" onClick={() => setSheet('')} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-scout-flow-meta">
                {`${extraMenuEntry.club} · ${POS_LABEL[extraMenuEntry.pos]}`}
                {extraMenuEntry.age ? ` · ${extraMenuEntry.age} سنة` : ''}
                {extraMenuEntry.league === 'div2' ? ' · الدرجة التانية' : ' · الدوري الممتاز'}
            </p>
            <div className="fz-scout-slotacts">
                <button type="button" className="fz-scout-act" onClick={() => {
                    const free = firstFree(extraMenuEntry.pos);
                    if (free >= 0) {
                        placeIn('xi', free, extraMenuEntry.id);
                        setStatus(`${extraMenuEntry.name} بقى في التشكيل.`);
                        setSheet('');
                    } else {
                        setStatus(`مفيش مكان فاضي في ال${POS_LABEL[extraMenuEntry.pos]}، شيل واحد من التشكيل الأول.`);
                    }
                }}>
                    <span className="fz-scout-act-title">حطه في التشكيل</span>
                    <span className="fz-scout-act-sub">
                        {firstFree(extraMenuEntry.pos) >= 0 ? `أول خانة فاضية في ${POS_LABEL[extraMenuEntry.pos]}` : 'التشكيل مليان في مركزه'}
                    </span>
                </button>
                <button type="button" className="fz-scout-act" onClick={() => openNominate({
                    name: extraMenuEntry.name, from: extraMenuEntry.club, clubId: extraMenuEntry.clubId,
                    pos: extraMenuEntry.pos, typed: true,
                })}>
                    <span className="fz-scout-act-title">رشّحه</span>
                    <span className="fz-scout-act-sub">{isBigThree(extraMenuEntry.clubId, extraMenuEntry.club) ? 'احتراف خارجي بس' : 'الدوري الممتاز أو نادي'}</span>
                </button>
                <button type="button" className="fz-scout-act fz-scout-act-quiet" onClick={() => {
                    setExtras(extras.filter((x) => x.id !== extraMenuEntry.id));
                    setSheet('extras');
                    setStatus(`شلت ${extraMenuEntry.name}.`);
                }}>
                    <span className="fz-scout-act-title">شيله من لاعيبة إضافية</span>
                </button>
            </div>
            {statusEl}
        </div>
        : null;

    // ---------- لوحة ترشيح الدرجة الثانية ----------
    const div2Board = sheet === 'div2'
        ? <div className="fz-sheet fz-predict">
            <div className="fz-sheet-head">
                <button type="button" className="fz-x fz-scout-sheet-back"
                    onClick={() => { setSheet(''); setD2Pos(''); setD2Sel(''); }} aria-label="رجوع">→</button>
                <span className="fz-sheet-title">ترشيح لاعب من الدرجة الثانية</span>
                <button type="button" className="fz-x"
                    onClick={() => { setSheet(''); setD2Pos(''); setD2Sel(''); }} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-scout-quiet">دوس على أي قميص فاضي في الملعب، ورشّح لاعب من الدرجة التانية في مركزه. كل ترشيح بيتحسب نقطة في «الأكثر ترشيحًا من الدرجة الثانية»، واللاعب بيقعد في خانته على طول.</p>
            <div className="fz-scout-pitchwrap">
                <div className="fz-pitch fz-pitch-xv fz-scout-pitch">
                    <PitchChrome />
                    <div className="fz-lines">
                        {PITCH_ROWS.map((row) => <div className={row.pos === 'MF' ? 'fz-line-wrap fz-line-mid' : 'fz-line-wrap'} key={`d2-${row.pos}`}
                            style={row.pos === 'DF' ? { marginTop: -8, marginBottom: 8 } : undefined}>
                            {row.pos === 'MF'
                                ? <>
                                    <span className="fz-mark fz-mark-half" aria-hidden="true" />
                                    <span className="fz-mark fz-mark-circle" aria-hidden="true" />
                                </>
                                : null}
                            <div className="fz-line" style={{ paddingInline: ROW_PAD[row.pos] }}>
                                {row.idx.map((i) => {
                                    const r = d2Slots[i];
                                    if (!r) {
                                        return <EmptySlot key={`d2-e-${i}`} pos={row.pos} onOpen={() => {
                                            setD2Pos(row.pos); setD2Name(''); setD2Club(''); setD2To(''); setD2Abroad(''); setStatus('');
                                        }} />;
                                    }
                                    const pl = { id: r.key, name: shortName(r.name), pos: (r.pos || 'MF') as Pos, club: '', clubName: r.club, price: 0 } as Player;
                                    // زرار حذف ظاهر على الكارت نفسه: دوسة واحدة تشيل الترشيح.
                                    return <span className="fz-d2-slotwrap" key={`d2-f-${r.key}`}>
                                        <PlayerSlot player={pl} captain={false} vice={false} club plain
                                            onOpen={() => {
                                                setD2Sel(r.key); setD2Pos(''); setStatus('');
                                            }} />
                                        <button type="button" className="fz-d2-del"
                                            aria-label={`شيل ترشيح ${r.name}`}
                                            onClick={(e) => { e.stopPropagation(); removeDiv2(r.key); }}>✕</button>
                                    </span>;
                                })}
                            </div>
                        </div>)}
                    </div>
                </div>
            </div>
            {d2Sel !== ''
                ? (() => {
                    const sel = rankingDiv2.find((r) => r.key === d2Sel);
                    if (!sel) return null;
                    return <div className="fz-pblock">
                        <p className="fz-plabel">{sel.name}</p>
                        <p className="fz-scout-flow-meta">{`${sel.club} · ${POS_LABEL[sel.pos || 'MF']} · ${sel.count === 1 ? 'ترشيح واحد' : `${sel.count} ترشيحات`}`}</p>
                        <div className="fz-scout-slotacts">
                            <button type="button" className="fz-scout-act" onClick={() => {
                                setD2Sel(''); setD2Pos((sel.pos || 'MF') as Pos);
                                setD2Name(sel.name); setD2Club(sel.club); setD2To(''); setD2Abroad(''); setStatus('');
                            }}>
                                <span className="fz-scout-act-title">رشّحه لنادي تاني</span>
                                <span className="fz-scout-act-sub">نفس اللاعب، ترشيح جديد في نفس الخانة</span>
                            </button>
                            <button type="button" className="fz-scout-act fz-scout-act-quiet" onClick={() => removeDiv2(sel.key)}>
                                <span className="fz-scout-act-title">شيله من التشكيل</span>
                                <span className="fz-scout-act-sub">{sel.count === 1 ? 'بيشيل ترشيحه ونقطته' : `بيشيل ترشيحاته الـ${sel.count} ونقطهم`}</span>
                            </button>
                        </div>
                        {statusEl}
                    </div>;
                })()
                : null}
            {d2Pos !== ''
                ? <div className="fz-pblock">
                    <p className="fz-plabel">{`ترشيح في خانة ${POS_LABEL[d2Pos]}`}</p>
                    <input className="fz-search" type="text" value={d2Name} placeholder="اسم اللاعب"
                        aria-label="اسم اللاعب" onChange={(e) => setD2Name(e.target.value)} />
                    <p className="fz-scout-flow-meta">{`مركزه: ${POS_LABEL[d2Pos]} — حسب الخانة اللي دوست عليها`}</p>
                    <input className="fz-search fz-scout-gap" type="text" value={d2Club} placeholder="اسم ناديه في الدرجة التانية"
                        aria-label="اسم ناديه في الدرجة التانية" onChange={(e) => setD2Club(e.target.value)} />
                    <p className="fz-scout-label">ترشيحه لمين؟</p>
                    <div className="fz-scout-clubs">
                        {CLUBS.map((c) => <button type="button" key={c.id} className="fz-scout-club"
                            aria-pressed={d2To === c.name && d2Abroad.trim() === ''}
                            onClick={() => { setD2To(c.name); setD2Abroad(''); }}>
                            <Crest club={c} />
                            <span>{c.name}</span>
                        </button>)}
                    </div>
                    <input className="fz-search fz-scout-gap" type="text" value={d2Abroad}
                        placeholder="أو نادي احتراف بره مصر — اكتبه" aria-label="نادي الاحتراف بره مصر"
                        onChange={(e) => { setD2Abroad(e.target.value); if (e.target.value.trim() !== '') setD2To(''); }} />
                    <button type="button" className="fz-save fz-scout-next"
                        disabled={d2Name.trim() === '' || d2Club.trim() === '' || (d2To === '' && d2Abroad.trim() === '')}
                        onClick={saveDiv2}>احفظ الترشيح</button>
                    <button type="button" className="fz-scout-link" onClick={() => setD2Pos('')}>إلغاء</button>
                </div>
                : null}
            {statusEl}
        </div>
        : null;

    return <div className="fz-screen fz-scout">
        <div className="fz-screen-bar fz-scout-bar">
            <span className="fz-screen-title">اسكاوتنج</span>
            {view ? null : <div className="fz-scout-bar-actions">
                {mine
                    ? <button type="button" className="fz-scout-clubchip" onClick={() => setSheet('myclub')} aria-label={`آخر نادي: ${mine.name}. تغييره`}>
                        <span className="fz-scout-chip-label">آخر نادي</span>
                        <Crest club={mine} />
                        <span>{mine.name}</span>
                    </button>
                    : null}
            </div>}
        </div>

        {(() => {
            const openSheet = bdSheet || sqScreen || stepOne || abroadClubStep || stepTwo || stepThree || topScreen || topExtrasBoard || extrasBoard || extraNewSheet || extraMenuSheet || div2Board || rankSheet || playerSheet || nomsSheet || myClubSheet;
            if (openSheet) return openSheet;
            return <>
            <div className="fz-scout-pitchwrap">
                <div className="fz-pitch fz-pitch-xv">
                    <PitchChrome />
                    <div className="fz-lines">
                        {PITCH_ROWS.map((row) => <div className={row.pos === 'MF' ? 'fz-line-wrap fz-line-mid' : 'fz-line-wrap'} key={row.pos}
                            style={row.pos === 'DF' ? { marginTop: -8, marginBottom: 8 } : undefined}>
                            {row.pos === 'MF'
                                ? <>
                                    <span className="fz-mark fz-mark-half" aria-hidden="true" />
                                    <span className="fz-mark fz-mark-circle" aria-hidden="true" />
                                </>
                                : null}
                            <div className="fz-line" style={{ paddingInline: PITCH_PAD[row.pos] }}>
                                {row.idx.map((i) => {
                                    const entry = byIdAll.get(xi[i] || '') || null;
                                    return <ScoutSlot key={`xi-${i}`} entry={entry} pos={XI_POS[i]}
                                        onOpen={() => setSlot({ area: 'xi', index: i })} />;
                                })}
                                {(() => {
                                    // البديل الرابع بيقعد في صف الهجوم، والتالت في الوسط،
                                    // والتاني في الدفاع، والأول في الحراسة — زي «انتقالات» بالحرف.
                                    const bIdx = BENCH_ROW[row.pos];
                                    const bentry = byIdAll.get(benchIds[bIdx] || '') || null;
                                    return <ScoutSlot key={`bench-${bIdx}`} entry={bentry} pos={row.pos}
                                        onOpen={() => setSlot({ area: 'bench', index: bIdx })} />;
                                })()}
                            </div>
                        </div>)}
                    </div>
                </div>
                {slotView}
                <button type="button" className="fz-scout-extras-btn" onClick={() => setSheet('extras')}>
                    <span className="fz-scout-extras-ic" aria-hidden="true"><Kit empty /></span>
                    <span className="fz-scout-extras-body">
                        <span className="fz-scout-extras-title">لاعيبة إضافية</span>
                        <span className="fz-scout-extras-sub">
                            {extras.length === 0 ? 'ضيف لاعيبة من بره القايمة' : `${extras.length} لاعب`}
                        </span>
                    </span>
                    <span className="fz-scout-go" aria-hidden="true">‹</span>
                </button>
                <button type="button" className="fz-scout-extras-btn fz-scout-div2-btn"
                    onClick={() => { setSheet('div2'); setD2Pos(''); setD2Sel(''); setD2Name(''); setD2Club(''); setD2To(''); setD2Abroad(''); setStatus(''); }}>
                    <span className="fz-scout-extras-ic" aria-hidden="true"><Kit empty /></span>
                    <span className="fz-scout-extras-body">
                        <span className="fz-scout-extras-title">ترشيح لاعب من الدرجة الثانية</span>
                        <span className="fz-scout-extras-sub">
                            {rankingDiv2.length === 0 ? 'رشّح لاعب من الدرجة التانية في مركزه' : `${rankingDiv2.length} لاعب مترشح`}
                        </span>
                    </span>
                    <span className="fz-scout-go" aria-hidden="true">‹</span>
                </button>
            </div>
            <div className="fz-topcards">
                <button type="button" className="fz-topcard is-pl"
                    onClick={() => { setTopScope('pl'); setSheet('top'); }}>
                    <span className="fz-topcard-ic" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="8.6" r="5" />
                            <path d="M9 12.8 7.4 21 12 18.4 16.6 21 15 12.8" />
                        </svg>
                    </span>
                    <span className="fz-topcard-body">
                        <span className="fz-topcard-title">الأكثر ترشيحًا من الدوري الممتاز</span>
                        <span className="fz-topcard-sub">تشكيلة ١١ + ٤ بدلاء من ترشيحاتك في الدوري</span>
                    </span>
                    <span className="fz-topcard-count">{`${rankingPl.length}`}</span>
                    <span className="fz-topcard-go" aria-hidden="true">‹</span>
                </button>
                <button type="button" className="fz-topcard is-div2"
                    onClick={() => { setTopScope('div2'); setSheet('top'); }}>
                    <span className="fz-topcard-ic" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="8.6" r="5" />
                            <path d="M9 12.8 7.4 21 12 18.4 16.6 21 15 12.8" />
                            <path d="M18.5 3.5 21 6l-2.5 2.5" />
                        </svg>
                    </span>
                    <span className="fz-topcard-body">
                        <span className="fz-topcard-title">الأكثر ترشيحًا من الدرجة الثانية</span>
                        <span className="fz-topcard-sub">تشكيلة ١١ + ٤ بدلاء من ترشيحاتك في الدرجة التانية</span>
                    </span>
                    <span className="fz-topcard-count">{`${rankingDiv2.length}`}</span>
                    <span className="fz-topcard-go" aria-hidden="true">‹</span>
                </button>
                <button type="button" className="fz-topcard is-sq"
                    onClick={() => { setSqIds(readSquadIds()); setSheet('sq'); }}>
                    <span className="fz-topcard-ic" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 6.5h9M4 12h9M4 17.5h9" />
                            <path d="M17.5 5.2v4.6M15.9 7.5h3.2M17.5 14.6v4.6M15.9 16.9h3.2" />
                        </svg>
                    </span>
                    <span className="fz-topcard-body">
                        <span className="fz-topcard-title">عدد ترشيحات تشكيلك</span>
                        <span className="fz-topcard-sub">كل لاعب في تشكيلتك وعدد ترشيحاته لكل جهة</span>
                    </span>
                    <span className="fz-topcard-count">{`${sqCardCount}`}</span>
                    <span className="fz-topcard-go" aria-hidden="true">‹</span>
                </button>
            </div>
            {/* الأربع خيارات المرقّمة (١–٤) اتشالوا من العرض (طلب أمير ٢٧ ديسمبر).
                مسار ترشيح لاعب درجة تانية فضل شغال من «لاعيبة إضافية» → ضيف لاعب →
                إضافة لاعب في الدرجة التانية → «رشّحه». المنطق والداتا زي ما هم. */}
            {/* شاشتا «أكتر اللاعبين المرشحين» و«ترشيحاتك» اتشالوا من الشاشة (طلب أمير ٢٧ ديسمبر).
                الداتا والعدّادات والمنطق زي ما هم — الأكثر ترشيحًا بيعتمد عليهم. */}
            {statusEl}
            </>;
        })()}
        <DataStamp />
    </div>;
}
