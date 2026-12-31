// فحص الصورة على سيرفر ابداع: كل صورة طقم أو كورة بتترفع للسيرفر قبل ما تتنشر.
// الفحص المحلي (سكرين شوت، تكرار، شكل) بيفضل شغال قبله كفلتر سريع.
const BASE = 'https://abda3-check.amiermohamed862.workers.dev';
const ENDPOINT = BASE + '/check';
const TIMEOUT_MS = 60000;

export type ServerVerdict = {
    decision: 'approved' | 'rejected' | 'needs_review' | 'error';
    message: string;
    code?: string;
    reasons?: string[];
    model?: string;
    ms?: number;
};

const FAILED: ServerVerdict = { decision: 'error', message: 'تعذّر فحص الصورة. جرّب تاني.' };

// الصورة عندنا data URL من التصغير — بنحوّلها لملف ونبعتها.
async function toBlob(url: string): Promise<Blob> {
    const res = await fetch(url);
    return await res.blob();
}

export async function serverCheck(imageUrl: string, kind: 'kit' | 'ball', club?: string): Promise<ServerVerdict> {
    try {
        const blob = await toBlob(imageUrl);
        const mime = blob.type || 'image/jpeg';
        const form = new FormData();
        form.append('image', blob, `upload.${mime.split('/')[1] || 'jpg'}`);
        form.append('kind', kind);
        if (kind === 'kit' && club) form.append('club', club);
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
        let res: Response;
        try {
            res = await fetch(ENDPOINT, { method: 'POST', body: form, signal: ctl.signal });
        } finally {
            clearTimeout(timer);
        }
        const data: any = await res.json().catch(() => null);
        // 429 (rate_limited) و400 (bad_request) بيرجّعوا رسالة عربي من السيرفر —
        // بنعرضها بالحرف بدل رسالة عامة، والرفع بيقف برضه.
        if (!res.ok) {
            const msg = data && typeof data.message === 'string' && data.message ? data.message : FAILED.message;
            const code = (data && typeof data.code === 'string' && data.code) || `http_${res.status}`;
            return { decision: 'error', message: msg, code };
        }
        if (!data || typeof data !== 'object') return { ...FAILED, code: 'bad_json' };
        const decision = data.decision;
        if (decision !== 'approved' && decision !== 'rejected' && decision !== 'needs_review') return FAILED;
        return {
            decision,
            message: String(data.message || ''),
            code: typeof data.code === 'string' ? data.code : undefined,
            reasons: Array.isArray(data.reasons) ? data.reasons.map(String) : undefined,
            model: typeof data.model === 'string' ? data.model : undefined,
            ms: typeof data.ms === 'number' ? data.ms : undefined,
        };
    } catch (e) {
        return { ...FAILED, code: (e as Error)?.name === 'AbortError' ? 'timeout' : 'net' };
    }
}

// ── حالة السيرفر (GET /health) — نسخة المالك بس ─────────────────────────
export type Health = {
    ok: boolean;
    service?: string;
    version?: string;
    storage?: string;
    /** هل مفتاح الموديل متسجل على السيرفر */
    model?: boolean | string;
    keySource?: string;
};

export async function getHealth(): Promise<{ ok: boolean; data?: Health; error?: string }> {
    try {
        const res = await fetch(BASE + '/health', { cache: 'no-store' });
        const data: any = await res.json().catch(() => null);
        if (!res.ok || !data) return { ok: false, error: `http_${res.status}` };
        return { ok: true, data };
    } catch (e) {
        return { ok: false, error: 'net' };
    }
}

// ── تبديل المفتاح (POST /key) — نسخة المالك بس ──────────────────────────
// السيرفر بيرفض لو المفتاح الحالي مش مطابق: 403 {ok:false, code:"not_owner"}.
export async function rotateKey(current: string, key: string): Promise<{ ok: boolean; code?: string; rotated?: boolean; status: number }> {
    try {
        const res = await fetch(BASE + '/key', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ current, key }),
        });
        const data: any = await res.json().catch(() => null);
        return {
            ok: Boolean(res.ok && data && data.ok),
            code: typeof data?.code === 'string' ? data.code : undefined,
            rotated: Boolean(data?.rotated),
            status: res.status,
        };
    } catch (e) {
        return { ok: false, code: 'net', status: 0 };
    }
}
