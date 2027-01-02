// ===== الريفريش بالسحب: أساسي في التطبيق (أمير، ١ يناير) — في كل الشاشات =====
// السحب من فوق الشاشة (وإحنا في أول الصفحة) بيسأل عن ملف البيانات من جديد.
// لو فيه توليد أحدث: بنحفظ التاب والـscroll وبنعمل reload — وكل تعديلات الفريق محفوظة
// على الجهاز أصلاً (fantasy-arab.squad.v1)، فمفيش شغل بيضيع.
// لو مفيش جديد: رسالة قصيرة والبيانات اللي على الشاشة زي ما هي.
// لو الشبكة وقعت: السبب الحقيقي بيظهر ومفيش أي مسح للشاشة.
import React, { useEffect, useRef, useState } from 'react';
import { DATA_GENERATED_AT } from './data';

const TAB_KEY = 'faa.refresh.tab';
const SCROLL_KEY = 'faa.refresh.scroll';
const THRESHOLD = 64;

type Phase = 'idle' | 'pull' | 'run' | 'done' | 'fail';

// بنقرا ملف البيانات الجديد من غير ما نلمس التطبيق: بنفكّه في window وهمي وبناخد التاريخ.
export function generatedAtFrom(text: string): string {
    try {
        const fake: any = {};
        // الملف بناعنا: window.__LIVE__=JSON.parse("…")
        new Function('window', text)(fake);
        return String(fake.__LIVE__?.generatedAt || '');
    } catch (e) {
        return '';
    }
}

export async function fetchNewerData(): Promise<{ ok: boolean; newer: boolean; message: string }> {
    try {
        const res = await fetch('/data/liveData.js?v=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return { ok: false, newer: false, message: `تعذّر التحديث (${res.status})` };
        const text = await res.text();
        const at = generatedAtFrom(text);
        if (!at) return { ok: false, newer: false, message: 'ملف البيانات مش مفهوم' };
        return { ok: true, newer: at !== DATA_GENERATED_AT, message: at };
    } catch (e) {
        return { ok: false, newer: false, message: 'مفيش نت — البيانات اللي على الشاشة زي ما هي' };
    }
}

function reloadWithState() {
    try {
        const el = document.querySelector('[data-tab][aria-current="page"]') as HTMLElement | null;
        const tab = el ? el.getAttribute('data-tab') : '';
        if (tab) sessionStorage.setItem(TAB_KEY, tab);
        sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY || 0)));
    } catch (e) { /* التخزين مقفول: بنعمل reload عادي */ }
    window.location.reload();
}

// بترجّع التاب اللي كان مفتوح وقت الريفريش (لو فيه).
export function refreshTab(): string {
    try { return sessionStorage.getItem(TAB_KEY) || ''; } catch (e) { return ''; }
}
// وبترجّع مكان الـscroll القديم، وتشيله بعد أول استخدام.
export function takeRefreshScroll(): number {
    try {
        const v = sessionStorage.getItem(SCROLL_KEY);
        sessionStorage.removeItem(SCROLL_KEY);
        sessionStorage.removeItem(TAB_KEY);
        return v ? Number(v) || 0 : 0;
    } catch (e) { return 0; }
}

export function PullRefresh() {
    const [phase, setPhase] = useState<Phase>('idle');
    const [msg, setMsg] = useState('');
    const [dist, setDist] = useState(0);
    const busy = useRef(false);
    const hideTimer = useRef(0);

    useEffect(() => {
        let startY = 0;
        let active = false;
        let pull = 0;

        const reset = () => { active = false; pull = 0; setDist(0); setPhase('idle'); };
        const flash = (p: Phase, text: string, ms: number) => {
            setPhase(p); setMsg(text);
            if (hideTimer.current) window.clearTimeout(hideTimer.current);
            hideTimer.current = window.setTimeout(() => { setPhase('idle'); setMsg(''); }, ms);
        };

        const run = async () => {
            if (busy.current) return;
            busy.current = true;
            setPhase('run'); setMsg('بنحدّث البيانات…');
            const r = await fetchNewerData();
            busy.current = false;
            if (!r.ok) { flash('fail', r.message, 2600); return; }
            if (r.newer) { setMsg('فيه بيانات جديدة — بنحدّث'); reloadWithState(); return; }
            flash('done', 'البيانات محدّثة ✓', 1400);
        };

        // اللوحة والبوابات والشيتس بتعمل سكرول بنفسها جوه الكارت بتاعها، والسحب فيها
        // مكانش بيوصلها لأن الصفحة نفسها عند scrollY = 0 (ده اللي كان بيخلي التاتش واقف
        // في لوحة التحكم — شكوى أمير ١/١). فبنقفل السحب-للتحديث جوه أي طبقة فوق الشاشة.
        const OVERLAY_SEL = '.fz-adm-wrap,.fz-bio-veil,.fz-auth-veil,.fz-pk,.fz-sheet,.fz-clip-layer,[role="dialog"],[role="menu"],[aria-modal="true"]';
        const inOverlay = (t: EventTarget | null) => {
            const el = t as HTMLElement | null;
            return !!(el && typeof el.closest === 'function' && el.closest(OVERLAY_SEL));
        };
        const onStart = (e: TouchEvent) => {
            if (busy.current) return;
            if (window.scrollY > 0) return;
            if (inOverlay(e.target)) return;
            if (!e.touches || e.touches.length !== 1) return;
            startY = e.touches[0].clientY;
            active = true; pull = 0;
        };
        const onMove = (e: TouchEvent) => {
            if (!active || busy.current) return;
            if (window.scrollY > 0 || inOverlay(e.target)) { reset(); return; }
            const dy = (e.touches[0]?.clientY ?? 0) - startY;
            if (dy <= 0) { if (pull) reset(); return; }
            pull = Math.min(110, dy * 0.55);
            setDist(pull);
            setPhase('pull');
            if (e.cancelable) e.preventDefault();
        };
        const onEnd = () => {
            if (!active) return;
            const reached = pull >= THRESHOLD;
            active = false;
            if (reached) { setDist(0); run(); return; }
            reset();
        };

        window.addEventListener('touchstart', onStart, { passive: true });
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', onEnd, { passive: true });
        window.addEventListener('touchcancel', reset, { passive: true });
        return () => {
            window.removeEventListener('touchstart', onStart);
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', onEnd);
            window.removeEventListener('touchcancel', reset);
            if (hideTimer.current) window.clearTimeout(hideTimer.current);
        };
    }, []);

    // بعد أول رسم: فحص هادي في الخلفية. لو مفيش نت بنقول إن اللي على الشاشة نسخة محفوظة،
    // ولو فيه توليد أحدث بنقول إن فيه تحديث مستني سحبة. مفيش أي مسح أو إعادة تحميل لوحدها.
    const [stale, setStale] = useState(false);
    const [pending, setPending] = useState(false);
    useEffect(() => {
        let dead = false;
        const t = window.setTimeout(async () => {
            const r = await fetchNewerData();
            if (dead) return;
            if (!r.ok) { setStale(true); return; }
            setStale(false);
            if (r.newer) setPending(true);
        }, 1500);
        const online = () => setStale(false);
        window.addEventListener('online', online);
        return () => { dead = true; window.clearTimeout(t); window.removeEventListener('online', online); };
    }, []);

    const visible = phase !== 'idle';
    const text = phase === 'pull' ? (dist >= THRESHOLD ? 'سيب عشان تحدّث' : 'اسحب لتحت للتحديث') : msg;
    if (!visible && (stale || pending)) {
        return <div className={`fz-refresh is-on is-note${stale ? ' is-stale' : ''}`} role="status" aria-live="polite">
            <span className="fz-refresh-dot" aria-hidden="true" />
            <span className="fz-refresh-txt">{stale ? 'نسخة محفوظة — مفيش نت' : 'فيه تحديث — اسحب لتحت'}</span>
        </div>;
    }
    return <div className={`fz-refresh${visible ? ' is-on' : ''}${phase === 'pull' ? ' is-pull' : ''}${phase === 'run' ? ' is-run' : ''}`}
        style={phase === 'pull' ? { transform: `translate(-50%, ${Math.min(56, dist)}px)` } : undefined}
        aria-live="polite" role="status">
        <span className="fz-refresh-dot" aria-hidden="true" />
        <span className="fz-refresh-txt">{text}</span>
    </div>;
}
