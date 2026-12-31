// ===== شاشة الدخول =====
// اللاعبين بيدخلوا بجوجل أو فيسبوك بس. تحت الزرارين فيه باب احتياطي لأمير وحده:
// «دخول بكلمة السر» — ٤ أرقام على كارت زي ما اتوافق عليه بالحرف، مربوط بجهازه هو.
// الباب بيظهر لما الجهاز عليه حسابه (أدمن)، أو بعد ضغطة طويلة على اسم التطبيق.
import React, { useEffect, useRef, useState } from 'react';
import { Account, SignInMethod, isAdmin, loadAccount, roleFor, saveAccount } from './account';
import { PROVIDER_AR, authReady, signIn } from './authprovider';
import { Door, checkDoor, clearDoor, lockedForMs, loadDoor, registerDoor, triesLeft } from './door';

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

function toAccount(r: { uid: string; name: string; email?: string; photo?: string; provider: SignInMethod }): Account {
    return {
        uid: r.uid, name: r.name, email: r.email, photo: r.photo,
        provider: r.provider, role: roleFor(r.email), createdAt: Date.now(),
    };
}

// ── كارت الباب الاحتياطي (نفس الكارت اللي اتوافق عليه) ─────────────
export function DoorCard({ account, onUnlock, onClose, allowEscape }: {
    account: Account | null;
    onUnlock: () => void;
    onClose: () => void;
    /** لما الباب يقف قدام التطبيق كله: لازم يبقى فيه طريق تاني للدخول. */
    allowEscape?: boolean;
}) {
    const [door, setDoor] = useState<Door | null>(() => loadDoor());
    const [mode, setMode] = useState<'enter' | 'set' | 'confirm' | 'forgot'>(() => loadDoor() ? 'enter' : 'set');
    const [pin, setPin] = useState('');
    const [first, setFirst] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const [cool, setCool] = useState(() => Math.ceil(lockedForMs() / 1000));
    useEffect(() => {
        if (cool <= 0) return;
        const t = window.setTimeout(() => setCool((c) => c - 1), 1000);
        return () => window.clearTimeout(t);
    }, [cool]);

    const complete = async (v: string) => {
        if (busy || cool > 0) return;
        if (mode === 'set') { setFirst(v); setPin(''); setErr(''); setMode('confirm'); return; }
        if (mode === 'confirm') {
            if (v !== first) { setFirst(''); setPin(''); setErr('الرقمين مش زي بعض. جرّب تاني.'); setMode('set'); return; }
            setBusy(true);
            try { await registerDoor(v, account?.name); onUnlock(); } finally { setBusy(false); }
            return;
        }
        setBusy(true);
        try {
            const r = await checkDoor(v);
            if (r === 'ok') { onUnlock(); return; }
            setPin('');
            if (r === 'locked') { setCool(30); setErr('جرّبت ٥ مرات — استنى ٣٠ ثانية.'); }
            else if (r === 'other-device') setErr('الرقم ده متسجّل على جهاز تاني — مش بيفتح من هنا.');
            else if (r === 'not-set') { setMode('set'); setErr(''); }
            else setErr(`الرقم مش صح. باقي ${triesLeft()} محاولات.`);
        } finally { setBusy(false); }
    };

    const who: Account | null = account || (door && door.ownerName
        ? { uid: 'door', name: door.ownerName, provider: 'local', role: 'admin', createdAt: door.at }
        : null);
    const title = mode === 'set' ? 'اختار ٤ أرقام' : mode === 'confirm' ? 'أكّد الـ٤ أرقام' : mode === 'forgot' ? 'نسيت الرقم؟' : 'اكتب الرقم السري';
    const sub = mode === 'set' ? 'الرقم ده بيتسجّل على الجهاز ده، وبيفتح منه هو بس.'
        : mode === 'confirm' ? 'اكتب نفس الـ٤ أرقام تاني.'
            : mode === 'forgot' ? 'الرقم بيتغيّر من حسابك: ادخل بجوجل أو فيسبوك، وبعدها سجّل رقم جديد على الجهاز ده.'
                : '٤ أرقام عشان تكمّل.';

    return <div className="fz-auth-veil" dir="rtl" lang="ar" role="dialog" aria-modal="true" aria-label="باب كلمة السر">
        <div className="fz-auth-card fz-pin-card">
            {who
                ? <div className="fz-pin-who">
                    <span className="fz-auth-ava" aria-hidden="true">{(who.name || '؟').trim().charAt(0)}</span>
                    <span className="fz-pin-whoname">{who.name}{isAdmin(who) ? <AdminBadge /> : null}</span>
                </div>
                : null}
            <h1 className="fz-auth-h">{title}</h1>
            <p className="fz-auth-p">{sub}</p>
            {mode === 'forgot'
                ? <>
                    {err ? <p className="fz-auth-err">{err}</p> : null}
                    {account
                        ? <button type="button" className="fz-auth-primary" onClick={() => { setErr(''); setPin(''); setFirst(''); setMode('set'); }}>سجّل رقم جديد على الجهاز ده</button>
                        : null}
                    {allowEscape
                        ? <button type="button" className={account ? 'fz-auth-link' : 'fz-auth-primary'} onClick={() => { clearDoor(); onUnlock(); }}>ادخل بجوجل بدل الرقم</button>
                        : null}
                    <button type="button" className="fz-auth-link" onClick={() => { setErr(''); setMode(door ? 'enter' : 'set'); }}>رجوع</button>
                </>
                : <>
                    <PinInput value={pin} onChange={(v) => { setPin(v); if (err) setErr(''); }} onComplete={complete} disabled={busy || cool > 0} />
                    {err ? <p className="fz-auth-err">{err}</p> : null}
                    <button type="button" className={pin.length === 4 && cool === 0 ? 'fz-auth-primary' : 'fz-auth-primary is-off'}
                        onClick={() => complete(pin)} disabled={pin.length !== 4 || cool > 0 || busy}>{mode === 'enter' ? 'دخول' : 'كمّل'}</button>
                    {mode === 'enter'
                        ? <button type="button" className="fz-auth-link" onClick={() => { setErr(''); setMode('forgot'); }}>نسيت الرقم؟</button>
                        : null}
                </>}
        </div>
    </div>;
}

// ── شاشة الدخول ─────────────────────────────────────────────────
export function SignInScreen({ onSignedIn, forceDoor, openDoor }: {
    onSignedIn: (a: Account) => void;
    /** يبيّن لينك الباب على طول (للمعاينة والاختبار). */
    forceDoor?: boolean;
    /** يفتح الباب على طول. */
    openDoor?: boolean;
}) {
    const known = useRef<Account | null>(loadAccount());
    const owner = known.current && known.current.role === 'admin' ? known.current : null;
    const [doorLink, setDoorLink] = useState(!!forceDoor || !!owner);
    const [door, setDoor] = useState(!!openDoor);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState<'' | 'google' | 'facebook'>('');
    const press = useRef<number | null>(null);

    // ضغطة طويلة (٠.٩ ثانية) على اسم التطبيق بتفتح الباب. مفيش أي علامة ظاهرة للاعب.
    const holdStart = () => {
        if (doorLink) return;
        press.current = window.setTimeout(() => setDoorLink(true), 900);
    };
    const holdStop = () => {
        if (press.current !== null) { window.clearTimeout(press.current); press.current = null; }
    };
    useEffect(() => () => holdStop(), []);

    const go = async (id: 'google' | 'facebook') => {
        setErr(''); setBusy(id);
        try {
            const a = toAccount(await signIn(id));
            saveAccount(a);
            onSignedIn(a);
        } catch (e) {
            setErr((e as Error).message || 'الدخول مش متاح دلوقتي.');
        } finally { setBusy(''); }
    };

    const card = <div className="fz-auth-card">
        <h1 className="fz-auth-h">ادخل بحسابك</h1>
        <p className="fz-auth-p">فريقك وتوقعاتك ونقاطك بيفضلوا معاك على أي موبايل، ومحدش يشوفهم غيرك.</p>
        {/* الأزرار بتظهر بس لما المزوّد يبقى شغال فعلاً — ممنوع زرار ميت. */}
        {authReady() ? <>
            <button type="button" className="fz-auth-btn is-google" onClick={() => go('google')} disabled={busy !== ''}>
                <GoogleMark /><span>{busy === 'google' ? 'بيفتح جوجل…' : 'الدخول بجوجل'}</span>
            </button>
            <button type="button" className="fz-auth-btn is-fb" onClick={() => go('facebook')} disabled={busy !== ''}>
                <FacebookMark /><span>{busy === 'facebook' ? 'بيفتح فيسبوك…' : 'الدخول بفيسبوك'}</span>
            </button>
        </> : null}
        {err ? <p className="fz-auth-err">{err}</p> : null}
        <p className="fz-auth-note">بناخد اسمك وإيميلك بس، ومش بننشر أي حاجة على حسابك.</p>
        {doorLink ? <button type="button" className="fz-auth-door" onClick={() => setDoor(true)}>دخول بكلمة السر</button> : null}
    </div>;

    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand" onTouchStart={holdStart} onTouchEnd={holdStop} onTouchCancel={holdStop}
                onMouseDown={holdStart} onMouseUp={holdStop} onMouseLeave={holdStop}
                onContextMenu={(e) => e.preventDefault()}>فانتزي العرب</div>
            <div className="fz-auth-sub">الدوري المصري الممتاز</div>
        </div>
        {door
            ? <>
                <div className="fz-auth-behind" aria-hidden="true">{card}</div>
                <DoorCard account={owner} onUnlock={() => { if (owner) onSignedIn(owner); else setDoor(false); }} onClose={() => setDoor(false)} />
            </>
            : card}
    </div>;
}
