// بوابة «الصورة لبس فعلاً»: موديل تصنيف حقيقي (MobileNet على TensorFlow.js) بيتحمّل من CDN
// وبيقرا الصورة زي ما المستخدم رفعها. عربية، أكل، منظر طبيعي، سكرين شوت أو أي حاجة مش لبس
// بترفض هنا قبل أي فحص تاني.
// لو الموديل مش حمل، الرفع بيقف برسالة واضحة — مفيش صورة بتعدي من غير فحص،
// ومابنقولش إن الفحص اتعمل وهو ما اتعملش.
const TF_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js';
const MOBILE_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js';

type Prediction = { className: string; probability: number };
type MobileNet = { classify: (input: HTMLImageElement, topk?: number) => Promise<Prediction[]> };

// أسماء الفئات في ImageNet اللي بتتحسب لبس. المطابقة على نص الاسم مش على رقم.
const GARMENT_WORDS = [
    'jersey', 't-shirt', 'tee shirt', 'shirt', 'polo', 'sweatshirt', 'sweater', 'cardigan',
    'suit', 'maillot', 'shorts', 'trunk', 'sock', 'stocking', 'uniform', 'jogging',
    'track suit', 'sportswear', 'tank suit', 'swimming trunks', 'apron', 'poncho', 'kimono',
    'sarong', 'abaya', 'jean', 'skirt', 'dress', 'bikini', 'brassiere', 'gown', 'vestment',
    'bib', 'jersey, t-shirt',
];

let modelPromise: Promise<MobileNet> | null = null;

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

async function loadModel(): Promise<MobileNet> {
    if (!modelPromise) {
        modelPromise = (async () => {
            const w = window as unknown as { tf?: unknown; mobilenet?: { load: (o?: unknown) => Promise<MobileNet> } };
            if (!w.tf) await loadScript(TF_URL);
            if (!w.mobilenet) await loadScript(MOBILE_URL);
            if (!w.mobilenet) throw new Error('mobilenet');
            return await w.mobilenet.load({ version: 2, alpha: 0.5 });
        })();
        modelPromise.catch(() => { modelPromise = null; });
    }
    return modelPromise;
}

function isGarment(className: string): boolean {
    const n = className.toLowerCase();
    return GARMENT_WORDS.some((w) => n.indexOf(w) >= 0);
}

export type GarmentVerdict = {
    state: 'garment' | 'not-garment' | 'unavailable';
    /** أعلى فئة اتعرّفت على الصورة، للتشخيص بس. */
    top?: string;
    prob?: number;
};

export async function garmentCheck(img: HTMLImageElement): Promise<GarmentVerdict> {
    try {
        const model = await loadModel();
        const preds = await model.classify(img, 5);
        if (!Array.isArray(preds) || preds.length === 0) return { state: 'not-garment' };
        const top = preds[0];
        if (isGarment(top.className)) return { state: 'garment', top: top.className, prob: top.probability };
        // صورة الطقم المطوية أو المعلّقة ساعات بتيجي في المرتبة التانية، فبنقبل لو أي
        // فئة لبس من الخمسة فوق بثقة معقولة — ومش بنقبل أي حاجة تانية.
        const strong = preds.slice(0, 5).find((p) => isGarment(p.className) && p.probability >= 0.15);
        if (strong) return { state: 'garment', top: strong.className, prob: strong.probability };
        return { state: 'not-garment', top: top.className, prob: top.probability };
    } catch (e) {
        return { state: 'unavailable' };
    }
}

// تحميل موديل اللبس بدري (اختياري) — الفحص بيحمّله لوحده لو مش محمّل.
export function preloadGarmentModel(): void {
    void loadModel().catch(() => { /* الفحص هو اللي هيقول لو مش حمل */ });
}
