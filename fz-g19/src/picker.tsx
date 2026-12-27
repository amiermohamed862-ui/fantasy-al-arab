import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CLUB_RANK, Player, Pos, CLUBS } from './data';
import { CLUB_COLOR } from './clubColors';
import { ClubCrest, Kit, POS_LABEL, ShirtMark, millions, posText } from './pitchkit';

// اختيار اللاعب: a bottom sheet built like a real scouting table — a coloured position bar,
// a clear column head, one row per player, and a search/filter panel that opens on top.
// The player sheet markup: one structure, one look.

export type PickerSort = 'table' | 'priceAsc' | 'priceDesc' | 'name';

type Props = {
    pos: Pos | 'all';
    target: 'xi' | 'bench';
    players: Player[];
    inSquad: (id: string) => boolean;
    onAdd: (p: Player) => void | string | null;
    onScout: (p: Player) => void;
    onClose: () => void;
    onPosChange: (pos: Pos | 'all') => void;
    query: string;
    onQuery: (q: string) => void;
    limit?: number;
    onMore?: () => void;
    points?: Map<string, { value: number | null; reason: string }>;
    pointsRound?: number;
    // غيابات الجولة: بيرجّع سبب الغياب (إصابة/طرد/إيقاف) لو اللاعب مش هيلعب.
    outOf?: (id: string) => string | undefined;
};

const POS_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];

// القايمة بتترسم على دفعات أثناء التمرير، مش مرة واحدة: ٣٦ صف أول مرة
// وبعدهم ٣٦ كل ما تقرب من آخر القايمة — كل اللاعيبة موجودين، مفيش حد مقصوص.
const STEP = 36;

export function PickerSheet(p: Props) {
    const [pos, setPos] = useState<Pos | 'all'>(p.pos);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [sort, setSort] = useState<PickerSort>('table');
    const [team, setTeam] = useState<string>('all');
    const [draftQuery, setDraftQuery] = useState(p.query);
    const [visible, setVisible] = useState(STEP);

    const clubOf = useMemo(() => {
        const m = new Map<string, string>();
        CLUBS.forEach((c) => m.set(c.id, c.name));
        return m;
    }, []);

    // نقاط اللاعب في الجولة (نفس اللي بتعرضه الخانة)، أو null لو مش متاحة.
    const ptsOf = (x: Player) => {
        const v = p.points ? p.points.get(x.id) : undefined;
        return v && typeof v.value === 'number' ? v.value : null;
    };

    const rows = useMemo(() => {
        const q = p.query.trim().toLowerCase();
        const list = p.players
            // اللي مركزه لسه مش مؤكد مايظهرش في البيكر خالص (قرار مراجعة المراكز).
            .filter((x) => x.posSelectable !== false)
            .filter((x) => (pos === 'all' ? true : x.pos === pos))
            .filter((x) => (team === 'all' ? true : x.club === team))
            .filter((x) => (q === '' ? true : x.name.toLowerCase().indexOf(q) >= 0 || x.clubName.toLowerCase().indexOf(q) >= 0));
        if (sort !== 'table') {
            return list.sort((a, b) => sort === 'name'
                ? a.name.localeCompare(b.name, 'ar')
                : sort === 'priceDesc' ? (b.price - a.price || a.name.localeCompare(b.name, 'ar'))
                : (a.price - b.price || a.name.localeCompare(b.name, 'ar')));
        }
        // ترتيب الجدول: كل لاعيبة النادي وراء بعض، والأندية بترتيب جدول الدوري
        // (المتصدر الأول)، وجوه النادي الأعلى نقاط أولًا. النادي اللي لسه مالهوش
        // نقاط بينزل آخر القايمة، وبرضه بترتيب الجدول بينه وبين اللي زيه.
        const clubHasPoints = new Map<string, boolean>();
        list.forEach((x) => { if (ptsOf(x) !== null) clubHasPoints.set(x.club, true); });
        const rank = (club: string) => (CLUB_RANK[club] === undefined ? 999 : CLUB_RANK[club]);
        return list.sort((a, b) => {
            const ha = clubHasPoints.get(a.club) ? 0 : 1;
            const hb = clubHasPoints.get(b.club) ? 0 : 1;
            if (ha !== hb) return ha - hb;
            const ra = rank(a.club);
            const rb = rank(b.club);
            if (ra !== rb) return ra - rb;
            const pa = ptsOf(a);
            const pb = ptsOf(b);
            if (pa !== pb) return (pb === null ? -1 : pb) - (pa === null ? -1 : pa);
            return a.name.localeCompare(b.name, 'ar');
        });
    }, [p.players, p.points, pos, p.query, team, sort]);

    // كل اللاعيبة بتترسم بالتدريج أثناء التمرير، مفيش سقف على عددهم.
    const shown = rows.slice(0, visible);

    useEffect(() => { setVisible(STEP); }, [pos, team, sort, p.query]);

    // تحميل تدريجي عند التمرير: مستمع تمرير هادي (طلب واحد لكل إطار) بدل مراقب تقاطع
    // كان بيعيد الرسم في نص الدوسة على الصف فتضيع الضغطة على الموبايل.
    useEffect(() => {
        if (visible >= rows.length) return;
        let busy = false;
        const onScroll = () => {
            if (busy) return;
            busy = true;
            requestAnimationFrame(() => {
                busy = false;
                const doc = document.documentElement;
                const near = window.innerHeight + window.scrollY >= doc.scrollHeight - 420;
                if (near) setVisible((v) => Math.min(v + STEP, rows.length));
            });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, [visible, rows.length]);
    const posName = pos === 'all' ? 'كل المراكز' : POS_LABEL[pos];
    const bench = p.target === 'bench';

    // Grouped by position so the list reads as four squads, not one long list.
    const groups = useMemo(() => {
        const order = pos === 'all' ? POS_ORDER : [pos as Pos];
        return order.map((pos) => ({
            pos,
            list: shown.filter((x) => x.pos === pos),
            total: rows.filter((x) => x.pos === pos).length,
        })).filter((g) => g.list.length > 0);
    }, [shown, rows, pos]);

    const downRef = useRef<{ id: string; x: number; y: number } | null>(null);
    const firedRef = useRef(0);
    const [note, setNote] = useState<string | null>(null);
    const [lastTap, setLastTap] = useState('');
    // سطر تشخيص مؤقت: نسخة البيلد + التخزين + وقت آخر دوسة. بيتشال بعد ما الباج يتأكد منه.
    const buildTag = (() => {
        try {
            const el = Array.from(document.querySelectorAll('script[src]')).find((s) => (s.getAttribute('src') || '').indexOf('/main.') >= 0);
            const src = el ? el.getAttribute('src') || '' : '';
            const seg = (src.split('/').pop() || '').replace('.js', '');
            return seg && seg.length < 40 ? seg : '—';
        } catch (e) { return '—'; }
    })();
    const storageTag = (() => {
        try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return 'جاهز'; } catch (e) { return 'ممنوع'; }
    })();
    const activate = (x: Player) => {
        const now = Date.now();
        if (now - firedRef.current < 700) return;   // pointerup وبعده click لنفس الدوسة
        firedRef.current = now;
        setLastTap(x.name);
        const msg = p.onAdd(x);
        setNote(typeof msg === 'string' && msg ? msg : null);
    };

    const row = (x: Player, i: number) => {
        const club = CLUB_COLOR[x.club] || '#585254';
        const added = p.inSquad(x.id);
        const pt = p.points ? p.points.get(x.id) : undefined;
        const out = p.outOf ? p.outOf(x.id) : undefined;
        // الاختيار بيحصل على pointerup كمان مش على click بس: على الموبايل الكليك ممكن يتلغى
        // (تمرير بسيط أو إعادة رسم)، فالصف كان بيبان كأنه مش بيستجيب. الحركة أكتر من ١٠ بكسل
        // معناها إنه بيمرّر مش بيدوس. والـclick اللي بعدها مابيكررش الاختيار.
        return <li key={x.id}>
            <button type="button" className={added ? 'fz-pk-row is-added' : out ? 'fz-pk-row is-out' : 'fz-pk-row'} data-pid={x.id}
                style={{ '--club': club } as React.CSSProperties}
                disabled={added}
                onPointerDown={(e) => { downRef.current = { id: x.id, x: e.clientX, y: e.clientY }; }}
                onPointerUp={(e) => {
                    const d = downRef.current;
                    downRef.current = null;
                    if (!d || d.id !== x.id) return;
                    if (Math.abs(e.clientX - d.x) > 10 || Math.abs(e.clientY - d.y) > 10) return;
                    activate(x);
                }}
                onPointerCancel={() => { downRef.current = null; }}
                onClick={() => activate(x)}
                aria-label={added ? `${x.name} — في فريقك` : `أضف ${x.name} للفريق`}>
                <span className="fz-pk-rank">{i + 1}</span>
                <span className="fz-pk-kit">
                    <Kit club={x.club} />
                    <ShirtMark club={x.club} num={x.num} small />
                </span>
                <span className="fz-pk-name">
                    <span className="fz-pk-pname">{x.name}</span>
                    <span className="fz-pk-pmeta">{posText(x.pos, x.posUnknown)}</span>
                    {out ? <span className="fz-pk-out">{`مش هيلعب · ${out}`}</span> : null}
                </span>
                <span className="fz-pk-club"><ClubCrest club={x.club} small /></span>
                <span className="fz-pk-stats">
                    <span className="fz-pk-price">{millions(x.price)}</span>
                    <span className={pt && pt.value !== null ? 'fz-pk-points is-num' : 'fz-pk-points'}
                        title={pt ? (pt.value !== null ? `نقاطه في الجولة ${p.pointsRound ?? ''}` : pt.reason) : 'مفيش إحصائيات للجولة دي لسه'}>
                        <span className="fz-pk-pval">{pt && pt.value !== null ? pt.value : '—'}</span>
                        <span className="fz-pk-plabel">نقاط</span>
                    </span>
                </span>
                <span className="fz-pk-tick" aria-hidden="true">✓</span>
            </button>
        </li>;
    };

    let counter = 0;
    return <div className={bench ? 'fz-sheet fz-pk is-bench' : 'fz-sheet fz-pk'}>
        <div className="fz-pk-bar">
            <button type="button" className="fz-pk-filter" aria-pressed={filtersOpen}
                onClick={() => { setDraftQuery(p.query); setFiltersOpen((v) => !v); }}
                aria-label="فلتر وترتيب">
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                    <path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0" />
                    <circle cx="16" cy="7" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="17" r="2" />
                </svg>
            </button>
            <span className="fz-pk-bar-pos">{posName}</span>
            <span className="fz-pk-bar-count">{`${rows.length}`}</span>
            <button type="button" className="fz-pk-close" onClick={p.onClose} aria-label="إغلاق">✕</button>
        </div>

        <div className="fz-pk-chips" role="group" aria-label="المركز">
            {(['all', ...POS_ORDER] as (Pos | 'all')[]).map((v) => <button type="button" key={v}
                className="fz-pk-chip" aria-pressed={pos === v} onClick={() => { setPos(v); p.onPosChange(v); }}>
                {v === 'all' ? 'الكل' : POS_LABEL[v]}
            </button>)}
        </div>

        {filtersOpen
            ? <div className="fz-pk-filters">
                <span className="fz-pk-filters-title">بحث</span>
                <div className="fz-pk-frow fz-pk-frow-sort">
                    <span className="fz-pk-flabel">ترتيب حسب</span>
                    <button type="button" className="fz-pk-fbtn" aria-pressed={sort === 'table'} onClick={() => setSort('table')}>ترتيب الجدول</button>
                    <button type="button" className="fz-pk-fbtn" aria-pressed={sort === 'priceAsc'} onClick={() => setSort('priceAsc')}>الأرخص أولاً</button>
                    <button type="button" className="fz-pk-fbtn" aria-pressed={sort === 'priceDesc'} onClick={() => setSort('priceDesc')}>الأغلى أولاً</button>
                    <button type="button" className="fz-pk-fbtn" aria-pressed={sort === 'name'} onClick={() => setSort('name')}>الاسم أ→ي</button>
                </div>
                <div className="fz-pk-frow fz-pk-frow-team">
                    <span className="fz-pk-flabel">الفريق</span>
                    <select className="fz-pk-select" value={team} onChange={(e) => setTeam(e.target.value)} aria-label="الفريق">
                        <option value="all">كل الفرق</option>
                        {CLUBS.slice().sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((c) =>
                            <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </div>
                <input className="fz-pk-search" type="text" value={draftQuery} placeholder="بحث باسم اللاعب"
                    aria-label="بحث باسم اللاعب" onChange={(e) => setDraftQuery(e.target.value)} />
                <button type="button" className="fz-pk-go" onClick={() => { p.onQuery(draftQuery); setFiltersOpen(false); }}>بحث</button>
            </div>
            : null}

        <div className="fz-pk-head" aria-hidden="true">
            <span className="fz-pk-head-rank">#</span>
            <span className="fz-pk-head-name">إسم اللاعب</span>
            <span className="fz-pk-head-club" title="الفريق">النادي</span>
            <span className="fz-pk-head-price">السعر</span>
            <span className="fz-pk-head-points">النقاط</span>
            <span className="fz-pk-head-kit">القميص</span>
        </div>

        {(() => {
            const hasAny = Boolean(p.points && p.points.size > 0);
            if (!hasAny) return <p className="fz-pk-note">
                {`${rows.length} لاعب${pos === 'all' ? '' : ' في المركز'}. مفيش إحصائيات ماتشات للجولة ${p.pointsRound ?? ''} لسه، فمكان النقاط «—».`}
            </p>;
            const withPts = p.points ? shown.filter((x) => { const v = p.points!.get(x.id); return v && v.value !== null; }).length : 0;
            const dash = p.points ? shown.filter((x) => { const v = p.points!.get(x.id); return !v || v.value === null; }) : [];
            const noPos = dash.filter((x) => { const v = p.points!.get(x.id); return v && v.reason === 'مركزه مش معروف'; }).length;
            const noMatch = dash.filter((x) => { const v = p.points!.get(x.id); return v && v.reason.indexOf('ما خلصش') >= 0; }).length;
            const noPlay = dash.filter((x) => { const v = p.points!.get(x.id); return v && v.reason === 'ملعبش في الجولة'; }).length;
            const other = dash.length - noPos - noMatch - noPlay;
            const parts: string[] = [];
            if (noPos > 0) parts.push(`${noPos} مركزه مش معروف`);
            if (noMatch > 0) parts.push(`${noMatch} ماتشه في الجولة لسه ما خلصش`);
            if (noPlay > 0) parts.push(`${noPlay} ملعبش في الجولة (صفر)`);
            if (other > 0) parts.push(`${other} فيه خانة في إحصائياته لسه من غير مصدر`);
            return <p className="fz-pk-note">
                {`${rows.length} لاعب${pos === 'all' ? '' : ' في المركز'}.`}
                {p.points ? ` النقاط دي نقاط الجولة ${p.pointsRound ?? ''} من إحصائيات الماتشات (${withPts} لاعب ليه رقم).` : ''}
                {parts.length > 0 ? ` «—» عند ${parts.join('، و')}.` : ''}
            </p>;
        })()}

        {note
            ? <p className="fz-pk-note is-warn" role="status">{note}</p>
            : null}

        <p className="fz-pk-diag" aria-hidden="true">{`نسخة ${buildTag} · التخزين: ${storageTag} · آخر دوسة: ${lastTap || '—'}`}</p>

        {shown.length === 0
            ? <p className="fz-pk-empty">مفيش لاعب مطابق. جرّب اسم تاني أو غيّر الفريق.</p>
            : <div className="fz-pk-list">
                {groups.map((g) => <div className="fz-pk-group" key={g.pos}>
                    {pos === 'all' ? <div className="fz-pk-group-head">
                        <span className="fz-pk-group-name">{POS_LABEL[g.pos]}</span>
                        <span className="fz-pk-group-line" />
                        <span className="fz-pk-group-count">{`${g.total}`}</span>
                    </div> : null}
                    <ul className="fz-pk-rows">{g.list.map((x) => row(x, counter++))}</ul>
                </div>)}
            </div>}

        {visible < rows.length
            ? <button type="button" className="fz-pk-more" onClick={() => setVisible((v) => Math.min(v + STEP, rows.length))}>{`اعرض الباقي (${rows.length - visible} فاضلين)`}</button>
            : null}

    </div>;
}
