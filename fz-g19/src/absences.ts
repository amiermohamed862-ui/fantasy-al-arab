// غيابات الجولة: اللاعيبة اللي مش هيلعبوا الجولة الجاية.
// مصدرين بس، والاتنين مكتوبين على كل سطر:
//   ١. absences.json — بيتكتب من التحديث اليومي بعد ما الخبر يتأكد (إصابة واضحة أو إيقاف)، ومعه اسم المصدر والتاريخ.
//   ٢. كروت الماتشات اللي عندنا — أي لاعب أخد طرد في الجولة اللي فاتت بيتعلم لوحده.
// قاعدة ثابتة: مفيش غياب من غير سطر مصدر، ومفيش تخمين إصابة. الملف فاضي = مفيش غيابات متأكدة.
import RAW from './absences.json';
import { redCardsInRound } from './statsfeed';

export type AbsenceReason = 'injury' | 'red' | 'suspension';

export type Absence = {
    id: string;
    reason: AbsenceReason;
    note: string;
    source: string;
    date: string;
    round: number;
};

export const ABSENCE_REASON_AR: Record<AbsenceReason, string> = {
    injury: 'إصابة',
    red: 'طرد',
    suspension: 'إيقاف',
};

type RawRow = { id?: string; reason?: string; note?: string; source?: string; date?: string; round?: number };
type RawFile = { generatedAt?: string; players?: RawRow[] };

const FILE = RAW as RawFile;

export const ABSENCES_GENERATED_AT = FILE.generatedAt || '';

function reasonOf(v?: string): AbsenceReason {
    return v === 'red' || v === 'suspension' ? v : 'injury';
}

// اللي في الملف: أي سطر من غير معرّف لاعب أو من غير مصدر بيتشال — الشفافية أهم من العدد.
function fromFile(round: number): Absence[] {
    const rows = Array.isArray(FILE.players) ? FILE.players : [];
    const out: Absence[] = [];
    rows.forEach((r) => {
        if (!r || !r.id) return;
        const source = String(r.source || '').trim();
        if (source === '') return;
        if (typeof r.round === 'number' && r.round !== round) return;
        out.push({
            id: String(r.id),
            reason: reasonOf(r.reason),
            note: String(r.note || ''),
            source,
            date: String(r.date || ''),
            round,
        });
    });
    return out;
}

// إيقافات بتتحسب لوحدها من كروت الجولة اللي فاتت: الطرد معناه إنه مش هيلعب الجولة الجاية.
export function redCardAbsences(prevRound: number | undefined): Absence[] {
    if (!prevRound || prevRound < 1) return [];
    return redCardsInRound('egypt', prevRound).map((r) => ({
        id: r.playerId,
        reason: 'red' as AbsenceReason,
        note: `طرد في الجولة ${prevRound}`,
        source: 'كروت الماتشات · إحصائيات الماتشات',
        date: r.kickoff ? String(r.kickoff).slice(0, 10) : '',
        round: prevRound + 1,
    }));
}

// الملف الأول (مصدره أوضح) وبعده كروت الماتشات، ومن غير تكرار لنفس اللاعب.
export function buildAbsences(round: number, prevRound: number | undefined): Absence[] {
    const seen = new Set<string>();
    const out: Absence[] = [];
    fromFile(round).concat(redCardAbsences(prevRound)).forEach((a) => {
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
