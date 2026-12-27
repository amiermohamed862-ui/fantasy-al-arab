// فحص صورة الطقم في «ابداع»: الشكل، الشعار، والشخص. كله على الجهاز، ومفيش أي شعار بنضيفه.
// القاعدة الجديدة (أمير، ٢٧ ديسمبر): الفحص هو اللي يقرر — مفيش «أيوه» تتخطى الرفض.
import { CLUB_CREST } from './crests';

export type KitShape = { state: 'ok' | 'short' | 'unreadable'; ratio: number; area: number };

function makeCanvas(w: number, h: number) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
}

// --- الشكل: لازم تيشيرت + شورت على الأقل --------------------------------
// بنفصل الخلفية من حدود الصورة، وبعدها نسبة الطول للعرض بتقولنا الصورة فيها
// قطعتين (تيشيرت وشورت) ولا حتة واحدة. قميص لوحده نسبة الطول للعرض أقل من ١.١٥.
export function kitShape(img: HTMLImageElement): KitShape {
    const S = 128;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { state: 'unreadable', ratio: 0, area: 0 };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, S, S);
    const fit = Math.min(S / Math.max(1, img.width), S / Math.max(1, img.height));
    const fw = Math.max(1, Math.round(img.width * fit));
    const fh = Math.max(1, Math.round(img.height * fit));
    ctx.drawImage(img, Math.floor((S - fw) / 2), Math.floor((S - fh) / 2), fw, fh);
    const d = ctx.getImageData(0, 0, S, S).data;

    const key = (i: number) => ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const border: number[] = [];
    for (let x = 0; x < S; x++) { border.push(x * 4, ((S - 1) * S + x) * 4); }
    for (let y = 0; y < S; y++) { border.push((y * S) * 4, (y * S + S - 1) * 4); }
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
    const areaRatio = area / (S * S);
    if (area < 60 || areaRatio < 0.06) return { state: 'unreadable', ratio: 0, area: areaRatio };
    const bw = Math.max(1, x1 - x0 + 1);
    const bh = Math.max(1, y1 - y0 + 1);
    const ratio = bh / bw;
    return { state: ratio >= 1.15 ? 'ok' : 'short', ratio, area: areaRatio };
}

// --- الشعار: مطابقة قالب على بكسلات الصورة بس ---------------------------
// بحث من الخشن للدقيق: بنلف على أحجام مختلفة في نسخة صغيرة من الصورة (سريع وبيغطي
// الإزاحة)، وبعدها بندقّق حول أحسن المواضع في النسخة الكبيرة. المقارنة بالألوان
// على البكسلات اللي الشعار مش شفاف فيها. أي حاجة بنضيفها على الصورة ممنوعة —
// الفحص بيقرا اللي المستخدم رفعه بس.
type PhotoData = { r: Float32Array; g: Float32Array; b: Float32Array; W: number; H: number };

function prepPhoto(img: HTMLImageElement, maxSide: number): PhotoData | null {
    const k = Math.min(1, maxSide / Math.max(1, img.width, img.height));
    const W = Math.max(1, Math.round(img.width * k));
    const H = Math.max(1, Math.round(img.height * k));
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, W, H);
    const d = ctx.getImageData(0, 0, W, H).data;
    const r = new Float32Array(W * H), g = new Float32Array(W * H), b = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { r[i] = d[i * 4]; g[i] = d[i * 4 + 1]; b[i] = d[i * 4 + 2]; }
    return { r, g, b, W, H };
}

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

type Tmpl = { r: Float32Array; g: Float32Array; b: Float32Array; m: Uint8Array; n: number; ts: number; mr: number; mg: number; mb: number; vr: number; vg: number; vb: number };

function makeTemplate(crest: HTMLImageElement, ts: number): Tmpl | null {
    const t = makeCanvas(ts, ts);
    const tctx = t.getContext('2d', { willReadFrequently: true });
    if (!tctx) return null;
    tctx.clearRect(0, 0, ts, ts);
    tctx.drawImage(crest, 0, 0, ts, ts);
    const td = tctx.getImageData(0, 0, ts, ts).data;
    const r = new Float32Array(ts * ts), g = new Float32Array(ts * ts), b = new Float32Array(ts * ts);
    const m = new Uint8Array(ts * ts);
    let n = 0, sr = 0, sg = 0, sb = 0;
    for (let i = 0; i < ts * ts; i++) {
        r[i] = td[i * 4]; g[i] = td[i * 4 + 1]; b[i] = td[i * 4 + 2];
        if (td[i * 4 + 3] > 110) { m[i] = 1; n++; sr += r[i]; sg += g[i]; sb += b[i]; }
    }
    if (n < ts * ts * 0.15) return null;
    const mr = sr / n, mg = sg / n, mb = sb / n;
    let vr = 0, vg = 0, vb = 0;
    for (let i = 0; i < ts * ts; i++) {
        if (!m[i]) continue;
        const dr = r[i] - mr, dg = g[i] - mg, db = b[i] - mb;
        vr += dr * dr; vg += dg * dg; vb += db * db;
    }
    return { r, g, b, m, n, ts, mr, mg, mb, vr, vg, vb };
}

// ارتباط نورمالايزد بين باتش الصورة والقالب على بكسلات القالب بس (اللي مش شفافة).
function nccAt(photo: PhotoData, t: Tmpl, x: number, y: number): number {
    const { ts, m } = t;
    let sumR = 0, sumG = 0, sumB = 0;
    for (let ty = 0; ty < ts; ty++) {
        const row = (y + ty) * photo.W + x;
        const trow = ty * ts;
        for (let tx = 0; tx < ts; tx++) {
            const mi = trow + tx;
            if (!m[mi]) continue;
            const pi = row + tx;
            sumR += photo.r[pi]; sumG += photo.g[pi]; sumB += photo.b[pi];
        }
    }
    const mr = sumR / t.n, mg = sumG / t.n, mb = sumB / t.n;
    let numR = 0, numG = 0, numB = 0, vpR = 0, vpG = 0, vpB = 0;
    for (let ty = 0; ty < ts; ty++) {
        const row = (y + ty) * photo.W + x;
        const trow = ty * ts;
        for (let tx = 0; tx < ts; tx++) {
            const mi = trow + tx;
            if (!m[mi]) continue;
            const pi = row + tx;
            const pr = photo.r[pi] - mr, pg = photo.g[pi] - mg, pb = photo.b[pi] - mb;
            numR += pr * (t.r[mi] - t.mr);
            numG += pg * (t.g[mi] - t.mg);
            numB += pb * (t.b[mi] - t.mb);
            vpR += pr * pr; vpG += pg * pg; vpB += pb * pb;
        }
    }
    let total = 0, used = 0;
    if (vpR >= 1 && t.vr >= 1) { total += numR / (Math.sqrt(vpR) * Math.sqrt(t.vr)); used++; }
    if (vpG >= 1 && t.vg >= 1) { total += numG / (Math.sqrt(vpG) * Math.sqrt(t.vg)); used++; }
    if (vpB >= 1 && t.vb >= 1) { total += numB / (Math.sqrt(vpB) * Math.sqrt(t.vb)); used++; }
    return used === 0 ? 0 : total / used;
}

type Hit = { score: number; ts: number; x: number; y: number };

function coarseSearch(photo: PhotoData, t: Tmpl, strideDiv: number, minScore: number, out: Hit[]) {
    const { W, H } = photo;
    const { ts } = t;
    const stride = Math.max(2, Math.round(ts / strideDiv));
    for (let y = 0; y + ts <= H; y += stride) {
        for (let x = 0; x + ts <= W; x += stride) {
            const s = nccAt(photo, t, x, y);
            if (s >= minScore) out.push({ score: s, ts, x, y });
        }
    }
}

function bestAt(photo: PhotoData, crest: HTMLImageElement, ts: number, cx: number, cy: number, spread: number): Hit {
    let best: Hit = { score: 0, ts, x: cx, y: cy };
    const sizes = [ts - 2, ts, ts + 2];
    for (const s2 of sizes) {
        if (s2 < 12 || s2 > Math.min(photo.W, photo.H)) continue;
        const t = makeTemplate(crest, s2);
        if (!t) continue;
        const x0 = Math.max(0, cx - spread), y0 = Math.max(0, cy - spread);
        const x1 = Math.min(photo.W - s2, cx + spread), y1 = Math.min(photo.H - s2, cy + spread);
        for (let y = y0; y <= y1; y += 1) {
            for (let x = x0; x <= x1; x += 1) {
                const s = nccAt(photo, t, x, y);
                if (s > best.score) best = { score: s, ts: s2, x, y };
            }
        }
    }
    return best;
}

// تفاصيل المكان اللي الشعار اتطابق فيه: المنطقة اللي الشعار اتلاقى فيها لازم يكون فيها
// خطوط وتفاصيل وألوان كتير. المنطقة السادة أو اللون الواحد هي اللي كانت بتخلي المطابقة
// تدّي نتيجة عالية غلط على صور مش يونيفورم، فبترفض هنا.
export type CrestDetail = { edges: number; colors: number; sd: number; ok: boolean };

function detailAt(photo: PhotoData, x: number, y: number, ts: number): CrestDetail {
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    const x1 = Math.min(photo.W, x + ts), y1 = Math.min(photo.H, y + ts);
    const w = x1 - x0, h = y1 - y0;
    if (w < 8 || h < 8) return { edges: 0, colors: 0, sd: 0, ok: false };
    const luma = new Float32Array(w * h);
    const colors = new Set<number>();
    let sum = 0;
    for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
            const i = (y0 + yy) * photo.W + (x0 + xx);
            const r = photo.r[i], g = photo.g[i], b = photo.b[i];
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[yy * w + xx] = l;
            sum += l;
            colors.add(((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5));
        }
    }
    const mean = sum / (w * h);
    let varSum = 0, edges = 0;
    for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
            const l = luma[yy * w + xx];
            varSum += (l - mean) * (l - mean);
            if (xx + 1 < w) edges += Math.abs(l - luma[yy * w + xx + 1]);
            if (yy + 1 < h) edges += Math.abs(l - luma[(yy + 1) * w + xx]);
        }
    }
    const edgeMean = edges / (2 * Math.max(1, (w - 1)) * Math.max(1, (h - 1)));
    const sd = Math.sqrt(varSum / (w * h));
    const ok = edgeMean >= 4.5 && colors.size >= 14 && sd >= 12;
    return {
        edges: Math.round(edgeMean * 10) / 10,
        colors: colors.size,
        sd: Math.round(sd * 10) / 10,
        ok,
    };
}

export type CrestVerdict = {
    ok: boolean;
    /** الشعار اللي في الصورة شعار نادي تاني */
    other?: string;
    score: number;
    rival: number;
    rivalClub: string;
    /** تفاصيل المكان اللي الشعار اتطابق فيه — لازم يكون فيها تفاصيل مش لون سادة. */
    detail?: CrestDetail;
    ms: number;
};

export async function crestVerdict(img: HTMLImageElement, club: string): Promise<CrestVerdict> {
    const t0 = Date.now();
    const big = prepPhoto(img, 300);
    const small = prepPhoto(img, 150);
    const chosen = await loadCrest(club);
    const fail = (score: number): CrestVerdict => ({ ok: false, score: Math.round(score * 100) / 100, rival: 0, rivalClub: '', ms: Date.now() - t0 });
    if (!big || !small || !chosen) return fail(0);

    // ١) بحث خشن على الصورة الصغيرة، وكل نتيجة بتترجم لمكانها في الصورة الكبيرة.
    const hits: Hit[] = [];
    for (let frac = 0.08; frac <= 0.32; frac *= 1.10) {
        const ts = Math.max(14, Math.round(Math.min(small.W, small.H) * frac));
        const t = makeTemplate(chosen, ts);
        if (!t) continue;
        coarseSearch(small, t, 4, 0.35, hits);
    }
    hits.sort((a, b) => b.score - a.score);
    const top = hits.slice(0, 6).map((h) => ({ ...h, x: h.x * 2, y: h.y * 2, ts: h.ts * 2 }));

    // ٢) تدقيق حول أحسن المواضع في الصورة الكبيرة.
    let best: Hit = { score: 0, ts: 0, x: 0, y: 0 };
    for (const h of top) {
        const r = bestAt(big, chosen, h.ts, h.x, h.y, 5);
        if (r.score > best.score) best = r;
    }

    const accepted = best.score >= 0.55;

    // ٣) الشعار ده بتاع النادي المختار ولا نادي تاني؟ بنقارن نفس المكان بنفس الحجم
    // مع كل شعارات الأندية التانية.
    if (accepted) {
        const detail = detailAt(big, best.x, best.y, best.ts);
        let rival = 0, rivalClub = '';
        for (const c of Object.keys(CLUB_CREST)) {
            if (c === club) continue;
            const cr = await loadCrest(c);
            if (!cr) continue;
            const r = bestAt(big, cr, best.ts, best.x, best.y, 5);
            if (r.score > rival) { rival = r.score; rivalClub = c; }
        }
        // شعارات الأندية المصرية قريبة من بعض (أهلي وزمالك الاتنين أحمر وأبيض)،
        // فالفرق المطلوب صغير لكن لازم المختار يفضل الأول.
        const ok = best.score - rival >= 0.05 && detail.ok;
        return {
            ok,
            other: ok ? undefined : rivalClub,
            score: Math.round(best.score * 100) / 100,
            rival: Math.round(rival * 100) / 100,
            rivalClub,
            detail,
            ms: Date.now() - t0,
        };
    }

    // ٤) الشعار المختار مش موجود: نشوف لو الصورة فيها شعار نادي تاني واضح، عشان
    // نقول السبب الصح بدل «مش لاقيين».
    let otherClub = '', otherScore = 0;
    for (const c of Object.keys(CLUB_CREST)) {
        if (c === club) continue;
        const cr = await loadCrest(c);
        if (!cr) continue;
        let clubBest = 0;
        for (const frac of [0.12, 0.18, 0.26]) {
            const ts = Math.max(14, Math.round(Math.min(small.W, small.H) * frac));
            const t = makeTemplate(cr, ts);
            if (!t) continue;
            const out: Hit[] = [];
            coarseSearch(small, t, 5, 0.5, out);
            for (const h of out) if (h.score > clubBest) clubBest = h.score;
        }
        if (clubBest > otherScore) { otherScore = clubBest; otherClub = c; }
    }
    return {
        ok: false,
        other: otherScore >= 0.55 ? otherClub : undefined,
        score: Math.round(best.score * 100) / 100,
        rival: Math.round(otherScore * 100) / 100,
        rivalClub: otherClub,
        ms: Date.now() - t0,
    };
}

// --- الكلام المكتوب -------------------------------------------------------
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
