// صورة الإشعار الكبيرة (big picture) — بتترسم في المتصفح بالتصميم المختار:
// بانر عريض ٢:١ بألوان النادي، شعارات، النتيجة بحجم كبير، الدقيقة والهداف.
// التصميم الحالي = «تصميم ١» (بانر بألوان النادي). تبديله لتصميم تاني = تغيير الرسم هنا بس.
import type { MatchAlert } from './alerts';
import { CLUB_COLOR } from './clubColors';
import { CLUB_CREST } from './crests';
import { CLUBS } from './data';

const W = 720;
const H = 360;

function clubOf(name: string): { id: string; color: string; crest: string | null } {
    const clean = (name || '').trim();
    const hit = CLUBS.find((c) => c.name === clean) || CLUBS.find((c) => clean.indexOf(c.name) >= 0);
    const id = hit ? hit.id : '';
    const color = (id && CLUB_COLOR[id]) || '#2a2f38';
    const crest = (id && CLUB_CREST[id]) || null;
    return { id, color, crest };
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
    return new Promise((res) => {
        try {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = () => res(im);
            im.onerror = () => res(null);
            im.src = src;
        } catch (e) { res(null); }
    });
}

function withAlpha(hex: string, a: number): string {
    const h = hex.replace('#', '');
    const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(n.slice(0, 2), 16) || 0;
    const g = parseInt(n.slice(2, 4), 16) || 0;
    const b = parseInt(n.slice(4, 6), 16) || 0;
    return `rgba(${r},${g},${b},${a})`;
}

// بيرجع data URL جاهز لخانة image في الإشعار. لو الرسم فشل بيرجع '' (الإشعار يطلع نص بس).
export async function bannerFor(a: MatchAlert): Promise<string> {
    if (typeof document === 'undefined') return '';
    try {
        const [home, away] = a.teams.split('×').map((s) => s.trim());
        const h = clubOf(home || '');
        const w = clubOf(away || '');
        const [imH, imA] = await Promise.all([h.crest ? loadImg(h.crest) : Promise.resolve(null), w.crest ? loadImg(w.crest) : Promise.resolve(null)]);

        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d');
        if (!g) return '';
        g.direction = 'rtl';

        // خلفية بألوان الناديين
        const grad = g.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, h.color);
        grad.addColorStop(0.55, withAlpha(h.color, 0.92));
        grad.addColorStop(1, w.color === '#ffffff' ? '#1b1f26' : w.color);
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);

        // لمعة خفيفة فوق
        const glow = g.createRadialGradient(W * 0.82, -40, 20, W * 0.82, -40, 380);
        glow.addColorStop(0, 'rgba(255,255,255,0.28)');
        glow.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, W, H);

        // شعارات
        // الصفحة عربية (RTL): نادي البيت على اليمين، والضيف على الشمال،
        // والنتيجة «١ × ٢» بتتقري من اليمين للشمال — نفس ترتيب الكروت في التطبيق.
        if (imH) g.drawImage(imH, W - 138, H / 2 - 52, 104, 104);
        if (imA) g.drawImage(imA, 34, H / 2 - 52, 104, 104);

        // النتيجة: بنرسم الرقمين لوحدهم (يمين = البيت، شمال = الضيف) عشان مفيش لبس في اتجاه الأرقام.
        const parts = (a.score || '').split(/[^0-9\u0660-\u0669]+/).filter((x) => x !== '');
        const hs = parts[0] || '';
        const as = parts[1] || '';
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.font = '800 86px Readex, "Noto Sans Arabic", sans-serif';
        g.fillText(hs, W / 2 + 78, H / 2 + 20);
        g.fillText(as, W / 2 - 78, H / 2 + 20);
        g.font = '700 54px Readex, "Noto Sans Arabic", sans-serif';
        g.fillStyle = 'rgba(255,255,255,0.85)';
        g.fillText('×', W / 2, H / 2 + 12);

        // أسماء الناديين: البيت يمين، الضيف شمال
        g.font = '600 22px Readex, "Noto Sans Arabic", sans-serif';
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.textAlign = 'right';
        g.fillText(home || '', W - 26, H / 2 + 58);
        g.textAlign = 'left';
        g.fillText(away || '', 26, H / 2 + 58);

        // شارة الدقيقة
        if (a.kind === 'goal' && a.line) {
            g.font = '700 20px Readex, "Noto Sans Arabic", sans-serif';
            const txt = a.line;
            const tw = g.measureText(txt).width + 34;
            g.fillStyle = 'rgba(0,0,0,0.34)';
            const bx = W / 2 - tw / 2, by = 20;
            if (typeof g.roundRect === 'function') { g.beginPath(); g.roundRect(bx, by, tw, 38, 19); g.fill(); }
            else g.fillRect(bx, by, tw, 38);
            g.fillStyle = '#d4ff3f';
            g.fillText(txt, W / 2, by + 26);
        }

        // عنوان صغير فوق
        g.textAlign = 'right';
        g.font = '700 18px Readex, "Noto Sans Arabic", sans-serif';
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillText('فانتزي العرب', W - 22, 34);

        return cv.toDataURL('image/png');
    } catch (e) {
        return '';
    }
}
