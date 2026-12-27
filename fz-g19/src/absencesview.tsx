// تاب «غيابات الجولة»: كل لاعب مش هيلعب الجولة الجاية، ومعه سبب ومصدر.
// مفيش سطر من غير مصدر، ولو مفيش حاجة متأكدة بتقول كده بوضوح بدل ما تفضل فاضية من غير تفسير.
import React from 'react';
import { Player } from './data';
import { POS_LABEL } from './pitchkit';
import { TabIcon } from './tabicon';
import { Absence, ABSENCE_REASON_AR, ABSENCES_FILE_NOTE, ABSENCES_GENERATED_AT } from './absences';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ar = (v: number | string) => String(v).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);

function arDate(iso: string): string {
    if (!iso) return '';
    const parts = iso.slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    return `${ar(parts[2])}/${ar(parts[1])}`;
}

export function AbsencesScreen({ round, list, byId }: {
    round: number;
    list: Absence[];
    byId: Map<string, Player>;
}) {
    const shown = list.filter((a) => byId.has(a.id));
    return <div className="fz-screen fz-abs-screen">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">غيابات الجولة</span>
            <span className="fz-screen-icons" aria-hidden="true">
                {shown.length > 0 ? <span className="fz-abs-count">{`${ar(shown.length)} مش هيلعبوا`}</span> : null}
                <TabIcon id="absences" />
            </span>
        </div>

        <div className="fz-abs-wrap">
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
                    {ABSENCES_GENERATED_AT ? <p className="fz-abs-empty-date">{`آخر تحديث للغيابات ${arDate(ABSENCES_GENERATED_AT)}`}</p> : null}
                </div>
                : <>
                    <ul className="fz-abs-list">
                        {shown.map((a) => {
                            const p = byId.get(a.id) as Player;
                            const many = a.rounds.length > 1;
                            return <li key={a.id} className="fz-abs-row">
                                <span className="fz-abs-badge">{ABSENCE_REASON_AR[a.reason]}</span>
                                <span className="fz-abs-body">
                                    <span className="fz-abs-name">{p.name}</span>
                                    <span className="fz-abs-meta">{`${p.clubName} · ${POS_LABEL[p.pos]}`}</span>
                                    {a.note ? <span className="fz-abs-note">{a.note}</span> : null}
                                    {many
                                        ? <span className="fz-abs-rounds">{`غايب في الجولات ${a.rounds.map((r) => ar(r)).join(' · ')}`}</span>
                                        : null}
                                    <span className="fz-abs-src">
                                        {'المصدر: '}
                                        {a.sourceUrl
                                            ? <a className="fz-abs-link" href={a.sourceUrl} target="_blank" rel="noreferrer">{a.source}</a>
                                            : a.source}
                                        {a.date ? ` · ${arDate(a.date)}` : ''}
                                    </span>
                                </span>
                            </li>;
                        })}
                    </ul>
                    <p className="fz-abs-foot">
                        {`${ar(shown.length)} لاعب. اللي مش في القايمة معناه مفيش خبر مؤكد عنه، مش إنه متاح.`}
                        {ABSENCES_FILE_NOTE ? ` آخر تحديث ${arDate(ABSENCES_GENERATED_AT)}.` : ''}
                    </p>
                </>}
        </div>
    </div>;
}
