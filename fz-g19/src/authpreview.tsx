// معاينة شاشات الدخول (مش جزء من التطبيق المنشور): بتظهر بس على ?preview=auth
// عشان أمير يشوف الشكل قبل ما نطبّق أي حاجة. مفيش أي شبكة ولا حساب حقيقي هنا.
import React, { useState } from 'react';
import { CLUBS } from './data';

const CLUB_LABEL: Record<string, string> = {};
CLUBS.forEach((c) => { CLUB_LABEL[c.id] = c.name; });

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

// شارة الأدمن: بتظهر جنب اسمه في أي مكان اللاعبين بيشوفوه فيه.
export function AdminBadge() {
    return <span className="fz-adminbadge">أدمن</span>;
}

// ── ١) شاشة الدخول ─────────────────────────────────────────────
function SignIn() {
    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand">فانتزي العرب</div>
            <div className="fz-auth-sub">الدوري المصري الممتاز</div>
        </div>
        <div className="fz-auth-card">
            <h1 className="fz-auth-h">ادخل بحسابك</h1>
            <p className="fz-auth-p">فريقك وتوقعاتك ونقاطك بيفضلوا معاك على أي موبايل، ومحدش يشوفهم غيرك.</p>
            <button type="button" className="fz-auth-btn is-google"><GoogleMark /><span>الدخول بجوجل</span></button>
            <button type="button" className="fz-auth-btn is-fb"><FacebookMark /><span>الدخول بفيسبوك</span></button>
            <p className="fz-auth-note">بناخد اسمك وإيميلك بس، ومش بننشر أي حاجة على حسابك.</p>
            <div className="fz-auth-seehow">
                <span className="fz-auth-seehow-t">كده اسمك هيبان للاعبين</span>
                <span className="fz-auth-row">
                    <span className="fz-auth-ava" aria-hidden="true">أ</span>
                    <span className="fz-auth-rownames">
                        <span className="fz-auth-rowname">أمير محمد <AdminBadge /></span>
                        <span className="fz-auth-rowsub">صاحب التطبيق</span>
                    </span>
                </span>
            </div>
        </div>
    </div>;
}

// ── ٢) أول مرة: كلمة السر ─────────────────────────────────────
function SetPassword() {
    const [a, setA] = useState('');
    const [b, setB] = useState('');
    const short = a.length > 0 && a.length < 8;
    const diff = b.length > 0 && a !== b;
    const ok = a.length >= 8 && a === b;
    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand">فانتزي العرب</div>
            <div className="fz-auth-sub">خطوة واحدة وخلاص</div>
        </div>
        <div className="fz-auth-card">
            <h1 className="fz-auth-h">كلمة السر بتاعتك</h1>
            <p className="fz-auth-p">أول مرة بس. بعد كده كل مرة تفتح التطبيق تدخل بحسابك وتكتبها عشان تكمّل.</p>
            <label className="fz-auth-field">
                <span>كلمة السر</span>
                <input type="password" value={a} onChange={(e) => setA(e.target.value)} placeholder="٨ حروف أو أرقام على الأقل" autoComplete="new-password" />
            </label>
            <label className="fz-auth-field">
                <span>تأكيدها</span>
                <input type="password" value={b} onChange={(e) => setB(e.target.value)} placeholder="اكتبها تاني" autoComplete="new-password" />
            </label>
            {short ? <p className="fz-auth-err">كلمة السر قصيرة — ٨ حروف أو أرقام على الأقل.</p> : null}
            {diff ? <p className="fz-auth-err">الكلمتين مش زي بعض.</p> : null}
            <button type="button" className={ok ? 'fz-auth-primary' : 'fz-auth-primary is-off'}>احفظ وكمّل</button>
            <p className="fz-auth-note">كلمة السر بتاعتك انت بس — بنحفظها مشفّرة، ومش بنشوفها.</p>
        </div>
    </div>;
}

// ── ٣) قفل كلمة السر على شاشة اختيار البطولة ───────────────────
function Gate({ variant }: { variant: 'overlay' | 'inline' }) {
    const [v, setV] = useState('');
    const leagues = [
        { id: 'egypt', name: 'فانتزي مصر', sub: 'الدوري المصري الممتاز', on: true },
        { id: 'morocco', name: 'فانتزي المغرب', sub: 'دوري روشن الاحترافية', on: false },
        { id: 'saudi', name: 'فانتزي السعودية', sub: 'دوري روشن السعودي', on: false },
    ];
    const panel = <div className="fz-lp-panel">
        <div className="fz-lp-title">اختار البطولة</div>
        <div className="fz-lp-list">
            {leagues.map((l) => <div key={l.id} className={`fz-lp-card${l.id === 'egypt' ? ' is-on' : ''}${l.on ? '' : ' is-soon'}`}>
                <span className="fz-lp-name">{l.name}</span>
                <span className="fz-lp-sub">{l.sub}</span>
            </div>)}
        </div>
    </div>;
    return <div className="fz-screen fz-auth">
        <div className="fz-auth-top">
            <div className="fz-auth-brand">فانتزي العرب</div>
            <div className="fz-auth-sub">أهلاً أمير <AdminBadge /></div>
        </div>
        {variant === 'overlay'
            ? <>
                <div className="fz-auth-behind" aria-hidden="true">{panel}</div>
                <div className="fz-auth-veil">
                    <div className="fz-auth-card">
                        <h1 className="fz-auth-h">اكتب كلمة السر</h1>
                        <p className="fz-auth-p">عشان تكمّل للبطولة، اكتب كلمة السر اللي عملتها أول مرة.</p>
                        <label className="fz-auth-field">
                            <span>كلمة السر</span>
                            <input type="password" value={v} onChange={(e) => setV(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
                        </label>
                        <button type="button" className={v ? 'fz-auth-primary' : 'fz-auth-primary is-off'}>دخول</button>
                        <button type="button" className="fz-auth-link">نسيت كلمة السر؟</button>
                    </div>
                </div>
            </>
            : <>
                <div className="fz-auth-lockedbar">
                    <span className="fz-auth-lockico" aria-hidden="true">🔒</span>
                    <span className="fz-auth-locktxt">اكتب كلمة السر عشان تختار البطولة</span>
                </div>
                <label className="fz-auth-field is-inline">
                    <span>كلمة السر</span>
                    <input type="password" value={v} onChange={(e) => setV(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
                </label>
                <button type="button" className={v ? 'fz-auth-primary' : 'fz-auth-primary is-off'}>دخول</button>
                <div className="fz-auth-behind is-dim" aria-hidden="true">{panel}</div>
                <button type="button" className="fz-auth-link">نسيت كلمة السر؟</button>
            </>}
    </div>;
}

export function AuthPreview({ step }: { step: string }) {
    if (step === 'setpass') return <SignInFrame><SetPassword /></SignInFrame>;
    if (step === 'gate') return <SignInFrame><Gate variant="overlay" /></SignInFrame>;
    if (step === 'gate2') return <SignInFrame><Gate variant="inline" /></SignInFrame>;
    return <SignInFrame><SignIn /></SignInFrame>;
}

// إطار بسيط بيمنع تمرير الصفحة تحت المعاينة.
function SignInFrame({ children }: { children: React.ReactNode }) {
    return <div className="fz-app fz-auth-frame">{children}</div>;
}

export { CLUB_LABEL };
