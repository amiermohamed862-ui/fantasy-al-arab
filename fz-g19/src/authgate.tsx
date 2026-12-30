// ===== شاشات الدخول الحقيقية =====
// نفس اللي اتوافق عليه في المعاينة: دخول بحساب، رقم سري ٤ أرقام أول مرة،
// وقفل الرقم على شاشة اختيار البطولة (كارت في النص والبطولات مظللة ورا).
// مفيش أي شبكة هنا: الدخول بيروح لـauthprovider، والقفل بيتحقق على الجهاز.
import React, { useEffect, useRef, useState } from 'react';
import { Account, hasPin, hashPin, isAdmin, markUnlocked, roleFor, saveAccount, verifyPin } from './account';
import { PROVIDER_AR, signIn } from './authprovider';

// شارة الأدمن: بتظهر جنب اسمه في أي مكان اللاعبين بيشوفوه فيه.
export function AdminBadge() {
    return <span className="fz-adminbadge">أدمن</span>;
}

function GoogleMark() {
    return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.06-1.3-.18-1.9H12v3.6h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.2Z" />
        <path fill="#34A853" d="M12 22c2.7 0 4.9-.9 6.6-2.4l-3.2-2.5c-.9.6-2 .96-3.4.96-2.6 0-4.8-1.7-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
        <path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z" />
        <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.6 9.4 5.9 12 5.9Z" />
    </svg>;
}

function FacebookMark() {
    return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path fill="#1877F2" d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.7-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.7l-.4 2.9h-2.3v7A10 10 0 0 0 22 12Z" />
    </svg>;
}

// ── حقل ٤ أرقام: نقط بتتعبى، والكيبورد الرقمي بيفتح لوحده ──────────
export function PinInput({ value, onChange, onComplete, disabled, label }: {
    value: string;
    onChange: (v: string) => void;
    onComplete?: (v: string) => void;
    disabled?: boolean;
    label?: string;
}) {
    const ref = useRef<HTMLInputElement | null>(null);
    const fired = useRef('');
    useEffect(() => {
        if (value.length === 4 && onComplete && fired.current !== value) {
            fired.current = value;
            onComplete(value);
        }
        if (value.length < 4) fired.current = '';
    }, [value, onComplete]);
    return <div className={`fz-pin-box${disabled ? ' is-off' : ''}`} onClick={() => ref.current?.focus()}>
        <div className="fz-pin-dots" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <span key={i} className={`fz-pin-dot${i < value.length ? ' is-on' : ''}`} />)}
        </div>
        <input
            ref={ref}
            className="fz-pin-real"
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={value}
            disabled={disabled}
            aria-label={label || 'الرقم السري'}
            onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
        />
    </div>;
}

// ── ١) الدخول ────────────────────────────────────────────────────
export function SignInScreen({ onSignedIn }: { onSignedIn: (a: Account) => void }) {
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState<'' | 'google' | 'facebook'>('');
    const go = async (id: 'google' | 'facebook') => {
        setErr(''); setBusy(id);
        try {
            const r = await signIn(id);
            const a: Account = {
                uid: r.uid, name: r.name, email: r.email, photo: r.photo,
                provider: r.provider, role: roleFor(r.email), createdAt: Date.now(),
            };
            saveAccount(a);
            onSignedIn(a);
        } catch (e) {
            setErr((e as Error).message || 'الدخول مش متاح دلوقتي.');
        } finally { setBusy(''); }
    };
    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand">فانتزي العرب</div>
            <div className="fz-auth-sub">الدوري المصري الممتاز</div>
        </div>
        <div className="fz-auth-card">
            <h1 className="fz-auth-h">ادخل بحسابك</h1>
            <p className="fz-auth-p">فريقك وتوقعاتك ونقاطك بيفضلوا معاك على أي موبايل، ومحدش يشوفهم غيرك.</p>
            <button type="button" className="fz-auth-btn is-google" onClick={() => go('google')} disabled={busy !== ''}>
                <GoogleMark /><span>{busy === 'google' ? 'بيفتح جوجل…' : 'الدخول بجوجل'}</span>
            </button>
            <button type="button" className="fz-auth-btn is-fb" onClick={() => go('facebook')} disabled={busy !== ''}>
                <FacebookMark /><span>{busy === 'facebook' ? 'بيفتح فيسبوك…' : 'الدخول بفيسبوك'}</span>
            </button>
            {err ? <p className="fz-auth-err">{err}</p> : null}
            <p className="fz-auth-note">بناخد اسمك وإيميلك بس، ومش بننشر أي حاجة على حسابك.</p>
        </div>
    </div>;
}

// ── ٢) أول مرة: ٤ أرقام ─────────────────────────────────────────
export function PinSetup({ account, onDone }: { account: Account; onDone: (a: Account) => void }) {
    const [step, setStep] = useState<'set' | 'confirm'>('set');
    const [first, setFirst] = useState('');
    const [pin, setPin] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const next = async (v: string) => {
        if (step === 'set') { setFirst(v); setPin(''); setErr(''); setStep('confirm'); return; }
        if (v !== first) { setErr('الرقمين مش زي بعض. جرّب تاني.'); setPin(''); setFirst(''); setStep('set'); return; }
        setBusy(true);
        try {
            const a: Account = { ...account, pin: await hashPin(v) };
            saveAccount(a);
            markUnlocked(true);
            onDone(a);
        } finally { setBusy(false); }
    };
    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand">فانتزي العرب</div>
            <div className="fz-auth-sub">{step === 'set' ? 'خطوة واحدة وخلاص' : 'خطوة أخيرة'}</div>
        </div>
        <div className="fz-auth-card">
            <div className="fz-pin-who">
                <span className="fz-auth-ava" aria-hidden="true">{(account.name || '؟').trim().charAt(0)}</span>
                <span className="fz-pin-whoname">{account.name}{isAdmin(account) ? <AdminBadge /> : null}</span>
            </div>
            <h1 className="fz-auth-h">{step === 'set' ? 'اختار ٤ أرقام' : 'أكّد الـ٤ أرقام'}</h1>
            <p className="fz-auth-p">
                {step === 'set'
                    ? 'الرقم ده قفل على جهازك: بيتكتب بعد الدخول وقبل ما تختار البطولة.'
                    : 'اكتب نفس الـ٤ أرقام تاني.'}
            </p>
            <PinInput value={pin} onChange={setPin} onComplete={next} disabled={busy} label={step === 'set' ? 'الرقم السري الجديد' : 'تأكيد الرقم السري'} />
            {err ? <p className="fz-auth-err">{err}</p> : null}
            <p className="fz-auth-note">مش بنحفظ الرقم نفسه — بنحفظ بصمته بس، ومش بنقدر نشوفه.</p>
        </div>
    </div>;
}

// ── ٣) القفل على شاشة اختيار البطولة (الشكل اللي اتوافق عليه) ─────
export function PinGate({ account, onUnlock, verify }: {
    account: Account;
    onUnlock: () => void;
    /** للاختبار بس؛ في التطبيق بيتحقق من بصمة الرقم المحفوظة. */
    verify?: (pin: string) => Promise<boolean>;
}) {
    const [pin, setPin] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [tries, setTries] = useState(0);
    const [cool, setCool] = useState(0);
    const [forgot, setForgot] = useState(false);
    useEffect(() => {
        if (cool <= 0) return;
        const t = window.setTimeout(() => setCool((c) => c - 1), 1000);
        return () => window.clearTimeout(t);
    }, [cool]);
    const submit = async (v: string) => {
        if (busy || cool > 0 || v.length !== 4) return;
        setBusy(true); setErr('');
        try {
            const ok = verify ? await verify(v) : await verifyPin(account, v);
            if (ok) { markUnlocked(true); onUnlock(); return; }
            const t = tries + 1;
            setPin('');
            if (t >= 5) { setTries(0); setCool(30); setErr('جرّبت ٥ مرات — استنى ٣٠ ثانية وجرّب تاني.'); }
            else { setTries(t); setErr(`الرقم مش صح. باقي ${5 - t} محاولات.`); }
        } finally { setBusy(false); }
    };
    return <div className="fz-auth-veil" dir="rtl" lang="ar" role="dialog" aria-modal="true" aria-label="قفل الرقم السري">
        <div className="fz-auth-card fz-pin-card">
            <div className="fz-pin-who">
                <span className="fz-auth-ava" aria-hidden="true">{(account.name || '؟').trim().charAt(0)}</span>
                <span className="fz-pin-whoname">{account.name}{isAdmin(account) ? <AdminBadge /> : null}</span>
            </div>
            <h1 className="fz-auth-h">اكتب الرقم السري</h1>
            <p className="fz-auth-p">٤ أرقام عشان تكمّل لاختيار البطولة.</p>
            <PinInput value={pin} onChange={(v) => { setPin(v); if (err) setErr(''); }} onComplete={submit} disabled={busy || cool > 0} />
            {err ? <p className="fz-auth-err">{err}</p> : null}
            <button type="button" className={pin.length === 4 && cool === 0 ? 'fz-auth-primary' : 'fz-auth-primary is-off'}
                onClick={() => submit(pin)} disabled={pin.length !== 4 || cool > 0 || busy}>دخول</button>
            <button type="button" className="fz-auth-link" onClick={() => setForgot((f) => !f)}>نسيت الرقم؟</button>
            {forgot ? <p className="fz-auth-note">الرقم بيترجع من حسابك: بنبعتلك لينك على إيميل {account.email || 'حسابك'} تختار منه رقم جديد. الحاجة دي بتشتغل أول ما الدخول يتفتح.</p> : null}
        </div>
    </div>;
}

export { hasPin, PROVIDER_AR };
