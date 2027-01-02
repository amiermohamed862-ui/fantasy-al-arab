import './storageSafe';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalState } from '@instinct/files';
import PHOTO_KEY_LIST from './photoKeys.json';
import { DataStamp, PRICE_SYNC_AR } from './stamp';
import { cairoDay, CLUBS, CLUB_365, DATA_DATE_AR, FIXTURES, GAMEWEEKS, PID_ALIASES, PLAYERS, Player, Pos } from './data';
import { Points } from './Points';
import { MyTeam } from './myteam';
import { CLUB_COLOR } from './clubColors';
import { CLUB_CREST } from './crests';
import type { Nomination, ScoutExtra, ScoutLineup } from './scouttypes';
import type { CrView } from './Creative';
import { EMPTY_LINEUP } from './scouttypes';
import { PickerSheet } from './picker';
import { ClubCrest, Dots, Kit, POS_LABEL, Pitch, PlayerSlot, EmptySlot, ROW_ORDER, ROW_PAD, inkFor, isLight, lum, millions, rgba, shortName } from './pitchkit';
import { forecastScorers, goalDataCoverage } from './predict';
import { dueAlerts, MatchAlert, playChime, unlockAudio } from './alerts';
import { fetchDay, fetchFacts, FeedGame, MatchFacts, todayCairo } from './livefeed';
import { gradePick, Grade, Verdict, VERDICT_MARK, playerById } from './grade';
import { attachMusicPlayer, playLeagueIntro, preloadLeagueIntro, stopLeagueIntro } from './sound';
import { askNotificationPermission, notificationPermission, notificationsSupported, notifyMatchAlert } from './notify';
import { enablePush, disablePush, pushActive, pushSupported, needsInstallFirst, sendTestPush, syncPicks, PushState } from './pushapi';
import { startLabelFitter } from './fitText';
import { PullRefresh, refreshTab, takeRefreshScroll } from './refresh';
import { PPos, RoundResult, RoundResults, storeRoundResult } from './pointcalc';
import { hasRoundFeed, roundFeed, roundPointsByPlayer } from './statsfeed';
import { ABSENCE_REASON_AR, absenceIndex, buildAbsences } from './absences';
import { AbsencesScreen } from './absencesview';
import { ABSENCES_FILE_ROUND } from './absences';
import { alertsEnabled, blockedPlayers, markSessionUnlocked, passSet, sessionUnlocked, tabsOffList } from './adminstore';
import { Account, loadAccount, signOutLocal } from './account';
import { DoorCard, SignInScreen } from './authgate';
import { BioGate } from './biosheet';
import { FreeAdSlots, PlaceBar } from './adplace';
import { clearDoor, closeSession, doorOpen, loadDoor, openSession } from './door';
import { Profile, loadProfile, saveProfile } from './profile';
import { ChangePinScreen, DeleteAccountScreen, EditProfileScreen, FeedbackScreen, FixturesScreen, HowPredictScreen,
    ICO, LogoutScreen, MoreHead, MoreList, MoreRowDef, NewsScreen, PrizesScreen, RateScreen, TermsScreen,
    TopPointsScreen, VideosScreen } from './moremenu';
import { authReady } from './authprovider';
import { DEFAULT_FORMATION, FORMATIONS, FREE_TRANSFERS_PER_ROUND, GW_STATE_LABEL, RoundFix, applyFix, arClock, arDay, currentGameweek, editingGameweek, formationById, gwState, lockAt, transfersForRound } from './gameweek';

// الشاشات التقيلة كل واحدة في ملف لوحدها وبتتحمّل أول مرة تفتح تابها (وبعد كده من الكاش).
// قبل كده كانت كلها جو الباندل الرئيسي: أول فتحة كانت بتنزّل وتفكّ ~١٦٠ كيلو مش محتاجها.
// ===== شاشات بتتحمّل عند الطلب، ومعاها شبكة أمان =====
// كل نشر بيغيّر أسماء ملفات الشاشات. اللي فاتح التطبيق وقت النشر (أو عنده index.html قديم
// في الكاش) بيطلب اسم ملف اتشال → الشاشة كانت بتفضل فاضية والزرار ميت (أمير، ١ يناير).
// الحل: أول فشل في الجلسة = تحديث ذاتي مرة واحدة برقم جديد؛ ولو فشل تاني = كارت فيه السبب
// وزرار «جرّب تاني»، مش شاشة فاضية أبدًا.
const HEAL_KEY = 'faa-chunk-heal';
function healChunkOnce(): boolean {
    try {
        if (sessionStorage.getItem(HEAL_KEY) === '1') return false;
        sessionStorage.setItem(HEAL_KEY, '1');
    } catch (e) { /* التخزين مقفول: بنحاول برضه */ }
    try {
        const u = new URL(location.href);
        u.searchParams.set('v', String(Date.now()).slice(-6));
        location.replace(u.toString());
        return true;
    } catch (e) { return false; }
}
function ChunkFailed() {
    return <div className="fz-screen fz-chunkfail">
        <p className="fz-chunkfail-h">الشاشة دي ما نزلتش</p>
        <p className="fz-chunkfail-t">التطبيق اتحدّث والملفات القديمة اتشالت. دوس «جرّب تاني» وهتنزل النسخة الجديدة.</p>
        <button type="button" className="fz-save" onClick={() => { try { sessionStorage.removeItem(HEAL_KEY); } catch (e) { /* */ } location.reload(); }}>جرّب تاني</button>
    </div>;
}
function lazyScreen<T>(load: () => Promise<T>, pick: (m: T) => React.ComponentType<any>) {
    return lazy(() => load()
        .then((m) => {
            try { sessionStorage.removeItem(HEAL_KEY); } catch (e) { /* */ }
            return { default: pick(m) };
        })
        .catch(() => {
            // بنفضل في حالة تحميل لحد ما الصفحة تتحدّث لوحدها، أو بنعرض الكارت لو التحديث مش ممكن.
            if (healChunkOnce()) return new Promise<{ default: React.ComponentType<any> }>(() => undefined);
            return { default: ChunkFailed };
        }));
}
const ScoutScreen = lazyScreen(() => import('./Scout'), (m) => m.ScoutScreen);
const CreativeScreen = lazyScreen(() => import('./Creative'), (m) => m.CreativeScreen);
const StatsScreen = lazyScreen(() => import('./Stats'), (m) => m.StatsScreen);
const LeaguesScreen = lazyScreen(() => import('./Leagues'), (m) => m.LeaguesScreen);
const StandingsScreen = lazyScreen(() => import('./Leagues'), (m) => m.StandingsScreen);
const CoachesScreen = lazyScreen(() => import('./Coaches'), (m) => m.CoachesScreen);
// لوحة التحكم: شاشة لوحدها وبتتحمّل أول مرة بس (مش في الباندل الأساسي).
// لوحة التحكم مالهاش أي وجود في باندل الفانز: الـimport نفسه بيتشال وقت البيلد (__OWNER__=false).
const AdminGate = __OWNER__
    ? lazyScreen(() => import('./Admin'), (m) => m.AdminGate)
    : (() => null);
// «تحديد مساحة»: وضع تعديل على الشاشة نفسها — نسخة المالك بس، ومابيدخلش باندل الفانز خالص.
const ClipLayer = __OWNER__
    ? lazyScreen(() => import('./clipedit'), (m) => m.ClipLayer)
    : (() => null);

const BUDGET = 100;
const CLUB_LIMIT = 3;
const SQUAD_KEY = 'fantasy-arab.squad.v1';

// الدمج في بول اللاعبين بيغيّر pid بعض الصفوف (نفس اللاعب مسجل مرتين). التشكيلة المحفوظة
// على الجهاز لسه على الـpid القديم، ومراجعة المراكز بتشيل أي id مش في الداتا — فبنحوّل
// القديم للجديد في التخزين نفسه قبل أول قراءة، وإلا اللاعب بيتشال والخانة تفضل فاضية.
function remapStoredSquad() {
    try {
        const raw = window.localStorage.getItem(SQUAD_KEY);
        if (!raw) return;
        const s = JSON.parse(raw) as Squad | null;
        if (!s || typeof s !== 'object') return;
        const alias = (id: string) => PID_ALIASES[id] || id;
        const ids = Array.isArray(s.ids) ? s.ids.map(alias) : [];
        const bench = Array.isArray(s.bench) ? s.bench.map(alias) : [];
        const captain = s.captain ? alias(s.captain) : s.captain;
        const vice = s.vice ? alias(s.vice) : s.vice;
        const before = JSON.stringify([s.ids, s.bench, s.captain, s.vice]);
        const after = JSON.stringify([ids, bench, captain, vice]);
        if (before === after) return;
        window.localStorage.setItem(SQUAD_KEY, JSON.stringify({ ...s, ids, bench, captain, vice }));
    } catch (e) { /* التخزين مقفول: التشكيلة هتتصلّح في الجلسة بس */ }
}
remapStoredSquad();

const SQUAD_SIZE = 11;      // الأساسي على الملعب
const BENCH_SIZE = 4;       // البدلاء
const TEAM_SIZE = 15;       // الفريق كله: ١١ أساسي + ٤ بدلاء
// تكوين الـ١٥ في «انتقالات»: كلهم على الملعب، والخطة هي اللي بتقول مين أساسي.
const SQUAD_NEED: Record<Pos, number> = { GK: 2, DF: 5, MF: 5, FW: 3 };
const PAGE_STEP = 12;


const POS_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
const ROW_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
const ROW_PAD: Record<Pos, string> = { GK: '30%', DF: '14%', MF: '9%', FW: '4%' };

// أمير: الخطة ١١ لاعب على الملعب (١ حارس + ١٠) والباقي ٤ على الدكة، وبتتحدد
// مرة واحدة في بداية الموسم وبتمشي على طول الموسم — ملهاش علاقة بالانتقالات.
// أرقام عربية مشرقية زي باقي الشاشة.
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arDigits = (n: number) => String(n).split('').map((d) => AR_DIGITS[Number(d)] || d).join('');
// مسافات صفوف ملعب الـ١٥: خمسة في الصف محتاجين عرض أكتر من أربعة.
const PAD_XV: Record<Pos, string> = { GK: '28%', DF: '6%', MF: '6%', FW: '20%' };

type Squad = { ids: string[]; captain: string; vice: string; formation: string; planLocked?: boolean; bench?: string[]; fixed?: Record<string, RoundFix>; roundResults?: RoundResults };
const EMPTY_SQUAD: Squad = { ids: [], captain: '', vice: '', formation: DEFAULT_FORMATION, bench: [] };

import { TabIcon } from './tabicon';
import type { Tab } from './tabicon';
type Sheet = null
    | { kind: 'picker'; pos: Pos | 'all'; target: 'xi' | 'bench' }
    | { kind: 'player'; id: string }
    | { kind: 'swap'; id: string }
    | { kind: 'formation' }
    | { kind: 'predict'; id: string };

const CLUB_NAME: Record<string, string> = {};
CLUBS.forEach((c) => { CLUB_NAME[c.id] = c.name; });

// خريطة أرقام أندية 365 للأسماء العربية، عشان إشعارات السيرفر تكتب أسماء عربية.
const PUSH_CLUBS: Record<string, string> = Object.fromEntries(
    Object.entries(CLUB_365).map(([c365, app]) => [c365, CLUB_NAME[app]]),
);
// مرجع اللاعب اللي بيتبعت للسيرفر مع التوقع (اسمه العربي والإنجليزي).
const pushRefOf = (id: string) => {
    const p = playerById(id);
    return p ? { id: p.id, name: p.name, nameEn: p.nameEn || '' } : null;
};

const money = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

// Arabic search has to survive the spelling variants people actually type.
function normAr(s: string) {
    return s.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652]/g, '');
}

function matchesName(p: Player, q: string) {
    const term = normAr(q.trim());
    if (term === '') return true;
    return normAr(p.name).indexOf(term) >= 0 || normAr(p.clubName).indexOf(term) >= 0;
}

// قايمة الاختيار في التوقعات: لاعب واحد لكل صف.
// الحراس مش بيدخلوا قوايم الهدافين («أول لاعب هيحرز» و«مين هيسجل الأهداف»)، لأن الحارس
// مش هداف — أمير شافهم في القايمة (٢٧ ديسمبر). رجل المباراة بيفضل فيه الحراس، لأن الحارس
// ممكن يبقى رجل المباراة بجد.
// وأي صف بيتكرر (نفس الـplayerKey أو نفس الاسم في نفس النادي) بيتشال، فمفيش اسم بيظهر مرتين.
function pickPool(club: string, opts: { keepers?: boolean } = {}) {
    const seenKey = new Set<string>();
    const seenName = new Set<string>();
    const out: Player[] = [];
    PLAYERS.forEach((p) => {
        if (p.club !== club) return;
        if (p.posSelectable === false) return;
        if (!opts.keepers && p.pos === 'GK') return;
        const key = String(p.pid || p.id);
        const name = normAr(p.name).replace(/\s+/g, '');
        if (seenKey.has(key) || seenName.has(name)) return;
        seenKey.add(key);
        seenName.add(name);
        out.push(p);
    });
    return out;
}

// مؤقتًا (قرار أمير ٢٦ ديسمبر): الدوريات والتحديثات مش ظاهرين في البار السفلي.
// الشاشتين والكود بتاعهم زي ما هم — للرجوع: امسح الاسم من السطر ده وخلاص.
const HIDDEN_TABS: Tab[] = ['leagues', 'updates'];

const ALL_TABS: { id: Tab; label: string }[] = [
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
const TAB_ITEMS = ALL_TABS.filter((t) => HIDDEN_TABS.indexOf(t.id) < 0);


// Thumbnails are 658 small images served as files of their own, not 969 KB of base64 inside the
// startup bundle, so a cold open parses a third of the JavaScript it used to. photoKeys lists which
// players have one; the browser only downloads the picture the peek card actually shows.
const PHOTO_KEYS = new Set<string>(PHOTO_KEY_LIST as string[]);
function photoSrc(key: string) {
    // The viewer serves a revision's files with its access token in the query string, so a
    // relative image path has to carry that query or the request is refused.
    if (!PHOTO_KEYS.has(key)) return '';
    return `photos/${key}.webp${typeof window === 'undefined' ? '' : window.location.search}`;
}

function photoFor(p: { id: string; pid?: string }) {
    // Thumbnails are keyed by source pid (365Scores id, or tm<transfermarkt id>), so try the
    // app id, the id without its p prefix, and the pid the dataset carries. No photo means
    // initials on the club colour, never a guess.
    const keys = [p.id, p.id.replace(/^p/, ''), p.pid || '', p.pid ? `p${p.pid}` : ''];
    for (const k of keys) {
        if (k) { const src = photoSrc(k); if (src) return src; }
    }
    return '';
}

function initialsOf(name: string) {
    const words = name.trim().split(/\s+/).filter((w) => w.length > 0);
    if (words.length === 0) return '؟';
    if (words.length === 1) return words[0].slice(0, 2);
    return `${words[0][0]}${words[1][0]}`;
}

// What the long-press card shows: a squad player, or a hand-added extra from اسكاوتنج.
type PeekSubject = { id: string; name: string; pos: Pos; club: string; clubName: string; price?: number; num?: number; pid?: string };
type Peek = { player: PeekSubject; x: number; y: number };

function PeekCard({ peek }: { peek: Peek }) {
    const p = peek.player;
    const photo = photoFor(p);
    const club = CLUB_COLOR[p.club] || '#585254';
    const crest = CLUB_CREST[p.club];
    return <div className="fz-peek" style={{ left: peek.x, top: peek.y, backgroundColor: '#0e1014', backgroundImage: `linear-gradient(135deg, ${rgba(club, 0.55)} 0%, rgba(14, 16, 20, 0.99) 62%)`, boxShadow: `0 16px 38px rgba(0, 0, 0, 0.55), inset 0 0 0 1px ${rgba(club, 0.55)}` }} role="status" aria-live="polite">
        <span className="fz-peek-photo" style={{ boxShadow: `inset 0 0 0 2px ${rgba(club, 0.85)}, 0 6px 16px rgba(0, 0, 0, 0.45)` }}>
            {photo
                ? <img loading="lazy" decoding="async" src={photo} alt={p.name} width={92} height={92} />
                : crest
                    // No picture of the player: the club's own crest, never a made-up face.
                    ? <img loading="lazy" decoding="async" className="fz-peek-crest-lg" src={crest} alt={p.clubName} />
                    : <span className="fz-peek-initials" style={{ color: inkFor(club) }}>{initialsOf(p.name)}</span>}
            {photo && crest ? <span className="fz-peek-badge"><img loading="lazy" decoding="async" src={crest} alt={p.clubName} /></span> : null}
        </span>
        <span className="fz-peek-body">
            <span className="fz-peek-name">{p.name}</span>
            <span className="fz-peek-meta">{`${p.clubName} · ${POS_LABEL[p.pos]}`}</span>
            {p.price ? <span className="fz-peek-price">{millions(p.price)}</span> : null}
        </span>
    </div>;
}

/* ---------- matches, predictions ---------- */

const DEMO_TODAY = new Date();
const LOCK_MS = 48 * 60 * 60 * 1000;
// Everything except the commentator closes 5 minutes before kickoff.
const PICK_LOCK_MS = 5 * 60 * 1000;

type FixtureDef = { id: string; home: string; away: string; at: string; round: number };

// The real next fixtures from the league dataset, each with its true kickoff.
const MATCHES = FIXTURES.map((f) => {
    const kickoff = new Date(f.at);
    return { ...f, kickoff, lockAt: kickoff.getTime() - LOCK_MS, pickLockAt: kickoff.getTime() - PICK_LOCK_MS };
});

type Match = (typeof MATCHES)[number];

type Pick = {
    home: number | null;
    away: number | null;
    // The first player to score: one name, from one club's squad.
    first: string;
    firstSide: 'home' | 'away';
    // Man of the match, one name, from one club's squad.
    motm: string;
    motmSide: 'home' | 'away';
    scorers: { home: string[]; away: string[] };
    commentator: string;
};

const EMPTY_PICK: Pick = { home: null, away: null, first: '', firstSide: 'home', motm: '', motmSide: 'home', scorers: { home: [], away: [] }, commentator: '' };
const PICK_TOTAL = 5;

// Every goal in the predicted score needs a scorer, so the check is per goal slot.
function scorersFilled(p: Pick) {
    const need = Math.max(0, p.home ?? 0) + Math.max(0, p.away ?? 0);
    if (need === 0) return true;
    const have = p.scorers.home.filter(Boolean).length + p.scorers.away.filter(Boolean).length;
    return have >= need;
}

function pickDone(p: Pick) {
    // A match with no predicted score has nothing filled in yet, even though "no goals" needs no scorers.
    const scoreSet = p.home !== null && p.away !== null;
    return (scoreSet ? 1 : 0)
        + (scoreSet && scorersFilled(p) ? 1 : 0)
        + (p.first ? 1 : 0)
        + (p.motm ? 1 : 0)
        + (p.commentator.trim() !== '' ? 1 : 0);
}

function pickReady(p: Pick) {
    return pickDone(p) === PICK_TOTAL;
}

function scoreWinner(p: Pick): '' | 'home' | 'draw' | 'away' {
    if (p.home === null || p.away === null) return '';
    if (p.home > p.away) return 'home';
    if (p.away > p.home) return 'away';
    return 'draw';
}

function winnerLabel(w: '' | 'home' | 'draw' | 'away', f: Match) {
    if (w === 'home') return CLUB_NAME[f.home];
    if (w === 'away') return CLUB_NAME[f.away];
    if (w === 'draw') return 'تعادل';
    return '';
}

const AR_DAY = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTH = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function arDate(d: Date) {
    return `${AR_DAY[d.getDay()]} ${d.getDate()} ${AR_MONTH[d.getMonth()]}`;
}

function arNum(n: number, one: string, two: string, few: string, many: string) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return `${n} ${few}`;
    return `${n} ${many}`;
}

function arSpan(ms: number) {
    const mins = Math.max(0, Math.round(ms / 60000));
    const days = Math.floor(mins / 1440);
    const hours = Math.floor((mins % 1440) / 60);
    const rest = mins % 60;
    if (days >= 1) {
        const d = arNum(days, 'يوم', 'يومين', 'أيام', 'يوم');
        return hours > 0 ? `${d} و${arNum(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}` : d;
    }
    if (hours >= 1) return arNum(hours, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
    return arNum(rest, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
}

function ClubDot({ club }: { club: string }) {
    const c = CLUB_COLOR[club] || '#585254';
    const edge = lum(c) < 0.08 ? 'inset 0 0 0 1px rgba(255,255,255,0.4)' : 'inset 0 0 0 1px rgba(0,0,0,0.25)';
    return <span className="fz-team-badge" style={{ background: c, boxShadow: edge }} aria-hidden="true" />;
}

// A fixture names two clubs, so each name carries its club's crest beside it.
function ClubMark({ club }: { club: string }) {
    const src = CLUB_CREST[club];
    if (src) return <img loading="lazy" decoding="async" className="fz-team-crest" src={src} alt="" />;
    const c = CLUB_COLOR[club] || '#585254';
    const edge = lum(c) < 0.08 ? 'inset 0 0 0 1px rgba(255,255,255,0.4)' : 'inset 0 0 0 1px rgba(0,0,0,0.25)';
    return <span className="fz-team-badge" style={{ background: c, boxShadow: edge }} aria-hidden="true" />;
}

// النتيجة بتتعرض جوه سياق عربي (RTL)، فالأسطر بتتقلب ورقم كل فريق بيبان جنب التاني.
// فبنعزل الرقمين: رقم صاحب الأرض على اليمين جنب اسمه، ورقم الضيف على الشمال — كل فريق جنبه نتيجته هو.
function ScoreText({ value, className }: { value: string; className?: string }) {
    const m = /^([0-9٠-٩]+)\s*([-–×x])\s*([0-9٠-٩]+)$/.exec(String(value).trim());
    if (!m) return <span className={className}>{value}</span>;
    return <span className={className} dir="rtl">
        <bdi dir="ltr">{m[1]}</bdi>
        <span aria-hidden="true">{` ${m[2]} `}</span>
        <bdi dir="ltr">{m[3]}</bdi>
    </span>;
}

function Fixture({ f, now, pick, saved, grade, onOpen }: {
    f: Match; now: number; pick: Pick; saved: boolean; grade?: Grade; onOpen: () => void;
}) {
    const kickLocked = now >= f.kickoff.getTime();
    const pickLocked = now >= f.pickLockAt;
    const comLocked = now >= f.lockAt;
    const done = pickDone(pick);
    // A saved prediction is what he needs to see first; the lock states only say what else is closed.
    let state = 'open';
    let note = `المعلق بيتقفل بعد ${arSpan(f.lockAt - now)}`;
    if (grade) {
        // الماتش خلص وتوقعاته اتصححت: النتيجة الحقيقية في النص، وملخصك تحت.
        state = 'graded';
        note = `✓ توقعاتك ${grade.correct} من ${grade.counted} صح`;
    } else if (kickLocked) {
        state = 'locked';
        note = done > 0 ? 'مقفول · توقعك محفوظ' : 'مقفول · مفيش توقع مسجل';
    } else if (pickReady(pick) || saved) {
        state = 'saved';
        note = comLocked ? 'توقعك محفوظ · المعلق مقفول' : 'توقعك محفوظ';
    } else if (pickLocked) {
        state = 'locked';
        note = `التوقع مقفول · ناقص ${PICK_TOTAL - done} من ${PICK_TOTAL}`;
    } else if (comLocked) {
        state = 'part';
        note = `المعلق مقفول · ناقص ${PICK_TOTAL - done} من ${PICK_TOTAL}`;
    } else if (done > 0) {
        state = 'draft';
        note = `ناقص ${PICK_TOTAL - done} من ${PICK_TOTAL} · المعلق بيتقفل بعد ${arSpan(f.lockAt - now)}`;
    }
    return <button type="button" className="fz-fixture" onClick={onOpen}
        aria-label={`${CLUB_NAME[f.home]} ضد ${CLUB_NAME[f.away]}، ${arDate(f.kickoff)} ${f.time}. افتح توقع المباراة`}>
        <span className="fz-fix-top">
            <span className="fz-side fz-side-home">
                <ClubMark club={f.home} />
                <span className="fz-team-name">{CLUB_NAME[f.home]}</span>
            </span>
            <span className="fz-fix-mid">
                {grade
                    ? <>
                        <ScoreText className="fz-fix-res" value={`${grade.homeScore} - ${grade.awayScore}`} />
                        <span className="fz-fix-day">النتيجة</span>
                        <span className="fz-fix-day">{AR_DAY[f.kickoff.getDay()]}</span>
                    </>
                    : <>
                        <span className="fz-time">{f.time}</span>
                        <span className="fz-fix-day">{AR_DAY[f.kickoff.getDay()]}</span>
                    </>}
            </span>
            <span className="fz-side fz-side-away">
                <span className="fz-team-name">{CLUB_NAME[f.away]}</span>
                <ClubMark club={f.away} />
            </span>
        </span>
        <span className={`fz-fix-state is-${state}`}>
            <span className="fz-fix-dot" aria-hidden="true" />
            <span className="fz-fix-note">{note}</span>
            <span className="fz-fix-go" aria-hidden="true">‹</span>
        </span>
    </button>;
}

function Matches({ now, picks, savedPicks, grades, done, onOpen, scope, onScope, storeMessage }: {
    now: number;
    picks: Record<string, Pick>;
    savedPicks: Record<string, boolean | number>;
    grades: Record<string, Grade>;
    done: Match[];
    onOpen: (id: string) => void;
    scope: 'today' | 'round';
    onScope: (next: 'today' | 'round') => void;
    storeMessage: string;
}) {
    // The list opens on today's matches in his timezone; the rest of the round is one tap away,
    // and finished matches stay in الدوريات so a day never gets mixed into another.
    const today = cairoDay(new Date(now));
    const todays = MATCHES.filter((f) => cairoDay(f.kickoff) === today);
    const shown = scope === 'round' ? MATCHES : (todays.length ? todays : MATCHES.slice(0, 1));
    const emptyToday = scope === 'today' && todays.length === 0;
    const line = emptyToday
        ? `مفيش ماتشات النهاردة · أقرب ماتش ${arDate(shown[0].kickoff)}`
        : `${`الجولة ${shown[0]?.round ?? ''}`} · ${scope === 'today' ? 'ماتشات النهاردة' : 'كل ماتشات الجولة'}`;
    return <div className="fz-matches">
        <div className="fz-matches-bar">المباريات</div>
        <div className="fz-matches-body">
            <div className="fz-round" role="group" aria-label="مباريات أنهي يوم">
                <button type="button" className="fz-round-btn" aria-pressed={scope === 'today'}
                    onClick={() => onScope('today')}>النهاردة</button>
                <button type="button" className="fz-round-btn" aria-pressed={scope === 'round'}
                    onClick={() => onScope('round')}>كل الجولة</button>
            </div>
            <p className="fz-matches-date">{`${line} · اضغط على أي مباراة لتوقعها`}</p>
            {storeMessage
                ? <p className="fz-matches-note fz-store-warn">{storeMessage}</p>
                : null}
            {done.length > 0
                ? <>
                    <p className="fz-matches-sub">توقعاتك اللي خلصت</p>
                    {done.map((f) => <Fixture key={f.id} f={f} now={now} grade={grades[f.id]}
                        pick={picks[f.id] || EMPTY_PICK} saved={Boolean(savedPicks[f.id])}
                        onOpen={() => onOpen(f.id)} />)}
                </>
                : null}
            {shown.map((f) => <Fixture key={f.id} f={f} now={now} grade={grades[f.id]}
                pick={picks[f.id] || EMPTY_PICK} saved={Boolean(savedPicks[f.id])}
                onOpen={() => onOpen(f.id)} />)}
            <p className="fz-matches-note">المواعيد من جدول الدوري الحقيقي، آخر تحديث {DATA_DATE_AR}.</p>
        </div>
    </div>;
}

// Egyptian Premier League commentators, taken from published match listings:
// FilGoal's round-3 schedule (filgoal.com/articles/536040, Aug 2026), Kooora's
// round-4 listings (Sep 2026) and elgoal.net's daily table (Dec 2026). Medhat
// Shalaby is listed as the commentator on Egyptian league matches by several
// outlets. Only names found in those listings are here; nothing is invented.
const COMMENTATORS = [
    'أيمن الكاشف',
    'حاتم بطيشة',
    'محمد الشاذلي',
    'محمد الغياتي',
    'محمد الكواليني',
    'محمد محمود عفيفي',
    'محمد مصطفى عفيفي',
    'محمود أبو الركب',
    'هشام معمر',
    'مؤمن حسن',
    'مدحت شلبي',
];

function PredictSheet({ f, now, pick, saved, grade, sheetRef, onClose, onChange, onSave }: {
    f: Match;
    now: number;
    pick: Pick;
    saved: boolean;
    grade?: Grade;
    sheetRef: React.RefObject<HTMLDivElement>;
    onClose: () => void;
    onChange: (next: Pick) => void;
    onSave: () => void;
}) {
    const [slot, setSlot] = useState<{ side: 'home' | 'away'; index: number } | null>(null);
    const [query, setQuery] = useState('');
    const [firstOpen, setFirstOpen] = useState(false);
    const [firstQuery, setFirstQuery] = useState('');
    const [motmOpen, setMotmOpen] = useState(false);
    const [motmQuery, setMotmQuery] = useState('');
    // Coming back to a match he already saved opens on what he predicted, not on the form.
    const [editing, setEditing] = useState(!saved);
    const [comOpen, setComOpen] = useState(false);
    const [comQuery, setComQuery] = useState('');
    const [comOther, setComOther] = useState(false);
    const [msg, setMsg] = useState('');

    // The commentator closes 48 hours before kickoff; the rest closes 5 minutes before it.
    const kickLocked = now >= f.kickoff.getTime();
    const pickLocked = now >= f.pickLockAt;
    const comLocked = now >= f.lockAt;
    const done = pickDone(pick);

    // The score on the card is his alone. Nothing here is taken from the league table any
    // more: a side he has not given goals to keeps zero, so the scorer list can never offer
    // a player from a team he gave none (his report, 22 Dec 2026). The card opens on 0-0
    // and he raises it with + (his request, 22 Dec 2026).
    const anyScore = pick.home !== null || pick.away !== null;
    const homeGoals = pick.home === null ? 0 : pick.home;
    const awayGoals = pick.away === null ? 0 : pick.away;
    // The readout follows what is on screen, so a 3 on one side reads as the winner even
    // before the other side is touched; at 0-0 nothing is claimed yet.
    const derived: '' | 'home' | 'draw' | 'away' = !anyScore
        ? ''
        : homeGoals > awayGoals ? 'home' : awayGoals > homeGoals ? 'away' : 'draw';
    // «أول هداف» opens on the side that has goals in his score; at 0-0 there is nothing to pick.
    const goalsSide: 'home' | 'away' | null = homeGoals > 0 && awayGoals > 0
        ? pick.firstSide
        : homeGoals > 0 ? 'home' : awayGoals > 0 ? 'away' : null;
    const firstSide = goalsSide === null ? pick.firstSide : goalsSide;
    const firstSideGoals = firstSide === 'home' ? homeGoals : awayGoals;
    const fcHome = useMemo(() => forecastScorers(f.home, homeGoals), [f.home, homeGoals]);
    const fcAway = useMemo(() => forecastScorers(f.away, awayGoals), [f.away, awayGoals]);
    const covHome = goalDataCoverage(f.home);
    const covAway = goalDataCoverage(f.away);
    const pickedScorer = (side: 'home' | 'away', i: number) => {
        const id = pick.scorers[side][i];
        return id ? PLAYERS.find((p) => p.id === id) : undefined;
    };
    const comName = pick.commentator.trim();
    const comListed = COMMENTATORS.indexOf(comName) >= 0;

    const setScore = (side: 'home' | 'away', delta: number) => {
        const base = pick[side] === null ? 0 : Number(pick[side]);
        const next = Math.max(0, Math.min(9, base + delta));
        const home = side === 'home' ? next : pick.home;
        const away = side === 'away' ? next : pick.away;
        // The scorers follow the score. A side that has no goals in the prediction keeps no
        // scorer, and anything that no longer fits is cleared out loud instead of left on the card.
        const goalsOf = (s: 'home' | 'away') => (s === 'home' ? home : away);
        const scorers = { home: [...pick.scorers.home], away: [...pick.scorers.away] };
        let dropped = 0;
        (['home', 'away'] as const).forEach((s) => {
            const g = goalsOf(s);
            const keep = g === null ? scorers[s].length : Math.max(0, g);
            if (scorers[s].length > keep) {
                dropped += scorers[s].slice(keep).filter(Boolean).length;
                scorers[s] = scorers[s].slice(0, keep);
            }
        });
        const nextPick: Pick = { ...pick, [side]: next, scorers };
        const firstSideGoals = goalsOf(pick.firstSide);
        const clearedFirst = Boolean(pick.first) && firstSideGoals === 0;
        if (clearedFirst) nextPick.first = '';
        onChange(nextPick);
        const sideName = CLUB_NAME[side === 'home' ? f.home : f.away];
        if (clearedFirst) {
            setMsg(`شلت أول هداف، لأن ${CLUB_NAME[pick.firstSide === 'home' ? f.home : f.away]} بقى 0 في توقعك.`);
        } else if (dropped > 0) {
            setMsg(`شلت ${dropped} هداف، لأن ${sideName} بقى ${next} في توقعك.`);
        } else {
            setMsg('');
        }
    };

    const roster = useMemo(() => {
        if (!slot) return [];
        const club = slot.side === 'home' ? f.home : f.away;
        return pickPool(club)
            .filter((p) => matchesName(p, query))
            .sort((a, b) => (b.goals || 0) - (a.goals || 0) || b.price - a.price)
            .slice(0, 40);
    }, [slot, query, f.home, f.away]);

    const firstPlayer = pick.first ? PLAYERS.find((p) => p.id === pick.first) : undefined;
    const motmPlayer = pick.motm ? PLAYERS.find((p) => p.id === pick.motm) : undefined;
    const scopeClubs = [firstSide === 'home' ? f.home : f.away];
    const firstList = useMemo(() => {
        const q = firstQuery.trim();
        return scopeClubs
            .flatMap((club) => pickPool(club))
            .filter((p) => matchesName(p, q))
            .sort((a, b) => (b.goals || 0) - (a.goals || 0) || b.price - a.price)
            .slice(0, 40);
    }, [firstQuery, f.home, f.away, firstSide]);
    const motmList = useMemo(() => {
        const q = motmQuery.trim();
        const club = pick.motmSide === 'home' ? f.home : f.away;
        return pickPool(club, { keepers: true })
            .filter((p) => matchesName(p, q))
            .sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.price - a.price)
            .slice(0, 40);
    }, [motmQuery, f.home, f.away, pick.motmSide]);

    const setScorer = (side: 'home' | 'away', index: number, id: string) => {
        const next = { home: [...pick.scorers.home], away: [...pick.scorers.away] };
        next[side][index] = id;
        onChange({ ...pick, scorers: next });
        setMsg('');
    };

    const comOptions = useMemo(() => {
        const term = comQuery.trim();
        const list = COMMENTATORS.slice().sort((a, b) => a.localeCompare(b, 'ar'));
        return term === '' ? list : list.filter((n) => n.indexOf(term) >= 0);
    }, [comQuery]);

    // The card opens on 0-0, so saving an untouched card stores a real 0-0 instead of
    // blocking on a score that is already on screen.
    const handleSave = () => {
        if (pick.home === null || pick.away === null) {
            onChange({ ...pick, home: homeGoals, away: awayGoals });
        }
        onSave();
        setEditing(false);
        const left: string[] = [];
        if (!scorersFilled(pick)) left.push('جميع الأهداف');
        if (!pick.first) left.push('أول هداف');
        if (!pick.motm) left.push('رجل المباراة');
        if (!comLocked && comName === '') left.push('المعلق');
        setMsg(left.length > 0
            ? `توقعك اتحفظ. لسه ناقصك ${left.join('، ')}، وتقدر تكمّلها لحد 5 دقايق قبل ضربة البداية.`
            : 'توقعك اتحفظ كامل. تقدر تعدله لحد 5 دقايق قبل ضربة البداية.');
    };

    const scoreRow = (side: 'home' | 'away') => {
        const club = side === 'home' ? f.home : f.away;
        const val = pick[side];
        return <div className="fz-prow">
            <ClubMark club={club} />
            <span className="fz-prow-name">{CLUB_NAME[club]}</span>
            <span className="fz-step" dir="ltr">
                <button type="button" className="fz-step-btn" disabled={(val ?? 0) === 0}
                    aria-label={`قلل نتيجة ${CLUB_NAME[club]}`} onClick={() => setScore(side, -1)}>−</button>
                <span className="fz-step-val">{val === null ? 0 : val}</span>
                <button type="button" className="fz-step-btn" disabled={(val ?? 0) === 9}
                    aria-label={`زود نتيجة ${CLUB_NAME[club]}`} onClick={() => setScore(side, 1)}>+</button>
            </span>
        </div>;
    };

    const goalRows = [
        ...fcHome.map((x, i) => ({ side: 'home' as const, i, x })),
        ...fcAway.map((x, i) => ({ side: 'away' as const, i, x })),
    ].map(({ side, i, x }, n) => {
        const club = side === 'home' ? f.home : f.away;
        const chosen = pickedScorer(side, i);
        return <div className="fz-goal-row" key={`${side}-${i}`}>
            <span className="fz-goal-num">{n + 1}</span>
            <ClubMark club={club} />
            <span className="fz-goal-main">
                <span className="fz-goal-name">{chosen ? chosen.name : x.player.name}</span>
                <span className="fz-goal-why">{chosen ? 'اختيارك' : x.why}</span>
            </span>
            <span className="fz-goal-pct">{chosen ? '—' : `${x.pct}%`}</span>
            <button type="button" className="fz-plink"
                onClick={() => { setSlot({ side, index: i }); setQuery(''); }}>تغيير</button>
        </div>;
    });

    const lockScorers = [
        ...pick.scorers.home.slice(0, Math.max(0, homeGoals)).map((id) => PLAYERS.find((p) => p.id === id)?.name).filter(Boolean),
        ...pick.scorers.away.slice(0, Math.max(0, awayGoals)).map((id) => PLAYERS.find((p) => p.id === id)?.name).filter(Boolean),
    ].join('، ') || '—';

    const forecastNote = `على نتيجتك ${CLUB_NAME[f.home]} ${homeGoals} - ${awayGoals} ${CLUB_NAME[f.away]}: ده توقع لكل جون، وتقدر تغيّر أي اسم.`;

    const comBlock = () => {
        if (comLocked) {
            return <div className="fz-pblock">
                <p className="fz-plabel">اسم المعلق</p>
                <div className="fz-plock-row">
                    <span className="fz-plock-label">مقفول قبل ضربة البداية بـ48 ساعة</span>
                    <span className="fz-plock-value">{comName || '—'}</span>
                </div>
            </div>;
        }
        return <div className="fz-pblock">
            <p className="fz-plabel">اسم المعلق</p>
            {comName !== '' && !comOpen
                ? <div className="fz-psel">
                    <span className="fz-psel-name">{comName}</span>
                    <span className="fz-psel-meta">{comListed ? 'من قائمة معلقي الدوري' : 'اسم تاني'}</span>
                    <button type="button" className="fz-plink"
                        onClick={() => { setComOpen(true); setComQuery(''); setComOther(!comListed); }}>تغيير</button>
                </div>
                : <button type="button" className="fz-pchoose"
                    onClick={() => { setComOpen(true); setComQuery(''); }}>اختار من معلقي الدوري المصري</button>}
            {comOpen
                ? <div className="fz-pscorer">
                    <input className="fz-search" type="text" value={comQuery}
                        placeholder="ابحث باسم المعلق" aria-label="ابحث باسم المعلق"
                        onChange={(e) => setComQuery(e.target.value)} />
                    {comOptions.length === 0
                        ? <p className="fz-empty-note">مفيش معلق بالاسم ده في القائمة. اكتبه من «اسم تاني» تحت.</p>
                        : null}
                    <div className="fz-pscorer-list">
                        {comOptions.map((n) => <button type="button" className="fz-pscorer-opt" key={n}
                            aria-pressed={comName === n}
                            onClick={() => {
                                onChange({ ...pick, commentator: n });
                                setComOpen(false);
                                setComQuery('');
                                setComOther(false);
                                setMsg('');
                            }}>
                            <span className="fz-pscorer-name">{n}</span>
                        </button>)}
                    </div>
                    <button type="button" className="fz-pscorer-opt fz-pscorer-other"
                        aria-pressed={comOther}
                        onClick={() => { setComOther(true); setMsg(''); }}>
                        <span className="fz-pscorer-name">اسم تاني</span>
                        <span className="fz-pscorer-pos">اكتبه بنفسك</span>
                    </button>
                    {comOther
                        ? <input className="fz-search fz-com-other" type="text" maxLength={40}
                            value={comListed ? '' : pick.commentator}
                            placeholder="اكتب اسم المعلق" aria-label="اكتب اسم المعلق"
                            onChange={(e) => { onChange({ ...pick, commentator: e.target.value }); setMsg(''); }} />
                        : null}
                    <button type="button" className="fz-plink fz-com-close"
                        onClick={() => { setComOpen(false); setComOther(false); setComQuery(''); }}>إغلاق القائمة</button>
                </div>
                : null}
        </div>;
    };

    let banner = `المعلق بيتقفل بعد ${arSpan(f.lockAt - now)} · وباقي التوقع قبل ضربة البداية بـ5 دقايق`;
    if (kickLocked) banner = 'التوقع مقفول، والقفل كان مع ضربة البداية.';
    else if (pickLocked) banner = 'التوقع مقفول قبل ضربة البداية بـ5 دقايق.';
    else if (comLocked) banner = 'المعلق مقفول. النتيجة وأول هداف وكل الأهداف مفتوحين لحد 5 دقايق قبل ضربة البداية.';
    else if (saved) banner = `توقعك محفوظ · المعلق بيتقفل بعد ${arSpan(f.lockAt - now)}`;

    // علامة التصحيح: ✓ أخضر للتوقع الصح، ✕ للتوقع الغلط، و«—» للي المصدر مش بيثبته.
    const mark = (v?: Verdict) => (grade && v ? <span className={`fz-vmark is-${v}`}>{VERDICT_MARK[v]}</span> : null);

    // The same rows serve the locked card and the saved card, so a saved prediction is read the
    // same way whether or not the market has closed.
    const gradeStrip = grade
        ? <div className="fz-gradesum">
            <span className="fz-gradesum-top">
                <ScoreText className="fz-gradesum-score" value={`${grade.homeScore} - ${grade.awayScore}`} />
                <span className="fz-gradesum-text">{`توقعاتك: ${grade.correct} صح من ${grade.counted}`}</span>
            </span>
            <span className="fz-gradesum-note">النتيجة والهدافين وأول هداف بيتحسبوا · رجل المباراة والمعلق مفيش بيانات تحكم عليهم، فمش داخلين في العدّ.</span>
        </div>
        : null;

    const summary = <div className="fz-plocked">
        <div className="fz-plock-row">
            <span className="fz-plock-label">النتيجة{mark(grade?.items.score)}</span>
            {pick.home !== null && pick.away !== null
                ? <span className="fz-plock-score">
                    <ClubMark club={f.home} />
                    <span className="fz-plock-team">{CLUB_NAME[f.home]}</span>
                    <span className="fz-plock-num">{pick.home}</span>
                    <span className="fz-plock-sep">:</span>
                    <span className="fz-plock-num">{pick.away}</span>
                    <span className="fz-plock-team">{CLUB_NAME[f.away]}</span>
                    <ClubMark club={f.away} />
                </span>
                : <span className="fz-plock-value">—</span>}
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">الفايز</span>
            <span className="fz-plock-value">{winnerLabel(scoreWinner(pick), f) || '—'}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">أول لاعب هيحرز هدف{mark(grade?.items.first)}</span>
            <span className="fz-plock-value">{firstPlayer ? `${firstPlayer.name} · ${firstPlayer.clubName}` : '—'}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">جميع الأهداف{mark(grade?.items.scorers)}</span>
            {grade && grade.scorerRows.length > 0
                ? <span className="fz-plock-value fz-scorerrows">
                    {grade.scorerRows.map((r, i) => <span key={`${r.name}-${i}`} className={`fz-scorerline is-${r.ok ? 'ok' : 'bad'}`}>
                        {r.name}
                        <span className={`fz-vmark is-${r.ok ? 'ok' : 'bad'}`}>{r.ok ? '✓' : '✕'}</span>
                    </span>)}
                </span>
                : <span className="fz-plock-value">{lockScorers}</span>}
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">رجل المباراة{mark(grade?.items.motm)}</span>
            <span className="fz-plock-value">{motmPlayer ? `${motmPlayer.name} · ${motmPlayer.clubName}` : '—'}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">المعلق{mark(grade?.items.commentator)}</span>
            <span className="fz-plock-value">{comName || '—'}</span>
        </div>
    </div>;

    return <div className="fz-sheet fz-predict" ref={sheetRef}>
        <div className="fz-sheet-head">
            <span className="fz-sheet-title">توقع المباراة</span>
            <button type="button" className="fz-x" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>

        <div className="fz-pmatch">
            <span className="fz-pmatch-side is-home">
                <ClubMark club={f.home} />
                <span className="fz-pmatch-name">{CLUB_NAME[f.home]}</span>
            </span>
            <span className="fz-pmatch-x" aria-hidden="true">×</span>
            <span className="fz-pmatch-side is-away">
                <span className="fz-pmatch-name">{CLUB_NAME[f.away]}</span>
                <ClubMark club={f.away} />
            </span>
        </div>
        <p className="fz-pmatch-when">{`${arDate(f.kickoff)} · ضربة البداية ${f.time}`}</p>

        <div className={`fz-pbanner${kickLocked ? ' is-locked' : comLocked ? ' is-part' : ''}`}>
            <span className="fz-pbanner-dot" aria-hidden="true" />
            <span>{banner}</span>
        </div>

        {pickLocked && done === 0
            ? <p className="fz-plock-empty">مفيش توقع مسجل على الماتش ده، والقفل قفل قبل ضربة البداية بـ5 دقايق.</p>
            : null}
        {pickLocked && done > 0
            ? <>
                {gradeStrip}
                {summary}
                {!pickReady(pick)
                    ? <p className="fz-menu-hint">{`اتقفل وعليه توقع ناقص (${done} من ${PICK_TOTAL}).`}</p>
                    : null}
            </>
            : null}
        {!pickLocked && saved && !editing
            ? <>
                {gradeStrip}
                {summary}
                <div className="fz-savedbar">
                    <span className="fz-savedtag">تم الحفظ</span>
                    <button type="button" className="fz-editbtn" onClick={() => setEditing(true)}>تعديل التوقعات</button>
                </div>
                <p className="fz-phint">تقدر تعدل لحد 5 دقايق قبل ضربة البداية، وبعدها التوقع بيثبت لوحده.</p>
            </>
            : null}
        {!pickLocked && (!saved || editing)
            ? <>
                <div className="fz-pblock">
                    <p className="fz-plabel">النتيجة المتوقعة</p>
                    {scoreRow('home')}
                    {scoreRow('away')}
                </div>

                {derived !== ''
                    ? <div className="fz-readout">
                        <span className="fz-readout-label">الفايز من نتيجتك</span>
                        <span className="fz-readout-value">{winnerLabel(derived, f)}</span>
                    </div>
                    : null}

                <div className="fz-pblock">
                    <p className="fz-plabel">أول لاعب هيحرز هدف</p>
                    <div className="fz-pchips fz-scope-chips">
                        <button type="button" className="fz-pchip" aria-pressed={goalsSide !== null && firstSide === 'home'}
                            onClick={() => { onChange({ ...pick, firstSide: 'home' }); setFirstQuery(''); }}>{CLUB_NAME[f.home]}</button>
                        <button type="button" className="fz-pchip" aria-pressed={goalsSide !== null && firstSide === 'away'}
                            onClick={() => { onChange({ ...pick, firstSide: 'away' }); setFirstQuery(''); }}>{CLUB_NAME[f.away]}</button>
                    </div>
                    {goalsSide === null
                        ? <p className="fz-empty-note">النتيجة 0-0، فمفيش أول هداف. زوّد أهداف فريق الأول، وبعدها تختار أول هداف.</p>
                        : null}
                    {firstSideGoals > 0 && firstPlayer && !firstOpen
                        ? <div className="fz-psel">
                            <span className="fz-psel-name">{firstPlayer.name}</span>
                            <span className="fz-psel-meta">{firstPlayer.clubName}</span>
                            <button type="button" className="fz-plink"
                                onClick={() => { setFirstOpen(true); setFirstQuery(''); }}>تغيير</button>
                        </div>
                        : null}
                    {firstSideGoals > 0 && !firstPlayer
                        ? <button type="button" className="fz-pchoose"
                            onClick={() => { setFirstOpen(true); setFirstQuery(''); }}>
                            {`اختار أول لاعب هيحرز هدف من ${CLUB_NAME[firstSide === 'home' ? f.home : f.away]}`}
                        </button>
                        : null}
                    {firstOpen && firstSideGoals > 0
                        ? <div className="fz-pscorer">
                            <input className="fz-search" type="text" value={firstQuery}
                                placeholder="ابحث باسم اللاعب" aria-label="ابحث باسم اللاعب"
                                onChange={(e) => setFirstQuery(e.target.value)} />
                            {firstList.length === 0
                                ? <p className="fz-empty-note">مفيش لاعب بالاسم ده في الفريق ده.</p>
                                : null}
                            <div className="fz-pscorer-list">
                                {firstList.map((p) => <button type="button" className="fz-pscorer-opt" key={p.id}
                                    aria-pressed={pick.first === p.id}
                                    onClick={() => {
                                        onChange({ ...pick, first: p.id, firstSide });
                                        setFirstOpen(false);
                                        setFirstQuery('');
                                        setMsg('');
                                    }}>
                                    <span className="fz-pscorer-name">{p.name}</span>
                                    <span className="fz-pscorer-pos">{p.clubName}</span>
                                </button>)}
                            </div>
                            <button type="button" className="fz-plink fz-com-close"
                                onClick={() => { setFirstOpen(false); setFirstQuery(''); }}>إغلاق القائمة</button>
                        </div>
                        : null}
                </div>

                <div className="fz-pblock">
                    <p className="fz-plabel">مين هيسجل الأهداف</p>
                    {forecastNote ? <p className="fz-pnote">{forecastNote}</p> : null}
                    {goalRows.length === 0
                        ? <p className="fz-empty-note">{`النتيجة ${homeGoals}-${awayGoals}، فمفيش هدافين تتوقعهم. زوّد أهداف أي فريق من فوق، وهتظهر صفوف هدافينه.`}</p>
                        : goalRows}
                    {slot
                        ? <div className="fz-pscorer">
                            <div className="fz-pscorer-club">
                                <ClubMark club={slot.side === 'home' ? f.home : f.away} />
                                <span>{CLUB_NAME[slot.side === 'home' ? f.home : f.away]}</span>
                                <span className="fz-pscorer-count">{`الجون ${slot.index + 1}`}</span>
                                <button type="button" className="fz-plink" onClick={() => setSlot(null)}>إغلاق</button>
                            </div>
                            <input className="fz-search" type="text" value={query}
                                placeholder="ابحث باسم اللاعب" aria-label="ابحث باسم اللاعب"
                                onChange={(e) => setQuery(e.target.value)} />
                            {roster.length === 0
                                ? <p className="fz-empty-note">مفيش لاعب بالاسم ده في الفريق.</p>
                                : null}
                            <div className="fz-pscorer-list">
                                {roster.map((p) => <button type="button" className="fz-pscorer-opt" key={p.id}
                                    aria-pressed={pick.scorers[slot.side][slot.index] === p.id}
                                    onClick={() => { setScorer(slot.side, slot.index, p.id); setSlot(null); setQuery(''); }}>
                                    <span className="fz-pscorer-name">{p.name}</span>
                                    <span className="fz-pscorer-pos">{p.goals ? `${p.goals} جون` : POS_LABEL[p.pos]}</span>
                                </button>)}
                            </div>
                        </div>
                        : null}
                    <p className="fz-phint">{`النسبة دي احتمال إن اللاعب يسجل جون واحد على الأقل في الماتش، ومحسوبة من مركزه وقيمته السوقية وأهدافه المسجلة. أرقام الأهداف متاحة لـ${covHome.known + covAway.known} لاعب من ${covHome.squad + covAway.squad} في الفريقين، فالتوقع تقدير مش حقيقة. ونفس اللاعب ممكن يسجل أكتر من جون، فالترتيب ده مش ترتيب أهداف.`}</p>
                </div>

                <div className="fz-pblock">
                    <p className="fz-plabel">رجل المباراة</p>
                    <div className="fz-pchips fz-scope-chips">
                        <button type="button" className="fz-pchip" aria-pressed={pick.motmSide === 'home'}
                            onClick={() => { onChange({ ...pick, motmSide: 'home' }); setMotmQuery(''); }}>{CLUB_NAME[f.home]}</button>
                        <button type="button" className="fz-pchip" aria-pressed={pick.motmSide === 'away'}
                            onClick={() => { onChange({ ...pick, motmSide: 'away' }); setMotmQuery(''); }}>{CLUB_NAME[f.away]}</button>
                    </div>
                    {motmPlayer && !motmOpen
                        ? <div className="fz-psel">
                            <span className="fz-psel-name">{motmPlayer.name}</span>
                            <span className="fz-psel-meta">{motmPlayer.clubName}</span>
                            <button type="button" className="fz-plink"
                                onClick={() => { setMotmOpen(true); setMotmQuery(''); }}>تغيير</button>
                        </div>
                        : <button type="button" className="fz-pchoose"
                            onClick={() => { setMotmOpen(true); setMotmQuery(''); }}>
                            {`اختار رجل المباراة من ${CLUB_NAME[pick.motmSide === 'home' ? f.home : f.away]}`}
                        </button>}
                    {motmOpen
                        ? <div className="fz-pscorer">
                            <input className="fz-search" type="text" value={motmQuery}
                                placeholder="ابحث باسم اللاعب" aria-label="ابحث باسم اللاعب"
                                onChange={(e) => setMotmQuery(e.target.value)} />
                            {motmList.length === 0
                                ? <p className="fz-empty-note">مفيش لاعب بالاسم ده في الفريق ده.</p>
                                : null}
                            <div className="fz-pscorer-list">
                                {motmList.map((p) => <button type="button" className="fz-pscorer-opt" key={p.id}
                                    aria-pressed={pick.motm === p.id}
                                    onClick={() => {
                                        onChange({ ...pick, motm: p.id });
                                        setMotmOpen(false);
                                        setMotmQuery('');
                                        setMsg('');
                                    }}>
                                    <span className="fz-pscorer-name">{p.name}</span>
                                    <span className="fz-pscorer-pos">{p.clubName}</span>
                                </button>)}
                            </div>
                            <button type="button" className="fz-plink fz-com-close"
                                onClick={() => { setMotmOpen(false); setMotmQuery(''); }}>إغلاق القائمة</button>
                        </div>
                        : null}
                    <p className="fz-phint">رجل المباراة بيتقفل مع باقي التوقعات 5 دقايق قبل ضربة البداية.</p>
                </div>

                {comBlock()}

                <div className="fz-savebar">
                    {msg ? <p className="fz-status">{msg}</p> : null}
                    <button type="button" className="fz-save fz-psave" onClick={handleSave}>حفظ التوقع</button>
                </div>
            </>
            : null}
    </div>;
}


function TabBar({ tab, onChange, off }: { tab: Tab; onChange: (t: Tab) => void; off?: string[] }) {
    // التابات المقفولة من اللوحة مش بتظهر في الشريط (لوحة «أقسام» في نسخة المالك).
    const items = off && off.length ? TAB_ITEMS.filter((t) => off.indexOf(t.id) < 0) : TAB_ITEMS;
    return <nav className="fz-tabs" aria-label="أقسام التطبيق">
        {items.map((item) => <button type="button" key={item.id} className="fz-tab" data-tab={item.id}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => onChange(item.id)}>
            <TabIcon id={item.id} />
            <span>{item.label}</span>
        </button>)}
    </nav>;
}

const NOT_READY: Record<Exclude<Tab, 'team' | 'stats' | 'scout' | 'absences' | 'table' | 'coaches' | 'create' | 'mine'>, string> = {
    points: 'هنا هتشوف نقاط كل لاعب في الجولة ومجموع نقاطك.',
    leagues: 'هنا هتعمل دوري مع أصحابك وتشوف الترتيب.',
    updates: 'هنا هتظهر تحديات الجولات والجايزة.',
    more: 'هنا الإعدادات والحساب وقواعد اللعب.',
};

function NotReady({ tab }: { tab: Exclude<Tab, 'team' | 'stats' | 'scout' | 'table' | 'coaches' | 'create' | 'mine'> }) {
    return <div className="fz-screen">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">{TAB_ITEMS.find((t) => t.id === tab)?.label}</span>
            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id={tab} /></span>
        </div>
        <div className="fz-notready">
            <p className="fz-notready-title">مش جاهز لسه</p>
            <p className="fz-notready-text">{NOT_READY[tab]}</p>
        </div>
    </div>;
}


// البطولات: مصر شغالة، والمغرب والسعودية معروضة «قريبًا» لحد ما دورياتهم تجهز.
// شعارات الدوريات الرسمية من TheSportsDB (راجع التقرير لمصدر كل شعار).
const LEAGUES: { id: string; name: string; comp: string; logo: string; ready: boolean }[] = [
    { id: 'egypt', name: 'فانتزي مصر', comp: 'الدوري المصري الممتاز', logo: '/leagues/eg.webp', ready: true },
    { id: 'morocco', name: 'فانتزي المغرب', comp: 'البطولة الاحترافية', logo: '/leagues/ma.webp', ready: false },
    { id: 'saudi', name: 'فانتزي السعودية', comp: 'دوري روشن السعودي', logo: '/leagues/sa.webp', ready: false },
];

export function LeaguePicker({ current, onPick, onClose, onSoon, onBrandHold }: {
    current: string;
    onPick: (id: string) => void;
    onClose?: () => void;
    onSoon: (name: string) => void;
    /** ضغطة طويلة على اسم التطبيق — باب أمير الاحتياطي. مفيش أي علامة ظاهرة. */
    onBrandHold?: () => void;
}) {
    const brandPress = useRef<number | null>(null);
    const brandStart = () => {
        if (!onBrandHold) return;
        brandPress.current = window.setTimeout(onBrandHold, 900);
    };
    const brandStop = () => {
        if (brandPress.current !== null) { window.clearTimeout(brandPress.current); brandPress.current = null; }
    };
    useEffect(() => () => brandStop(), []);
    // مفيش زرار إغلاق في الشاشة (طلب أمير): الرجوع بقى بلمسة برّه الكارت أو بزرار Esc،
    // وبيشتغل بس لما يكون فيه بطولة متختارة أصلًا (يعني الشاشة اتفتحت لتغيير البطولة).
    useEffect(() => {
        if (!onClose) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return <div className="fz-lp" dir="rtl" lang="ar"
        onClick={(e) => { if (onClose && e.target === e.currentTarget) onClose(); }}>
        <div className="fz-lp-head" onTouchStart={brandStart} onTouchEnd={brandStop} onTouchCancel={brandStop}
            onMouseDown={brandStart} onMouseUp={brandStop} onMouseLeave={brandStop}
            onContextMenu={(e) => e.preventDefault()}>
            <span className="fz-lp-brand">فانتزي العرب</span>
        </div>
        <div className="fz-lp-panel">
            <h1 className="fz-lp-title">اختر البطولة</h1>
            <div className="fz-lp-list">
                {LEAGUES.map((l) => l.ready
                    ? <button type="button" key={l.id} className={`fz-lp-card${current === l.id ? ' is-on' : ''}`}
                        onClick={() => onPick(l.id)}>
                        <span className="fz-lp-logo"><img src={l.logo} alt={l.comp} /></span>
                        <span className="fz-lp-name">{l.name}</span>
                        <span className="fz-lp-comp">{l.comp}</span>
                    </button>
                    : <button type="button" key={l.id} className="fz-lp-card is-soon" onClick={() => onSoon(l.name)}>
                        <span className="fz-lp-logo"><img src={l.logo} alt={l.comp} /></span>
                        <span className="fz-lp-name">{l.name}</span>
                        <span className="fz-lp-comp">{l.comp}</span>
                        <span className="fz-lp-soon">قريبًا</span>
                    </button>)}
            </div>
            <p className="fz-lp-note">مصر شغالة دلوقتي — المغرب والسعودية بنجهزهم.</p>
        </div>
    </div>;
}

export function App() {
    // Marks the moment the first tab is on screen, so the speed of a cold open can be measured instead of guessed.
    useEffect(() => { performance.mark('fz-ready'); }, []);
    const [squad, setSquad, saved] = useLocalState('fantasy-arab.squad.v1', EMPTY_SQUAD);
    // الفريق المحفوظ من جيل الـ١٥ (كلهم على الملعب من غير دكة) بيتقسّم مرة واحدة:
    // ١١ أساسي على الخطة الجديدة و٤ على الدكة، من غير ما يطلع حد من الفريق.
    const migrated = useRef(false);
    useEffect(() => {
        if (migrated.current) return;
        const oldBench = Array.isArray(squad.bench) ? squad.bench : [];
        const knownPlan = FORMATIONS.some((f) => f.id === squad.formation);
        if (knownPlan && oldBench.length > 0) return;
        if (knownPlan && squad.ids.length <= SQUAD_SIZE) return;
        if (!knownPlan && squad.ids.length === 0 && oldBench.length === 0) {
            migrated.current = true;
            setSquad({ ...squad, formation: DEFAULT_FORMATION, bench: [] });
            return;
        }
        migrated.current = true;
        const plan = FORMATIONS.find((f) => f.id === squad.formation) || FORMATIONS[0];
        const team = [...squad.ids, ...oldBench].filter((id, i, all) => all.indexOf(id) === i && byId.get(id));
        const counts: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        const xi: string[] = [];
        const bn: string[] = [];
        team.forEach((id) => {
            const p = byId.get(id) as Player;
            if (counts[p.pos] < plan.need[p.pos] && xi.length < SQUAD_SIZE) {
                counts[p.pos] += 1;
                xi.push(id);
            } else if (bn.length < BENCH_SIZE) {
                bn.push(id);
            }
        });
        setSquad({ ...squad, ids: xi, bench: bn, formation: plan.id, planLocked: false });
        setStatus(`الخطط بقت ١١ لاعب على الملعب و٤ على الدكة. فريقك اتقسّم: ${arDigits(xi.length)} أساسي و${arDigits(bn.length)} بدلاء — اختار خطتك للموسم.`);
    }, [squad, setSquad]);

    const [noms, setNoms] = useLocalState<Nomination[]>('fantasy-arab.scout.v1', []);
    const [myClub, setMyClub] = useLocalState<string>('fantasy-arab.myclub.v1', '');
    const [scoutLineup, setScoutLineup] = useLocalState<ScoutLineup>('fantasy-arab.scoutlineup.v1', EMPTY_LINEUP);
    const [scoutExtras, setScoutExtras] = useLocalState<ScoutExtra[]>('fantasy-arab.scoutextras.v1', []);
    const [scoutSeed, setScoutSeed] = useState<Player | null>(null);
    const [tab, setTab] = useState<Tab>(() => {
        const ok: Tab[] = ['points', 'team', 'stats', 'scout', 'absences', 'table', 'create', 'mine', 'more', 'coaches', 'leagues', 'updates'];
        try {
            const q = new URLSearchParams(window.location.search).get('tab');
            if (q && ok.indexOf(q as Tab) >= 0) return q as Tab;
        } catch (e) { /* مش مهم */ }
        // الريفريش بيعمل reload: بنرجّع نفس الشاشة اللي كان عليها.
        const back = refreshTab();
        if (back && ok.indexOf(back as Tab) >= 0) return back as Tab;
        return 'points';
    });
    // وبيرجّع مكان الـscroll كمان، مرة واحدة بعد أول رسم.
    useEffect(() => {
        const y = takeRefreshScroll();
        if (y > 0) window.setTimeout(() => window.scrollTo({ top: y, behavior: 'auto' }), 60);
    }, []);
    const [peek, setPeek] = useState<Peek | null>(null);
    const appRef = useRef<HTMLDivElement | null>(null);
    const pressRef = useRef<{ x: number; y: number; timer: number } | null>(null);
    // The long press has to know about hand-added extras too, and its listener is registered once.
    const extrasRef = useRef<ScoutExtra[]>(scoutExtras);
    useEffect(() => { extrasRef.current = scoutExtras; }, [scoutExtras]);
    const firedRef = useRef(0);
    const [round, setRound] = useState<'current' | 'past'>('current');
    const [matchScope, setMatchScope] = useState<'today' | 'round'>('today');
    const [sheet, setSheet] = useState<Sheet>(null);
    const [status, setStatus] = useState('');
    // إضافة لاعب معلّم إنه مش هيلعب: أول دوسة تحذير، والتانية تنفيذ.
    const [pendingAdd, setPendingAdd] = useState<string | null>(null);
    // البطولة المختارة: بتتفتكر على الجهاز، وشاشة الاختيار بتظهر في كل فتحة للتطبيق (طلب أمير ٢٦/١٢).
    const [league, setLeague] = useLocalState<string>('fantasy-arab.league.v1', '');
    const [leagueOpen, setLeagueOpen] = useState(true);
    // الحساب: مفيش حساب دلوقتي (الدخول لسه ما اتركّبش). أول ما يتركّب مزوّد،
    // شاشة الدخول بتظهر لوحدها قبل التطبيق.
    const [account, setAccount] = useState<Account | null>(() => loadAccount());
    // شاشة «المزيد»: الصفوف بتفتح شاشات فرعية، والرجوع بيرجّعها للقايمة.
    const [moreView, setMoreView] = useState<string | null>(null);
    // ملف اللاعب (الاسم والصورة) على الجهاز — شاشة «المزيد» بتقرا منه.
    const [profile, setProfile] = useState<Profile | null>(() => loadProfile());
    // باب أمير: الكارت بيقف على شاشة البطولة **بس** لما يكون فيه طريق دخول تاني شغال
    // (جوجل/فيسبوك متوصّلين) — قبل كده ممنوع يقفل حد بره التطبيق. لحد ما الدخول يشتغل،
    // الكارت بيتفتح بالضغطة الطويلة على اسم التطبيق، ومابيقفلش التطبيق.
    const [doorLocked, setDoorLocked] = useState<boolean>(() => authReady() && !!loadDoor() && !doorOpen());
    const [doorManual, setDoorManual] = useState(false);
    const [posFilter, setPosFilter] = useState<Pos | 'all'>('all');
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(PAGE_STEP);
    const [confirmReset, setConfirmReset] = useState(false);

    const [picks, setPicks, picksSaved] = useLocalState<Record<string, Pick>>('fantasy-arab.picks.v1', {});
    const [savedPicks, setSavedPicks] = useLocalState<Record<string, boolean | number>>('fantasy-arab.pickssaved.v1', {});
    // توقعاتك على ماتشات خلصت: بتفضل ظاهرة بنتيجتها وعلامات الصح بعد الجولة،
    // مش بتختفي مع أول تحديث بيانات.
    const doneMatches = useMemo(() => {
        const out: Match[] = [];
        const seen = new Set<string>();
        for (const gw of GAMEWEEKS) {
            for (const fx of gw.fixtures) {
                const id = `fx-${fx.id}`;
                if (seen.has(id) || !picks[id]) continue;
                if (fx.homeGoals === null || fx.awayGoals === null) continue;
                const kickoff = new Date(fx.kickoff);
                if (Number.isNaN(kickoff.getTime())) continue;
                seen.add(id);
                out.push({
                    id, home: fx.home, away: fx.away, at: fx.kickoff, round: fx.round,
                    time: arClock(kickoff.getTime()), kickoff,
                    lockAt: kickoff.getTime() - LOCK_MS, pickLockAt: kickoff.getTime() - PICK_LOCK_MS,
                });
            }
        }
        return out.sort((a, b) => b.kickoff.getTime() - a.kickoff.getTime()).slice(0, 6);
    }, [picks]);


    // Long press (hold ~420 ms) on a player opens a small photo card. It gives up as soon as
    // the finger moves, so scrolling and the normal tap keep working.
    useEffect(() => {
        const root = appRef.current;
        if (!root) return;
        // Everywhere a player is drawn: the pitches, the bench, the lists, and the extra players board.
        const SEL = '.fz-slot, .fz-bench-slot, .fz-player, .fz-extras-card';
        const clear = () => {
            if (pressRef.current) {
                window.clearTimeout(pressRef.current.timer);
                pressRef.current = null;
            }
        };
        const show = (el: HTMLElement, id: string) => {
            const found = PLAYERS.find((x) => x.id === id);
            const extra = found ? null : extrasRef.current.find((x) => x.id === id);
            const player: PeekSubject | null = found || (extra
                ? { id: extra.id, name: extra.name, pos: extra.pos, club: extra.clubId || '', clubName: extra.club }
                : null);
            if (!player) return;
            const r = el.getBoundingClientRect();
            const vw = document.documentElement.clientWidth || window.innerWidth;
            const W = 252;
            const x = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, vw - W - 8));
            const y = r.top > 168 ? r.top - 146 : r.bottom + 12;
            firedRef.current = Date.now();
            setPeek({ player, x: x + window.scrollX, y: y + window.scrollY });
        };
        const down = (e: PointerEvent) => {
            const t = (e.target as HTMLElement | null)?.closest(SEL) as HTMLElement | null;
            if (!t) { setPeek(null); return; }
            // فريقي: مفيش صورة خالص — الإيماءة الوحيدة على التيشيرت هي التحريك.
            if (t.closest('.fz-mine')) { setPeek(null); return; }
            const id = t.getAttribute('data-pid');
            if (!id) { setPeek(null); return; }
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            clear();
            setPeek(null);
            const timer = window.setTimeout(() => show(t, id), 420);
            pressRef.current = { x: e.clientX, y: e.clientY, timer };
        };
        const move = (e: PointerEvent) => {
            const p = pressRef.current;
            if (!p) return;
            if (Math.abs(e.clientX - p.x) > 9 || Math.abs(e.clientY - p.y) > 9) clear();
        };
        const stop = () => clear();
        const guard = (e: Event) => {
            if (Date.now() - firedRef.current < 900) {
                e.stopPropagation();
                e.preventDefault();
            }
        };
        const noMenu = (e: Event) => {
            if ((e.target as HTMLElement | null)?.closest(SEL)) e.preventDefault();
        };
        root.addEventListener('pointerdown', down, true);
        root.addEventListener('pointermove', move, true);
        root.addEventListener('pointerup', stop, true);
        root.addEventListener('pointercancel', stop, true);
        root.addEventListener('click', guard, true);
        root.addEventListener('contextmenu', noMenu);
        return () => {
            root.removeEventListener('pointerdown', down, true);
            root.removeEventListener('pointermove', move, true);
            root.removeEventListener('pointerup', stop, true);
            root.removeEventListener('pointercancel', stop, true);
            root.removeEventListener('click', guard, true);
            root.removeEventListener('contextmenu', noMenu);
            clear();
        };
    }, []);

    useEffect(() => {
        if (!peek) return;
        const t = window.setTimeout(() => setPeek(null), 2600);
        return () => window.clearTimeout(t);
    }, [peek]);
    const [now, setNow] = useState(() => Date.now());
    const predictRef = useRef<HTMLDivElement | null>(null);

    // ---- in-app match alerts: kickoff and full time, from the fixtures the page already has.
    const [alertsOpen, setAlertsOpen] = useState(false);
    const [alertsSeen, setAlertsSeen, alertsSeenState] = useLocalState<Record<string, boolean>>('fantasy-arab.alertsseen.v1', {});
    const [alertsSound, setAlertsSound] = useLocalState<boolean>('fantasy-arab.alertsound.v1', true);
    // لوحة التحكم: ضغطة طويلة (٠٫٧ ثانية) على علامة التطبيق في شريط أي شاشة،
    // أو على تاب «المزيد» — وفي نسخة المالك الأول بوابة بصمة وبعدها الباسورد.
    const [adminOpen, setAdminOpen] = useState(false);
    const [adminVersion, setAdminVersion] = useState(0);
    // رسالة قصيرة بعد ما يحدد مكان مساحة إعلانية.
    const [adPlacedMsg, setAdPlacedMsg] = useState('');
    const [bioOpen, setBioOpen] = useState(false);
    // وضع «تحديد مساحة»: بيتفتح من لوحة التحكم، وبيتقفل بزرار الإغلاق جوه الطبقة.
    const [clipOn, setClipOn] = useState(false);
    // التابات المقفولة من اللوحة: بتتقرا تاني كل مرة اللوحة تقفل.
    const [tabsOff, setTabsOff] = useState<string[]>(() => tabsOffList());
    // اللاعبين المحظورين من اللوحة: بيتشالوا من قايمة الاختيار.
    const [banned, setBanned] = useState<string[]>(() => blockedPlayers());
    useEffect(() => { setTabsOff(tabsOffList()); setBanned(blockedPlayers()); }, [adminVersion]);
    const pickable = useMemo(() => (banned.length ? PLAYERS.filter((p) => banned.indexOf(p.id) < 0) : PLAYERS), [banned]);
    // وقت ما الضغطة المطولة قامت: بعدها مبنفتحش تاب «المزيد» ورا اللوحة.
    const holdAt = useRef(0);
    useEffect(() => {
        let timer: number | undefined;
        let sx = 0, sy = 0, tracking = false;
        const clear = () => {
            if (timer) { window.clearTimeout(timer); timer = undefined; }
            tracking = false;
        };
        const start = (e: Event) => {
            const t = e.target as HTMLElement | null;
            if (!t || typeof t.closest !== 'function') return;
            // علامة التطبيق في شريط الشاشة، أو تاب «المزيد» كمدخل مضمون في أي شاشة.
            if (!t.closest('.fz-screen-icons') && !t.closest('[data-tab="more"]')) return;
            clear();
            const p = (e as TouchEvent).touches && (e as TouchEvent).touches[0];
            sx = p ? p.clientX : 0;
            sy = p ? p.clientY : 0;
            tracking = true;
            timer = window.setTimeout(() => {
                holdAt.current = Date.now();
                // نسخة ٢: الضغطة المطولة مبتعملش أي حاجة خالص (طلب أمير ١/١).
                // نسخة المالك: أول ضغطة في الجلسة بتطلب البصمة + الباسورد، وبعد كده
                // اللوحة بتفتح على طول — والقفل بيرجع لما التطبيق يتقفل ويتفتح تاني (٢/١).
                if (__OWNER__) {
                    if (passSet() && sessionUnlocked()) setAdminOpen(true);
                    else setBioOpen(true);
                }
            }, 700);
        };
        // الصبع بيرتعش شوية وهو مثبّت على الزرار: قبل كده أي `touchmove` (حتى ١px)
        // كان بيلغي الضغطة، فالضغطة كانت بتفشل على الموبايل. دلوقتي السحب الحقيقي بس
        // (أكتر من ١٢px) هو اللي بيلغيها.
        const move = (e: Event) => {
            if (!tracking) return;
            const p = (e as TouchEvent).touches && (e as TouchEvent).touches[0];
            if (!p) return;
            if (Math.abs(p.clientX - sx) > 12 || Math.abs(p.clientY - sy) > 12) clear();
        };
        // قائمة السياق/اختيار النص على أندرويد كانت بتقدر تلغي الضغطة كمان.
        const noMenu = (e: Event) => {
            const t = e.target as HTMLElement | null;
            if (t && typeof t.closest === 'function' && (t.closest('.fz-tabs') || t.closest('.fz-screen-icons'))) e.preventDefault();
        };
        document.addEventListener('touchstart', start, { passive: true } as EventListenerOptions);
        document.addEventListener('mousedown', start);
        document.addEventListener('touchmove', move, { passive: true } as EventListenerOptions);
        document.addEventListener('touchend', clear);
        document.addEventListener('touchcancel', clear);
        document.addEventListener('mouseup', clear);
        document.addEventListener('contextmenu', noMenu);
        return () => {
            clear();
            document.removeEventListener('touchstart', start);
            document.removeEventListener('mousedown', start);
            document.removeEventListener('touchmove', move);
            document.removeEventListener('touchend', clear);
            document.removeEventListener('touchcancel', clear);
            document.removeEventListener('mouseup', clear);
            document.removeEventListener('contextmenu', noMenu);
        };
    }, []);
    const [alertsLog, setAlertsLog] = useLocalState<MatchAlert[]>('fantasy-arab.alertslog.v1', []);

    // ---- تاريخ التنقّل داخل التطبيق (طلب أمير ٣٠/١٢) ----
    // كل تاب وكل شاشة فرعية في «ابداع» وكل صورة بتتفتح بيتضافوا للتاريخ،
    // وزرار الرجوع في أندرويد بيرجع خطوة واحدة بالترتيب اللي اتمشى بيه.
    // على أول شاشة (نقاطي) مفيش تدخّل، فالرجوع بيقفل التطبيق زي ما هو.
    const [crView, setCrView] = useState<CrView>({ v: 'home' });
    const [crOpen, setCrOpen] = useState<string | null>(null);
    const navRef = useRef<{ tab: Tab; cr: CrView; open: string | null; more: string | null }>({ tab, cr: { v: 'home' }, open: null, more: null });
    const crKey = (v: CrView) => (v.v === 'club' ? `club:${v.club}` : v.v);
    const crFrom = (k: string): CrView => k.indexOf('club:') === 0
        ? { v: 'club', club: k.slice(5) }
        : k === 'balls' ? { v: 'balls' } : k === 'review' ? { v: 'review' } : { v: 'home' };
    const navState = (n: { tab: Tab; cr: CrView; open: string | null; more: string | null }) => ({ __fz: 1, tab: n.tab, cr: crKey(n.cr), open: n.open || '', more: n.more || '' });
    const navApply = (st: { __fz?: number; tab?: string; cr?: string; open?: string; more?: string } | null) => {
        const ok: Tab[] = ['points', 'team', 'stats', 'scout', 'absences', 'table', 'coaches', 'create', 'mine', 'more'];
        const t = (st && st.tab && ok.indexOf(st.tab as Tab) >= 0 ? st.tab : 'points') as Tab;
        const next = {
            tab: t,
            cr: crFrom(st && st.cr ? st.cr : 'home'),
            open: st && st.open ? st.open : null,
            more: st && st.more ? st.more : null,
        };
        navRef.current = next;
        setTab(next.tab); setCrView(next.cr); setCrOpen(next.open);
        setMoreView(next.more);
    };
    const navPush = (patch: { tab?: Tab; cr?: CrView; open?: string | null; more?: string | null }) => {
        const cur = navRef.current;
        const next = {
            tab: patch.tab === undefined ? cur.tab : patch.tab,
            cr: patch.cr === undefined ? cur.cr : patch.cr,
            open: patch.open === undefined ? cur.open : patch.open,
            more: patch.more === undefined ? cur.more : patch.more,
        };
        navRef.current = next;
        setTab(next.tab); setCrView(next.cr); setCrOpen(next.open);
        try { window.history.pushState(navState(next), '', window.location.href); } catch (e) { /* التاريخ مقفول: التنقّل بيفضل شغال */ }
    };
    // نفس التاب تاني = مفيش خطوة جديدة في التاريخ.
    const goTab = (t: Tab) => {
        const cur = navRef.current;
        setMoreView(null);
        if (t === cur.tab && cur.cr.v === 'home' && !cur.open && !cur.more) return;
        // سلم واحد: نقاطي (الأساس) → أي تاب تاني (درجة واحدة) → شاشاته الفرعية (درجة لكل واحدة)
        // → الرجوع بيرجع خطوة خطوة لحد نقاطي، وبعدها بيخرج من التطبيق. التنقّل بين التابات
        // نفسها مش بيستّف درجات (ده اللي كان بيخلي الرجوع عشوائي).
        const next = { tab: t, cr: { v: 'home' as CrView }, open: null, more: null };
        const atBase = cur.tab === 'points' && cur.cr.v === 'home' && !cur.open && !cur.more;
        navRef.current = next;
        setTab(next.tab); setCrView(next.cr); setCrOpen(null);
        try {
            if (t !== 'points' && atBase) window.history.pushState(navState(next), '', window.location.href);
            else window.history.replaceState(navState(next), '', window.location.href);
        } catch (e) { /* مش مهم */ }
    };
    // «تحديد مساحة»: التنقّل بين التابات من جوه الوضع (عشان ينقل حاجة من خيار لخيار تاني).
    useEffect(() => {
        const onGoto = (e: Event) => {
            const dir = Number((e as CustomEvent).detail) || 1;
            const ids = (tabsOff && tabsOff.length ? TAB_ITEMS.filter((t) => tabsOff.indexOf(t.id) < 0) : TAB_ITEMS).map((t) => t.id);
            if (!ids.length) return;
            const at = ids.indexOf(navRef.current.tab);
            const next = ids[(at + dir + ids.length) % ids.length];
            goTab(next as Tab);
        };
        window.addEventListener('fz-clip-goto', onGoto as EventListener);
        return () => window.removeEventListener('fz-clip-goto', onGoto as EventListener);
    });
    // فتح شاشة فرعية في «المزيد» = درجة في التاريخ، فالرجوع بيرجّع اللي قبلها.
    const openMore = (v: string | null) => {
        setMoreView(v);
        navPush({ more: v });
    };
    // الطبقات اللي بتتفتح فوق الشاشة (شيت، تنبيهات، لوحة التحكم): الرجوع بيقفلها الأول.
    const overlayRef = useRef<() => boolean>(() => false);
    overlayRef.current = () => {
        if (sheet) { setSheet(null); return true; }
        if (alertsOpen) { setAlertsOpen(false); return true; }
        if (adminOpen) { setAdminOpen(false); setAdminVersion((v) => v + 1); return true; }
        return false;
    };
    useEffect(() => {
        try { window.history.replaceState(navState(navRef.current), '', window.location.href); } catch (e) { /* مش مهم */ }
        const onPop = (e: PopStateEvent) => {
            if (overlayRef.current()) {
                // العمق بيتظبّط تاني عشان الدوسة الجاية تتنقّل عادي.
                try { window.history.pushState(navState(navRef.current), '', window.location.href); } catch (err) { /* مش مهم */ }
                return;
            }
            const st = e.state as { __fz?: number; tab?: string; cr?: string; open?: string; more?: string } | null;
            if (st && st.__fz) { navApply(st); return; }
            // درجة مش بتاعتنا (نادرًا): بنرجّع «نقاطي» ونثبّت الحالة.
            const back = { tab: 'points' as Tab, cr: { v: 'home' as CrView }, open: null, more: null };
            navRef.current = back;
            setTab(back.tab); setCrView(back.cr); setCrOpen(null); setMoreView(null); setSheet(null);
            try { window.history.replaceState(navState(back), '', window.location.href); } catch (err) { /* مش مهم */ }
            return;
            // إحنا في «نقاطي» على الجذر: مفيش درجة تانية جوانا، فالرجوع بيخرج من التطبيق
            // زي أي صفحة (المتصفح بيتصرف لوحده). بنثبّت الحالة وبس.
            try { window.history.replaceState(navState(navRef.current), '', window.location.href); } catch (err) { /* مش مهم */ }
        };
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);
    const [alertNow, setAlertNow] = useState<MatchAlert | null>(null);
    const [notifPerm, setNotifPerm] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() => notificationPermission());
    const [alertQueue, setAlertQueue] = useState<MatchAlert[]>([]);
    const alertsRef = useRef<HTMLDivElement | null>(null);
    const alertsSeeded = useRef(false);

    // ---- البث اللحظي (365scores): أهداف ونتايج أول بأول وهو مفتوح، وتصحيح التوقعات بعده.
    const [matchFacts, setMatchFacts] = useLocalState<Record<string, MatchFacts>>('fantasy-arab.matchfacts.v1', {});
    const [grades, setGrades, gradesState] = useLocalState<Record<string, Grade>>('fantasy-arab.grades.v1', {});
    const [liveSnap, setLiveSnap] = useLocalState<Record<string, { h: number; a: number; st: number; n: number }>>('fantasy-arab.livesnap.v1', {});
    // آخر حالة شافها التطبيق من المصدر: أول مرة بياخدها كبداية من غير إشعارات، وبعدها بس بيتنبّه.
    const feedLive = useRef(false);
    const snapRef = useRef(liveSnap); snapRef.current = liveSnap;
    const factsRef = useRef(matchFacts); factsRef.current = matchFacts;
    const picksRef = useRef(picks); picksRef.current = picks;
    // إشعارات السيرفر (Web Push): حالتها في كارت «المزيد».
    const [pushState, setPushState] = useState<PushState>(() => {
        if (!pushSupported()) return 'unsupported';
        if (pushActive()) return 'on';
        return notificationPermission() === 'denied' ? 'denied' : 'off';
    });
    const [pushMsg, setPushMsg] = useState('');
    // أول فتحة: بنسأل عن الإشعارات مرة واحدة في التطبيق نفسه (طلب أمير ٢/١).
    // مش بنكرر السؤال: أول ما يتعرض، بنسجل إننا سألنا — والباقي في سويتش «المزيد».
    const [pushAsk, setPushAsk] = useState<boolean>(() => {
        try {
            if (!pushSupported()) return false;
            if (window.localStorage.getItem('fantasy-arab.pushask.v1') === '1') return false;
            if (pushActive()) return false;
            return notificationPermission() !== 'denied';
        } catch (e) { return false; }
    });
    const closePushAsk = () => {
        try { window.localStorage.setItem('fantasy-arab.pushask.v1', '1'); } catch (e) {}
        setPushAsk(false);
    };
    // أول فتحة: لو الإشعارات شغالة من السيرفر، بنجدد الاشتراك ونرفع أي توقع محفوظ —
    // الإذن ممنوح أصلًا، فمفيش أي برومبت للمستخدم.
    const pushBoot = useRef(false);
    useEffect(() => {
        if (pushBoot.current || !pushActive()) return;
        pushBoot.current = true;
        void (async () => {
            await enablePush(PUSH_CLUBS);
            await syncPicks(picksRef.current, savedPicks, FIXTURES, pushRefOf);
        })();
    }, []);
    const gradesRef = useRef(grades); gradesRef.current = grades;
    const seenRef = useRef(alertsSeen); seenRef.current = alertsSeen;
    const soundRef = useRef(alertsSound); soundRef.current = alertsSound;

    const pushAlerts = (list: MatchAlert[]) => {
        if (list.length === 0) return;
        const fresh = list.filter((a) => !seenRef.current[a.id]);
        if (fresh.length === 0) return;
        const next = { ...seenRef.current };
        fresh.forEach((a) => {
            next[a.id] = true;
            // نفس الماتش ممكن توصله النتيجة النهائية من البث أو من بيانات التطبيق، فبنقفل الاتنين.
            if (a.kind === 'final') {
                if (a.id.indexOf('g-ft-') === 0) next[`ft-fx-${a.id.slice(5)}`] = true;
                else if (a.id.indexOf('ft-fx-') === 0) next[`g-ft-${a.id.slice(6)}`] = true;
            }
        });
        seenRef.current = next;
        setAlertsSeen(next);
        setAlertsLog((prev) => fresh.concat(prev).slice(0, 20));
        setAlertQueue((prev) => prev.concat(fresh));
    };

    // إشعار ملخص التوقعات: بيتقال مرة واحدة لكل ماتش، حتى لو التصحيح اتعمل قبل كده وهو ساكت.
    const announcePred = (matchId: string, g: Grade) => {
        const home = CLUB_NAME[g.home] || g.home;
        const away = CLUB_NAME[g.away] || g.away;
        pushAlerts([{
            id: `pr-${matchId}`, kind: 'pred', label: 'توقعاتك',
            teams: `${home} × ${away}`,
            score: `${g.correct} من ${g.counted}`,
            line: `صح ${g.correct} من ${g.counted} محسوبين`, at: Date.now(),
        }]);
    };

    // تصحيح توقع ماتش خلص: النتيجة والهدافين وأول هداف من البث، والباقي «—».
    const gradeMatch = async (matchId: string, announce: boolean) => {
        const gameId = matchId.replace(/^fx-/, '');
        const p = picksRef.current[matchId];
        if (!p) return;
        const done = gradesRef.current[matchId];
        if (done) {
            if (announce) announcePred(matchId, done);
            return;
        }
        let f = factsRef.current[gameId];
        if (!f || !f.ended) {
            const fresh = await fetchFacts(gameId);
            if (!fresh) return;
            f = fresh;
            factsRef.current = { ...factsRef.current, [gameId]: f };
            setMatchFacts((prev) => ({ ...prev, [gameId]: f! }));
        }
        if (!f.ended) return;
        const homeApp = CLUB_365[f.home] || f.home;
        const awayApp = CLUB_365[f.away] || f.away;
        const g: Grade = { ...gradePick(p, f), home: homeApp, away: awayApp };
        gradesRef.current = { ...gradesRef.current, [matchId]: g };
        setGrades((prev) => ({ ...prev, [matchId]: g }));
        if (announce) announcePred(matchId, g);
    };

    // كل دورة: ماتشات إمبارح والنهاردة من المصدر. تغيّر النتيجة = جون جديد، ونهاية الماتش = تصحيح.
    const handleFeed = async (games: FeedGame[]) => {
        const snap = { ...snapRef.current };
        const out: MatchAlert[] = [];
        const toGrade: string[] = [];
        for (const g of games) {
            if (g.homeScore < 0 || g.awayScore < 0) continue;
            const home = CLUB_NAME[CLUB_365[g.homeId]] || g.homeName;
            const away = CLUB_NAME[CLUB_365[g.awayId]] || g.awayName;
            const teams = `${home} × ${away}`;
            const matchId = `fx-${g.id}`;
            const prev = snap[g.id];
            const total = g.homeScore + g.awayScore;
            if (!prev) { snap[g.id] = { h: g.homeScore, a: g.awayScore, st: g.statusGroup, n: total }; continue; }
            if (prev.st === 2 && g.statusGroup === 3) {
                out.push({ id: `g-ko-${g.id}`, kind: 'kickoff', label: 'ضربة البداية', teams, score: '', line: 'الماتش بدأ دلوقتي', at: Date.now() });
            }
            if (total > prev.h + prev.a) {
                let f = factsRef.current[g.id];
                if (!f) {
                    const fresh = await fetchFacts(g.id);
                    if (fresh) { f = fresh; factsRef.current = { ...factsRef.current, [g.id]: f }; setMatchFacts((p) => ({ ...p, [g.id]: f! })); }
                }
                if (f) {
                    // الأهداف بتيجي مرتبة، وعددهم اللي اتشال منه اللي اتقال قبل كده = الجداد.
                    let h = 0; let a = 0;
                    f.goals.forEach((x, i) => {
                        if (x.side === 'home') h += 1; else a += 1;
                        if (i < (prev.n || 0)) return;
                        const ar = playerById(x.athleteId);
                        const scorer = (ar && ar.name) || x.name || 'لاعب';
                        out.push({
                            id: `g-goal-${g.id}-${x.order}`, kind: 'goal', label: 'جون', teams,
                            score: `${h} - ${a}`,
                            line: `${scorer} · د${x.minute}${x.how === 'Penalty' ? ' · بنلتي' : ''}`,
                            at: Date.now(),
                        });
                    });
                }
            }
            if (prev.st !== 4 && g.statusGroup === 4) {
                out.push({ id: `g-ft-${g.id}`, kind: 'final', label: 'النتيجة النهائية', teams, score: `${g.homeScore} - ${g.awayScore}`, line: 'الماتش خلص', at: Date.now() });
                toGrade.push(matchId);
            }
            snap[g.id] = { h: g.homeScore, a: g.awayScore, st: g.statusGroup, n: total };
        }
        snapRef.current = snap;
        setLiveSnap(snap);
        if (out.length > 0) pushAlerts(out);
        for (const m of toGrade) await gradeMatch(m, true);
    };

    // البث نفسه: أول ما التطبيق يفتح، وبعدها كل ٤٥ ثانية، وبس وهو ظاهر على الشاشة.
    useEffect(() => {
        if (!picksSaved.ready) return;
        let cancelled = false;
        const run = async () => {
            if (cancelled) return;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            const days = [todayCairo(-1), todayCairo(0)];
            const lists = await Promise.all(days.map((d) => fetchDay(d)));
            if (cancelled) return;
            if (!lists.some((l) => l)) return;
            const games: FeedGame[] = [];
            const seen = new Set<string>();
            lists.forEach((l) => { if (l) l.forEach((g) => { if (!seen.has(g.id)) { seen.add(g.id); games.push(g); } }); });
            feedLive.current = true;
            await handleFeed(games);
        };
        run();
        const id = window.setInterval(run, 45000);
        const onVis = () => { if (document.visibilityState === 'visible') run(); };
        document.addEventListener('visibilitychange', onVis);
        return () => { cancelled = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
    }, [picksSaved.ready]);

    // اللي خلص قبل ما يفتح التطبيق: بنجيب تفاصيله مرة واحدة ونصحح توقعه (من غير إشعار قديم).
    useEffect(() => {
        if (!picksSaved.ready || !gradesState.ready) return;
        const due = [...doneMatches, ...MATCHES].filter((m) => picks[m.id] && !grades[m.id] && Date.now() > m.kickoff.getTime() + 105 * 60 * 1000);
        if (due.length === 0) return;
        let cancelled = false;
        (async () => {
            for (const m of due) {
                if (cancelled) return;
                await gradeMatch(m.id, false);
                await new Promise((r) => window.setTimeout(r, 350));
            }
        })();
        return () => { cancelled = true; };
    }, [picksSaved.ready, gradesState.ready]);

    // اسم النادي تحت اللاعب: سطر واحد كامل من غير «…» ومن غير تداخل مع الاسم.
    useEffect(() => startLabelFitter(), []);

    // الضغط على إشعار النظام بيفتح التطبيق على الشاشة الصح (رسالة من الـservice worker).
    useEffect(() => {
        if (!('serviceWorker' in navigator)) return;
        const onMsg = (e: MessageEvent) => {
            const d = e.data as { type?: string; tab?: string } | null;
            if (!d || d.type !== 'faa-open-tab' || !d.tab) return;
            const ok: Tab[] = ['points', 'team', 'stats', 'scout', 'absences', 'table', 'create', 'mine', 'more'];
            if (ok.indexOf(d.tab as Tab) >= 0) goTab(d.tab as Tab);
        };
        navigator.serviceWorker.addEventListener('message', onMsg);
        return () => navigator.serviceWorker.removeEventListener('message', onMsg);
    }, []);

    // الصوت بيتفتح بأول لمسة، وصفارة الافتتاح بتشتغل معاها مرة واحدة بس في كل فتحة.
    const soundOnRef = useRef(alertsSound);
    soundOnRef.current = alertsSound;
    const leagueRef = useRef(league);
    leagueRef.current = league;
    // عنصر الصوت الوحيد في التطبيق: بيتحط هنا بره شجرة الشاشات، فالتنقّل مبيعملوش unmount أبدًا.
    const musicRef = useRef<HTMLAudioElement | null>(null);
    useEffect(() => { attachMusicPlayer(musicRef.current); }, []);
    useEffect(() => {
        // تحميل تراك الدوري بعد أول رسم، مش قبل كده.
        // تحميل الملف بس — من غير أي تشغيل عند الفتح (طلب أمير: الموسيقى عند الضغط على «فانتزي مصر» فقط).
        const t = window.setTimeout(() => preloadLeagueIntro(leagueRef.current), 250);
        // أول لمسة بتفتح الصوت في المتصفح بس؛ مفيش تشغيل موسيقى هنا.
        const unlock = () => { unlockAudio(); };
        window.addEventListener('pointerdown', unlock, { once: true });
        return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', unlock); };
    }, []);

    // First run seeds everything already in the data as old news, so the app does not open
    // with a pile of banners for matches played days ago; from then on only new ones alert.
    useEffect(() => {
        if (!alertsSeenState.ready) return;
        // لو البث اللحظي رد، هو المصدر: بيانات التطبيق ما تنطقش حاجة تانية عن نفس الماتش.
        if (feedLive.current) return;
        const due = dueAlerts(now, (club) => CLUB_NAME[club] || club);
        let known = alertsSeen;
        if (!alertsSeeded.current) {
            alertsSeeded.current = true;
            if (Object.keys(alertsSeen).length === 0) {
                // Old results are already history, so they are seeded as seen; a kickoff alert is
                // only ever timely, so it is never seeded away.
                const seed: Record<string, boolean> = {};
                due.filter((a) => a.kind === 'final').forEach((a) => { seed[a.id] = true; });
                setAlertsSeen(seed);
                known = seed;
            }
        }
        const fresh = due.filter((a) => !known[a.id]);
        if (fresh.length === 0) return;
        setAlertsSeen((prev) => {
            const next = { ...prev };
            fresh.forEach((a) => { next[a.id] = true; });
            return next;
        });
        setAlertsLog((prev) => fresh.concat(prev).slice(0, 12));
        setAlertQueue((prev) => prev.concat(fresh));
    }, [now, alertsSeenState.ready]);

    // One banner at a time, each up for nine seconds.
    useEffect(() => {
        if (alertNow || alertQueue.length === 0) return;
        const [next, ...rest] = alertQueue;
        setAlertNow(next);
        setAlertQueue(rest);
        if (alertsSound) {
            // الجون وملخص التوقعات بنغمة خفيفة، وضربة البداية والنتيجة النهائية بصفارة الحكم.
            // الصفارة اتشالت خالص (طلب أمير): كل التنبيهات بنغمة خفيفة واحدة.
            playChime();
        }
        // إشعار النظام (شريط إشعارات الأندرويد) — مرة واحدة لكل حدث، وبيحترم مفتاح التنبيهات في اللوحة.
        if (alertsEnabled()) void notifyMatchAlert(next);
    }, [alertNow, alertQueue, alertsSound]);

    useEffect(() => {
        if (!alertNow) return;
        const t = window.setTimeout(() => setAlertNow(null), 9000);
        return () => window.clearTimeout(t);
    }, [alertNow]);

    useEffect(() => {
        if (alertsOpen && alertsRef.current) alertsRef.current.scrollIntoView({ block: 'nearest' });
    }, [alertsOpen]);

    // Keep the 48-hour countdowns honest while the page stays open.
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30000);
        return () => window.clearInterval(timer);
    }, []);

    // A match sheet opens under the fixtures list, so bring it into view.
    useEffect(() => {
        if (sheet && sheet.kind === 'predict' && predictRef.current) {
            predictRef.current.scrollIntoView({ block: 'nearest' });
        }
    }, [sheet]);

    const byId = useMemo(() => {
        const map = new Map<string, Player>();
        PLAYERS.forEach((p) => map.set(p.id, p));
        return map;
    }, []);

    // مراجعة المراكز (٢٦ ديسمبر): لو لاعب في فريقك بقى في مجموعة تانية والخطة مابقتش تستوعبه،
    // بينزل للدكة لو فيه مكان، وإلا بيطلع من الفريق — وبنقول له بالاسم. الفريق مايضيعش في صمت.
    const posRepair = useRef(false);
    // رسالة مراجعة المراكز: بتفضل ظاهرة لحد ما يدوس «تم»، مش رسالة عابرة.
    const [posNote, setPosNote] = useState<string | null>(null);
    useEffect(() => {
        if (posRepair.current || !saved.ready) return;
        if (squad.ids.length === 0 && (squad.bench || []).length === 0) { posRepair.current = true; return; }
        posRepair.current = true;
        const plan = FORMATIONS.find((f) => f.id === squad.formation) || FORMATIONS[0];
        const need = plan.need;
        const counts: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        const xi: string[] = [];
        const overflow: string[] = [];
        const missing: string[] = [];
        const dropped: string[] = [];
        squad.ids.forEach((id) => {
            const p = byId.get(id);
            if (p && p.posSelectable === false) { missing.push(id); dropped.push(p.name); return; }
            if (!p) { missing.push(id); return; }
            if (counts[p.pos] < need[p.pos] && xi.length < SQUAD_SIZE) { counts[p.pos] += 1; xi.push(id); }
            else overflow.push(id);
        });
        const bench = (Array.isArray(squad.bench) ? squad.bench : []).filter((id) => {
            const p = byId.get(id);
            if (!p) return false;
            if (p.posSelectable === false) { dropped.push(p.name); return false; }
            return true;
        });
        const toBench: string[] = [];
        const out: string[] = [];
        overflow.forEach((id) => {
            const p = byId.get(id) as Player;
            if (bench.length < BENCH_SIZE && bench.indexOf(id) < 0) { bench.push(id); toBench.push(p.name); }
            else out.push(p.name);
        });
        if (overflow.length === 0 && missing.length === 0) return;
        const gone = dropped.filter((n, i, all) => all.indexOf(n) === i);
        const changed = overflow.map((id) => {
            const p = byId.get(id) as Player;
            const from = p.posChangedFrom ? POS_LABEL[p.posChangedFrom] : '';
            return from ? `${p.name} (${from} ← ${POS_LABEL[p.pos]})` : p.name;
        });
        const parts: string[] = [];
        if (toBench.length > 0) parts.push(`${toBench.join('، ')} نزل للدكة`);
        if (out.length > 0) parts.push(`${out.join('، ')} خرج من الفريق`);
        if (gone.length > 0) parts.push(`${gone.join('، ')} مش في قائمة النادي الحالية وخرج من التشكيلة`);
        else if (missing.length > 0) parts.push(`${arDigits(missing.length)} لاعب مبقاش في الداتا`);
        setSquad({
            ...squad, ids: xi, bench,
            captain: xi.concat(bench).indexOf(squad.captain) >= 0 ? squad.captain : '',
            vice: xi.concat(bench).indexOf(squad.vice) >= 0 ? squad.vice : '',
        });
        setPosNote(`مراجعة المراكز: ${parts.join(' · ')}. اللي مركزه اتغير: ${changed.join('، ')}. راجع تشكيلتك.`);
    }, [saved.ready, squad, byId, setSquad]);

    // مركز كل لاعب لحساب النقاط: اللاعب اللي مركزه مش معروف بيتحسب «—».
    const posById = useMemo(() => {
        const map: Record<string, PPos> = {};
        PLAYERS.forEach((p) => { map[p.id] = p.posUnknown ? 'UNK' : p.pos; });
        return map;
    }, []);

    // نقاط الجولة في الـpicker: نفس حساب تاب «نقاطي»، ومع كل «—» سببها.
    const pickerRound = (() => {
        const now = Date.now();
        const gwNow = currentGameweek(GAMEWEEKS, now);
        const gwEdit = gwNow ? editingGameweek(GAMEWEEKS, now) : undefined;
        const target = gwEdit ? gwEdit.round : gwNow ? gwNow.round : 0;
        if (hasRoundFeed('egypt', target)) return target;
        // الجولة اللي بتتعدّل لسه ما بدأتش: نعرض آخر جولة فيها إحصائيات، ومكتوب اسمها في الـpicker.
        const withFeed = GAMEWEEKS.filter((g) => hasRoundFeed('egypt', g.round)).map((g) => g.round);
        return withFeed.length > 0 ? Math.max(...withFeed) : target;
    })();
    const pickerPoints = useMemo(() => {
        if (!hasRoundFeed('egypt', pickerRound)) return new Map<string, { value: number | null; reason: string }>();
        const g = GAMEWEEKS.find((x) => x.round === pickerRound);
        const f = roundFeed('egypt', pickerRound);
        const finished = Boolean(g && g.total > 0 && g.done >= g.total && f && f.matches >= g.total);
        return roundPointsByPlayer('egypt', pickerRound, PLAYERS.map((p) => ({ id: p.id, pos: posById[p.id] || 'UNK' as PPos })), finished);
    }, [pickerRound, posById]);

    const picked = useMemo(
        () => squad.ids.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p)),
        [squad.ids, byId],
    );

    // Older saved squads have no bench field; treat it as empty instead of breaking.
    const benchIds = useMemo(() => (Array.isArray(squad.bench) ? squad.bench : []), [squad.bench]);

    const bench = useMemo(
        () => benchIds.map((id) => byId.get(id)).filter((p): p is Player => Boolean(p)),
        [benchIds, byId],
    );

    const formation = FORMATIONS.find((f) => f.id === squad.formation) || FORMATIONS[0];
    const need = formation.need;
    const spent = Math.round([...picked, ...bench].reduce((sum, p) => sum + p.price, 0) * 10) / 10;
    const left = Math.round((BUDGET - spent) * 10) / 10;

    const countPos = (pos: Pos) => picked.filter((p) => p.pos === pos).length;
    const countClub = (club: string) => [...picked, ...bench].filter((p) => p.club === club).length;
    const inSquad = (id: string) => squad.ids.indexOf(id) >= 0 || benchIds.indexOf(id) >= 0;
    const roomInPos = (pos: Pos) => countPos(pos) < need[pos];

    // التخزين على بعض الاستضافات (معاينة الملف في sandbox) مابيوصلش لحالة «جاهز» أبدًا،
    // فكل ضغطة على لاعب كانت بترجع برسالة «استنى» ومفيش حاجة بتتضاف.
    // لو التخزين اتأخر أكتر من ثانية ونص، بنشتغل بستيت في الذاكرة بدل ما نقفل التطبيق.
    const [storageGrace, setStorageGrace] = useState(false);
    useEffect(() => {
        const t = window.setTimeout(() => setStorageGrace(true), 1500);
        return () => window.clearTimeout(t);
    }, []);
    const ready = saved.ready || storageGrace;
    const wait = () => {
        const msg = 'استنى لحظة لحد ما التخزين على جهازك يجهز، وبعدها جرّب تاني.';
        setStatus(msg);
        return msg;
    };

    const openPicker = (pos: Pos | 'all', target: 'xi' | 'bench' = 'xi') => {
        setSheet({ kind: 'picker', pos, target });
        setPosFilter(target === 'bench' ? 'all' : pos);
        setQuery('');
        setLimit(PAGE_STEP);
    };

    const add = (p: Player): string | null => {
        if (!ready) return wait();
        const target = sheet && sheet.kind === 'picker' ? sheet.target : 'xi';
        // تحذير قبل إضافة لاعب من «غيابات الجولة»: الدوسة الأولى تحذير والتانية تنفيذ.
        const abs = absenceMap.get(p.id);
        if (abs && pendingAdd !== p.id) {
            setPendingAdd(p.id);
            const msg = `${p.name} مش هيلعب الجولة ${arDigits(absenceRound)} (${ABSENCE_REASON_AR[abs.reason]} — ${abs.source}). دوس عليه تاني لو مصمم تضيفه.`;
            setStatus(msg);
            return msg;
        }
        setPendingAdd(null);
        if (inSquad(p.id)) {
            const msg = `${p.name} في فريقك بالفعل.`; setStatus(msg); return msg;
        }
        const teamInPos = [...picked, ...bench].filter((x) => x.pos === p.pos).length;
        if (teamInPos >= SQUAD_NEED[p.pos]) {
            const msg = `فريقك فيه ${arDigits(SQUAD_NEED[p.pos])} ${POS_LABEL[p.pos]} خلاص. شيل واحد من نفس المركز الأول.`; setStatus(msg); return msg;
        }
        if (picked.length + benchIds.length >= TEAM_SIZE) {
            const msg = `فريقك كامل بـ${arDigits(TEAM_SIZE)} لاعب. احذف واحد قبل ما تضيف غيره.`; setStatus(msg); return msg;
        }
        const xiRoom = picked.length < SQUAD_SIZE && countPos(p.pos) < need[p.pos];
        const benchRoom = benchIds.length < BENCH_SIZE;
        if (!xiRoom && !benchRoom) {
            const msg = `مفيش مكان في ${POS_LABEL[p.pos]}: الأساسي كامل والبدلاء ${arDigits(BENCH_SIZE)}. بدّله مع واحد بدل ما تضيف.`; setStatus(msg); return msg;
        }
        if (p.price > left + 0.001) {
            const msg = `مش كفاية: باقي عندك ${money(left)} مليون و${p.name} بـ${money(p.price)} مليون.`; setStatus(msg); return msg;
        }
        if (countClub(p.club) >= CLUB_LIMIT) {
            const msg = `مسموح ${CLUB_LIMIT} لاعبين من ${p.clubName} بس، وعندك ${CLUB_LIMIT} بالفعل.`; setStatus(msg); return msg;
        }
        const toBench = target === 'bench' ? benchRoom : !xiRoom;
        if (toBench) {
            setSquad({ ...squad, bench: [...benchIds, p.id] });
            setStatus(`ضفت ${p.name} من ${p.clubName} للبدلاء. باقي ${money(left - p.price)} مليون.`);
        } else {
            setSquad({ ...squad, ids: [...squad.ids, p.id] });
            setStatus(`ضفت ${p.name} من ${p.clubName}. باقي ${money(left - p.price)} مليون.`);
        }
        setSheet(null);
        return null;
    };

    const remove = (p: Player) => {
        if (!ready) return wait();
        const onBench = benchIds.indexOf(p.id) >= 0;
        setSquad({
            ...squad,
            ids: squad.ids.filter((id) => id !== p.id),
            bench: benchIds.filter((id) => id !== p.id),
            captain: squad.captain === p.id ? '' : squad.captain,
            vice: squad.vice === p.id ? '' : squad.vice,
        });
        setStatus(onBench ? `شلت ${p.name} من البدلاء.` : `شلت ${p.name} من الفريق.`);
    };

    // الشارة مفتوحة لأي لاعب في التشكيلة، أساسي أو بديل.
    const toggleCaptain = (p: Player) => {
        if (!ready) return wait();
        if (squad.captain === p.id) {
            setSquad({ ...squad, captain: '' });
            setStatus(`شلت شارة الكابتن من ${p.name}.`);
            return;
        }
        setSquad({ ...squad, captain: p.id, vice: squad.vice === p.id ? '' : squad.vice });
        // الكابتن على الدكة مابيلعبش، فـ×٢ بتروح للنائب — بنقولها بصراحة بدل وعد مش حقيقي.
        setStatus(benchIds.indexOf(p.id) >= 0
            ? `${p.name} بقى الكابتن. وهو على الدكة، ×٢ بتروح للنائب.`
            : `${p.name} بقى الكابتن، ونقاطه بتتضاعف.`);
    };

    const toggleVice = (p: Player) => {
        if (!ready) return wait();
        if (squad.vice === p.id) {
            setSquad({ ...squad, vice: '' });
            setStatus(`شلت ${p.name} من نائب الكابتن.`);
            return;
        }
        setSquad({ ...squad, vice: p.id, captain: squad.captain === p.id ? '' : squad.captain });
        setStatus(`${p.name} بقى نائب الكابتن.`);
    };

    const moveToXI = (p: Player) => {
        if (!ready) return wait();
        if (!roomInPos(p.pos)) {
            setStatus(`مفيش خانة فاضية في ${POS_LABEL[p.pos]} للأساسي. بدّله مع واحد من الأساسيين.`);
            return;
        }
        setSquad({ ...squad, ids: [...squad.ids, p.id], bench: benchIds.filter((id) => id !== p.id) });
        setSheet(null);
        setStatus(`${p.name} طلع للأساسي، وخانته في البدلاء فضيت.`);
    };

    const moveToBench = (p: Player) => {
        if (!ready) return wait();
        if (benchIds.length >= BENCH_SIZE) {
            setStatus(`البدلاء كاملين. بدّله مع واحد من البدلاء بدل ما تحرّكه.`);
            return;
        }
        setSquad({
            ...squad,
            ids: squad.ids.filter((id) => id !== p.id),
            bench: [...benchIds, p.id],
            // اللاعب لسه في التشكيلة، فالشارة تفضل معاه حتى لو بقى بديل.
            captain: squad.captain,
            vice: squad.vice,
        });
        setSheet(null);
        setStatus(`${p.name} نزل للبدلاء، وخانته في الأساسي فضيت.`);
    };

    const swap = (a: Player, b: Player) => {
        if (!ready) return wait();
        const aInXI = squad.ids.indexOf(a.id) >= 0;
        const bInXI = squad.ids.indexOf(b.id) >= 0;
        if (aInXI === bInXI) {
            const swapIn = (list: string[]) => list.map((id) => (id === a.id ? b.id : id === b.id ? a.id : id));
            setSquad({
                ...squad,
                ids: aInXI ? swapIn(squad.ids) : squad.ids,
                bench: aInXI ? benchIds : swapIn(benchIds),
            });
            setSheet(null);
            setStatus(`عملت تبديل بين ${a.name} و${b.name}. الميزانية زي ما هي.`);
            return;
        }
        // One is in the XI and one on the bench: swap their places, budget untouched.
        const benchPlayer = aInXI ? b : a;
        const xiPlayer = aInXI ? a : b;
        const nextXI = squad.ids.filter((id) => id !== xiPlayer.id).concat(benchPlayer.id);
        const counts: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        nextXI.forEach((id) => {
            const pl = byId.get(id);
            if (pl) counts[pl.pos] += 1;
        });
        if (counts[benchPlayer.pos] > need[benchPlayer.pos]) {
            setStatus(`مينفعش: ${POS_LABEL[benchPlayer.pos]} في الأساسي هيبقى أكتر من ${need[benchPlayer.pos]} في خطة \u2066${formation.id}\u2069.`);
            return;
        }
        setSquad({
            ...squad,
            ids: nextXI,
            bench: benchIds.filter((id) => id !== benchPlayer.id).concat(xiPlayer.id),
            captain: squad.captain,
            vice: squad.vice,
        });
        setSheet(null);
        setStatus(`${xiPlayer.name} نزل للبدلاء و${benchPlayer.name} طلع للأساسي. الميزانية زي ما هي.`);
    };

    // الخطة قرار بداية موسم: أول اختيار بيثبّتها، وبعد كده مفيش تغيير.
    const changeFormation = (id: string) => {
        if (!ready) return wait();
        if (squad.planLocked) {
            setSheet(null);
            setStatus(`خطتك \u2066${formation.id}\u2069 مثبتة طول الموسم، ومش بتتغير بعد بداية اللعب.`);
            return;
        }
        const next = FORMATIONS.find((f) => f.id === id) || FORMATIONS[0];
        const team = [...picked, ...bench];
        if (team.length === 0) {
            setSquad({ ...squad, formation: next.id, planLocked: true });
            setSheet(null);
            setStatus(`خطتك اتثبتت على ${next.id} طول الموسم. ابنِ فريقك على الخطة دي.`);
            return;
        }
        const counts: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        team.forEach((p) => { counts[p.pos] += 1; });
        const short = POS_ORDER.find((pos) => counts[pos] < next.need[pos]);
        if (short) {
            setStatus(`خطة ${next.id} محتاجة ${arDigits(next.need[short])} ${POS_LABEL[short]}، وفريقك فيه ${arDigits(counts[short])} بس. ضيف ${arDigits(next.need[short] - counts[short])} في ${POS_LABEL[short]} الأول وبعدها ثبّت الخطة.`);
            return;
        }
        // نفس الـ١٥ بيتوزعوا من جديد على الخطة: الأساسي الأول في كل مركز والباقي دكة.
        const taken: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
        const nextXI: string[] = [];
        const nextBench: string[] = [];
        team.forEach((p) => {
            if (taken[p.pos] < next.need[p.pos] && nextXI.length < SQUAD_SIZE) {
                taken[p.pos] += 1;
                nextXI.push(p.id);
            } else if (nextBench.length < BENCH_SIZE) {
                nextBench.push(p.id);
            }
        });
        setSquad({
            ...squad,
            ids: nextXI,
            bench: nextBench,
            formation: next.id,
            planLocked: true,
            captain: squad.captain,
            vice: squad.vice,
        });
        setSheet(null);
        setStatus(`خطتك اتثبتت على ${next.id} طول الموسم. تغيير اللاعبين بعد كده انتقالات عادي.`);
    };

    const reset = () => {
        if (!ready) return wait();
        if (!confirmReset) {
            setConfirmReset(true);
            setStatus('اضغط "متأكد؟ امسح الفريق" تاني لو عايز تمسح الفريق كله وتبدأ من الأول.');
            return;
        }
        setSquad(EMPTY_SQUAD);
        setConfirmReset(false);
        setSheet(null);
        setStatus('الفريق اتمسح. ابدأ من الأول.');
    };

    const save = () => {
        if (!ready) return wait();
        if (picked.length < SQUAD_SIZE || benchIds.length < BENCH_SIZE) {
            setStatus(`لسه ناقصك ${SQUAD_SIZE - picked.length + BENCH_SIZE - benchIds.length} لاعب في الفريق (${arDigits(SQUAD_SIZE)} أساسي + ${arDigits(BENCH_SIZE)} بدلاء). كمّل الفريق وبعدها احفظ.`);
            return;
        }
        if (squad.captain === '') {
            setStatus('عيّن كابتن قبل الحفظ.');
            return;
        }
        if (squad.vice === '') {
            setStatus('عيّن نائب كابتن قبل الحفظ.');
            return;
        }
        setStatus('الفريق اتحفظ على جهازك، وهتلاقيه زي ما هو لما ترجع تفتح الصفحة.');
    };

    const fixSquad = () => {
        if (!ready) return wait();
        if (!gwNow) return;
        if (picked.length < SQUAD_SIZE || benchIds.length < BENCH_SIZE) {
            setStatus(`لسه ناقصك ${SQUAD_SIZE - picked.length + BENCH_SIZE - benchIds.length} لاعب في الفريق (${arDigits(SQUAD_SIZE)} أساسي + ${arDigits(BENCH_SIZE)} بدلاء). كمّل الفريق وبعدها ثبّت.`);
            return;
        }
        const target = gwEdit || gwNow;
        if (!target) return;
        setSquad((prev) => ({
            ...prev,
            fixed: applyFix(prev.fixed, target.round, {
                ids: picked.map((x) => x.id),
                captain: prev.captain,
                vice: prev.vice,
                bench: prev.bench || [],
            }, new Date().toISOString()),
        }));
        setStatus(`تشكيلة الجولة ${target.round} اتثبتت ومحفوظة لوحدها.`);
    };

    const selectedPlayer = sheet && sheet.kind === 'player' ? byId.get(sheet.id) : undefined;
    const onBenchSel = selectedPlayer ? benchIds.indexOf(selectedPlayer.id) >= 0 : false;

    const openMatch = sheet && sheet.kind === 'predict'
        ? [...doneMatches, ...MATCHES].find((m) => m.id === sheet.id)
        : undefined;

    const predictSheet = openMatch
        ? <PredictSheet f={openMatch} now={now}
            pick={picks[openMatch.id] || EMPTY_PICK}
            saved={Boolean(savedPicks[openMatch.id])}
            grade={grades[openMatch.id]}
            sheetRef={predictRef}
            onClose={() => setSheet(null)}
            onChange={(next) => setPicks((prev) => ({ ...prev, [openMatch.id]: next }))}
            onSave={() => {
                // وقت الحفظ الحقيقي هو اللي بيتبعت للسيرفر — مش وقت الرفع.
                const at = Date.now();
                setSavedPicks((prev) => ({ ...prev, [openMatch.id]: at }));
                void syncPicks(picksRef.current, { ...savedPicks, [openMatch.id]: at }, FIXTURES, pushRefOf);
            }} />
        : null;

    // ---- الجولة: القفل ساعة قبل أول ماتش، ونسخة مثبتة لكل جولة لوحدها.
    const gwNow = currentGameweek(GAMEWEEKS, now);
    const gwNowState = gwNow ? gwState(gwNow, now) : 'open';
    const gwEdit = editingGameweek(GAMEWEEKS, now);
    const fixedNow = gwNow ? squad.fixed && squad.fixed[String(gwNow.round)] : undefined;
    const fixedEdit = gwEdit ? squad.fixed && squad.fixed[String(gwEdit.round)] : undefined;
    const transfersThisRound = gwEdit ? transfersForRound(squad.fixed, gwEdit.round, squad.ids) : 0;
    const freeLeft = Math.max(0, FREE_TRANSFERS_PER_ROUND - transfersThisRound);
    const canFix = Boolean(gwEdit) && gwEdit !== undefined && gwState(gwEdit, now) === 'open' && picked.length >= SQUAD_SIZE && squad.captain !== '';

    // ---- غيابات الجولة: إصابات مؤكدة بمصدر من ملف التحديث + إيقافات من كروت الجولة اللي فاتت.
    // الجولة اللي بنعرض غياباتها: لو ملف الغيابات لجولة لسه قريبة (الجولة الحالية أو اللي قبلها)
    // بنعرض جولة الملف — لأن الملف هو أحدث داتا عندنا، والجولة اللي بدأت امبارح لسه ماتشاتها شغالة.
    const absenceRound = (() => {
        const cur = gwEdit ? gwEdit.round : gwNow ? gwNow.round : 0;
        const fileRound = ABSENCES_FILE_ROUND;
        return fileRound > 0 && cur > 0 && fileRound <= cur && cur - fileRound <= 1 ? fileRound : cur;
    })();
    // ملف الغيابات بيربط اللاعب بالـpid أو بالمعرّف، والاتنين موجودين في بيانات اللاعيبة.
    const playerKey = useMemo(() => {
        const m = new Map<string, string>();
        PLAYERS.forEach((p) => { m.set(String(p.id), p.id); if (p.pid) m.set(String(p.pid), p.id); });
        return m;
    }, []);
    const absences = useMemo(
        () => buildAbsences(absenceRound, absenceRound - 1, (pid) => playerKey.get(String(pid))),
        [absenceRound, playerKey],
    );
    const absenceMap = useMemo(() => absenceIndex(absences), [absences]);
    const roundStrip = gwNow
        ? <div className="fz-gw">
            <div className="fz-gw-head">
                <span className="fz-gw-title">{`الجولة ${gwNow.round}`}</span>
                <span className={`fz-gw-state is-${gwNowState}`}>{GW_STATE_LABEL[gwNowState]}</span>
            </div>
            <p className="fz-gw-line">
                {gwNowState === 'open'
                    ? `القفل ${arDay(lockAt(gwNow))} الساعة ${arClock(lockAt(gwNow))} — ساعة قبل أول ماتش.`
                    : gwNowState === 'locked'
                        ? `القفل كان ${arDay(lockAt(gwNow))} الساعة ${arClock(lockAt(gwNow))}. أي تغيير دلوقتي بيتحسب للجولة ${gwEdit ? gwEdit.round : gwNow.round}.`
                        : gwNowState === 'live'
                            ? `الجولة جارية — ${gwNow.done}/${gwNow.total} ماتش. أي تغيير بيتحسب للجولة ${gwEdit ? gwEdit.round : gwNow.round}.`
                            : `الجولة خلصت — ${gwNow.done}/${gwNow.total} ماتش. تعدّل للجولة ${gwEdit ? gwEdit.round : gwNow.round}.`}
            </p>
            <p className="fz-gw-line">
                {fixedNow
                    ? `تشكيلة الجولة ${gwNow.round} مثبتة ومحفوظة — مش بتتغيّر بعد القفل.`
                    : 'مفيش تشكيلة مثبتة للجولة دي.'}
            </p>
            <p className="fz-gw-line">
                {`انتقالات الجولة ${gwEdit ? gwEdit.round : gwNow.round}: ${transfersThisRound} — مجاني ${freeLeft} من ${FREE_TRANSFERS_PER_ROUND}.`}
                {transfersThisRound > FREE_TRANSFERS_PER_ROUND
                    ? ' الزيادة عليها خصم نقاط — المقدار مش منشور في القواعد فمش محسوب هنا.'
                    : ''}
            </p>
            {canFix
                ? <button type="button" className="fz-gw-fix" onClick={fixSquad}>
                    {fixedEdit ? `تحديث تشكيلة الجولة ${gwEdit.round}` : `ثبّت التشكيلة للجولة ${gwEdit.round}`}
                </button>
                : null}
        </div>
        : null;

    const statusEl = status ? <p className="fz-status" role="status">{status}</p> : null;

    const pickerSheet = sheet && sheet.kind === 'picker'
        ? <PickerSheet
            pos={sheet.pos}
            target={sheet.target}
            players={pickable}
            inSquad={(id) => squad.ids.indexOf(id) >= 0 || (Array.isArray(squad.bench) && squad.bench.indexOf(id) >= 0)}
            onAdd={(pl) => add(pl)}
            onScout={(pl) => { setScoutSeed(pl); setSheet(null); goTab('scout'); }}
            onClose={() => setSheet(null)}
            onPosChange={(v) => { setPosFilter(v); setLimit(PAGE_STEP); }}
            query={query}
            onQuery={(q) => { setQuery(q); setLimit(PAGE_STEP); }}
            limit={limit}
            onMore={() => setLimit(limit + PAGE_STEP)}
            points={pickerPoints}
            pointsRound={pickerRound}
            outOf={(id) => { const a = absenceMap.get(id); return a ? ABSENCE_REASON_AR[a.reason] : undefined; }}
        />
        : null;

    const menuSheet = sheet && sheet.kind === 'player' && selectedPlayer
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">{selectedPlayer.name}</span>
                <button type="button" className="fz-x" onClick={() => setSheet(null)} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-menu-meta">
                {selectedPlayer.clubName} · {POS_LABEL[selectedPlayer.pos]} · {millions(selectedPlayer.price)} · {onBenchSel ? 'بدلاء' : 'أساسي'}
            </p>
            {absenceMap.get(selectedPlayer.id)
                ? (() => {
                    const a = absenceMap.get(selectedPlayer.id)!;
                    return <div className="fz-abs-warn" role="status">
                        <span className="fz-abs-warn-t">{`مش هيلعب الجولة ${arDigits(absenceRound)} — ${ABSENCE_REASON_AR[a.reason]}`}</span>
                        <span className="fz-abs-warn-s">
                            {`${a.note ? `${a.note} · ` : ''}المصدر: ${a.source}${a.date ? ` · ${a.date}` : ''}`}
                        </span>
                    </div>;
                })()
                : null}
            <div className="fz-menu-actions">
                <button type="button" className="fz-menu-btn" aria-pressed={squad.captain === selectedPlayer.id}
                    onClick={() => toggleCaptain(selectedPlayer)}>
                    {squad.captain === selectedPlayer.id ? 'شيل الكابتن' : 'تعيين كابتن'}
                </button>
                <button type="button" className="fz-menu-btn" aria-pressed={squad.vice === selectedPlayer.id}
                    onClick={() => toggleVice(selectedPlayer)}>
                    {squad.vice === selectedPlayer.id ? 'شيل نائب الكابتن' : 'تعيين نائب كابتن'}
                </button>
                <button type="button" className="fz-menu-btn fz-menu-btn-danger" onClick={() => {
                    remove(selectedPlayer);
                    setSheet(null);
                }}>إزالته من التشكيلة</button>
            </div>
            {onBenchSel ? <p className="fz-menu-hint">الشارة مفتوحة للكل. لو الكابتن على الدكة، ×٢ بتروح للنائب.</p> : null}
            {statusEl}
        </div>
        : null;

    const swapSheet = sheet && sheet.kind === 'swap' ? (() => {
        const p = byId.get(sheet.id);
        if (!p) return null;
        const onBench = benchIds.indexOf(p.id) >= 0;
        const samePosXI = picked.filter((x) => x.id !== p.id && x.pos === p.pos);
        const optionRow = (x: Player, note: string, onClick: () => void) => {
            const c = CLUB_COLOR[x.club] || '#585254';
            const edge = lum(c) < 0.08 ? 'rgba(255,255,255,0.45)' : rgba(c, 0.55);
            return <button type="button" className="fz-swap-opt" key={x.id} onClick={onClick}>
                <span className="fz-club-bar" aria-hidden="true" style={{ background: c, boxShadow: `inset 0 0 0 1px ${edge}` }} />
                <span className="fz-swap-name">{x.name}</span>
                <span className="fz-swap-note">{note}</span>
            </button>;
        };
        return <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">{`بدّل ${shortName(p.name)}`}</span>
                <button type="button" className="fz-x" onClick={() => setSheet(null)} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-menu-meta">{`${p.clubName} · ${POS_LABEL[p.pos]} · ${millions(p.price)} · ${onBench ? 'بدلاء' : 'أساسي'}`}</p>
            {onBench && roomInPos(p.pos)
                ? <button type="button" className="fz-swap-move" onClick={() => moveToXI(p)}>
                    <span className="fz-swap-name">حرّكه للأساسي</span>
                    <span className="fz-swap-note">{`فيه خانة فاضية في ${POS_LABEL[p.pos]}`}</span>
                </button>
                : null}
            {!onBench && benchIds.length < BENCH_SIZE
                ? <button type="button" className="fz-swap-move" onClick={() => moveToBench(p)}>
                    <span className="fz-swap-name">حرّكه للبدلاء</span>
                    <span className="fz-swap-note">فيه خانة فاضية في البدلاء</span>
                </button>
                : null}
            {!onBench && bench.length > 0
                ? <>
                    <p className="fz-swap-label">بدّله مع بديل</p>
                    {bench.map((x) => optionRow(x, `${x.clubName} · ${POS_LABEL[x.pos]} · ${millions(x.price)}`, () => swap(p, x)))}
                </>
                : null}
            {!onBench && bench.length === 0
                ? <p className="fz-swap-label">البدلاء فاضيين، فمفيش حد تبدله معاه.</p>
                : null}
            {samePosXI.length > 0
                ? <>
                    <p className="fz-swap-label">{`بدّله مع أساسي في نفس المركز (${POS_LABEL[p.pos]})`}</p>
                    {samePosXI.map((x) => optionRow(x, `${x.clubName} · ${millions(x.price)}`, () => swap(p, x)))}
                </>
                : null}
            <button type="button" className="fz-swap-market"
                onClick={() => {
                    remove(p);
                    openPicker(onBench ? 'all' : p.pos, onBench ? 'bench' : 'xi');
                }}>
                هات لاعب جديد مكانه
            </button>
            {statusEl}
        </div>;
    })() : null;

    const planCounts: Record<Pos, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
    [...picked, ...bench].forEach((p) => { planCounts[p.pos] += 1; });
    const teamSize = picked.length + bench.length;
    // فريق فاضي: كل الخطط متاحة، مفيش داعي لتحذير نقص لاعبين قبل ما يبدأ.
    const teamShort = (f: Formation) => teamSize === 0 ? undefined : POS_ORDER.find((pos) => planCounts[pos] < f.need[pos]);
    const formationSheet = sheet && sheet.kind === 'formation'
        ? <div className="fz-sheet">
            <div className="fz-sheet-head">
                <span className="fz-sheet-title">خطتك للموسم</span>
                <button type="button" className="fz-x" onClick={() => setSheet(null)} aria-label="إغلاق">✕</button>
            </div>
            <p className="fz-plan-note">
                الخطة بتتحدد <b>مرة واحدة في بداية الموسم</b> وبتمشي عليك طول الموسم — ملهاش علاقة بالانتقالات. الانتقالات هي تغيير اللاعبين جوه نفس الفريق (١١ أساسي + ٤ بدلاء).
            </p>
            <div className="fz-form">
                {FORMATIONS.map((f) => {
                    const over = teamShort(f);
                    return <button type="button" key={f.id} className="fz-form-opt"
                        aria-pressed={formation.id === f.id} disabled={Boolean(over)}
                        onClick={() => changeFormation(f.id)}>
                        <span className="fz-form-name" dir="ltr">{f.id}</span>
                        <span className="fz-form-meta">{`${arDigits(f.need.GK)} حارس · ${arDigits(f.need.DF)} دفاع · ${arDigits(f.need.MF)} وسط · ${arDigits(f.need.FW)} هجوم · والباقي دكة`}</span>
                        {over ? <span className="fz-form-warn">{`فريقك فيه ${arDigits(planCounts[over])} ${POS_LABEL[over]} — محتاج ${arDigits(f.need[over])}`}</span> : null}
                    </button>;
                })}
            </div>
            <p className="fz-plan-note fz-plan-warn">بعد ما تثبّت الخطة مش هتقدر تغيّرها لحد آخر الموسم.</p>
            {statusEl}
        </div>
        : null;

    const sheetEl = pickerSheet || menuSheet || swapSheet || formationSheet;

    const pickLeague = league === '' || leagueOpen;
    const needSignIn = !account && authReady();

    // ---- شاشة «المزيد»: نفس ترتيب تطبيق الدوري المصري (فيديو ٣١/١٢) ----
    const moreName = (account && account.name) || (profile && profile.name) || 'حساب الجهاز';
    const moreSub = account
        ? (account.email || 'حساب مسجّل على الجهاز ده')
        : profile && profile.name ? 'البيانات على الموبايل ده' : 'مفيش حساب — البيانات على الموبايل ده';
    const morePhoto = (account && account.photo) || (profile && profile.photo) || '';

    const saveProfileNow = (next: Profile) => {
        saveProfile(next);
        setProfile(next);
        setStatus('اتحفظ. الاسم والصورة على الجهاز ده.');
        setMoreView(null);
    };
    const signOutNow = () => {
        signOutLocal();
        setAccount(null);
        closeSession();
        setStatus('اتسجل الخروج من الجهاز ده.');
        setMoreView(null);
    };
    const forgetPin = () => {
        clearDoor();
        setStatus('الرقم السري اتشال من الجهاز.');
        setMoreView(null);
    };
    const deleteAccountNow = () => {
        try {
            const keys: string[] = [];
            for (let i = 0; i < window.localStorage.length; i += 1) {
                const k = window.localStorage.key(i);
                if (k && k.indexOf('fantasy-arab.') === 0) keys.push(k);
            }
            keys.forEach((k) => window.localStorage.removeItem(k));
        } catch (e) { /* التخزين مقفول */ }
        try { window.sessionStorage.clear(); } catch (e) { /* مقفول */ }
        setAccount(null);
        setProfile(null);
        saveProfile(null);
        setStatus('الحساب اتمسح من الجهاز.');
        setMoreView(null);
        try { window.location.reload(); } catch (e) { /* مش مهم */ }
    };
    // سويتش «الصوت»: نفس زرار «الصوت شغال» اللي كان عايم في الشاشات، بقى في «المزيد» بس.
    const toggleSound = () => {
        unlockAudio();
        if (alertsSound) stopLeagueIntro();
        setAlertsSound(!alertsSound);
    };
    // سويتش «التنبيهات»: نفس إشعارات السيرفر اللي في الكارت تحت، بس بمفتاح واحد.
    const toggleAlerts = () => {
        if (!pushSupported()) { setPushMsg('المتصفح ده مش بيدعم إشعارات النظام.'); return; }
        if (needsInstallFirst()) { setPushMsg('على الآيفون: ضيف التطبيق للشاشة الرئيسية الأول، وبعدها شغّل الإشعارات.'); return; }
        if (pushState === 'on') {
            void disablePush().then(() => { setPushState('off'); setPushMsg('الإشعارات اتقفلت.'); });
            return;
        }
        void enablePush(PUSH_CLUBS).then((st) => {
            setPushState(st);
            setPushMsg(st === 'error' ? 'الإشعارات مش جاهزة لسه.'
                : st === 'denied' ? 'الإذن مرفوض من المتصفح.'
                    : st === 'off' ? 'محتاج توافق على الإشعارات عشان تشتغل.' : 'الإشعارات شغالة.');
        });
    };

    const moreRows: MoreRowDef[] = [
        { id: 'edit', label: 'تعديل', icon: ICO.edit, onClick: () => openMore('edit') },
        { id: 'password', label: 'تغيير كلمة المرور', icon: ICO.key, onClick: () => openMore('password') },
        { id: 'alerts', label: 'التنبيهات', icon: ICO.bell, toggle: true, on: pushState === 'on', onClick: toggleAlerts },
        { id: 'sound', label: 'الصوت', icon: ICO.sound, toggle: true, on: alertsSound, onClick: toggleSound },
        // سجل التنبيهات: كان بيتفتح من الزرار العايم، وبقى من هنا عشان مايتفقدش.
        { id: 'alertslog', label: 'سجل التنبيهات', icon: ICO.news, onClick: () => setAlertsOpen(true) },
        { id: 'league', label: 'تغيير البطولة', icon: ICO.league, onClick: () => setLeagueOpen(true) },
        { id: 'prizes', label: 'الجوائز', icon: ICO.trophy, onClick: () => openMore('prizes') },
        { id: 'fixtures', label: 'مواعيد المباريات', icon: ICO.calendar, onClick: () => openMore('fixtures') },
        { id: 'standings', label: 'المتصدرون', icon: ICO.podium, onClick: () => { setMoreView(null); goTab('table'); } },
        { id: 'top', label: 'اللاعبون الأعلى نقاطًا', icon: ICO.star, onClick: () => openMore('top') },
        { id: 'news', label: 'آخر الأخبار', icon: ICO.news, onClick: () => openMore('news') },
        { id: 'videos', label: 'آخر الفيديوهات', icon: ICO.video, onClick: () => openMore('videos') },
        { id: 'how', label: 'شرح توصيحي', icon: ICO.compass, onClick: () => openMore('how') },
        { id: 'terms', label: 'الشروط والجوائز', icon: ICO.doc, onClick: () => openMore('terms') },
        { id: 'feedback', label: 'الشكاوى والمقترحات', icon: ICO.chat, onClick: () => openMore('feedback') },
        { id: 'rate', label: 'قيم التطبيق', icon: ICO.thumb, onClick: () => openMore('rate') },
        { id: 'logout', label: 'تسجيل خروج', icon: ICO.out, onClick: () => openMore('logout') },
        { id: 'delete', label: 'حذف الحساب', icon: ICO.trash, danger: true, onClick: () => openMore('delete') },
    ];

    const backToMore = () => setMoreView(null);
    const moreSubScreen = moreView === 'edit'
        ? <EditProfileScreen profile={profile} fallbackName={moreName} onSave={saveProfileNow} onBack={backToMore} />
        : moreView === 'password'
            ? <ChangePinScreen onDone={(msg) => { setStatus(msg); setMoreView(null); }} onBack={backToMore} />
            : moreView === 'prizes' ? <PrizesScreen onBack={backToMore} />
                : moreView === 'fixtures' ? <FixturesScreen onBack={backToMore} />
                    : moreView === 'top' ? <TopPointsScreen players={PLAYERS} positions={posById} onBack={backToMore} />
                        : moreView === 'news' ? <NewsScreen onBack={backToMore} onAbsences={() => { setMoreView(null); goTab('absences'); }} />
                            : moreView === 'videos' ? <VideosScreen onBack={backToMore} />
                                : moreView === 'how' ? <HowPredictScreen onBack={backToMore} />
                                    : moreView === 'terms' ? <TermsScreen onBack={backToMore} />
                                        : moreView === 'feedback' ? <FeedbackScreen onBack={backToMore} />
                                            : moreView === 'rate' ? <RateScreen onBack={backToMore} />
                                                : moreView === 'logout' ? <LogoutScreen account={account} doorOn={Boolean(loadDoor())}
                                                    onSignOut={signOutNow} onForgetPin={forgetPin} onBack={backToMore} />
                                                    : moreView === 'delete' ? <DeleteAccountScreen onDelete={deleteAccountNow} onBack={backToMore} />
                                                        : null;

    const moreScreen = moreView !== null ? moreSubScreen : <div className="fz-screen fz-mm">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">المزيد</span>
            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id="more" /></span>
        </div>
        <MoreHead name={moreName} sub={moreSub} photo={morePhoto}
            hasName={Boolean((account && account.name) || (profile && profile.name))}
            onEdit={() => openMore('edit')} onPassword={() => openMore('password')} />
        <MoreList rows={moreRows} />
                        <button type="button" className="fz-more-league" onClick={() => setLeagueOpen(true)}>
                            <span className="fz-more-league-name">{`البطولة: ${(LEAGUES.find((l) => l.id === league) || LEAGUES[0]).name}`}</span>
                            <span className="fz-more-league-act">تغيير البطولة</span>
                        </button>
                        {notificationsSupported()
                            ? <div className="fz-notifcard">
                                <div className="fz-notifcard-head">
                                    <span className="fz-notifcard-title">إشعارات الماتشات</span>
                                    <span className={notifPerm === 'granted' ? 'fz-notifcard-state is-on' : 'fz-notifcard-state'}>
                                        {notifPerm === 'granted' ? 'شغالة' : notifPerm === 'denied' ? 'مقفولة من المتصفح' : 'مقفولة'}
                                    </span>
                                </div>
                                <p className="fz-notifcard-sub">النتايج لحظة بلحظة وتوقعاتك تطلع في شريط إشعارات الموبايل، حتى لو التطبيق في الخلفية.</p>
                                {notifPerm === 'granted'
                                    ? <button type="button" className="fz-notifcard-btn" onClick={() => {
                                        void notifyMatchAlert({
                                            id: `test-${Date.now()}`, kind: 'goal', label: 'هدف',
                                            teams: 'سيراميكا كليوباترا × الأهلي', score: '١ × ٢',
                                            line: 'د ٦٧ · إمام عاشور', at: Date.now(),
                                        });
                                    }}>جرّب إشعار دلوقتي</button>
                                    : <button type="button" className="fz-notifcard-btn" onClick={async () => {
                                        const res = await askNotificationPermission();
                                        setNotifPerm(res);
                                    }}>شغّل الإشعارات</button>}
                                {notifPerm === 'denied'
                                    ? <p className="fz-notifcard-note">الإذن مرفوض من إعدادات المتصفح. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات.</p>
                                    : null}
                            </div>
                            : null}
                        <div className="fz-notifcard">
                            <div className="fz-notifcard-head">
                                <span className="fz-notifcard-title">إشعارات من السيرفر (والتطبيق مقفول)</span>
                                <span className={pushState === 'on' ? 'fz-notifcard-state is-on' : 'fz-notifcard-state'}>
                                    {pushState === 'on' ? 'شغالة'
                                        : pushState === 'denied' ? 'مقفولة من المتصفح'
                                            : pushState === 'unsupported' ? 'مش مدعومة'
                                                : pushState === 'error' ? 'مش جاهزة لسه' : 'مقفولة'}
                                </span>
                            </div>
                            <p className="fz-notifcard-sub">{pushState === 'on'
                                ? 'الإشعارات بتوصلك من السيرفر: بداية كل ماتش، كل جون، النتيجة النهائية، وملخص توقعاتك آخر اليوم — حتى لو التطبيق مقفول.'
                                : 'ضربة البداية، كل جون، النتيجة النهائية، وملخص توقعاتك آخر اليوم — بتوصل من السيرفر حتى لو التطبيق مقفول.'}</p>
                            {needsInstallFirst()
                                ? <p className="fz-notifcard-note">على الآيفون: ضيف التطبيق للشاشة الرئيسية من Safari الأول، وبعدها شغّل الإشعارات.</p>
                                : !pushSupported()
                                    ? <p className="fz-notifcard-note">المتصفح ده مش بيدعم إشعارات النظام.</p>
                                    : pushState === 'on'
                                        ? <>
                                            <button type="button" className="fz-notifcard-btn" onClick={() => {
                                                void sendTestPush().then((ok) => setPushMsg(ok
                                                    ? 'بعتنالك إشعار تجريبي — بص على شريط الموبايل.'
                                                    : 'الإشعارات مش جاهزة لسه. جرّب تاني بعد شوية.'));
                                            }}>جرّب إشعار</button>
                                            <button type="button" className="fz-notifcard-btn" onClick={() => {
                                                void disablePush().then(() => { setPushState('off'); setPushMsg('الإشعارات اتقفلت.'); });
                                            }}>اقفل الإشعارات</button>
                                        </>
                                        : <button type="button" className="fz-notifcard-btn" onClick={() => {
                                            // لازم الطلب من نفس الدوسة: مفيش await قبل enablePush.
                                            void enablePush(PUSH_CLUBS).then((s) => {
                                                setPushState(s);
                                                setPushMsg(s === 'error' ? 'الإشعارات مش جاهزة لسه.'
                                                    : s === 'denied' ? 'الإذن مرفوض من المتصفح.'
                                                        : s === 'off' ? 'محتاج توافق على الإشعارات عشان تشتغل.' : '');
                                            });
                                        }}>شغّل الإشعارات</button>}
                            {pushState === 'denied'
                                ? <p className="fz-notifcard-note">الإذن مرفوض من إعدادات المتصفح. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات.</p>
                                : null}
                            {pushMsg ? <p className="fz-notifcard-note">{pushMsg}</p> : null}
                        </div>
    </div>;


    // تبديل بديل بأساسي في نفس المركز (نقاطي مرآة انتقالات، فالتغيير بيظهر في الشاشتين).
    const swapBenchWithStarter = (starterId: string, benchId: string) => {
        setSquad((prev) => {
            const benchList = prev.bench || [];
            if (prev.ids.indexOf(starterId) < 0 || benchList.indexOf(benchId) < 0) return prev;
            return {
                ...prev,
                ids: prev.ids.map((id) => (id === starterId ? benchId : id)),
                bench: benchList.map((id) => (id === benchId ? starterId : id)),
            };
        });
        setStatus('تم التبديل — البديل دخل مكان الأساسي في نفس المركز.');
    };

    // حفظ التشكيلة: نسخة صريحة بتتخزن على الجهاز بالتاريخ، عشان يبقى فيه سجل إنه حفظ.
    const saveTeam = () => {
        const at = new Date();
        try {
            localStorage.setItem('fantasy-arab.teamsaved.v1', JSON.stringify({
                at: at.toISOString(), ids: squad.ids, captain: squad.captain, vice: squad.vice,
                formation: squad.formation, bench: benchIds,
            }));
        } catch (e) { /* التخزين مقفول في المتصفح */ }
        return `اتحفظت التشكيلة · ${arClock(at.getTime())}`;
    };

    // تحميل مسبق هادي بعد ما الصفحة تخلص: التابات التانية تبقى جاهزة قبل ما يدوس عليها.
    useEffect(() => {
        const idle = (cb: () => void) => {
            const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
            return ric ? ric(cb, { timeout: 4000 }) : window.setTimeout(cb, 2500);
        };
        idle(() => { import('./Scout'); import('./Creative'); import('./Stats'); import('./Leagues'); import('./Coaches'); });
    }, []);

    return <div className="fz-app" dir="rtl" lang="ar" ref={appRef}>
        <PullRefresh />
        {pickLeague
            ? <LeaguePicker current={league}
                onBrandHold={() => setDoorManual(true)}
                onClose={league !== '' ? () => { setLeagueOpen(false); setStatus(''); } : undefined}
                onPick={(id) => {
                    setLeague(id);
                    setLeagueOpen(false);
                    setStatus('');
                    // مقدمة الدوري بتشتغل عند فتحه/التبديل عليه — مش مع كل تنقل بين التابات.
                    preloadLeagueIntro(id);
                    playLeagueIntro(id, soundOnRef.current);
                }}
                onSoon={(name) => setStatus(`${name} لسه مش جاهزة — بنجهز دوريها، وهتلاقيها هنا أول ما تخلص.`)} />
            : null}
        {/* شاشة الدخول: بتظهر لوحدها أول ما يتركّب مزوّد (Firebase). دلوقتي مفيش مزوّد فمش بتظهر. */}
        {needSignIn ? <div className="fz-auth-stepup"><SignInScreen onSignedIn={setAccount} /></div> : null}
        {/* كارت الباب فوق شاشة البطولة — زي الشكل اللي اتوافق عليه بالحرف */}
        {(doorLocked || doorManual) && !needSignIn
            ? <DoorCard account={account} allowEscape
                onUnlock={() => { openSession(); setDoorLocked(false); setDoorManual(false); }}
                onClose={() => { openSession(); setDoorLocked(false); setDoorManual(false); }} />
            : null}
        <audio ref={musicRef} preload="auto" data-fz-music="1" className="fz-music" aria-hidden="true" />
        <div className="fz-shell" style={pickLeague ? { display: 'none' } : undefined}>
            <Suspense key={adminVersion} fallback={<div className="fz-screen fz-loading" style={{ minHeight: '60vh' }}>
                <span className="fz-loading-dot" aria-hidden="true" />
                <span>بنحمّل الشاشة…</span>
            </div>}>
            {tab === 'team'
                ? <>
                    <div className="fz-hero">
                        <div className="fz-strip" role="group" aria-label="حالة الفريق">
                            <div className="fz-count">
                                <span className="fz-count-value">{`${transfersThisRound}/${FREE_TRANSFERS_PER_ROUND}`}</span>
                                <span className="fz-count-label">انتقالات مجانية</span>
                            </div>
                            <div className="fz-count">
                                <span className="fz-count-value">0</span>
                                <span className="fz-count-label">نقاط مخصومة</span>
                            </div>
                            <div className="fz-count fz-count-money">
                                <span className="fz-count-value">{millions(left)}</span>
                                <span className="fz-count-label">رصيد متاح</span>
                            </div>
                        </div>
                        <div className="fz-round" role="group" aria-label="الجولة">
                            <button type="button" className="fz-round-btn" aria-pressed={round === 'current'}
                                onClick={() => { setRound('current'); setSheet(null); }}>الجولة الحالية</button>
                            <button type="button" className="fz-round-btn" aria-pressed={round === 'past'}
                                onClick={() => { setRound('past'); setSheet(null); }}>الجولة الماضية</button>
                        </div>
                        <p className="fz-round-title">{round === 'current' ? (gwNow ? `الجولة ${gwNow.round}` : 'الجولة الحالية') : 'الجولة الماضية'}</p>
                        {round === 'current'
                            ? <p className="fz-deadline">الإنتقالات مفتوحة، ولسه مفيش موعد لإغلاقها</p>
                            : null}
                        {round === 'current'
                            ? <div className="fz-pill-row">
                                {picked.length === 0
                                    ? <button type="button" className="fz-pill" onClick={() => openPicker('all')}>
                                        <Dots />
                                        <span>إضغط على المركز لإختيار اللاعب</span>
                                    </button>
                                    : null}
                                {squad.planLocked
                                    ? <button type="button" className="fz-pill fz-pill-fixed"
                                        onClick={() => setStatus(`خطتك ${formation.id} مثبتة طول الموسم — ${arDigits(formation.need.GK)} حارس · ${arDigits(formation.need.DF)} دفاع · ${arDigits(formation.need.MF)} وسط · ${arDigits(formation.need.FW)} هجوم، و${arDigits(BENCH_SIZE)} على الدكة. مش بتتغير مع الانتقالات.`)}>
                                        <Dots />
                                        <span>خطة <bdi>{formation.id}</bdi> · مثبتة للموسم</span>
                                    </button>
                                    : <button type="button" className="fz-pill fz-pill-cta"
                                        onClick={() => setSheet({ kind: 'formation' })}>
                                        <Dots />
                                        <span>{picked.length === 0 ? <>خطة <bdi>{formation.id}</bdi> · اختار خطتك</> : <>ثبّت خطتك · <bdi>{formation.id}</bdi></>}</span>
                                    </button>}
                            </div>
                            : null}
                    </div>

                    {round === 'current'
                        ? <>
                            <Pitch picked={[...picked, ...bench]} need={SQUAD_NEED} captain={squad.captain} vice={squad.vice}
                                pad={PAD_XV} variant="xv" showClub benchIds={benchIds}
                                onOpenPlayer={(id) => setSheet({ kind: 'player', id })}
                                onOpenSlot={(pos) => openPicker(pos)} />
                            {sheetEl}
                            {roundStrip}
                            <div className="fz-save-row">
                                <button type="button" className="fz-save" onClick={save}>حفظ</button>
                            </div>

                        </>
                        : <div className="fz-notready">
                            <p className="fz-notready-title">مفيش جولة ماضية لسه</p>
                            <p className="fz-notready-text">النسخة دي مش بتحسب جولات، فمفيش نتايج قديمة تتعرض.</p>
                        </div>}

                    <Matches now={now} picks={picks} savedPicks={savedPicks} grades={grades} done={doneMatches} scope={matchScope} onScope={setMatchScope}
                        storeMessage={picksSaved.ready && /not saved/i.test(picksSaved.message || '')
                            ? 'التوقعات مش بتتحفظ على الجهاز ده، وهتضيع لو قفلت الصفحة. افتح اللينك في المتصفح عادي عشان تتحفظ.'
                            : ''}
                        onOpen={(id) => setSheet({ kind: 'predict', id })} />
                    {predictSheet}

                    <div className="fz-notes">
                        <p>الميزانية 100 مليون للفريق كله، وبحد أقصى 3 لاعبين من النادي الواحد.</p>
                        <p>اللاعبون والجداول والنتايج من مصدر حقيقي بتاريخ {DATA_DATE_AR}، والسعر محسوب من أرقام كل لاعب الحقيقية.</p>
                        <p>أرقام القمصان من قوائم الأرقام المنشورة لكل نادٍ في موسم 2026/2027، واللاعب اللي مفيش له رقم منشور بيتحط شعار ناديه على قميصه بدل الرقم.</p>
                        <DataStamp />
                        <p>{PRICE_SYNC_AR}</p>
                        <button type="button" className="fz-reset" onClick={reset}>
                            {confirmReset ? 'متأكد؟ امسح الفريق' : 'امسح الفريق وابدأ من الأول'}
                        </button>
                    </div>
                </>
                : tab === 'absences' ? <AbsencesScreen round={absenceRound} list={absences} byId={byId} />
                : tab === 'stats' ? <StatsScreen />
                : tab === 'scout' ? <ScoutScreen noms={noms} setNoms={setNoms}
                    myClub={myClub} setMyClub={setMyClub}
                    lineup={scoutLineup} setLineup={setScoutLineup}
                    extras={scoutExtras} setExtras={setScoutExtras}
                    seed={scoutSeed} onSeedHandled={() => setScoutSeed(null)} />
                : tab === 'coaches' ? <CoachesScreen /> : tab === 'create' ? <CreativeScreen
                        view={crView}
                        onView={(v) => navPush({ cr: v, open: null })}
                        openId={crOpen}
                        onOpen={(id) => navPush({ open: id })}
                        onBack={() => { try { window.history.back(); } catch (e) { navPush({ cr: { v: 'home' }, open: null }); } }}
                    />
                    : tab === 'table' ? <StandingsScreen />
                    : tab === 'leagues' ? <LeaguesScreen />
                    : tab === 'mine' ? <MyTeam ids={squad.ids} captain={squad.captain} vice={squad.vice}
                        bench={benchIds} formation={squad.formation} byId={byId}
                        onSwap={swapBenchWithStarter}
                        onPromote={(benchId) => { const p = byId.get(benchId); if (p) moveToXI(p); }}
                        onDemote={(starterId) => { const p = byId.get(starterId); if (p) moveToBench(p); }}
                        onSaveTeam={() => saveTeam()} />
                    : tab === 'points' ? <Points ids={squad.ids} captain={squad.captain} vice={squad.vice}
                        onSwap={swapBenchWithStarter}
                        onPromote={(benchId) => { const p = byId.get(benchId); if (p) moveToXI(p); }}
                        onDemote={(starterId) => { const p = byId.get(starterId); if (p) moveToBench(p); }}
                        formation={squad.formation} bench={benchIds} players={PLAYERS} byId={byId} positions={posById}
                        fixed={squad.fixed} roundResults={squad.roundResults}
                        onStoreRound={(r: RoundResult) => setSquad((prev) => {
                            const next = storeRoundResult(prev.roundResults, r);
                            return next === prev.roundResults ? prev : { ...prev, roundResults: next };
                        })} />
                    : tab === 'more' ? moreScreen
                    : <NotReady tab={tab} />}

            {alertsOpen
                ? <div className="fz-sheet fz-alerts" ref={alertsRef}>
                    <div className="fz-sheet-head">
                        <span className="fz-sheet-title">التنبيهات</span>
                        <button type="button" className="fz-x" onClick={() => setAlertsOpen(false)} aria-label="إغلاق">✕</button>
                    </div>
                    <button type="button" className="fz-alert-toggle" aria-pressed={alertsSound}
                        onClick={() => { unlockAudio(); setAlertsSound(!alertsSound); }}>
                        <span>صوت صفارة الحكم</span>
                        <span className="fz-alert-toggle-state">{alertsSound ? 'شغال' : 'مقفول'}</span>
                    </button>
                    <p className="fz-alert-note">الصوت بيشتغل بعد أول لمسة للشاشة، لأن المتصفح مش بيسمح بالصوت قبل كده.</p>
                    <p className="fz-alert-note">بيجيلي تنبيه بكل جون أول بأول (مين سجل وفي الدقيقة كام)، وبضربة البداية، وبالنتيجة النهائية.</p>
                    <p className="fz-alert-note">التنبيهات دي جوه التطبيق وهو مفتوح بس — مفيش إشعار على الموبايل والتطبيق مقفول.</p>
                    <p className="fz-alert-note">النتايج اللحظية من 365scores، والتطبيق بيسأله كل ٤٥ ثانية وهو مفتوح. لو النت قطع، بيرجع لبيانات التطبيق المحفوظة.</p>
                    <p className="fz-alert-head">آخر التنبيهات</p>
                    {alertsLog.length === 0
                        ? <p className="fz-empty-note">لسه مفيش تنبيهات.</p>
                        : <div className="fz-alert-log">
                            {alertsLog.map((a) => <div className="fz-alert-row" key={a.id}>
                                <span className="fz-alert-row-label">{a.label}</span>
                                <span className="fz-alert-row-teams">{a.teams}</span>
                                {a.score ? <ScoreText className="fz-alert-row-score" value={a.score} /> : null}
                            </div>)}
                        </div>}
                    <p className="fz-alert-head">توقعات الجولة</p>
                    {Object.keys(grades).length === 0
                        ? <p className="fz-empty-note">لسه مفيش توقعات اتصححت.</p>
                        : <div className="fz-alert-log">
                            {Object.keys(grades).sort((a, b) => grades[b].at - grades[a].at).slice(0, 8).map((id) => {
                                const g = grades[id];
                                return <div className="fz-alert-row" key={id}>
                                    <span className="fz-alert-row-label">{`✓ ${g.correct} من ${g.counted}`}</span>
                                    <span className="fz-alert-row-teams">{`${CLUB_NAME[g.home] || g.home} × ${CLUB_NAME[g.away] || g.away}`}</span>
                                    <ScoreText className="fz-alert-row-score" value={`${g.homeScore} - ${g.awayScore}`} />
                                </div>;
                            })}
                        </div>}
                    <p className="fz-alert-note">التوقعات بتتصحح على اللي المصدر بيثبته: النتيجة والهدافين وأول هداف. رجل المباراة والمعلق مفيش بيانات تحكم عليهم، فبيظهروا «—» ومش داخلين في العدّ.</p>
                </div>
                : null}
            </Suspense>
            {sheetEl ? null : statusEl}
            {posNote
                ? <div className="fz-posnote" role="status">
                    <p className="fz-posnote-text">{posNote}</p>
                    <button type="button" className="fz-posnote-ok" onClick={() => setPosNote(null)}>تم</button>
                </div>
                : null}
            <FreeAdSlots tab={tab} />
            <PlaceBar tab={tab} onPlaced={(m) => { setAdPlacedMsg(m); window.setTimeout(() => setAdPlacedMsg(''), 2600); window.dispatchEvent(new Event('fz-place-changed')); }} />
            {adPlacedMsg ? <div className="fz-place-toast">{adPlacedMsg}</div> : null}
            {pushAsk
                ? <div className="fz-pushask-veil" role="dialog" aria-modal="true" aria-label="تفعيل الإشعارات">
                    <div className="fz-pushask">
                        <p className="fz-pushask-title">تفعّل إشعارات فانتزي العرب؟</p>
                        <p className="fz-pushask-sub">
                            بداية كل ماتش، كل جون، النتيجة النهائية، وملخص توقعاتك آخر اليوم — توصلك حتى لو التطبيق مقفول.
                        </p>
                        <button type="button" className="fz-pushask-yes" onClick={() => {
                            // الطلب لازم من نفس الدوسة (iOS بيرفض أي طلب مش من دوسة).
                            void enablePush(PUSH_CLUBS).then((st) => {
                                setPushState(st);
                                closePushAsk();
                                setPushMsg(st === 'on' ? 'الإشعارات شغالة.' : st === 'denied' ? 'الإذن مرفوض — تقدر تشغّلها من إعدادات المتصفح.' : '');
                            });
                        }}>فعّل الإشعارات</button>
                        <button type="button" className="fz-pushask-no" onClick={closePushAsk}>مش دلوقتي</button>
                        <p className="fz-pushask-note">
                            المتصفح هيطلب إذنك مرة واحدة — مفيش طريقة نفعّلها من غير موافقتك. وتقدر تقفلها في أي وقت من «المزيد».
                        </p>
                    </div>
                </div>
                : null}
            <TabBar tab={tab} off={tabsOff} onChange={(t) => {
                // الضغطة المطولة فتحت اللوحة — مش معاها بنروح لتاب «المزيد».
                if (Date.now() - holdAt.current < 900) return;
                setSheet(null); goTab(t);
            }} />
            {bioOpen ? <BioGate
                onPass={() => { if (__OWNER__) { markSessionUnlocked(); setBioOpen(false); setAdminOpen(true); } }}
                onClose={() => setBioOpen(false)} /> : null}
            {__OWNER__ && adminOpen ? <Suspense fallback={null}>
                <AdminGate unlocked
                    onClose={() => { setAdminOpen(false); setAdminVersion((v) => v + 1); }}
                    onClips={() => { setAdminOpen(false); setAdminVersion((v) => v + 1); setClipOn(true); }} />
            </Suspense> : null}
            {__OWNER__ && clipOn ? <Suspense fallback={null}>
                <ClipLayer onClose={() => setClipOn(false)} />
            </Suspense> : null}
        </div>
        {alertNow
            ? <div className={`fz-alertcard is-${alertNow.kind}`} role="status" aria-live="polite"
                onClick={() => setAlertNow(null)}>
                <span className="fz-alertcard-icon"><img src="/icons/icon-96.png" alt="" /></span>
                <span className="fz-alertcard-body">
                    <span className="fz-alertcard-kicker">
                        {alertNow.kind === 'goal' ? <span className="fz-alertcard-ball" aria-hidden="true">⚽</span> : null}
                        {alertNow.label}
                    </span>
                    <span className="fz-alertcard-title">{alertNow.teams}</span>
                    <span className="fz-alertcard-sub">{alertNow.line}</span>
                </span>
                {alertNow.score ? <ScoreText className="fz-alertcard-score" value={alertNow.score} /> : null}
                <span className="fz-alertcard-timer" aria-hidden="true" />
            </div>
            : null}

        {peek ? <PeekCard peek={peek} /> : null}
    </div>;
}
