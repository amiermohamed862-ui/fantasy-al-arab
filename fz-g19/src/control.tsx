// ===== وحدة التحكم (v1) =====
// شاشة المالك بس: حالة سيرفر ابداع من GET /health، وتبديل مفتاح الموديل بـPOST /key،
// وقائمة «محتاج مراجعة» اللي على جهازه. ما بتتحمّلش في باندل الفانز خالص.
import React, { useEffect, useState } from 'react';
import { getHealth, rotateKey, Health } from './checkapi';
import { getVisionKey, setVisionKey, clearVisionKey } from './visioncheck';

type Review = { id: string; kind: 'kit' | 'ball'; club: string; image: string; reason: string; at: number };
const REVIEW_KEY = 'fantasy-arab.reviews.v1';

function readReviews(): Review[] {
    try {
        const raw = window.localStorage.getItem(REVIEW_KEY);
        const data = raw ? JSON.parse(raw) : null;
        return Array.isArray(data?.items) ? data.items as Review[] : [];
    } catch (e) { return []; }
}

const MODEL_ON = (m: Health['model']) => m === true || m === 'true' || (typeof m === 'string' && m.length > 0 && m !== 'false');
// السيرفر بيرجّع boolean لـstorage وmodel، وReact مابيعرضش boolean — بنحوّلها لكلام.
const yesNo = (v: unknown, yes: string, no: string) => (v === true || v === 'true' ? yes : v === false || v === 'false' ? no : (typeof v === 'string' && v ? v : '—'));

export function ControlScreen() {
    const [health, setHealth] = useState<Health | null>(null);
    const [hErr, setHErr] = useState('');
    const [hAt, setHAt] = useState<number>(0);
    const [busy, setBusy] = useState(false);

    const [hasKey, setHasKey] = useState<boolean>(() => Boolean(getVisionKey()));
    const [current, setCurrent] = useState<string>(() => getVisionKey());
    const [next, setNext] = useState('');
    const [msg, setMsg] = useState('');
    const [keyBusy, setKeyBusy] = useState(false);

    const [reviews] = useState<Review[]>(() => readReviews());

    const load = async () => {
        setBusy(true); setHErr('');
        const h = await getHealth();
        setBusy(false);
        if (!h.ok || !h.data) { setHealth(null); setHErr(h.error || 'net'); return; }
        setHealth(h.data);
        setHAt(Date.now());
    };
    useEffect(() => { load(); }, []);

    const saveKey = async () => {
        const k = next.trim();
        if (k.length < 20) { setMsg('المفتاح الجديد شكله مش كامل. الصقه كامل من Google AI Studio.'); return; }
        setKeyBusy(true); setMsg('');
        const r = await rotateKey(current.trim(), k);
        setKeyBusy(false);
        if (r.ok) {
            setVisionKey(k);
            setHasKey(true);
            setCurrent(k);
            setNext('');
            setMsg(r.rotated ? 'اتبدّل على السيرفر ✓ واتحفظ على الجهاز ده.' : 'السيرفر قبل المفتاح ✓ واتحفظ على الجهاز ده.');
            load();
            return;
        }
        if (r.status === 403 || r.code === 'not_owner') {
            setMsg('السيرفر رفض: المفتاح الحالي مش مطابق، فمفيش حاجة اتغيّرت. الصق المفتاح الشغال دلوقتي في خانة «المفتاح الحالي».');
            return;
        }
        setMsg(`مش عارفين نبدّل المفتاح دلوقتي (${r.code || ('http_' + r.status)}). جرّب تاني.`);
    };

    return <div className="ctl">
        <header className="ctl-h">
            <h1>وحدة التحكم</h1>
            <p>نسخة المالك — الفانز مبيشوفوهاش.</p>
        </header>

        <section className="ctl-card">
            <h2>حالة سيرفر ابداع</h2>
            {busy ? <p className="ctl-note">بنقرا الحالة…</p> : null}
            {hErr ? <p className="ctl-bad">السيرفر مش راد ({hErr}). الفحص مش هيشتغل، والرفع بيقف.</p> : null}
            {health
                ? <>
                    <p className={health.ok ? 'ctl-good' : 'ctl-bad'}>{health.ok ? 'الفحص شغّال ✓' : 'السيرفر رد إنه مش شغّال'}</p>
                    <dl className="ctl-list">
                        <div><dt>الخدمة</dt><dd>{health.service || '—'}</dd></div>
                        <div><dt>الإصدار</dt><dd>{health.version || '—'}</dd></div>
                        <div><dt>التخزين</dt><dd>{yesNo(health.storage, 'متاح ✓', 'مش متاح ✗')}</dd></div>
                        <div><dt>مفتاح الموديل</dt><dd>{MODEL_ON(health.model) ? 'متسجل ✓' : 'مش متسجل ✗'}</dd></div>
                        <div><dt>مصدر المفتاح</dt><dd>{health.keySource || '—'}</dd></div>
                    </dl>
                    {hAt ? <p className="ctl-note">{`آخر قراءة ${new Date(hAt).toLocaleTimeString('ar-EG')}`}</p> : null}
                </>
                : null}
            <button type="button" className="ctl-btn" onClick={load} disabled={busy}>اقرا الحالة تاني</button>
        </section>

        <section className="ctl-card">
            <h2>مفتاح الموديل</h2>
            <p className="ctl-note">{hasKey
                ? 'المفتاح الحالي متسجل على الجهاز ده، وبيتبعت لوحده كـ«current» لما تبدّل.'
                : 'مفيش مفتاح على الجهاز ده. الصق المفتاح الشغال دلوقتي في خانة «المفتاح الحالي» مرة واحدة.'}</p>
            <label className="ctl-field">
                <span>المفتاح الحالي</span>
                <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="off" spellCheck={false} placeholder="المفتاح الشغال دلوقتي" />
            </label>
            <label className="ctl-field">
                <span>المفتاح الجديد</span>
                <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="off" spellCheck={false} placeholder="الصق المفتاح الجديد" />
            </label>
            <div className="ctl-row">
                <button type="button" className="ctl-btn ctl-primary" onClick={saveKey} disabled={keyBusy}>{keyBusy ? 'بنبدّل…' : 'بدّل المفتاح'}</button>
                {hasKey ? <button type="button" className="ctl-btn" onClick={() => { clearVisionKey(); setHasKey(false); setCurrent(''); setMsg('اتمسح من الجهاز ده. السيرفر زي ما هو.'); }}>امسح من الجهاز</button> : null}
            </div>
            {msg ? <p className="ctl-note">{msg}</p> : null}
            <p className="ctl-note">المفتاح مابيرجعش من السيرفر أبدًا، ومابيتكتبش في الكود ولا في أي ملف بننشره.</p>
        </section>

        <section className="ctl-card">
            <h2>محتاج مراجعة ({reviews.length})</h2>
            {reviews.length === 0
                ? <p className="ctl-note">مفيش حاجة مستنية مراجعة على الجهاز ده.</p>
                : <div className="ctl-reviews">
                    {reviews.map((r) => <figure key={r.id} className="ctl-rev">
                        <img src={r.image} alt="" loading="lazy" />
                        <figcaption>{r.reason}</figcaption>
                    </figure>)}
                </div>}
            <a className="ctl-btn" href="?app=1">افتح التطبيق بنسخة المالك</a>
        </section>
    </div>;
}
