// معاينة شاشات الدخول (?preview=auth|door|gate|setpass|other).
// بتركّب الشاشات الحقيقية: gate/other بيعرضوا التطبيق نفسه بالكارت فوقه.
import React, { useEffect, useState } from 'react';
import { Account } from './account';
import { App } from './App';
import { SignInScreen } from './authgate';
import { clearDoor, device, registerDoor } from './door';

const DOOR_KEY = 'fantasy-arab.door.v1';
const ACCOUNT_KEY = 'fantasy-arab.account.v1';

const DEMO: Account = {
    uid: 'demo-owner', name: 'أمير محمد', email: 'owner@example.com',
    provider: 'google', role: 'admin', createdAt: 0,
};

function seedOwner() {
    try { window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(DEMO)); } catch (e) { /* مقفول */ }
}

export function AuthPreview({ step }: { step: string }) {
    const frame = (node: React.ReactNode) => <div className="fz-app fz-auth-frame">{node}</div>;
    if (step === 'gate') return <Seeded mode="mine" />;
    if (step === 'other') return <Seeded mode="other" />;
    if (step === 'setpass' || step === 'pin-set') return <Seeded mode="none" />;
    if (step === 'door') return frame(<SignInScreen onSignedIn={() => { }} forceDoor />);
    return frame(<SignInScreen onSignedIn={() => { }} />);
}

// بجهّز الحالة الأول (حساب + سجل باب على الجهاز ده أو على جهاز تاني) وبعدين بعرض التطبيق الحقيقي.
function Seeded({ mode }: { mode: 'mine' | 'other' | 'none' }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        (async () => {
            seedOwner();
            clearDoor();
            if (mode !== 'none') {
                await registerDoor('1234', DEMO.name);
                if (mode === 'other') {
                    try {
                        const raw = window.localStorage.getItem(DOOR_KEY);
                        const d = raw ? JSON.parse(raw) : null;
                        if (d) {
                            window.localStorage.setItem(DOOR_KEY, JSON.stringify({
                                ...d,
                                deviceId: `other-${device().id.slice(0, 6)}`,
                                deviceLabel: 'RMX3834 · أندرويد 13 · Chrome',
                            }));
                        }
                    } catch (e) { /* مش مهم */ }
                }
            }
            setReady(true);
        })();
    }, [mode]);
    if (!ready) return <div className="fz-auth-frame" />;
    // أول مرة: مفيش سجل، فالتسجيل بيتم من شاشة الدخول (لينك الباب) وبعدها الكارت بيقف على البطولة.
    if (mode === 'none') return <div className="fz-app fz-auth-frame"><SignInScreen onSignedIn={() => { }} forceDoor openDoor /></div>;
    return <App />;
}
