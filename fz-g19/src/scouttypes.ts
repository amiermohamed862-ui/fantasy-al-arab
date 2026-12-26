// أنواع وحالة شاشة اسكاوتنج في ملف صغير لوحده: App محتاجها من غير ما يسحب
// شاشة Scout كلها (68KB) جو الباندل الرئيسي.
import { Pos } from './data';

export type Nomination = {
    id: string;
    player: string;
    playerId?: string;
    from: string;
    to: string;
    date: string;
    note: string;
    pos?: Pos;
    // احتراف خارجي: the club he typed by hand, kept next to the abroad target so the counter reads it.
    target?: string;
};

// A player he added himself: from the Premier League list, or typed from the second division.
export type ScoutExtra = { id: string; name: string; pos: Pos; club: string; clubId?: string; age?: number; league: 'pl' | 'div2' };
// The scouting lineup: eleven slots in 4-4-2 order plus four substitutes.
export type ScoutLineup = { xi: (string | null)[]; bench: (string | null)[] };
export const EMPTY_LINEUP: ScoutLineup = {
    xi: [null, null, null, null, null, null, null, null, null, null, null],
    bench: [null, null, null, null],
};
