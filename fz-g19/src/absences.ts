// غيابات الجولة: اللاعيبة اللي مش هيلعبوا الجولة الجاية.
// مصدرين بس، والاتنين مكتوبين على كل سطر:
//   ١. absencesData.json — بيتكتب من التحديث اليومي بعد ما الخبر يتأكد (إصابة واضحة أو إيقاف)،
//      ومعه اسم المصدر والتاريخ ورابطه، و`rounds` (مثال [13,14,15] لإيقاف ٣ مباريات).
//   ٢. كروت الماتشات اللي عندنا — أي لاعب أخد طرد في الجولة اللي فاتت بيتعلم لوحده.
// قاعدة ثابتة: مفيش غياب من غير سطر مصدر، ومفيش تخمين إصابة. الملف فاضي = مفيش غيابات متأكدة.
import RAW from './absencesData.json';
import { redCardsInRound } from './statsfeed';

export type AbsenceReason = 'injury' | 'red' | 'suspension';

export type Absence = {
    /** معرّف اللاعب في التطبيق بعد ما اتربط بالـpid. */
    id: string;
    reason: AbsenceReason;
    note: string;
    source: string;
    sourceUrl: string;
    date: string;
    /** الجولات اللي الغياب شغال فيها. */
    rounds: number[];
};

export const ABSENCE_REASON_AR: Record<AbsenceReason, string> = {
    injury: 'إصابة',
    red: 'طرد',
    suspension: 'إيقاف',
};

type RawEntry = {
    pid?: string;
    name?: string;
    reason?: string;
    cause?: string;
    note?: string;
    rounds?: number[];
    source?: string;
    sourceUrl?: string;
    asOf?: string;
    confidence?: string;
};

type RawFile = { generatedAt?: string; round?: number; note?: string; entries?: RawEntry[] };

const FILE = RAW as RawFile;

export const ABSENCES_GENERATED_AT = FILE.generatedAt || '';
export const ABSENCES_FILE_ROUND = typeof FILE.round === 'number' ? FILE.round : 0;
export const ABSENCES_FILE_NOTE = FILE.note || '';

function reasonOf(v?: string): AbsenceReason {
    const t = String(v || '').trim();
    if (t === 'إيقاف' || t === 'suspension') return 'suspension';
    if (t === 'طرد' || t === 'red') return 'red';
    return 'injury';
}

// إيقافات بتتحسب لوحدها من كروت الجولة اللي فاتت: الطرد معناه إنه مش هيلعب الجولة الجاية.
export function redCardAbsences(prevRound: number | undefined): Absence[] {
    if (!prevRound || prevRound < 1) return [];
    return redCardsInRound('egypt', prevRound).map((r) => ({
        id: r.playerId,
        reason: 'red' as AbsenceReason,
        note: `طرد في الجولة ${prevRound}`,
        source: 'كروت الماتشات · إحصائيات الماتشات',
        sourceUrl: '',
        date: r.kickoff ? String(r.kickoff).slice(0, 10) : '',
        rounds: [prevRound + 1],
    }));
}

// buildAbsences: بترجّع الغيابات الشغالة في الجولة دي بس.
// resolve: بيربط pid اللاعب في ملف البيانات بمعرّفه في التطبيق، ولو مش موجود السطر بيتشال.
export function buildAbsences(
    round: number,
    prevRound: number | undefined,
    resolve: (pid: string) => string | undefined,
): Absence[] {
    const out: Absence[] = [];
    const seen = new Set<string>();
    const entries = Array.isArray(FILE.entries) ? FILE.entries : [];

    entries.forEach((e) => {
        const pid = String(e.pid || '').trim();
        const source = String(e.source || '').trim();
        // سطر من غير معرّف أو من غير مصدر بيتشال — الشفافية أهم من العدد.
        if (!pid || source === '') return;
        const rounds = Array.isArray(e.rounds) && e.rounds.length > 0 ? e.rounds.map((x) => Number(x)) : [round];
        if (rounds.indexOf(round) < 0) return;               // مش في الجولة دي
        if (round > Math.max.apply(null, rounds)) return;     // خلصت مدة الإيقاف
        const id = resolve(pid);
        if (!id || seen.has(id)) return;
        seen.add(id);
        out.push({
            id,
            reason: reasonOf(e.reason),
            note: String(e.note || e.cause || ''),
            source,
            sourceUrl: String(e.sourceUrl || ''),
            date: String(e.asOf || ''),
            rounds,
        });
    });

    // كروت الجولة اللي فاتت بتتضاف لو اللاعب مش موجود أصلًا من الأخبار.
    redCardAbsences(prevRound).forEach((a) => {
        if (seen.has(a.id)) return;
        seen.add(a.id);
        out.push(a);
    });

    return out;
}

export function absenceIndex(list: Absence[]): Map<string, Absence> {
    const map = new Map<string, Absence>();
    list.forEach((a) => map.set(a.id, a));
    return map;
}
