// ===== نسخة الفانز (v2) =====
// الباندل ده مفيهوش أي مفتاح ولا أي فحص محلي بموديل رؤية ولا أي نداء لجوجل.
// القرار الوحيد اللي بيحدد تنشر ولا تترفض هو رد سيرفر ابداع (POST /check).
export type LocalNote = { kind: 'reject' | 'review'; text: string } | null;

export async function localKitCheck(): Promise<LocalNote> { return null; }
export async function localBallCheck(): Promise<LocalNote> { return null; }

// مفيش بانل مفتاح في نسخة الفانز خالص.
export function KeyPanel() { return null; }
