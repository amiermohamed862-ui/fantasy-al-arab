// شبكة أمان عامة: التطبيق مايفضلش شاشة بيضا ولا يقفل لو حصل خطأ في الكود
// أو في بيانات محفوظة بايظة. كل حاجة هنا: (١) بتمسك الخطأ، (٢) بتقوله بالعربي،
// (٣) بتسجله في localStorage عشان يتشوف بعدين، (٤) ومبتلمسش تشكيلته ولا ترشيحاته.
import React from 'react';

const LOG_KEY = 'fantasy-arab.errors.v1';
const MAX_LOG = 10;

type ErrRow = { at: string; msg: string; where: string };

export function logError(msg: string, where: string) {
    try {
        const raw = window.localStorage.getItem(LOG_KEY);
        const list: ErrRow[] = raw ? (JSON.parse(raw) as ErrRow[]) : [];
        const next = [{ at: new Date().toISOString(), msg: String(msg).slice(0, 300), where: String(where).slice(0, 300) }, ...list].slice(0, MAX_LOG);
        window.localStorage.setItem(LOG_KEY, JSON.stringify(next));
    } catch (e) { /* التخزين مقفول: بنكتفي بالكونسول */ }
    try { console.error('[faa]', msg, where); } catch (e) {}
}

// شريط صغير فوق الشاشة، مبني بالـDOM مش بالـReact، عشان يشتغل حتى لو الشجرة وقعت.
let banner: HTMLElement | null = null;
let bannerTimer = 0;
export function showBanner(text: string) {
    try {
        if (!banner) {
            banner = document.createElement('div');
            banner.setAttribute('role', 'status');
            banner.dir = 'rtl';
            banner.style.cssText = 'position:fixed;z-index:2147483000;inset-inline:10px;bottom:calc(64px + env(safe-area-inset-bottom));'
                + 'background:#1b2430;color:#eaf2f8;border:1px solid rgba(212,255,63,.45);border-radius:14px;'
                + 'padding:10px 12px;font:600 12px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;'
                + 'box-shadow:0 10px 26px rgba(0,0,0,.5);display:flex;gap:10px;align-items:center;';
            document.body.appendChild(banner);
        }
        banner.textContent = text;
        banner.style.display = 'flex';
        window.clearTimeout(bannerTimer);
        bannerTimer = window.setTimeout(() => { if (banner) banner.style.display = 'none'; }, 8000);
    } catch (e) { /* مفيش DOM */ }
}

export function installGlobalSafety() {
    if (typeof window === 'undefined') return;
    window.addEventListener('error', (e) => {
        const err = (e as ErrorEvent).error as Error | undefined;
        logError(err && err.message ? err.message : (e as ErrorEvent).message || 'خطأ', (err && err.stack) || (e as ErrorEvent).filename || '');
        showBanner('حصل خطأ مؤقت — التطبيق شغال وبياناتك محفوظة.');
    });
    window.addEventListener('unhandledrejection', (e) => {
        const r = (e as PromiseRejectionEvent).reason as { message?: string; stack?: string } | undefined;
        logError((r && r.message) || 'وعد مرفوض', (r && r.stack) || '');
        showBanner('حصل خطأ مؤقت — التطبيق شغال وبياناتك محفوظة.');
    });
}

// دكتور التخزين: لو مفتاح من مفاتيح اللعبة اتخزن بشكل غلط (مش الشكل اللي الكود مستنيه)
// بنعمل نسخة احتياطية منه وبعدين نصلّحه للقيمة الافتراضية — عشان شاشة واحدة بايظة
// ماتقفلش التطبيق كله. النسخة الاحتياطية بتتحفظ باسم <key>.bak.
const SHAPES: { key: string; ok: (v: unknown) => boolean; fallback: unknown }[] = [
    { key: 'fantasy-arab.scout.v1', ok: Array.isArray, fallback: [] },
    { key: 'fantasy-arab.scoutlineup.v1', ok: (v) => !!v && typeof v === 'object' && Array.isArray((v as { xi?: unknown }).xi) && Array.isArray((v as { bench?: unknown }).bench), fallback: null },
    { key: 'fantasy-arab.squad.v1', ok: (v) => !!v && typeof v === 'object' && Array.isArray((v as { ids?: unknown }).ids), fallback: null },
    { key: 'fantasy-arab.extras.v1', ok: Array.isArray, fallback: [] },
];

export function healStorage() {
    try {
        for (const row of SHAPES) {
            const raw = window.localStorage.getItem(row.key);
            if (raw === null) continue;
            let value: unknown;
            let bad = false;
            try { value = JSON.parse(raw); } catch (e) { bad = true; }
            if (!bad && row.ok(value)) continue;
            try { window.localStorage.setItem(row.key + '.bak', raw); } catch (e) {}
            if (row.fallback === null) window.localStorage.removeItem(row.key);
            else window.localStorage.setItem(row.key, JSON.stringify(row.fallback));
            logError(`بيانات محفوظة بايظة في ${row.key} — اتعملت نسخة .bak`, 'healStorage');
        }
    } catch (e) { /* التخزين مقفول */ }
}

type BoundaryState = { err: Error | null; tries: number };

export class ErrorBoundary extends React.Component<{ children?: React.ReactNode }, BoundaryState> {
    state: BoundaryState = { err: null, tries: 0 };

    static getDerivedStateFromError(err: Error): Partial<BoundaryState> {
        return { err };
    }

    componentDidCatch(err: Error, info: React.ErrorInfo) {
        logError(err.message || 'خطأ في الشاشة', `${err.stack || ''} ${info.componentStack || ''}`);
    }

    render() {
        if (!this.state.err) return this.props.children;
        return <div data-faa-crash="1" dir="rtl" lang="ar" style={{ padding: '28px 18px', minHeight: '100vh', background: '#08090b', color: '#eaf2f8', fontFamily: 'system-ui,-apple-system,"Segoe UI",sans-serif' }}>
            <div style={{ maxWidth: 420, margin: '0 auto', border: '1px solid rgba(212,255,63,.35)', borderRadius: 18, padding: '20px 16px', background: '#101216' }}>
                <p style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800 }}>حصل خطأ في الشاشة دي</p>
                <p style={{ margin: '0 0 14px', fontSize: 12.5, lineHeight: 1.8, color: '#9aa4b0' }}>
                    التطبيق شغال وبياناتك محفوظة زي ما هي — تشكيلتك وترشيحاتك مش هتتغير.
                    جرّب تاني، ولو رجع نفس الخطأ اقفل الصفحة وافتحها.
                </p>
                <button type="button" onClick={() => this.setState({ err: null, tries: this.state.tries + 1 })}
                    style={{ width: '100%', padding: '12px', borderRadius: 12, border: 0, background: '#d4ff3f', color: '#0a0b0d', fontWeight: 900, fontSize: 13, fontFamily: 'inherit' }}>
                    حاول تاني
                </button>
                <button type="button" onClick={() => {
                    // تحديث حقيقي: بنجيب الصفحة من الشبكة برقم جديد (مش من الكاش)
                    try {
                        const u = window.location.href.split('#')[0].replace(/[?&](fix|v)=\d+/g, '');
                        const sep = u.indexOf('?') >= 0 ? '&' : '?';
                        window.location.replace(`${u}${sep}v=${String(Date.now()).slice(-6)}`);
                    } catch (e) { window.location.reload(); }
                }}
                    style={{ width: '100%', marginTop: 8, padding: '12px', borderRadius: 12, border: '1px solid #2a3038', background: 'transparent', color: '#c7ced7', fontWeight: 700, fontSize: 12.5, fontFamily: 'inherit' }}>
                    حدّث الصفحة
                </button>
                <p style={{ margin: '12px 0 0', fontSize: 10.5, color: '#6b7480', wordBreak: 'break-word' }}>
                    {`التفاصيل: ${String(this.state.err && this.state.err.message).slice(0, 160)}`}
                </p>
            </div>
        </div>;
    }
}
