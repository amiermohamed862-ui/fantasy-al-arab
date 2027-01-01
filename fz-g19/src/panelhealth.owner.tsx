// مؤشر الفحص في هيدر اللوحة (نسخة المالك بس): بيقرا /health من سيرفر ابداع.
// الملف ده مش بيتحط في باندل الفانز خالص — بداله panelhealth.fan.tsx الفاضي.
import React, { useEffect, useState } from 'react';
import { getHealth } from './checkapi';

export function HealthPill() {
    const [ok, setOk] = useState<boolean | null>(null);
    useEffect(() => {
        let live = true;
        getHealth().then((h) => { if (live) setOk(Boolean(h.ok && h.data && h.data.ok)); });
        return () => { live = false; };
    }, []);
    const cls = ok === null ? 'is-wait' : ok ? 'is-on' : 'is-off';
    const txt = ok === null ? 'بنفحص…' : ok ? 'الفحص شغّال' : 'الفحص واقف';
    return <span className={`fz-pa-pill ${cls}`}><span className="fz-pa-dot" />{txt}</span>;
}
