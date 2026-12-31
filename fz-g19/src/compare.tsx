// ===== مقارنة لاعب بلاعب (تاب الإحصائيات) =====
// كل رقم هنا حقيقي: الأهداف والأسيست والدقايق والكروت والتصديات من إحصائيات
// الماتشات (statsfeed)، والنقاط من نفس حساب تاب «نقاطي»، والسعر والمركز والنادي
// من بيانات اللاعبين. اللي مالوش مصدر بيتكتب «—» — مفيش رقم متألّف.
import React, { useMemo, useState } from 'react';
import { PLAYERS, Player } from './data';
import { CLUB_CREST } from './crests';
import { CLUB_COLOR } from './clubColors';
import { GAMEWEEKS } from './data';
import { hasRoundFeed, roundFeed, roundPointsByPlayer } from './statsfeed';
import { PPos } from './pointcalc';
import PHOTO_KEY_LIST from './photoKeys.json';

const PHOTO_KEYS = new Set<string>(PHOTO_KEY_LIST as string[]);
function photoFor(p: { id: string; pid?: string }): string {
    const keys = [p.id, p.id.replace(/^p/, ''), p.pid || '', p.pid ? `p${p.pid}` : ''];
    for (const k of keys) {
        if (k && PHOTO_KEYS.has(k)) return `photos/${k}.webp${typeof window === 'undefined' ? '' : window.location.search}`;
    }
    return '';
}

type Totals = { min: number; g: number; a: number; y: number; r: number; ps: number; gc: number; matches: number; pts: number; ptsRounds: number };
const EMPTY: Totals = { min: 0, g: 0, a: 0, y: 0, r: 0, ps: 0, gc: 0, matches: 0, pts: 0, ptsRounds: 0 };

let CACHE: Map<string, Totals> | null = null;
function totals(): Map<string, Totals> {
    if (CACHE) return CACHE;
    const out = new Map<string, Totals>();
    const get = (id: string) => {
        let t = out.get(id);
        if (!t) { t = { ...EMPTY }; out.set(id, t); }
        return t;
    };
    const pos = new Map<string, PPos>(PLAYERS.map((p) => [p.id, p.posUnknown ? 'UNK' : (p.pos as PPos)]));
    const list = PLAYERS.map((p) => ({ id: p.id, pos: pos.get(p.id) as PPos }));
    for (const g of GAMEWEEKS) {
        if (!hasRoundFeed('egypt', g.round)) continue;
        const feed = roundFeed('egypt', g.round);
        for (const s of feed.stats) {
            const t = get(s.playerId);
            const st = s.stats;
            t.matches += 1;
            if (typeof st.minutes === 'number') t.min += st.minutes;
            if (typeof st.goals === 'number') t.g += st.goals;
            if (typeof st.penaltyGoals === 'number') t.g += st.penaltyGoals;
            if (typeof st.assists === 'number') t.a += st.assists;
            if (typeof st.yellow === 'number') t.y += st.yellow;
            if (typeof st.red === 'number') t.r += st.red;
            if (typeof st.penaltiesSaved === 'number') t.ps += st.penaltiesSaved;
            if (typeof st.goalsConceded === 'number') t.gc += st.goalsConceded;
        }
        const rp = roundPointsByPlayer('egypt', g.round, list, g.done >= g.total);
        rp.forEach((v, id) => {
            if (v.value === null) return;
            const t = get(id);
            t.pts += v.value;
            t.ptsRounds += 1;
        });
    }
    CACHE = out;
    return out;
}

const POS_AR: Record<string, string> = { GK: 'حارس', DF: 'دفاع', MF: 'وسط', FW: 'هجوم' };
const AR = (n: number | null | undefined) => (typeof n === 'number' ? String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : '—');
const money = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

type Metric = { id: string; label: string; a: number | null; b: number | null; unit?: string; onlyGK?: boolean; lowerBetter?: boolean };

function metricsFor(a: Player, b: Player): Metric[] {
    const T = totals();
    const ta = T.get(a.id) || EMPTY;
    const tb = T.get(b.id) || EMPTY;
    const has = (t: Totals) => t.matches > 0;
    const ptsA = ta.ptsRounds > 0 ? ta.pts : null;
    const ptsB = tb.ptsRounds > 0 ? tb.pts : null;
    const rows: Metric[] = [
        { id: 'pts', label: 'النقاط', a: ptsA, b: ptsB },
        { id: 'price', label: 'السعر', a: a.price, b: b.price, unit: 'م' },
        { id: 'goals', label: 'أهداف', a: has(ta) ? ta.g : null, b: has(tb) ? tb.g : null },
        { id: 'assists', label: 'أسيست', a: has(ta) ? ta.a : null, b: has(tb) ? tb.a : null },
        { id: 'minutes', label: 'دقايق', a: has(ta) ? ta.min : null, b: has(tb) ? tb.min : null },
        { id: 'matches', label: 'ماتشات', a: has(ta) ? ta.matches : null, b: has(tb) ? tb.matches : null },
        { id: 'yellow', label: 'كروت صفراء', a: has(ta) ? ta.y : null, b: has(tb) ? tb.y : null, lowerBetter: true },
        { id: 'red', label: 'كروت حمراء', a: has(ta) ? ta.r : null, b: has(tb) ? tb.r : null, lowerBetter: true },
    ];
    if (a.pos === 'GK' || b.pos === 'GK') {
        rows.push({ id: 'ps', label: 'تصدي جزاء', a: has(ta) ? ta.ps : null, b: has(tb) ? tb.ps : null });
        rows.push({ id: 'gc', label: 'أهداف استقبلها', a: has(ta) ? ta.gc : null, b: has(tb) ? tb.gc : null, lowerBetter: true });
    }
    // صف مفيش فيه رقم لأي لاعب مش بيتعرض — مفيش حاجة نقارنها.
    return rows.filter((r) => r.a !== null || r.b !== null);
}

function Crest({ club }: { club: string }) {
    const src = CLUB_CREST[club];
    if (src) return <img className="fz-cmp-crest" src={src} alt="" loading="lazy" decoding="async" />;
    return <span className="fz-cmp-crest is-dot" style={{ background: CLUB_COLOR[club] || '#585254' }} />;
}

function Face({ p, side }: { p: Player; side: 'a' | 'b' }) {
    const src = photoFor(p);
    return <span className={`fz-cmp-face is-${side}`}>
        {src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <span>{(p.name || '؟').trim().charAt(0)}</span>}
    </span>;
}

function PlayerPick({ p, side, onPick }: { p: Player | null; side: 'a' | 'b'; onPick: () => void }) {
    return <button type="button" className={`fz-cmp-pick is-${side}`} onClick={onPick}>
        {p ? <Face p={p} side={side} /> : <span className={`fz-cmp-face is-${side} is-empty`}>+</span>}
        {p ? <>
            <span className="fz-cmp-name">{p.name}</span>
            <span className="fz-cmp-sub"><Crest club={p.club} />{p.clubName}</span>
            <span className="fz-cmp-pos">{`${POS_AR[p.pos] || '—'} · ${money(p.price)}م`}</span>
        </> : <span className="fz-cmp-empty">اختار لاعب</span>}
    </button>;
}

function Picker({ title, onPick, onClose, disabled }: { title: string; onPick: (p: Player) => void; onClose: () => void; disabled?: string }) {
    const [q, setQ] = useState('');
    const list = useMemo(() => {
        const term = q.trim();
        const base = PLAYERS.filter((p) => p.id !== disabled);
        if (!term) return base.slice(0, 60);
        return base.filter((p) => `${p.name} ${p.clubName} ${p.nameEn || ''}`.toLowerCase().indexOf(term.toLowerCase()) >= 0).slice(0, 60);
    }, [q, disabled]);
    return <div className="fz-cmp-veil" role="dialog" aria-modal="true" aria-label={title}>
        <div className="fz-cmp-sheet">
            <div className="fz-cmp-sheet-head">
                <span>{title}</span>
                <button type="button" className="fz-cmp-x" onClick={onClose} aria-label="إغلاق">✕</button>
            </div>
            <input className="fz-cmp-input" value={q} placeholder="اكتب اسم اللاعب أو النادي…" onChange={(e) => setQ(e.target.value)} />
            <div className="fz-cmp-list">
                {list.length === 0 ? <p className="fz-cmp-none">مفيش لاعب بالاسم ده.</p> : null}
                {list.map((p) => <button type="button" key={p.id} className="fz-cmp-row" onClick={() => onPick(p)}>
                    <span className="fz-cmp-row-face">{photoFor(p) ? <img src={photoFor(p)} alt="" loading="lazy" /> : p.name.charAt(0)}</span>
                    <span className="fz-cmp-row-txt">
                        <span className="fz-cmp-row-name">{p.name}</span>
                        <span className="fz-cmp-row-club">{`${p.clubName} · ${POS_AR[p.pos] || '—'}`}</span>
                    </span>
                    <span className="fz-cmp-row-price">{`${money(p.price)}م`}</span>
                </button>)}
            </div>
        </div>
    </div>;
}

export function CompareScreen({ onBack }: { onBack: () => void }) {
    const [a, setA] = useState<Player | null>(null);
    const [b, setB] = useState<Player | null>(null);
    const [picking, setPicking] = useState<'' | 'a' | 'b'>('');
    const rows = a && b ? metricsFor(a, b) : [];
    const T = a && b ? totals() : null;
    const noStats = a && b && T
        ? [a, b].filter((p) => ((T as Map<string, Totals>).get(p.id) || EMPTY).matches === 0).map((p) => p.name)
        : [];

    return <div className="fz-screen fz-cmp">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">مقارنة لاعبين</span>
            <button type="button" className="fz-cr-back" onClick={onBack}>رجوع</button>
        </div>
        <div className="fz-cmp-stage">
            <PlayerPick p={a} side="a" onPick={() => setPicking('a')} />
            <span className="fz-cmp-vs" aria-hidden="true">VS</span>
            <PlayerPick p={b} side="b" onPick={() => setPicking('b')} />
        </div>
        {a && b
            ? <div className="fz-cmp-rows">
                {rows.map((m) => {
                    const av = m.a;
                    const bv = m.b;
                    const known = av !== null || bv !== null;
                    const max = Math.max(av ?? 0, bv ?? 0) || 1;
                    const aWin = known && av !== null && bv !== null && (m.lowerBetter ? av < bv : av > bv);
                    const bWin = known && av !== null && bv !== null && (m.lowerBetter ? bv < av : bv > av);
                    // المقاييس السلبية (كروت، أهداف استقبلها): الأقل أحسن، والتمييز بيتلوّن تحذيري مش ليموني.
                    const neg = Boolean(m.lowerBetter);
                    return <div className={`fz-cmp-rowm${neg ? ' is-neg' : ''}`} key={m.id}>
                        <div className="fz-cmp-rowm-top">
                            <span className={`fz-cmp-v is-a${aWin ? ' is-win' : ''}${aWin && neg ? ' is-neg-win' : ''}`}>{av === null ? '—' : `${AR(av)}${m.unit || ''}`}</span>
                            <span className="fz-cmp-lbl">{m.label}{neg ? <span className="fz-cmp-neg"> · الأقل أحسن</span> : null}</span>
                            <span className={`fz-cmp-v is-b${bWin ? ' is-win' : ''}${bWin && neg ? ' is-neg-win' : ''}`}>{bv === null ? '—' : `${AR(bv)}${m.unit || ''}`}</span>
                        </div>
                        {max > 0 ? <div className="fz-cmp-bar" aria-hidden="true">
                            <span className="fz-cmp-bar-a" style={{ width: `${((av ?? 0) / max) * 100}%` }} />
                            <span className="fz-cmp-bar-b" style={{ width: `${((bv ?? 0) / max) * 100}%` }} />
                        </div> : null}
                    </div>;
                })}
                {noStats.length
                    ? <p className="fz-cmp-warn">{`${noStats.join(' و ')} ملهمش إحصائيات ماتشات في الداتا، فمكان الأرقام «—».`}</p>
                    : null}
                <p className="fz-cmp-note">الأرقام من إحصائيات الماتشات الموسم ده، والنقاط بنفس حساب «نقاطي». «—» معناها مفيش مصدر للرقم ده.</p>
            </div>
            : <p className="fz-cmp-hint">اختار لاعبين من الكروت اللي فوق، والمقارنة هتظهر هنا.</p>}
        {picking
            ? <Picker title={picking === 'a' ? 'اختار اللاعب الأول' : 'اختار اللاعب التاني'}
                disabled={picking === 'a' ? b?.id : a?.id}
                onClose={() => setPicking('')}
                onPick={(p) => { if (picking === 'a') setA(p); else setB(p); setPicking(''); }} />
            : null}
    </div>;
}

// كارت الدخول للمقارنة اللي بيتحط فوق تاب الإحصائيات (الإضافة فوق الموجود، مفيش حاجة اتشالت).
export function CompareCard({ onOpen }: { onOpen: () => void }) {
    return <button type="button" className="fz-cmp-card" onClick={onOpen}>
        <span className="fz-cmp-card-faces" aria-hidden="true">
            <span className="fz-cmp-card-dot is-a" /><span className="fz-cmp-card-dot is-b" />
        </span>
        <span className="fz-cmp-card-txt">
            <span className="fz-cmp-card-title">قارن لاعب بلاعب</span>
            <span className="fz-cmp-card-sub">اختار لاعبين وشوف كل رقم جنب بعض</span>
        </span>
        <span className="fz-cmp-card-go" aria-hidden="true">‹</span>
    </button>;
}
