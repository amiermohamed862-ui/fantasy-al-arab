// شاشة المدربين في ملف لوحدها: بيانات المدربين (~48KB) كانت جو الباندل الرئيسي
// وبتتحمّل مع أول فتحة، وهي مش محتاجة غير لما يفتح التاب. دلوقتي بتتحمّل عند الطلب.
import React, { useState } from 'react';
import { DataStamp } from './stamp';
import { COACHES_DATA, PLACEHOLDER, Risk, CoachEntry } from './coachesData';
import { TabIcon } from './tabicon';

const RISK_LABEL: Record<Risk, string> = { high: 'قريب يسيّب النادي', medium: 'ممكن يسيّب النادي', low: 'احتمال ضعيف يسيّب', none: '' };

function careerList(c: CoachEntry['career']): string[] {
    if (Array.isArray(c)) return c;
    return String(c || '').split(/[،,\n]/).map((x) => x.trim()).filter(Boolean);
}

function CoachesScreen() {
    const data = COACHES_DATA;
    const [filter, setFilter] = useState<'all' | 'risk'>('all');
    const risky = data.coaches.filter((c) => c.leaving_risk !== 'none' && c.leaving_risk);
    const list = filter === 'risk' ? risky : data.coaches;
    return <div className="fz-screen fz-coaches">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">المدربين</span>
            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id="coaches" /></span>
        </div>
        {PLACEHOLDER ? <p className="fz-co-sample">بيانات تجريبية: البيانات الحقيقية لمدربين الدوري هتظهر هنا.</p> : null}
        <div className="fz-co-filter" role="group" aria-label="تصفية المدربين">
            <button type="button" className="fz-co-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
                {`كل المدربين (${data.coaches.length})`}
            </button>
            <button type="button" className="fz-co-chip" aria-pressed={filter === 'risk'} onClick={() => setFilter('risk')}>
                {`قريب يسيّب (${risky.length})`}
            </button>
        </div>
        <div className="fz-co-list">
            {list.map((c) => {
                const jobs = careerList(c.career);
                const risk = c.leaving_risk && c.leaving_risk !== 'none';
                return <article className={risk ? 'fz-co-card fz-co-risk' : 'fz-co-card'} key={c.club + c.coach}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{c.coach}</h3>
                            <span className="fz-co-club">{c.club}</span>
                        </div>
                        <div className="fz-co-meta">
                            <span>{c.nationality}</span>
                            <span>{`من ${c.since}`}</span>
                        </div>
                    </header>
                    <p className="fz-co-style">{c.style}</p>
                    {jobs.length
                        ? <p className="fz-co-career"><b>المسيرة: </b>{jobs.join(' · ')}</p>
                        : null}
                    {risk
                        ? <div className={`fz-co-flag fz-co-flag-${c.leaving_risk}`}>
                            <span className="fz-co-flag-title">{RISK_LABEL[c.leaving_risk]}</span>
                            {c.leaving_note ? <span className="fz-co-flag-note">{c.leaving_note}</span> : null}
                        </div>
                        : null}
                </article>;
            })}
            {list.length === 0 ? <p className="fz-empty-note">مفيش مدرب قريب يسيّب ناديه دلوقتي.</p> : null}
        </div>
        {filter === 'all' && data.available.length
            ? <section className="fz-co-avail">
                <h2 className="fz-co-avail-title">أسماء كبيرة من غير نادي</h2>
                {data.available.map((a) => <article className="fz-co-card" key={a.name}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{a.name}</h3>
                            {a.last_club ? <span className="fz-co-club">{`آخر نادي: ${a.last_club}`}</span> : null}
                        </div>
                        <div className="fz-co-meta"><span>{a.nationality}</span></div>
                    </header>
                    <p className="fz-co-style">{a.why_known}</p>
                </article>)}
            </section>
            : null}
        {filter === 'all'
            ? <section className="fz-co-avail">
                <h2 className="fz-co-avail-title">مين قريب من تدريب نادي</h2>
                <p className="fz-co-none">مفيش مدرب قريب دلوقتي من تدريب أي نادي، وكل الأندية الـ20 ليها مدير فني.</p>
                {data.linked.length ? <p className="fz-co-closed-head">كلام اتقال واتقفل:</p> : null}
                {data.linked.map((l) => <article className="fz-co-card fz-co-closed" key={l.coach + l.club}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{l.coach}</h3>
                            <span className="fz-co-club">{l.club}</span>
                        </div>
                        <div className="fz-co-meta"><span className="fz-co-closed-tag">اتقفلت</span></div>
                    </header>
                    <p className="fz-co-style">{l.note}</p>
                </article>)}
            </section>
            : null}
        <DataStamp />
    </div>;
}

export { CoachesScreen };
