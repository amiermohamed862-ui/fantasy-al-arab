// ===== ملف اللاعب على الجهاز =====
// الاسم والصورة اللي بيظهروا في أول شاشة «المزيد». مفيش سيرفر للحساب لسه
// (الدخول بجوجل/فيسبوك مش موصول)، فالتخزين هنا على الجهاز بس، وبنقول ده صريح
// في الشاشة نفسها. لما الحساب يتركّب، الاسم والصورة بييجوا من الحساب (account.ts)
// والملف ده يبقى احتياطي للجهاز اللي من غير حساب.
const KEY = 'fantasy-arab.profile.v1';

export type Profile = {
    name: string;
    /** صورة صغيرة (data URL) بعد ما اتصغّرت على الجهاز — مش رابط خارجي. */
    photo?: string;
    at: number;
};

export function loadProfile(): Profile | null {
    try {
        const raw = window.localStorage.getItem(KEY);
        if (!raw) return null;
        const p = JSON.parse(raw) as Profile | null;
        if (!p || typeof p !== 'object') return null;
        const name = typeof p.name === 'string' ? p.name.slice(0, 40) : '';
        const photo = typeof p.photo === 'string' && p.photo.slice(0, 5) === 'data:' ? p.photo : undefined;
        if (!name && !photo) return null;
        return { name, photo, at: typeof p.at === 'number' ? p.at : Date.now() };
    } catch (e) { return null; }
}

export function saveProfile(p: Profile | null): void {
    try {
        if (!p || (!p.name && !p.photo)) { window.localStorage.removeItem(KEY); return; }
        window.localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) { /* التخزين مقفول: الملف بيفضل في الذاكرة بس */ }
}
