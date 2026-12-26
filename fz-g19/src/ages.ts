import AGES from './ages.json';

// Real birth dates (Transfermarkt, via the ages export), so the age is worked out
// on the spot and never goes stale. Keyed by the player id the app stores on a nomination: a nomination picks up
// an age when it points at a player from the league data. A name he types himself
// has no id, so it shows no age rather than borrowing a stranger's. Players the
// export has no date of birth for also render without an age chip: no dash, no guess.
const DOB_BY_ID: Record<string, string> = AGES.byId;

function ageFromDob(dob?: string): number | undefined {
    if (!dob) return undefined;
    const born = new Date(`${dob}T00:00:00`);
    if (Number.isNaN(born.getTime())) return undefined;
    const now = new Date();
    let age = now.getFullYear() - born.getFullYear();
    const m = now.getMonth() - born.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age -= 1;
    return age > 0 && age < 70 ? age : undefined;
}

export function ageOf(player: { playerId?: string; name?: string }): number | undefined {
    return player.playerId ? ageFromDob(DOB_BY_ID[player.playerId]) : undefined;
}

export const ageLabel = (age?: number) => (age ? `${age.toLocaleString('ar-EG')} سنة` : '');
