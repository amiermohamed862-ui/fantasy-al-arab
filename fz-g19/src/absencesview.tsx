// شاشة «غيابات الجولة»: كل لاعب مش هيلعب الجولة الجاية، ومعه سبب ومصدر.
// مفيش سطر من غير مصدر، ولو مفيش حاجة متأكدة بتقول كده بوضوح بدل ما تفضل فاضية من غير تفسير.
import React from 'react';
import { Player } from './data';
import { POS_LABEL } from './pitchkit';
import { Absence, ABSENCE_REASON_AR, ABSENCES_GENERATED_AT } from './absences';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ar = (v: number | string) => String(v).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);

export function AbsencesSheet({ round, list, byId, onClose }: {
    round: number;
    list: Absence[];
    byId: Map<string, Player>;
    onClose: () => void;
}) {
    const shown = list.filter((a) => byId.has(a.id));
    return <div className="fz-sheet fz-abs">
        <div className="fz-sheet-head">
            <span className="fz-sheet-title">غيابات الجولة</span>
            <button type="button" className="fz-x" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <p className="fz-abs-sub">
            {`اللاعيبة اللي مش هيلعبوا الجولة ${ar(round)} — إصابة واضحة أو إيقاف، وكل واحد جنبه مصدره.`}
        </p>

        {shown.length === 0
            ? <div className="fz-abs-empty">
                <p className="fz-abs-empty-title">{`مفيش غيابات متأكدة للجولة ${ar(round)}`}</p>
                <p className="fz-abs-empty-text">
                    الشاشة دي بتعرض بس اللاعيبة اللي خبرهم مؤكد بمصدر منشور، أو اللي أخدوا طرد في الجولة اللي فاتت.
                    لسه مفيش حاجة اتأكدت للجولة دي، ومش بنعلّم حد غايب بالتخمين.
                </p>
                {ABSENCES_GENERATED_AT ? <p className="fz-abs-empty-date">{`آخر تحديث للغيابات ${ar(ABSENCES_GENERATED_AT.slice(0, 10))}`}</p> : null}
            </div>
            : <ul className="fz-abs-list">
                {shown.map((a) => {
                    const p = byId.get(a.id) as Player;
                    return <li key={a.id} className="fz-abs-row">
                        <span className="fz-abs-badge">{ABSENCE_REASON_AR[a.reason]}</span>
                        <span className="fz-abs-body">
                            <span className="fz-abs-name">{p.name}</span>
                            <span className="fz-abs-meta">{`${p.clubName} · ${POS_LABEL[p.pos]}`}</span>
                            {a.note ? <span className="fz-abs-note">{a.note}</span> : null}
                            <span className="fz-abs-src">{`المصدر: ${a.source}${a.date ? ` · ${a.date}` : ''}`}</span>
                        </span>
                    </li>;
                })}
            </ul>}
    </div>;
}
