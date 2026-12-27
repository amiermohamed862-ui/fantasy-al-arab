// فحص صورة الطقم قبل النشر: الشعار، إن الطقم كامل، والوشوش. كله على جهاز المستخدم، مفيش سيرفر.
//
// قاعدة ثابتة: الفحص مايرفضش طقم واضح وصح أبدًا. أي حاجة مش متأكدين منها بتبقى سؤال
// للمستخدم («الشعار باين؟» / «الطقم كامل؟») مش رفض. الرفض الوحيد: صورة فيها وش شخص،
// وده كمان بيتقال بصراحة لما المتصفح مايعرفش يفحصها.
import { CLUB_CREST } from './crests';

export type CrestCheck = { score: number; confident: boolean; rival?: number };
export type KitShapeCheck = { state: 'full' | 'fragment' | 'unsure'; ratio: number; area: number };
export type FaceCheck = 'none' | 'found' | 'unsupported';

function makeCanvas(w: number, h: number) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

// --- الطقم كامل ولا حتة قميص؟ -------------------------------------------
// بنفصل الخلفية من حدود الصورة (flood fill من الأطراف) وبعدها نقيس أبعاد الجسم:
// الطقم الكامل (قميص + شورت + شراب) طويل بالنسبة لعرضه، والقميص لوحده أقرب للمربع.
export function kitShape(img: HTMLImageElement): KitShapeCheck {
    const S = 128;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { state: 'unsure', ratio: 0, area: 0 };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, S, S);
    // نحافظ على نسبة الصورة بدل ما نضغطها
    const fit = Math.min(S / Math.max(1, img.width), S / Math.max(1, img.height));
    const fw = Math.max(1, Math.round(img.width * fit));
    const fh = Math.max(1, Math.round(img.height * fit));
    ctx.drawImage(img, Math.floor((S - fw) / 2), Math.floor((S - fh) / 2), fw, fh);
    const d = ctx.getImageData(0, 0, S, S).data;

    const key = (i: number) => ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const border: number[] = [];
    for (let x = 0; x < S; x++) { border.push((0 * S + x) * 4, ((S - 1) * S + x) * 4); }
    for (let y = 0; y < S; y++) { border.push((y * S + 0) * 4, (y * S + S - 1) * 4); }
    const counts = new Map<number, number>();
    border.forEach((i) => { const k = key(i); counts.set(k, (counts.get(k) || 0) + 1); });
    let mk = 0, mc = -1;
    counts.forEach((v, k) => { if (v > mc) { mc = v; mk = k; } });
    let br = 0, bg = 0, bb = 0, bn = 0;
    border.forEach((i) => { if (key(i) === mk) { br += d[i]; bg += d[i + 1]; bb += d[i + 2]; bn++; } });
    br /= bn || 1; bg /= bn || 1; bb /= bn || 1;

    const likeBg = new Uint8Array(S * S);
    for (let p = 0; p < S * S; p++) {
        const i = p * 4;
        likeBg[p] = Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb) <= 90 ? 1 : 0;
    }
    const seen = new Uint8Array(S * S);
    const queue: number[] = [];
    const push = (p: number) => { if (likeBg[p] && !seen[p]) { seen[p] = 1; queue.push(p); } };
    for (let x = 0; x < S; x++) { push(x); push((S - 1) * S + x); }
    for (let y = 0; y < S; y++) { push(y * S); push(y * S + S - 1); }
    for (let qi = 0; qi < queue.length; qi++) {
        const p = queue[qi], x = p % S, y = (p - x) / S;
        if (x > 0) push(p - 1);
        if (x < S - 1) push(p + 1);
        if (y > 0) push(p - S);
        if (y < S - 1) push(p + S);
    }

    let x0 = S, y0 = S, x1 = -1, y1 = -1, area = 0;
    for (let p = 0; p < S * S; p++) {
        if (seen[p]) continue;
        area++;
        const x = p % S, y = (p - x) / S;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (area < 40) return { state: 'unsure', ratio: 0, area: area / (S * S) };
    const bw = Math.max(1, x1 - x0 + 1);
    const bh = Math.max(1, y1 - y0 + 1);
    const ratio = bh / bw;
    const areaRatio = area / (S * S);
    if (areaRatio < 0.06) return { state: 'unsure', ratio, area: areaRatio };
    if (ratio >= 1.45) return { state: 'full', ratio, area: areaRatio };
    if (ratio <= 1.18) return { state: 'fragment', ratio, area: areaRatio };
    return { state: 'unsure', ratio, area: areaRatio };
}

// --- الشعار ---------------------------------------------------------------
// مطابقة قالب: بناخد شعار النادي اللي في التطبيق ونلفّ بيه على الصورة بأحجام مختلفة،
// وبنسجل أعلى تطابق (normalized cross-correlation) على البكسلات اللي الشعار مش شفاف فيها.
const crestCache = new Map<string, HTMLImageElement>();

function loadCrest(club: string): Promise<HTMLImageElement | null> {
    const src = CLUB_CREST[club];
    if (!src) return Promise.resolve(null);
    const cached = crestCache.get(club);
    if (cached) return Promise.resolve(cached);
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { crestCache.set(club, img); resolve(img); };
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

type PhotoData = { r: Float32Array; g: Float32Array; b: Float32Array; W: number; H: number };

function prepPhoto(photo: HTMLImageElement): PhotoData | null {
    const MAX = 200;
    const k = Math.min(1, MAX / Math.max(1, photo.width, photo.height));
    const W = Math.max(1, Math.round(photo.width * k));
    const H = Math.max(1, Math.round(photo.height * k));
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(photo, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const r = new Float32Array(W * H), g = new Float32Array(W * H), b = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { r[i] = d[i * 4]; g[i] = d[i * 4 + 1]; b[i] = d[i * 4 + 2]; }
    return { r, g, b, W, H };
}

// أعلى تطابق بين شعار واحد والصورة: بنلف على أحجام مختلفة وبنجيب أعلى correlation
// متوسط على القنوات التلاتة (اللون بيفرق شعار عن التاني أكتر من الرمادي).
function matchScore(photo: PhotoData, crest: HTMLImageElement): number {
    const { r, g, b, W, H } = photo;
    const minSide = Math.min(W, H);
    let best = 0;
    for (const frac of [0.10, 0.14, 0.19, 0.26, 0.34, 0.44]) {
        const ts = Math.max(12, Math.round(minSide * frac));
        if (ts > minSide) continue;
        const t = makeCanvas(ts, ts);
        const tctx = t.getContext('2d', { willReadFrequently: true });
        if (!tctx) continue;
        tctx.clearRect(0, 0, ts, ts);
        tctx.drawImage(crest, 0, 0, ts, ts);
        const td = tctx.getImageData(0, 0, ts, ts).data;
        const idx: number[] = [];
        const tr = new Float32Array(ts * ts), tg = new Float32Array(ts * ts), tb = new Float32Array(ts * ts);
        for (let i = 0; i < ts * ts; i++) {
            tr[i] = td[i * 4]; tg[i] = td[i * 4 + 1]; tb[i] = td[i * 4 + 2];
            if (td[i * 4 + 3] > 120) idx.push(i);
        }
        if (idx.length < ts * ts * 0.15) continue;
        const chan: [Float32Array, Float32Array][] = [[tr, r], [tg, g], [tb, b]];
        const mean: number[] = [], sdev: number[] = [];
        for (const [tt] of chan) {
            let m = 0;
            for (const i of idx) m += tt[i];
            m /= idx.length;
            let v = 0;
            for (const i of idx) { const d0 = tt[i] - m; v += d0 * d0; }
            mean.push(m);
            sdev.push(Math.sqrt(v));
        }
        if (sdev[0] < 1 && sdev[1] < 1 && sdev[2] < 1) continue;
        const stride = Math.max(2, Math.round(ts / 8));
        for (let y = 0; y + ts <= H; y += stride) {
            for (let x = 0; x + ts <= W; x += stride) {
                let total = 0, used = 0;
                for (let ci = 0; ci < 3; ci++) {
                    const [tt, pp] = chan[ci];
                    if (sdev[ci] < 1) continue;
                    let pm = 0;
                    for (const i of idx) pm += pp[(y + ((i / ts) | 0)) * W + x + (i % ts)];
                    pm /= idx.length;
                    let num = 0, varI = 0;
                    for (const i of idx) {
                        const iv = pp[(y + ((i / ts) | 0)) * W + x + (i % ts)] - pm;
                        num += iv * (tt[i] - mean[ci]);
                        varI += iv * iv;
                    }
                    if (varI < 1) continue;
                    total += num / (Math.sqrt(varI) * sdev[ci]);
                    used++;
                }
                if (used === 0) continue;
                const score = total / used;
                if (score > best) best = score;
            }
        }
    }
    return best;
}

export async function crestMatch(photo: HTMLImageElement, club: string): Promise<CrestCheck> {
    const chosen = await loadCrest(club);
    if (!chosen) return { score: 0, confident: false };
    const data = prepPhoto(photo);
    if (!data) return { score: 0, confident: false };
    const mine = matchScore(data, chosen);
    // شعار تاني للمقارنة: لو الصورة فيها شعار نادي مختلف، الفرق بيبان هنا
    // وساعتها بنسأل بدل ما ندّعي إن شعار النادي اللي اختاره ظاهر.
    const other = await loadCrest(club === 'ahly' ? 'zamalek' : 'ahly');
    const rival = other ? matchScore(data, other) : 0;
    const score = Math.round(mine * 100) / 100;
    const other2 = Math.round(rival * 100) / 100;
    return { score, rival: other2, confident: mine >= 0.6 && mine - rival >= 0.05 };
}

// --- الوشوش ---------------------------------------------------------------
// FaceDetector موجود في كروم بس (وأحيانًا متقفل). لما مايكونش موجود بنقولها بصراحة،
// ومابنقولش إن الفحص اتعمل.
export async function faceCheck(img: HTMLImageElement): Promise<FaceCheck> {
    const FD = (window as unknown as { FaceDetector?: new (o?: { fastMode?: boolean; maxDetectedFaces?: number }) => { detect: (s: CanvasImageSource) => Promise<unknown[]> } }).FaceDetector;
    if (!FD) return 'unsupported';
    try {
        const det = new FD({ fastMode: true, maxDetectedFaces: 6 });
        const faces = await det.detect(img);
        return Array.isArray(faces) && faces.length > 0 ? 'found' : 'none';
    } catch (e) {
        return 'unsupported';
    }
}

// --- الكلام المكتوب -------------------------------------------------------
// بيتبحث في اللي بيكتبه في خانة الاسم بس. الكلام اللي متطبع جوه الصورة نفسه
// مش بيتقرأ من المتصفح، وده متقال للمستخدم صريح.
const BAD_WORDS = [
    'شرموط', 'شراميط', 'قحبه', 'قحاب', 'عرص', 'خول', 'متناك', 'نياك', 'طيز',
    'لبوه', 'خرا', 'زبر', 'عاهر', 'داعر', 'منيوك', 'كس', 'نيك',
];

function normalize(s: string): string {
    return s
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/[ىئ]/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/(.)\1{2,}/g, '$1$1')
        .toLowerCase();
}

export function moderateText(text: string): string | null {
    const norm = normalize(text);
    const tokens = norm.split(/[^a-z\u0621-\u064A0-9]+/).filter(Boolean);
    for (const w of BAD_WORDS) {
        const t = normalize(w);
        if (tokens.indexOf(t) >= 0) return w;
        if (t.length >= 4 && norm.indexOf(t) >= 0) return w;
    }
    return null;
}
