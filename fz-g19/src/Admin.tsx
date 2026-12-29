// ===== لوحة التحكم جوه التطبيق =====
// بتتفتح من ضغطة طويلة على علامة التطبيق في شريط الشاشة (أو من اللوحة نفسها بعد كده).
// أول مرة بتطلب باسورد بيتحدد هنا ويتحفظ على الجهاز، وبعدها بتطلبه كل مرة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CLUBS } from './data';
import {
    addDesign, adminSync, alertsState, checkAdminPass, clearAdminPass, clubLabel, deleteDesign,
    designsList, originalOf, passSet, playerOverrides, playersAll, rejectReview, reviewsList,
    acceptReview, saveAlerts, savePlayerOverrides, saveTexts, setAdminPass, squareImage,
    TEXT_DEFS, textsAll, type Design, type PlayerEdit, type Review,
} from './adminstore';
import { notificationPermission, askNotificationPermission } from './notify';

type Sec = 'review' | 'designs' | 'players' | 'texts' | 'alerts';

function arNum(n: number) {
    return String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

export function AdminGate({ onClose }: { onClose: () => void }) {
    const [unlocked, setUnlocked] = useState(false);
    const [hasPass, setHasPass] = useState(() => passSet());
    const [p1, setP1] = useState('');
    const [p2, setP2] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, []);

    if (unlocked) return <AdminPanel onClose={onClose} />;

    const submit = async () => {
        setErr('');
        if (busy) return;
        if (!hasPass) {
            if (p1.trim().length < 4) { setErr('الباسورد لازم ٤ حروف أو أرقام على الأقل.'); return; }
            if (p1 !== p2) { setErr('الباسوردين مش زي بعض.'); return; }
            setBusy(true);
            const ok = await setAdminPass(p1.trim());
            setBusy(false);
            if (!ok) { setErr('التخزين مقفول في المتصفح ده، فالباسورد مش هيتحفظ.'); return; }
            setP1(''); setP2('');
            setHasPass(true);
            setUnlocked(true);
            return;
        }
        setBusy(true);
        const ok = await checkAdminPass(p1);
        setBusy(false);
        if (!ok) { setErr('الباسورد غلط.'); return; }
        setP1('');
        setUnlocked(true);
    };

    return <div className="fz-adm-wrap" role="dialog" aria-modal="true" aria-label="لوحة التحكم">
        <div className="fz-adm-gate">
            <div className="fz-adm-top">
                <span className="fz-adm-title">لوحة التحكم</span>
                <button type="button" className="fz-adm-x" onClick={onClose} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-adm-lead">{hasPass
                ? 'ادخل باسورد اللوحة عشان تفتح التعديل.'
                : 'أول مرة: حدّد باسورد للوحة. بيتحفظ على الجهاز ده بس، ومحدش يقدر يفتح اللوحة من غيره.'}</p>
            <label className="fz-adm-field">
                <span>{hasPass ? 'الباسورد' : 'باسورد جديد'}</span>
                <input type="password" inputMode="text" autoComplete="off" value={p1}
                    onChange={(e) => setP1(e.target.value)} />
            </label>
            {hasPass ? null : <label className="fz-adm-field">
                <span>تأكيد الباسورد</span>
                <input type="password" autoComplete="off" value={p2} onChange={(e) => setP2(e.target.value)} />
            </label>}
            {err ? <p className="fz-adm-err">{err}</p> : null}
            <button type="button" className="fz-adm-primary" onClick={() => { void submit(); }} disabled={busy}>
                {busy ? '...' : hasPass ? 'دخول' : 'حفظ الباسورد وابدأ'}
            </button>
            {hasPass ? <button type="button" className="fz-adm-link" onClick={() => {
                if (window.confirm('تمسح باسورد اللوحة وتحدد واحد جديد؟')) { clearAdminPass(); setHasPass(false); setP1(''); setP2(''); setErr(''); }
            }}>نسيت الباسورد — امسحه وحدد واحد جديد</button> : null}
            <p className="fz-adm-note">اللوحة دي على الجهاز ده بس. مفيش سيرفر، فالتعديلات مش بتوصل لموبايل تاني.</p>
        </div>
    </div>;
}

function AdminPanel({ onClose }: { onClose: () => void }) {
    const [sec, setSec] = useState<Sec>('review');
    const [rev, setRev] = useState<Review[]>(() => reviewsList());
    const [des, setDes] = useState<Design[]>(() => designsList());
    const [msg, setMsg] = useState('');
    const flash = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(''), 2200); };

    const counts = { review: rev.length, designs: des.length };

    return <div className="fz-adm-wrap" role="dialog" aria-modal="true" aria-label="لوحة التحكم">
        <div className="fz-adm">
            <div className="fz-adm-top">
                <span className="fz-adm-title">لوحة التحكم</span>
                <button type="button" className="fz-adm-x" onClick={onClose} aria-label="إغلاق">✕</button>
            </div>
            <div className="fz-adm-nav">
                <button type="button" className={sec === 'review' ? 'fz-adm-tab is-on' : 'fz-adm-tab'} onClick={() => setSec('review')}>
                    {`محتاج مراجعة (${arNum(counts.review)})`}
                </button>
                <button type="button" className={sec === 'designs' ? 'fz-adm-tab is-on' : 'fz-adm-tab'} onClick={() => setSec('designs')}>
                    {`التصميمات (${arNum(counts.designs)})`}
                </button>
                <button type="button" className={sec === 'players' ? 'fz-adm-tab is-on' : 'fz-adm-tab'} onClick={() => setSec('players')}>اللاعبين</button>
                <button type="button" className={sec === 'texts' ? 'fz-adm-tab is-on' : 'fz-adm-tab'} onClick={() => setSec('texts')}>النصوص</button>
                <button type="button" className={sec === 'alerts' ? 'fz-adm-tab is-on' : 'fz-adm-tab'} onClick={() => setSec('alerts')}>التنبيهات</button>
            </div>

            {msg ? <p className="fz-adm-flash">{msg}</p> : null}

            {sec === 'review' ? <ReviewSec list={rev} onChange={(l) => { setRev(l); setDes(designsList()); }} flash={flash} /> : null}
            {sec === 'designs' ? <DesignsSec list={des} onChange={(l) => { setDes(l); }} flash={flash} /> : null}
            {sec === 'players' ? <PlayersSec flash={flash} /> : null}
            {sec === 'texts' ? <TextsSec flash={flash} /> : null}
            {sec === 'alerts' ? <AlertsSec flash={flash} /> : null}

            <p className="fz-adm-foot">
                {`التعديلات بتتحفظ على الجهاز ده (${adminSync.mode === 'local' ? 'تخزين محلي' : 'مزامنة'}) وبتظهر في التطبيق على طول. طبقة adminSync جاهزة لو ركّبنا قاعدة بيانات بعدين.`}
            </p>
        </div>
    </div>;
}

function ReviewSec({ list, onChange, flash }: { list: Review[]; onChange: (l: Review[]) => void; flash: (t: string) => void }) {
    if (!list.length) return <p className="fz-empty-note">مفيش حاجة محتاجة مراجعة دلوقتي.</p>;
    return <div className="fz-adm-list">
        {list.map((r) => <article key={r.id} className="fz-rv-card">
            <img decoding="async" className="fz-rv-img" src={r.image} alt="" />
            <div className="fz-rv-body">
                <div className="fz-rv-kind">{r.kind === 'kit' ? `طقم · ${clubLabel(r.club)}` : 'كورة الدوري المصري'}</div>
                <p className="fz-rv-reason">{r.reason}</p>
                <div className="fz-rv-row">
                    <button type="button" className="fz-rv-ok" onClick={() => {
                        acceptReview(r);
                        onChange(list.filter((x) => x.id !== r.id));
                        flash('اتقبلت ونزلت الجاليري.');
                    }}>قبول</button>
                    <button type="button" className="fz-rv-no" onClick={() => {
                        rejectReview(r.id);
                        onChange(list.filter((x) => x.id !== r.id));
                        flash('اترفضت واتمسحت.');
                    }}>رفض</button>
                </div>
            </div>
        </article>)}
    </div>;
}

function DesignsSec({ list, onChange, flash }: { list: Design[]; onChange: (l: Design[]) => void; flash: (t: string) => void }) {
    const [kind, setKind] = useState<'kit' | 'ball'>('kit');
    const [club, setClub] = useState(CLUBS[0]?.id || '');
    const [busy, setBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement | null>(null);

    const onFile = async (f: File | undefined) => {
        if (!f) return;
        setBusy(true);
        try {
            const img = await squareImage(f);
            addDesign(kind, kind === 'kit' ? club : '', img);
            onChange(designsList());
            flash('التصميم اتضاف للجاليري.');
        } catch (e) {
            flash('الصورة مش مقروءة. جرب صورة تانية.');
        }
        setBusy(false);
        if (fileRef.current) fileRef.current.value = '';
    };

    return <>
        <div className="fz-adm-box">
            <p className="fz-adm-h">إضافة تصميم للجاليري</p>
            <div className="fz-adm-kind">
                <button type="button" className={kind === 'kit' ? 'fz-adm-kbtn is-on' : 'fz-adm-kbtn'} onClick={() => setKind('kit')}>طقم نادي</button>
                <button type="button" className={kind === 'ball' ? 'fz-adm-kbtn is-on' : 'fz-adm-kbtn'} onClick={() => setKind('ball')}>كورة الدوري</button>
            </div>
            {kind === 'kit' ? <label className="fz-adm-field">
                <span>النادي</span>
                <select value={club} onChange={(e) => setClub(e.target.value)}>
                    {CLUBS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </label> : null}
            <button type="button" className="fz-adm-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                {busy ? '...' : 'اختار صورة من الجهاز'}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="fz-adm-file"
                onChange={(e) => { void onFile(e.target.files?.[0]); }} />
            <p className="fz-adm-note">الصورة بتتقص مربعة من النص زي شاشة ابداع بالظبط.</p>
        </div>
        {list.length ? <div className="fz-adm-dgrid">
            {list.map((d) => <article key={d.id} className="fz-adm-dcard">
                <img decoding="async" src={d.image} alt="" />
                <div className="fz-adm-dbody">
                    <span className="fz-adm-dtitle">{d.title}</span>
                    <span className="fz-adm-dsub">{d.kind === 'kit' ? `طقم · ${clubLabel(d.club)}` : 'كورة الدوري المصري'}</span>
                    <span className="fz-adm-dsub">{`${arNum(d.likes)} لايك`}</span>
                    <button type="button" className="fz-adm-del" onClick={() => {
                        if (!window.confirm('تحذف التصميم ده من الجاليري؟')) return;
                        deleteDesign(d.id);
                        onChange(designsList());
                        flash('اتمسح من الجاليري.');
                    }}>حذف</button>
                </div>
            </article>)}
        </div> : <p className="fz-empty-note">مفيش تصميمات منشورة لسه.</p>}
    </>;
}

function PlayersSec({ flash }: { flash: (t: string) => void }) {
    const all = useMemo(() => playersAll(), []);
    const [q, setQ] = useState('');
    const [edits, setEdits] = useState<Record<string, PlayerEdit>>(() => {
        const saved = playerOverrides();
        const seed: Record<string, PlayerEdit> = {};
        Object.keys(saved).forEach((id) => { seed[id] = { ...saved[id] }; });
        return seed;
    });

    const rows = useMemo(() => {
        const term = q.trim();
        const base = term
            ? all.filter((p) => p.name.indexOf(term) >= 0 || p.clubName.indexOf(term) >= 0)
            : all;
        return base.slice(0, 40);
    }, [all, q]);

    const setField = (id: string, patch: PlayerEdit) => {
        setEdits((prev) => {
            const cur = { ...(prev[id] || {}) };
            Object.assign(cur, patch);
            return { ...prev, [id]: cur };
        });
    };

    const save = () => {
        const ok = savePlayerOverrides(edits);
        flash(ok ? 'الأسعار والبيانات اتحفظت.' : 'التخزين مقفول في المتصفح ده.');
    };

    return <>
        <label className="fz-adm-field">
            <span>دوّر على لاعب أو نادي</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم اللاعب أو النادي" />
        </label>
        <p className="fz-adm-note">{`بيظهر ${arNum(rows.length)} لاعب من ${arNum(all.length)}. اكتب حاجة في البحث عشان توصل للباقي.`}</p>
        <div className="fz-adm-plist">
            {rows.map((p) => {
                const cur = edits[p.id] || {};
                const o = originalOf(p.id);
                const name = cur.name === undefined ? p.name : cur.name;
                const price = cur.price === undefined ? p.price : cur.price;
                const pos = cur.pos === undefined ? p.pos : cur.pos;
                const changed = !!(cur.name || cur.price !== undefined || cur.pos);
                return <div className={changed ? 'fz-adm-prow is-changed' : 'fz-adm-prow'} key={p.id}>
                    <div className="fz-adm-phead">
                        <span className="fz-adm-pname">{o ? o.name : p.name}</span>
                        <span className="fz-adm-pclub">{p.clubName}</span>
                    </div>
                    <div className="fz-adm-pfields">
                        <label className="fz-adm-pf">
                            <span>الاسم</span>
                            <input type="text" value={name} onChange={(e) => setField(p.id, { name: e.target.value })} />
                        </label>
                        <label className="fz-adm-pf fz-adm-pf-pos">
                            <span>المركز</span>
                            <select value={pos} onChange={(e) => setField(p.id, { pos: e.target.value as PlayerEdit['pos'] })}>
                                <option value="GK">GK</option>
                                <option value="DF">DF</option>
                                <option value="MF">MF</option>
                                <option value="FW">FW</option>
                            </select>
                        </label>
                        <label className="fz-adm-pf fz-adm-pf-price">
                            <span>السعر</span>
                            <input type="number" step="0.1" min="0" inputMode="decimal" value={String(price)}
                                onChange={(e) => setField(p.id, { price: Number(e.target.value) })} />
                        </label>
                    </div>
                </div>;
            })}
        </div>
        <button type="button" className="fz-adm-primary" onClick={save}>حفظ التعديلات</button>
        <p className="fz-adm-note">الحفظ بيطبّق على طول في نقاطي وفريقي والاختيار والإحصائيات — من غير إعادة تحميل.</p>
    </>;
}

function TextsSec({ flash }: { flash: (t: string) => void }) {
    const [draft, setDraft] = useState<Record<string, string>>(() => textsAll());
    return <>
        {TEXT_DEFS.map((d) => <label className="fz-adm-field fz-adm-field-area" key={d.key}>
            <span>{d.label}</span>
            <textarea rows={2} value={draft[d.key] || ''} onChange={(e) => setDraft((p) => ({ ...p, [d.key]: e.target.value }))} />
        </label>)}
        <button type="button" className="fz-adm-primary" onClick={() => {
            const ok = saveTexts(draft);
            flash(ok ? 'النصوص اتحفظت.' : 'التخزين مقفول في المتصفح ده.');
        }}>حفظ النصوص</button>
        <p className="fz-adm-note">أي نص بتغيّره بيظهر في شاشة ابداع على طول. لو رجّعته زي الأصل بيتشال من التعديلات.</p>
    </>;
}

function AlertsSec({ flash }: { flash: (t: string) => void }) {
    const [st, setSt] = useState(() => alertsState());
    const [perm, setPerm] = useState(() => notificationPermission());

    return <>
        <div className="fz-adm-box">
            <div className="fz-adm-switchrow">
                <span className="fz-adm-switchlabel">إشعارات الماتشات جوه التطبيق</span>
                <button type="button" className={st.notif ? 'fz-adm-sw is-on' : 'fz-adm-sw'} aria-pressed={st.notif}
                    onClick={() => { const next = !st.notif; setSt({ ...st, notif: next }); saveAlerts({ notif: next }); flash(next ? 'الإشعارات شغالة.' : 'الإشعارات مقفولة.'); }}>
                    <span>{st.notif ? 'شغالة' : 'مقفولة'}</span>
                </button>
            </div>
            <div className="fz-adm-switchrow">
                <span className="fz-adm-switchlabel">صوت صفارة الحكم</span>
                <button type="button" className={st.sound ? 'fz-adm-sw is-on' : 'fz-adm-sw'} aria-pressed={st.sound}
                    onClick={() => { const next = !st.sound; setSt({ ...st, sound: next }); saveAlerts({ sound: next }); flash(next ? 'الصوت شغال.' : 'الصوت مقفول.'); }}>
                    <span>{st.sound ? 'شغال' : 'مقفول'}</span>
                </button>
            </div>
            <p className="fz-adm-note">{`إشعارات الموبايل: ${perm === 'granted' ? 'مسموح' : perm === 'denied' ? 'مقفول من المتصفح' : perm === 'unsupported' ? 'المتصفح مش بيدعمها' : 'لسه مطلوب الإذن'}`}</p>
            {perm === 'default' ? <button type="button" className="fz-adm-primary" onClick={async () => {
                const r = await askNotificationPermission();
                setPerm(r);
                flash(r === 'granted' ? 'الإذن اتفتح.' : 'الإذن ما اتفتحش.');
            }}>اطلب إذن الإشعارات</button> : null}
            <p className="fz-adm-note">لو الإشعارات مقفولة من هنا، التطبيق مش هيطلّع أي تنبيه ماتش. الصوت شغال/مقفول زي زر الصوت اللي تحت.</p>
        </div>
    </>;
}
