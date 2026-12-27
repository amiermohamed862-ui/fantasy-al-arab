// كشف الوشوش بموديل حقيقي (blazeface على TensorFlow.js) بيتحمّل من CDN.
// لو الموديل مش حمل، الرفع بيقف برسالة واضحة — مفيش صورة بتعدي من غير فحص،
// ومابنقولش إن الفحص اتعمل وهو ما اتعملش.
const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js';
const BLAZE_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/blazeface@0.1.0/dist/blazeface.min.umd.js';

type Face = { probability?: number | number[]; topLeft?: number[]; bottomRight?: number[] };
type BlazeFace = { estimateFaces: (input: HTMLImageElement, returnTensors?: boolean) => Promise<Face[]> };

let modelPromise: Promise<BlazeFace> | null = null;

function loadScript(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[data-fz="${src}"]`) as HTMLScriptElement | null;
        if (existing) {
            if (existing.getAttribute('data-ready') === '1') { resolve(); return; }
            existing.addEventListener('load', () => resolve());
            existing.addEventListener('error', () => reject(new Error('script')));
            return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.setAttribute('data-fz', src);
        s.onload = () => { s.setAttribute('data-ready', '1'); resolve(); };
        s.onerror = () => reject(new Error('script'));
        document.head.appendChild(s);
    });
}

async function loadModel(): Promise<BlazeFace> {
    if (!modelPromise) {
        modelPromise = (async () => {
            const w = window as unknown as { tf?: unknown; blazeface?: { load: () => Promise<BlazeFace> } };
            if (!w.tf) await loadScript(TF_URL);
            if (!w.blazeface) await loadScript(BLAZE_URL);
            if (!w.blazeface) throw new Error('blazeface');
            return await w.blazeface.load();
        })();
        // فشل التحميل مايتسجلش كنجاح: بنصفّر الوعد عشان المحاولة الجاية تحمّل تاني.
        modelPromise.catch(() => { modelPromise = null; });
    }
    return modelPromise;
}

export type PersonVerdict = 'clear' | 'person' | 'unavailable';

export async function personCheck(img: HTMLImageElement): Promise<PersonVerdict> {
    try {
        const model = await loadModel();
        const faces = await model.estimateFaces(img, false);
        // الوش لازم يكون بثقة عالية وحجمه معقول: النص المكتوب والأشكال الهندسية
        // ساعات بتطلع «وش» ضعيف، وده مش شخص.
        const w = Math.max(1, img.width), h = Math.max(1, img.height);
        const real = (Array.isArray(faces) ? faces : []).filter((f) => {
            const p = Array.isArray(f.probability) ? f.probability[0] : f.probability;
            if (typeof p === 'number' && p < 0.9) return false;
            const tl = f.topLeft, br = f.bottomRight;
            if (!Array.isArray(tl) || !Array.isArray(br)) return false;
            // الوش لازم يبقى جوه الصورة، ومش مربع ولا عريض: النص والأشكال بتطلع
            // مربعات كبيرة بره الحدود وهي مش وشوش.
            if (tl[0] < -2 || tl[1] < -2 || br[0] > w + 2 || br[1] > h + 2) return false;
            const fw = br[0] - tl[0], fh = br[1] - tl[1];
            if (fw <= 0 || fh <= 0) return false;
            const aspect = fw / fh;
            if (aspect < 0.45 || aspect > 1.3) return false;
            return (fw * fh) / (w * h) >= 0.005;
        });
        return real.length > 0 ? 'person' : 'clear';
    } catch (e) {
        return 'unavailable';
    }
}

// بيحمّل الموديل بدري لو حبيت (اختياري) — الفحص نفسه بيحمّله لوحده.
export function preloadPersonModel(): void {
    void loadModel().catch(() => { /* الفحص هو اللي هيقول لو مش حمل */ });
}
