// ===== لوحة التحكم — التخزين والمزامنة =====
// كل تعديل في اللوحة بيتحفظ على الجهاز (localStorage) وبيظهر في التطبيق على طول.
// مفيش سيرفر ومفيش قاعدة بيانات. الطبقة الوحيدة اللي بتلمس التخزين اسمها adminSync،
// فلما نركّب Supabase/Firebase بنغيّر pull/push هنا وبس، وباقي اللوحة والتطبيق مابيتغيّروش.
import { CLUBS, PLAYERS, type Pos } from './data';
import { sameImage, type Fp } from './dupe';

export const ADMIN = {
    pass: 'fantasy-arab.admin.pass.v1',
    players: 'fantasy-arab.admin.players.v1',
    texts: 'fantasy-arab.admin.texts.v1',
    alerts: 'fantasy-arab.admin.alerts.v1',
    sound: 'fantasy-arab.alertsound.v1',
    designs: 'fantasy-arab.designs.v2',
    reviews: 'fantasy-arab.reviews.v1',
    blocked: 'fantasy-arab.admin.blocked.v1',
    added: 'fantasy-arab.admin.added.v1',
    log: 'fantasy-arab.admin.log.v1',
    blockedPlayers: 'fantasy-arab.admin.blockedplayers.v1',
    tabsOff: 'fantasy-arab.admin.tabsoff.v1',
    backup: 'fantasy-arab.admin.backup.v1',
    notices: 'fantasy-arab.admin.notices.v1',
    recipients: 'fantasy-arab.admin.recipients.v1',
} as const;

export type Design = { id: string; kind: 'kit' | 'ball'; club: string; title: string; at: number; likes: number; liked: boolean; image: string };
export type Review = { id: string; kind: 'kit' | 'ball'; club: string; image: string; reason: string; at: number };
export type PlayerEdit = { name?: string; price?: number; pos?: Pos };

function read<T>(key: string, fallback: T): T {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) as T;
    } catch (e) { return fallback; }
}

function write<T>(key: string, value: T): boolean {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

// ↓↓↓ نقطة المزامنة الوحيدة (adminSync) ↓↓↓
// لو ركّبنا قاعدة بيانات بعدين: mode = 'cloud'، وبدّل جسم pull/push بس:
//   pull: await supabase.from('admin_kv').select('value').eq('key', key).single()
//   push: await supabase.from('admin_kv').upsert({ key, value })
// كل نداءات اللوحة والتطبيق بتعدّي من هنا، فمفيش مكان تاني محتاج تغيير.
export const adminSync = {
    mode: 'local' as 'local' | 'cloud',
    async pull<T>(key: string, fallback: T): Promise<T> { return read(key, fallback); },
    async push<T>(key: string, value: T): Promise<boolean> { return write(key, value); },
};

// ---------- كلمة سر اللوحة (بتتحفظ على الجهاز) ----------
function simpleHash(s: string): string {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(16);
}

export async function hashPass(p: string): Promise<string> {
    try {
        const subtle = window.crypto && window.crypto.subtle;
        if (subtle) {
            const buf = await subtle.digest('SHA-256', new TextEncoder().encode(p));
            return 's' + Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
        }
    } catch (e) { /* مش متاح — بنستخدم الهاش البسيط */ }
    return simpleHash(p);
}

export function passSet(): boolean {
    const s = read<{ h?: string } | null>(ADMIN.pass, null);
    return !!(s && s.h);
}

export async function setAdminPass(p: string): Promise<boolean> {
    const h = await hashPass(p);
    return write(ADMIN.pass, { h, at: Date.now() });
}

export async function checkAdminPass(p: string): Promise<boolean> {
    const s = read<{ h?: string } | null>(ADMIN.pass, null);
    if (!s || !s.h) return false;
    return (await hashPass(p)) === s.h;
}

export function clearAdminPass(): void {
    try { window.localStorage.removeItem(ADMIN.pass); } catch (e) { /* التخزين مقفول */ }
}

// ---------- جلسة المالك (طلب أمير ٢/١) ----------
// الجلسة = من فتح التطبيق لحد قفله. أول ضغطة مطولة في الجلسة بتطلب البصمة + الباسورد
// مرة واحدة، وبعد كده اللوحة بتفتح على طول. عمدًا sessionStorage مش localStorage:
// بيتفضّى لما التاب/التطبيق يتقفل، فالقفل بيرجع لوحده من غير أي كود إضافي.
export const OWNER_SESSION = 'fantasy-arab.owner.session.v1';

// رقم الصفحة الحالية: بيتغيّر مع كل تحميل للصفحة (مش مع كل تنقل جوه التطبيق).
function loadId(): number {
    try {
        const t = window.performance && window.performance.timeOrigin;
        return typeof t === 'number' && t > 0 ? Math.round(t) : 0;
    } catch (e) { return 0; }
}

// القفل بيرجع مع أي تحميل جديد للصفحة أو فتح جديد للتطبيق.
// ليه مش sessionStorage لوحده؟ لأن كروم بيرجّع sessionStorage لما يفتح التاب تاني
// بعد قفل المتصفح، فالعلامة كانت هتعيش أكتر من الجلسة. عشان كده العلامة مربوطة
// برقم الصفحة اللي فتحتها، وأي صفحة جديدة = قفل تاني.
export function sessionUnlocked(): boolean {
    try {
        const raw = window.sessionStorage.getItem(OWNER_SESSION);
        if (!raw) return false;
        const d = JSON.parse(raw) as { at?: number; load?: number };
        if (typeof d.at !== 'number' || d.at <= 0) return false;
        const cur = loadId();
        return cur === 0 ? true : d.load === cur;
    } catch (e) { return false; }
}

export function markSessionUnlocked(): void {
    try { window.sessionStorage.setItem(OWNER_SESSION, JSON.stringify({ at: Date.now(), load: loadId() })); } catch (e) { /* التخزين مقفول */ }
}

export function clearSessionUnlocked(): void {
    try { window.sessionStorage.removeItem(OWNER_SESSION); } catch (e) { /* التخزين مقفول */ }
}

// ---------- النصوص الثابتة ----------
// أي نص هنا بيتغيّر من اللوحة، والتطبيق بيقراه من tx(). اللي مفيش له تعديل بيرجع للأصل.
export const TEXT_DEFS: { key: string; label: string; def: string }[] = [
    { key: 'hero.t', label: 'ابداع — العنوان', def: 'صمّم طقم ناديك أو كورة الدوري' },
    { key: 'hero.s', label: 'ابداع — السطر تحت العنوان', def: 'الفحص بالذكاء الاصطناعي قبل النشر: تيشيرت وشورت، شعار النادي، مفيش شخص، ومن غير ألفاظ خارجة. والكلام مسموح.' },
    { key: 'tips.h', label: 'عنوان النصايح', def: '٦ نقط تخلّي التصميم يعدّي من أول مرة' },
    { key: 'tip.1', label: 'نصيحة ١', def: 'خلفية سادة (أبيض أو شفاف) — الاستاد والجمهور بيشوّشوا الفحص.' },
    { key: 'tip.2', label: 'نصيحة ٢', def: 'شعار النادي كامل وواضح على التيشيرت، ومش مقطوع ولا صغير أوي.' },
    { key: 'tip.3', label: 'نصيحة ٣', def: 'كورة = دايرة واضحة. طقم = تيشيرت + شورت على الأقل.' },
    { key: 'tip.4', label: 'نصيحة ٤', def: 'من غير وش أو جسم شخص حقيقي (المانيكان من غير وش مسموح).' },
    { key: 'tip.5', label: 'نصيحة ٥', def: 'الكلام مسموح، بس من غير شتائم.' },
    { key: 'tip.6', label: 'نصيحة ٦', def: 'JPG أو PNG، وأقل من ١٠ ميجا.' },
    { key: 'review.n1', label: 'محتاج مراجعة — السطر ١', def: 'أي صورة الفحص رجّع عليها شك بتقف هنا قبل الجاليري: «قبول» بينزّلها الجاليري، و«رفض» بيمسحها خالص.' },
    { key: 'review.n2', label: 'محتاج مراجعة — السطر ٢', def: 'القائمة دي بتشوف الرفع اللي على الجهاز والمتصفح ده بس — مفيش سيرفر، فمش بتشوف رفع الفانز من أجهزتهم التانية.' },
    { key: 'home.n', label: 'ابداع — سطر التخزين', def: 'التصميمات بتتحفظ على الجهاز ده لو المتصفح سامح بالتخزين — مفيش سيرفر، فالجاليري عندك انت بس. الإعجابات مفتوحة لحد نهاية الموسم.' },
    { key: 'privacy.line', label: 'سطر الخصوصية (Gemini)', def: 'الصورة بتتبعت لجوجل (Gemini) للفحص، ومبتتحفظش عندنا.' },
    { key: 'nokey.note', label: 'سبب «محتاج مراجعة» من غير مفتاح', def: 'الصورة اتفحصت بالفحص المحلي بس (مفيش مفتاح Gemini على الجهاز)، فمش متأكدين من الكلام أو الألفاظ أو الشعارات اللي جوه الصورة.' },
];

export function textsAll(): Record<string, string> {
    const saved = read<Record<string, string>>(ADMIN.texts, {});
    const out: Record<string, string> = {};
    TEXT_DEFS.forEach((d) => {
        const v = (saved[d.key] || '').trim();
        out[d.key] = v || d.def;
    });
    return out;
}

export function tx(key: string): string {
    const def = TEXT_DEFS.find((d) => d.key === key);
    const saved = read<Record<string, string>>(ADMIN.texts, {});
    const v = (saved[key] || '').trim();
    return v || (def ? def.def : '');
}

export function saveTexts(map: Record<string, string>): boolean {
    const clean: Record<string, string> = {};
    TEXT_DEFS.forEach((d) => {
        const v = (map[d.key] || '').trim();
        if (v && v !== d.def) clean[d.key] = v;
    });
    return write(ADMIN.texts, clean);
}

// ---------- التنبيهات ----------
export function alertsState(): { notif: boolean; sound: boolean } {
    const a = read<{ notif?: boolean }>(ADMIN.alerts, {});
    return { notif: a.notif !== false, sound: read<boolean>(ADMIN.sound, true) };
}

export function saveAlerts(patch: { notif?: boolean; sound?: boolean }): boolean {
    const cur = alertsState();
    const notif = patch.notif === undefined ? cur.notif : patch.notif;
    const sound = patch.sound === undefined ? cur.sound : patch.sound;
    write(ADMIN.alerts, { notif });
    write(ADMIN.sound, sound);
    return true;
}

// التطبيق بيسأل الدالة دي قبل ما يطلّع أي تنبيه ماتش.
export function alertsEnabled(): boolean {
    return alertsState().notif;
}

// ---------- سجل العمليات ----------
// كل عملية من اللوحة بتتكتب هنا بوقتها، عشان أمير يشوف عمل إيه وامتى (على الجهاز ده).
export type LogRow = { at: number; what: string };

export function logList(): LogRow[] {
    const l = read<LogRow[]>(ADMIN.log, []);
    return Array.isArray(l) ? l : [];
}

export function logAdd(what: string): void {
    const l = [{ at: Date.now(), what }, ...logList()].slice(0, 200);
    write(ADMIN.log, l);
}

// ---------- صور محظورة ----------
// صورة محظورة = بصمتها محفوظة، فأي رفع ليها تاني بيترفض من غير ما تتحفظ.
export function blockedList(): Fp[] {
    const l = read<Fp[]>(ADMIN.blocked, []);
    return Array.isArray(l) ? l : [];
}

export function blockImage(fp: Fp): boolean {
    if (!fp || !fp.h) return false;
    const list = blockedList();
    if (list.some((x) => sameImage(x, fp))) return true;
    const ok = write(ADMIN.blocked, [fp, ...list].slice(0, 200));
    if (ok) logAdd('حظر صورة');
    return ok;
}

export function isBlocked(fp: Fp | undefined | null): boolean {
    if (!fp) return false;
    return blockedList().some((x) => sameImage(x, fp));
}

export function unblockAll(): boolean {
    const ok = write(ADMIN.blocked, []);
    if (ok) logAdd('فك حظر كل الصور');
    return ok;
}

// ---------- لاعبين مضافين من اللوحة ----------
export type AddedPlayer = { id: string; name: string; club: string; pos: Pos; price: number; num?: number };

export function addedPlayers(): AddedPlayer[] {
    const l = read<AddedPlayer[]>(ADMIN.added, []);
    return Array.isArray(l) ? l : [];
}

// بيضيف اللاعبين المضافين على قائمة اللاعبين اللي التطبيق كله بيقرا منها (مرة واحدة لكل id).
export function applyAddedPlayers(): number {
    const list = addedPlayers();
    let n = 0;
    list.forEach((a) => {
        if (!a || !a.id || !a.name) return;
        if (PLAYERS.some((p) => p.id === a.id)) return;
        const club = CLUBS.find((c) => c.id === a.club);
        if (!club) return;
        PLAYERS.push({
            id: a.id, name: a.name, pos: a.pos, club: a.club, clubName: club.name,
            price: a.price, num: a.num, posSelectable: true, posConfidence: 'confirmed',
        });
        n++;
    });
    return n;
}

export function addPlayerRow(p: AddedPlayer): boolean {
    const list = addedPlayers();
    if (list.some((x) => x.id === p.id) || PLAYERS.some((x) => x.id === p.id)) return false;
    const ok = write(ADMIN.added, [p, ...list]);
    if (ok) {
        applyAddedPlayers();
        logAdd(`إضافة لاعب: ${p.name}`);
    }
    return ok;
}

export function removeAddedPlayer(id: string): boolean {
    const list = addedPlayers();
    const row = list.find((x) => x.id === id);
    const ok = write(ADMIN.added, list.filter((x) => x.id !== id));
    if (ok) logAdd(`حذف لاعب مضاف: ${row ? row.name : id}`);
    return ok;
}

// ---------- التصميمات والمراجعة ----------
export function designsList(): Design[] {
    const s = read<{ items?: Design[] }>(ADMIN.designs, { items: [] });
    return Array.isArray(s.items) ? s.items : [];
}

export function saveDesigns(list: Design[]): boolean { return write(ADMIN.designs, { items: list }); }

export function deleteDesign(id: string): boolean { return saveDesigns(designsList().filter((d) => d.id !== id)); }

export function reviewsList(): Review[] {
    const s = read<{ items?: Review[] }>(ADMIN.reviews, { items: [] });
    return Array.isArray(s.items) ? s.items : [];
}

export function saveReviews(list: Review[]): boolean { return write(ADMIN.reviews, { items: list }); }

export function rejectReview(id: string): boolean { return saveReviews(reviewsList().filter((r) => r.id !== id)); }

export function clubLabel(id: string): string {
    return CLUBS.find((c) => c.id === id)?.name || id;
}

export function designTitle(kind: 'kit' | 'ball', club: string): string {
    return kind === 'kit' ? `يونيفورم ${clubLabel(club)}` : 'كورة الدوري المصري';
}

export function acceptReview(r: Review): boolean {
    const d: Design = {
        id: `d${Date.now()}${Math.floor(Math.random() * 1000)}`, kind: r.kind, club: r.club,
        title: designTitle(r.kind, r.club), at: Date.now(), likes: 0, liked: false, image: r.image,
    };
    saveDesigns([d, ...designsList()]);
    rejectReview(r.id);
    return true;
}

export function addDesign(kind: 'kit' | 'ball', club: string, image: string): Design {
    const d: Design = {
        id: `d${Date.now()}${Math.floor(Math.random() * 1000)}`, kind, club,
        title: designTitle(kind, club), at: Date.now(), likes: 0, liked: false, image,
    };
    saveDesigns([d, ...designsList()]);
    return d;
}

// نفس قص الصورة المربع اللي في شاشة ابداع، عشان اللي يتضاف من اللوحة يبقى بنفس الشكل.
export function squareImage(file: File, max = 700): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const side = Math.min(img.width, img.height);
            const k = Math.min(1, max / side);
            const out = Math.max(1, Math.round(side * k));
            const c = document.createElement('canvas');
            c.width = out; c.height = out;
            const ctx = c.getContext('2d');
            if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canvas')); return; }
            const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out, out);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad')); };
        img.src = url;
    });
}

// ---------- اللاعبين والأسعار ----------
const ORIGINAL = new Map<string, { name: string; price: number; pos: Pos }>();
PLAYERS.forEach((p) => ORIGINAL.set(p.id, { name: p.name, price: p.price, pos: p.pos }));

export function playerOverrides(): Record<string, PlayerEdit> {
    return read<Record<string, PlayerEdit>>(ADMIN.players, {});
}

// بيطبّق التعديلات في مكانها على قائمة اللاعبين اللي التطبيق كله بيقرا منها،
// فأي شاشة (نقاطي، فريقي، الاختيار، الإحصائيات) بتشوف الرقم الجديد من غير إعادة تحميل.
export function applyPlayerOverrides(): number {
    const map = playerOverrides();
    let n = 0;
    PLAYERS.forEach((p) => {
        const o = ORIGINAL.get(p.id);
        if (!o) return;
        const e = map[p.id];
        const name = (e && e.name ? String(e.name).trim() : '') || o.name;
        const price = e && typeof e.price === 'number' && e.price > 0 ? e.price : o.price;
        const pos = e && e.pos && (['GK', 'DF', 'MF', 'FW'] as string[]).indexOf(e.pos) >= 0 ? e.pos : o.pos;
        p.name = name;
        p.price = price;
        p.pos = pos;
        if (e) n++;
    });
    return n;
}

export function savePlayerOverrides(map: Record<string, PlayerEdit>): boolean {
    const clean: Record<string, PlayerEdit> = {};
    Object.keys(map).forEach((id) => {
        const o = ORIGINAL.get(id);
        const e = map[id];
        if (!o || !e) return;
        const out: PlayerEdit = {};
        const name = (e.name || '').trim();
        if (name && name !== o.name) out.name = name;
        if (typeof e.price === 'number' && e.price > 0 && e.price !== o.price) out.price = e.price;
        if (e.pos && e.pos !== o.pos) out.pos = e.pos;
        if (Object.keys(out).length) clean[id] = out;
    });
    const ok = write(ADMIN.players, clean);
    applyPlayerOverrides();
    return ok;
}

export function originalOf(id: string): { name: string; price: number; pos: Pos } | undefined {
    return ORIGINAL.get(id);
}

export function playersAll(): typeof PLAYERS {
    return PLAYERS;
}

// التطبيق بيحمّل التعديلات المحفوظة أول ما يفتح.
applyPlayerOverrides();
applyAddedPlayers();

// ── إضافات لوحة «أقسام» (نسخة ١) ─────────────────────────────────
// اللاعبين المحظورين: بيختفوا من الاختيار والبحث في التطبيق على طول.
export function blockedPlayers(): string[] {
    const v = read<string[]>(ADMIN.blockedPlayers, []);
    return Array.isArray(v) ? v : [];
}

export function blockPlayer(id: string): boolean {
    const list = blockedPlayers();
    if (list.indexOf(id) >= 0) return true;
    return write(ADMIN.blockedPlayers, list.concat([id]));
}

export function unblockPlayer(id: string): boolean {
    return write(ADMIN.blockedPlayers, blockedPlayers().filter((x) => x !== id));
}

// التابات المقفولة: أسماء التابات اللي مش بتظهر في شريط التطبيق.
export function tabsOffList(): string[] {
    const v = read<string[]>(ADMIN.tabsOff, []);
    return Array.isArray(v) ? v : [];
}

export function setTabOff(id: string, off: boolean): boolean {
    const cur = tabsOffList().filter((x) => x !== id);
    return write(ADMIN.tabsOff, off ? cur.concat([id]) : cur);
}

// النسخة الاحتياطية: كل مفاتيح اللوحة في ملف واحد ينزل على جهازه.
export function backupInfo(): { at: number; bytes: number } | null {
    const v = read<{ at: number; bytes: number } | null>(ADMIN.backup, null);
    return v && typeof v.at === 'number' ? v : null;
}

export function backupDump(): { json: string; bytes: number } {
    const out: Record<string, unknown> = {};
    try {
        for (let i = 0; i < window.localStorage.length; i++) {
            const k = window.localStorage.key(i);
            if (!k || k.indexOf('fantasy-arab.') !== 0) continue;
            const raw = window.localStorage.getItem(k);
            if (raw === null) continue;
            try { out[k] = JSON.parse(raw); } catch (e) { out[k] = raw; }
        }
    } catch (e) { /* التخزين مقفول */ }
    const json = JSON.stringify({ app: 'fantasy-arab', at: Date.now(), data: out }, null, 1);
    return { json, bytes: json.length };
}

export function markBackup(bytes: number): boolean {
    return write(ADMIN.backup, { at: Date.now(), bytes });
}

// إشعارات مخصّصة: طابور على الجهاز لحد ما يبقى فيه سيرفر يبعت لناس معيّنة.
export type Notice = { id: string; text: string; to: string[]; at: number };

export function noticesList(): Notice[] {
    const v = read<Notice[]>(ADMIN.notices, []);
    return Array.isArray(v) ? v : [];
}

export function addNotice(text: string, to: string[]): boolean {
    const row: Notice = { id: `nt-${Date.now().toString(36)}`, text, to, at: Date.now() };
    return write(ADMIN.notices, [row].concat(noticesList()).slice(0, 50));
}

// مستلمين الإشعارات المخصّصة: قايمة على الجهاز، بتتختار وقت كتابة الإشعار.
export type Recipient = { id: string; name: string; handle: string };

export function recipientsList(): Recipient[] {
    const v = read<Recipient[]>(ADMIN.recipients, []);
    return Array.isArray(v) ? v : [];
}

export function addRecipient(name: string, handle: string): boolean {
    const row: Recipient = { id: `rc-${Date.now().toString(36)}`, name, handle };
    return write(ADMIN.recipients, recipientsList().concat([row]).slice(0, 200));
}

export function removeRecipient(id: string): boolean {
    return write(ADMIN.recipients, recipientsList().filter((r) => r.id !== id));
}
