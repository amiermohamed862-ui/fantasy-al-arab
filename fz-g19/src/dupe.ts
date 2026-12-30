// منع رفع نفس الصورة مرتين (طلب أمير ٣٠/١٢).
// بصمتين لكل صورة:
//   ١) بصمة محتوى (SHA-256 على الصورة المخزّنة نفسها) — بتلقط الملف المتطابق بالظبط.
//   ٢) بصمتين إدراكيتين ١٦×١٦ (aHash + dHash = ٢٥٦ بت لكل واحدة) — بيلقطوا نفس الصورة لو
//      اتعملت save/compress أو اتكبّرت/اتصغّرت شوية، لأنهم بيقارنوا توزيع الإضاءة مش البايتات.
//      الاتنين لازم يكونوا قريبين عشان نعتبرها نفس الصورة: الفرق المسموح ١٢ بت من ٢٥٦
//      (الصور المتطابقة بعد إعادة الضغط بتفرق ٠–١ بت، والصور المختلفة ٥٠+).
export type Fp = { h: string; a: string; d: string };

const N = 16;
const TOLERANCE = 12;

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('load'));
        img.src = src;
    });
}

async function contentHash(text: string): Promise<string> {
    try {
        const buf = new TextEncoder().encode(text);
        const digest = await crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
        return '';
    }
}

// aHash: الصورة ١٦×١٦ رمادي، وكل بكسل بيتقارن بمتوسط الصورة.
// dHash: الفرق بين كل بكسل واللي جنبه — أدق في التفريق بين صورتين مختلفين.
async function perceptual(src: string): Promise<{ a: string; d: string }> {
    try {
        const img = await loadImage(src);
        const lumAt = (w: number, h: number) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const g = c.getContext('2d');
            if (!g) return null;
            g.drawImage(img, 0, 0, w, h);
            const d = g.getImageData(0, 0, w, h).data;
            const out: number[] = [];
            for (let i = 0; i < d.length; i += 4) out.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            return out;
        };
        const square = lumAt(N, N);
        if (!square) return { a: '', d: '' };
        const avg = square.reduce((x, y) => x + y, 0) / square.length;
        const a = square.map((v) => (v >= avg ? '1' : '0')).join('');
        const wide = lumAt(N + 1, N);
        if (!wide) return { a, d: '' };
        let d = '';
        for (let y = 0; y < N; y += 1) {
            for (let x = 0; x < N; x += 1) d += wide[y * (N + 1) + x] > wide[y * (N + 1) + x + 1] ? '1' : '0';
        }
        return { a, d };
    } catch (e) {
        return { a: '', d: '' };
    }
}

export async function fingerprint(dataUrl: string): Promise<Fp> {
    const [h, per] = await Promise.all([contentHash(dataUrl), perceptual(dataUrl)]);
    return { h, a: per.a, d: per.d };
}

function bits(a: string, b: string): number {
    if (!a || !b || a.length !== b.length) return Number.MAX_SAFE_INTEGER;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1;
    return diff;
}

export function sameImage(a: Fp | undefined | null, b: Fp | undefined | null): boolean {
    if (!a || !b) return false;
    if (a.h && b.h && a.h === b.h) return true;
    return bits(a.a, b.a) <= TOLERANCE && bits(a.d, b.d) <= TOLERANCE;
}
