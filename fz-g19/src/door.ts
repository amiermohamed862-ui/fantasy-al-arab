// ===== باب أمير الاحتياطي: ٤ أرقام مربوطين بجهازه =====
// قاعدة أمنية ثابتة: الباب ده بيفتح **جلسة صاحب الجهاز بس** — مش بياخد أي صلاحية
// أدمن، ومش بيفتح بيانات حد تاني، ومش بديل عن الدخول بجوجل/فيسبوك.
// لو يوم من الأيام احتاج يفتح أي حاجة إدارية، البوابة الحقيقية تبقى قاعدة Firestore
// مربوطة بـuid (شوف firestore.rules)، والرقم يفضل مجرد راحة على جهازه هو.
// الرقم بيتحفظ كبصمة (PBKDF2)، وجنبها هوية الجهاز اللي اتسجّل عليه.
// التحقق بيقبل بس على نفس الجهاز؛ من أي جهاز تاني بيرفض من غير ما يعدّ محاولات.
// التخزين هنا بس: على الجهاز (localStorage) دلوقتي. لما يتركّب Firebase، نفس
// السجل بيتحفظ في مستند حسابه والتحقق يبقى في Cloud Function — نفس الدوال،
// جسم تاني، والشاشة ماتتغيّرش.

const DEVICE_KEY = 'fantasy-arab.device.v1';
const DOOR_KEY = 'fantasy-arab.door.v1';
const TRY_KEY = 'fantasy-arab.door.tries.v1';
const OPEN_KEY = 'fantasy-arab.door.open.v1';
const ITERATIONS = 120000;
const MAX_TRIES = 5;
const COOL_MS = 30000;

export type Device = { id: string; label: string; at: number };
export type Door = { salt: string; hash: string; deviceId: string; deviceLabel: string; at: number; weak?: boolean; ownerName?: string };
export type DoorState = 'ok' | 'wrong' | 'other-device' | 'not-set' | 'locked';

function hex(n: number): string {
    const b = new Uint8Array(n);
    const c = (window.crypto || {} as Crypto);
    if (c.getRandomValues) c.getRandomValues(b);
    else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    let s = '';
    for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
    return s;
}

function read<T>(key: string): T | null {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) as T : null;
    } catch (e) { return null; }
}

function write(key: string, value: unknown): void {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* مقفول */ }
}

// اسم مقروء للجهاز، بيتعرض في شاشة الباب بس (مش جزء من التحقق).
export function deviceLabel(): string {
    const ua = navigator.userAgent || '';
    const android = /Android\s+([\d.]+)/.exec(ua);
    const ios = /(iPhone|iPad)/.test(ua);
    const brand = /;\s*([A-Za-z0-9 _-]+)\s+Build\//.exec(ua);
    const browser = /Firefox\//.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'متصفح';
    const os = ios ? 'iPhone' : android ? `أندرويد ${android[1]}` : /Windows/.test(ua) ? 'ويندوز' : /Mac OS/.test(ua) ? 'ماك' : 'جهاز';
    const model = brand && brand[1].trim() && brand[1].trim() !== 'Linux' ? `${brand[1].trim()} · ` : '';
    return `${model}${os} · ${browser}`;
}

// هوية الجهاز: بتتعمل أول مرة وبتفضل في تخزين التطبيق على الجهاز ده.
export function device(): Device {
    const saved = read<Device>(DEVICE_KEY);
    if (saved && saved.id) return saved;
    const d: Device = { id: hex(16), label: deviceLabel(), at: Date.now() };
    write(DEVICE_KEY, d);
    return d;
}

export function loadDoor(): Door | null {
    const d = read<Door>(DOOR_KEY);
    if (!d || !d.hash || !d.deviceId) return null;
    return d;
}

export function clearDoor(): void {
    try { window.localStorage.removeItem(DOOR_KEY); } catch (e) { /* مقفول */ }
    closeSession();
}

// الباب بيفتح مرة في الجلسة: مع كل فتحة جديدة للتطبيق بيرجع يقفل.
export function doorOpen(): boolean {
    try { return window.sessionStorage.getItem(OPEN_KEY) === '1'; } catch (e) { return false; }
}

export function openSession(): void {
    try { window.sessionStorage.setItem(OPEN_KEY, '1'); } catch (e) { /* مقفول */ }
}

export function closeSession(): void {
    try { window.sessionStorage.removeItem(OPEN_KEY); } catch (e) { /* مقفول */ }
}

// ── البصمة ──────────────────────────────────────────────────────
function toB64(bytes: Uint8Array): string {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
}

function fromB64(s: string): Uint8Array {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

async function pbkdf2(pin: string, salt: Uint8Array): Promise<string | null> {
    try {
        const subtle = (window.crypto || {} as Crypto).subtle;
        if (!subtle) return null;
        const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
        const bits = await subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, key, 256);
        return toB64(new Uint8Array(bits));
    } catch (e) { return null; }
}

// احتياطي لما crypto.subtle ميكونش متاح (صفحة على http مش آمن). بنعلّمها weak.
function weakHash(pin: string, salt: string): string {
    let h = 2166136261;
    const s = `${salt}:${pin}`;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return `w${h.toString(16)}`;
}

// ── التسجيل والتحقق ────────────────────────────────────────────
export async function registerDoor(pin: string, ownerName?: string): Promise<Door> {
    const salt = hex(16);
    const hash = await pbkdf2(pin, fromB64(salt));
    const d = device();
    const door: Door = hash
        ? { salt, hash, deviceId: d.id, deviceLabel: d.label, at: Date.now(), ownerName }
        : { salt, hash: weakHash(pin, salt), deviceId: d.id, deviceLabel: d.label, at: Date.now(), weak: true, ownerName };
    write(DOOR_KEY, door);
    write(TRY_KEY, { n: 0, until: 0 });
    return door;
}

function tries(): { n: number; until: number } {
    const t = read<{ n: number; until: number }>(TRY_KEY);
    return t && typeof t.n === 'number' ? t : { n: 0, until: 0 };
}

export function lockedForMs(): number {
    const t = tries();
    return t.until > Date.now() ? t.until - Date.now() : 0;
}

export async function checkDoor(pin: string): Promise<DoorState> {
    const door = loadDoor();
    if (!door) return 'not-set';
    const t = tries();
    if (t.until > Date.now()) return 'locked';
    // الجهاز الأول: لو مش جهازه، مفيش محاولات بتتحسب أصلًا.
    if (door.deviceId !== device().id) return 'other-device';
    const hash = door.weak ? weakHash(pin, door.salt) : await pbkdf2(pin, fromB64(door.salt));
    if (hash && hash === door.hash) {
        write(TRY_KEY, { n: 0, until: 0 });
        return 'ok';
    }
    const n = t.n + 1;
    if (n >= MAX_TRIES) { write(TRY_KEY, { n: 0, until: Date.now() + COOL_MS }); return 'locked'; }
    write(TRY_KEY, { n, until: 0 });
    return 'wrong';
}

export function triesLeft(): number {
    return Math.max(0, MAX_TRIES - tries().n);
}

export { MAX_TRIES, COOL_MS };
