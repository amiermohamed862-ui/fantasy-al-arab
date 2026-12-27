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

// أعلى تطابق بين شعار واحد والصورة: أحجام مختلفة ومواضع مختلفة، ومتوسط القنوات التلاتة.
function matchScore(photo: PhotoData, crest: HTMLImageElement, scales: number[], strideDiv: number): number {
    const { r, g, b, W, H } = photo;
    const minSide = Math.min(W, H);
    let best = 0;
    for (const frac of scales) {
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
            for (const i of idx) { const dd = tt[i] - m; v += dd * dd; }
            mean.push(m);
            sdev.push(Math.sqrt(v));
        }
        if (sdev[0] < 1 && sdev[1] < 1 && sdev[2] < 1) continue;
        const stride = Math.max(2, Math.round(ts / strideDiv));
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

export type CrestVerdict = {
    ok: boolean;
    score: number;
    rival: number;
    rivalClub: string;
    /** false لما الشعار مش موجود خالص */
    found: boolean;
    ms: number;
};

// مقارنة الشعار المختار بكل شعارات الأندية: الأول سريع على الصورة الصغيرة،
// وبعدها تدقيق على الصورة الأكبر للمختار ولأقرب تلات منافسين.
export async function crestVerdict(img: HTMLImageElement, club: string): Promise<CrestVerdict> {
    const t0 = Date.now();
    const clubs = Object.keys(CLUB_CREST);
    const small = prepPhoto(img, 120);
    const big = prepPhoto(img, 200);
    const chosen = await loadCrest(club);
    if (!small || !big || !chosen) return { ok: false, score: 0, rival: 0, rivalClub: '', found: false, ms: Date.now() - t0 };

    const quick: { club: string; score: number }[] = [];
    for (const c of clubs) {
        const cr = await loadCrest(c);
        if (!cr) continue;
        quick.push({ club: c, score: matchScore(small, cr, [0.14, 0.22, 0.32], 6) });
    }
    quick.sort((a, b) => b.score - a.score);
    const rivals = quick.filter((q) => q.club !== club).slice(0, 3);

    const mine = matchScore(big, chosen, [0.10, 0.14, 0.19, 0.26, 0.34], 8);
    let rival = 0, rivalClub = '';
    for (const r of rivals) {
        const cr = await loadCrest(r.club);
        if (!cr) continue;
        const s = matchScore(big, cr, [0.10, 0.14, 0.19, 0.26, 0.34], 8);
        if (s > rival) { rival = s; rivalClub = r.club; }
    }
    const found = mine >= 0.5;
    const ok = found && mine >= 0.58 && mine - rival >= 0.08;
    return {
        ok,
        score: Math.round(mine * 100) / 100,
        rival: Math.round(rival * 100) / 100,
        rivalClub,
        found,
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
