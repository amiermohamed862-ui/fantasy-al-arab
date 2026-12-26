// إشعارات النظام (شريط إشعارات الأندرويد) — عن طريق service worker، مش new Notification.
// على أندرويد، new Notification من الصفحة مش بتظهر في الشريط؛ showNotification من
// registration هي اللي بتظهر. الإشعار بيتطلب مرة واحدة بإذن من المستخدم.
import type { MatchAlert } from './alerts';
import { bannerFor } from './banner';

const ICON = '/icons/icon-192.png';
const BADGE = '/icons/icon-96.png';
const SEEN_KEY = 'fantasy-arab.notified.v1';

export function notificationsSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
}

export function notificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
    if (!notificationsSupported()) return 'unsupported';
    return Notification.permission as 'granted' | 'denied' | 'default';
}

// بيطلب الإذن — لازم يتنادى من دوسة المستخدم (زرار)، مش تلقائي.
export async function askNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
    if (!notificationsSupported()) return 'unsupported';
    try {
        const res = await Notification.requestPermission();
        return res as 'granted' | 'denied' | 'default';
    } catch (e) {
        return notificationPermission();
    }
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
    try {
        if (!('serviceWorker' in navigator)) return null;
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) return reg;
        return await navigator.serviceWorker.ready;
    } catch (e) {
        return null;
    }
}

function seenIds(): string[] {
    try {
        const raw = localStorage.getItem(SEEN_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
}

function markSeen(id: string) {
    try {
        const list = seenIds();
        list.push(id);
        localStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-120)));
    } catch (e) { /* التخزين ممنوع: الإشعار نفسه مش متأثر */ }
}

function title(a: MatchAlert): string {
    if (a.kind === 'goal') return 'فانتزي العرب · هدف';
    if (a.kind === 'final') return 'فانتزي العرب · النتيجة النهائية';
    if (a.kind === 'pred') return 'فانتزي العرب · توقعاتك';
    return 'فانتزي العرب · ضربة البداية';
}

function body(a: MatchAlert): string {
    const parts = [a.teams, a.score, a.line].filter((x) => x && String(x).trim() !== '');
    return parts.join(' · ');
}

// بيبعت إشعار النظام لنفس الحدث مرة واحدة بس. بيرجع true لو اتبعت فعلًا.
export async function notifyMatchAlert(a: MatchAlert): Promise<boolean> {
    if (!notificationsSupported() || Notification.permission !== 'granted') return false;
    if (seenIds().indexOf(a.id) >= 0) return false;
    const reg = await registration();
    if (!reg) return false;
    try {
        // صورة كبيرة بالتصميم (بانر بألوان النادي) — لو الرسم فشل، الإشعار يطلع نص بس.
        const image = await bannerFor(a);
        await reg.showNotification(title(a), {
            body: body(a),
            icon: ICON,
            badge: BADGE,
            ...(image ? { image } : {}),
            tag: a.id,                 // نفس الحدث = إشعار واحد، بيستبدل نفسه لو اتكرر
            renotify: false,
            data: { tab: a.kind === 'pred' ? 'mine' : 'points', id: a.id },
        });
        markSeen(a.id);
        return true;
    } catch (e) {
        return false;
    }
}
