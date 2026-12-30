// ===== الحساب =====
// كل لاعب عنده حساب واحد، وكل حساب له دور: لاعب أو أدمن.
// التخزين كله من هنا وبس: على الجهاز (localStorage) دلوقتي. لما يتركّب Firebase
// بنبدّل جسم loadAccount/saveAccount بالقراءة والكتابة في Firestore، وباقي التطبيق
// (الشاشات والشارة والقفل) مايتغيّرش.

export type Role = 'player' | 'admin';
export type ProviderId = 'google' | 'facebook';
export type Pin = { salt: string; hash: string; at: number; weak?: boolean };
export type Account = {
    uid: string;
    name: string;
    email?: string;
    photo?: string;
    provider: ProviderId | 'local';
    role: Role;
    createdAt: number;
    /** قفل الجهاز: ٤ أرقام. بنحفظ الملح والبصمة بس، مش الرقم نفسه. */
    pin?: Pin;
};

const ACCOUNT_KEY = 'fantasy-arab.account.v1';
const UNLOCK_KEY = 'fantasy-arab.unlocked.v1';

// الإيميلات اللي بتاخد دور أدمن من غير سيرفر. فاضية عن قصد: الدور الحقيقي هييجي من
// مستند الحساب لما يتركّب Firebase. أول ما نعرف الإيميل اللي أمير هيدخل بيه،
// بنحطه هنا في سطر واحد وبس.
export const OWNER_EMAILS: string[] = [];

export function roleFor(email?: string): Role {
    if (!email) return 'player';
    const e = email.trim().toLowerCase();
    return OWNER_EMAILS.some((o) => o.trim().toLowerCase() === e) ? 'admin' : 'player';
}

export function isAdmin(a: Account | null | undefined): boolean {
    return !!a && a.role === 'admin';
}

export function loadAccount(): Account | null {
    try {
        const raw = window.localStorage.getItem(ACCOUNT_KEY);
        if (!raw) return null;
        const a = JSON.parse(raw) as Account | null;
        if (!a || typeof a !== 'object' || !a.uid) return null;
        return { ...a, role: a.role === 'admin' ? 'admin' : 'player' };
    } catch (e) { return null; }
}

export function saveAccount(a: Account | null): void {
    try {
        if (!a) { window.localStorage.removeItem(ACCOUNT_KEY); return; }
        window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
    } catch (e) { /* التخزين مقفول: الحساب بيفضل في الجلسة بس */ }
}

// ── القفل: ٤ أرقام ───────────────────────────────────────────────
// بنحسب PBKDF2-SHA256 على الرقم مع ملح عشوائي. ده مش سر قوي زي كلمة سر حساب،
// بس معناه إن الرقم مش متخزّن نص صريح على الجهاز.
const ITERATIONS = 120000;

function toB64(bytes: Uint8Array): string {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
}

function fromB64(s: string): Uint8Array {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function randomSalt(): string {
    const b = new Uint8Array(16);
    const c = (window.crypto || {} as Crypto);
    if (c.getRandomValues) c.getRandomValues(b);
    else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    return toB64(b);
}

async function pbkdf2(pin: string, salt: Uint8Array): Promise<string | null> {
    try {
        const subtle = (window.crypto || {} as Crypto).subtle;
        if (!subtle) return null;
        const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
        const bits = await subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, key, 256);
        return toB64(new Uint8Array(bits));
    } catch (e) { return null; }
}

// احتياطي: الصفحة مفتوحة على http مش آمن (مفيش crypto.subtle). بنعلّم البصمة weak
// وبنقولها في التقرير، مش بنسيبها ساكت.
function weakHash(pin: string, salt: string): string {
    let h = 2166136261;
    const s = `${salt}:${pin}`;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return `w${h.toString(16)}`;
}

export async function hashPin(pin: string): Promise<Pin> {
    const salt = randomSalt();
    const hash = await pbkdf2(pin, fromB64(salt));
    if (hash) return { salt, hash, at: Date.now() };
    return { salt, hash: weakHash(pin, salt), at: Date.now(), weak: true };
}

export async function verifyPin(a: Account | null | undefined, pin: string): Promise<boolean> {
    if (!a || !a.pin) return false;
    if (a.pin.weak) return weakHash(pin, a.pin.salt) === a.pin.hash;
    const hash = await pbkdf2(pin, fromB64(a.pin.salt));
    return !!hash && hash === a.pin.hash;
}

export function hasPin(a: Account | null | undefined): boolean {
    return !!a && !!a.pin;
}

// ── الجلسة: القفل بيرجع مع كل فتحة للتطبيق ──────────────────────
export function sessionUnlocked(): boolean {
    try { return window.sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch (e) { return false; }
}

export function markUnlocked(on: boolean): void {
    try {
        if (on) window.sessionStorage.setItem(UNLOCK_KEY, '1');
        else window.sessionStorage.removeItem(UNLOCK_KEY);
    } catch (e) { /* مقفول */ }
}

export function signOutLocal(): void {
    saveAccount(null);
    markUnlocked(false);
}
