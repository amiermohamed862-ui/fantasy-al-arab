// ===== الحساب =====
// كل لاعب عنده حساب واحد، وكل حساب له دور: لاعب أو أدمن.
// التخزين كله من هنا وبس: على الجهاز (localStorage) دلوقتي. لما يتركّب Firebase
// بنبدّل جسم loadAccount/saveAccount بالقراءة والكتابة في Firestore، وباقي التطبيق
// (الشاشات والشارة) مايتغيّرش.

export type Role = 'player' | 'admin';
export type ProviderId = 'google' | 'facebook';
export type SignInMethod = ProviderId | 'password' | 'local';

export type Account = {
    uid: string;
    name: string;
    email?: string;
    photo?: string;
    provider: SignInMethod;
    role: Role;
    createdAt: number;
};

const ACCOUNT_KEY = 'fantasy-arab.account.v1';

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

export function signOutLocal(): void {
    saveAccount(null);
}
