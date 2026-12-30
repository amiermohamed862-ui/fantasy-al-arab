// معاينة شاشات الدخول (?preview=auth|setpass|gate|gate2).
// بتعرض الشاشات الحقيقية اللي في authgate بحساب تجريبي — مش نسخة تانية من الشكل،
// فاللي بيتشاف في المعاينة هو اللي هيتنشر بالحرف.
import React, { useEffect, useState } from 'react';
import { Account, hashPin } from './account';
import { PinGate, PinSetup, SignInScreen } from './authgate';
import { LeaguePicker } from './App';

const DEMO: Account = {
    uid: 'demo-owner',
    name: 'أمير محمد',
    email: 'owner@example.com',
    provider: 'google',
    role: 'admin',
    createdAt: 0,
};

export function AuthPreview({ step }: { step: string }) {
    if (step === 'setpass' || step === 'pin-set') return <Frame><PinSetup account={DEMO} onDone={() => { }} /></Frame>;
    if (step === 'gate' || step === 'gate2' || step === 'pin-gate') return <GatePreview />;
    return <Frame><SignInScreen onSignedIn={() => { }} /></Frame>;
}

// القفل الحقيقي فوق شاشة البطولة الحقيقية. الرقم في المعاينة ١٢٣٤ (بصمة PBKDF2 حقيقية).
function GatePreview() {
    const [acct, setAcct] = useState<Account | null>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => { hashPin('1234').then((p) => setAcct({ ...DEMO, pin: p })); }, []);
    return <div className="fz-app" dir="rtl" lang="ar">
        <LeaguePicker current="" onPick={() => { }} onSoon={() => { }} />
        {acct ? <PinGate account={acct} onUnlock={() => setOpen(true)} /> : null}
        {open ? <div className="fz-pin-done">الرقم صح — البطولة اتفتحت.</div> : null}
    </div>;
}

function Frame({ children }: { children: React.ReactNode }) {
    return <div className="fz-app fz-auth-frame">{children}</div>;
}
