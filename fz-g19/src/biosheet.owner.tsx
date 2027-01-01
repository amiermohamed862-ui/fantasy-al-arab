// ===== بوابة البصمة (نسخة المالك ١ بس) =====
// المدخل: ضغطة مطولة على تاب «المزيد». الشاشة بتطلب بصمة الإصبع لو الجهاز بيدعمها،
// وبعدها الباسورد. لو مفيش بصمة، أو المستخدم لغاها، أو حسّاس البصمة رفض —
// زرار «دخول بالباسورد» بيفتح عادي. البوابة عمرها ما تقفل الطريق على أمير.
//
// أمانة: التحقق هنا على الجهاز نفسه (WebAuthn + حسّاس البصمة في الجهاز)، مش على
// سيرفر. يعني بيمنع اللي شايل الموبايل من غير صباعه، لكن القفل الحقيقي هو الباسورد
// اللي في AdminGate — والاتنين بيتطلبوا ورا بعض.
import React, { useEffect, useRef, useState } from 'react';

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

type Phase = 'check' | 'wait' | 'ok' | 'none' | 'failed';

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

export function BioGate({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
    const [phase, setPhase] = useState<Phase>('check');
    const [note, setNote] = useState('بنشوف حسّاس البصمة في الجهاز…');
    const alive = useRef(true);
    const ran = useRef(false);

    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; };
    }, []);

    const run = async () => {
        setPhase('wait');
        setNote('حطّ صباعك على حسّاس البصمة…');
        const ok = await bioSupported();
        if (!alive.current) return;
        if (!ok) {
            setPhase('none');
            setNote('الجهاز أو المتصفح ده مبيوفرش بصمة للتطبيق. الباسورد هو اللي هيفتح.');
            return;
        }
        const id = savedId();
        const passed = id ? await bioVerify(id) : await bioRegister();
        if (!alive.current) return;
        if (passed) {
            setPhase('ok');
            setNote('تم ✓ — فاضل الباسورد.');
            window.setTimeout(() => { if (alive.current) onPass(); }, 320);
            return;
        }
        setPhase('failed');
        setNote('البصمة ما تمّتش. جرّب تاني، أو ادخل بالباسورد.');
    };

    useEffect(() => {
        if (ran.current) return;
        ran.current = true;
        run();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const title = phase === 'ok' ? 'البصمة تمام' : 'بصمة الإصبع';

    return <div className="fz-auth-veil fz-bio-veil" dir="rtl" lang="ar" role="dialog" aria-modal="true" aria-label="بوابة البصمة">
        <div className="fz-auth-card fz-bio-card">
            <button type="button" className="fz-bio-x" onClick={onClose} aria-label="إلغاء">✕</button>
            <div className="fz-bio-art"><FingerMark on={phase === 'ok'} waiting={phase === 'wait'} /></div>
            <h1 className="fz-auth-h">{title}</h1>
            <p className="fz-auth-p">{note}</p>
            {phase === 'wait' ? <p className="fz-bio-wait" aria-hidden="true"><span /><span /><span /></p> : null}
            {phase === 'failed' || phase === 'none'
                ? <button type="button" className="fz-auth-primary" onClick={onPass}>دخول بالباسورد</button>
                : phase === 'ok'
                    ? <button type="button" className="fz-auth-primary" onClick={onPass}>كمّل للباسورد</button>
                    : null}
            {phase === 'failed'
                ? <button type="button" className="fz-bio-retry" onClick={() => { setPhase('check'); run(); }}>جرّب البصمة تاني</button>
                : null}
            {phase === 'wait'
                ? <button type="button" className="fz-bio-retry" onClick={onPass}>مش عارف أستخدم البصمة — الباسورد</button>
                : null}
            <p className="fz-bio-foot">البصمة دي على جهازك انت بس، مش على سيرفر. الباسورد هو القفل الحقيقي.</p>
        </div>
    </div>;
}
