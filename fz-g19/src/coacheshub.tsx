// ===== تاب المدربين: خريطة تنقّل بالفئات (اختيار أمير ٣١ ديسمبر — تصميم ١٠) =====
// أربع بلاطات كبيرة بأرقام، وكل بلاطة بتفتح فئتها. الداتا كلها من coachesData.ts
// (٢٠ مدرب في أندية، ٩ من غير نادي، ٢ أسماء اتكلمت عنها أندية).
// اللي مش معروف بيتكتب «—»: مفيش نسبة احتمال رحيل منشورة في أي مصدر، فمفيش نسبة هنا.
// لو زادت بلاطة خامسة أو سادسة، بتتحط في TILES وخلاص: الشبكة بتاخد ٢ في الصف،
// والبلاطة الأخيرة لو عددهم فردي بتاخد عرض الصف كله (مش بتكسر الشكل).
import React, { useState } from 'react';
import { DataStamp } from './stamp';
import { COACHES_DATA, CoachEntry, Risk } from './coachesData';
import { TabIcon } from './tabicon';
import { CLUBS } from './data';
import { CLUB_CREST } from './crests';
import { CoachProfile } from './coachprofile';
import { liteProfile, profileFor } from './coachesProfiles';

const D = COACHES_DATA;
const RISK_AR: Record<Risk, string> = { high: 'احتمال قوي', medium: 'احتمال متوسط', low: 'احتمال ضعيف', none: 'مستقر' };
const RISKY = D.coaches.filter((c) => c.leaving_risk !== 'none');
const SAFE = D.coaches.filter((c) => c.leaving_risk === 'none');

const ALIAS: Record<string, string> = { 'الشرقية إنبي': 'إنبي', 'منتخب السويس بتروجت': 'بتروجت' };
const CLUB_BY_NAME = new Map(CLUBS.map((c) => [c.name, c]));
function crestOf(club: string): string | undefined {
    const c = CLUB_BY_NAME.get(ALIAS[club] || club);
    return c ? CLUB_CREST[c.id] : undefined;
}

type Tile = { id: string; title: string; sub: string; n: number; tone: 'warn' | 'lime' | 'cyan' | 'ink' };

// البلاطات: زوّد هنا أي فئة جديدة (٥ و٦) وبتظهر لوحدها.
const TILES: Tile[] = [
    { id: 'risk', title: 'قريب يسيّب؟', sub: 'كلام رحيل من المصادر', n: RISKY.length, tone: 'warn' },
    { id: 'free', title: 'من غير نادي', sub: 'أسماء جاهزة للتدريب', n: D.available.length, tone: 'lime' },
    { id: 'linked', title: 'مرشحين لأندية', sub: 'كلام اتقفل', n: D.linked.length, tone: 'cyan' },
    { id: 'all', title: 'كل المدربين', sub: 'ملف كل مدرب', n: D.coaches.length, tone: 'ink' },
];

const TITLES: Record<string, string> = {
    risk: 'قريب يسيّب؟', free: 'من غير نادي', linked: 'مرشحين لأندية', all: 'كل المدربين',
};

function Crest({ club }: { club: string }) {
    const src = crestOf(club);
    if (src) return <img className="fz-ch-crest" src={src} alt="" loading="lazy" decoding="async" />;
    return <span className="fz-ch-crest is-dot" aria-hidden="true" />;
}

function CoachRow({ c, onOpen }: { c: CoachEntry; onOpen?: (name: string, lite: import('./coachesProfiles').CoachProfile) => void }) {
    const risk = c.leaving_risk !== 'none';
    // الاسم نفسه بقى زرار بيفتح ملف المدرب — نفس الشكل بالحرف، من غير أي تغيير في الصف.
    const has = true; // كل اسم بيفتح ملف — الكامل لو موجود، والمختصر لو مش موجود
    return <article className="fz-ch-row">
        <div className="fz-ch-row-top">
            <Crest club={c.club} />
            {has && onOpen
                ? <button type="button" className="fz-ch-row-name fz-ch-open"
                    onClick={() => onOpen(c.coach, liteProfile({ coach: c.coach, club: c.club, nationality: c.nationality, note: c.leaving_note || c.style }))}>{c.coach}</button>
                : <span className="fz-ch-row-name">{c.coach}</span>}
            <span className={`fz-ch-tag${risk ? ' is-warn' : ''}`}>{RISK_AR[c.leaving_risk]}</span>
        </div>
        <span className="fz-ch-row-club">{`${c.club} · ${c.nationality} · من ${c.since}`}</span>
        <p className="fz-ch-row-note">{c.leaving_note || c.style}</p>
    </article>;
}

export function CoachesHub() {
    const [open, setOpen] = useState<string | null>(null);
    // ملف المدرب: طبقة فوق الشاشة، بتتقفل وبترجع لنفس مكانها في الفئة.
    const [prof, setProf] = useState<{ name: string; lite?: import('./coachesProfiles').CoachProfile } | null>(null);

    const body = open === 'risk'
        ? (RISKY.length
            ? RISKY.map((c) => <CoachRow key={c.club} c={c} onOpen={(nm, lite) => setProf({ name: nm, lite })} />)
            : <p className="fz-ch-empty">مفيش كلام رحيل على أي مدرب دلوقتي.</p>)
        : open === 'free'
            ? (D.available.length
                ? D.available.map((a) => <article className="fz-ch-row" key={a.name}>
                    <div className="fz-ch-row-top">
                        <span className="fz-ch-ava" aria-hidden="true">{a.name.trim().charAt(0)}</span>
                        <button type="button" className="fz-ch-row-name fz-ch-open"
                            onClick={() => setProf({ name: a.name, lite: liteProfile({ coach: a.name, club: a.last_club, nationality: a.nationality, note: a.why_known }) })}>{a.name}</button>
                        <span className="fz-ch-tag">{a.nationality}</span>
                    </div>
                    <span className="fz-ch-row-club">{a.last_club || 'آخر نادي: —'}</span>
                    <p className="fz-ch-row-note">{a.why_known}</p>
                </article>)
                : <p className="fz-ch-empty">مفيش مدرب من غير نادي في الداتا.</p>)
            : open === 'linked'
                ? (D.linked.length
                    ? D.linked.map((l) => <article className="fz-ch-row" key={l.coach + l.club}>
                        <div className="fz-ch-row-top">
                            <Crest club={l.club} />
                            <button type="button" className="fz-ch-row-name fz-ch-open"
                                onClick={() => setProf({ name: l.coach, lite: liteProfile({ coach: l.coach, club: l.club, note: l.note }) })}>{l.coach}</button>
                            <span className="fz-ch-tag is-off">اتقفلت</span>
                        </div>
                        <span className="fz-ch-row-club">{l.club}</span>
                        <p className="fz-ch-row-note">{l.note}</p>
                    </article>)
                    : <p className="fz-ch-empty">مفيش أسماء مرتبطة بأندية دلوقتي.</p>)
                : open === 'all'
                    ? D.coaches.map((c) => <CoachRow key={c.club} c={c} onOpen={(nm, lite) => setProf({ name: nm, lite })} />)
                    : null;

    return <div className="fz-screen fz-ch">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">{open ? TITLES[open] : 'المدربين'}</span>
            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id="coaches" /></span>
        </div>
        {open
            ? <>
                <button type="button" className="fz-ch-back" onClick={() => setOpen(null)}>‹ كل الفئات</button>
                <div className="fz-ch-list">{body}</div>
                {open === 'risk'
                    ? <p className="fz-ch-note">كل الحالات اللي عندنا احتمالها «ضعيف» في المصدر، ومفيش نسبة رقمية منشورة، فمفيش رقم بنكتبه.</p>
                    : null}
            </>
            : <>
                <div className="fz-ch-hub">
                    {TILES.map((t) => <button type="button" key={t.id} className={`fz-ch-tile is-${t.tone}`}
                        onClick={() => setOpen(t.id)}>
                        <span className="fz-ch-tile-n">{t.n}</span>
                        <span className="fz-ch-tile-t">{t.title}</span>
                        <span className="fz-ch-tile-s">{t.sub}</span>
                    </button>)}
                </div>
                <p className="fz-ch-hint">دوس على أي فئة تشوف المدربين اللي جواها.</p>
            </>}
        <DataStamp />
        {prof ? <CoachProfile coach={prof.name} fallback={prof.lite} onClose={() => setProf(null)} /> : null}
    </div>;
}
