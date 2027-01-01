// ===== شكل الإعلان جوه التطبيق =====
// الملف ده عرض بس (مفيش قراءة من التخزين) عشان اللوحة تستخدمه كمعاينة حية،
// وadslot.owner.tsx بيقرا الإعلان من الجهاز ويرسمه في المكان المختار.
import React from 'react';
import type { Ad } from './ads';

// الصورة بتترسم <img> جوه صندوق مقصوص، فبتتحرك وتتكبّر بـtransform —
// نفس الإزاحة والتكبير اللي اتعملوا بالإيد في اللوحة بيظهروا هنا بالحرف.
function Photo({ ad, cls }: { ad: Ad; cls: string }) {
    const s = ad.imgScale && ad.imgScale > 0 ? ad.imgScale : 1;
    const x = typeof ad.imgX === 'number' ? ad.imgX : 0;
    const y = typeof ad.imgY === 'number' ? ad.imgY : 0;
    return <span className={cls}>
        <img src={ad.image} alt="" style={{ transform: `translate(${x * 100}%, ${y * 100}%) scale(${s})` }} />
    </span>;
}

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
                ? <Photo ad={ad} cls="fz-ad-thumb" />
                : <span className="fz-ad-thumb fz-ad-thumb-empty" aria-hidden="true">★</span>}
            <span className="fz-ad-body">
                <span className="fz-ad-tag">إعلان</span>
                <span className="fz-ad-title">{title || 'إعلانك'}</span>
                {line ? <span className="fz-ad-line">{line}</span> : null}
            </span>
            <span className="fz-ad-chev" aria-hidden="true">‹</span>
        </>
        : <>
            {hasImage && ad.look === 'card' ? <Photo ad={ad} cls="fz-ad-img" /> : null}
            {hasImage && ad.look === 'banner' ? <Photo ad={ad} cls="fz-ad-bg" /> : null}
            <span className="fz-ad-body">
                <span className="fz-ad-tag">إعلان</span>
                <span className="fz-ad-title">{title || 'إعلانك'}</span>
                {line ? <span className="fz-ad-line">{line}</span> : null}
                {cta ? <span className="fz-ad-cta">{cta}</span> : null}
            </span>
        </>;

    const cls = `fz-ad fz-ad-${ad.look} fz-ad-${ad.size}${hasImage ? ' has-img' : ''}`;
    // البانر بيحط الصورة خلفية الكارت نفسه، عشان النص يقعد فوقها.
    return link
        ? <a className={cls} href={link} target="_blank" rel="noopener noreferrer">{inner}</a>
        : <div className={cls}>{inner}</div>;
}
