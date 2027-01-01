// ===== شكل الإعلان جوه التطبيق =====
// الملف ده عرض بس (مفيش قراءة من التخزين) عشان اللوحة تستخدمه كمعاينة حية،
// وadslot.owner.tsx بيقرا الإعلان من الجهاز ويرسمه في المكان المختار.
import React from 'react';
import type { Ad } from './ads';

export function AdView({ ad }: { ad: Ad }) {
    if (!ad) return null;
    const hasImage = !!ad.image;
    const title = (ad.title || '').trim();
    const line = (ad.line || '').trim();
    const cta = (ad.cta || '').trim();
    const link = (ad.link || '').trim();

    const inner = ad.look === 'strip'
        ? <>
            {hasImage
                ? <span className="fz-ad-thumb" style={{ backgroundImage: `url(${ad.image})` }} aria-hidden="true" />
                : <span className="fz-ad-thumb fz-ad-thumb-empty" aria-hidden="true">★</span>}
            <span className="fz-ad-body">
                <span className="fz-ad-tag">إعلان</span>
                <span className="fz-ad-title">{title || 'إعلانك'}</span>
                {line ? <span className="fz-ad-line">{line}</span> : null}
            </span>
            <span className="fz-ad-chev" aria-hidden="true">‹</span>
        </>
        : <>
            {hasImage && ad.look === 'card' ? <span className="fz-ad-img" style={{ backgroundImage: `url(${ad.image})` }} aria-hidden="true" /> : null}
            <span className="fz-ad-body">
                <span className="fz-ad-tag">إعلان</span>
                <span className="fz-ad-title">{title || 'إعلانك'}</span>
                {line ? <span className="fz-ad-line">{line}</span> : null}
                {cta ? <span className="fz-ad-cta">{cta}</span> : null}
            </span>
        </>;

    const cls = `fz-ad fz-ad-${ad.look} fz-ad-${ad.size}${hasImage ? ' has-img' : ''}`;
    // البانر بيحط الصورة خلفية الكارت نفسه، عشان النص يقعد فوقها.
    const style = ad.look === 'banner' && hasImage ? { backgroundImage: `url(${ad.image})` } : undefined;
    return link
        ? <a className={cls} style={style} href={link} target="_blank" rel="noopener noreferrer">{inner}</a>
        : <div className={cls} style={style}>{inner}</div>;
}
