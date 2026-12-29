// الحكم النهائي على صورة الطقم: الشكل + الشخص + الشعار. الفحص هو اللي يقرر،
// ومفيش أي طريق يتخطى الرفض. كل رفض بيقول السبب بالعربي.
import { crestVerdict, kitShape } from './kitcheck';
import { personCheck } from './personcheck';
import { garmentCheck } from './garmentcheck';
import { visionCheckImage } from './visioncheck';
import { CLUB_CREST } from './crests';

export type KitVerdict = {
    ok: boolean;
    message?: string;
    /** شك من الموديل: مش مخالفة، بس مش سليم أكيد — بتروح «محتاج مراجعة». */
    doubt?: string;
    debug?: unknown;
};

export async function verifyKit(
    img: HTMLImageElement,
    club: string,
    clubLabel: string,
    labelOf: (id: string) => string,
): Promise<KitVerdict> {
    // لو المستخدم حاطط مفتاح Gemini، الفحص بيبقى بموديل رؤية حقيقي. لو مفيش مفتاح
    // أو النداء فشل/اتأخر، بنرجع للفحص المحلي — مش بنوقف الرفع.
    const vision = await visionCheckImage(img, clubLabel, CLUB_CREST[club] || '');
    // موديل الرؤية رفض: بنعرض رسالته بالحرف زي ما أمير كتبها، من غير أي فحص محلي بديل.
    if (vision.state === 'reject' || vision.state === 'error') {
        return { ok: false, message: vision.message, debug: { check: 'vision', vision } };
    }
    // موديل الرؤية وافق: خلصنا، من غير ما نشغّل الفحص المحلي.
    if (vision.state === 'unsure') {
        return { ok: false, doubt: vision.reason || vision.message, message: vision.message, debug: { check: 'vision', vision } };
    }
    if (vision.state === 'pass') return { ok: true, debug: { check: 'vision', vision } };

    // مفيش مفتاح على الجهاز: الفحص المحلي هو اللي بيشتغل، وبنقول للمستخدم إن الفحص
    // الكامل محتاج مفتاح — مش بنسيبها تفشل في صمت.
    const shape = kitShape(img);
    const [garment, person, crest] = await Promise.all([garmentCheck(img), personCheck(img), crestVerdict(img, club)]);
    const debug = { check: 'local', needsKey: vision.state === 'nokey', vision, shape, garment, person, crest };

    if (person === 'unavailable') {
        return {
            ok: false,
            message: 'مش قادرين نشغّل فحص الصور دلوقتي — الفحص محتاج نت عشان يحمّل الموديل. جرّب ترفع تاني بعد شوية.',
            debug,
        };
    }
    if (person === 'person') {
        return { ok: false, message: 'الصورة فيها شخص. ارفع تصميم اليونيفورم بس، من غير أي حد في الصورة.', debug };
    }
    // ١) الصورة نفسها لازم تكون لبس. لو الموديل مش حمل، الرفع بيقف — مش بيعدي على الفاضي.
    if (garment.state === 'unavailable') {
        return {
            ok: false,
            message: 'مش قادرين نشغّل فحص الصور دلوقتي — الفحص محتاج نت عشان يحمّل الموديل. جرّب ترفع تاني بعد شوية.',
            debug,
        };
    }
    if (garment.state === 'not-garment') {
        return { ok: false, message: 'الصورة دي مش لبس. ارفع تصميم يونيفورم فيه تيشيرت وشورت بس.', debug };
    }

    if (shape.state === 'unreadable') {
        return { ok: false, message: 'مش قادرين نقرا الصورة. جرّب صورة أوضح.', debug };
    }
    if (shape.state === 'short') {
        return { ok: false, message: 'الصورة لازم يكون فيها تيشيرت وشورت على الأقل — اللي مرفوع شكله حتة واحدة.', debug };
    }
    if (!crest.ok) {
        // الشعار اتطابق مكان فيه لون سادة أو من غير تفاصيل — المطابقة دي مش دليل.
        if (crest.detail && !crest.detail.ok && crest.score >= 0.55) {
            return { ok: false, message: `الشعار اللي اتطابقش ${clubLabel} مش واضح — المكان اللي اتطابق فيه لون سادة من غير تفاصيل. ارفع صورة الشعار فيها باين وواضح.`, debug };
        }
        if (crest.other) {
            return { ok: false, message: `الشعار اللي في الصورة مش شعار ${clubLabel} — ده شعار ${labelOf(crest.other)}.`, debug };
        }
        return { ok: false, message: `مش لاقيين شعار ${clubLabel} في الصورة.`, debug };
    }
    return { ok: true, debug };
}
