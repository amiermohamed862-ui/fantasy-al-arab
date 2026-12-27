// فحص الصورة بموديل رؤية حقيقي (Gemini) — اختياري، وبمفتاح المستخدم نفسه.
// المفتاح بيتخزن في المتصفح بتاعه بس (localStorage)، ومابيتكتبش في الكود ولا في الريبو
// ولا في أي لوج، ومابيتطبعش في أي رسالة. لو مفيش مفتاح أو النداء فشل، الفحص المحلي
// هو اللي بيشتغل، وبنقول للمستخدم أنهي واحد اشتغل.
const KEY_STORE = 'fantasy-arab.geminikey.v1';
const MODEL = 'gemini-2.0-flash';
const TIMEOUT_MS = 20000;

export type VisionVerdict = {
    state: 'ok' | 'fail' | 'unavailable';
    reason?: string;
    /** أنهي قاعدة اللي وقعت، عشان نقول السبب بالعربي. */
    rule?: 'kit' | 'crest' | 'person' | 'offensive';
    ms: number;
};

export function getVisionKey(): string {
    try {
        const v = window.localStorage.getItem(KEY_STORE);
        return v && v.trim().length >= 20 ? v.trim() : '';
    } catch (e) {
        return '';
    }
}

export function setVisionKey(raw: string): boolean {
    const v = (raw || '').trim();
    if (v.length < 20) return false;
    try {
        window.localStorage.setItem(KEY_STORE, v);
        return true;
    } catch (e) {
        return false;
    }
}

export function clearVisionKey(): void {
    try {
        window.localStorage.removeItem(KEY_STORE);
    } catch (e) { /* التخزين مقفول */ }
}

function toJpegBase64(img: HTMLImageElement, maxSide = 768): string {
    const k = Math.min(1, maxSide / Math.max(1, img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, w, h);
    const url = c.toDataURL('image/jpeg', 0.86);
    const i = url.indexOf(',');
    return i >= 0 ? url.slice(i + 1) : '';
}

type Raw = { kit?: boolean; crest?: boolean; person?: boolean; offensive?: boolean; reason?: string };

function buildPrompt(clubLabel: string): string {
    return [
        'أنت فاحص صور لتطبيق فانتزي العرب. افحص الصورة بدقة وجاوب بـJSON بس.',
        `النادي المختار: ${clubLabel}.`,
        'الحقول المطلوبة:',
        'kit: هل الصورة تصميم يونيفورم فريق كرة قدم فيه تيشيرت وشورت على الأقل؟ (true/false)',
        'crest: هل شعار النادي المذكور فوق ظاهر فعلاً جوه الصورة؟ (true/false). لو الصورة فيها شعار نادي تاني، رجّع false.',
        'person: هل في الصورة أي إنسان (راجل أو ست أو طفل)، حتى لو وشه مش باين؟ (true/false)',
        'offensive: هل في الصورة كلام أو محتوى مش مناسب؟ (true/false)',
        'reason: سبب قصير جدًا بالعربي العامي لو أي حقل false (سطر واحد)، وإلا سلسلة فاضية.',
        'مثال: {"kit":true,"crest":true,"person":false,"offensive":false,"reason":""}',
    ].join('\n');
}

export async function visionCheck(img: HTMLImageElement, clubLabel: string): Promise<VisionVerdict> {
    const t0 = Date.now();
    const key = getVisionKey();
    if (!key) return { state: 'unavailable', ms: 0 };
    const b64 = toJpegBase64(img);
    if (!b64) return { state: 'unavailable', ms: Date.now() - t0 };

    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
                contents: [{ parts: [{ text: buildPrompt(clubLabel) }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }] }],
                generationConfig: { temperature: 0, responseMimeType: 'application/json' },
            }),
        });
        if (!res.ok) return { state: 'unavailable', ms: Date.now() - t0 };
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) return { state: 'unavailable', ms: Date.now() - t0 };
        let raw: Raw;
        try {
            raw = JSON.parse(text) as Raw;
        } catch (e) {
            const m = text.match(/\{[\s\S]*\}/);
            if (!m) return { state: 'unavailable', ms: Date.now() - t0 };
            raw = JSON.parse(m[0]) as Raw;
        }
        const reason = (raw.reason || '').trim();
        if (raw.kit === false) return { state: 'fail', rule: 'kit', reason, ms: Date.now() - t0 };
        if (raw.person === true) return { state: 'fail', rule: 'person', reason, ms: Date.now() - t0 };
        if (raw.offensive === true) return { state: 'fail', rule: 'offensive', reason, ms: Date.now() - t0 };
        if (raw.crest === false) return { state: 'fail', rule: 'crest', reason, ms: Date.now() - t0 };
        if (raw.kit === true && raw.crest === true && raw.person === false) return { state: 'ok', reason, ms: Date.now() - t0 };
        return { state: 'unavailable', ms: Date.now() - t0 };
    } catch (e) {
        return { state: 'unavailable', ms: Date.now() - t0 };
    } finally {
        window.clearTimeout(timer);
    }
}
