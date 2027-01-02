// ===== ملف المدرب (تاب المدربين) =====
// بيتفتح بالدوس على اسم المدرب. الداتا من coachesProfiles.ts (٢٠ مدرب، موسم ٢٠٢٦/٢٠٢٧).
// قاعدة أمير: أي حقل فاضي في المصدر بيظهر «غير متوفر» — مفيش أي رقم أو معلومة من عندنا.
// الشاشة اللي ورا (خريطة الفئات) مابتتغيّرش: الملف ده طبقة فوقها وبتتقفل وبترجع زي ما كانت.
import React, { useEffect } from 'react';
import { profileFor } from './coachesProfiles';

const AR = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n: number | string) => String(n).replace(/\d/g, (d) => AR[Number(d)]);
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const NA = 'غير متوفر';

function arDate(iso: string | null): string | null {
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return iso;
    const d = Number(m[3]), mo = Number(m[2]) - 1, y = m[1];
    if (mo < 0 || mo > 11) return iso;
    return `${arNum(d)} ${MONTHS[mo]} ${arNum(y)}`;
}

function arSeason(s: string | null): string | null {
    if (!s) return null;
    return s.replace(/\d+/g, (x) => arNum(x));
}

function Line({ label, value }: { label: string; value: string | null }) {
    return <div className="fz-cp-line">
        <span className="fz-cp-label">{label}</span>
        <span className={value ? 'fz-cp-val' : 'fz-cp-val is-na'}>{value || NA}</span>
    </div>;
}

function RecordBlock({ title, r }: { title: string; r: { matches: number | null; wins: number | null; draws: number | null; losses: number | null } | null }) {
    const cells: { k: string; v: number | null }[] = [
        { k: 'لعب', v: r ? r.matches : null },
        { k: 'فوز', v: r ? r.wins : null },
        { k: 'تعادل', v: r ? r.draws : null },
        { k: 'خسارة', v: r ? r.losses : null },
    ];
    return <div className="fz-cp-card">
        <p className="fz-cp-h">{title}</p>
        <div className="fz-cp-stats">
            {cells.map((c) => <div className="fz-cp-stat" key={c.k}>
                <span className={c.v === null ? 'fz-cp-stat-n is-na' : 'fz-cp-stat-n'}>{c.v === null ? '—' : arNum(c.v)}</span>
                <span className="fz-cp-stat-k">{c.k}</span>
            </div>)}
        </div>
    </div>;
}

export function CoachProfile({ coach, onClose, fallback }: { coach: string; onClose: () => void; fallback?: import('./coachesProfiles').CoachProfile | null }) {
    const p = profileFor(coach) || fallback || null;
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, []);
    if (!p) return null;
    const stops = p.previous || [];
    // سطر الميتا: بنعرض اللي موجود بس — تكرار «غير متوفر» ٣ مرات ورا بعض مش شكل
    const metaBits = [
        p.nationality || null,
        p.age === null ? null : `${arNum(p.age)} سنة`,
        p.season ? `موسم ${arSeason(p.season)}` : null,
    ].filter(Boolean) as string[];
    return <div className="fz-cp" role="dialog" aria-modal="true" aria-label="ملف المدرب" dir="rtl" lang="ar">
        <div className="fz-cp-bar">
            <button type="button" className="fz-cp-back" onClick={onClose} aria-label="رجوع">‹</button>
            <span className="fz-cp-title">ملف المدرب</span>
            <button type="button" className="fz-cp-x" onClick={onClose} aria-label="اقفل">✕</button>
        </div>

        <div className="fz-cp-scroll">
            <div className="fz-cp-hero">
                <span className="fz-cp-ava" aria-hidden="true">{p.coach.trim().charAt(0)}</span>
                <h1 className="fz-cp-name">{p.coach}</h1>
                <span className="fz-cp-club">{p.club}</span>
                {metaBits.length
                    ? <div className="fz-cp-meta">
                        {metaBits.map((b, i) => <span key={i}>{b}</span>)}
                    </div>
                    : null}
            </div>

            <div className="fz-cp-card">
                <Line label="النادي الحالي" value={p.club} />
                <Line label="تاريخ التعيين" value={arDate(p.appointed)} />
                <Line label="العقد لحد" value={arDate(p.contract_until)} />
                <Line label="الرسم المفضل" value={p.formation} />
            </div>

            <RecordBlock title={p.season ? `سجل الموسم ${arSeason(p.season)} — الدوري` : 'سجل الموسم — الدوري'} r={p.seasonLeague} />
            <RecordBlock title="سجل الموسم — كل المسابقات" r={p.seasonTotal} />

            <div className="fz-cp-card">
                <Line label="إجمالي مباريات المسيرة" value={p.careerMatches === null ? null : arNum(p.careerMatches)} />
                <Line label="فوز في المسيرة" value={p.careerWins === null ? null : arNum(p.careerWins)} />
                <Line label="تعادل في المسيرة" value={p.careerDraws === null ? null : arNum(p.careerDraws)} />
                <Line label="خسارة في المسيرة" value={p.careerLosses === null ? null : arNum(p.careerLosses)} />
                {p.recordNote ? <p className="fz-cp-note">{p.recordNote}</p> : null}
            </div>

            <div className="fz-cp-card">
                <p className="fz-cp-h">أسلوب اللعب</p>
                {p.style
                    ? <>
                        <p className="fz-cp-style">{p.style.text}</p>
                        <p className="fz-cp-src">
                            {p.style.quote ? p.style.quote : 'المصدر مش منشور'}
                            {p.style.date ? ` · ${arDate(p.style.date)}` : ''}
                        </p>
                    </>
                    : <p className="fz-cp-na">{NA}</p>}
            </div>

            <div className="fz-cp-card">
                <p className="fz-cp-h">الألقاب</p>
                {p.trophies.length
                    ? <div className="fz-cp-chips">{p.trophies.map((t, i) => <span className="fz-cp-chip" key={i}>
                        {t.count === null ? t.title : `${t.title} ×${arNum(t.count)}`}
                    </span>)}</div>
                    : <p className="fz-cp-na">{NA}</p>}
            </div>

            <div className="fz-cp-card">
                <p className="fz-cp-h">{`محطات سابقة (${arNum(stops.length)})`}</p>
                {stops.length
                    ? <div className="fz-cp-stops">
                        {stops.map((s, i) => {
                            const yrs = s.from_season || s.to_season
                                ? `${arSeason(s.from_season) || '؟'} – ${arSeason(s.to_season) || '؟'}`
                                : (arDate(s.from_date) || '؟') + ' – ' + (arDate(s.to_date) || '؟');
                            return <div className="fz-cp-stop" key={i}>
                                <div className="fz-cp-stop-top">
                                    <span className="fz-cp-stop-club">{s.club}</span>
                                    <span className="fz-cp-stop-yrs">{yrs}</span>
                                </div>
                                <div className="fz-cp-stop-meta">
                                    <span>{s.role || NA}</span>
                                    <span>{s.matches === null ? `مباريات: ${NA}` : `${arNum(s.matches)} ماتش`}</span>
                                    <span>{s.ppm === null ? `نقطة/ماتش: ${NA}` : `${arNum(s.ppm)} نقطة/ماتش`}</span>
                                </div>
                            </div>;
                        })}
                    </div>
                    : <p className="fz-cp-na">{NA}</p>}
            </div>

            {p.notes ? <div className="fz-cp-card"><p className="fz-cp-h">ملاحظات</p><p className="fz-cp-note">{p.notes}</p></div> : null}

            <p className="fz-cp-foot">الأرقام من ملفات المدربين (ترانسفير ماركت + مصادر عربية). اللي مش منشور في المصدر مكتوب «غير متوفر».</p>
        </div>
    </div>;
}
