import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAMEWEEKS, Player, Pos } from './data';
import { GW_STATE_LABEL, arClock, arDay, formationById, gwState, lockAt } from './gameweek';
import { Bench, POS_LABEL, Pitch, attachTeamDrag, teamSaveError } from './pitchkit';

// فريقي: نفس ملعب «نقاطي» بالحرف، بس من غير أي أرقام نقاط — مكان بناء التشكيلة والبدلاء وحفظها.
// التشكيلة واحدة في الشاشتين (نفس حالة التطبيق)، فأي تبديل هنا بيظهر في «نقاطي» والعكس.
export function MyTeam({ ids, captain, vice, bench, formation, byId, onSwap, onPromote, onDemote, onSaveTeam }: {
    ids: string[];
    captain: string;
    vice: string;
    bench: string[];
    formation?: string;
    byId: Map<string, Player>;
    onSwap?: (starterId: string, benchId: string) => void;
    onPromote?: (benchId: string) => void;
    onDemote?: (starterId: string) => void;
    onSaveTeam?: () => string;
}) {
    const gw = useMemo(() => {
        const rounds = GAMEWEEKS.slice().reverse();
        return rounds.find((g) => g.done > 0) || rounds[0];
    }, []);
    const gwSt = gw ? gwState(gw, Date.now()) : 'open';
    const lockLine = gw
        ? `${gwSt === 'open' ? 'القفل' : 'اتقفلت'} ${arDay(lockAt(gw))} الساعة ${arClock(lockAt(gw))}`
        : '';
    const need = formationById(formation || '4-4-2').need;
    const xi = ids.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    const benchPlayers = bench.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p));
    const captainName = captain && byId.get(captain) ? (byId.get(captain) as Player).name : '';

    const [selBench, setSelBench] = useState<string | null>(null);
    const [swapMsg, setSwapMsg] = useState<string | null>(null);
    const [saveMsg, setSaveMsg] = useState<string | null>(null);
    const [saveOk, setSaveOk] = useState(false);
    const winRef = useRef<HTMLDivElement | null>(null);

    // الضغط العادي لسه شغال زي «نقاطي»: بديل الأول وبعدين أساسي في نفس المركز.
    const pickBench = (id: string) => {
        const bp = byId.get(id);
        setSelBench(id);
        setSaveMsg(null);
        setSwapMsg(bp ? `اخترت ${bp.name} (${POS_LABEL[bp.pos]}) — دوس على أساسي في نفس المركز.` : null);
    };
    const pickStarter = (id: string) => {
        const st = byId.get(id);
        if (!selBench) {
            setSwapMsg(st ? `${st.name} أساسي — للتبديل: اسحب بديل من تحت مكانه، أو دوس على بديل الأول.` : null);
            return;
        }
        const bp = byId.get(selBench);
        if (!st || !bp) return;
        if (st.pos !== bp.pos) {
            setSwapMsg(`مش ينفع: ${bp.name} ${POS_LABEL[bp.pos]} و${st.name} ${POS_LABEL[st.pos]} — لازم نفس المركز.`);
            return;
        }
        onSwap?.(st.id, bp.id);
        setSwapMsg(`${bp.name} دخل مكان ${st.name} · نفس المركز (${POS_LABEL[st.pos]})`);
        setSelBench(null);
    };

    useEffect(() => {
        const root = winRef.current;
        if (!root) return;
        return attachTeamDrag(root, { byId, onSwap, onPromote, onDemote, onMessage: setSwapMsg, onDone: () => setSelBench(null), shirt: true });
    }, [byId, onSwap, onPromote, onDemote, JSON.stringify(ids), JSON.stringify(bench)]);

    const saveTeam = () => {
        const err = teamSaveError(xi, benchPlayers, need);
        if (err) {
            setSaveOk(false);
            setSaveMsg(err);
            return;
        }
        const res = onSaveTeam ? onSaveTeam() : 'اتحفظت التشكيلة';
        setSaveOk(true);
        setSaveMsg(res);
    };

    const emptySlot = () => setSwapMsg('الخانة فاضية — اختار لاعب من تاب «انتقالات» وهو ينزل هنا لو مركزه مناسب.');

    return <div className="fz-screen fz-points fz-mine">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">فريقي</span>
            <span className="fz-screen-icons" aria-hidden="true">★</span>
        </div>

        <div className="fz-screen fz-cv fz-cv12">
            <div className="fz-cv12-card">
                <span className="fz-cv12-edge" aria-hidden="true" />
                <div className="fz-cv12-top">
                    <span className="fz-cv12-logo">فانتزي العرب</span>
                    <span className="fz-cv12-issue">{gw ? `العدد ${gw.round}` : ''}</span>
                </div>
                <div className="fz-cv12-rule" aria-hidden="true" />
                <div className="fz-cv12-head">
                    <span className="fz-cv12-kicker">تشكيلة الفريق</span>
                    <span className="fz-cv12-state">{gw ? GW_STATE_LABEL[gwSt] : ''}</span>
                </div>
                <div className="fz-cv12-win" ref={winRef}>
                    {/* فريقي: من غير سعر ومن غير كورة ليموني — السحب من التيشيرت نفسه. */}
                    {/* اسم النادي تحت كل أساسي زي الدكة بالحرف (أمير، ٢٧ ديسمبر). */}
                    <Pitch picked={xi} need={need} captain={captain} vice={vice} plain showClub
                        onOpenPlayer={pickStarter} onOpenSlot={emptySlot} />
                    {benchPlayers.length > 0
                        ? <Bench plain bench={benchPlayers} captain={captain} vice={vice} onOpenPlayer={pickBench} onOpenSlot={emptySlot} />
                        : null}
                    <span className="fz-cv12-caption">
                        {captainName ? `تشكيلة الجولة · الكابتن ${captainName}` : 'تشكيلة الجولة'}
                    </span>
                    <p className="fz-team-hint">للتبديل: امسك تيشيرت اللاعب واسحب لحد ما يبقى فوق اللاعب التاني، وسيب — لازم نفس المركز.</p>
                    {swapMsg ? <p className="fz-team-swap-msg">{swapMsg}</p> : null}
                    <button type="button" className={saveOk ? 'fz-team-save is-ok' : 'fz-team-save'} onClick={saveTeam}>
                        {saveOk ? 'اتحفظت ✓' : 'حفظ التشكيلة'}
                    </button>
                    {saveMsg ? <p className={saveOk ? 'fz-team-save-msg is-ok' : 'fz-team-save-msg'}>{saveMsg}</p> : null}
                </div>
            </div>
            <p className="fz-cv12-line">{lockLine}</p>
        </div>

        {xi.length === 0
            ? <div className="fz-pt-note">
                <p className="fz-pt-note-title">لسه مفيش تشكيل</p>
                <p className="fz-pt-note-text">ابنِ فريقك من تاب «انتقالات»، وبعدها ارجع هنا تظبط الأساسيين والبدلاء وتحفظ.</p>
            </div>
            : null}
    </div>;
}
