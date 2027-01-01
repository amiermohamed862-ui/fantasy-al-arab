// ===== مكان الإعلان جوه التطبيق (نسخة ١) =====
// بيقرا الإعلان الشغّال في المكان ده من على الجهاز. لو مفيش إعلان، مفيش أي مساحة بتظهر.
import React from 'react';
import { activeAd, type AdPlace } from './ads';
import { AdView } from './adview';

export function AdSlot({ place }: { place: AdPlace }) {
    const ad = activeAd(place);
    if (!ad) return null;
    return <div className="fz-ad-slot" data-adplace={place}><AdView ad={ad} /></div>;
}
