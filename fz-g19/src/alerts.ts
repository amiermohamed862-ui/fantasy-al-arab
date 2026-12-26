// In-app match alerts for فانتزي العرب.
//
// A static page can only alert while it is open. Two sources feed it:
//   1) the live feed (livefeed.ts, 365scores) — real goal events with the scorer and the minute,
//      the kickoff, and the final score, while the page is open;
//   2) the fixtures the page already holds — a fallback for the kickoff time and the final score
//      when the feed cannot be reached.
// Nothing here invents a goal, a minute or a scorer: an alert only repeats what one of those
// two sources says.
import { GAMEWEEKS } from './data';

export type MatchAlert = {
    id: string;
    // goal = جون، pred = ملخص توقعاتك بعد ما الماتش يخلص
    kind: 'kickoff' | 'final' | 'goal' | 'pred';
    label: string;
    teams: string;
    score: string;
    line: string;
    at: number;
};

// A kickoff alert is only worth showing just after kickoff.
const KICKOFF_WINDOW_MS = 20 * 60 * 1000;
// The final banner follows the data, not the clock: it fires when the match is finished in the
// data. This is only a sanity floor so a score that appeared early can never be announced
// before a match could physically be over (90 minutes plus stoppage).
const FULL_TIME_FLOOR_MS = 95 * 60 * 1000;

// «خلص» comes from the data itself. liveData.json has no status field today, so a final score
// in the record is the finished signal; if a status ever arrives it wins over the guess.
const FINISHED_WORDS = ['finished', 'ft', 'ended', 'complete', 'completed', 'after', 'fulltime', 'full-time'];
const LIVE_WORDS = ['live', 'inprogress', 'in-progress', '1h', '2h', 'ht', 'halftime', 'half-time', 'paused'];

function statusOf(f: { homeGoals: number | null; awayGoals: number | null } & Record<string, unknown>): 'finished' | 'live' | 'upcoming' {
    const raw = f.status ?? f.state ?? f.matchStatus;
    const word = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
    if (word && FINISHED_WORDS.indexOf(word) >= 0) return 'finished';
    if (word && LIVE_WORDS.indexOf(word) >= 0) return 'live';
    return f.homeGoals !== null && f.awayGoals !== null ? 'finished' : 'upcoming';
}

const ALL = GAMEWEEKS.reduce((acc, gw) => acc.concat(gw.fixtures), [] as typeof GAMEWEEKS[number]['fixtures']);

export function dueAlerts(now: number, nameOf: (club: string) => string): MatchAlert[] {
    const out: MatchAlert[] = [];
    for (const f of ALL) {
        const kick = new Date(f.kickoff).getTime();
        if (Number.isNaN(kick)) continue;
        const teams = `${nameOf(f.home)} × ${nameOf(f.away)}`;
        const status = statusOf(f as typeof f & Record<string, unknown>);
        if (status === 'live') continue;
        if (status === 'finished') {
            if (now >= kick + FULL_TIME_FLOOR_MS) {
                out.push({
                    id: `ft-${f.id}`, kind: 'final', label: 'النتيجة النهائية', teams,
                    score: `${f.homeGoals} - ${f.awayGoals}`, line: 'الماتش خلص', at: kick,
                });
            }
            continue;
        }
        if (now >= kick && now <= kick + KICKOFF_WINDOW_MS) {
            out.push({
                id: `ko-${f.id}`, kind: 'kickoff', label: 'ضربة البداية', teams,
                score: '', line: 'الماتش بدأ دلوقتي', at: kick,
            });
        }
    }
    return out.sort((a, b) => b.at - a.at);
}

// نغمة خفيفة للأهداف وملخص التوقعات: تونين قصيرين، أهدى من صفارة الحكم.
export function playChime() {
    const ac = unlockAudio();
    if (!ac || ac.state !== 'running') return;
    const start = ac.currentTime + 0.02;
    [0, 0.13].forEach((offset, i) => {
        const t = start + offset;
        const gain = ac.createGain();
        const osc = ac.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = i === 0 ? 784 : 1175;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.36);
    });
}

// The referee whistle, made in the browser: two short bursts of two close high tones with a
// trill on top. No audio file, so nothing extra to download.
let ctx: AudioContext | null = null;

export function unlockAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
        try { ctx = new Ctor(); } catch { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
    return ctx;
}

export function playWhistle() {
    const ac = unlockAudio();
    if (!ac || ac.state !== 'running') return;
    const start = ac.currentTime + 0.02;
    [0, 0.46].forEach((offset) => {
        const t = start + offset;
        const gain = ac.createGain();
        const a = ac.createOscillator();
        const b = ac.createOscillator();
        const trill = ac.createOscillator();
        const trillDepth = ac.createGain();
        a.type = 'sine';
        b.type = 'sine';
        a.frequency.value = 2320;
        b.frequency.value = 2860;
        trill.type = 'sine';
        trill.frequency.value = 26;
        trillDepth.gain.value = 95;
        trill.connect(trillDepth);
        trillDepth.connect(a.frequency);
        trillDepth.connect(b.frequency);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
        gain.gain.setValueAtTime(0.2, t + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        a.connect(gain);
        b.connect(gain);
        gain.connect(ac.destination);
        a.start(t); b.start(t); trill.start(t);
        a.stop(t + 0.38); b.stop(t + 0.38); trill.stop(t + 0.38);
    });
}
