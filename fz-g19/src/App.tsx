import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalState } from '@instinct/files';
import PHOTO_KEY_LIST from './photoKeys.json';
import { DataStamp, PRICE_SYNC_AR } from './stamp';
import { cairoDay, CLUBS, DATA_DATE_AR, FIXTURES, GAMEWEEKS, PLAYERS, Player, Pos } from './data';
import { Points } from './Points';
import { LeaguesScreen, StandingsScreen } from './Leagues';
import { CLUB_COLOR } from './clubColors';
import { CLUB_CREST } from './crests';
import { CreativeScreen } from './Creative';
import { EMPTY_LINEUP, Nomination, ScoutExtra, ScoutLineup, ScoutScreen } from './Scout';
import { PickerSheet } from './picker';
import { StatsScreen } from './Stats';
import { COACHES_DATA, PLACEHOLDER, Risk, CoachEntry } from './coachesData';
import { ClubCrest, Dots, Kit, POS_LABEL, Pitch, PlayerSlot, EmptySlot, ROW_ORDER, ROW_PAD, inkFor, isLight, lum, millions, rgba, shortName } from './pitchkit';
import { forecastScorers, goalDataCoverage } from './predict';
import { dueAlerts, MatchAlert, playWhistle, unlockAudio } from './alerts';
import { PPos, RoundResult, RoundResults, storeRoundResult } from './pointcalc';
import { hasRoundFeed, roundFeed, roundPointsByPlayer } from './statsfeed';
import { FREE_TRANSFERS_PER_ROUND, GW_STATE_LABEL, RoundFix, applyFix, arClock, arDay, currentGameweek, editingGameweek, gwState, lockAt, transfersForRound } from './gameweek';

const BUDGET = 100;
const CLUB_LIMIT = 3;
const SQUAD_SIZE = 11;      // الأساسي على الملعب
const BENCH_SIZE = 4;       // البدلاء
const TEAM_SIZE = 15;       // الفريق كله: ١١ أساسي + ٤ بدلاء
// تكوين الـ١٥ في «انتقالات»: كلهم على الملعب، والخطة هي اللي بتقول مين أساسي.
const SQUAD_NEED: Record<Pos, number> = { GK: 2, DF: 5, MF: 5, FW: 3 };
const PAGE_STEP = 12;


const POS_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
const ROW_ORDER: Pos[] = ['GK', 'DF', 'MF', 'FW'];
const ROW_PAD: Record<Pos, string> = { GK: '30%', DF: '14%', MF: '9%', FW: '4%' };

type Formation = { id: string; need: Record<Pos, number> };
// أمير: الخطة ١١ لاعب على الملعب (١ حارس + ١٠) والباقي ٤ على الدكة، وبتتحدد
// مرة واحدة في بداية الموسم وبتمشي على طول الموسم — ملهاش علاقة بالانتقالات.
const FORMATIONS: Formation[] = [
    { id: '4-4-2', need: { GK: 1, DF: 4, MF: 4, FW: 2 } },
    { id: '4-3-3', need: { GK: 1, DF: 4, MF: 3, FW: 3 } },
    { id: '3-5-2', need: { GK: 1, DF: 3, MF: 5, FW: 2 } },
    { id: '3-4-3', need: { GK: 1, DF: 3, MF: 4, FW: 3 } },
];
const DEFAULT_FORMATION = FORMATIONS[0].id;
// أرقام عربية مشرقية زي باقي الشاشة.
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arDigits = (n: number) => String(n).split('').map((d) => AR_DIGITS[Number(d)] || d).join('');
// مسافات صفوف ملعب الـ١٥: خمسة في الصف محتاجين عرض أكتر من أربعة.
const PAD_XV: Record<Pos, string> = { GK: '28%', DF: '6%', MF: '6%', FW: '20%' };

type Squad = { ids: string[]; captain: string; vice: string; formation: string; planLocked?: boolean; bench?: string[]; fixed?: Record<string, RoundFix>; roundResults?: RoundResults };
const EMPTY_SQUAD: Squad = { ids: [], captain: '', vice: '', formation: DEFAULT_FORMATION, bench: [] };

type Tab = 'team' | 'stats' | 'scout' | 'table' | 'coaches' | 'create' | 'points' | 'leagues' | 'updates' | 'more';
type Sheet = null
    | { kind: 'picker'; pos: Pos | 'all'; target: 'xi' | 'bench' }
    | { kind: 'player'; id: string }
    | { kind: 'swap'; id: string }
    | { kind: 'formation' }
    | { kind: 'predict'; id: string };

const CLUB_NAME: Record<string, string> = {};
CLUBS.forEach((c) => { CLUB_NAME[c.id] = c.name; });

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

const TAB_ITEMS: { id: Tab; label: string }[] = [
    { id: 'points', label: 'نقاطي' },
    { id: 'team', label: 'انتقالات' },
    { id: 'stats', label: 'الإحصائيات' },
    { id: 'scout', label: 'اسكاوتنج' },
    { id: 'table', label: 'الترتيب' },
    { id: 'coaches', label: 'المدربين' },
    { id: 'create', label: 'ابداع' },
    { id: 'leagues', label: 'الدوريات' },
    { id: 'updates', label: 'التحديثات' },
    { id: 'more', label: 'المزيد' },
];

function TabIcon({ id }: { id: Tab }) {
    const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
    if (id === 'team') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8.5 3.5 L4 6 L5.6 10 L7.4 9.2 V20.5 H16.6 V9.2 L18.4 10 L20 6 L15.5 3.5 C14.6 5.6 9.4 5.6 8.5 3.5 Z" {...p} />
        </svg>;
    }
    if (id === 'stats') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20 H20" {...p} />
            <rect x="5.4" y="12.4" width="3.6" height="5.4" rx="1.2" {...p} />
            <rect x="10.2" y="8.4" width="3.6" height="9.4" rx="1.2" {...p} />
            <rect x="15" y="4.6" width="3.6" height="13.2" rx="1.2" {...p} />
        </svg>;
    }
    if (id === 'scout') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6" {...p} />
            <path d="M15 15 L20.5 20.5" {...p} />
            <path d="M8.4 10.5 L10 12.2 L12.9 8.7" {...p} />
        </svg>;
    }
    if (id === 'create') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.5 C7 3.5 3.5 7 3.5 11.5 C3.5 15 6 16.5 8.2 16.2 C9.8 16 10.4 17 10 18.4 C9.6 19.8 10.4 20.5 12 20.5 C16.9 20.5 20.5 17 20.5 12 C20.5 7.3 17 3.5 12 3.5 Z" {...p} />
            <circle cx="8.3" cy="10.4" r="1.1" {...p} /><circle cx="12" cy="7.7" r="1.1" {...p} /><circle cx="15.7" cy="10.4" r="1.1" {...p} />
        </svg>;
    }
    if (id === 'table') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5.5 H20 M4 12 H20 M4 18.5 H20" {...p} />
            <circle cx="7" cy="5.5" r="1.6" {...p} />
            <circle cx="7" cy="12" r="1.6" {...p} />
            <circle cx="7" cy="18.5" r="1.6" {...p} />
        </svg>;
    }
    if (id === 'coaches') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="4.5" width="14" height="16" rx="2" {...p} />
            <path d="M9 4.5 V3 H15 V4.5" {...p} />
            <path d="M8.5 10 H15.5 M8.5 13.5 H15.5 M8.5 17 H12.5" {...p} />
        </svg>;
    }
    if (id === 'points') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8" r="3" {...p} />
            <path d="M3.5 19.5 C3.5 15.9 6 13.8 9 13.8 C12 13.8 14.5 15.9 14.5 19.5" {...p} />
            <path d="M15.5 6.2 A3 3 0 0 1 15.5 11.6" {...p} />
            <path d="M17.5 14.4 C19.6 15.3 20.8 17.2 20.8 19.5" {...p} />
        </svg>;
    }
    if (id === 'leagues') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="8" cy="8.5" r="2.6" {...p} />
            <circle cx="16" cy="8.5" r="2.6" {...p} />
            <path d="M2.8 19 C2.8 15.9 5 14 8 14 C11 14 13.2 15.9 13.2 19" {...p} />
            <path d="M14.8 14.3 C17.4 14.6 19.2 16.4 19.2 19" {...p} />
        </svg>;
    }
    if (id === 'updates') {
        return <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3.6 L14.6 9 L20.4 9.8 L16.2 13.9 L17.2 19.7 L12 16.9 L6.8 19.7 L7.8 13.9 L3.6 9.8 L9.4 9 Z" {...p} />
        </svg>;
    }
    return <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7 H20 M4 12 H20 M4 17 H20" {...p} />
    </svg>;
}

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

function Fixture({ f, now, pick, saved, onOpen }: {
    f: Match; now: number; pick: Pick; saved: boolean; onOpen: () => void;
}) {
    const kickLocked = now >= f.kickoff.getTime();
    const pickLocked = now >= f.pickLockAt;
    const comLocked = now >= f.lockAt;
    const done = pickDone(pick);
    // A saved prediction is what he needs to see first; the lock states only say what else is closed.
    let state = 'open';
    let note = `المعلق بيتقفل بعد ${arSpan(f.lockAt - now)}`;
    if (kickLocked) {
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
                <span className="fz-time">{f.time}</span>
                <span className="fz-fix-day">{AR_DAY[f.kickoff.getDay()]}</span>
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

function Matches({ now, picks, savedPicks, onOpen, scope, onScope, storeMessage }: {
    now: number;
    picks: Record<string, Pick>;
    savedPicks: Record<string, boolean>;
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
            {shown.map((f) => <Fixture key={f.id} f={f} now={now}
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

function PredictSheet({ f, now, pick, saved, sheetRef, onClose, onChange, onSave }: {
    f: Match;
    now: number;
    pick: Pick;
    saved: boolean;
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
        return PLAYERS
            .filter((p) => p.club === club && matchesName(p, query))
            .sort((a, b) => (b.goals || 0) - (a.goals || 0) || b.price - a.price)
            .slice(0, 40);
    }, [slot, query, f.home, f.away]);

    const firstPlayer = pick.first ? PLAYERS.find((p) => p.id === pick.first) : undefined;
    const motmPlayer = pick.motm ? PLAYERS.find((p) => p.id === pick.motm) : undefined;
    const scopeClubs = [firstSide === 'home' ? f.home : f.away];
    const firstList = useMemo(() => {
        const q = firstQuery.trim();
        return PLAYERS
            .filter((p) => scopeClubs.indexOf(p.club) >= 0 && matchesName(p, q))
            .sort((a, b) => (b.goals || 0) - (a.goals || 0) || b.price - a.price)
            .slice(0, 40);
    }, [firstQuery, f.home, f.away, firstSide]);
    const motmList = useMemo(() => {
        const q = motmQuery.trim();
        const club = pick.motmSide === 'home' ? f.home : f.away;
        return PLAYERS
            .filter((p) => p.club === club && matchesName(p, q))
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

    // The same rows serve the locked card and the saved card, so a saved prediction is read the
    // same way whether or not the market has closed.
    const summary = <div className="fz-plocked">
        <div className="fz-plock-row">
            <span className="fz-plock-label">النتيجة</span>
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
            <span className="fz-plock-label">أول لاعب هيحرز هدف</span>
            <span className="fz-plock-value">{firstPlayer ? `${firstPlayer.name} · ${firstPlayer.clubName}` : '—'}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">جميع الأهداف</span>
            <span className="fz-plock-value">{lockScorers}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">رجل المباراة</span>
            <span className="fz-plock-value">{motmPlayer ? `${motmPlayer.name} · ${motmPlayer.clubName}` : '—'}</span>
        </div>
        <div className="fz-plock-row">
            <span className="fz-plock-label">المعلق</span>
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
                {summary}
                {!pickReady(pick)
                    ? <p className="fz-menu-hint">{`اتقفل وعليه توقع ناقص (${done} من ${PICK_TOTAL}).`}</p>
                    : null}
            </>
            : null}
        {!pickLocked && saved && !editing
            ? <>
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


function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
    return <nav className="fz-tabs" aria-label="أقسام التطبيق">
        {TAB_ITEMS.map((item) => <button type="button" key={item.id} className="fz-tab"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => onChange(item.id)}>
            <TabIcon id={item.id} />
            <span>{item.label}</span>
        </button>)}
    </nav>;
}

const NOT_READY: Record<Exclude<Tab, 'team' | 'stats' | 'scout' | 'table' | 'coaches' | 'create'>, string> = {
    points: 'هنا هتشوف نقاط كل لاعب في الجولة ومجموع نقاطك.',
    leagues: 'هنا هتعمل دوري مع أصحابك وتشوف الترتيب.',
    updates: 'هنا هتظهر تحديات الجولات والجايزة.',
    more: 'هنا الإعدادات والحساب وقواعد اللعب.',
};

function NotReady({ tab }: { tab: Exclude<Tab, 'team' | 'stats' | 'scout' | 'table' | 'coaches' | 'create'> }) {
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

const RISK_LABEL: Record<Risk, string> = { high: 'قريب يسيّب النادي', medium: 'ممكن يسيّب النادي', low: 'احتمال ضعيف يسيّب', none: '' };

function careerList(c: CoachEntry['career']): string[] {
    if (Array.isArray(c)) return c;
    return String(c || '').split(/[،,\n]/).map((x) => x.trim()).filter(Boolean);
}

function CoachesScreen() {
    const data = COACHES_DATA;
    const [filter, setFilter] = useState<'all' | 'risk'>('all');
    const risky = data.coaches.filter((c) => c.leaving_risk !== 'none' && c.leaving_risk);
    const list = filter === 'risk' ? risky : data.coaches;
    return <div className="fz-screen fz-coaches">
        <div className="fz-screen-bar">
            <span className="fz-screen-title">المدربين</span>
            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id="coaches" /></span>
        </div>
        {PLACEHOLDER ? <p className="fz-co-sample">بيانات تجريبية: البيانات الحقيقية لمدربين الدوري هتظهر هنا.</p> : null}
        <div className="fz-co-filter" role="group" aria-label="تصفية المدربين">
            <button type="button" className="fz-co-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
                {`كل المدربين (${data.coaches.length})`}
            </button>
            <button type="button" className="fz-co-chip" aria-pressed={filter === 'risk'} onClick={() => setFilter('risk')}>
                {`قريب يسيّب (${risky.length})`}
            </button>
        </div>
        <div className="fz-co-list">
            {list.map((c) => {
                const jobs = careerList(c.career);
                const risk = c.leaving_risk && c.leaving_risk !== 'none';
                return <article className={risk ? 'fz-co-card fz-co-risk' : 'fz-co-card'} key={c.club + c.coach}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{c.coach}</h3>
                            <span className="fz-co-club">{c.club}</span>
                        </div>
                        <div className="fz-co-meta">
                            <span>{c.nationality}</span>
                            <span>{`من ${c.since}`}</span>
                        </div>
                    </header>
                    <p className="fz-co-style">{c.style}</p>
                    {jobs.length
                        ? <p className="fz-co-career"><b>المسيرة: </b>{jobs.join(' · ')}</p>
                        : null}
                    {risk
                        ? <div className={`fz-co-flag fz-co-flag-${c.leaving_risk}`}>
                            <span className="fz-co-flag-title">{RISK_LABEL[c.leaving_risk]}</span>
                            {c.leaving_note ? <span className="fz-co-flag-note">{c.leaving_note}</span> : null}
                        </div>
                        : null}
                </article>;
            })}
            {list.length === 0 ? <p className="fz-empty-note">مفيش مدرب قريب يسيّب ناديه دلوقتي.</p> : null}
        </div>
        {filter === 'all' && data.available.length
            ? <section className="fz-co-avail">
                <h2 className="fz-co-avail-title">أسماء كبيرة من غير نادي</h2>
                {data.available.map((a) => <article className="fz-co-card" key={a.name}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{a.name}</h3>
                            {a.last_club ? <span className="fz-co-club">{`آخر نادي: ${a.last_club}`}</span> : null}
                        </div>
                        <div className="fz-co-meta"><span>{a.nationality}</span></div>
                    </header>
                    <p className="fz-co-style">{a.why_known}</p>
                </article>)}
            </section>
            : null}
        {filter === 'all'
            ? <section className="fz-co-avail">
                <h2 className="fz-co-avail-title">مين قريب من تدريب نادي</h2>
                <p className="fz-co-none">مفيش مدرب قريب دلوقتي من تدريب أي نادي، وكل الأندية الـ20 ليها مدير فني.</p>
                {data.linked.length ? <p className="fz-co-closed-head">كلام اتقال واتقفل:</p> : null}
                {data.linked.map((l) => <article className="fz-co-card fz-co-closed" key={l.coach + l.club}>
                    <header className="fz-co-head">
                        <div className="fz-co-names">
                            <h3 className="fz-co-coach">{l.coach}</h3>
                            <span className="fz-co-club">{l.club}</span>
                        </div>
                        <div className="fz-co-meta"><span className="fz-co-closed-tag">اتقفلت</span></div>
                    </header>
                    <p className="fz-co-style">{l.note}</p>
                </article>)}
            </section>
            : null}
        <DataStamp />
    </div>;
}

// البطولات: مصر شغالة، والمغرب والسعودية معروضة «قريبًا» لحد ما دورياتهم تجهز.
// شعارات الدوريات الرسمية من TheSportsDB (راجع التقرير لمصدر كل شعار).
const LEAGUES: { id: string; name: string; comp: string; logo: string; ready: boolean }[] = [
    { id: 'egypt', name: 'فانتزي مصر', comp: 'الدوري المصري الممتاز', logo: '/leagues/eg.webp', ready: true },
    { id: 'morocco', name: 'فانتزي المغرب', comp: 'البطولة الاحترافية', logo: '/leagues/ma.webp', ready: false },
    { id: 'saudi', name: 'فانتزي السعودية', comp: 'دوري روشن السعودي', logo: '/leagues/sa.webp', ready: false },
];

function LeaguePicker({ current, onPick, onClose, onSoon }: {
    current: string;
    onPick: (id: string) => void;
    onClose?: () => void;
    onSoon: (name: string) => void;
}) {
    return <div className="fz-lp" dir="rtl" lang="ar">
        <div className="fz-lp-head">
            <span className="fz-lp-brand">فانتزي العرب</span>
            {onClose ? <button type="button" className="fz-lp-close" onClick={onClose} aria-label="إغلاق">✕</button> : null}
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
    const [tab, setTab] = useState<Tab>('points');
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
    // البطولة المختارة: بتتفتكر على الجهاز، وشاشة الاختيار بتظهر في كل فتحة للتطبيق (طلب أمير ٢٦/١٢).
    const [league, setLeague] = useLocalState<string>('fantasy-arab.league.v1', '');
    const [leagueOpen, setLeagueOpen] = useState(true);
    const [posFilter, setPosFilter] = useState<Pos | 'all'>('all');
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(PAGE_STEP);
    const [confirmReset, setConfirmReset] = useState(false);

    const [picks, setPicks, picksSaved] = useLocalState<Record<string, Pick>>('fantasy-arab.picks.v1', {});
    const [savedPicks, setSavedPicks] = useLocalState<Record<string, boolean>>('fantasy-arab.pickssaved.v1', {});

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
    const [alertsLog, setAlertsLog] = useLocalState<MatchAlert[]>('fantasy-arab.alertslog.v1', []);
    const [alertNow, setAlertNow] = useState<MatchAlert | null>(null);
    const [alertQueue, setAlertQueue] = useState<MatchAlert[]>([]);
    const alertsRef = useRef<HTMLDivElement | null>(null);
    const alertsSeeded = useRef(false);

    // The browser only allows sound after a gesture, so the first touch anywhere unlocks it.
    useEffect(() => {
        const unlock = () => { unlockAudio(); };
        window.addEventListener('pointerdown', unlock, { once: true });
        return () => window.removeEventListener('pointerdown', unlock);
    }, []);

    // First run seeds everything already in the data as old news, so the app does not open
    // with a pile of banners for matches played days ago; from then on only new ones alert.
    useEffect(() => {
        if (!alertsSeenState.ready) return;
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
        if (alertsSound) playWhistle();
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

    const ready = saved.ready;
    const wait = () => setStatus('استنى لحظة لحد ما التخزين على جهازك يجهز، وبعدها جرّب تاني.');

    const openPicker = (pos: Pos | 'all', target: 'xi' | 'bench' = 'xi') => {
        setSheet({ kind: 'picker', pos, target });
        setPosFilter(target === 'bench' ? 'all' : pos);
        setQuery('');
        setLimit(PAGE_STEP);
    };

    const add = (p: Player) => {
        if (!ready) return wait();
        const target = sheet && sheet.kind === 'picker' ? sheet.target : 'xi';
        if (inSquad(p.id)) {
            setStatus(`${p.name} في فريقك بالفعل.`);
            return;
        }
        const teamInPos = [...picked, ...bench].filter((x) => x.pos === p.pos).length;
        if (teamInPos >= SQUAD_NEED[p.pos]) {
            setStatus(`فريقك فيه ${arDigits(SQUAD_NEED[p.pos])} ${POS_LABEL[p.pos]} خلاص. شيل واحد من نفس المركز الأول.`);
            return;
        }
        if (picked.length + benchIds.length >= TEAM_SIZE) {
            setStatus(`فريقك كامل بـ${arDigits(TEAM_SIZE)} لاعب. احذف واحد قبل ما تضيف غيره.`);
            return;
        }
        const xiRoom = picked.length < SQUAD_SIZE && countPos(p.pos) < need[p.pos];
        const benchRoom = benchIds.length < BENCH_SIZE;
        if (!xiRoom && !benchRoom) {
            setStatus(`مفيش مكان في ${POS_LABEL[p.pos]}: الأساسي كامل والبدلاء ${arDigits(BENCH_SIZE)}. بدّله مع واحد بدل ما تضيف.`);
            return;
        }
        if (p.price > left + 0.001) {
            setStatus(`مش كفاية: باقي عندك ${money(left)} مليون و${p.name} بـ${money(p.price)} مليون.`);
            return;
        }
        if (countClub(p.club) >= CLUB_LIMIT) {
            setStatus(`مسموح ${CLUB_LIMIT} لاعبين من ${p.clubName} بس، وعندك ${CLUB_LIMIT} بالفعل.`);
            return;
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

    const toggleCaptain = (p: Player) => {
        if (!ready) return wait();
        if (benchIds.indexOf(p.id) >= 0) {
            setStatus('شارة الكابتن للأساسيين بس. حرّك اللاعب للأساسي الأول.');
            return;
        }
        if (squad.captain === p.id) {
            setSquad({ ...squad, captain: '' });
            setStatus(`شلت شارة الكابتن من ${p.name}.`);
            return;
        }
        setSquad({ ...squad, captain: p.id, vice: squad.vice === p.id ? '' : squad.vice });
        setStatus(`${p.name} بقى الكابتن، ونقاطه بتتضاعف.`);
    };

    const toggleVice = (p: Player) => {
        if (!ready) return wait();
        if (benchIds.indexOf(p.id) >= 0) {
            setStatus('شارة نائب الكابتن للأساسيين بس. حرّك اللاعب للأساسي الأول.');
            return;
        }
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
            captain: squad.captain === p.id ? '' : squad.captain,
            vice: squad.vice === p.id ? '' : squad.vice,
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
            setStatus(`مينفعش: ${POS_LABEL[benchPlayer.pos]} في الأساسي هيبقى أكتر من ${need[benchPlayer.pos]} في خطة ${formation.id}.`);
            return;
        }
        setSquad({
            ...squad,
            ids: nextXI,
            bench: benchIds.filter((id) => id !== benchPlayer.id).concat(xiPlayer.id),
            captain: squad.captain === xiPlayer.id ? '' : squad.captain,
            vice: squad.vice === xiPlayer.id ? '' : squad.vice,
        });
        setSheet(null);
        setStatus(`${xiPlayer.name} نزل للبدلاء و${benchPlayer.name} طلع للأساسي. الميزانية زي ما هي.`);
    };

    // الخطة قرار بداية موسم: أول اختيار بيثبّتها، وبعد كده مفيش تغيير.
    const changeFormation = (id: string) => {
        if (!ready) return wait();
        if (squad.planLocked) {
            setSheet(null);
            setStatus(`خطتك ${formation.id} مثبتة طول الموسم، ومش بتتغير بعد بداية اللعب.`);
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
            captain: nextXI.indexOf(squad.captain) >= 0 ? squad.captain : '',
            vice: nextXI.indexOf(squad.vice) >= 0 ? squad.vice : '',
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
        ? MATCHES.find((m) => m.id === sheet.id)
        : undefined;

    const predictSheet = openMatch
        ? <PredictSheet f={openMatch} now={now}
            pick={picks[openMatch.id] || EMPTY_PICK}
            saved={Boolean(savedPicks[openMatch.id])}
            sheetRef={predictRef}
            onClose={() => setSheet(null)}
            onChange={(next) => setPicks((prev) => ({ ...prev, [openMatch.id]: next }))}
            onSave={() => setSavedPicks((prev) => ({ ...prev, [openMatch.id]: true }))} />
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
            players={PLAYERS}
            inSquad={(id) => squad.ids.indexOf(id) >= 0 || (Array.isArray(squad.bench) && squad.bench.indexOf(id) >= 0)}
            onAdd={(pl) => add(pl)}
            onScout={(pl) => { setScoutSeed(pl); setSheet(null); setTab('scout'); }}
            onClose={() => setSheet(null)}
            onPosChange={(v) => { setPosFilter(v); setLimit(PAGE_STEP); }}
            query={query}
            onQuery={(q) => { setQuery(q); setLimit(PAGE_STEP); }}
            limit={limit}
            onMore={() => setLimit(limit + PAGE_STEP)}
            points={pickerPoints}
            pointsRound={pickerRound}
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
            <div className="fz-menu-actions">
                <button type="button" className="fz-menu-btn" aria-pressed={squad.captain === selectedPlayer.id}
                    disabled={onBenchSel} onClick={() => toggleCaptain(selectedPlayer)}>
                    {squad.captain === selectedPlayer.id ? 'شيل شارة الكابتن' : 'خليه كابتن'}
                </button>
                <button type="button" className="fz-menu-btn" aria-pressed={squad.vice === selectedPlayer.id}
                    disabled={onBenchSel} onClick={() => toggleVice(selectedPlayer)}>
                    {squad.vice === selectedPlayer.id ? 'شيله من النائب' : 'خليه نائب'}
                </button>
                <button type="button" className="fz-menu-btn" onClick={() => setSheet({ kind: 'swap', id: selectedPlayer.id })}>بدّله</button>
                <button type="button" className="fz-menu-btn" onClick={() => {
                    setScoutSeed(selectedPlayer);
                    setSheet(null);
                    setTab('scout');
                }}>رشّحه لنادي</button>
                <button type="button" className="fz-menu-btn fz-menu-btn-danger" onClick={() => {
                    remove(selectedPlayer);
                    setSheet(null);
                }}>حذف من الفريق</button>
            </div>
            {onBenchSel ? <p className="fz-menu-hint">الكابتن والنائب من الأساسيين بس. استخدم «بدّله» لو عايز تحرّكه للأساسي.</p> : null}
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
                        <span className="fz-form-name">{f.id}</span>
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

    return <div className="fz-app" dir="rtl" lang="ar" ref={appRef}>
        {pickLeague
            ? <LeaguePicker current={league}
                onClose={league !== '' ? () => { setLeagueOpen(false); setStatus(''); } : undefined}
                onPick={(id) => { setLeague(id); setLeagueOpen(false); setStatus(''); }}
                onSoon={(name) => setStatus(`${name} لسه مش جاهزة — بنجهز دوريها، وهتلاقيها هنا أول ما تخلص.`)} />
            : null}
        <div className="fz-shell" style={pickLeague ? { display: 'none' } : undefined}>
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
                                        <span>{`خطة ${formation.id} · مثبتة للموسم`}</span>
                                    </button>
                                    : <button type="button" className="fz-pill fz-pill-cta"
                                        onClick={() => setSheet({ kind: 'formation' })}>
                                        <Dots />
                                        <span>{picked.length === 0 ? `خطة ${formation.id} · اختار خطتك` : `ثبّت خطتك · ${formation.id}`}</span>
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
                            {sheet ? null : statusEl}
                        </>
                        : <div className="fz-notready">
                            <p className="fz-notready-title">مفيش جولة ماضية لسه</p>
                            <p className="fz-notready-text">النسخة دي مش بتحسب جولات، فمفيش نتايج قديمة تتعرض.</p>
                        </div>}

                    <Matches now={now} picks={picks} savedPicks={savedPicks} scope={matchScope} onScope={setMatchScope}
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
                : tab === 'stats' ? <StatsScreen />
                : tab === 'scout' ? <ScoutScreen noms={noms} setNoms={setNoms}
                    myClub={myClub} setMyClub={setMyClub}
                    lineup={scoutLineup} setLineup={setScoutLineup}
                    extras={scoutExtras} setExtras={setScoutExtras}
                    seed={scoutSeed} onSeedHandled={() => setScoutSeed(null)} />
                : tab === 'coaches' ? <CoachesScreen /> : tab === 'create' ? <CreativeScreen />
                    : tab === 'table' ? <StandingsScreen />
                    : tab === 'leagues' ? <LeaguesScreen />
                    : tab === 'points' ? <Points ids={squad.ids} captain={squad.captain} vice={squad.vice}
                        bench={benchIds} players={PLAYERS} byId={byId} positions={posById}
                        fixed={squad.fixed} roundResults={squad.roundResults}
                        onStoreRound={(r: RoundResult) => setSquad((prev) => {
                            const next = storeRoundResult(prev.roundResults, r);
                            return next === prev.roundResults ? prev : { ...prev, roundResults: next };
                        })} />
                    : tab === 'more' ? <div className="fz-screen">
                        <div className="fz-screen-bar">
                            <span className="fz-screen-title">المزيد</span>
                            <span className="fz-screen-icons" aria-hidden="true"><TabIcon id="more" /></span>
                        </div>
                        <button type="button" className="fz-more-league" onClick={() => setLeagueOpen(true)}>
                            <span className="fz-more-league-name">{`البطولة: ${(LEAGUES.find((l) => l.id === league) || LEAGUES[0]).name}`}</span>
                            <span className="fz-more-league-act">تغيير البطولة</span>
                        </button>
                        <div className="fz-notready">
                            <p className="fz-notready-title">مش جاهز لسه</p>
                            <p className="fz-notready-text">{NOT_READY.more}</p>
                        </div>
                    </div>
                    : <NotReady tab={tab} />}
            <div className="fz-alertdock">
                <button type="button" className={`fz-bell${alertsOpen ? ' is-on' : ''}`} aria-label="التنبيهات"
                    aria-pressed={alertsOpen}
                    onClick={() => { unlockAudio(); setAlertsOpen((v) => !v); }}>
                    <span className="fz-bell-dot" aria-hidden="true" />
                    <span>التنبيهات</span>
                </button>
            </div>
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
                    <p className="fz-alert-note">بيجيلي تنبيه بضربة البداية لما الماتش يبدأ، وبالنتيجة النهائية لما تبقى متاحة في بيانات التطبيق.</p>
                    <p className="fz-alert-note">التنبيهات دي جوه التطبيق وهو مفتوح بس — مفيش إشعار على الموبايل والتطبيق مقفول.</p>
                    <p className="fz-alert-note">أحداث الأهداف (مين سجل وامتى) مش موجودة في بيانات الدوري اللي التطبيق بيقراها، فمفيش تنبيه لكل جون بدقة — بس النتيجة النهائية بتوصلك.</p>
                    <p className="fz-alert-head">آخر التنبيهات</p>
                    {alertsLog.length === 0
                        ? <p className="fz-empty-note">لسه مفيش تنبيهات.</p>
                        : <div className="fz-alert-log">
                            {alertsLog.map((a) => <div className="fz-alert-row" key={a.id}>
                                <span className="fz-alert-row-label">{a.label}</span>
                                <span className="fz-alert-row-teams">{a.teams}</span>
                                {a.score ? <span className="fz-alert-row-score">{a.score}</span> : null}
                            </div>)}
                        </div>}
                </div>
                : null}
            <TabBar tab={tab} onChange={(t) => { setTab(t); setSheet(null); }} />
        </div>
        {alertNow
            ? <div className={`fz-alertbar is-${alertNow.kind}`} role="status" aria-live="polite"
                onClick={() => setAlertNow(null)}>
                <span className="fz-alertbar-body">
                    <span className="fz-alertbar-label">{alertNow.label}</span>
                    <span className="fz-alertbar-team">{alertNow.teams}</span>
                    <span className="fz-alertbar-line">{alertNow.line}</span>
                </span>
                {alertNow.score ? <span className="fz-alertbar-score" dir="ltr">{alertNow.score}</span> : null}
            </div>
            : null}

        {peek ? <PeekCard peek={peek} /> : null}
    </div>;
}
