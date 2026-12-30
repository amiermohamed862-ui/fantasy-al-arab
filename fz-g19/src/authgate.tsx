// ===== شاشة الدخول =====
// اللاعبين بيدخلوا بجوجل أو فيسبوك بس. تحت الزرارين فيه باب احتياطي لأمير وحده:
// «دخول بكلمة السر» — بيظهر لما يبقى الجهاز عليه حسابه (أدمن)، أو بعد ضغطة طويلة
// على اسم التطبيق فوق. الباب بيفتح بإيميله وكلمة سر، فلو جوجل أو فيسبوك وقعوا
// بيدخل عادي. مفيش أي شبكة هنا: الدخول بيروح لـauthprovider.
import React, { useEffect, useRef, useState } from 'react';
import { Account, SignInMethod, isAdmin, loadAccount, roleFor, saveAccount } from './account';
import { PROVIDER_AR, passwordDoorReady, signIn, signInWithPassword } from './authprovider';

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

function toAccount(r: { uid: string; name: string; email?: string; photo?: string; provider: SignInMethod }): Account {
    return {
        uid: r.uid, name: r.name, email: r.email, photo: r.photo,
        provider: r.provider, role: roleFor(r.email), createdAt: Date.now(),
    };
}

// ── الباب الاحتياطي: إيميل وكلمة سر ─────────────────────────────
function PasswordDoor({ known, onBack, onSignedIn }: {
    known: Account | null;
    onBack: () => void;
    onSignedIn: (a: Account) => void;
}) {
    const [email, setEmail] = useState(known?.email || '');
    const [pass, setPass] = useState('');
    const [show, setShow] = useState(false);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const ok = /.+@.+\..+/.test(email) && pass.length >= 8;
    const go = async () => {
        if (!ok || busy) return;
        setBusy(true); setErr('');
        try {
            const a = toAccount(await signInWithPassword(email.trim(), pass));
            saveAccount(a);
            onSignedIn(a);
        } catch (e) {
            setErr((e as Error).message || 'الدخول مش متاح دلوقتي.');
        } finally { setBusy(false); }
    };
    return <div className="fz-auth-card">
        <h1 className="fz-auth-h">دخول بكلمة السر</h1>
        <p className="fz-auth-p">الباب الاحتياطي لحسابك انت — لو جوجل أو فيسبوك عملوا مشكلة.</p>
        <label className="fz-auth-field">
            <span>الإيميل</span>
            <input type="email" inputMode="email" dir="ltr" autoComplete="username" value={email}
                onChange={(e) => { setEmail(e.target.value); if (err) setErr(''); }} placeholder="you@example.com" />
        </label>
        <label className="fz-auth-field">
            <span>كلمة السر</span>
            <div className="fz-door-pass">
                <input type={show ? 'text' : 'password'} dir="ltr" autoComplete="current-password" value={pass}
                    onChange={(e) => { setPass(e.target.value); if (err) setErr(''); }} placeholder="••••••••" />
                <button type="button" className="fz-door-eye" onClick={() => setShow((s) => !s)}>
                    {show ? 'إخفاء' : 'إظهار'}
                </button>
            </div>
        </label>
        {err ? <p className="fz-auth-err">{err}</p> : null}
        <button type="button" className={ok && !busy ? 'fz-auth-primary' : 'fz-auth-primary is-off'}
            onClick={go} disabled={!ok || busy}>{busy ? 'بيدخل…' : 'دخول'}</button>
        <button type="button" className="fz-auth-link" onClick={onBack}>رجوع</button>
    </div>;
}

// ── شاشة الدخول ─────────────────────────────────────────────────
export function SignInScreen({ onSignedIn, forceDoor, openDoor }: {
    onSignedIn: (a: Account) => void;
    /** يبيّن الباب الاحتياطي على طول (للمعاينة والاختبار). */
    forceDoor?: boolean;
    /** يفتح الباب الاحتياطي على طول. */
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

    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand" onTouchStart={holdStart} onTouchEnd={holdStop} onTouchCancel={holdStop}
                onMouseDown={holdStart} onMouseUp={holdStop} onMouseLeave={holdStop}
                onContextMenu={(e) => e.preventDefault()}>فانتزي العرب</div>
            <div className="fz-auth-sub">الدوري المصري الممتاز</div>
        </div>
        {door
            ? <PasswordDoor known={owner} onBack={() => setDoor(false)} onSignedIn={onSignedIn} />
            : <div className="fz-auth-card">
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
                {doorLink
                    ? <button type="button" className="fz-auth-door" onClick={() => setDoor(true)}>دخول بكلمة السر</button>
                    : null}
            </div>}
    </div>;
}

export { passwordDoorReady, isAdmin };
