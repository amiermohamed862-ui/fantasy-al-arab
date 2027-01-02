// ===== لوحة التحكم جوه التطبيق =====
// بتتفتح من ضغطة طويلة على علامة التطبيق في شريط الشاشة (أو من اللوحة نفسها بعد كده).
// أول مرة بتطلب باسورد بيتحدد هنا ويتحفظ على الجهاز، وبعدها بتطلبه كل مرة.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CLUBS } from './data';
import {
    addDesign, adminSync, alertsState, checkAdminPass, clearAdminPass, clubLabel, deleteDesign,
    designsList, originalOf, passSet, playerOverrides, playersAll, rejectReview, reviewsList,
    acceptReview, saveAlerts, savePlayerOverrides, saveTexts, setAdminPass, squareImage,
    TEXT_DEFS, textsAll, type Design, type PlayerEdit, type Review,
    addPlayerRow, addedPlayers, blockImage, blockedList, logAdd, logList, removeAddedPlayer, unblockAll,
    blockedPlayers, blockPlayer, unblockPlayer, tabsOffList, setTabOff,
    backupDump, backupInfo, markBackup, noticesList, addNotice,
    recipientsList, addRecipient, removeRecipient,
    type AddedPlayer, type LogRow, type Notice, type Recipient,
} from './adminstore';
import { HealthPill } from './panelhealth';
import { AdView } from './adview';
import {
    AD_LOOKS, AD_PLACES, AD_SIZES, adsList, lookLabel, newAd, placeLabel, removeAd, sizeLabel,
    toggleAd, upsertAd, wideImage, type Ad,
} from './ads';
import { placingId, setPlacing } from './adplace';
import { fingerprint } from './dupe';
import { millions } from './pitchkit';
import { notificationPermission, askNotificationPermission } from './notify';
import { clipCount } from './clipedit';

type Sec = 'review' | 'designs' | 'players' | 'texts' | 'alerts' | 'log' | 'ads';

function arNum(n: number) {
    return String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

export function AdminGate({ onClose, unlocked: preUnlocked, onClips }: { onClose: () => void; unlocked?: boolean; onClips?: () => void }) {
    const [unlocked, setUnlocked] = useState(!!preUnlocked);
    const [hasPass, setHasPass] = useState(() => passSet());
    const [p1, setP1] = useState('');
    const [p2, setP2] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, []);

    if (unlocked) return <AdminPanel onClose={onClose} onClips={onClips} />;

    const submit = async () => {
        setErr('');
        if (busy) return;
        if (!hasPass) {
            if (p1.trim().length < 4) { setErr('الباسورد لازم ٤ حروف أو أرقام على الأقل.'); return; }
            if (p1 !== p2) { setErr('الباسوردين مش زي بعض.'); return; }
            setBusy(true);
            const ok = await setAdminPass(p1.trim());
            setBusy(false);
            if (!ok) { setErr('التخزين مقفول في المتصفح ده، فالباسورد مش هيتحفظ.'); return; }
            setP1(''); setP2('');
            setHasPass(true);
            setUnlocked(true);
            return;
        }
        setBusy(true);
        const ok = await checkAdminPass(p1);
        setBusy(false);
        if (!ok) { setErr('الباسورد غلط.'); return; }
        setP1('');
        setUnlocked(true);
    };

    return <div className="fz-adm-wrap" role="dialog" aria-modal="true" aria-label="لوحة التحكم">
        <div className="fz-adm-gate">
            <div className="fz-adm-top">
                <span className="fz-adm-title">لوحة التحكم</span>
                <button type="button" className="fz-adm-x" onClick={onClose} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-adm-lead">{hasPass
                ? 'ادخل باسورد اللوحة عشان تفتح التعديل.'
                : 'أول مرة: حدّد باسورد للوحة. بيتحفظ على الجهاز ده بس، ومحدش يقدر يفتح اللوحة من غيره.'}</p>
            <label className="fz-adm-field">
                <span>{hasPass ? 'الباسورد' : 'باسورد جديد'}</span>
                <input type="password" inputMode="text" autoComplete="off" value={p1}
                    onChange={(e) => setP1(e.target.value)} />
            </label>
            {hasPass ? null : <label className="fz-adm-field">
                <span>تأكيد الباسورد</span>
                <input type="password" autoComplete="off" value={p2} onChange={(e) => setP2(e.target.value)} />
            </label>}
            {err ? <p className="fz-adm-err">{err}</p> : null}
            <button type="button" className="fz-adm-primary" onClick={() => { void submit(); }} disabled={busy}>
                {busy ? '...' : hasPass ? 'دخول' : 'حفظ الباسورد وابدأ'}
            </button>
            {hasPass ? <button type="button" className="fz-adm-link" onClick={() => {
                if (window.confirm('تمسح باسورد اللوحة وتحدد واحد جديد؟')) { clearAdminPass(); setHasPass(false); setP1(''); setP2(''); setErr(''); }
            }}>نسيت الباسورد — امسحه وحدد واحد جديد</button> : null}
            <p className="fz-adm-note">اللوحة دي على الجهاز ده بس. مفيش سيرفر، فالتعديلات مش بتوصل لموبايل تاني.</p>
        </div>
    </div>;
}

const PANEL_TABS: { id: string; label: string }[] = [
    { id: 'points', label: 'نقاطي' },
    { id: 'mine', label: 'فريقي' },
    { id: 'team', label: 'انتقالات' },
    { id: 'scout', label: 'اسكاوتنج' },
    { id: 'absences', label: 'غيابات الجولة' },
    { id: 'stats', label: 'الإحصائيات' },
    { id: 'table', label: 'الترتيب' },
    { id: 'coaches', label: 'المدربين' },
    { id: 'create', label: 'ابداع' },
    { id: 'leagues', label: 'الدوريات' },
    { id: 'updates', label: 'التحديثات' },
    { id: 'more', label: 'المزيد' },
];

// لوحة «أقسام»: شبكة ٢×٢ فيها أسرع ٤ حاجات، تحتها شريط التابات، تحتها السجل،
// وتحتهم أدوات اللوحة القديمة زي ما هي (محتاج مراجعة، التصميمات، اللاعبين، النصوص، التنبيهات، السجل).
function AdminPanel({ onClose, onClips }: { onClose: () => void; onClips?: () => void }) {
    const [sec, setSec] = useState<Sec | 'home'>('home');
    // أول ما وضع «حدّد مكان» يبدأ، اللوحة تقفل عشان يشوف التطبيق.
    useEffect(() => {
        const onPlace = () => { if (placingId()) onClose(); };
        window.addEventListener('fz-place-changed', onPlace);
        return () => window.removeEventListener('fz-place-changed', onPlace);
    }, [onClose]);
    const [rev, setRev] = useState<Review[]>(() => reviewsList());
    const [des, setDes] = useState<Design[]>(() => designsList());
    const [msg, setMsg] = useState('');
    const flash = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(''), 2200); };

    const [off, setOff] = useState<string[]>(() => tabsOffList());
    const [banOpen, setBanOpen] = useState(false);
    const [banQ, setBanQ] = useState('');
    const [notOpen, setNotOpen] = useState(false);
    const [notText, setNotText] = useState('');
    const [people, setPeople] = useState<Recipient[]>(() => recipientsList());
    const [picked, setPicked] = useState<string[]>([]);
    const [newName, setNewName] = useState('');
    const [newHandle, setNewHandle] = useState('');
    const [backup, setBackup] = useState(() => backupInfo());
    const [blockedIds, setBlockedIds] = useState<string[]>(() => blockedPlayers());
    const logs = logList();
    const notes = noticesList();
    const added = addedPlayers();

    const toggleTab = (id: string, label: string) => {
        const next = off.indexOf(id) < 0;
        if (!setTabOff(id, next)) { flash('التخزين مقفول في المتصفح ده.'); return; }
        setOff(tabsOffList());
        logAdd(`${next ? 'قفل' : 'فتح'} تاب «${label}»`);
        flash(next ? `تاب «${label}» اتقفل.` : `تاب «${label}» رجع.`);
    };

    const banImage = async () => {
        const last = des[0];
        if (!last) { flash('مفيش صورة منشورة تحظرها.'); return; }
        if (!window.confirm(`تحظر صورة «${last.title}» وتشيلها من الجاليري؟`)) return;
        const fp = await fingerprint(last.image);
        blockImage(fp);
        deleteDesign(last.id);
        setDes(designsList());
        logAdd(`حظر صورة: ${last.title}`);
        flash('الصورة اتحظرت واتشالت.');
    };

    const banPlayerNow = (id: string, name: string) => {
        if (!blockPlayer(id)) { flash('التخزين مقفول في المتصفح ده.'); return; }
        setBlockedIds(blockedPlayers());
        logAdd(`حظر لاعب: ${name}`);
        flash(`«${name}» اتشال من الاختيار.`);
        setBanQ('');
    };

    const doBackup = () => {
        const { json, bytes } = backupDump();
        const blob = new Blob([json], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `fantasy-arab-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        markBackup(bytes);
        setBackup(backupInfo());
        logAdd(`نسخة احتياطية (${Math.round(bytes / 1024)} كيلو)`);
        flash('النسخة نزلت على جهازك.');
    };

    const saveNotice = () => {
        const t = notText.trim();
        if (t.length < 3) { flash('اكتب نص الإشعار الأول.'); return; }
        if (!picked.length) { flash('اختار مستلم واحد على الأقل.'); return; }
        if (!addNotice(t, picked)) { flash('التخزين مقفول في المتصفح ده.'); return; }
        const names = people.filter((p) => picked.indexOf(p.id) >= 0).map((p) => p.name);
        logAdd(`إشعار مخصّص (${arNum(picked.length)} مستلم: ${names.join('، ')})`);
        setNotText('');
        setPicked([]);
        setNotOpen(false);
        flash('الإشعار اتحفظ في الطابور. مش هيتبعت لحد ما يبقى فيه خدمة إشعارات.');
    };

    const addPerson = () => {
        const n = newName.trim();
        const h = newHandle.trim();
        if (n.length < 2) { flash('اكتب اسم المستلم.'); return; }
        if (h.length < 3) { flash('اكتب رقم أو إيميل المستلم.'); return; }
        if (!addRecipient(n, h)) { flash('التخزين مقفول في المتصفح ده.'); return; }
        setPeople(recipientsList());
        setNewName('');
        setNewHandle('');
        flash(`«${n}» اتضاف للمستلمين.`);
    };

    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    const when = (at: number) => {
        const d = new Date(at);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const banRows = banQ.trim()
        ? playersAll().filter((p) => blockedIds.indexOf(p.id) < 0
            && (p.name.indexOf(banQ.trim()) >= 0 || p.clubName.indexOf(banQ.trim()) >= 0)).slice(0, 8)
        : [];

    const home = <>
        <div className="fz-pa-grid">
            <div className="fz-pa-tile">
                <span className="fz-pa-h">حظر سريع <small>بضغطة</small></span>
                <button type="button" className="fz-pa-ban" onClick={() => { void banImage(); }}>احظر صورة</button>
                <button type="button" className="fz-pa-ban" onClick={() => setBanOpen(!banOpen)}>احظر لاعب</button>
            </div>
            <div className="fz-pa-tile">
                <span className="fz-pa-h">إضافة لاعب</span>
                <span className="fz-pa-val">{`${arNum(playersAll().length)} لاعب`}</span>
                <button type="button" className="fz-pa-go" onClick={() => setSec('players')}>+ أضف لاعب جديد</button>
            </div>
            <div className="fz-pa-tile">
                <span className="fz-pa-h">إشعار مخصّص</span>
                <span className="fz-pa-note">لناس معيّنة مش للكل{notes.length ? ` · ${arNum(notes.length)} في الطابور` : ''}</span>
                <button type="button" className="fz-pa-go" onClick={() => setNotOpen(!notOpen)}>اكتب الإشعار</button>
            </div>
            <div className="fz-pa-tile">
                <span className="fz-pa-h">نسخة احتياطية</span>
                <span className="fz-pa-val">{backup ? `آخر نسخة: ${when(backup.at)}` : 'مفيش نسخة بعد'}</span>
                <button type="button" className="fz-pa-go" onClick={doBackup}>نزّل نسخة</button>
            </div>
            {onClips ? <div className="fz-pa-tile is-clips">
                <span className="fz-pa-h">تحديد مساحة <small>تعديل على الشاشة</small></span>
                <span className="fz-pa-note">{clipCount() ? `${arNum(clipCount())} تعديل محفوظ` : 'اسحب إطار وامسح/انقل/علّم'}</span>
                <button type="button" className="fz-pa-go" onClick={() => onClips()}>افتح تحديد مساحة</button>
            </div> : null}
        </div>

        {banOpen ? <div className="fz-pa-card">
            <p className="fz-pa-ch">حظر لاعب <small>بيتشال من الاختيار والبحث</small></p>
            <label className="fz-adm-field">
                <span>دوّر باسم اللاعب أو النادي</span>
                <input type="search" value={banQ} onChange={(e) => setBanQ(e.target.value)} placeholder="اسم اللاعب أو النادي" />
            </label>
            {banRows.length ? <div className="fz-pa-rows">
                {banRows.map((p) => <button type="button" key={p.id} className="fz-pa-row" onClick={() => banPlayerNow(p.id, p.name)}>
                    <span className="fz-pa-rname">{p.name}</span>
                    <span className="fz-pa-rclub">{p.clubName}</span>
                    <span className="fz-pa-rban">احظر</span>
                </button>)}
            </div> : null}
            {blockedIds.length ? <div className="fz-pa-blocked">
                <p className="fz-pa-ch">محظورين ({arNum(blockedIds.length)})</p>
                {blockedIds.slice(0, 20).map((id) => {
                    const p = playersAll().find((x) => x.id === id);
                    return <div className="fz-pa-brow" key={id}>
                        <span>{p ? p.name : id}</span>
                        <button type="button" className="fz-adm-del" onClick={() => {
                            unblockPlayer(id);
                            setBlockedIds(blockedPlayers());
                            logAdd(`فك حظر لاعب: ${p ? p.name : id}`);
                        }}>فك الحظر</button>
                    </div>;
                })}
            </div> : null}
        </div> : null}

        {notOpen ? <div className="fz-pa-card">
            <p className="fz-pa-ch">إشعار مخصّص <small>لناس معيّنة مش للكل</small></p>
            <label className="fz-adm-field fz-adm-field-area">
                <span>نص الإشعار</span>
                <textarea rows={3} value={notText} onChange={(e) => setNotText(e.target.value)} placeholder="اكتب اللي عايز توصله" />
            </label>

            <p className="fz-pa-ch" style={{ marginTop: 4 }}>المستلمين <small>{picked.length ? `${arNum(picked.length)} مختار` : 'اختار من القايمة'}</small></p>
            {people.length
                ? <div className="fz-pa-chips">
                    {people.map((p) => (
                        <button type="button" key={p.id}
                            className={picked.indexOf(p.id) >= 0 ? 'fz-pa-chip is-pick' : 'fz-pa-chip'}
                            aria-pressed={picked.indexOf(p.id) >= 0}
                            onClick={() => setPicked((cur) => (cur.indexOf(p.id) >= 0 ? cur.filter((x) => x !== p.id) : cur.concat([p.id])))}>
                            {p.name}
                        </button>
                    ))}
                </div>
                : <p className="fz-adm-note">مفيش مستلمين متسجلين. ضيف واحد من تحت.</p>}

            <div className="fz-pa-addrow">
                <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="اسم المستلم" />
                <input type="text" value={newHandle} onChange={(e) => setNewHandle(e.target.value)} placeholder="رقم أو إيميل" inputMode="text" />
            </div>
            <button type="button" className="fz-pa-go" onClick={addPerson}>+ ضيف للمستلمين</button>
            {people.length ? <div className="fz-pa-rows" style={{ marginTop: 8 }}>
                {people.map((p) => <div className="fz-pa-brow" key={p.id}>
                    <span>{`${p.name} · ${p.handle}`}</span>
                    <button type="button" className="fz-adm-del" onClick={() => {
                        removeRecipient(p.id);
                        setPeople(recipientsList());
                        setPicked((cur) => cur.filter((x) => x !== p.id));
                    }}>امسح</button>
                </div>)}
            </div> : null}

            <button type="button" className="fz-adm-primary" onClick={saveNotice}>حفظ في الطابور</button>
            <p className="fz-adm-note">الإشعار مش بيتبعت لحد دلوقتي: محتاج حسابات للمستخدمين وخدمة إشعارات. اللي بيتحفظ هنا هو النص والمستلمين، وبينزل فعليًا أول ما الخدمة تتركّب.</p>
        </div> : null}

        {notes.length ? <div className="fz-pa-card">
            <p className="fz-pa-ch">طابور الإشعارات <small>مستني خدمة الإشعارات</small></p>
            {notes.slice(0, 3).map((n) => <div className="fz-pa-notice" key={n.id}>
                <span className="fz-pa-ntext">{n.text}</span>
                <span className="fz-pa-nmeta">{`${arNum(n.to.length)} مستلم · ${when(n.at)}`}</span>
            </div>)}
        </div> : null}

        <div className="fz-pa-card">
            <p className="fz-pa-ch">التابات <small>شغّل أو اقفل أي تاب</small></p>
            <div className="fz-pa-chips">
                {PANEL_TABS.map((t) => <button type="button" key={t.id}
                    className={off.indexOf(t.id) < 0 ? 'fz-pa-chip' : 'fz-pa-chip is-off'}
                    aria-pressed={off.indexOf(t.id) < 0}
                    onClick={() => toggleTab(t.id, t.label)}>{t.label}</button>)}
            </div>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">سجل التغييرات <small>مين، إمتى، عمل إيه</small></p>
            {logs.length ? <div className="fz-adm-log">
                {logs.slice(0, 3).map((r, i) => <div className="fz-adm-logrow" key={`${r.at}-${i}`}>
                    <span className="fz-adm-logtime">{when(r.at)}</span>
                    <span className="fz-adm-logwhat">{r.what}</span>
                </div>)}
            </div> : <p className="fz-empty-note">مفيش عمليات متسجلة لسه.</p>}
            <button type="button" className="fz-pa-go" onClick={() => setSec('log')}>افتح السجل كامل</button>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">التحكم في المساحة الإعلانية <small>إعلانك بمكانه وحجمه</small></p>
            <p className="fz-adm-note">{adsList().length
                ? `${arNum(adsList().filter((a) => a.on).length)} إعلان شغّال من ${arNum(adsList().length)}.`
                : 'مفيش إعلان لسه. تضيف صورة أو نص، وتختار مكانه وحجمه.'}</p>
            <button type="button" className="fz-pa-go" onClick={() => setSec('ads')}>افتح المساحة الإعلانية</button>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">الموجود دلوقتي <small>هيفضل زي ما هو</small></p>
            <div className="fz-pa-chips">
                <button type="button" className="fz-pa-chip" onClick={() => setSec('review')}>{`محتاج مراجعة (${arNum(rev.length)})`}</button>
                <button type="button" className="fz-pa-chip" onClick={() => setSec('designs')}>{`التصميمات (${arNum(des.length)})`}</button>
                <button type="button" className="fz-pa-chip" onClick={() => setSec('players')}>اللاعبين</button>
                <button type="button" className="fz-pa-chip" onClick={() => setSec('texts')}>النصوص</button>
                <button type="button" className="fz-pa-chip" onClick={() => setSec('alerts')}>التنبيهات</button>
                <button type="button" className="fz-pa-chip" onClick={() => setSec('log')}>السجل</button>
            </div>
        </div>
    </>;

    const body = sec === 'home' ? home : <>
        <button type="button" className="fz-pa-back" onClick={() => setSec('home')}>‹ رجوع للأقسام</button>
        {sec === 'review' ? <ReviewSec list={rev} onChange={(l) => { setRev(l); setDes(designsList()); }} flash={flash} /> : null}
        {sec === 'designs' ? <DesignsSec list={des} onChange={(l) => { setDes(l); }} flash={flash} /> : null}
        {sec === 'players' ? <PlayersSec flash={flash} /> : null}
        {sec === 'texts' ? <TextsSec flash={flash} /> : null}
        {sec === 'alerts' ? <AlertsSec flash={flash} /> : null}
        {sec === 'log' ? <LogSec /> : null}
        {sec === 'ads' ? <AdsSec flash={flash} /> : null}
    </>;

    return <div className="fz-adm-wrap" role="dialog" aria-modal="true" aria-label="لوحة التحكم">
        <div className="fz-adm">
            <div className="fz-adm-top">
                <span className="fz-adm-title">لوحة التحكم</span>
                <span className="fz-pa-topright">
                    <HealthPill />
                    <button type="button" className="fz-adm-x" onClick={onClose} aria-label="إغلاق">✕</button>
                </span>
            </div>
            {msg ? <p className="fz-adm-flash">{msg}</p> : null}
            {body}
            <p className="fz-adm-foot">
                {`التعديلات بتتحفظ على الجهاز ده (${adminSync.mode === 'local' ? 'تخزين محلي' : 'مزامنة'}) وبتظهر في التطبيق على طول. الفانز مش هيشوفوا التعديلات دي لحد ما يبقى فيه سيرفر.`}
            </p>
        </div>
    </div>;
}

function ReviewSec({ list, onChange, flash }: { list: Review[]; onChange: (l: Review[]) => void; flash: (t: string) => void }) {
    if (!list.length) return <p className="fz-empty-note">مفيش حاجة محتاجة مراجعة دلوقتي.</p>;
    return <div className="fz-adm-list">
        {list.map((r) => <article key={r.id} className="fz-rv-card">
            <img decoding="async" className="fz-rv-img" src={r.image} alt="" />
            <div className="fz-rv-body">
                <div className="fz-rv-kind">{r.kind === 'kit' ? `طقم · ${clubLabel(r.club)}` : 'كورة الدوري المصري'}</div>
                <p className="fz-rv-reason">{r.reason}</p>
                <div className="fz-rv-row">
                    <button type="button" className="fz-rv-ok" onClick={() => {
                        acceptReview(r);
                        logAdd(`قبول مراجعة: ${r.kind === 'kit' ? clubLabel(r.club) : 'كورة'}`);
                        onChange(list.filter((x) => x.id !== r.id));
                        flash('اتقبلت ونزلت الجاليري.');
                    }}>قبول</button>
                    <button type="button" className="fz-rv-no" onClick={() => {
                        rejectReview(r.id);
                        logAdd(`رفض مراجعة: ${r.kind === 'kit' ? clubLabel(r.club) : 'كورة'}`);
                        onChange(list.filter((x) => x.id !== r.id));
                        flash('اترفضت واتمسحت.');
                    }}>رفض</button>
                </div>
            </div>
        </article>)}
    </div>;
}

function DesignsSec({ list, onChange, flash }: { list: Design[]; onChange: (l: Design[]) => void; flash: (t: string) => void }) {
    const [kind, setKind] = useState<'kit' | 'ball'>('kit');
    const [club, setClub] = useState(CLUBS[0]?.id || '');
    const [busy, setBusy] = useState(false);
    const fileRef = useRef<HTMLInputElement | null>(null);

    const onFile = async (f: File | undefined) => {
        if (!f) return;
        setBusy(true);
        try {
            const img = await squareImage(f);
            addDesign(kind, kind === 'kit' ? club : '', img);
            onChange(designsList());
            flash('التصميم اتضاف للجاليري.');
        } catch (e) {
            flash('الصورة مش مقروءة. جرب صورة تانية.');
        }
        setBusy(false);
        if (fileRef.current) fileRef.current.value = '';
    };

    return <>
        <div className="fz-adm-box">
            <p className="fz-adm-h">إضافة تصميم للجاليري</p>
            <div className="fz-adm-kind">
                <button type="button" className={kind === 'kit' ? 'fz-adm-kbtn is-on' : 'fz-adm-kbtn'} onClick={() => setKind('kit')}>طقم نادي</button>
                <button type="button" className={kind === 'ball' ? 'fz-adm-kbtn is-on' : 'fz-adm-kbtn'} onClick={() => setKind('ball')}>كورة الدوري</button>
            </div>
            {kind === 'kit' ? <label className="fz-adm-field">
                <span>النادي</span>
                <select value={club} onChange={(e) => setClub(e.target.value)}>
                    {CLUBS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </label> : null}
            <button type="button" className="fz-adm-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                {busy ? '...' : 'اختار صورة من الجهاز'}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="fz-adm-file"
                onChange={(e) => { void onFile(e.target.files?.[0]); }} />
            <p className="fz-adm-note">الصورة بتتقص مربعة من النص زي شاشة ابداع بالظبط.</p>
        </div>
        {list.length ? <div className="fz-adm-dgrid">
            {list.map((d) => <article key={d.id} className="fz-adm-dcard">
                <img decoding="async" src={d.image} alt="" />
                <div className="fz-adm-dbody">
                    <span className="fz-adm-dtitle">{d.title}</span>
                    <span className="fz-adm-dsub">{d.kind === 'kit' ? `طقم · ${clubLabel(d.club)}` : 'كورة الدوري المصري'}</span>
                    <span className="fz-adm-dsub">{`${arNum(d.likes)} لايك`}</span>
                    <button type="button" className="fz-adm-del" onClick={() => {
                        if (!window.confirm('تحذف التصميم ده من الجاليري؟')) return;
                        deleteDesign(d.id);
                        logAdd(`حذف تصميم: ${d.title}`);
                        onChange(designsList());
                        flash('اتمسح من الجاليري.');
                    }}>حذف</button>
                    <button type="button" className="fz-adm-block" onClick={async () => {
                        if (!window.confirm('تحظر الصورة دي؟ مش هتتقبل لو اترفعت تاني، والتصميم هيتشال من الجاليري.')) return;
                        const fp = await fingerprint(d.image);
                        blockImage(fp);
                        deleteDesign(d.id);
                        onChange(designsList());
                        flash('الصورة اتحظرت واتشالت.');
                    }}>حظر الصورة</button>
                </div>
            </article>)}
        </div> : <p className="fz-empty-note">مفيش تصميمات منشورة لسه.</p>}
    </>;
}

function PlayersSec({ flash }: { flash: (t: string) => void }) {
    const [ver, setVer] = useState(0);
    const all = useMemo(() => playersAll(), [ver]);
    const added = useMemo(() => addedPlayers(), [ver]);
    const [np, setNp] = useState<{ name: string; club: string; pos: 'GK' | 'DF' | 'MF' | 'FW'; price: string; num: string }>(
        () => ({ name: '', club: CLUBS[0]?.id || '', pos: 'MF', price: '', num: '' }),
    );
    const addNow = () => {
        const name = np.name.trim();
        if (name.length < 3) { flash('اكتب اسم اللاعب.'); return; }
        const price = Number(np.price);
        if (!(price > 0)) { flash('اكتب سعر أكبر من صفر.'); return; }
        const id = `adm-${Date.now().toString(36)}`;
        const row: AddedPlayer = { id, name, club: np.club, pos: np.pos, price, num: np.num ? Number(np.num) : undefined };
        const ok = addPlayerRow(row);
        flash(ok ? 'اللاعب اتضاف للقائمة.' : 'التخزين مقفول في المتصفح ده.');
        if (ok) { setNp({ name: '', club: np.club, pos: np.pos, price: '', num: '' }); setVer((v) => v + 1); }
    };
    const [q, setQ] = useState('');
    const [edits, setEdits] = useState<Record<string, PlayerEdit>>(() => {
        const saved = playerOverrides();
        const seed: Record<string, PlayerEdit> = {};
        Object.keys(saved).forEach((id) => { seed[id] = { ...saved[id] }; });
        return seed;
    });

    const rows = useMemo(() => {
        const term = q.trim();
        const base = term
            ? all.filter((p) => p.name.indexOf(term) >= 0 || p.clubName.indexOf(term) >= 0)
            : all;
        return base.slice(0, 40);
    }, [all, q]);

    const setField = (id: string, patch: PlayerEdit) => {
        setEdits((prev) => {
            const cur = { ...(prev[id] || {}) };
            Object.assign(cur, patch);
            return { ...prev, [id]: cur };
        });
    };

    const save = () => {
        // السجل بيكتب القيمة القديمة والجديدة، مش عدد التعديلات بس.
        const diffs: string[] = [];
        Object.keys(edits).forEach((id) => {
            const o = originalOf(id);
            const e = edits[id];
            if (!o) return;
            const bits: string[] = [];
            if (e.price !== undefined && e.price !== o.price) bits.push(`السعر من ${millions(o.price)} لـ ${millions(e.price)}`);
            if (e.pos && e.pos !== o.pos) bits.push(`المركز من ${o.pos} لـ ${e.pos}`);
            if (e.name && e.name !== o.name) bits.push(`الاسم من ${o.name} لـ ${e.name}`);
            if (bits.length) diffs.push(`${o.name}: ${bits.join('، ')}`);
        });
        const ok = savePlayerOverrides(edits);
        if (ok) {
            if (diffs.length) diffs.slice(0, 6).forEach((t) => logAdd(`تعديل لاعب — ${t}`));
            else logAdd(`تعديل لاعبين (${Object.keys(edits).length})`);
        }
        flash(ok ? 'الأسعار والبيانات اتحفظت.' : 'التخزين مقفول في المتصفح ده.');
    };

    return <>
        <div className="fz-adm-box">
            <p className="fz-adm-h">إضافة لاعب جديد</p>
            <label className="fz-adm-field">
                <span>الاسم</span>
                <input type="text" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
            </label>
            <label className="fz-adm-field">
                <span>النادي</span>
                <select value={np.club} onChange={(e) => setNp({ ...np, club: e.target.value })}>
                    {CLUBS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </label>
            <label className="fz-adm-field">
                <span>المركز</span>
                <select value={np.pos} onChange={(e) => setNp({ ...np, pos: e.target.value as 'GK' | 'DF' | 'MF' | 'FW' })}>
                    <option value="GK">GK</option>
                    <option value="DF">DF</option>
                    <option value="MF">MF</option>
                    <option value="FW">FW</option>
                </select>
            </label>
            <label className="fz-adm-field">
                <span>السعر (مليون)</span>
                <input type="number" step="0.1" min="0" inputMode="decimal" value={np.price} onChange={(e) => setNp({ ...np, price: e.target.value })} />
            </label>
            <label className="fz-adm-field">
                <span>رقم القميص (اختياري)</span>
                <input type="number" min="1" inputMode="numeric" value={np.num} onChange={(e) => setNp({ ...np, num: e.target.value })} />
            </label>
            <button type="button" className="fz-adm-primary" onClick={addNow}>إضافة اللاعب</button>
            {added.length ? <div className="fz-adm-added">
                {added.map((a) => <div className="fz-adm-addedrow" key={a.id}>
                    <span>{`${a.name} · ${clubLabel(a.club)} · ${a.pos}`}</span>
                    <button type="button" className="fz-adm-del" onClick={() => {
                        if (!window.confirm('تحذف اللاعب المضاف ده؟')) return;
                        removeAddedPlayer(a.id);
                        setVer((v) => v + 1);
                        flash('اتشال من القائمة.');
                    }}>حذف</button>
                </div>)}
            </div> : null}
            <p className="fz-adm-note">اللاعب المضاف بيظهر في الاختيار والحسابات على طول. الحد الأقصى للقايمة ٤٠ لاعب في العرض — استخدم البحث.</p>
        </div>
        <label className="fz-adm-field">
            <span>دوّر على لاعب أو نادي</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم اللاعب أو النادي" />
        </label>
        <p className="fz-adm-note">{`بيظهر ${arNum(rows.length)} لاعب من ${arNum(all.length)}. اكتب حاجة في البحث عشان توصل للباقي.`}</p>
        <div className="fz-adm-plist">
            {rows.map((p) => {
                const cur = edits[p.id] || {};
                const o = originalOf(p.id);
                const name = cur.name === undefined ? p.name : cur.name;
                const price = cur.price === undefined ? p.price : cur.price;
                const pos = cur.pos === undefined ? p.pos : cur.pos;
                const changed = !!(cur.name || cur.price !== undefined || cur.pos);
                return <div className={changed ? 'fz-adm-prow is-changed' : 'fz-adm-prow'} key={p.id}>
                    <div className="fz-adm-phead">
                        <span className="fz-adm-pname">{o ? o.name : p.name}</span>
                        <span className="fz-adm-pclub">{p.clubName}</span>
                    </div>
                    <div className="fz-adm-pfields">
                        <label className="fz-adm-pf">
                            <span>الاسم</span>
                            <input type="text" value={name} onChange={(e) => setField(p.id, { name: e.target.value })} />
                        </label>
                        <label className="fz-adm-pf fz-adm-pf-pos">
                            <span>المركز</span>
                            <select value={pos} onChange={(e) => setField(p.id, { pos: e.target.value as PlayerEdit['pos'] })}>
                                <option value="GK">GK</option>
                                <option value="DF">DF</option>
                                <option value="MF">MF</option>
                                <option value="FW">FW</option>
                            </select>
                        </label>
                        <label className="fz-adm-pf fz-adm-pf-price">
                            <span>السعر</span>
                            <input type="number" step="0.1" min="0" inputMode="decimal" value={String(price)}
                                onChange={(e) => setField(p.id, { price: Number(e.target.value) })} />
                        </label>
                    </div>
                </div>;
            })}
        </div>
        <button type="button" className="fz-adm-primary" onClick={save}>حفظ التعديلات</button>
        <p className="fz-adm-note">الحفظ بيطبّق على طول في نقاطي وفريقي والاختيار والإحصائيات — من غير إعادة تحميل.</p>
    </>;
}

function TextsSec({ flash }: { flash: (t: string) => void }) {
    const [draft, setDraft] = useState<Record<string, string>>(() => textsAll());
    return <>
        {TEXT_DEFS.map((d) => <label className="fz-adm-field fz-adm-field-area" key={d.key}>
            <span>{d.label}</span>
            <textarea rows={2} value={draft[d.key] || ''} onChange={(e) => setDraft((p) => ({ ...p, [d.key]: e.target.value }))} />
        </label>)}
        <button type="button" className="fz-adm-primary" onClick={() => {
            const ok = saveTexts(draft);
            if (ok) logAdd('تعديل نصوص الشاشات');
            flash(ok ? 'النصوص اتحفظت.' : 'التخزين مقفول في المتصفح ده.');
        }}>حفظ النصوص</button>
        <p className="fz-adm-note">أي نص بتغيّره بيظهر في شاشة ابداع على طول. لو رجّعته زي الأصل بيتشال من التعديلات.</p>
    </>;
}

function AlertsSec({ flash }: { flash: (t: string) => void }) {
    const [st, setSt] = useState(() => alertsState());
    const [perm, setPerm] = useState(() => notificationPermission());

    return <>
        <div className="fz-adm-box">
            <div className="fz-adm-switchrow">
                <span className="fz-adm-switchlabel">إشعارات الماتشات جوه التطبيق</span>
                <button type="button" className={st.notif ? 'fz-adm-sw is-on' : 'fz-adm-sw'} aria-pressed={st.notif}
                    onClick={() => { const next = !st.notif; setSt({ ...st, notif: next }); saveAlerts({ notif: next }); logAdd(next ? 'تشغيل إشعارات الماتشات' : 'قفل إشعارات الماتشات'); flash(next ? 'الإشعارات شغالة.' : 'الإشعارات مقفولة.'); }}>
                    <span>{st.notif ? 'شغالة' : 'مقفولة'}</span>
                </button>
            </div>
            <div className="fz-adm-switchrow">
                <span className="fz-adm-switchlabel">صوت صفارة الحكم</span>
                <button type="button" className={st.sound ? 'fz-adm-sw is-on' : 'fz-adm-sw'} aria-pressed={st.sound}
                    onClick={() => { const next = !st.sound; setSt({ ...st, sound: next }); saveAlerts({ sound: next }); logAdd(next ? 'تشغيل الصوت' : 'قفل الصوت'); flash(next ? 'الصوت شغال.' : 'الصوت مقفول.'); }}>
                    <span>{st.sound ? 'شغال' : 'مقفول'}</span>
                </button>
            </div>
            <p className="fz-adm-note">{`إشعارات الموبايل: ${perm === 'granted' ? 'مسموح' : perm === 'denied' ? 'مقفول من المتصفح' : perm === 'unsupported' ? 'المتصفح مش بيدعمها' : 'لسه مطلوب الإذن'}`}</p>
            {perm === 'default' ? <button type="button" className="fz-adm-primary" onClick={async () => {
                const r = await askNotificationPermission();
                setPerm(r);
                flash(r === 'granted' ? 'الإذن اتفتح.' : 'الإذن ما اتفتحش.');
            }}>اطلب إذن الإشعارات</button> : null}
            <p className="fz-adm-note">لو الإشعارات مقفولة من هنا، التطبيق مش هيطلّع أي تنبيه ماتش. الصوت شغال/مقفول زي زر الصوت اللي تحت.</p>
        </div>
    </>;
}

function LogSec() {
    const rows: LogRow[] = logList();
    const blocked = blockedList().length;
    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    const when = (at: number) => {
        const d = new Date(at);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    return <>
        <div className="fz-adm-box">
            <p className="fz-adm-h">{`صور محظورة: ${arNum(blocked)}`}</p>
            <button type="button" className="fz-adm-primary" onClick={() => {
                if (!window.confirm('تفك حظر كل الصور؟')) return;
                unblockAll();
            }}>فك حظر كل الصور</button>
            <p className="fz-adm-note">الصورة المحظورة بتترفض لو اترفعت تاني من الجهاز ده، حتى لو نادي تاني.</p>
        </div>
        {rows.length ? <div className="fz-adm-log">
            {rows.map((r, i) => <div className="fz-adm-logrow" key={`${r.at}-${i}`}>
                <span className="fz-adm-logtime">{when(r.at)}</span>
                <span className="fz-adm-logwhat">{r.what}</span>
            </div>)}
        </div> : <p className="fz-empty-note">مفيش عمليات متسجلة لسه.</p>}
    </>;
}

// ── التحكم في المساحة الإعلانية ─────────────────────────────────
// أمير بيعمل الإعلان بنفسه: صورة أو نص أو لينك، ويختار مكانه في التطبيق وشكله وحجمه.
// الإعلان بيتحفظ على الجهاز وبيظهر في التطبيق على طول، على الجهاز ده بس لحد ما يبقى فيه سيرفر.
function AdsSec({ flash }: { flash: (t: string) => void }) {
    const [list, setList] = useState<Ad[]>(() => adsList());
    const [draft, setDraft] = useState<Ad>(() => newAd());
    const [busy, setBusy] = useState(false);

    const set = (patch: Partial<Ad>) => setDraft((d) => ({ ...d, ...patch }));

    const pickImage = async (file: File | undefined) => {
        if (!file) return;
        setBusy(true);
        try {
            const image = await wideImage(file);
            set({ image });
            flash('الصورة اتقصّت على ١٦:٩.');
        } catch (e) {
            flash('الصورة مش مقروءة. جرّب JPG أو PNG.');
        }
        setBusy(false);
    };

    const save = () => {
        const t = draft.title.trim();
        if (!t && !draft.image) { flash('اكتب عنوان أو اختار صورة الأول.'); return; }
        if (!upsertAd(draft)) { flash('التخزين مقفول في المتصفح ده.'); return; }
        setList(adsList());
        logAdd(`إعلان (${placeLabel(draft.place)} · ${lookLabel(draft.look)} · ${sizeLabel(draft.size)})${t ? `: ${t}` : ''}`);
        flash('الإعلان اتحفظ وظهر في التطبيق.');
    };

    return <>
        <p className="fz-adm-lead">الإعلان هنا هو مساحة انت بتحطها بنفسك: صورة أو سطر أو لينك. تختار مكانه في التطبيق وشكله وحجمه، وتشوف المعاينة تحت زي ما هي بالظبط.</p>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">١) الإعلان نفسه</p>
            <label className="fz-ads-pick">
                <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files && e.target.files[0]; void pickImage(f || undefined); }} />
                <span className="fz-pa-go">{busy ? 'بتقص الصورة…' : (draft.image ? 'تغيير الصورة' : '+ اختار صورة (١٦:٩)')}</span>
            </label>
            {draft.image ? <AdImageEditor ad={draft} onChange={set} /> : null}
            {draft.image ? <p className="fz-ad-edit-hint">اسحب الصورة بإصبع عشان تحرّكها، وبصباعين عشان تكبّرها وتصغّرها — والمعاينة تحت بتتغير معاك.</p> : null}
            {draft.image ? <div className="fz-ads-btns">
                <button type="button" className="fz-adm-del" onClick={() => set({ imgScale: 1, imgX: 0, imgY: 0 })}>رجّع الصورة لأصلها</button>
                <button type="button" className="fz-adm-del" onClick={() => set({ image: '', imgScale: 1, imgX: 0, imgY: 0 })}>شيل الصورة</button>
            </div> : null}

            <label className="fz-adm-field">
                <span>العنوان</span>
                <input type="text" value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثال: خصم على قمصان النادي" />
            </label>
            <label className="fz-adm-field">
                <span>سطر تحت العنوان (اختياري)</span>
                <input type="text" value={draft.line} onChange={(e) => set({ line: e.target.value })} placeholder="مثال: العرض لحد آخر الشهر" />
            </label>
            <label className="fz-adm-field">
                <span>نص الزرار (اختياري)</span>
                <input type="text" value={draft.cta} onChange={(e) => set({ cta: e.target.value })} placeholder="مثال: اعرف أكتر" />
            </label>
            <label className="fz-adm-field">
                <span>اللينك (اختياري)</span>
                <input type="url" value={draft.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://" inputMode="url" />
            </label>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">٢) مكان الإعلان</p>
            <div className="fz-pa-chips">
                {AD_PLACES.map((p) => <button type="button" key={p.id}
                    className={draft.place === p.id ? 'fz-pa-chip is-pick' : 'fz-pa-chip'}
                    aria-pressed={draft.place === p.id} onClick={() => set({ place: p.id })}>{p.label}</button>)}
            </div>
            <p className="fz-adm-note">{(AD_PLACES.find((p) => p.id === draft.place) || AD_PLACES[0]).where}</p>
            <button type="button" className="fz-pa-go" onClick={() => {
                if (!draft.title.trim() && !draft.image) { flash('اكتب عنوان أو اختار صورة الأول.'); return; }
                const ad: Ad = { ...draft, on: true, place: 'free', free: { sel: '', tab: '' } };
                if (!upsertAd(ad)) { flash('التخزين مقفول في المتصفح ده.'); return; }
                setPlacing(ad.id);
                window.dispatchEvent(new Event('fz-place-changed'));
                flash('روح لأي مكان ودوس ضغطة مطولة.');
            }}>حدّد مكان في التطبيق (ضغطة مطولة في أي مكان)</button>
            <p className="fz-adm-note">أو اختار مكان ثابت من فوق. لو دوست هنا، اللوحة بتقفل وانت تحدد المكان بنفسك.</p>

            <p className="fz-pa-ch" style={{ marginTop: 6 }}>٣) الشكل</p>
            <div className="fz-pa-chips">
                {AD_LOOKS.map((l) => <button type="button" key={l.id}
                    className={draft.look === l.id ? 'fz-pa-chip is-pick' : 'fz-pa-chip'}
                    aria-pressed={draft.look === l.id} onClick={() => set({ look: l.id })}>{l.label}</button>)}
            </div>
            <p className="fz-adm-note">{(AD_LOOKS.find((l) => l.id === draft.look) || AD_LOOKS[0]).note}</p>

            <p className="fz-pa-ch" style={{ marginTop: 6 }}>٤) الحجم</p>
            <div className="fz-pa-chips">
                {AD_SIZES.map((z) => <button type="button" key={z.id}
                    className={draft.size === z.id ? 'fz-pa-chip is-pick' : 'fz-pa-chip'}
                    aria-pressed={draft.size === z.id} onClick={() => set({ size: z.id })}>{z.label}</button>)}
            </div>
            <p className="fz-adm-note">{(AD_SIZES.find((z) => z.id === draft.size) || AD_SIZES[1]).note}</p>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">المعاينة <small>زي ما هي في التطبيق بالظبط</small></p>
            <div className="fz-ads-preview">
                <AdView ad={draft} />
            </div>
            <button type="button" className="fz-adm-primary" onClick={save}>{draft.id && list.some((x) => x.id === draft.id) ? 'حفظ التعديل' : 'حفظ الإعلان'}</button>
        </div>

        <div className="fz-pa-card">
            <p className="fz-pa-ch">إعلاناتك <small>{list.length ? `${arNum(list.length)} محفوظ` : 'مفيش حاجة محفوظة'}</small></p>
            {list.length ? list.map((a) => <div className="fz-pa-brow" key={a.id}>
                <span>{`${(a.title || 'إعلان').slice(0, 22)} · ${placeLabel(a.place)} · ${lookLabel(a.look)} · ${sizeLabel(a.size)}${a.on ? '' : ' · مقفول'}`}</span>
                <span className="fz-ads-btns">
                    <button type="button" className="fz-adm-del" onClick={() => { setDraft(a); flash('الإعلان اتفتح للتعديل.'); }}>تعديل</button>
                    <button type="button" className="fz-adm-del" onClick={() => { toggleAd(a.id); setList(adsList()); logAdd(`${a.on ? 'قفل' : 'تشغيل'} إعلان: ${a.title || a.id}`); }}>{a.on ? 'اقفل' : 'شغّل'}</button>
                    <button type="button" className="fz-adm-del" onClick={() => { removeAd(a.id); setList(adsList()); logAdd(`حذف إعلان: ${a.title || a.id}`); }}>امسح</button>
                </span>
            </div>) : <p className="fz-adm-note">لسه مفيش إعلان محفوظ.</p>}
        </div>

        <p className="fz-adm-note">الإعلان بيتحفظ على الجهاز ده وبيظهر في التطبيق على طول. الفانز مش هيشوفوه غير لما يبقى فيه سيرفر يوزّع المحتوى — نفس قاعدة أي تعديل من اللوحة.</p>
    </>;
}

// ── تحريك الصورة بالإيد: سحب بإصبع، وتكبير بصبعين ────────────────
// الإزاحة بتتخزن كنسبة من مقاس المساحة، والتكبير رقم من ١ لـ٣، فالشكل نفسه
// بيطلع زي ما هو في التطبيق مهما اختلف مقاس الشاشة.
function clampN(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
}

function AdImageEditor({ ad, onChange }: { ad: Ad; onChange: (p: Partial<Ad>) => void }) {
    const boxRef = useRef<HTMLDivElement | null>(null);
    const st = useRef<{ mode: '' | 'drag' | 'pinch'; x: number; y: number; ix: number; iy: number; d: number; s: number }>(
        { mode: '', x: 0, y: 0, ix: 0, iy: 0, d: 0, s: 1 });
    const s = ad.imgScale && ad.imgScale > 0 ? ad.imgScale : 1;
    const x = typeof ad.imgX === 'number' ? ad.imgX : 0;
    const y = typeof ad.imgY === 'number' ? ad.imgY : 0;

    const dist = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const lim = Math.max(0, (s - 1) / (2 * s));

    const start = (e: React.TouchEvent) => {
        const t = e.touches;
        if (t.length >= 2) {
            st.current = { mode: 'pinch', x: 0, y: 0, ix: x, iy: y, d: Math.max(1, dist(t[0], t[1])), s };
        } else if (t.length === 1) {
            st.current = { mode: 'drag', x: t[0].clientX, y: t[0].clientY, ix: x, iy: y, d: 0, s };
        }
    };
    const move = (e: React.TouchEvent) => {
        e.preventDefault();
        const box = boxRef.current;
        const cur = st.current;
        if (!box || !cur.mode) return;
        const r = box.getBoundingClientRect();
        const t = e.touches;
        if (cur.mode === 'drag' && t.length === 1) {
            const dx = (t[0].clientX - cur.x) / Math.max(1, r.width);
            const dy = (t[0].clientY - cur.y) / Math.max(1, r.height);
            onChange({ imgX: clampN(cur.ix + dx / s, -lim, lim), imgY: clampN(cur.iy + dy / s, -lim, lim) });
        } else if (cur.mode === 'pinch' && t.length >= 2) {
            const ns = clampN(cur.s * (dist(t[0], t[1]) / cur.d), 1, 3);
            const nl = Math.max(0, (ns - 1) / (2 * ns));
            onChange({ imgScale: ns, imgX: clampN(x, -nl, nl), imgY: clampN(y, -nl, nl) });
        }
    };
    const end = () => { st.current.mode = ''; };

    return <div className="fz-ad-edit" ref={boxRef} role="group" aria-label="تحريك صورة الإعلان"
        onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
        <img src={ad.image} alt="صورة الإعلان" style={{ transform: `translate(${x * 100}%, ${y * 100}%) scale(${s})` }} />
        <span className="fz-ad-edit-badge">{`تكبير ${arNum(Math.round(s * 100))}٪`}</span>
    </div>;
}
