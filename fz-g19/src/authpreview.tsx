// معاينة شاشات الدخول (?preview=auth|door|pass).
// بتعرض الشاشة الحقيقية اللي في authgate — مش نسخة تانية من الشكل.
import React from 'react';
import { SignInScreen } from './authgate';

export function AuthPreview({ step }: { step: string }) {
    const frame = (node: React.ReactNode) => <div className="fz-app fz-auth-frame">{node}</div>;
    if (step === 'pass') return frame(<SignInScreen onSignedIn={() => { }} forceDoor openDoor />);
    if (step === 'door') return frame(<SignInScreen onSignedIn={() => { }} forceDoor />);
    // خطوات المعاينة القديمة: مفيش قفل على البطولة خلاص، فبترجع لشاشة الدخول.
    return frame(<SignInScreen onSignedIn={() => { }} />);
}
