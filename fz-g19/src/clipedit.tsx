// ===== تحديد مساحة (نسخة المالك ١ بس) =====
// وضع تعديل جوه التطبيق نفسه: بتسحب إطار حوالين أي حاجة على الشاشة (زي مربع الزوم في
// الكاميرا)، وبعدين تختار: تمسحها، تنقلها، أو تعلّمها.
// كل تعديل بيتحفظ على الجهاز (نفس أسلوب اللوحة: localStorage) وبينطبق على طول،
// ومعاه «تراجع» و«رجّع الأصل».
//
// إزاي بيتطبق من غير ما نلمس كود الشاشات: كل تعديل بيتحوّل لقاعدة CSS على مسار العنصر
// نفسه، والقواعد دي بتتحقن في <style> واحد. React لما يعيد الرسم مابيلمسش الـCSS،
// فالتعديل بيفضل شغال، ومفيش أي تغيير في الداتا أو في المنطق.
// أمانة: مسار العنصر بيتحقق منه بالنص المحفوظ قبل ما القاعدة تتطبق — لو الشاشة اتغيّرت
// والقاعدة بقت بتصطاد عنصر تاني، التعديل بيتخطّى وما بيتطبقش.

import React, { useEffect, useRef, useState } from 'react';

const KEY = 'fantasy-arab.clips.v1';
const CSS_ID = 'fz-clip-css';
const AR = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR[Number(d)]);

export type ClipKind = 'hide' | 'move' | 'mark';
export type Clip = {
    id: string;
    kind: ClipKind;
    /** مسار العنصر من body لتحت */
    sel: string;
    /** أول جزء من نص العنصر — بيتحقق منه قبل التطبيق */
    text: string;
    dx?: number;
    dy?: number;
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
    const list = read();
    // نفس العنصر + نفس النوع: بنحدّثه بدل ما نكرّره (النقل بيتجمع).
    const i = list.findIndex((x) => x.sel === c.sel && x.kind === c.kind);
    if (i >= 0) {
        if (c.kind === 'move') {
            list[i] = { ...list[i], dx: (list[i].dx || 0) + (c.dx || 0), dy: (list[i].dy || 0) + (c.dy || 0), at: Date.now() };
        } else {
            list[i] = { ...list[i], text: c.text, at: Date.now() };
        }
        return write(list);
    }
    list.push({ ...c, id: newId(), at: Date.now() });
    return write(list);
}

export function undoClip(): Clip | null {
    const list = read();
    const last = list.pop() || null;
    write(list);
    return last;
}

export function resetClips(): void { write([]); }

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

// ── تطبيق التعديلات (CSS) ──────────────────────────────────────
function cssText(clip: Clip, n: number): string[] {
    const out: string[] = [];
    if (clip.kind === 'hide') {
        out.push(`${clip.sel}{display:none!important}`);
    } else if (clip.kind === 'move') {
        const dx = Math.round(clip.dx || 0), dy = Math.round(clip.dy || 0);
        out.push(`${clip.sel}{position:relative!important;transform:translate(${dx}px,${dy}px)!important;z-index:9!important}`);
    } else {
        out.push(`${clip.sel}{outline:2px solid var(--fz-lime,#d4ff3f)!important;outline-offset:2px!important;border-radius:6px}`);
        out.push(`${clip.sel}::after{content:'${arNum(n)}';position:absolute;top:-11px;inset-inline-start:-8px;background:var(--fz-lime,#d4ff3f);color:#08090B;font:700 10px/1.2 sans-serif;padding:2px 5px;border-radius:8px;z-index:10;pointer-events:none}`);
    }
    return out;
}

// هل العنصر اللي المسار بيوصله لسه هو نفسه؟ (النص المحفوظ لازم يبقى جواه)
function stillSame(clip: Clip, el: HTMLElement): boolean {
    if (!clip.text) return true;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    const want = clip.text.replace(/\s+/g, ' ').trim().slice(0, 12);
    return t.indexOf(want) >= 0;
}

export function applyClips(): void {
    const list = read();
    const rules: string[] = [];
    list.forEach((c, i) => {
        const el = safeQuery(c.sel);
        // العنصر لسه مش على الشاشة: بنحقن القاعدة برضه عشان تشتغل أول ما يظهر،
        // وبنسيب التحقق النصي للعناصر اللي موجودة فعلاً.
        if (el && !stillSame(c, el)) return;
        rules.push(...cssText(c, i + 1));
    });
    let st = document.getElementById(CSS_ID) as HTMLStyleElement | null;
    if (!st) {
        st = document.createElement('style');
        st.id = CSS_ID;
        document.head.appendChild(st);
    }
    st.textContent = rules.join('\n');
}

let started = false;
export function startClipSync(): void {
    if (started) return;
    started = true;
    applyClips();
    // الشاشات بتتبني بعد كده (تابات، بوب-أب، داتا) — بنعيد التطبيق بعد أي تغيير في الصفحة.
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

function pickTarget(r: { x: number; y: number; w: number; h: number }): Target | null {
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
        // نفسه (مش الكارت الكبير اللي حواليه) — وده اللي بيخلي «امسح» تمسح السطر بس.
        const eArea = b.width * b.height;
        if (ix * iy < Math.min(area, eArea) * 0.5) continue;
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        hits.push({ el, box: b, text });
    }
    if (!hits.length) return null;
    // الأفضل: عنصر فيه نص (السطر/اللافتة نفسها)، وبعدها الأصغر مساحة (الأدق).
    hits.sort((a, b) => {
        const ta = a.text ? 0 : 1, tb = b.text ? 0 : 1;
        if (ta !== tb) return ta - tb;
        return a.box.width * a.box.height - b.box.width * b.box.height;
    });
    const win = hits[0];
    const sel = pathOf(win.el);
    if (!sel) return null;
    return {
        el: win.el,
        sel,
        text: win.text.slice(0, 40),
        label: win.text ? win.text.slice(0, 34) : (win.el.getAttribute('aria-label') || win.el.tagName.toLowerCase()),
    };
}

type Phase = 'pick' | 'actions' | 'move';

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
    const boxRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => { applyClips(); }, []);
    useEffect(() => {
        if (!msg) return;
        const t = window.setTimeout(() => setMsg(''), 1800);
        return () => window.clearTimeout(t);
    }, [msg]);

    const reset = () => {
        setRect(null); setTarget(null); setPhase('pick'); setDelta({ dx: 0, dy: 0 }); deltaRef.current = { dx: 0, dy: 0 };
        if (target) { target.el.style.transform = ''; }
    };

    const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if ((e.target as Element).closest('.fz-clip-bar,.fz-clip-sheet,.fz-clip-foot')) return;
        if (phase === 'actions') { reset(); return; }
        if (phase === 'move' && target) {
            moveRef.current = { x: e.clientX, y: e.clientY };
            target.el.style.position = 'relative';
            try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch (err) { /* */ }
            return;
        }
        startRef.current = { x: e.clientX, y: e.clientY };
        setRect({ x: e.clientX, y: e.clientY, w: 0, h: 0 });
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch (err) { /* */ }
    };

    const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (phase === 'move' && target && moveRef.current) {
            const dx = e.clientX - moveRef.current.x;
            const dy = e.clientY - moveRef.current.y;
            deltaRef.current = { dx, dy };
            target.el.style.transform = `translate(${dx}px,${dy}px)`;
            setDelta({ dx, dy });
            return;
        }
        const s = startRef.current;
        if (!s) return;
        setRect({
            x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY),
            w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y),
        });
    };

    const onUp = () => {
        if (phase === 'move') {
            moveRef.current = null;
            const d = deltaRef.current;
            if (target && (Math.abs(d.dx) > 4 || Math.abs(d.dy) > 4)) {
                addClip({ kind: 'move', sel: target.sel, text: target.text, dx: d.dx, dy: d.dy });
                target.el.style.transform = '';
                setN(clipCount()); ping(); applyClips();
                setMsg('اتنقل ✓');
            } else if (target) {
                target.el.style.transform = '';
            }
            setPhase('pick'); setRect(null); setTarget(null);
            setDelta({ dx: 0, dy: 0 }); deltaRef.current = { dx: 0, dy: 0 };
            return;
        }
        const s = startRef.current;
        startRef.current = null;
        if (!s || !rect) return;
        if (rect.w < 24 || rect.h < 24) { setRect(null); return; }
        const t = pickTarget(rect);
        if (!t) { setMsg('مفيش حاجة تحت الإطار — جرّب تحيط الجزء نفسه'); setRect(null); return; }
        setTarget(t); setPhase('actions');
    };

    const act = (kind: ClipKind) => {
        if (!target) return;
        if (kind === 'move') { setPhase('move'); return; }
        addClip({ kind, sel: target.sel, text: target.text });
        setN(clipCount()); ping(); applyClips();
        setMsg(kind === 'hide' ? 'اتشال ✓' : 'اتعلّم ✓');
        setPhase('pick'); setRect(null); setTarget(null);
    };

    const undo = () => {
        const c = undoClip();
        ping(); applyClips();
        setN(clipCount());
        setMsg(c ? 'رجّعنا آخر تعديل' : 'مفيش تعديلات');
    };

    const resetAll = () => {
        if (!n) { setMsg('مفيش تعديلات'); return; }
        if (!window.confirm('ترجّع كل حاجة لأصلها؟ كل التعديلات هتتشال.')) return;
        resetClips(); ping(); applyClips(); setN(0);
        setMsg('رجعنا للأصل');
        reset();
    };

    const tb = target ? target.el.getBoundingClientRect() : null;

    return <div className="fz-clip-layer" role="dialog" aria-modal="true" aria-label="تحديد مساحة"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="fz-clip-bar">
            <span className="fz-clip-title">تحديد مساحة</span>
            <span className="fz-clip-count">{n ? `${arNum(n)} تعديل` : 'مفيش تعديلات'}</span>
            <button type="button" className="fz-clip-x" onClick={onClose} aria-label="اقفل">✕</button>
        </div>

        {/* إطار السحب */}
        {rect && phase !== 'move'
            ? <div className="fz-clip-frame" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
            : null}

        {/* إطار العنصر المختار */}
        {phase !== 'pick' && tb
            ? <div className="fz-clip-hit" ref={boxRef}
                style={{ left: tb.left, top: tb.top, width: tb.width, height: tb.height }} />
            : null}

        {phase === 'pick' && !rect
            ? <p className="fz-clip-hint">اسحب بإصبعك حوالين الجزء اللي عايزه</p>
            : null}
        {phase === 'move'
            ? <p className="fz-clip-hint">اسحب الجزء ده لمكانه الجديد{delta.dx || delta.dy ? ` · ${arNum(Math.round(delta.dx))}، ${arNum(Math.round(delta.dy))}` : ''}</p>
            : null}

        {phase === 'actions' && target
            ? <div className="fz-clip-sheet">
                <p className="fz-clip-target">{`الجزء المختار: «${target.label}»`}</p>
                <div className="fz-clip-acts">
                    <button type="button" className="fz-clip-act is-del" onClick={() => act('hide')}>امسح</button>
                    <button type="button" className="fz-clip-act" onClick={() => act('move')}>انقل</button>
                    <button type="button" className="fz-clip-act is-mark" onClick={() => act('mark')}>علّم</button>
                </div>
                <button type="button" className="fz-clip-again" onClick={reset}>اختار جزء تاني</button>
            </div>
            : null}

        {phase === 'pick'
            ? <div className="fz-clip-foot">
                <button type="button" className="fz-clip-btn" onClick={undo}>تراجع</button>
                <button type="button" className="fz-clip-btn" onClick={resetAll}>رجّع الأصل</button>
            </div>
            : null}

        {msg ? <p className="fz-clip-msg">{msg}</p> : null}
    </div>;
}
