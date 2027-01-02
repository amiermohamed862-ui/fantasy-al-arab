// ===== تحديد مساحة (نسخة المالك ١ بس) =====
// وضع تعديل جوه التطبيق نفسه: بتسحب إطار حوالين أي حاجة على الشاشة (زي مربع الزوم في
// الكاميرا)، وبعدين تختار: تمسحها، تمسح الخانة اللي حوالينها، تنقلها، تكبّرها/تصغّرها،
// تنقلها لمكان تاني، أو تعلّمها.
// كل تعديل بيتحفظ على الجهاز (localStorage) وبينطبق على طول، ومعاه «تراجع» و«رجّع الأصل».
//
// إزاي بيتطبق من غير ما نلمس كود الشاشات: كل تعديل بيتحوّل لقاعدة CSS على مسار العنصر
// نفسه (والنقل لمكان تاني بيتعمل بتحريك العنصر نفسه في الشجرة)، والقواعد بتتحقن في <style>
// واحد. React لما يعيد الرسم مابيلمسش الـCSS، فالتعديل بيفضل شغال.
// أمانة: مسار العنصر بيتحقق منه بالنص المحفوظ قبل ما القاعدة تتطبق — لو الشاشة اتغيّرت
// والقاعدة بقت بتصطاد عنصر تاني، التعديل بيتخطّى وما بيتطبقش.

import React, { useEffect, useRef, useState } from 'react';
import { adsList, type Ad } from './ads';

const KEY = 'fantasy-arab.clips.v1';
const CSS_ID = 'fz-clip-css';
const AR = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n: number | string) => String(n).replace(/\d/g, (d) => AR[Number(d)]);

export type ClipKind = 'hide' | 'move' | 'mark' | 'scale' | 'relocate' | 'blank' | 'ad' | 'font' | 'text' | 'word';

// مقاسات «المساحة الفاضية» — كل مقاس ليه معاينة بنسبه الحقيقية
const SIZES = [
    { id: 'line', name: 'سطر', w: -1, h: 48, bw: 116, bh: 15 },
    { id: 'banner', name: 'بانر', w: -1, h: 120, bw: 116, bh: 36 },
    { id: 'tall', name: 'طويل', w: -1, h: 240, bw: 116, bh: 62 },
    { id: 'square', name: 'مربع', w: 160, h: 160, bw: 54, bh: 54 },
] as const;
export type Clip = {
    id: string;
    kind: ClipKind;
    /** مسار العنصر من body لتحت */
    sel: string;
    /** أول جزء من نص العنصر — بيتحقق منه قبل التطبيق */
    text: string;
    dx?: number;
    dy?: number;
    sx?: number;
    sy?: number;
    /** للنقل لمكان تاني: مسار المكان اللي بيتحط جنبه */
    destSel?: string;
    destText?: string;
    /** للمساحة الفاضية: العرض (px، أو -1 = عرض الشاشة) والطول */
    w?: number;
    h?: number;
    /** للكلام: نسبة الحجم (1 = الأصل) */
    fs?: number;
    /** للكلام الجديد: النص + مكانه في الصفحة */
    body?: string;
    px?: number;
    py?: number;
    /** لكلمة جوه عنصر: رقمها والنص بتاعها */
    wi?: number;
    word?: string;
    at: number;
};

function read(): Clip[] {
    try {
        const raw = window.localStorage.getItem(KEY);
        const list = raw ? JSON.parse(raw) : null;
        return Array.isArray(list) ? list.filter((c) => c && typeof c.sel === 'string' && c.kind) : [];
    } catch (e) { return []; }
}

function write(list: Clip[]): boolean {
    try { window.localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

export function loadClips(): Clip[] { return read(); }
export function clipCount(): number { return read().length; }

function newId(): string {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function addClip(c: Omit<Clip, 'id' | 'at'>): boolean {
    snapshot();
    const list = read();
    // نفس العنصر + نفس النوع: بنحدّثه بدل ما نكرّره (النقل والحجم بيتجمعوا).
    const i = list.findIndex((x) => x.sel === c.sel && x.kind === c.kind);
    if (i >= 0) {
        if (c.kind === 'move') {
            list[i] = { ...list[i], dx: (list[i].dx || 0) + (c.dx || 0), dy: (list[i].dy || 0) + (c.dy || 0), at: Date.now() };
        } else if (c.kind === 'relocate') {
            list[i] = { ...list[i], destSel: c.destSel, destText: c.destText, at: Date.now() };
        } else {
            list[i] = { ...list[i], ...c, at: Date.now() };
        }
        return write(list);
    }
    list.push({ ...c, id: newId(), at: Date.now() });
    return write(list);
}

// ستاك تراجع حقيقي: كل تعديل بيحفظ صورة كاملة للحالة اللي قبله،
// فـ«تراجع» بيرجّع خطوة ورا خطوة (لحد ٣٠ خطوة) مش خطوة واحدة بس.
const HKEY = 'fantasy-arab.clips.hist.v1';
function readHist(): string[] {
    try {
        const raw = window.localStorage.getItem(HKEY);
        const list = raw ? JSON.parse(raw) : null;
        return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
    } catch (e) { return []; }
}
function writeHist(h: string[]): void {
    try { window.localStorage.setItem(HKEY, JSON.stringify(h.slice(-30))); } catch (e) { /* مقفول */ }
}
function snapshot(): void {
    const h = readHist();
    h.push(JSON.stringify(read()));
    writeHist(h);
}

export function undoSteps(): number { return readHist().length; }

export function undoClip(): boolean {
    const h = readHist();
    const prev = h.pop();
    if (prev === undefined) return false;
    writeHist(h);
    try { write(JSON.parse(prev) as Clip[]); } catch (e) { return false; }
    return true;
}

export function resetClips(): void { snapshot(); write([]); }

// ── مسار العنصر ────────────────────────────────────────────────
function pathOf(el: Element): string {
    const parts: string[] = [];
    let cur: Element | null = el;
    while (cur && cur !== document.body && cur.nodeType === 1) {
        const parent: Element | null = cur.parentElement;
        if (!parent) break;
        const idx = Array.prototype.indexOf.call(parent.children, cur) + 1;
        parts.unshift(`${cur.tagName.toLowerCase()}:nth-child(${idx})`);
        cur = parent;
    }
    return parts.length ? 'body > ' + parts.join(' > ') : '';
}

function safeQuery(sel: string): HTMLElement | null {
    try {
        const el = document.querySelector(sel);
        return el instanceof HTMLElement ? el : null;
    } catch (e) { return null; }
}

// ── تطبيق التعديلات (CSS + نقل العناصر) ───────────────────────
function cssText(clip: Clip, n: number): string[] {
    const out: string[] = [];
    if (clip.kind === 'hide') {
        out.push(`${clip.sel}{display:none!important}`);
    } else if (clip.kind === 'move') {
        const dx = Math.round(clip.dx || 0), dy = Math.round(clip.dy || 0);
        out.push(`${clip.sel}{position:relative!important;transform:translate(${dx}px,${dy}px)!important;z-index:9!important}`);
    } else if (clip.kind === 'scale') {
        const sx = (clip.sx ?? 1).toFixed(3), sy = (clip.sy ?? 1).toFixed(3);
        out.push(`${clip.sel}{transform:scale(${sx},${sy})!important;transform-origin:center center!important;z-index:8!important}`);
    } else if (clip.kind === 'font') {
        const fs = Math.round((clip.fs ?? 1) * 100);
        out.push(`${clip.sel}{font-size:${fs}%!important}`);
    } else if (clip.kind === 'mark') {
        out.push(`${clip.sel}{outline:2px solid var(--fz-lime,#d4ff3f)!important;outline-offset:2px!important;border-radius:6px}`);
        out.push(`${clip.sel}::after{content:'${arNum(n)}';position:absolute;top:-11px;inset-inline-start:-8px;background:var(--fz-lime,#d4ff3f);color:#08090B;font:700 10px/1.2 sans-serif;padding:2px 5px;border-radius:8px;z-index:10;pointer-events:none}`);
    }
    return out;
}

// هل العنصر اللي المسار بيوصله لسه هو نفسه؟ (النص المحفوظ لازم يبقى جواه)
function stillSame(text: string, el: HTMLElement): boolean {
    if (!text) return true;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const want = text.replace(/\s+/g, ' ').trim().slice(0, 12);
    return t.indexOf(want) >= 0;
}

function runRelocations(list: Clip[]): void {
    list.filter((c) => c.kind === 'relocate' && c.destSel).forEach((c) => {
        const src = safeQuery(c.sel);
        const dest = c.destSel ? safeQuery(c.destSel) : null;
        if (!src || !dest || !dest.parentElement || src === dest) return;
        if (src.contains(dest) || dest.contains(src)) return;
        if (!stillSame(c.text, src)) return;
        if (c.destText && !stillSame(c.destText, dest)) return;
        // لو هو في مكانه خلاص: مفيش أي حركة (عشان مايحصلش لوب مع إعادة رسم React).
        if (src.previousElementSibling === dest && src.parentElement === dest.parentElement) return;
        try { dest.parentElement.insertBefore(src, dest.nextSibling); } catch (e) { /* مقفول */ }
    });
}

// ── إدخال عناصر جديدة (مساحة فاضية / إعلان) ─────────────────────
// العناصر دي من عندنا: بنعملها node ونحطه جنب المكان اللي اختاره، ونعلّمه بـdata-fzclip
// عشان نعرف إنه موجود ومكرّرش. أي تغيير في اللوحة (إعلان جديد) بيظهر في نفس المكان.
function adNode(ad: Ad | null): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = ad ? `fz-ad fz-ad-${ad.look || 'card'} fz-ad-${ad.size || 'm'}${ad.image ? ' has-img' : ''}` : 'fz-clip-ad-empty';
    const tag = document.createElement('span');
    tag.className = 'fz-ad-tag';
    tag.textContent = 'إعلان';
    wrap.appendChild(tag);
    if (!ad) {
        const p = document.createElement('span');
        p.className = 'fz-ad-title';
        p.textContent = 'مفيش إعلان متسجل — ضيفه من لوحة التحكم';
        wrap.appendChild(p);
        return wrap;
    }
    if (ad.image) {
        const box = document.createElement('span');
        box.className = ad.look === 'banner' ? 'fz-ad-bg' : ad.look === 'strip' ? 'fz-ad-thumb' : 'fz-ad-img';
        const img = document.createElement('img');
        img.src = ad.image;
        img.alt = '';
        const sc = ad.imgScale && ad.imgScale > 0 ? ad.imgScale : 1;
        const x = typeof ad.imgX === 'number' ? ad.imgX : 0;
        const y = typeof ad.imgY === 'number' ? ad.imgY : 0;
        img.style.transform = `translate(${x * 100}%, ${y * 100}%) scale(${sc})`;
        box.appendChild(img);
        wrap.appendChild(box);
    }
    const body = document.createElement('span');
    body.className = 'fz-ad-body';
    const t = document.createElement('span');
    t.className = 'fz-ad-title';
    t.textContent = (ad.title || '').trim() || 'إعلانك';
    body.appendChild(t);
    const line = (ad.line || '').trim();
    if (line) { const l = document.createElement('span'); l.className = 'fz-ad-line'; l.textContent = line; body.appendChild(l); }
    const cta = (ad.cta || '').trim();
    if (cta) { const c = document.createElement('span'); c.className = 'fz-ad-cta'; c.textContent = cta; body.appendChild(c); }
    wrap.appendChild(body);
    return wrap;
}

// ── الكلام: كلمات مخفية + كلام جديد ────────────────────────────
const WCLS = 'fz-clip-w';
function wrapWords(el: HTMLElement): void {
    if (el.querySelector('.' + WCLS)) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const nodes: Text[] = [];
    let n = walker.nextNode();
    while (n) { nodes.push(n as Text); n = walker.nextNode(); }
    nodes.forEach((node) => {
        const txt = node.nodeValue || '';
        if (!txt.trim()) return;
        const frag = document.createDocumentFragment();
        txt.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            const sp = document.createElement('span');
            sp.className = WCLS;
            sp.textContent = part;
            frag.appendChild(sp);
        });
        node.parentNode?.replaceChild(frag, node);
    });
}

function runWords(list: Clip[]): void {
    const words = list.filter((c) => c.kind === 'word');
    if (!words.length) return;
    words.forEach((c) => {
        const el = safeQuery(c.sel);
        if (!el || !stillSame(c.text, el)) return;
        wrapWords(el);
        const spans = Array.from(el.querySelectorAll<HTMLElement>('.' + WCLS));
        const hit = spans.find((sp, i) => i === c.wi && (!c.word || sp.textContent === c.word))
            || spans.find((sp) => c.word && sp.textContent === c.word);
        if (hit) hit.style.display = 'none';
    });
}

function runTexts(list: Clip[]): void {
    list.filter((c) => c.kind === 'text').forEach((c) => {
        let node = document.querySelector(`[data-fzclip="${c.id}"]`) as HTMLElement | null;
        if (!node) {
            node = document.createElement('div');
            node.setAttribute('data-fzclip', c.id);
            node.className = 'fz-clip-newtext';
            document.body.appendChild(node);
        }
        node.textContent = c.body || '';
        node.style.left = `${Math.round(c.px || 0)}px`;
        node.style.top = `${Math.round(c.py || 0)}px`;
        if (c.fs && c.fs !== 1) node.style.fontSize = `${Math.round(c.fs * 100)}%`;
    });
}

function runInserts(list: Clip[]): void {
    list.filter((c) => c.kind === 'blank' || c.kind === 'ad').forEach((c) => {
        const anchor = safeQuery(c.sel);
        if (!anchor || !anchor.parentElement) return;
        let node = document.querySelector(`[data-fzclip="${c.id}"]`) as HTMLElement | null;
        if (!node) {
            node = document.createElement('div');
            node.setAttribute('data-fzclip', c.id);
            anchor.parentElement.insertBefore(node, anchor.nextSibling);
        }
        if (c.kind === 'blank') {
            node.className = 'fz-clip-blank';
            node.style.width = c.w && c.w > 0 ? `${c.w}px` : '100%';
            node.style.height = `${c.h || 60}px`;
            node.textContent = 'مساحة فاضية';
        } else {
            node.className = 'fz-clip-ad';
            node.style.width = c.w && c.w > 0 ? `${c.w}px` : '100%';
            const ad = adsList().find((a) => a.on && ((a.title || '').trim() || a.image)) || null;
            const fresh = adNode(ad);
            node.replaceChildren(fresh);
        }
    });
}

export function applyClips(): void {
    const list = read();
    const rules: string[] = [];
    list.forEach((c, i) => {
        const el = safeQuery(c.sel);
        // العنصر لسه مش على الشاشة: بنحقن القاعدة برضه عشان تشتغل أول ما يظهر،
        // وبنسيب التحقق النصي للعناصر اللي موجودة فعلاً.
        if (el && !stillSame(c.text, el)) return;
        rules.push(...cssText(c, i + 1));
    });
    let st = document.getElementById(CSS_ID) as HTMLStyleElement | null;
    if (!st) {
        st = document.createElement('style');
        st.id = CSS_ID;
        document.head.appendChild(st);
    }
    st.textContent = rules.join('\n');
    runRelocations(list);
    runInserts(list);
    runTexts(list);
    runWords(list);
}

let started = false;
export function startClipSync(): void {
    if (started) return;
    started = true;
    applyClips();
    // مش debounce: التطبيق عنده ساعة بتحدّث كل ثانية، فلو كل تغيير كان بيعيد ضبط
    // المؤقت، التعديلات كانت مش هتتطبق أبدًا. هنا مؤقت واحد بس شغال في أي لحظة.
    let t: number | undefined;
    try {
        const mo = new MutationObserver(() => {
            if (t) return;
            t = window.setTimeout(() => { t = undefined; applyClips(); }, 300);
        });
        mo.observe(document.body, { childList: true, subtree: true, attributes: true });
    } catch (e) { /* قديم */ }
    window.addEventListener('faa-clips-changed', () => applyClips());
}

function ping(): void {
    try { window.dispatchEvent(new Event('faa-clips-changed')); } catch (e) { /* */ }
}

// ── اختيار العنصر تحت الإطار ───────────────────────────────────
type Target = { el: HTMLElement; sel: string; text: string; label: string };

function pickAt(r: { x: number; y: number; w: number; h: number }): HTMLElement | null {
    const area = Math.max(1, r.w * r.h);
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('body *'));
    const hits: { el: HTMLElement; box: DOMRect; text: string }[] = [];
    for (const el of nodes) {
        if (el.closest('.fz-clip-layer')) continue;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'HEAD' || tag === 'HTML' || tag === 'BODY') continue;
        const b = el.getBoundingClientRect();
        if (b.width < 4 || b.height < 4) continue;
        const ix = Math.max(0, Math.min(b.right, r.x + r.w) - Math.max(b.left, r.x));
        const iy = Math.max(0, Math.min(b.bottom, r.y + r.h) - Math.max(b.top, r.y));
        // التغطية بتتقاس على الأصغر من الاتنين: إطار حوالين سطر صغير لازم يقبل السطر
        // نفسه (مش الكارت الكبير اللي حواليه).
        const eArea = b.width * b.height;
        if (ix * iy < Math.min(area, eArea) * 0.5) continue;
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        hits.push({ el, box: b, text });
    }
    if (!hits.length) return null;
    hits.sort((a, b) => {
        const ta = a.text ? 0 : 1, tb = b.text ? 0 : 1;
        if (ta !== tb) return ta - tb;
        return a.box.width * a.box.height - b.box.width * b.box.height;
    });
    return hits[0].el;
}

// كل العناصر اللي جوّه الإطار (للهايلايت) — من الأصغر للأكبر، وبحد أقصى ١٢
type Box = { x: number; y: number; w: number; h: number; label: string };
function pickAll(r: { x: number; y: number; w: number; h: number }): Box[] {
    const out: Box[] = [];
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('body *'));
    for (const el of nodes) {
        if (el.closest('.fz-clip-layer')) continue;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'HEAD' || tag === 'HTML' || tag === 'BODY') continue;
        const b = el.getBoundingClientRect();
        if (b.width < 6 || b.height < 6) continue;
        const ix = Math.max(0, Math.min(b.right, r.x + r.w) - Math.max(b.left, r.x));
        const iy = Math.max(0, Math.min(b.bottom, r.y + r.h) - Math.max(b.top, r.y));
        const cover = (ix * iy) / Math.max(1, b.width * b.height);
        if (cover < 0.6) continue; // العنصر لازم يكون جوّه التحديد، مش لازق فيه
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        out.push({ x: b.left, y: b.top, w: b.width, h: b.height, label: text ? text.slice(0, 24) : (el.getAttribute('aria-label') || tag.toLowerCase()) });
    }
    out.sort((a, b) => a.w * a.h - b.w * b.h);
    return out.slice(0, 12);
}

function asTarget(el: HTMLElement): Target | null {
    const sel = pathOf(el);
    if (!sel) return null;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const TAG_AR: Record<string, string> = {
        svg: 'رسمة', path: 'شكل', img: 'صورة', button: 'زرار', input: 'خانة', textarea: 'خانة',
        div: 'مساحة', span: 'سطر', p: 'كلام', li: 'سطر', a: 'لينك', h1: 'عنوان', h2: 'عنوان', h3: 'عنوان',
        section: 'قسم', article: 'كارت', nav: 'شريط', header: 'هيدر', table: 'جدول', tr: 'صف', td: 'خانة',
    };
    const label = text ? text.slice(0, 34) : (el.getAttribute('aria-label') || TAG_AR[el.tagName.toLowerCase()] || 'جزء');
    return { el, sel, text, label };
}

function pickTarget(r: { x: number; y: number; w: number; h: number }): Target | null {
    const el = pickAt(r);
    return el ? asTarget(el) : null;
}

// «الخانة»: أقرب حاوية حواليها حدود أو خلفية — الكارت/الخانة اللي فيها السطر،
// مش السطر نفسه، ومش الشاشة كلها (بنستثني أي حاجة بتغطي الشاشة).
function boxOf(el: HTMLElement): HTMLElement {
    const vp = Math.max(1, window.innerWidth * window.innerHeight);
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 5 && cur; i += 1) {
        const st = window.getComputedStyle(cur);
        const bg = st.backgroundColor || '';
        const hasBg = bg !== '' && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
        const hasBorder = parseFloat(st.borderTopWidth || '0') > 0;
        const b = cur.getBoundingClientRect();
        const area = Math.max(1, b.width * b.height);
        if ((hasBg || hasBorder) && area < vp * 0.85 && b.width > 40 && b.height > 20) return cur;
        cur = cur.parentElement;
        if (cur && cur.classList.contains('fz-clip-layer')) break;
    }
    const up = el.parentElement && el.parentElement.parentElement ? el.parentElement.parentElement : el.parentElement;
    return up || el;
}

type Phase = 'pick' | 'actions' | 'move' | 'scale' | 'dest' | 'size';

export function ClipLayer({ onClose }: { onClose: () => void }) {
    const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
    const [phase, setPhase] = useState<Phase>('pick');
    const [target, setTarget] = useState<Target | null>(null);
    const [msg, setMsg] = useState('');
    const [n, setN] = useState(() => clipCount());
    const startRef = useRef<{ x: number; y: number } | null>(null);
    const moveRef = useRef<{ x: number; y: number } | null>(null);
    const deltaRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
    const [delta, setDelta] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
    const scaleRef = useRef<{ cx: number; cy: number; w: number; h: number } | null>(null);
    const [scale, setScale] = useState<{ sx: number; sy: number }>({ sx: 1, sy: 1 });
    // إدخال عنصر جديد: إعلان أو مساحة فاضية (وبعدها بيختار المكان والمقاس)
    const [pending, setPending] = useState<'ad' | 'blank' | null>(null);
    const [spot, setSpot] = useState<{ sel: string; text: string; label: string; x: number; y: number; w: number; h: number } | null>(null);
    const [sizeId, setSizeId] = useState<string>('banner');
    const [showAll, setShowAll] = useState(false);
    // الهايلايت: كل اللي جوّه الإطار، وكلمة مختارة، ونص جديد
    const [inside, setInside] = useState<Box[]>([]);
    const [words, setWords] = useState<Box[]>([]);
    const [draft, setDraft] = useState('');
    // ── سكرول وانت في الوضع: إصبعين بيسحبوا الصفحة، وإصبع واحد بيرسم الإطار،
    //    والسحب ناحية الحافة بيسكرول لوحده. الإطار محفوظ بإحداثيات الصفحة مش الشاشة،
    //    فبيفضل مظبوط أثناء وبعد السكرول.
    const scrollerRef = useRef<HTMLElement | null>(null);
    const ptrs = useRef<Set<number>>(new Set());
    const scrollRef = useRef<{ y: number } | null>(null);
    const edgeRef = useRef<{ x: number; y: number } | null>(null);
    const edgeTimer = useRef<number | undefined>(undefined);
    const [, forceTick] = useState(0);
    // شكل الشريط والمقابض: **ب معتمد** (قرار أمير ٢/١): شريط عائم تحت + أزرار Pill + مقابض مربعة.
    // (a وc سايبين للتجربة من ?cliplook=a|c، والافتراضي b.)
    const look = (() => {
        try { return new URLSearchParams(window.location.search).get('cliplook') || 'b'; } catch (e) { return 'b'; }
    })();

    useEffect(() => { applyClips(); }, []);
    useEffect(() => {
        if (!msg) return;
        const t = window.setTimeout(() => setMsg(''), 1900);
        return () => window.clearTimeout(t);
    }, [msg]);

    const findScroller = (): HTMLElement => {
        const saved = scrollerRef.current;
        if (saved && saved.isConnected) return saved;
        let cur: HTMLElement | null = document.querySelector('.fz-shell') as HTMLElement | null;
        while (cur) {
            const st = window.getComputedStyle(cur);
            if (/(auto|scroll)/.test(st.overflowY) && cur.scrollHeight > cur.clientHeight + 8) {
                scrollerRef.current = cur; return cur;
            }
            cur = cur.parentElement;
        }
        const doc = (document.scrollingElement || document.documentElement) as HTMLElement;
        scrollerRef.current = doc;
        return doc;
    };
    const scTop = () => (scrollerRef.current ? scrollerRef.current.scrollTop : (window.scrollY || 0));
    // السكرول: الصفحة نفسها بـwindow.scrollBy (أضمن من scrollTop على scrollingElement)،
    // وأي حاوية جوه التطبيق بـscrollTop.
    const scrollBy = (dy: number) => {
        const sc = findScroller();
        if (sc === document.scrollingElement || sc === document.documentElement || sc === document.body) {
            window.scrollBy(0, dy);
        } else {
            sc.scrollTop += dy;
        }
    };

    useEffect(() => {
        const onScroll = () => forceTick((t) => t + 1);
        window.addEventListener('scroll', onScroll, true);
        return () => window.removeEventListener('scroll', onScroll, true);
    }, []);

    useEffect(() => () => { if (edgeTimer.current) window.clearInterval(edgeTimer.current); }, []);

    const stopEdge = () => {
        if (edgeTimer.current) { window.clearInterval(edgeTimer.current); edgeTimer.current = undefined; }
        edgeRef.current = null;
    };
    const startEdge = () => {
        if (edgeTimer.current) return;
        findScroller();
        edgeTimer.current = window.setInterval(() => {
            const p = edgeRef.current;
            const s = startRef.current;
            if (!p || !s) return;
            const sc = findScroller();
            const H = window.innerHeight;
            const zone = 96;
            let dy = 0;
            if (p.y < zone) dy = -Math.max(4, Math.round((zone - p.y) / 5));
            else if (p.y > H - zone) dy = Math.max(4, Math.round((p.y - (H - zone)) / 5));
            if (!dy) return;
            scrollBy(dy);
            s.y -= dy; // المحتوى اتحرك لفوق/لتحت على الشاشة — نقطة البداية تتحرك معاه
            setRect({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
            forceTick((t) => t + 1);
        }, 60);
    };

    const clearPreview = () => {
        if (!target) return;
        target.el.style.transform = '';
        target.el.style.position = '';
    };

    const reset = () => {
        clearPreview();
        setRect(null); setTarget(null); setPhase('pick');
        setDelta({ dx: 0, dy: 0 }); deltaRef.current = { dx: 0, dy: 0 };
        setScale({ sx: 1, sy: 1 }); scaleRef.current = null;
        setPending(null);
        setInside([]); setWords([]); setDraft('');
    };

    const save = (clip: Omit<Clip, 'id' | 'at'>, note: string) => {
        addClip(clip);
        setN(clipCount()); ping(); applyClips();
        // المعاينة اللي كانت على العنصر نفسه (transform inline) بتتشال — القاعدة المحفوظة
        // هي اللي بتمسك التعديل، ولو عمل «تراجع» ميفضلش أثر من المعاينة.
        clearPreview();
        setMsg(note);
        setPhase('pick'); setRect(null); setTarget(null); setSpot(null); setPending(null);
        setScale({ sx: 1, sy: 1 }); scaleRef.current = null;
    };

    const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if ((e.target as Element).closest('.fz-clip-bar,.fz-clip-sheet,.fz-clip-foot,.fz-clip-navgroup,.fz-clip-word')) return;
        if (phase === 'word' || phase === 'text') return;
        ptrs.current.add(e.pointerId);
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch (err) { /* */ }
        // إصبعين = سكرول الصفحة (وبنلغي أي تحديد شغال)
        if (ptrs.current.size >= 2) {
            stopEdge();
            startRef.current = null;
            setRect(null);
            findScroller();
            scrollRef.current = { y: e.clientY };
            return;
        }
        if (phase === 'move' && target) {
            moveRef.current = { x: e.clientX, y: e.clientY };
            target.el.style.position = 'relative';
            return;
        }
        if (phase === 'scale' && target) {
            const b = target.el.getBoundingClientRect();
            scaleRef.current = { cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: Math.max(20, b.width / 2), h: Math.max(10, b.height / 2) };
            target.el.style.transformOrigin = 'center center';
            return;
        }
        if (phase === 'dest') {
            // دوسة واحدة: المكان اللي عايز تحط جنبه
            const el = pickAt({ x: e.clientX - 2, y: e.clientY - 2, w: 4, h: 4 });
            const dest = el ? asTarget(el) : null;
            if (dest && pending) {
                // إدخال إعلان / مساحة فاضية: بنعرض مكانه الأول وبعدين يأكّد
                const b = dest.el.getBoundingClientRect();
                setSpot({ sel: dest.sel, text: dest.text, label: (dest.text || '').trim() || 'الجزء ده',
                    x: b.left, y: b.top, w: b.width, h: b.height });
                return;
            }
            if (dest && target) {
                if (dest.sel === target.sel) { setMsg('ده نفس المكان — دوس على مكان تاني'); return; }
                save({ kind: 'relocate', sel: target.sel, text: target.text, destSel: dest.sel, destText: dest.text }, 'اتنقل لمكانه الجديد ✓');
            } else setMsg('مفيش مكان عند الدوسة دي — جرّب على حاجة تانية');
            return;
        }
        if (phase === 'actions') { reset(); return; }
        findScroller();
        // إحداثيات الشاشة نفسها (اللي صباعه عليها) — الإطار بيترسم بنفس الإحداثيات
        // فالفرق بينه وبين الصباع مستحيل يحصل، والمقاس اللي في البادج = بكسل الشاشة.
        // السكرول بيتعامل معاه كإزاحة في نقطة البداية بس (شوف shiftAnchor).
        startRef.current = { x: e.clientX, y: e.clientY };
        edgeRef.current = { x: e.clientX, y: e.clientY };
        setRect({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
        startEdge();
    };

    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (scrollRef.current) {
            const dy = e.clientY - scrollRef.current.y;
            scrollRef.current.y = e.clientY;
            scrollBy(-dy);
            forceTick((t) => t + 1);
            return;
        }
        edgeRef.current = { x: e.clientX, y: e.clientY };
        if (phase === 'move' && target && moveRef.current) {
            const dx = e.clientX - moveRef.current.x;
            const dy = e.clientY - moveRef.current.y;
            deltaRef.current = { dx, dy };
            target.el.style.transform = `translate(${dx}px,${dy}px)`;
            setDelta({ dx, dy });
            return;
        }
        if (phase === 'scale' && target && scaleRef.current) {
            const s = scaleRef.current;
            const sx = Math.min(3, Math.max(0.4, Math.abs(e.clientX - s.cx) / s.w));
            const sy = Math.min(3, Math.max(0.4, Math.abs(e.clientY - s.cy) / s.h));
            setScale({ sx, sy });
            target.el.style.transform = `scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
            return;
        }
        if (phase === 'dest') return;
        const s = startRef.current;
        if (!s) return;
        // السحب ناحية فوق/تحت الحافة بيسكرول الصفحة فورًا (والمؤقت بيكمّل لو الإصبع واقف)
        const H = window.innerHeight;
        const zone = 96;
        if (e.clientY < zone || e.clientY > H - zone) {
            const step = e.clientY < zone
                ? -Math.max(8, Math.round((zone - e.clientY) / 3))
                : Math.max(8, Math.round((e.clientY - (H - zone)) / 3));
            scrollBy(step);
            s.y -= step;
        }
        setRect({ x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY),
            w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y) });
    };

    const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
        ptrs.current.delete(e.pointerId);
        if (scrollRef.current) {
            if (ptrs.current.size < 2) scrollRef.current = null;
            return;
        }
        stopEdge();
        if (phase === 'move') {
            moveRef.current = null;
            const d = deltaRef.current;
            if (target && (Math.abs(d.dx) > 4 || Math.abs(d.dy) > 4)) {
                save({ kind: 'move', sel: target.sel, text: target.text, dx: d.dx, dy: d.dy }, 'اتزحزح ✓');
            } else { clearPreview(); setPhase('pick'); setRect(null); setTarget(null); }
            return;
        }
        if (phase === 'scale') {
            const s = scale;
            scaleRef.current = null;
            if (target && (Math.abs(s.sx - 1) > 0.04 || Math.abs(s.sy - 1) > 0.04)) {
                save({ kind: 'scale', sel: target.sel, text: target.text, sx: s.sx, sy: s.sy }, 'اتغير حجمه ✓');
            } else { clearPreview(); setPhase('pick'); setRect(null); setTarget(null); }
            return;
        }
        if (phase === 'dest') return;
        const s = startRef.current;
        startRef.current = null;
        if (!s || !rect) return;
        // دوسة واحدة = اختيار العنصر اللي تحت الصباع (الأساس في الوضع الجديد)
        if (rect.w < 24 || rect.h < 24) {
            const hit = pickAt({ x: rect.x + 1, y: rect.y + 1, w: 2, h: 2 });
            const tt = hit ? asTarget(hit) : null;
            if (!tt) { setRect(null); return; }
            const b = tt.el.getBoundingClientRect();
            const r = { x: b.left, y: b.top, w: b.width, h: b.height };
            setRect(r); setTarget(tt); setInside(pickAll(r)); setPhase('actions');
            setMsg(`اتحدد: ${tt.label}`);
            return;
        }
        const t = pickTarget({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
        if (!t) { setMsg('مفيش حاجة تحت الإطار — جرّب تحيط الجزء نفسه'); setRect(null); return; }
        setTarget(t); setPhase('actions');
        setInside(pickAll(rect));
    };

    // كبّر/صغّر الكلام: نسبة على نفس العنصر
    const bumpFont = (k: number) => {
        if (!target) return;
        const cur = loadClips().filter((c) => c.sel === target.sel && c.kind === 'font').pop();
        const next = Math.max(0.6, Math.min(2.2, (cur?.fs || 1) * k));
        save({ kind: 'font', sel: target.sel, text: target.text, fs: next }, `حجم الكلام ${arNum(Math.round(next * 100))}٪`);
    };
    // اختيار كلمة جوّه العنصر المحدد
    const openWords = () => {
        if (!target) return;
        wrapWords(target.el);
        const spans = Array.from(target.el.querySelectorAll<HTMLElement>('.' + WCLS));
        const boxes: Box[] = spans.map((sp) => {
            const b = sp.getBoundingClientRect();
            return { x: b.left, y: b.top, w: b.width, h: b.height, label: sp.textContent || '' };
        });
        if (!boxes.length) { setMsg('مفيش كلام جوّه الجزء ده'); return; }
        setWords(boxes);
        setPhase('word');
        setMsg('دوس على الكلمة اللي عايز تمسحها');
    };
    const hideWord = (i: number) => {
        if (!target) return;
        const spans = Array.from(target.el.querySelectorAll<HTMLElement>('.' + WCLS));
        const sp = spans[i];
        if (!sp) return;
        save({ kind: 'word', sel: target.sel, text: target.text, wi: i, word: sp.textContent || '' }, 'الكلمة اتشالت ✓');
    };

    const act = (kind: 'hide' | 'hidebox' | 'mark' | 'move' | 'scale' | 'dest' | 'ad' | 'blank' | 'font+' | 'font-' | 'word' | 'text') => {
        if (!target) return;
        if (kind === 'move') { setPhase('move'); return; }
        if (kind === 'scale') { setPhase('scale'); return; }
        if (kind === 'dest') { setPending(null); setPhase('dest'); return; }
        if (kind === 'hidebox') {
            const box = boxOf(target.el);
            const bt = asTarget(box);
            if (!bt) { setMsg('مش لاقي الخانة'); return; }
            save({ kind: 'hide', sel: bt.sel, text: bt.text }, 'الخانة اتشالت ✓');
            return;
        }
        if (kind === 'font+') { bumpFont(1.18); return; }
        if (kind === 'font-') { bumpFont(0.85); return; }
        if (kind === 'word') { openWords(); return; }
        if (kind === 'text') { setDraft(''); setPhase('text'); return; }
        if (kind === 'ad') { setPending('ad'); setSpot(null); setPhase('dest'); return; }
        if (kind === 'blank') { setPending('blank'); setSpot(null); setPhase('size'); return; }
        if (kind === 'hide') { save({ kind: 'hide', sel: target.sel, text: target.text }, 'اتشال ✓'); return; }
        save({ kind: 'mark', sel: target.sel, text: target.text }, 'اتعلّم ✓');
    };

    const blankRef = useRef<{ w: number; h: number }>({ w: -1, h: 60 });
    const pickSize = (w: number, h: number) => {
        blankRef.current = { w, h };
        setPhase('dest');
    };
    // تأكيد مكان الإعلان / المساحة الفاضية
    const commitSpot = () => {
        if (!pending || !spot) return;
        const base = { sel: spot.sel, text: spot.text, w: pending === 'blank' ? blankRef.current.w : -1, h: pending === 'blank' ? blankRef.current.h : 0 };
        setSpot(null);
        save({ kind: pending, ...base }, pending === 'ad' ? 'الإعلان اتحط ✓' : 'المساحة الفاضية اتحطت ✓');
    };

    // ▲ / ▼: تحريك الصفحة وهو في الوضع (والاختيار بيتزحزح مع المحتوى لو كان شغال)
    const nudgePage = (dir: number) => {
        const dy = Math.round(window.innerHeight * 0.55) * dir;
        scrollBy(dy);
        if (startRef.current) startRef.current.y -= dy;
        forceTick((t) => t + 1);
    };
    // التنقّل بين التابات من غير ما يخرج من الوضع (عشان ينقل حاجة من خيار لخيار تاني)
    const goto = (dir: number) => {
        reset();
        window.dispatchEvent(new CustomEvent('fz-clip-goto', { detail: dir }));
        forceTick((t) => t + 1);
    };

    const undo = () => {
        const ok = undoClip();
        ping(); applyClips();
        setN(clipCount());
        setMsg(ok ? 'رجّعنا خطوة' : 'مفيش تعديلات');
    };

    const resetAll = () => {
        if (!n) { setMsg('مفيش تعديلات'); return; }
        if (!window.confirm('ترجّع كل حاجة لأصلها؟ كل التعديلات هتتشال.')) return;
        resetClips(); ping(); applyClips(); setN(0);
        setMsg('رجعنا للأصل');
        reset();
    };

    const tb = target ? target.el.getBoundingClientRect() : null;
    // الأوامر اللي تخص العنصر المحدد بس
    const hasText = !!(target && (target.el.innerText || '').trim().length > 1);
    const hasKids = !!(target && target.el.querySelectorAll('*').length >= 3);
    const undoLeft = undoSteps();
    const hint = spot ? 'أكّد المكان اللي تحته' : phase === 'size' ? 'اختار مقاس المساحة الفاضية'
        : phase === 'dest' && pending === 'ad' ? 'دوس على المكان اللي عايز تحط الإعلان جنبه'
            : phase === 'dest' && pending === 'blank' ? 'دوس على المكان اللي عايز تحط المساحة جنبه'
                : phase === 'word' ? 'دوس على الكلمة اللي عايز تمسحها'
                    : phase === 'text' ? 'اكتب الكلام اللي عايز تضيفه'
                        : phase === 'move' ? 'اسحب الجزء ده لمكانه'
        : phase === 'scale' ? 'اسحب برّه الجزء عشان يكبّر، وجوّه عشان يصغّر'
            : phase === 'dest' ? 'دوس على المكان اللي عايز تنقله جنبه'
                : null;

    return <div className={`fz-clip-layer fz-clip-look-${look}`} role="dialog" aria-modal="true" aria-label="تحديد مساحة"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {look === 'b' ? <div className="fz-clip-scrim" aria-hidden="true" /> : null}
        <div className="fz-clip-top">
            <span className="fz-clip-mode"><i />وضع التعديل</span>
            <span className="fz-clip-steps">{n ? `${arNum(n)} تعديل` : 'مفيش تعديلات'}</span>
            <button type="button" className="fz-clip-done" onClick={onClose}>خلصت</button>
            <span className="fz-clip-toprow">
                <button type="button" className="fz-clip-topbtn" onClick={undo} disabled={!undoLeft}>
                    تراجع{undoLeft ? ` (${arNum(undoLeft)})` : ''}
                </button>
                <button type="button" className="fz-clip-topbtn" onClick={resetAll}>رجّع الأصل</button>
                <span className="fz-clip-tip">دوس على أي حاجة تختارها</span>
            </span>
        </div>
        <div className="fz-clip-bar">
            {phase === 'pick'
                ? <>
                    <span className="fz-clip-title">دوس على أي حاجة تختارها</span>
                    <span className="fz-clip-count">{n ? `${arNum(n)} تعديل` : 'مفيش تعديلات'}</span>
                </>
                : <span className="fz-clip-inside">{inside.length ? `${arNum(inside.length)} جوه التحديد` : 'التحديد جاهز'}</span>}
            {look === 'b' && phase === 'pick'
                ? <button type="button" className="fz-clip-barbtn" onClick={() => setMsg('اسحب بإصبعك حوالين أي جزء تحدد مساحة')}>حدد مساحة</button>
                : null}
            <span className="fz-clip-navgroup">
                <button type="button" className="fz-clip-barbtn fz-clip-nav" onClick={() => goto(-1)} aria-label="التاب اللي قبله">›</button>
                <button type="button" className="fz-clip-barbtn fz-clip-nav" onClick={() => nudgePage(-1)} aria-label="فوق">▲</button>
                <button type="button" className="fz-clip-barbtn fz-clip-nav" onClick={() => nudgePage(1)} aria-label="تحت">▼</button>
                <button type="button" className="fz-clip-barbtn fz-clip-nav" onClick={() => goto(1)} aria-label="التاب اللي بعده">‹</button>
            </span>
            <button type="button" className="fz-clip-x" onClick={onClose} aria-label="اقفل">✕</button>
        </div>

        {rect && phase === 'pick'
            ? <div className="fz-clip-frame" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
            : null}
        {spot
            ? <div className="fz-clip-frame is-spot" style={{ left: spot.x - 3, top: spot.y - 3, width: spot.w + 6, height: spot.h + 6 }} />
            : null}

        {phase === 'actions' && inside.map((b, i) => (
            <span key={`hl-${i}`} className={`fz-clip-hl${i === 0 ? ' is-main' : ''}`}
                style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />
        ))}

        {phase === 'word' && words.map((b, i) => (
            <button type="button" key={`w-${i}`} className="fz-clip-word"
                style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
                onClick={() => hideWord(i)} aria-label={`امسح «${b.label}»`} />
        ))}

        {phase !== 'pick' && tb
            ? <div className="fz-clip-hit" style={{ left: tb.left, top: tb.top, width: tb.width, height: tb.height }}>
                {phase === 'scale'
                    ? <><i className="fz-clip-h tl" /><i className="fz-clip-h tr" /><i className="fz-clip-h bl" /><i className="fz-clip-h br" /></>
                    : null}
            </div>
            : null}

        {rect && rect.w > 6 && rect.h > 6
            ? <span className="fz-clip-size" style={{ left: Math.max(8, Math.min(rect.x, window.innerWidth - 104)), top: Math.max(56, rect.y - 24) }}>
                {`${arNum(Math.round(rect.w))} × ${arNum(Math.round(rect.h))}`}
            </span>
            : null}
        {phase === 'pick' && !rect
            ? <div className="fz-clip-empty">
                <span className="fz-clip-empty-t">تحديد مساحة</span>
                <span className="fz-clip-empty-s">دوس على أي حاجة في الصفحة (لاعب، كارت، سطر، كلام) وهي هتتحدد، وبعدين اختار تعمل فيها إيه. أو اسحب إطار لو عايز تحدد مساحة.</span>
            </div>
            : null}
        {hint && phase !== 'text' && phase !== 'size' && !spot ? <p className="fz-clip-hint">{hint}</p> : null}
        {phase === 'move' && (delta.dx || delta.dy) ? <p className="fz-clip-msg">{`${arNum(Math.round(delta.dx))}، ${arNum(Math.round(delta.dy))}`}</p> : null}
        {phase === 'scale' && (scale.sx !== 1 || scale.sy !== 1) ? <p className="fz-clip-msg">{`${arNum(Math.round(scale.sx * 100))}٪ × ${arNum(Math.round(scale.sy * 100))}٪`}</p> : null}

        {phase === 'actions' && target
            ? <div className="fz-clip-sheet">
                <p className="fz-clip-target">
                    <span className="fz-clip-picked">{target.label}</span>
                    <span className="fz-clip-kind">{hasText ? 'كلام' : hasKids ? 'خانة' : 'جزء'}</span>
                </p>
                <div className="fz-clip-acts">
                    <button type="button" className="fz-clip-act is-del" onClick={() => act('hide')}><i>✕</i>امسح</button>
                    <button type="button" className="fz-clip-act" onClick={() => act('move')}><i>✥</i>زحزح</button>
                    <button type="button" className="fz-clip-act" onClick={() => act('scale')}><i>⤢</i>كبّر/صغّر</button>
                    <button type="button" className="fz-clip-act" onClick={() => act('dest')}><i>↦</i>مكان تاني</button>
                    {hasText
                        ? <>
                            <button type="button" className="fz-clip-act" onClick={() => act('font+')}><i>A+</i>كبّر الكلام</button>
                            <button type="button" className="fz-clip-act" onClick={() => act('font-')}><i>A−</i>صغّر الكلام</button>
                            <button type="button" className="fz-clip-act is-del" onClick={() => act('word')}><i>⌫</i>امسح كلمة</button>
                            <button type="button" className="fz-clip-act is-add" onClick={() => act('text')}><i>＋</i>ضيف كلمات</button>
                        </>
                        : null}
                    {showAll
                        ? <>
                            <button type="button" className="fz-clip-act is-del" onClick={() => act('hidebox')}><i>▭</i>امسح الخانة</button>
                            <button type="button" className="fz-clip-act is-mark" onClick={() => act('mark')}><i>★</i>علّم</button>
                            <button type="button" className="fz-clip-act is-add" onClick={() => act('ad')}><i>▤</i>أضف إعلان</button>
                            <button type="button" className="fz-clip-act is-add" onClick={() => act('blank')}><i>▢</i>مساحة فاضية</button>
                        </>
                        : null}
                </div>
                <div className="fz-clip-sheet-foot">
                    <button type="button" className="fz-clip-again" onClick={reset}>جزء تاني</button>
                    <button type="button" className="fz-clip-again is-more" onClick={() => setShowAll((v) => !v)}>
                        {showAll ? 'أوامر أقل' : 'كل الأوامر'}
                    </button>
                </div>
            </div>
            : null}

        {phase === 'text'
            ? <div className="fz-clip-sheet">
                <p className="fz-clip-target">كلام جديد في المكان المحدد</p>
                <textarea className="fz-clip-input" value={draft} onChange={(e) => setDraft(e.target.value)}
                    rows={3} placeholder="اكتب الكلام اللي عايز تضيفه…" />
                <div className="fz-clip-acts">
                    <button type="button" className="fz-clip-act is-add" disabled={!draft.trim()}
                        onClick={() => {
                            if (!rect || !draft.trim()) return;
                            save({ kind: 'text', sel: '', text: draft.slice(0, 40), body: draft.trim(),
                                px: rect.x + (window.scrollX || 0), py: rect.y + scTop() }, 'الكلام اتضاف ✓');
                        }}>حطّ الكلام</button>
                </div>
                <button type="button" className="fz-clip-again" onClick={reset}>إلغاء</button>
            </div>
            : null}

        {spot
            ? <div className="fz-clip-sheet">
                <p className="fz-clip-target">{`هيتحط تحت «${spot.label}»`}</p>
                <div className="fz-clip-acts">
                    <button type="button" className="fz-clip-act is-add" onClick={commitSpot}>حط هنا ✓</button>
                    <button type="button" className="fz-clip-act" onClick={() => setSpot(null)}>مكان تاني</button>
                </div>
            </div>
            : null}

        {phase === 'size'
            ? <div className="fz-clip-sheet">
                <p className="fz-clip-target">مقاس المساحة الفاضية</p>
                <div className="fz-clip-sizes">
                    {SIZES.map((sz) => (
                        <button type="button" key={sz.id}
                            className={`fz-clip-sztile${sizeId === sz.id ? ' is-on' : ''}`}
                            onClick={() => setSizeId(sz.id)}
                            aria-pressed={sizeId === sz.id}>
                            <span className="fz-clip-szbox" style={{ width: sz.bw, height: sz.bh }} />
                            <span className="fz-clip-szname">{sz.name}</span>
                            <span className="fz-clip-sznum">{sz.w > 0 ? `${arNum(sz.w)}×${arNum(sz.h)}` : `عرض الشاشة × ${arNum(sz.h)}`}</span>
                        </button>
                    ))}
                </div>
                <div className="fz-clip-acts">
                    <button type="button" className="fz-clip-act is-add" onClick={() => {
                        const sz = SIZES.find((x) => x.id === sizeId) || SIZES[0];
                        pickSize(sz.w, sz.h);
                    }}>التالي: اختار المكان</button>
                </div>
                <button type="button" className="fz-clip-again" onClick={reset}>إلغاء</button>
            </div>
            : null}

        {phase === 'pick' && look !== 'b'
            ? <div className="fz-clip-foot">
                <button type="button" className="fz-clip-btn" onClick={undo}>تراجع</button>
                <button type="button" className="fz-clip-btn" onClick={resetAll}>رجّع الأصل</button>
            </div>
            : null}

        {msg ? <p className="fz-clip-msg">{msg}</p> : null}
    </div>;
}
