import React, { useState } from 'react';
// الداتا بقت ملف لوحده (/data/liveData.js) بيتحمّل بالتوازي مع main.js بدل ما تبقى جوه الباندل،
// فالباندل بيصغر والصفحة الأولى بتبدأ أسرع. الملف بيتولّد في web/build.mjs.
const LIVE: any = (window as any).__LIVE__ || { leagues: [], egyptPlayers: [], generatedAt: '' };
import { CLUB_CREST } from './crests';
import { DATA_DATE_AR } from './data';
import { AdSlot } from './adslot';

// Standings and results for the three leagues, straight from the real dataset.
type ClubRow = { id: string; name: string; color: string; appId: string | null };
type TableRow = {
    clubId: string; rank: number; played: number; won: number; drawn: number;
    lost: number; gf: number; ga: number; diff: number; points: number; form: string;
};
type Game = { id: string; round: number; kickoff: string; home: string; away: string; homeGoals: number | null; awayGoals: number | null };

function arDate(iso: string) {
    try {
        return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
    } catch {
        return '';
    }
}

function Crest({ club }: { club?: ClubRow }) {
    if (!club) return <span className="fz-lt-dot" style={{ background: '#585254' }} />;
    const src = club.appId ? CLUB_CREST[club.appId] : undefined;
    if (src) return <img loading="lazy" decoding="async" className="fz-lt-crest" src={src} alt="" />;
    return <span className="fz-lt-dot" style={{ background: club.color }} />;
}

function LeagueTabs({ current, onPick }: { current: string; onPick: (k: string) => void }) {
    return <div className="fz-lt-tabs" role="tablist">
        {LIVE.leagues.map((l) => <button key={l.key} type="button" role="tab" aria-selected={l.key === current}
            className="fz-lt-tab" onClick={() => onPick(l.key)}>{l.nameAr}</button>)}
    </div>;
}

function TableCard({ league }: { league: (typeof LIVE.leagues)[number] }) {
    const byId = new Map<string, ClubRow>(league.clubs.map((c) => [c.id, c as ClubRow]));
    const rows = [...league.table].sort((a, b) => a.rank - b.rank) as TableRow[];
    const name = (id: string) => byId.get(id)?.name || '';
    return <div className="fz-lt-card">
        <div className="fz-lt-head">
            <span>#</span><span className="fz-lt-team">الفريق</span>
            <span>لعب</span><span>ف</span><span>ت</span><span>خ</span><span>+/-</span><span className="fz-lt-pts">نقاط</span>
        </div>
        {rows.map((r) => <div className="fz-lt-row" key={r.clubId}>
            <span className="fz-lt-rank">{r.rank}</span>
            <span className="fz-lt-team"><Crest club={byId.get(r.clubId)} /><b>{name(r.clubId)}</b></span>
            <span>{r.played}</span><span>{r.won}</span><span>{r.drawn}</span><span>{r.lost}</span>
            <span>{r.diff > 0 ? `+${r.diff}` : r.diff}</span>
            <span className="fz-lt-pts">{r.points}</span>
        </div>)}
    </div>;
}

// The standings tab that sits next to فريقي: same real table, nothing else in the way.
export function StandingsScreen() {
    // «الترتيب» = الدوري المصري بس (طلب أمير ٢/١): تابات المغرب والسعودية اتشالت من الشاشة
    // دي بس. تاب «الدوريات» زي ما هو.
    const league = LIVE.leagues.find((l) => l.key === 'egypt') || LIVE.leagues[0];
    return <div className="fz-screen fz-lt">
        <div className="fz-screen-bar"><span className="fz-screen-title">جدول ترتيب الدوري</span></div>
        <TableCard league={league} />

        <AdSlot place="table" />
        <p className="fz-lt-note">
            {`${league.nameAr}: ${league.counts.clubs} نادي و${league.counts.gamesFinished} ماتش خلص. الجدول بيتحدث مع كل نسخة جديدة بعد كل جولة، والأرقام هنا من مصدر حقيقي بتاريخ ${DATA_DATE_AR}.`}
        </p>
    </div>;
}

export function LeaguesScreen() {
    const [key, setKey] = useState('egypt');
    const league = LIVE.leagues.find((l) => l.key === key) || LIVE.leagues[0];
    const byId = new Map<string, ClubRow>(league.clubs.map((c) => [c.id, c as ClubRow]));
    const results = league.results as Game[];
    const upcoming = league.upcoming as Game[];
    const name = (id: string) => byId.get(id)?.name || '';

    return <div className="fz-screen fz-lt">
        <div className="fz-screen-bar"><span className="fz-screen-title">الدوريات</span></div>

        <LeagueTabs current={key} onPick={setKey} />

        <TableCard league={league} />

        <AdSlot place="table" />

        <h3 className="fz-lt-title">آخر النتايج</h3>
        <div className="fz-lt-card">
            {results.slice(0, 6).map((g) => <div className="fz-lt-game" key={g.id}>
                <span className="fz-lt-date">{arDate(g.kickoff)}</span>
                <span className="fz-lt-side">
                    <Crest club={byId.get(g.home)} />
                    <span className="fz-lt-name">{name(g.home)}</span>
                </span>
                <span className="fz-lt-score">{g.homeGoals} - {g.awayGoals}</span>
                <span className="fz-lt-side fz-lt-away">
                    <span className="fz-lt-name">{name(g.away)}</span>
                    <Crest club={byId.get(g.away)} />
                </span>
            </div>)}
        </div>

        <h3 className="fz-lt-title">الجولة الجاية</h3>
        <div className="fz-lt-card">
            {upcoming.slice(0, 4).map((g) => <div className="fz-lt-game" key={g.id}>
                <span className="fz-lt-date">{arDate(g.kickoff)}</span>
                <span className="fz-lt-side">
                    <Crest club={byId.get(g.home)} />
                    <span className="fz-lt-name">{name(g.home)}</span>
                </span>
                <span className="fz-lt-score fz-lt-vs">ضد</span>
                <span className="fz-lt-side fz-lt-away">
                    <span className="fz-lt-name">{name(g.away)}</span>
                    <Crest club={byId.get(g.away)} />
                </span>
            </div>)}
        </div>

        <p className="fz-lt-note">
            البيانات من مصدر حقيقي بتاريخ {DATA_DATE_AR}: {league.counts.clubs} نادي و{league.counts.gamesFinished} ماتش خلص، والجدول والنتايج زي ما هي عند المصدر. وأسماء اللاعبين والأندية بالعربي.
        </p>
    </div>;
}
