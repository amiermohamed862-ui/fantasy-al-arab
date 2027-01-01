// ===== المساحة الإعلانية — التخزين =====
// الإعلان بيتحفظ على الجهاز (نفس مفتاح اللوحة) والتطبيق بيقراه وبيعرضه في المكان اللي
// أمير اختاره. مفيش سيرفر: الإعلان بيبان على الجهاز ده بس، لحد ما يبقى فيه سيرفر يوزّعه.
export const AD_KEY = 'fantasy-arab.admin.ads.v1';

export type AdPlace = 'points' | 'table' | 'more' | 'free';
export type AdLook = 'card' | 'strip' | 'banner';
export type AdSize = 's' | 'm' | 'l';

export type Ad = {
    id: string;
    on: boolean;
    image: string;   // صورة بصيغة data URL، أو '' لإعلان نصي
    title: string;
    line: string;
    cta: string;     // نص الزرار
    link: string;
    imgScale: number;  // تكبير الصورة (١ = عادي)
    imgX: number;      // إزاحة أفقية كنسبة من عرض المساحة (-١..١)
    imgY: number;      // إزاحة رأسية كنسبة من ارتفاع المساحة
    place: AdPlace;
    // مساحة حرة: العنصر اللي بعديه بتتحط، والإزاحة جواه (من الضغطة المطولة).
    free?: { sel: string; tab: string };
    look: AdLook;
    size: AdSize;
    at: number;
};

export const AD_PLACES: { id: AdPlace; label: string; where: string }[] = [
    { id: 'points', label: 'نقاطي', where: 'تحت كارت النقاط' },
    { id: 'table', label: 'الترتيب', where: 'تحت جدول الترتيب' },
    { id: 'more', label: 'المزيد', where: 'آخر قايمة المزيد' },
];

export const AD_LOOKS: { id: AdLook; label: string; note: string }[] = [
    { id: 'card', label: 'كارت أنيق', note: 'صورة فوق ونص وزرار' },
    { id: 'strip', label: 'سطر مميز', note: 'سطر رفيع فيه صورة صغيرة' },
    { id: 'banner', label: 'بانر بصورة', note: 'الصورة خلفية والنص فوقها' },
];

export const AD_SIZES: { id: AdSize; label: string; note: string }[] = [
    { id: 's', label: 'صغير', note: 'أقل مساحة' },
    { id: 'm', label: 'متوسط', note: 'الأنسب' },
    { id: 'l', label: 'كبير', note: 'أوضح، بيطوّل الصفحة' },
];

export function placeLabel(id: AdPlace): string {
    return (AD_PLACES.find((p) => p.id === id) || AD_PLACES[0]).label;
}

export function lookLabel(id: AdLook): string {
    return (AD_LOOKS.find((p) => p.id === id) || AD_LOOKS[0]).label;
}

export function sizeLabel(id: AdSize): string {
    return (AD_SIZES.find((p) => p.id === id) || AD_SIZES[1]).label;
}

export function adsList(): Ad[] {
    try {
        const raw = window.localStorage.getItem(AD_KEY);
        if (!raw) return [];
        const v = JSON.parse(raw);
        return Array.isArray(v) ? (v as Ad[]) : [];
    } catch (e) { return []; }
}

export function saveAds(list: Ad[]): boolean {
    try { window.localStorage.setItem(AD_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}

export function newAd(): Ad {
    return {
        id: `ad-${Date.now().toString(36)}`, on: true, image: '', title: '', line: '', cta: '',
        link: '', imgScale: 1, imgX: 0, imgY: 0, place: 'table', look: 'card', size: 'm', at: Date.now(),
    };
}

// بيضيف أو يحدّث (لو الـid موجود) ويرجّع القايمة الجديدة.
export function upsertAd(ad: Ad): boolean {
    const list = adsList();
    const i = list.findIndex((x) => x.id === ad.id);
    const row = { ...ad, at: Date.now() };
    const next = i >= 0 ? list.map((x, k) => (k === i ? row : x)) : [row, ...list];
    return saveAds(next.slice(0, 20));
}

export function removeAd(id: string): boolean {
    return saveAds(adsList().filter((x) => x.id !== id));
}

export function toggleAd(id: string): boolean {
    return saveAds(adsList().map((x) => (x.id === id ? { ...x, on: !x.on } : x)));
}

// الإعلان اللي بيتعرض في مكان معيّن: أول إعلان شغّال في المكان ده. لو مفيش، مفيش مساحة.
// كل الإعلانات الحرة اللي في تاب معيّن.
export function freeAds(tab: string): Ad[] {
    return adsList().filter((a) => a && a.on && a.place === 'free' && a.free && a.free.tab === tab && a.free.sel);
}

// الإعلان اللي بيتعرض في مكان معيّن: أول إعلان شغّال في المكان ده. لو مفيش، مفيش مساحة.
export function activeAd(place: AdPlace): Ad | null {
    const l = adsList().filter((a) => a && a.on && a.place === place);
    const withContent = l.find((a) => (a.title || '').trim() || a.image);
    return withContent || null;
}

// قص الصورة على ١٦:٩ عشان البانر والكارت ميطلعوش مشوّشين، وترميز JPEG عشان الحجم.
export function wideImage(file: File, maxW = 1000): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const ratio = 16 / 9;
            let sw = img.width;
            let sh = Math.round(sw / ratio);
            if (sh > img.height) { sh = img.height; sw = Math.round(sh * ratio); }
            const sx = Math.round((img.width - sw) / 2);
            const sy = Math.round((img.height - sh) / 2);
            const outW = Math.max(1, Math.min(maxW, sw));
            const outH = Math.max(1, Math.round(outW / ratio));
            const c = document.createElement('canvas');
            c.width = outW; c.height = outH;
            const ctx = c.getContext('2d');
            if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canvas')); return; }
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad')); };
        img.src = url;
    });
}
