// الحكم النهائي على صورة الطقم: الشكل + الشخص + الشعار. الفحص هو اللي يقرر،
// ومفيش أي طريق يتخطى الرفض. كل رفض بيقول السبب بالعربي.
import { crestVerdict, kitShape } from './kitcheck';
import { personCheck } from './personcheck';

export type KitVerdict = {
    ok: boolean;
    message?: string;
    debug?: unknown;
};

export async function verifyKit(
    img: HTMLImageElement,
    club: string,
    clubLabel: string,
    labelOf: (id: string) => string,
): Promise<KitVerdict> {
    const shape = kitShape(img);
    const [person, crest] = await Promise.all([personCheck(img), crestVerdict(img, club)]);
    const debug = { shape, person, crest };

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
    if (shape.state === 'unreadable') {
        return { ok: false, message: 'مش قادرين نقرا الصورة. جرّب صورة أوضح.', debug };
    }
    if (shape.state === 'short') {
        return { ok: false, message: 'الصورة لازم يكون فيها تيشيرت وشورت على الأقل — اللي مرفوع شكله حتة واحدة.', debug };
    }
    if (!crest.found) {
        return { ok: false, message: `مش لاقيين شعار ${clubLabel} في الصورة.`, debug };
    }
    if (!crest.ok) {
        const other = crest.rivalClub ? ` — الشعار اللي فيها أقرب لشعار ${labelOf(crest.rivalClub)}` : '';
        return { ok: false, message: `الشعار اللي في الصورة مش شعار ${clubLabel}${other}.`, debug };
    }
    return { ok: true, debug };
}
