import { useMemo, useState } from 'react';
import { CLUBS } from './data';
import { CLUB_CREST } from './crests';
import { CLUB_COLOR } from './clubColors';
import STATS from './stats.json';
import { CompareCard, CompareScreen } from './compare';

// League leaderboards. The numbers come from stats-egypt.json: a category that is
// missing from the file is left out entirely, never shown as zeros or placeholders.
type StatRow = { player: string; club: string; value: number };
type StatCategory = { id: string; title: string; unit?: string; rows: StatRow[] };

const DATA = STATS as { season?: string; updated?: string; categories?: StatCategory[] };

const GROUPS: { id: string; title: string; hint: string }[] = [
    { id: 'general', title: 'عام', hint: 'هداف الدوري، الأسيست، التمريرات المفتاحية، المراوغة، وضربات الجزاء.' },
    { id: 'defenders', title: 'مدافعين', hint: 'أهداف المدافعين، التشتيت، وقطع الكرات وبناء اللعب.' },
    { id: 'keepers', title: 'حراس', hint: 'التصدي للكرات ولضربات الجزاء.' },
];

const GROUP_OF: Record<string, string> = {
    goals: 'general',
    assists: 'general',
    key_passes: 'general',
    dribbles: 'general',
    shots_on_target: 'general',
    penalties: 'general',
    defender_goals: 'defenders',
    clearances: 'defenders',
    defender_interceptions: 'defenders',
    gk_saves: 'keepers',
    gk_penalty_saves: 'keepers',
};

// The order the user asked for, so the file's own order cannot shuffle it.
const ORDER: Record<string, number> = {
    goals: 1,
    assists: 2,
    key_passes: 3,
    dribbles: 4,
    shots_on_target: 5,
    penalties: 6,
    defender_goals: 1,
    clearances: 2,
    defender_interceptions: 3,
    gk_saves: 1,
    gk_penalty_saves: 2,
};

const SHOWN = 5;

function arNum(n: number) {
    try {
        return n.toLocaleString('ar-EG');
    } catch {
        return String(n);
    }
}

function arDigits(s: string) {
    return s.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

function arDate(iso?: string) {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
    } catch {
        return '';
    }
}

function clubOf(name: string) {
    return CLUBS.find((c) => c.name === name || c.id === name) || null;
}

function Crest({ club }: { club: string }) {
    const found = clubOf(club);
    const src = found ? CLUB_CREST[found.id] : '';
    if (src) return <img loading="lazy" decoding="async" className="fz-stat-crest" src={src} alt="" />;
    return <span className="fz-stat-dot" style={{ background: found ? CLUB_COLOR[found.id] || '#585254' : '#585254' }} />;
}

function CategoryCard({ cat }: { cat: StatCategory }) {
    const [open, setOpen] = useState(false);
    const rows = cat.rows || [];
    const shown = open ? rows : rows.slice(0, SHOWN);
    return <section className="fz-stat-card">
        <div className="fz-stat-card-head">
            <h3 className="fz-stat-title">{cat.title}</h3>
            {cat.unit ? <span className="fz-stat-unit">{cat.unit}</span> : null}
        </div>
        <ol className="fz-stat-list">
            {shown.map((row, i) => <li key={`${row.player}-${i}`} className="fz-stat-row">
                <span className="fz-stat-n">{arNum(i + 1)}</span>
                <span className="fz-stat-badge"><Crest club={row.club} /></span>
                <span className="fz-stat-body">
                    <span className="fz-stat-name">{row.player}</span>
                    <span className="fz-stat-club">{row.club}</span>
                </span>
                <span className="fz-stat-val">{arNum(row.value)}</span>
            </li>)}
        </ol>
        {rows.length > SHOWN
            ? <button type="button" className="fz-stat-more" onClick={() => setOpen(!open)}>
                {open ? 'أقل' : `شوف الكل (${arNum(rows.length)})`}
            </button>
            : null}
    </section>;
}

export function StatsScreen() {
    const [compare, setCompare] = useState(false);
    const cats = DATA.categories || [];
    const byGroup = useMemo(() => {
        const map: Record<string, StatCategory[]> = { general: [], defenders: [], keepers: [] };
        cats.forEach((c) => {
            const g = GROUP_OF[c.id] || 'general';
            if (map[g] && (c.rows || []).length > 0) map[g].push(c);
        });
        Object.values(map).forEach((list) => list.sort((a, b) => (ORDER[a.id] || 99) - (ORDER[b.id] || 99)));
        return map;
    }, [cats]);
    const total = byGroup.general.length + byGroup.defenders.length + byGroup.keepers.length;
    const updated = arDate(DATA.updated);

    if (compare) return <CompareScreen onBack={() => setCompare(false)} />;

    return <div className="fz-screen">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">الإحصائيات</span>
            {DATA.season ? <span className="fz-stat-season">{`موسم ${arDigits(DATA.season)}`}</span> : null}
        </div>
        {updated ? <p className="fz-stat-updated">{`آخر تحديث ${updated}`}</p> : null}
        <CompareCard onOpen={() => setCompare(true)} />
        {GROUPS.map((g) => <div key={g.id} className="fz-stat-group">
            <div className="fz-stat-group-head">
                <span className="fz-stat-group-title">{g.title}</span>
                <span className="fz-stat-group-line" aria-hidden="true" />
            </div>
            {byGroup[g.id].length > 0
                ? byGroup[g.id].map((c) => <CategoryCard key={c.id} cat={c} />)
                : <p className="fz-stat-quiet">{total === 0 ? 'الأرقام لسه ماجتش.' : g.hint}</p>}
        </div>)}
        {total === 0
            ? <p className="fz-stat-quiet">الترتيبات دي بتتحسب من أرقام الموسم، وأول ما توصل هتظهر هنا لوحدها.</p>
            : null}
    </div>;
}
