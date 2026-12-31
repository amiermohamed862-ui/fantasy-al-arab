// ===== نسخة المالك (v1 — وحدة التحكم) =====
// مسموح فيها المفتاح المحلي والفلتر المحلي لرفعاته هو، وسيرفر ابداع برضه هو اللي
// بيقول القرار النهائي. الملف ده ما بيتحمّلش في باندل الفانز خالص.
import React, { useState } from 'react';
import { verifyKit } from './kitverify';
import { personCheck } from './personcheck';
import { clearVisionKey, getVisionKey, setVisionKey, visionCheckBallImage, NOKEY_POLICY, NOKEY_NOTE } from './visioncheck';
import { tx } from './adminstore';

export type LocalNote = { kind: 'reject' | 'review'; text: string } | null;

export async function localKitCheck(
    img: HTMLImageElement, club: string, clubLabel: string, labelOf: (id: string) => string,
): Promise<LocalNote> {
    const v = await verifyKit(img, club, clubLabel, labelOf);
    if (v.ok) return null;
    if (v.doubt) return { kind: 'review', text: v.doubt };
    return { kind: 'reject', text: v.message || 'الصورة مش مقبولة.' };
}

export async function localBallCheck(img: HTMLImageElement): Promise<LocalNote> {
    const v = await visionCheckBallImage(img);
    if (v.state === 'reject' || v.state === 'error') return { kind: 'reject', text: v.message || 'الصورة مش مقبولة.' };
    if (v.state === 'unsure') return { kind: 'review', text: v.reason || v.message || 'الفحص فيه شك في الصورة دي.' };
    if (v.state === 'pass') return null;
    const who = await personCheck(img);
    if (who === 'person') return { kind: 'reject', text: 'ممنوع يكون في أشخاص في الصورة. ارفع تصميم الكورة بس.' };
    return NOKEY_POLICY === 'review' ? { kind: 'review', text: NOKEY_NOTE } : null;
}

// بانل مفتاح Gemini — بيخص نسخة المالك بس، وبيتعرض مرة واحدة في آخر خطوة الرفع.
export function KeyPanel() {
    const [hasKey, setHasKey] = useState<boolean>(() => Boolean(getVisionKey()));
    const [keyDraft, setKeyDraft] = useState('');
    const [keyMsg, setKeyMsg] = useState('');
    return <div className="fz-cr-key">
        <p className="fz-cr-key-title">فحص بموديل رؤية (Gemini) — نسخة المالك</p>
        {hasKey
            ? <>
                <p className="fz-cr-key-on">المفتاح متسجل على الجهاز ده ✓ — الفحص المحلي بيتم بموديل رؤية حقيقي، وسيرفر ابداع هو اللي بيقول القرار النهائي.</p>
                <button type="button" className="fz-cr-sec" onClick={() => { clearVisionKey(); setHasKey(false); setKeyDraft(''); setKeyMsg('اتمسح. رجعنا للفحص المحلي.'); }}>امسح المفتاح</button>
            </>
            : <>
                <p className="fz-cr-key-note">من غير مفتاح، الفحص المحلي هو اللي شغال. لو حطيت مفتاح Gemini، الصورة بتتراجع محليًا بموديل رؤية قبل ما تروح للسيرفر.</p>
                <label className="fz-cr-field">
                    <span className="fz-cr-label">مفتاح Gemini</span>
                    <input className="fz-cr-input" type="password" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)}
                        placeholder="الصق المفتاح هنا" autoComplete="off" spellCheck={false} />
                </label>
                <button type="button" className="fz-cr-sec" onClick={() => {
                    if (setVisionKey(keyDraft)) { setHasKey(true); setKeyDraft(''); setKeyMsg('اتحفظ على الجهاز ده بس — مش بيتبعت لأي حد.'); }
                    else setKeyMsg('المفتاح ده شكله مش كامل. الصقه كامل من Google AI Studio.');
                }}>احفظ المفتاح</button>
            </>}
        {keyMsg ? <p className="fz-cr-key-note">{keyMsg}</p> : null}
        <p className="fz-cr-key-note">المفتاح بيتخزن في المتصفح ده بس، ومابيتكتبش في الكود ولا في أي ملف بننشره.</p>
        <p className="fz-cr-key-note">{tx('privacy.line')}</p>
    </div>;
}
