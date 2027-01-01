// ===== شاشة «المزيد» =====
// قايمة بنفس ترتيب تطبيق الدوري المصري (الفيديو اللي أمير بعته ٣١/١٢):
// هيدر البروفايل فوق، وتحته الصفوف بأيقونة على اليمين وشكل الكروت الداكن.
// قاعدة: مفيش زرار ميت — كل صف بيفتح شاشة حقيقية. اللي ليه داتا في التطبيق بيتوصل
// بيها، واللي مفيش له داتا بيفتح شاشة مكتوبة بتقول الحقيقة (مفيش حاجة هنا لسه)
// بدل ما نخترع أرقام أو محتوى.
import React, { useMemo, useRef, useState } from 'react';
import { CLUBS, DATA_DATE_AR, GAMEWEEKS, Player } from './data';
import { AdSlot } from './adslot';
import { CLUB_CREST } from './crests';
import { POS_LABEL } from './pitchkit';
import { PPos } from './pointcalc';
import { hasRoundFeed, roundPointsByPlayer } from './statsfeed';
import { arClock, arDay } from './gameweek';
import { SCORE_ROWS } from './scoring';
import { Profile } from './profile';
import { checkDoor, loadDoor, registerDoor, triesLeft } from './door';
import { Account } from './account';
import { PinInput } from './authgate';

// أسماء الأندية العربية بالمعرّف اللي في الجدول.
const CLUB_NAME_OF: Record<string, string> = {};
CLUBS.forEach((c) => { CLUB_NAME_OF[c.id] = c.name; });

// ── أيقونات الصفوف: خط واحد رفيع زي الفيديو، وكل واحدة بتقول معنى الصف ──
function Ico({ d, extra }: { d: string; extra?: string }) {
    return <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
        {extra ? <path d={extra} /> : null}
    </svg>;
}

export const ICO = {
    edit: <Ico d="M4 20h4L19.2 8.8a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4 16v4Z" extra="M14.5 6.5 17.5 9.5" />,
    key: <Ico d="M14.5 10.5a4 4 0 1 1-3.4 1.9L4 19.5V15h4.5v-3" extra="M17 8.5h.01" />,
    sound: <Ico d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" extra="M15.4 9.2c1.2 1.2 1.2 4.4 0 5.6M17.8 6.8c2.4 2.4 2.4 8 0 10.4" />,
    bell: <Ico d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5Z" extra="M10 18.5a2 2 0 0 0 4 0" />,
    league: <Ico d="M4 7.5h16M4 16.5h16M8.5 4 7 20M17 4l-1.5 16" />,
    trophy: <Ico d="M8 4h8v5a4 4 0 0 1-8 0V4Z" extra="M8 5.5H5.5V7a3 3 0 0 0 3 3M16 5.5h2.5V7a3 3 0 0 1-3 3M12 13v4M9 20h6" />,
    calendar: <Ico d="M4.5 6.5h15v13h-15z" extra="M4.5 10.5h15M8.5 4v4M15.5 4v4" />,
    podium: <Ico d="M4 20V12h4v8M10 20V7h4v13M16 20v-6h4v6" extra="M3 20h18" />,
    star: <Ico d="m12 4 2.5 5.2 5.5.8-4 3.9 1 5.6L12 16.8 6.9 19.5l1-5.6-4-3.9 5.5-.8L12 4Z" />,
    news: <Ico d="M4.5 6.5h11v13h-11z" extra="M15.5 10h4v7.5a2 2 0 0 1-4 0V10M7.5 10h5M7.5 13h5M7.5 16h3" />,
    video: <Ico d="M4.5 6.5h10v11h-10z" extra="m14.5 10.5 5-3v9l-5-3" />,
    compass: <Ico d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" extra="m15 9-2 4-4 2 2-4 4-2Z" />,
    doc: <Ico d="M6 4h8l4 4v12H6z" extra="M14 4v4h4M9 12h6M9 15.5h6" />,
    chat: <Ico d="M4.5 5.5h15v10h-9l-4 3.5v-3.5h-2z" extra="M8.5 10.5h7" />,
    thumb: <Ico d="M7 10.5v9H4v-9h3Z" extra="M7 10.5 11 4a2 2 0 0 1 2 2v3h4.5a2 2 0 0 1 2 2.3l-1 6a2 2 0 0 1-2 1.7H7" />,
    out: <Ico d="M14 5.5H6v13h8" extra="M11 12h9m-3.5-3.5L20 12l-3.5 3.5" />,
    trash: <Ico d="M5 7h14" extra="M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" />,
};

// ── هيدر البروفايل: الصورة والاسم، وتحته زرارين ──
export function MoreHead({ name, sub, photo, hasName, onEdit, onPassword }: {
    name: string; sub: string; photo?: string; hasName?: boolean; onEdit: () => void; onPassword: () => void;
}) {
    const initial = (name || '؟').trim().charAt(0);
    // مفيش اسم متسجّل: أيقونة شخص بدل حرف أول كلمة «حساب الجهاز».
    const face = hasName ? <span>{initial}</span> : <Ico d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" extra="M4.5 20.5a7.5 7.5 0 0 1 15 0" />;
    return <div className="fz-mm-head">
        <div className="fz-mm-who">
            <span className="fz-mm-ava" aria-hidden="true">
                {photo ? <img src={photo} alt="" /> : face}
            </span>
            <span className="fz-mm-id">
                <span className="fz-mm-name">{name}</span>
                <span className="fz-mm-sub">{sub}</span>
            </span>
        </div>
        <div className="fz-mm-headbtns">
            <button type="button" className="fz-mm-hbtn" onClick={onEdit}>تعديل</button>
            <button type="button" className="fz-mm-hbtn" onClick={onPassword}>تغيير كلمة المرور</button>
        </div>
    </div>;
}

export type MoreRowDef = {
    id: string;
    label: string;
    icon: React.ReactNode;
    onClick?: () => void;
    /** صف بسويتش: بيتفتح ويقفل على طول من غير ما يفتح شاشة. */
    toggle?: boolean;
    on?: boolean;
    disabled?: boolean;
    danger?: boolean;
};

function Switch({ on }: { on: boolean }) {
    return <span className={`fz-mm-switch${on ? ' is-on' : ''}`} aria-hidden="true"><span /></span>;
}

export function MoreList({ rows }: { rows: MoreRowDef[] }) {
    return <>
        <div className="fz-mm-list">
        {rows.map((r) => <button type="button" key={r.id}
            className={`fz-mm-row${r.danger ? ' is-danger' : ''}${r.toggle ? ' is-toggle' : ''}${r.disabled ? ' is-off' : ''}`}
            aria-pressed={r.toggle ? !!r.on : undefined}
            disabled={r.disabled}
            onClick={r.onClick}>
            <span className="fz-mm-ico" aria-hidden="true">{r.icon}</span>
            <span className="fz-mm-label">{r.label}</span>
            {r.toggle ? <Switch on={!!r.on} /> : <span className="fz-mm-chev" aria-hidden="true">‹</span>}
        </button>)}
        </div>
        <AdSlot place="more" />
    </>;
}

// ── شريط الشاشات الفرعية: عنوان وزرار رجوع ──
export function SubBar({ title, onBack }: { title: string; onBack: () => void }) {
    return <div className="fz-screen-bar">
        <span className="fz-screen-title">{title}</span>
        <button type="button" className="fz-cr-back" onClick={onBack}>رجوع</button>
    </div>;
}

function Info({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
    return <div className="fz-screen fz-mm">
        <SubBar title={title} onBack={onBack} />
        <div className="fz-mm-info">{children}</div>
    </div>;
}

function Note({ children }: { children: React.ReactNode }) {
    return <p className="fz-mm-note">{children}</p>;
}

// ── الجوائز ─────────────────────────────────────────────────────
export function PrizesScreen({ onBack }: { onBack: () => void }) {
    return <Info title="الجوائز" onBack={onBack}>
        <p className="fz-mm-empty">مفيش حاجة هنا لسه</p>
        <Note>مفيش جوائز معلنة في التطبيق دلوقتي — لا جوائز مالية ولا جوائز رعاة. عشان كده الشاشة دي فاضية، ومش هنكتب فيها جائزة مش موجودة.</Note>
        <Note>أول ما تبقى فيه جائزة، هتتكتب هنا بالتفصيل: الجائزة نفسها، شروط الفوز بيها، وميعاد إعلان الفايز.</Note>
    </Info>;
}

// ── آخر الأخبار ────────────────────────────────────────────────
export function NewsScreen({ onBack, onAbsences }: { onBack: () => void; onAbsences: () => void }) {
    return <Info title="آخر الأخبار" onBack={onBack}>
        <p className="fz-mm-empty">مفيش حاجة هنا لسه</p>
        <Note>التطبيق مابيعرضش أخبار لحد الآن، فمفيش أخبار مكتوبة هنا.</Note>
        <Note>الحاجة الوحيدة اللي جاية من الأخبار هي «غيابات الجولة»: الإصابات والإيقافات بتتأكد من مواقع الأخبار الرياضية قبل كل جولة.</Note>
        <button type="button" className="fz-mm-btn" onClick={onAbsences}>افتح غيابات الجولة</button>
    </Info>;
}

// ── آخر الفيديوهات ─────────────────────────────────────────────
export function VideosScreen({ onBack }: { onBack: () => void }) {
    return <Info title="آخر الفيديوهات" onBack={onBack}>
        <p className="fz-mm-empty">مفيش حاجة هنا لسه</p>
        <Note>مفيش فيديوهات في التطبيق دلوقتي — لا ملخصات ولا تحليل. لما يبقى فيه فيديو حقيقي هيتعرض هنا.</Note>
    </Info>;
}

// ── شرح توصيحي: قواعد التوقع والتصحيح، من نفس كود التطبيق ──────
export function HowPredictScreen({ onBack }: { onBack: () => void }) {
    return <Info title="شرح توصيحي" onBack={onBack}>
        <p className="fz-mm-lead">التوقع في التطبيق فيه خمس حاجات: النتيجة، الهدافين، أول هداف، رجل المباراة، والمعلق.</p>
        <h3 className="fz-mm-h">إزاي بيتصحح</h3>
        <ul className="fz-mm-ul">
            <li>النتيجة النهائية: لازم تكون مطابقة بالظبط.</li>
            <li>الهدافين: كل هداف اخترته لازم يكون سجل فعلاً في الماتش.</li>
            <li>أول هداف: أول جون في الماتش بيتقارن باللي اخترته.</li>
            <li>كل بند صح = نقطة واحدة، والمجموع بيظهر في تاب التنبيهات وفي شاشة التوقعات.</li>
            <li>رجل المباراة والمعلق مالهمش بيانات في المصدر، فبيظهروا «—» ومش داخلين في العدّ — «مش معروف» مش معناها «غلط».</li>
        </ul>
        <h3 className="fz-mm-h">إمتى بيقفل التوقع</h3>
        <ul className="fz-mm-ul">
            <li>المعلق بيقفل ٤٨ ساعة قبل ضربة البداية، عشان الاختيار يبقى قبل الإعلان.</li>
            <li>باقي التوقعات بتقفل ٥ دقايق قبل ضربة البداية.</li>
        </ul>
        <h3 className="fz-mm-h">الأرقام اللي في كارت التوقع</h3>
        <Note>نسبة احتمال تسجيل اللاعب تقدير محسوب من مركزه وقيمته السوقية وأهدافه المسجلة — مش حقيقة مؤكدة، وكارت التوقع بيقول ده بنفسه.</Note>
    </Info>;
}

// ── الشروط والجوائز ────────────────────────────────────────────
export function TermsScreen({ onBack }: { onBack: () => void }) {
    const ar = (n: number) => (n > 0 ? `+${n}` : String(n));
    return <Info title="الشروط والجوائز" onBack={onBack}>
        <h3 className="fz-mm-h">قواعد الفريق</h3>
        <ul className="fz-mm-ul">
            <li>الميزانية ١٠٠ مليون للفريق كله.</li>
            <li>الفريق ١٥ لاعب: ١١ أساسي على الملعب و٤ على الدكة.</li>
            <li>بحد أقصى ٣ لاعبين من نفس النادي.</li>
            <li>انتقال مجاني واحد كل جولة، والانتقال الزيادة بيتحسب في تاب نقاطي.</li>
            <li>اللاعب بيتحط في مركزه بس، والدكة بتاخد أي مركز.</li>
        </ul>
        <h3 className="fz-mm-h">نقاط اللاعب في الماتش</h3>
        <div className="fz-mm-score">
            <div className="fz-mm-score-head"><span>الحاجة</span><span>حارس</span><span>دفاع</span><span>وسط</span><span>هجوم</span></div>
            {SCORE_ROWS.map((r) => <div className="fz-mm-score-row" key={r.id}>
                <span>{r.label}</span>
                {[r.gk, r.df, r.mf, r.fw].map((v, i) => <span key={i} dir="ltr" className={v === null ? 'is-na' : ''}>{v === null ? '—' : ar(v)}</span>)}
            </div>)}
        </div>
        <Note>الخانة اللي مصدرها مش موجود بتتعرض «—» ومبتتحولش صفر — مفيش رقم ناقص بيتعرض كأنه كامل.</Note>
        <h3 className="fz-mm-h">الجوائز</h3>
        <Note>مفيش جوائز معلنة لسه. أي جائزة هتتعلن في شاشة «الجوائز» بشروطها وبتاريخها.</Note>
        <h3 className="fz-mm-h">البيانات</h3>
        <Note>{`اللاعبون والجداول والنتايج من مصدر حقيقي، وآخر تحديث ${DATA_DATE_AR || '—'}. الأسعار محسوبة من أرقام كل لاعب، مش تسعير رسمي.`}</Note>
    </Info>;
}

// ── الشكاوى والمقترحات ─────────────────────────────────────────
export function FeedbackScreen({ onBack }: { onBack: () => void }) {
    return <Info title="الشكاوى والمقترحات" onBack={onBack}>
        <p className="fz-mm-empty">مفيش حاجة هنا لسه</p>
        <Note>مفيش قناة موصولة تبعته منها شكوى أو اقتراح لحد الآن. الشاشة دي مش بتاخد منك حاجة ومش بتبعت أي رسالة في أي مكان.</Note>
        <Note>لما تتركّب قناة حقيقية (إيميل أو سيرفر بيستقبل الرسائل) هتظهر هنا خانة كتابة، والرسالة هتوصل فعلاً.</Note>
    </Info>;
}

// ── قيّم التطبيق ───────────────────────────────────────────────
const RATE_KEY = 'fantasy-arab.rating.v1';
export function RateScreen({ onBack }: { onBack: () => void }) {
    const [stars, setStars] = useState<number>(() => {
        try { return Number(window.localStorage.getItem(RATE_KEY) || 0) || 0; } catch (e) { return 0; }
    });
    const put = (n: number) => {
        setStars(n);
        try { window.localStorage.setItem(RATE_KEY, String(n)); } catch (e) { /* مقفول */ }
    };
    return <Info title="قيّم التطبيق" onBack={onBack}>
        <p className="fz-mm-lead">تقييمك من ٥ نجوم:</p>
        <div className="fz-mm-stars" role="group" aria-label="تقييم التطبيق">
            {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={`fz-mm-star${n <= stars ? ' is-on' : ''}`}
                aria-label={`${n} من ٥`} aria-pressed={n <= stars} onClick={() => put(n)}>★</button>)}
        </div>
        {stars > 0 ? <p className="fz-mm-ok">{`سجلت ${stars} من ٥ على الجهاز ده.`}</p> : null}
        <Note>التطبيق مش على جوجل بلاي لسه، فمفيش تقييم عام بيتكتب هناك. تقييمك بيتحفظ على الموبايل ده بس.</Note>
    </Info>;
}

// ── اللاعبون الأعلى نقاطًا: مجموع حقيقي من إحصائيات كل جولة ─────
export function TopPointsScreen({ players, positions, onBack }: {
    players: Player[]; positions: Record<string, PPos>; onBack: () => void;
}) {
    const data = useMemo(() => {
        const rounds = GAMEWEEKS.filter((g) => hasRoundFeed('egypt', g.round));
        const totals = new Map<string, { pts: number; n: number }>();
        for (const g of rounds) {
            const list = players.map((p) => ({ id: p.id, pos: positions[p.id] || ('UNK' as PPos) }));
            const finished = g.done >= g.total;
            const map = roundPointsByPlayer('egypt', g.round, list, finished);
            map.forEach((v, id) => {
                if (v.value === null) return;
                const cur = totals.get(id) || { pts: 0, n: 0 };
                totals.set(id, { pts: cur.pts + v.value, n: cur.n + 1 });
            });
        }
        const byId = new Map(players.map((p) => [p.id, p]));
        const rows = [...totals.entries()]
            .map(([id, t]) => ({ p: byId.get(id), pts: t.pts, n: t.n }))
            .filter((r): r is { p: Player; pts: number; n: number } => Boolean(r.p))
            .sort((a, b) => b.pts - a.pts || a.p.name.localeCompare(b.p.name))
            .slice(0, 25);
        return { rows, rounds: rounds.map((g) => g.round) };
    }, [players, positions]);
    const first = data.rounds[0];
    const last = data.rounds[data.rounds.length - 1];
    return <div className="fz-screen fz-mm">
        <SubBar title="اللاعبون الأعلى نقاطًا" onBack={onBack} />
        <div className="fz-mm-info">
            {data.rows.length === 0
                ? <p className="fz-mm-empty">مفيش حاجة هنا لسه — مفيش جولة وصلت إحصائياتها.</p>
                : <>
                    <div className="fz-mm-board">
                        <div className="fz-mm-board-head"><span>#</span><span>اللاعب</span><span>النقاط</span></div>
                        {data.rows.map((r, i) => <div className="fz-mm-board-row" key={r.p.id}>
                            <span className="fz-mm-board-rank">{i + 1}</span>
                            <span className="fz-mm-board-who">
                                {CLUB_CREST[r.p.club] ? <img src={CLUB_CREST[r.p.club]} alt="" loading="lazy" decoding="async" /> : null}
                                <span className="fz-mm-board-name">{r.p.name}</span>
                                <span className="fz-mm-board-meta">{`${POS_LABEL[r.p.pos]} · ${r.p.clubName}`}</span>
                            </span>
                            <span className="fz-mm-board-pts">{r.pts}</span>
                        </div>)}
                    </div>
                    <Note>{`المجموع من الجولة ${first} للجولة ${last} — الجولات اللي وصلتنا إحصائياتها. الجولات اللي قبل كده مفيش لها إحصائيات لاعبين، فمش داخلة في المجموع.`}</Note>
                    <Note>نفس طريقة حساب نقاط تاب «نقاطي»، واللاعب اللي مركزه مش معروف أو فيه خانة من غير مصدر مش بيتحسب.</Note>
                </>}
        </div>
    </div>;
}

// ── مواعيد المباريات: جدول الدوري الحقيقي ──────────────────────
export function FixturesScreen({ onBack }: { onBack: () => void }) {
    const clubName = (id: string) => (CLUB_NAME_OF[id] || id);
    const now = Date.now();
    const rounds = GAMEWEEKS.slice();
    const nextIdx = rounds.findIndex((g) => g.done < g.total);
    const order = nextIdx < 0
        ? rounds.slice().reverse()
        : [...rounds.slice(nextIdx), ...rounds.slice(0, nextIdx).reverse()];
    return <div className="fz-screen fz-mm">
        <SubBar title="مواعيد المباريات" onBack={onBack} />
        <div className="fz-mm-info">
            {order.length === 0 ? <p className="fz-mm-empty">مفيش مباريات في الجدول لسه.</p> : null}
            {order.map((g) => <div className="fz-mm-fx-round" key={g.round}>
                <div className="fz-mm-fx-head">
                    <span>{`الجولة ${g.round}`}</span>
                    <span className="fz-mm-fx-dates">{`${arDay(new Date(g.first).getTime())} — ${arDay(new Date(g.last).getTime())}`}</span>
                </div>
                {g.fixtures.map((f, i) => {
                    const t = new Date(f.kickoff).getTime();
                    const done = f.homeGoals !== null && f.awayGoals !== null;
                    // اليوم بيتكتب لما يتغير، عشان الجولة اللي على أكتر من يوم تبقى واضحة.
                    const d = new Date(t);
                    const day = Number.isNaN(t) ? '' : `${d.getDate()}/${d.getMonth() + 1}`;
                    const prev = i > 0 ? new Date(g.fixtures[i - 1].kickoff) : null;
                    const newDay = !prev || Number.isNaN(prev.getTime()) || prev.getDate() !== d.getDate() || prev.getMonth() !== d.getMonth();
                    return <div className={`fz-mm-fx-row${done ? ' is-done' : ''}`} key={f.id}>
                        <span className="fz-mm-fx-time">
                            <span>{Number.isNaN(t) ? '—' : arClock(t)}</span>
                            {newDay && day ? <span className="fz-mm-fx-day">{day}</span> : null}
                        </span>
                        <span className="fz-mm-fx-team is-home">
                            <span>{clubName(f.home)}</span>
                            {CLUB_CREST[f.home] ? <img src={CLUB_CREST[f.home]} alt="" loading="lazy" decoding="async" /> : null}
                        </span>
                        <span className="fz-mm-fx-score">{done ? `${f.homeGoals} - ${f.awayGoals}` : (t > now ? '—' : '—')}</span>
                        <span className="fz-mm-fx-team is-away">
                            {CLUB_CREST[f.away] ? <img src={CLUB_CREST[f.away]} alt="" loading="lazy" decoding="async" /> : null}
                            <span>{clubName(f.away)}</span>
                        </span>
                    </div>;
                })}
            </div>)}
            <Note>{`المواعيد من جدول الدوري الحقيقي، آخر تحديث ${DATA_DATE_AR || '—'}. النتيجة بتظهر بعد صافرة النهاية.`}</Note>
        </div>
    </div>;
}

// ── تعديل البروفايل: الاسم والصورة، بيتحفظوا على الجهاز ────────
function shrinkImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('مش قادر أقرا الصورة.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('الملف ده مش صورة مقروءة.'));
            img.onload = () => {
                try {
                    const S = 192;
                    const ratio = Math.min(S / img.width, S / img.height, 1);
                    const c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(img.width * ratio));
                    c.height = Math.max(1, Math.round(img.height * ratio));
                    const ctx = c.getContext('2d');
                    if (!ctx) { resolve(String(reader.result)); return; }
                    ctx.drawImage(img, 0, 0, c.width, c.height);
                    resolve(c.toDataURL('image/jpeg', 0.82));
                } catch (e) { resolve(String(reader.result)); }
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

export function EditProfileScreen({ profile, fallbackName, onSave, onBack }: {
    profile: Profile | null;
    fallbackName: string;
    onSave: (p: Profile) => void;
    onBack: () => void;
}) {
    const [name, setName] = useState(profile && profile.name ? profile.name : '');
    const [photo, setPhoto] = useState(profile && profile.photo ? profile.photo : '');
    const [err, setErr] = useState('');
    const fileRef = useRef<HTMLInputElement | null>(null);
    const pick = async (file: File | null | undefined) => {
        if (!file) return;
        setErr('');
        try { setPhoto(await shrinkImage(file)); }
        catch (e) { setErr((e as Error).message); }
    };
    const save = () => {
        const clean = name.trim().slice(0, 40);
        if (!clean && !photo) { setErr('اكتب اسم أو حط صورة الأول.'); return; }
        onSave({ name: clean, photo: photo || undefined, at: Date.now() });
    };
    return <div className="fz-screen fz-mm">
        <SubBar title="تعديل" onBack={onBack} />
        <div className="fz-mm-info">
            <div className="fz-mm-editava">
                <span className="fz-mm-ava is-big" aria-hidden="true">
                    {photo ? <img src={photo} alt="" /> : (name.trim()
                        ? <span>{name.trim().charAt(0)}</span>
                        : <Ico d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" extra="M4.5 20.5a7.5 7.5 0 0 1 15 0" />)}
                </span>
                <div className="fz-mm-editalic">
                    <button type="button" className="fz-mm-hbtn" onClick={() => fileRef.current?.click()}>
                        {photo ? 'غيّر الصورة' : 'حط صورة'}
                    </button>
                    {photo ? <button type="button" className="fz-mm-hbtn is-ghost" onClick={() => setPhoto('')}>شيل الصورة</button> : null}
                </div>
                <input ref={fileRef} type="file" accept="image/*" className="fz-mm-file"
                    onChange={(e) => { void pick(e.target.files && e.target.files[0]); e.target.value = ''; }} />
            </div>
            <label className="fz-mm-fieldlabel" htmlFor="fz-mm-name">الاسم</label>
            <input id="fz-mm-name" className="fz-mm-field" value={name} maxLength={40}
                placeholder="اكتب اسمك" onChange={(e) => { setName(e.target.value); setErr(''); }} />
            {err ? <p className="fz-mm-err">{err}</p> : null}
            <button type="button" className="fz-mm-btn" onClick={save}>حفظ</button>
            <Note>الاسم والصورة بيتحفظوا على الموبايل ده بس — مفيش حساب على سيرفر لسه، فمش بيظهروا على جهاز تاني.</Note>
        </div>
    </div>;
}

// ── تغيير كلمة المرور: نفس الرقم السري اللي بيفتح التطبيق ──────
export function ChangePinScreen({ onDone, onBack }: { onDone: (msg: string) => void; onBack: () => void }) {
    const [has] = useState(() => Boolean(loadDoor()));
    const [step, setStep] = useState<'current' | 'new' | 'confirm'>(has ? 'current' : 'new');
    const [pin, setPin] = useState('');
    const [next, setNext] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const title = step === 'current' ? 'اكتب رقمك الحالي' : step === 'new' ? 'الرقم الجديد' : 'أكّد الرقم الجديد';
    const sub = step === 'current' ? 'عشان نتأكد إنه انت.'
        : step === 'new' ? '٤ أرقام، وهيتسجّلوا على الجهاز ده.'
            : 'اكتب نفس الـ٤ أرقام تاني.';
    const submit = async (v: string) => {
        if (busy || v.length !== 4) return;
        setBusy(true); setErr('');
        try {
            if (step === 'current') {
                const r = await checkDoor(v);
                if (r === 'ok') { setPin(''); setStep('new'); return; }
                setPin('');
                if (r === 'locked') setErr('جرّبت ٥ مرات — استنى ٣٠ ثانية.');
                else if (r === 'other-device') setErr('الرقم ده متسجّل على جهاز تاني — مش بيتغيّر من هنا.');
                else if (r === 'not-set') setStep('new');
                else setErr(`الرقم مش صح. باقي ${triesLeft()} محاولات.`);
                return;
            }
            if (step === 'new') { setNext(v); setPin(''); setStep('confirm'); return; }
            if (v !== next) { setNext(''); setPin(''); setErr('الرقمين مش زي بعض. جرّب تاني.'); setStep('new'); return; }
            await registerDoor(v);
            onDone('الرقم اتغيّر. الرقم الجديد بيفتح من الجهاز ده بس.');
        } finally { setBusy(false); }
    };
    return <div className="fz-screen fz-mm">
        <SubBar title="تغيير كلمة المرور" onBack={onBack} />
        <div className="fz-mm-info">
            <p className="fz-mm-lead">{title}</p>
            <Note>{sub}</Note>
            <PinInput value={pin} onChange={(v) => { setPin(v); if (err) setErr(''); }} onComplete={(v) => { void submit(v); }} disabled={busy} />
            {err ? <p className="fz-mm-err">{err}</p> : null}
            <button type="button" className={pin.length === 4 && !busy ? 'fz-mm-btn' : 'fz-mm-btn is-off'}
                disabled={pin.length !== 4 || busy} onClick={() => { void submit(pin); }}>
                {step === 'confirm' ? 'احفظ الرقم' : 'كمّل'}
            </button>
            <Note>الرقم ده بيفتح جلسة الجهاز بس، مش بياخد أي صلاحية إدارية.</Note>
        </div>
    </div>;
}

// ── تسجيل خروج ─────────────────────────────────────────────────
export function LogoutScreen({ account, doorOn, onSignOut, onForgetPin, onBack }: {
    account: Account | null; doorOn: boolean; onSignOut: () => void; onForgetPin: () => void; onBack: () => void;
}) {
    return <div className="fz-screen fz-mm">
        <SubBar title="تسجيل خروج" onBack={onBack} />
        <div className="fz-mm-info">
            {account
                ? <>
                    <p className="fz-mm-lead">{`مسجّل باسم ${account.name || 'حساب'}.`}</p>
                    <Note>تسجيل الخروج بيمسح جلسة الحساب من الجهاز ده. فريقك وتوقعاتك اللي على الجهاز مش بتتمسح، والتطبيق بيفتح عادي بعدها.</Note>
                    <button type="button" className="fz-mm-btn" onClick={onSignOut}>تسجيل الخروج</button>
                </>
                : <>
                    <p className="fz-mm-lead">مفيش حساب مسجّل على الجهاز ده.</p>
                    <Note>الدخول بجوجل وفيسبوك لسه مش موصول، فالتطبيق بيفتح من غير حساب. عشان كده مفيش جلسة تتقفل.</Note>
                    <Note>اللي ينفع تعمله دلوقتي: تقفل جلسة الجهاز (الرقم بيتطلب تاني في الفتحة الجاية) أو تمسح الرقم من الجهاز خالص.</Note>
                    <button type="button" className="fz-mm-btn" onClick={onSignOut}>اقفل جلسة الجهاز</button>
                </>}
            {doorOn
                ? <button type="button" className="fz-mm-btn is-ghost" onClick={onForgetPin}>امسح الرقم السري من الجهاز</button>
                : <Note>مفيش رقم سري متسجّل على الجهاز أصلاً.</Note>}
        </div>
    </div>;
}

// ── حذف الحساب: تأكيد قبل التنفيذ ──────────────────────────────
export function DeleteAccountScreen({ onDelete, onBack }: { onDelete: () => void; onBack: () => void }) {
    const [confirm, setConfirm] = useState(false);
    return <div className="fz-screen fz-mm">
        <SubBar title="حذف الحساب" onBack={onBack} />
        <div className="fz-mm-info">
            <p className="fz-mm-lead">حذف الحساب بيمسح كل حاجة من الجهاز ده:</p>
            <ul className="fz-mm-ul">
                <li>الحساب والاسم والصورة.</li>
                <li>الرقم السري اللي بيفتح التطبيق.</li>
                <li>فريقك وتشكيلتك وتوقعاتك ونقاطك.</li>
            </ul>
            <Note>مفيش رجوع بعد التنفيذ، ومفيش نسخة على سيرفر ترجّع منها.</Note>
            {confirm
                ? <>
                    <p className="fz-mm-err">متأكد؟ ده هيمسح كل حاجة على الجهاز.</p>
                    <button type="button" className="fz-mm-btn is-danger" onClick={onDelete}>امسح كل حاجة</button>
                    <button type="button" className="fz-mm-btn is-ghost" onClick={() => setConfirm(false)}>رجوع</button>
                </>
                : <button type="button" className="fz-mm-btn is-danger" onClick={() => setConfirm(true)}>حذف الحساب</button>}
        </div>
    </div>;
}
