// ===== وضع «حدّد مكان» للمساحة الإعلانية (نسخة ١) =====
// أمير بيدوس «حدّد مكان في التطبيق» → اللوحة بتقفل → شريط فوق الشاشة بيقول إنه في وضع
// التحديد → بيدوس ضغطة مطولة في أي مكان → بناخد العنصر اللي تحت صباعه ونحفظ مكانه،
// والإعلان بيتحط بعده في نفس الترتيب (بينزل مع المحتوى، مش فوقه).
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { adsList, freeAds, saveAds, type Ad } from './ads';
import { AdView } from './adview';

export const PLACING_KEY = 'fantasy-arab.ads.placing.v1';

export function placingId(): string {
    try { return window.localStorage.getItem(PLACING_KEY) || ''; } catch (e) { return ''; }
}

export function setPlacing(id: string): void {
    try {
        if (id) window.localStorage.setItem(PLACING_KEY, id);
        else window.localStorage.removeItem(PLACING_KEY);
    } catch (e) { /* مقفول */ }
}

// مسار CSS للعنصر اللي تحت الصباع: سلسلة nth-of-type لحد body.
function pathOf(el: Element | null): string {
    // نطلع لحد ما نوصل لعنصر ابن مباشر لشاشة التطبيق، عشان المساحة تنزل في الترتيب
    // بين البلوكات، مش جوه صف أو سطر.
    // بنطلع لحد أول عنصر «بلوك» (div/section/li/tr/button/a) — صف في جدول أو سطر في
    // قايمة — عشان المساحة تنزل بين العناصر زي ما هو داس بالظبط.
    const BLOCK = ['DIV', 'SECTION', 'LI', 'TR', 'BUTTON', 'A', 'ARTICLE'];
    let anchor: Element | null = el;
    while (anchor && anchor.parentElement && !anchor.parentElement.classList.contains('fz-screen')
        && BLOCK.indexOf(anchor.tagName) < 0) {
        anchor = anchor.parentElement;
    }
    const parts: string[] = [];
    let cur: Element | null = anchor;
    let guard = 0;
    while (cur && cur !== document.body && guard < 8) {
        const tag = cur.tagName.toLowerCase();
        const parent = cur.parentElement;
        if (!parent) break;
        let i = 0;
        const kids = Array.from(parent.children);
        for (let k = 0; k < kids.length; k++) { if (kids[k] === cur) { i = k + 1; break; } }
        parts.unshift(`${tag}:nth-child(${i})`);
        cur = parent;
        guard++;
    }
    return parts.length ? 'body>' + parts.join('>') : '';
}

// شريط الوضع فوق الشاشة + التقاط الضغطة المطولة.
export function PlaceBar({ tab, onPlaced }: { tab: string; onPlaced: (msg: string) => void }) {
    const [id, setId] = useState(() => placingId());

    useEffect(() => {
        const sync = () => setId(placingId());
        window.addEventListener('fz-place-changed', sync);
        return () => window.removeEventListener('fz-place-changed', sync);
    }, []);

    useEffect(() => {
        if (!id) return;
        let timer = 0;
        const start = (e: TouchEvent) => {
            if (!e.touches || e.touches.length !== 1) return;
            const x = e.touches[0].clientX;
            const y = e.touches[0].clientY;
            timer = window.setTimeout(() => {
                const el = document.elementFromPoint(x, y);
                const sel = pathOf(el);
                if (!sel) { onPlaced('مقدرتش أحدد المكان ده — جرّب على حتة تانية.'); return; }
                const list = adsList();
                const ad = list.find((a) => a.id === id);
                if (!ad) { setPlacing(''); window.dispatchEvent(new Event('fz-place-changed')); return; }
                const next: Ad = { ...ad, on: true, place: 'free', free: { sel, tab } };
                saveAds(list.map((a) => (a.id === id ? next : a)));
                setPlacing('');
                window.dispatchEvent(new Event('fz-place-changed'));
                window.dispatchEvent(new Event('fz-ads-changed'));
                onPlaced('المساحة الإعلانية اتحطت هنا.');
            }, 650);
        };
        const cancel = () => { if (timer) { window.clearTimeout(timer); timer = 0; } };
        document.addEventListener('touchstart', start, { passive: true });
        document.addEventListener('touchend', cancel);
        document.addEventListener('touchmove', cancel);
        return () => {
            cancel();
            document.removeEventListener('touchstart', start);
            document.removeEventListener('touchend', cancel);
            document.removeEventListener('touchmove', cancel);
        };
    }, [id, tab, onPlaced]);

    if (!id) return null;
    return <div className="fz-place-bar" role="status">
        <span>وضع تحديد المكان: دوس ضغطة مطولة في أي مكان في التطبيق.</span>
        <button type="button" onClick={() => { setPlacing(''); window.dispatchEvent(new Event('fz-place-changed')); }}>إلغاء</button>
    </div>;
}

// المساحات الحرة: بتتحط بعد العنصر المحفوظ في نفس التاب.
export function FreeAdSlots({ tab, version }: { tab: string; version?: number }) {
    const [bump, setBump] = useState(0);
    useEffect(() => {
        const on = () => setBump((n) => n + 1);
        window.addEventListener('fz-ads-changed', on);
        return () => window.removeEventListener('fz-ads-changed', on);
    }, []);
    useEffect(() => {
        const hosts: HTMLElement[] = [];
        const roots: Array<ReturnType<typeof createRoot>> = [];
        const list = freeAds(tab);
        list.forEach((ad) => {
            const sel = ad.free ? ad.free.sel : '';
            if (!sel) return;
            let anchor: Element | null = null;
            try { anchor = document.querySelector(sel); } catch (e) { anchor = null; }
            if (!anchor || !anchor.parentElement) return;
            const host = document.createElement('div');
            host.className = 'fz-ad-slot fz-ad-free';
            host.setAttribute('data-adfree', ad.id);
            anchor.parentElement.insertBefore(host, anchor.nextSibling);
            const root = createRoot(host);
            root.render(<AdView ad={ad} />);
            hosts.push(host);
            roots.push(root);
        });
        return () => {
            roots.forEach((r) => { try { r.unmount(); } catch (e) { /* خلاص */ } });
            hosts.forEach((h) => h.remove());
        };
    }, [tab, version, bump]);
    return null;
}
