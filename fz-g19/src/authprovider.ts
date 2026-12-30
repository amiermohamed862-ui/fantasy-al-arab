// ===== مكان الدخول الوحيد =====
// الشاشات بتكلّم الدوال دي بس. دلوقتي مفيش مزوّد مسجّل (Firebase لسه ما اتركّبش)،
// فأي دوسة بترجّع رسالة واضحة بدل ما تعمل حاجة وهمية.
// لما يتركّب Firebase: ملف واحد بيتعمل فيه registerProvider('google'|'facebook', ...)
// وregisterPasswordDoor(...) وبس — مفيش شاشة بتتغيّر.

import type { ProviderId, SignInMethod } from './account';

export type SignInResult = {
    uid: string;
    name: string;
    email?: string;
    photo?: string;
    provider: SignInMethod;
};

type Impl = () => Promise<SignInResult>;
/** باب أمير الاحتياطي: نفس حساب جوجل بس بإيميل وكلمة سر (Firebase: Email/Password مربوط بنفس الحساب). */
type PasswordImpl = (email: string, password: string) => Promise<SignInResult>;

const impls: Partial<Record<ProviderId, Impl>> = {};
let passwordImpl: PasswordImpl | null = null;

export function registerProvider(id: ProviderId, fn: Impl): void {
    impls[id] = fn;
}

export function registerPasswordDoor(fn: PasswordImpl): void {
    passwordImpl = fn;
}

export function providerReady(id: ProviderId): boolean {
    return !!impls[id];
}

export function authReady(): boolean {
    return providerReady('google') || providerReady('facebook');
}

export function passwordDoorReady(): boolean {
    return !!passwordImpl;
}

export const PROVIDER_AR: Record<ProviderId, string> = { google: 'جوجل', facebook: 'فيسبوك' };

export async function signIn(id: ProviderId): Promise<SignInResult> {
    const fn = impls[id];
    if (!fn) throw new Error(`الدخول ب${PROVIDER_AR[id]} لسه مش متاح.`);
    return fn();
}

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
    if (!passwordImpl) throw new Error('الدخول بكلمة السر لسه مش متاح.');
    return passwordImpl(email, password);
}

export function signOutCloud(): void {
    // Firebase signOut بيتحط هنا. مفيش حاجة دلوقتي.
}
