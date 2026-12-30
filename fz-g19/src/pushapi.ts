// إشعارات Web Push — بتوصل من السيرفر والتطبيق مقفول.
// الاشتراك نفسه بيتعمل هنا، والاستقبال في web/sw.js.
// لو دومين السيرفر اتغير، بيتغير في السطر ده وبس.
const BASE = 'https://faa-push.amiermohamed862.workers.dev';
const TOKEN_KEY = 'fantasy-arab.pushtoken.v1';
const ON_KEY = 'fantasy-arab.pushon.v1';

export type PushState = 'on' | 'off' | 'denied' | 'unsupported' | 'error';

export function pushSupported(): boolean {
    return typeof window !== 'undefined'
        && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// الإشعارات شغالة من السيرفر؟ (ساعتها التطبيق بيسكت عن إشعارات النظام عشان مايتكرروش)
export function pushActive(): boolean {
    if (!pushSupported()) return false;
    try { return localStorage.getItem(ON_KEY) === '1' && Notification.permission === 'granted'; } catch (e) { return false; }
}

export function pushToken(): string {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}

function keyBytes(base64: string): Uint8Array {
    const pad = '='.repeat((4 - (base64.length % 4)) % 4);
    const s = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(s);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

async function vapidKey(): Promise<string | null> {
    try {
        const res = await fetch(`${BASE}/vapid`, { cache: 'no-store' });
        if (!res.ok) return null;
        const data = await res.json();
        return typeof data.key === 'string' && data.key.length > 40 ? data.key : null;
    } catch (e) { return null; }
}

// لازم يتنادى من دوسة المستخدم (iOS بيرفض أي طلب إذن مش جاي من دوسة).
export async function enablePush(clubs: Record<string, string>): Promise<PushState> {
    if (!pushSupported()) return 'unsupported';
    // طلب الإذن لازم يكون أول حاجة وأول await في الدالة: iOS بيرفض الطلب لو سبقه أي await.
    let perm: NotificationPermission;
    try { perm = await Notification.requestPermission(); } catch (e) { return 'denied'; }
    if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
    const key = await vapidKey();
    if (!key) return 'error';
    try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
        }
        const res = await fetch(`${BASE}/subscribe`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                token: pushToken(), subscription: sub.toJSON(),
                tz: 'Africa/Cairo', ua: navigator.userAgent, clubs,
            }),
        });
        if (!res.ok) return 'error';
        const data = await res.json();
        if (!data || !data.token) return 'error';
        localStorage.setItem(TOKEN_KEY, String(data.token));
        localStorage.setItem(ON_KEY, '1');
        return 'on';
    } catch (e) {
        return 'error';
    }
}

export async function disablePush(): Promise<void> {
    const token = pushToken();
    try { localStorage.setItem(ON_KEY, '0'); } catch (e) { /* مش مشكلة */ }
    try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
    } catch (e) { /* الاشتراك راح مع نفسه */ }
    if (token) {
        try {
            await fetch(`${BASE}/unsubscribe`, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ token }),
            });
        } catch (e) { /* السيرفر هيقفل الاشتراك لوحده عند أول رفض */ }
    }
}

// بيرفع توقعاته للسيرفر عشان يقدر يحسب ملخص آخر اليوم والتطبيق مقفول.
// savedAt = وقت ما هو دوس «حفظ» (مش وقت الرفع) — السيرفر بيرفض أي توقع بعد القفل.
export type PickRef = { id: string; name: string; nameEn: string };
export type PickUpload = {
    home: number | null;
    away: number | null;
    first: string;
    scorers: { home: string[]; away: string[] };
    motm: string;
    commentator: string;
};
export async function syncPicks(
    picks: Record<string, PickUpload>,
    savedPicks: Record<string, boolean | number>,
    fixtures: { id: string; at: string }[],
    ref: (id: string) => PickRef | null,
): Promise<boolean> {
    const token = pushToken();
    if (!token || !pushActive()) return false;
    const byId = new Map(fixtures.map((f) => [f.id, f]));
    const out = [];
    // الماتش اللي اتحفظ من غير ما يتلمس (0-0) مبقاش له مدخل في picks، فبنمشي على
    // كل اللي اتحفظ فعلاً، وأي ماتش مالوش توقع بيتبعت فاضي زي ما هو على الشاشة.
    const ids = Array.from(new Set([...Object.keys(picks), ...Object.keys(savedPicks)]));
    for (const matchId of ids) {
        const p = picks[matchId] || { home: null, away: null, first: '', scorers: { home: [], away: [] }, motm: '', commentator: '' };
        const savedAt = Number(savedPicks[matchId] || 0);
        // بعض الماتشات معرّفها في التطبيق بـfx- قبل رقم الماتش، فبندور بالشكلين.
        const fx = byId.get(matchId) || byId.get(matchId.replace(/^fx-/, ''));
        if (!savedAt || !fx) continue;
        out.push({
            matchId,
            kickoff: Date.parse(fx.at),
            savedAt,
            pick: {
                home: p.home, away: p.away,
                first: ref(p.first) || { id: '', name: '', nameEn: '' },
                scorers: {
                    home: p.scorers.home.map((id) => ref(id)).filter(Boolean),
                    away: p.scorers.away.map((id) => ref(id)).filter(Boolean),
                },
                motm: ref(p.motm) || { id: '', name: '', nameEn: '' },
                commentator: p.commentator || '',
            },
        });
    }
    if (out.length === 0) return true;
    try {
        const res = await fetch(`${BASE}/picks`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ token, picks: out }),
        });
        return res.ok;
    } catch (e) { return false; }
}

export async function sendTestPush(): Promise<boolean> {
    const token = pushToken();
    if (!token) return false;
    try {
        const res = await fetch(`${BASE}/test`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ token }),
        });
        return res.ok;
    } catch (e) { return false; }
}

// على الآيفون الإشعارات بتشتغل بس لو التطبيق متضاف للشاشة الرئيسية من Safari.
export function needsInstallFirst(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator as unknown as { maxTouchPoints?: number }).maxTouchPoints! > 1);
    const standalone = window.matchMedia('(display-mode: standalone)').matches
        || (navigator as unknown as { standalone?: boolean }).standalone === true;
    return ios && !standalone;
}
