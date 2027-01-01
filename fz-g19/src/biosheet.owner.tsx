// ===== قفل اللوحة: البصمة والباسورد مع بعض (نسخة المالك ١ بس) =====
// المدخل: ضغطة مطولة على تاب «المزيد». الشاشة فيها البصمة وخانة الباسورد في نفس المكان،
// واللوحة مش بتفتح غير لما الاتنين يعدّوا: بصمة ناجحة + باسورد صح.
// استثناء واحد لازم: لو الجهاز نفسه مفيهوش حسّاس بصمة، بنقولها بصراحة وبنسيب الباسورد
// لوحده — وإلا اللوحة بتتقفل على صاحبها للأبد.
//
// أمانة: التحقق هنا على الجهاز نفسه (WebAuthn + حسّاس البصمة في الجهاز)، مش على
// سيرفر. يعني بيمنع اللي شايل الموبايل من غير صباعه، لكن القفل الحقيقي هو الباسورد
// اللي في AdminGate — والاتنين بيتطلبوا ورا بعض.
import React, { useEffect, useRef, useState } from 'react';
import { checkAdminPass, passSet, setAdminPass } from './adminstore';

const KEY = 'fantasy-arab.bio.v1';
const TIMEOUT_MS = 30000;

function b64(buf: ArrayBuffer): string {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64(s: string): Uint8Array {
    const t = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function rand(n: number): Uint8Array {
    const b = new Uint8Array(n);
    const c = window.crypto || ({} as Crypto);
    if (c.getRandomValues) c.getRandomValues(b);
    else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    return b;
}

function savedId(): string | null {
    try {
        const raw = window.localStorage.getItem(KEY);
        const d = raw ? JSON.parse(raw) : null;
        return d && typeof d.id === 'string' && d.id ? d.id : null;
    } catch (e) { return null; }
}

// بصمتين مسجّلين كسجلين منفصلين (طلب أمير ١/١): كل خطوة تسجيل بتعمل هوية لوحدها.
const PAIR_KEY = 'fantasy-arab.bio.pair.v1';
export type Pair = { a: string | null; b: string | null };
function loadPair(): Pair {
    try {
        const raw = window.localStorage.getItem(PAIR_KEY);
        const d = raw ? JSON.parse(raw) as { a?: unknown; b?: unknown } : null;
        return { a: d && typeof d.a === 'string' ? d.a : null, b: d && typeof d.b === 'string' ? d.b : null };
    } catch (e) { return { a: null, b: null }; }
}
function savePair(p: Pair): void {
    try { window.localStorage.setItem(PAIR_KEY, JSON.stringify(p)); } catch (e) { /* مقفول */ }
}

function saveId(id: string): void {
    try { window.localStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() })); } catch (e) { /* مقفول */ }
}

type PK = {
    isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
};
type Cred = { rawId: ArrayBuffer; id?: string };

// هل الجهاز/المتصفح ده فيه بصمة يقدر التطبيق يستخدمها؟
export async function bioSupported(): Promise<boolean> {
    try {
        const pk = (window as unknown as { PublicKeyCredential?: PK }).PublicKeyCredential;
        if (!pk || !navigator.credentials || typeof pk.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
        return await pk.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) { return false; }
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
    return Promise.race([
        p,
        new Promise<T>((_, rej) => { window.setTimeout(() => rej(new Error('timeout')), TIMEOUT_MS); }),
    ]);
}

// أول مرة: بنسجّل بصمة على الجهاز (المتصفح بيطلب الصباع). بعدها بنتحقق منها بس.
async function bioRegister(): Promise<boolean> {
    try {
        const cred = await withTimeout(navigator.credentials.create({
            publicKey: {
                challenge: rand(32),
                rp: { name: 'فانتزي العرب', id: window.location.hostname },
                user: { id: rand(16), name: 'owner', displayName: 'أمير' },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
                timeout: TIMEOUT_MS,
                attestation: 'none',
            },
        }) as Promise<Cred | null>);
        if (!cred || !cred.rawId) return false;
        saveId(b64(cred.rawId));
        return true;
    } catch (e) { return false; }
}

// تسجيل بصمة جديدة وبيرجّع هويتها (من غير ما يكتبها في مكانها) — عشان الصباعين يتسجلوا منفصلين.
async function bioRegisterNew(): Promise<string | null> {
    try {
        const cred = await withTimeout(navigator.credentials.create({
            publicKey: {
                challenge: rand(32),
                rp: { name: 'فانتزي العرب', id: window.location.hostname },
                user: { id: rand(16), name: 'owner', displayName: 'أمير' },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
                timeout: TIMEOUT_MS,
                attestation: 'none',
            },
        }) as Promise<Cred | null>);
        if (!cred || !cred.rawId) return null;
        return b64(cred.rawId);
    } catch (e) { return null; }
}

async function bioVerify(id: string): Promise<boolean> {
    try {
        const cred = await withTimeout(navigator.credentials.get({
            publicKey: {
                challenge: rand(32),
                allowCredentials: [{ type: 'public-key', id: unb64(id) }],
                userVerification: 'required',
                timeout: TIMEOUT_MS,
            },
        }) as Promise<Cred | null>);
        return Boolean(cred && cred.rawId);
    } catch (e) { return false; }
}

type Phase = 'idle' | 'check' | 'wait' | 'ok' | 'none' | 'failed';

function FingerMark({ on, waiting }: { on: boolean; waiting?: boolean }) {
    return <svg className={`fz-bio-mark${on ? ' is-on' : ''}${waiting ? ' is-wait' : ''}`} viewBox="0 0 64 64" width="72" height="72" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 12c-8 0-14 4-17 9" />
        <path d="M32 12c9 0 16 5 18 12" />
        <path d="M10 32c0-4 .7-7 2-10" />
        <path d="M54 34c0 7-1 12-3 17" />
        <path d="M20 27c0-6 5-10 12-10s12 4 12 10v7c0 9-2 15-4 20" />
        <path d="M32 23c-4 0-6 2-6 6v8c0 7-1 12-3 16" />
        <path d="M32 23c4 0 6 2 6 6v9c0 8-1 13-3 18" />
        <path d="M15 40c0 6-1 9-2 12" />
        <path d="M38 47c0 4 0 7-1 10" />
    </svg>;
}

type Phase = 'idle' | 'wait' | 'ok' | 'none' | 'failed';
type LockLayout = 'a' | 'b' | 'c';

// الشكل بيتقرا من التخزين وقت الفتح (عشان معاينة التصاميم قبل ما يتثبت واحد).
function lockLayout(): LockLayout {
    try {
        const v = window.localStorage.getItem('fantasy-arab.bio.layout.v1');
        return v === 'b' || v === 'c' ? v : 'a';
    } catch (e) { return 'a'; }
}

export function BioGate({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
    const [phase, setPhase] = useState<Phase>('idle');
    const [note, setNote] = useState('حطّ صباعك على البصمة، وبعدين اكتب الباسورد.');
    const [bioOk, setBioOk] = useState(false);
    const [sensor, setSensor] = useState<'unknown' | 'yes' | 'no'>('unknown');
    const [pw, setPw] = useState('');
    const [pw2, setPw2] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [layout] = useState<LockLayout>(() => lockLayout());
    const [needSet] = useState(() => !passSet());
    // وضع «نسيت الباسورد»: البصمة بس هي اللي تفتح الطريق لباسورد جديد.
    const [recover, setRecover] = useState(false);
    const [rStage, setRStage] = useState<'enroll' | 'confirm' | 'pass'>('enroll');
    const [enr, setEnr] = useState<[boolean, boolean]>([false, false]);
    const [conf, setConf] = useState<[boolean, boolean]>([false, false]);
    const pairRef = useRef<[string | null, string | null]>([null, null]);
    const alive = useRef(true);

    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    useEffect(() => {
        void (async () => {
            const ok = await bioSupported();
            if (!alive.current) return;
            setSensor(ok ? 'yes' : 'no');
            if (!ok) setNote('الجهاز ده مبيوفرش بصمة للتطبيق — الباسورد لوحده بيفتح اللوحة.');
        })();
    }, []);

    const runBio = async () => {
        if (busy || bioOk) return;
        setBusy(true);
        setPhase('wait');
        setNote('حطّ صباعك على حسّاس البصمة…');
        const ok = await bioSupported();
        if (!alive.current) { return; }
        if (!ok) {
            setSensor('no');
            setPhase('none');
            setNote('الجهاز ده مبيوفرش بصمة للتطبيق — الباسورد لوحده بيفتح اللوحة.');
            setBusy(false);
            return;
        }
        const id = savedId();
        // في الاسترجاع: تحقّق من البصمة المسجّلة بس — مفيش تسجيل جديد ولا طريق بديل.
        const passed = id ? await bioVerify(id) : (recover ? false : await bioRegister());
        setBusy(false);
        if (!alive.current) return;
        if (passed) {
            setBioOk(true);
            setPhase('ok');
            if (recover) { setRecovered(true); setNote('البصمة تمام ✓ — اكتب الباسورد الجديد.'); return; }
            setNote('البصمة تمام ✓ — فاضل الباسورد.');
            return;
        }
        setPhase('failed');
        setNote('البصمة ما تمّتش. جرّب تاني.');
    };

    const bioNeeded = sensor !== 'no';
    const canUnlock = (!bioNeeded || bioOk) && pw.length >= 4 && (!needSet || pw === pw2);
    const canRecover = rStage === 'pass' && pw.length >= 4 && pw === pw2;

    const unlock = async () => {
        if (busy) return;
        setErr('');
        if (!canUnlock) return;
        setBusy(true);
        if (needSet) {
            const ok = await setAdminPass(pw.trim());
            setBusy(false);
            if (!ok) { setErr('التخزين مقفول في المتصفح ده، فالباسورد مش هيتحفظ.'); return; }
            setPw(''); setPw2('');
            onPass();
            return;
        }
        const ok = await checkAdminPass(pw);
        setBusy(false);
        if (!ok) { setErr('الباسورد غلط.'); return; }
        setPw('');
        onPass();
    };

    useEffect(() => {
        if (rStage === 'confirm' && conf[0] && conf[1]) setRStage('pass');
    }, [conf, rStage]);

    const enrollStep = async (i: 0 | 1) => {
        if (busy) return;
        if (i === 1 && !enr[0]) return;
        if (pairLocked()) { setErr('البصمتين متسجلين خلاص — مفيش تسجيل صباع جديد من هنا.'); return; }
        setBusy(true); setErr('');
        const supported = await bioSupported();
        if (!supported) { setBusy(false); setSensor('no'); return; }
        const id = await bioRegisterNew();
        setBusy(false);
        if (!alive.current) return;
        if (!id) { setErr('تسجيل البصمة ماحصلش. جرّب تاني.'); return; }
        pairRef.current[i] = id;
        setEnr((prev) => (i === 0 ? [true, prev[1]] : [prev[0], true]));
    };

    const confirmStep = async (i: 0 | 1) => {
        if (busy) return;
        if (i === 1 && !conf[0]) return;
        setBusy(true); setErr('');
        const id = pairRef.current[i];
        const ok = id ? await bioVerify(id) : false;
        setBusy(false);
        if (!alive.current) return;
        if (!ok) { setErr('التأكيد ما تمّش. جرّب تاني.'); return; }
        setConf((prev) => (i === 0 ? [true, prev[1]] : [prev[0], true]));
    };

    const finishEnroll = () => {
        if (!enr[0] || !enr[1]) return;
        if (pairLocked()) { setErr('البصمتين متسجلين خلاص — مفيش تسجيل صباع جديد من هنا.'); return; }
        savePair({ a: pairRef.current[0], b: pairRef.current[1] });
        if (pairRef.current[0]) saveId(pairRef.current[0]);
        setConf([false, false]);
        setRStage('confirm');
    };

    // التسجيل مقفول بعد أول مرة (طلب أمير ١/١): لو البصمتين متسجلين، مسار الاسترجاع
    // بيروح على التأكيد بالترتيب على طول — ومفيش أي طريق لتسجيل صباع جديد من هنا.
    const pairLocked = () => { const p = loadPair(); return Boolean(p.a && p.b); };

    const resetRecover = () => {
        setEnr([false, false]); setConf([false, false]);
        setErr(''); setPw(''); setPw2('');
        const saved = loadPair();
        if (saved.a && saved.b) {
            pairRef.current = [saved.a, saved.b];
            setRStage('confirm');
        } else {
            pairRef.current = [null, null];
            setRStage('enroll');
        }
    };

    const saveRecovered = async () => {
        if (!canRecover || busy) return;
        setBusy(true);
        const ok = await setAdminPass(pw.trim());
        setBusy(false);
        if (!ok) { setErr('التخزين مقفول في المتصفح ده.'); return; }
        setPw(''); setPw2('');
        onPass();
    };

    const fpClass = `fz-lk-fp${bioOk ? ' is-ok' : ''}${phase === 'wait' ? ' is-wait' : ''}${bioNeeded ? '' : ' is-off'}`;
    const fpLabel = bioOk ? 'تمام ✓' : bioNeeded ? (phase === 'wait' ? '…' : 'بصمة') : 'مش متاحة';
    // الرسم (نقش البصمة) اتشال من شاشة القفل بطلب أمير ١/١ — بقى كلمة «بصمة» بس.
    const fp = <button type="button" className={fpClass}
        onClick={() => { void runBio(); }}
        aria-label="بصمة الإصبع" aria-pressed={bioOk}>
        <FingerMark on={bioOk || phase === 'wait'} waiting={phase === 'wait'} />
        <span className="fz-lk-fptag">{fpLabel}</span>
    </button>;
    const fpTxt = <button type="button" className={`${fpClass} fz-lk-fp-txt`}
        onClick={() => { void runBio(); }}
        aria-label="بصمة الإصبع" aria-pressed={bioOk}>
        <span className="fz-lk-fptag">{fpLabel}</span>
    </button>;

    const pwField = (idx: number) => (
        <input key={idx} type="password" inputMode="text" autoComplete="off" value={idx === 0 ? pw : pw2}
            onChange={(e) => (idx === 0 ? setPw(e.target.value) : setPw2(e.target.value))}
            placeholder={idx === 0 ? (needSet ? 'باسورد جديد' : 'الباسورد') : 'تأكيد الباسورد'} />
    );

    const steps = <div className="fz-lk-steps">
        <span className={bioOk || !bioNeeded ? 'is-done' : ''}>{bioNeeded ? (bioOk ? '١ البصمة ✓' : '١ البصمة') : '١ البصمة (مش متاحة)'}</span>
        <span className={pw.length >= 4 && (!needSet || pw === pw2) ? 'is-done' : ''}>٢ الباسورد</span>
    </div>;

    return <div className="fz-auth-veil fz-bio-veil fz-lk-veil" dir="rtl" lang="ar" role="dialog" aria-modal="true" aria-label="قفل اللوحة">
        <button type="button" className="fz-bio-x" onClick={onClose} aria-label="إلغاء">✕</button>

        {layout === 'a' ? <div className="fz-lk fz-lk-a">
            {!recover ? <>
            <p className="fz-lk-hi">لوحة المالك</p>
            <h1 className="fz-lk-title">بصمة + باسورد</h1>
            <p className="fz-lk-must">لوحة التحكم مش بتفتح غير لما الباسورد والبصمة يعدّوا الاتنين مع بعض.</p>
            <p className="fz-lk-note">{note}</p>
            <div className="fz-lk-field">
                <span className="fz-lk-in">{pwField(0)}</span>
                {fpTxt}
            </div>
            {needSet ? <div className="fz-lk-field"><span className="fz-lk-in">{pwField(1)}</span></div> : null}
            {steps}
            {err ? <p className="fz-lk-err">{err}</p> : null}
            <button type="button" className="fz-auth-primary" disabled={!canUnlock} onClick={() => { void unlock(); }}>
                {canUnlock ? 'افتح اللوحة' : 'البصمة والباسورد مع بعض'}
            </button>
            <p className="fz-bio-foot">البصمة على جهازك انت بس، مش على سيرفر.</p>
            </> : null}
            {!recover ? <button type="button" className="fz-lk-forgot" onClick={() => {
                setRecover(true); resetRecover(); setBioOk(false);
                setNote(sensor === 'no' ? 'الاسترجاع محتاج بصمة، والجهاز ده مفيهوش حسّاس.' : 'هنعيد تسجيل بصمتين على الجهاز، وبعدين تأكيد بالترتيب.');
            }}>نسيت الباسورد</button> : null}
            {recover ? <div className="fz-lk-recover">
                <p className="fz-lk-rh">نسيت الباسورد</p>
                {sensor === 'no'
                    ? <p className="fz-lk-note">الجهاز ده مفيهوش حسّاس بصمة، فالاسترجاع بالبصمة مش متاح عليه. الباسورد القديم هو الطريق الوحيد — ولو ضاع، مفيش طريق بديل على الجهاز ده (وده مقصود: مفيش باب خلفي).</p>
                    : <>
                        {rStage === 'enroll' ? <>
                            <p className="fz-lk-note">سجّل صباعين في خطوتين — كل خطوة بتسجّل بصمة مستقلة على الجهاز.</p>
                            <div className="fz-lk-pair">
                                <button type="button" className={`fz-lk-step${enr[0] ? ' is-done' : ''}`} onClick={() => { void enrollStep(0); }}>بصمة ١{enr[0] ? ' ✓' : ''}</button>
                                <button type="button" className={`fz-lk-step${enr[1] ? ' is-done' : ''}`} disabled={!enr[0]} onClick={() => { void enrollStep(1); }}>بصمة ٢{enr[1] ? ' ✓' : ''}</button>
                            </div>
                            <p className="fz-lk-limit">المتصفح مابيقولش للتطبيق أنهي صباع اتلمس، فالخطوتين بيتطلبوا بالترتيب كتأكيدين — بس نفس الصباع لو اتلمس مرتين هتعدّي.</p>
                            <button type="button" className="fz-auth-primary" disabled={!enr[0] || !enr[1]} onClick={finishEnroll}>كمّل للتأكيد</button>
                        </> : null}
                        {rStage === 'confirm' ? <>
                            <p className="fz-lk-note">أكّد بالترتيب: بصمة ١ وبعدين بصمة ٢.</p>
                            <div className="fz-lk-pair">
                                <button type="button" className={`fz-lk-step${conf[0] ? ' is-done' : ''}`} onClick={() => { void confirmStep(0); }}>بصمة ١{conf[0] ? ' ✓' : ''}</button>
                                <button type="button" className={`fz-lk-step${conf[1] ? ' is-done' : ''}`} disabled={!conf[0]} onClick={() => { void confirmStep(1); }}>بصمة ٢{conf[1] ? ' ✓' : ''}</button>
                            </div>
                            <p className="fz-lk-limit">تأكيدين ورا بعض بالترتيب، مش صباعين مختلفين: المتصفح مابيقولش للتطبيق أنهي صباع اتلمس، فلو نفس الصباع اتلمس مرتين هتعدّي.</p>
                        </> : null}
                        {rStage === 'pass' ? <>
                            <div className="fz-lk-in2">{pwField(0)}</div>
                            <div className="fz-lk-in2">{pwField(1)}</div>
                            <button type="button" className="fz-auth-primary" disabled={!canRecover} onClick={() => { void saveRecovered(); }}>احفظ الباسورد الجديد وافتح</button>
                        </> : null}
                    </>}
                {err ? <p className="fz-lk-err">{err}</p> : null}
                <button type="button" className="fz-lk-forgot" onClick={() => { setRecover(false); resetRecover(); setNote('حطّ صباعك على البصمة، وبعدين اكتب الباسورد.'); }}>رجوع</button>
            </div> : null}
        </div> : null}

        {layout === 'b' ? <div className="fz-lk fz-lk-b">
            <h1 className="fz-lk-title">توقيعين</h1>
            <p className="fz-lk-note">{note}</p>
            <div className="fz-lk-split">
                <div className="fz-lk-half">{fp}<span className="fz-lk-halftag">البصمة</span></div>
                <div className="fz-lk-half">
                    <div className="fz-lk-in2">{pwField(0)}</div>
                    {needSet ? <div className="fz-lk-in2">{pwField(1)}</div> : null}
                    <span className="fz-lk-halftag">الباسورد</span>
                </div>
            </div>
            {steps}
            {err ? <p className="fz-lk-err">{err}</p> : null}
            <button type="button" className="fz-auth-primary" disabled={!canUnlock} onClick={() => { void unlock(); }}>
                {canUnlock ? 'افتح اللوحة' : 'ناقص توقيع'}
            </button>
            <p className="fz-bio-foot">الاتنين لازم يعدّوا مع بعض.</p>
        </div> : null}

        {layout === 'c' ? <div className="fz-lk fz-lk-c">
            <p className="fz-lk-hi">قفل مزدوج</p>
            <h1 className="fz-lk-title">الختم</h1>
            <div className="fz-lk-in2">{pwField(0)}</div>
            {needSet ? <div className="fz-lk-in2">{pwField(1)}</div> : null}
            <button type="button" className={`fz-lk-bar${bioOk ? ' is-ok' : ''}${phase === 'wait' ? ' is-wait' : ''}`}
                onClick={() => { void runBio(); }} aria-pressed={bioOk}>
                <span className="fz-lk-barfill" aria-hidden="true" />
                <FingerMark on={bioOk || phase === 'wait'} waiting={phase === 'wait'} />
                <span className="fz-lk-bartxt">{bioOk ? 'البصمة اتختمت ✓' : bioNeeded ? 'دوس هنا للبصمة' : 'مفيش حسّاس بصمة على الجهاز'}</span>
            </button>
            <p className="fz-lk-note">{note}</p>
            {steps}
            {err ? <p className="fz-lk-err">{err}</p> : null}
            <button type="button" className="fz-auth-primary" disabled={!canUnlock} onClick={() => { void unlock(); }}>
                {canUnlock ? 'افتح اللوحة' : 'ناقص خطوة'}
            </button>
        </div> : null}
    </div>;
}
