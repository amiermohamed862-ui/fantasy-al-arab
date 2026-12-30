import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocalState } from '@instinct/files';
import { CLUBS } from './data';
import { CLUB_COLOR } from './clubColors';
import { CLUB_CREST } from './crests';
import { verifyKit } from './kitverify';
import { clearVisionKey, getVisionKey, setVisionKey, visionCheckFile, visionCheckBallImage, MODEL_USED, NOKEY_POLICY } from './visioncheck';
import { personCheck } from './personcheck';
import { fingerprint, sameImage, Fp } from './dupe';
import { serverCheck, ServerVerdict } from './checkapi';
// النصوص الثابتة بقت تتقرا من اللوحة: أي تعديل فيها بيظهر هنا على طول.
import { tx, isBlocked } from './adminstore';

// Club names as the coaches screen writes them, so both screens read the same.
const CLUB_LABEL: Record<string, string> = {
    ahly: 'الأهلي', zamalek: 'الزمالك', pyramids: 'بيراميدز', masry: 'المصري البورسعيدي',
    ceramica: 'سيراميكا كليوباترا', ittihad: 'الاتحاد السكندري', nbe: 'البنك الأهلي', enppi: 'الشرقية إنبي',
    smouha: 'سموحة', zed: 'زد', modern: 'مودرن سبورت', gaish: 'طلائع الجيش', gouna: 'الجونة',
    petrojet: 'منتخب السويس بتروجت', mokawloon: 'المقاولون العرب', mahalla: 'غزل المحلة',
    degla: 'وادي دجلة', qanah: 'القناة', asyut: 'بترول أسيوط', abouqir: 'أبو قير للأسمدة',
};
const labelOf = (id: string) => CLUB_LABEL[id] || CLUBS.find((c) => c.id === id)?.name || id;

type Design = { id: string; kind: 'kit' | 'ball'; club: string; title: string; at: number; likes: number; liked: boolean; image: string; fp?: Fp };
type Store = { items: Design[] };
const EMPTY: Store = { items: [] };

// تصميم الفحص رجّع عليه شك: بيقف هنا لحد ما صاحب الجهاز يراجعه بنفسه.
type Review = { id: string; kind: 'kit' | 'ball'; club: string; image: string; reason: string; at: number; fp?: Fp };
type ReviewStore = { items: Review[] };
const EMPTY_REVIEWS: ReviewStore = { items: [] };

// A full kit: shirt, shorts and both socks, so the upload reads as a whole
// uniform rather than a shirt alone.
const SHIRT = 'M21 5 L10 11 L5 20 L13 24 L13 30 L51 30 L51 24 L59 20 L54 11 L43 5 C40 10 24 10 21 5 Z';
const SHORTS = 'M15 32 L49 32 L49 45 L36 45 L34 37 L30 37 L28 45 L15 45 Z';
const SOCK_L = 'M18 47 L27 47 L27 60 L18 60 Z';
const SOCK_R = 'M37 47 L46 47 L46 60 L37 60 Z';

function hexLum(hex: string) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

// The uploaded photo is shown exactly as it is, whole and uncropped — and with
// nothing drawn on it: no crest, no badge, no watermark.
function PhotoFrame({ src, label }: { src: string; label: string }) {
    return <div className="fz-kp">
        <img loading="lazy" decoding="async" className="fz-kp-img" src={src} alt={label} />
    </div>;
}

function KitPhoto({ src, club }: { src: string; club: string }) {
    return <PhotoFrame src={src} label={`صورة طقم ${labelOf(club)}`} />;
}

function BallPhoto({ src }: { src: string }) {
    return <PhotoFrame src={src} label="كورة الدوري المصري" />;
}

// الصورة بتتقص مربعة من النص أوتوماتيك قبل أي حاجة — من غير ما نطلب من الفان حاجة.
function shrinkImage(file: File, max: number): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            if (Math.min(img.width, img.height) < 240) { URL.revokeObjectURL(url); reject(new Error('small')); return; }
            const side = Math.min(img.width, img.height);
            const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
            const k = Math.min(1, max / side);
            const out = Math.max(1, Math.round(side * k));
            const c = document.createElement('canvas');
            c.width = out; c.height = out;
            const ctx = c.getContext('2d');
            if (!ctx) { URL.revokeObjectURL(url); reject(new Error('canvas')); return; }
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out, out);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad')); };
        img.src = url;
    });
}

type ImgStats = { skin: number; flat: number; clusters: number; edge: number; noise: number };
const SAMPLE = 256;

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('load'));
        img.src = src;
    });
}

// Cheap statistics used by the ball check to spot a photographic scene.
function measure(img: HTMLImageElement): ImgStats | null {
    const c = document.createElement('canvas');
    c.width = SAMPLE; c.height = SAMPLE;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
    const px = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
    const n = SAMPLE * SAMPLE;
    const gray = new Float32Array(n);
    let flat = 0;
    for (let i = 0; i < n; i++) {
        const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
    for (let y = 1; y < SAMPLE - 1; y++) {
        for (let x = 1; x < SAMPLE - 1; x++) {
            const i = y * SAMPLE + x;
            if (Math.abs(gray[i] - gray[i - 1]) < 2 && Math.abs(gray[i] - gray[i + 1]) < 2
                && Math.abs(gray[i] - gray[i - SAMPLE]) < 2 && Math.abs(gray[i] - gray[i + SAMPLE]) < 2) flat++;
        }
    }
    const diffs: number[] = [];
    for (let y = 0; y < SAMPLE; y++) {
        for (let x = 0; x < SAMPLE - 1; x++) diffs.push(Math.abs(gray[y * SAMPLE + x + 1] - gray[y * SAMPLE + x]));
    }
    diffs.sort((a, b) => a - b);
    return { skin: 0, flat: flat / n, clusters: 0, edge: 0, noise: diffs[Math.floor(diffs.length / 2)] || 0 };
}

// --- سكرين شوت مرفوض ------------------------------------------------------
// طلب أمير ٣٠/١٢: مفيش سكرين شوت يتقبل في ابداع — لا في الكورة ولا في الطقم.
// السكرين شوت بيتعرف بحاجتين مش موجودين في صورة كاميرا حقيقية:
//   ١) نسبة أبعاد شاشة موبايل (طويلة) + مساحة كبيرة لونها مسطّح.
//   ٢) كمية حواف حادة كتير جوه مساحة مسطّحة (نص وواجهة وأزرار).
// صورة كورة/طقم بتصميم مسطّح نسبة أبعادها مش طويلة، فمش بتقع في الشرط الأول.
type ShotCheck = { shot: boolean; aspect: number; flat: number; edge: number; rows: number };

function screenshotCheck(img: HTMLImageElement): ShotCheck {
    const S = 300;
    const aspect = img.naturalHeight && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    if (!ctx) return { shot: false, aspect, flat: 0, edge: 0, rows: 0 };
    ctx.drawImage(img, 0, 0, S, S);
    const px = ctx.getImageData(0, 0, S, S).data;
    const gray = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    // نسبة البكسلات المسطّحة (اللي جنبها زيها بالظبط)
    let flat = 0;
    for (let y = 1; y < S - 1; y++) {
        for (let x = 1; x < S - 1; x++) {
            const i = y * S + x;
            if (Math.abs(gray[i] - gray[i - 1]) < 2 && Math.abs(gray[i] - gray[i + 1]) < 2
                && Math.abs(gray[i] - gray[i - S]) < 2 && Math.abs(gray[i] - gray[i + S]) < 2) flat++;
        }
    }
    flat /= S * S;
    // حواف قوية (نص/أزرار)
    let edge = 0;
    for (let y = 1; y < S - 1; y++) {
        for (let x = 1; x < S - 1; x++) {
            const i = y * S + x;
            if (Math.abs(gray[i] - gray[i + 1]) + Math.abs(gray[i] - gray[i + S]) > 70) edge++;
        }
    }
    edge /= S * S;
    // صفوف شبه موحّدة تمامًا (شرايط الواجهة)
    let rows = 0;
    for (let y = 0; y < S; y += 2) {
        let same = 0;
        for (let x = 1; x < S; x++) if (Math.abs(gray[y * S + x] - gray[y * S]) < 3) same++;
        if (same / (S - 1) >= 0.97) rows++;
    }
    rows /= Math.ceil(S / 2);
    const tall = aspect >= 1.85 && flat >= 0.5;
    const uiLike = flat >= 0.5 && edge >= 0.055;
    return { shot: tall || uiLike, aspect, flat, edge, rows };
}

function screenshotFile(file: File): Promise<ShotCheck> {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const r = screenshotCheck(img);
            URL.revokeObjectURL(url);
            resolve(r);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve({ shot: false, aspect: 1, flat: 0, edge: 0, rows: 0 });
        };
        img.src = url;
    });
}

// --- circle in a photo ---------------------------------------------------
// Scans for a large closed circular edge: the ball in a real photo sits on
// grass and a crowd, so the outline of the ball itself is the only reliable
// signal. The frame must also not be a flat screen (a chat screenshot has
// big uniform areas and a circle only by accident).
type CircleCheck = { ok: boolean; support: number; radius: number; ring: number; flat: number };

function circleGate(img: HTMLImageElement): CircleCheck {
    const S = 160;
    const none: CircleCheck = { ok: false, support: 0, radius: 0, ring: 0, flat: 1 };
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    if (!ctx) return none;
    // Fit the photo inside the square instead of squashing it: a circle in a
    // 4:3 photo turns into an ellipse if the frame is stretched, and the
    // outline stops matching.
    const fit = Math.min(S / Math.max(1, img.width), S / Math.max(1, img.height));
    const fw = Math.max(1, Math.round(img.width * fit));
    const fh = Math.max(1, Math.round(img.height * fit));
    ctx.fillStyle = '#7f7f7f';
    ctx.fillRect(0, 0, S, S);
    ctx.drawImage(img, Math.floor((S - fw) / 2), Math.floor((S - fh) / 2), fw, fh);
    const d = ctx.getImageData(0, 0, S, S).data;
    const n = S * S;
    const gray = new Float32Array(n);
    for (let p = 0; p < n; p++) {
        gray[p] = 0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2];
    }
    const edge = new Uint8Array(n);
    for (let y = 1; y < S - 1; y++) {
        for (let x = 1; x < S - 1; x++) {
            const i = y * S + x;
            const gx = gray[i + 1] - gray[i - 1];
            const gy = gray[i + S] - gray[i - S];
            if (gx * gx + gy * gy > 3600) edge[i] = 1;
        }
    }
    const near = new Uint8Array(n);
    for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
            if (!edge[y * S + x]) continue;
            for (let dy = -1; dy <= 1; dy++) {
                const yy = y + dy;
                if (yy < 0 || yy >= S) continue;
                for (let dx = -1; dx <= 1; dx++) {
                    const xx = x + dx;
                    if (xx < 0 || xx >= S) continue;
                    near[yy * S + xx] = 1;
                }
            }
        }
    }
    const K = 72;
    const ca = new Float32Array(K), sa = new Float32Array(K);
    for (let k = 0; k < K; k++) { ca[k] = Math.cos((2 * Math.PI * k) / K); sa[k] = Math.sin((2 * Math.PI * k) / K); }
    let support = 0, bcx = S / 2, bcy = S / 2, br = 0;
    for (let cy = 24; cy < 136; cy += 4) {
        for (let cx = 24; cx < 136; cx += 4) {
            for (let r = 14; r < 84; r += 2) {
                let hit = 0, tot = 0;
                for (let k = 0; k < K; k++) {
                    const x = Math.round(cx + ca[k] * r);
                    const y = Math.round(cy + sa[k] * r);
                    if (x < 0 || x >= S || y < 0 || y >= S) continue;
                    tot++;
                    if (near[y * S + x]) hit++;
                }
                if (tot < 66) continue;
                const sup = hit / tot;
                if (sup > support) { support = sup; bcx = cx; bcy = cy; br = r; }
            }
        }
    }
    let ringHit = 0;
    for (let k = 0; k < K; k++) {
        const read = (rad: number) => {
            const x = Math.min(S - 1, Math.max(0, Math.round(bcx + ca[k] * rad)));
            const y = Math.min(S - 1, Math.max(0, Math.round(bcy + sa[k] * rad)));
            const i = (y * S + x) * 4;
            return [d[i], d[i + 1], d[i + 2]];
        };
        const a = read(br - 4), b = read(br + 4);
        if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 60) ringHit++;
    }
    const ring = ringHit / K;
    const bins = new Uint32Array(512);
    for (let p = 0; p < n; p++) {
        const i = p * 4;
        const key = ((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5);
        bins[key]++;
    }
    let top = 0;
    for (let i = 0; i < 512; i++) if (bins[i] > top) top = bins[i];
    const flat = top / n;
    const ok = support >= 0.9 && br >= 16 && ring >= 0.5 && flat < 0.55;
    return { ok, support, radius: br, ring, flat };
}

// --- ball shape ----------------------------------------------------------
type BallCheck = { ok: boolean; aspect: number; fill: number; area: number; circ: number; noise: number; design?: boolean; circle?: number; radius?: number; ring?: number; flat?: number };

function ballShape(img: HTMLImageElement): BallCheck {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    const empty: BallCheck = { ok: false, aspect: 0, fill: 0, area: 0, circ: 0, noise: 0 };
    if (!ctx) return empty;
    ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data;
    const at = (x: number, y: number) => (y * S + x) * 4;
    // Background = the colour of the frame's border, spread inwards from the
    // edge only, so a dark pattern inside the ball is not mistaken for it.
    const key = (i: number) => ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const border: number[] = [];
    for (let x = 0; x < S; x++) { border.push(at(x, 0), at(x, S - 1)); }
    for (let y = 0; y < S; y++) { border.push(at(0, y), at(S - 1, y)); }
    const counts = new Map<number, number>();
    border.forEach((i) => { const kk = key(i); counts.set(kk, (counts.get(kk) || 0) + 1); });
    let mk = 0, mc = -1;
    counts.forEach((v, kk) => { if (v > mc) { mc = v; mk = kk; } });
    let br = 0, bg = 0, bb = 0, bn = 0;
    border.forEach((i) => { if (key(i) === mk) { br += d[i]; bg += d[i + 1]; bb += d[i + 2]; bn++; } });
    br /= bn || 1; bg /= bn || 1; bb /= bn || 1;
    const likeBg = new Uint8Array(S * S);
    for (let p = 0; p < S * S; p++) {
        const i = p * 4;
        likeBg[p] = (Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb)) <= 90 ? 1 : 0;
    }
    const bgMask = new Uint8Array(S * S);
    const queue: number[] = [];
    for (let x = 0; x < S; x++) {
        for (const y of [0, S - 1]) { const p = y * S + x; if (likeBg[p] && !bgMask[p]) { bgMask[p] = 1; queue.push(p); } }
    }
    for (let y = 0; y < S; y++) {
        for (const x of [0, S - 1]) { const p = y * S + x; if (likeBg[p] && !bgMask[p]) { bgMask[p] = 1; queue.push(p); } }
    }
    for (let qi = 0; qi < queue.length; qi++) {
        const p = queue[qi], x = p % S, y = (p - x) / S;
        const near = [x > 0 ? p - 1 : -1, x < S - 1 ? p + 1 : -1, y > 0 ? p - S : -1, y < S - 1 ? p + S : -1];
        for (const q of near) {
            if (q >= 0 && likeBg[q] && !bgMask[q]) { bgMask[q] = 1; queue.push(q); }
        }
    }
    const fg = new Uint8Array(S * S);
    for (let p = 0; p < S * S; p++) fg[p] = bgMask[p] ? 0 : 1;
    const seen = new Uint8Array(S * S);
    let bestArea = 0, bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
    const stack: number[] = [];
    for (let p0 = 0; p0 < S * S; p0++) {
        if (!fg[p0] || seen[p0]) continue;
        seen[p0] = 1; stack.length = 0; stack.push(p0);
        let area = 0, x0 = S, y0 = S, x1 = -1, y1 = -1;
        while (stack.length) {
            const p = stack.pop() as number;
            const x = p % S, y = (p - x) / S;
            area++;
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
            if (x > 0 && fg[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
            if (x < S - 1 && fg[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
            if (y > 0 && fg[p - S] && !seen[p - S]) { seen[p - S] = 1; stack.push(p - S); }
            if (y < S - 1 && fg[p + S] && !seen[p + S]) { seen[p + S] = 1; stack.push(p + S); }
        }
        if (area > bestArea) { bestArea = area; bx0 = x0; by0 = y0; bx1 = x1; by1 = y1; }
    }
    const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
    const area = bestArea / (S * S);
    const aspect = bh ? bw / bh : 0;
    const fill = bw && bh ? bestArea / (bw * bh) : 0;
    let perim = 0;
    for (let p = 0; p < S * S; p++) {
        if (!fg[p]) continue;
        const x = p % S, y = (p - x) / S;
        if (x === 0 || y === 0 || x === S - 1 || y === S - 1
            || !fg[p - 1] || !fg[p + 1] || !fg[p - S] || !fg[p + S]) perim++;
    }
    const circ = perim ? (4 * Math.PI * bestArea) / (perim * perim) : 0;
    const stats = measure(img);
    const noise = stats ? stats.noise : 0;
    const design = area > 0.15 && area < 0.95 && aspect >= 0.8 && aspect <= 1.25
        && fill >= 0.55 && fill <= 0.95 && circ >= 0.55 && noise < 0.9;
    // A real photo of a ball on grass is not a shape on a flat background, so
    // it gets a second route: look for a big, closed circle in the picture.
    const cg = circleGate(img);
    // A soft route: a round outline that is a bit broken (a hand or a foot
    // over the ball, a ball seen at an angle) still counts.
    const soft = cg.support >= 0.8 && cg.radius >= 14 && cg.flat < 0.55;
    const ok = design || cg.ok || soft;
    return { ok, aspect, fill, area, circ, noise, design, circle: cg.support, radius: cg.radius, ring: cg.ring, flat: cg.flat };
}

export type CrView = { v: 'home' } | { v: 'club'; club: string } | { v: 'balls' } | { v: 'review' };

// The way into the league-ball gallery: one bold button sitting right above
// the club crests on the Ibda3 screen.
function BallBanner({ count, onOpen }: { count: number; onOpen: () => void }) {
    return <button type="button" className="fz-ballbanner" onClick={onOpen}>
        <span className="fz-ballbanner-ico">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7.6 L16 10.4 L14.5 15 H9.5 L8 10.4 Z" />
                <path d="M12 3.2 V7.6 M4.1 9.9 L8 10.4 M19.9 9.9 L16 10.4 M7.4 19.4 L9.5 15 M16.6 19.4 L14.5 15" />
            </svg>
        </span>
        <span className="fz-ballbanner-txt">
            <span className="fz-ballbanner-t">ابداع الفانز لشكل كورة الدوري المصري</span>
            <span className="fz-ballbanner-s">{count ? `${count} تصميم كورة · دوس تشوفهم وتعمل لايك` : 'شوف تصاميم الكورة كلها واعمل لايك'}</span>
        </span>
        <span className="fz-ballbanner-arrow" aria-hidden="true">‹</span>
    </button>;
}

// Full picture of one design, with its like button, so a fan can look at the
// upload properly before voting on it.
function DesignViewer({ d, onLike, onClose }: { d: Design; onLike: () => void; onClose: () => void }) {
    return <div className="fz-view" role="dialog" aria-modal="true" aria-label={d.title} onClick={onClose}>
        <div className="fz-view-box" onClick={(e) => e.stopPropagation()}>
            <img loading="lazy" decoding="async" className="fz-view-img" src={d.image} alt={d.title} />
            <div className="fz-view-row">
                <span className="fz-view-title">{d.kind === 'kit' && !d.title.includes(labelOf(d.club)) ? `${d.title} · ${labelOf(d.club)}` : d.title}</span>
                <span className="fz-view-actions">
                    <button type="button" className="fz-cr-like" aria-pressed={d.liked} onClick={onLike}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 C5 15.5 3 12 3 8.8 C3 6.2 5 4.5 7.3 4.5 C9.2 4.5 11 5.6 12 7.4 C13 5.6 14.8 4.5 16.7 4.5 C19 4.5 21 6.2 21 8.8 C21 12 19 15.5 12 20.5 Z" /></svg>
                        <span>{d.likes}</span>
                    </button>
                    <button type="button" className="fz-view-close" onClick={onClose}>قفل</button>
                </span>
            </div>
        </div>
    </div>;
}

function DesignCard({ d, onLike, onDelete, showClub, onOpen }: { d: Design; onLike: () => void; onDelete: () => void; showClub?: boolean; onOpen?: () => void }) {
    return <article className="fz-cr-card">
        <button type="button" className="fz-cr-art" onClick={onOpen} aria-label={`اعرض ${d.title} بالكامل`}>
            {d.kind === 'kit' ? <KitPhoto src={d.image} club={d.club} /> : <BallPhoto src={d.image} />}
        </button>
        <div className="fz-cr-card-title">{d.title}</div>
        {showClub && d.kind === 'kit' ? <div className="fz-cr-card-club">{labelOf(d.club)}</div> : null}
        <div className="fz-cr-card-row">
            <button type="button" className="fz-cr-like" aria-pressed={d.liked} onClick={onLike}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 C5 15.5 3 12 3 8.8 C3 6.2 5 4.5 7.3 4.5 C9.2 4.5 11 5.6 12 7.4 C13 5.6 14.8 4.5 16.7 4.5 C19 4.5 21 6.2 21 8.8 C21 12 19 15.5 12 20.5 Z" /></svg>
                <span>{d.likes}</span>
            </button>
            <button type="button" className="fz-cr-del" onClick={onDelete}>حذف</button>
        </div>
    </article>;
}

// One upload box. The photo is only accepted once the club is picked, and it
// is always shown inside the kit or the ball, never as a loose photo.
// بيرجّع وصف المكان اللي الصورة موجودة فيه لو مرفوعة قبل كده، وإلا null.
type DupeHit = { where: string } | null;

function UploadCard({ kind, club, onPublish, onReview, findDupe }: {
    kind: 'kit' | 'ball';
    club?: string;
    onPublish: (d: Design) => void;
    onReview: (r: Review) => void;
    findDupe: (fp: Fp) => DupeHit;
}) {
    const [image, setImage] = useState('');
    const [err, setErr] = useState('');
    const [warn, setWarn] = useState('');
    const [done, setDone] = useState(false);
    // سبب الشك لو الفحص ما قدرش يتأكد من كل حاجة — الصورة وقتها بتروح «محتاج مراجعة».
    const [doubt, setDoubt] = useState('');
    const [sent, setSent] = useState<'' | 'gallery' | 'review'>('');
    // فحص الطقم: نتيجة واحدة بس — عدّى ولا مرفوض وليه.
    const [checked, setChecked] = useState(false);
    const [checking, setChecking] = useState(false);
    // مفتاح Gemini: بيتخزن على الجهاز بس. مش بيتبعت لأي حد ومش بيتكتب في الكود.
    // أنهي فحص اللي اشتغل على آخر صورة: موديل الرؤية ولا الفحص المحلي.
    const [which, setWhich] = useState<'' | 'vision' | 'local'>('');
    // لما مفيش مفتاح: الفحص المحلي بيشتغل، وبنقول إن الفحص الكامل محتاج مفتاح.
    const [needsKey, setNeedsKey] = useState(false);
    // اسم الموديل اللي رد فعلًا، عشان يظهر على الشاشة مش يتسجل في الكود بس.
    const [modelUsed, setModelUsed] = useState('');
    // نتيجة فحص السيرفر على آخر صورة (سيرفر ابداع هو الفحص النهائي).
    const [srv, setSrv] = useState<ServerVerdict | null>(null);
    const input = useRef<HTMLInputElement | null>(null);
    // بصمة الصورة اللي اتاختارت، بتتحسب مرة واحدة وقت الاختيار.
    const [fp, setFp] = useState<Fp | null>(null);
    const team = club || '';
    // Picking the club answers the "choose a club first" message, so drop it.
    useEffect(() => { if (club) setErr(''); }, [club]);

    // خطاف تشخيص: نفس دالة الفحص بالظبط، عشان نقدر نختبرها على اللايف من غير رفع.
    useEffect(() => { (window as any).__fzVerifyKit = verifyKit; }, []);
    // خطاف تاني: نفس فحص أمير بالظبط على أي ملف، بيرجع الرسالة والموديل والوقت.
    useEffect(() => { (window as any).__fzCheckKit = visionCheckFile; (window as any).__fzModel = () => MODEL_USED; }, []);
    // خطاف تالت: فحص السيرفر على طول، عشان نختبره من غير رفع.
    useEffect(() => { (window as any).__fzServerCheck = serverCheck; }, []);

    // Checks never stop a photo the user picked on purpose: a weak crest match
    // is only a note, and a ball that looks off can be pushed through.
    const pick = async (f: File | undefined) => {
        setErr(''); setWarn(''); setDone(false); setSent(''); setDoubt('');
        setChecked(false); setWhich(''); setNeedsKey(false); setModelUsed(''); setFp(null); setSrv(null);
        if (!f) return;
        if (!f.type.startsWith('image/')) { setErr('الملف ده مش صورة. ارفع صورة JPG أو PNG.'); return; }
        try {
            // السكرين شوت بيتفحص على الملف الأصلي قبل التصغير (التصغير بيقصّ مربع).
            const sc = await screenshotFile(f);
            (window as any).__fzShot = sc;
            if (sc.shot) {
                setErr('الصورة دي سكرين شوت — مش بنقبل سكرين شوت هنا. صوّر الكورة أو الطقم بالموبايل وارفع الصورة نفسها.');
                setImage('');
                if (input.current) input.current.value = '';
                return;
            }
            const url = await shrinkImage(f, 700);
            // نفس الصورة اترفعت قبل كده؟ بنوقف قبل أي فحص — مفيش داعي نبعتها للموديل تاني.
            const fpr = await fingerprint(url);
            setFp(fpr);
            if (isBlocked(fpr)) {
                setErr('الصورة دي محظورة من إدارة التطبيق — مش هتتقبل تاني.');
                setImage('');
                if (input.current) input.current.value = '';
                return;
            }
            const hit = findDupe(fpr);
            if (hit) {
                setErr(`الصورة دي مرفوعة قبل كده في ${hit.where} — مش هتتضاف تاني. ارفع صورة تانية.`);
                setImage('');
                if (input.current) input.current.value = '';
                return;
            }
            const img = await loadImage(url);
            if (kind === 'kit') {
                if (!club) { setErr('اختار النادي الأول قبل ما ترفع صورة الطقم.'); return; }
                // الفحص على الصورة زي ما هي: مفيش شعار بنضيفه، ومفيش حاجة بتعدي من غير فحص.
                setChecking(true);
                const v = await verifyKit(img, club, labelOf(club), labelOf);
                setChecking(false);
                (window as any).__fzKit = v.debug;
                setWhich(((v.debug as any)?.check as 'vision' | 'local') || 'local');
                setNeedsKey(Boolean((v.debug as any)?.needsKey));
                setModelUsed(String(((v.debug as any)?.vision?.model) || ''));
                if (!v.ok && v.doubt) {
                    // شك من الموديل: مش مخالفة — بتقف في «محتاج مراجعة».
                    setDoubt(v.doubt);
                    setChecked(true);
                    setImage(url);
                    return;
                }
                if (!v.ok) {
                    setErr(v.message || 'الصورة مش مقبولة.');
                    if (input.current) input.current.value = '';
                    return;
                }
                // الفحص المحلي مش بيعرف يقرا الكلام المتطبع جوه الصورة، فالصورة بتروح للمراجعة.
                const localDoubt = (((v.debug as any)?.check === 'local') && NOKEY_POLICY === 'review') ? tx('nokey.note') : '';
                // الفحص النهائي على سيرفر ابداع: هو اللي بيقول تنشر ولا تترفض ولا تروح للمراجعة.
                setChecking(true);
                const sv = await serverCheck(url, 'kit', club);
                setChecking(false);
                setSrv(sv);
                (window as any).__fzServer = sv;
                if (sv.decision === 'error') { setErr(sv.message); if (input.current) input.current.value = ''; return; }
                if (sv.decision === 'rejected') { setErr(sv.message || 'الصورة مش مقبولة.'); if (input.current) input.current.value = ''; return; }
                if (sv.decision === 'needs_review') {
                    setDoubt(sv.message || localDoubt || 'الصورة محتاجة مراجعة قبل ما تنشر.');
                    setChecked(true);
                    setImage(url);
                    return;
                }
                // السيرفر وافق: مفيش شك، والصورة بتنشر على طول.
                setDoubt('');
                setChecked(true);
            } else if (kind === 'ball') {
                // نفس ضوابط الطقم على الكورة: شكل كروي، مفيش شخص، مفيش ألفاظ، مفيش شعارات.
                const b = ballShape(img);
                (window as any).__fzDebug = b;
                if (!b.ok) {
                    if ((b.flat ?? 1) >= 0.5) {
                        // خلفية مسطّحة = شكل شاشة مش صورة كورة: مفيش استثناء ومفيش «ارفعها زي ما هي».
                        setErr('الصورة دي شكلها سكرين شوت مش صورة كورة — مش بنقبل سكرين شوت هنا. صوّر الكورة بالموبايل.');
                        setImage('');
                        if (input.current) input.current.value = '';
                        return;
                    }
                    setErr('الشكل مش كروي — لازم الكورة تبان دايرة واضحة في الصورة. جرّب صورة تانية.');
                    if (input.current) input.current.value = '';
                    return;
                }
                setChecking(true);
                const v = await visionCheckBallImage(img);
                setChecking(false);
                (window as any).__fzBall = v;
                setWhich(v.state === 'pass' ? 'vision' : 'local');
                setNeedsKey(v.state === 'nokey');
                setModelUsed(String(v.model || ''));
                if (v.state === 'reject' || v.state === 'error') {
                    setErr(v.message || 'الصورة مش مقبولة.');
                    if (input.current) input.current.value = '';
                    return;
                }
                if (v.state === 'unsure') {
                    setDoubt(v.reason || v.message || 'الفحص فيه شك في الصورة دي.');
                    setChecked(true);
                    setImage(url);
                    return;
                }
                let localDoubt = '';
                if (v.state === 'pass') {
                    localDoubt = '';
                } else {
                    // من غير مفتاح مفيش فحص بيفهم الصورة، فبنفحص الأشخاص محليًا والباقي بيتحول للمراجعة.
                    const who = await personCheck(img);
                    if (who === 'person') {
                        setErr('ممنوع يكون في أشخاص في الصورة. ارفع تصميم الكورة بس.');
                        if (input.current) input.current.value = '';
                        return;
                    }
                    localDoubt = NOKEY_POLICY === 'review' ? tx('nokey.note') : '';
                }
                // نفس الفحص النهائي على السيرفر للكورة.
                setChecking(true);
                const svb = await serverCheck(url, 'ball');
                setChecking(false);
                setSrv(svb);
                (window as any).__fzServer = svb;
                if (svb.decision === 'error') { setErr(svb.message); if (input.current) input.current.value = ''; return; }
                if (svb.decision === 'rejected') { setErr(svb.message || 'الصورة مش مقبولة.'); if (input.current) input.current.value = ''; return; }
                if (svb.decision === 'needs_review') {
                    setDoubt(svb.message || localDoubt || 'الصورة محتاجة مراجعة قبل ما تنشر.');
                    setChecked(true);
                    setImage(url);
                    return;
                }
                // السيرفر وافق: مفيش شك، والصورة بتنشر على طول.
                setDoubt('');
                setChecked(true);
            }
            setImage(url);
        } catch (e) {
            setErr((e as Error).message === 'small' ? 'الصورة صغيرة أوي. ارفع صورة أوضح من كده.' : 'الصورة دي مافتحتش. جرّب صورة تانية.');
        }
    };

    const ready = Boolean(image) && checked;

    const publish = () => {
        const isKit = kind === 'kit';
        if (!image) return;
        if (isKit && !ready) {
            setErr('الصورة لسه ما عدّتش الفحص. ارفع صورة تيشيرت وشورت وفيها شعار النادي اللي اخترته.');
            return;
        }
        const name = isKit ? `يونيفورم ${labelOf(team || '')}` : 'كورة الدوري المصري';
        const base = { kind, club: isKit ? (team || '') : 'league', title: name, at: Date.now(), image, fp: fp || undefined };
        if (doubt) {
            // فيها شك: مش بتدخل الجاليري على طول، بتروح لقائمة «محتاج مراجعة».
            onReview({ ...base, id: `r${Date.now()}${Math.floor(Math.random() * 1000)}`, reason: doubt });
            setSent('review');
        } else {
            onPublish({ ...base, id: `d${Date.now()}${Math.floor(Math.random() * 1000)}`, likes: 0, liked: false });
            setSent('gallery');
        }
        setDone(true);
    };

    return <div className="fz-cr-up">
        <label className="fz-cr-drop">
            {image
                ? <span className={kind === 'kit' ? 'fz-cr-prev' : 'fz-cr-prev fz-cr-prev-ball'}>
                    {kind === 'kit' ? <KitPhoto src={image} club={team || ''} /> : <BallPhoto src={image} />}
                </span>
                : <span className="fz-cr-drop-text">
                    {kind === 'kit' ? (team ? `ارفع صورة طقم ${labelOf(team)} كامل` : 'اختار النادي الأول من فوق') : 'ارفع صورة الكورة'}
                </span>}
            <input ref={input} type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {err ? <p className="fz-cr-err">{err}</p> : null}
        {kind === 'kit' && err && !image
            ? <button type="button" className="fz-cr-sec" onClick={() => { setErr(''); if (input.current) { input.current.value = ''; input.current.click(); } }}>غيّر الصورة</button>
            : null}
        {warn ? <p className="fz-cr-warn">{warn}</p> : null}
        {checking
            ? <p className="fz-cr-check">{kind === 'kit'
                ? `بنفحص الصورة… بنطابق شعار ${labelOf(team)} ونتأكد إن فيها تيشيرت وشورت ومفيش شخص.`
                : 'بنفحص الصورة… بنتأكد إن الشكل كروي، ومفيش شخص ولا ألفاظ ولا شعارات.'}</p>
            : null}
        {!checking && which
            ? <p className="fz-cr-key-note">{which === 'vision'
                ? `الفحص اللي اشتغل: موديل رؤية (Gemini${modelUsed ? ` · ${modelUsed}` : ''}).`
                : needsKey
                    ? 'الفحص اللي اشتغل: الفحص المحلي — الفحص الكامل (موديل رؤية) محتاج مفتاح Gemini تحت.'
                    : 'الفحص اللي اشتغل: الفحص المحلي.'}</p>
            : null}
        {srv && srv.decision === 'approved'
            ? <p className="fz-cr-key-note">{`اتفحصت على سيرفر ابداع ✓${srv.model ? ` · ${srv.model}` : ''}${typeof srv.ms === 'number' ? ` · ${(srv.ms / 1000).toFixed(1)} ث` : ''}`}</p>
            : null}
        {kind === 'kit' && image && checked && !doubt
            ? <p className="fz-cr-pass">{`الصورة عدّت الفحص ✓ — فيها شعار ${labelOf(team)}، وتيشيرت وشورت، ومفيش شخص ولا ألفاظ خارجة.`}</p>
            : null}
        {kind === 'kit' && image && checked && doubt
            ? <p className="fz-cr-warn">الصورة محتاجة مراجعة قبل ما تدخل الجاليري.</p>
            : null}
        {kind === 'ball' && image && checked
            ? <p className={doubt ? 'fz-cr-warn' : 'fz-cr-pass'}>{doubt
                ? 'الشكل كروي ✓ — بس الصورة محتاجة مراجعة قبل ما تدخل الجاليري.'
                : 'الكورة عدّت الفحص ✓ — كروية، ومفيش شخص ولا ألفاظ ولا شعارات أندية.'}</p>
            : null}

        {image
            ? <>
                <div className="fz-cr-actions">
                    <button type="button" className="fz-cr-sec" onClick={() => { setImage(''); setErr(''); setWarn(''); setDone(false); setSent(''); setDoubt(''); setFp(null); if (input.current) input.current.value = ''; }}>غيّر الصورة</button>
                    <button type="button" className="fz-cr-pub" disabled={kind === 'kit' && !(team && ready)} onClick={publish}>{done ? (sent === 'review' ? 'راحت للمراجعة ✓' : 'اتنشر ✓') : 'انشر'}</button>
                </div>
                {sent ? <p className={sent === 'review' ? 'fz-cr-warn' : 'fz-cr-pass'}>{sent === 'review'
                    ? 'راحت لقائمة «محتاج مراجعة» — مش في الجاليري لسه. راجعها من خطوة ٣ تحت.'
                    : (kind === 'kit' ? `اتنشر في جاليري ${labelOf(team || '')} ✓` : 'اتنشر في جاليري كورة الدوري المصري ✓')}</p> : null}
            </>
            : null}
        <p className="fz-cr-note">الصورة بتظهر زي ما هي بالكامل.</p>
        <p className="fz-cr-note">{kind === 'kit'
            ? 'الصورة بتتعرض زي ما هي بالظبط — مفيش أي شعار أو علامة بنضيفها. والفحص على الصورة نفسها: تيشيرت وشورت، وشعار النادي اللي اخترته فوق، ومفيش شخص. اللي مايعديش الفحص بيترفض وبيقولك السبب.'
            : 'بنتأكد إن شكلها كروي، ومفيش شخص ولا ألفاظ. شعار الاتحاد المصري لكرة القدم وشعار راعي الدوري (زي ORA) مسموحين، وشعارات الأندية (المصري والأجنبي) ممنوعة. اللي مايعديش الفحص بيترفض وبيقولك السبب، واللي فيه شك بيروح لقائمة «محتاج مراجعة».'}</p>
    </div>;
}

// بانل مفتاح Gemini — بيخص الطقم والكورة، فبيتعرض مرة واحدة في آخر خطوة الرفع.
function KeyPanel() {
    const [hasKey, setHasKey] = useState<boolean>(() => Boolean(getVisionKey()));
    const [keyDraft, setKeyDraft] = useState('');
    const [keyMsg, setKeyMsg] = useState('');
    return <div className="fz-cr-key">
        <p className="fz-cr-key-title">فحص بموديل رؤية (Gemini) — اختياري</p>
        {hasKey
            ? <>
                <p className="fz-cr-key-on">المفتاح متسجل على الجهاز ده ✓ — الفحص بيتم بموديل رؤية حقيقي.</p>
                <button type="button" className="fz-cr-sec" onClick={() => { clearVisionKey(); setHasKey(false); setKeyDraft(''); setKeyMsg('اتمسح. رجعنا للفحص المحلي.'); }}>امسح المفتاح</button>
            </>
            : <>
                <p className="fz-cr-key-note">من غير مفتاح، الفحص المحلي هو اللي شغال. لو حطيت مفتاح Gemini، الصورة بتتراجع بموديل رؤية بيفهم الصورة نفسها.</p>
                <label className="fz-cr-field">
                    <span className="fz-cr-label">مفتاح Gemini</span>
                    <input className="fz-cr-input" type="password" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)}
                        placeholder="الصق المفتاح هنا" autoComplete="off" spellCheck={false} />
                </label>
                <button type="button" className="fz-cr-sec" onClick={() => {
                    if (setVisionKey(keyDraft)) { setHasKey(true); setKeyDraft(''); setKeyMsg('اتحفظ على الجهاز ده بس — مش بيتبعت لأي حد.'); }
                    else setKeyMsg('المفتاح ده شكله مش كامل. الصقه كامل من Google AI Studio.');
                }}>احفظ المفتاح</button>
            </>}
        {keyMsg ? <p className="fz-cr-key-note">{keyMsg}</p> : null}
        <p className="fz-cr-key-note">المفتاح بيتخزن في المتصفح ده بس، ومابيتكتبش في الكود ولا في أي ملف بننشره.</p>
        <p className="fz-cr-key-note">{tx('privacy.line')}</p>
    </div>;
}

// الشاشة بقت متحكَّم فيها من App عشان التنقّل يدخل تاريخ المتصفح:
// كل شاشة فرعية (كورة الدوري، محتاج مراجعة، تصميمات نادي، صورة مفتوحة) بتتضاف للتاريخ،
// وزرار الرجوع بياخد خطوة واحدة لورا (onBack) بدل ما يقفل التطبيق.
export function CreativeScreen({ view, onView, openId, onOpen, onBack }: {
    view: CrView;
    onView: (v: CrView) => void;
    openId: string | null;
    onOpen: (id: string) => void;
    onBack: () => void;
}) {
    // إصدار جديد من التخزين: محتوى ابداع القديم (تصاميم ولايكات) بيتشال أول ما الشاشة تفتح.
    const [stored, setStored, savedState] = useLocalState('fantasy-arab.designs.v2', EMPTY);
    useEffect(() => { try { window.localStorage.removeItem('fantasy-arab.designs.v1'); } catch (e) { /* التخزين مقفول */ } }, []);
    const savedMsg = (savedState as any)?.message as string | undefined;
    const [mem, setMem] = useState<Store | null>(null);
    const [club, setClub] = useState('');
    const items = (mem || stored).items || [];
    const update = (fn: (list: Design[]) => Design[]) => { const next = { items: fn(items) }; setMem(next); setStored(next); };
    const like = (id: string) => update((l) => l.map((d) => d.id === id ? { ...d, liked: !d.liked, likes: Math.max(0, d.likes + (d.liked ? -1 : 1)) } : d));
    const remove = (id: string) => update((l) => l.filter((d) => d.id !== id));
    const add = (d: Design) => update((l) => [d, ...l]);
    // قائمة «محتاج مراجعة»: بتشوف الرفع اللي على الجهاز/المتصفح ده بس — مفيش سيرفر.
    const [storedReviews, setStoredReviews] = useLocalState('fantasy-arab.reviews.v1', EMPTY_REVIEWS);
    const [rmem, setRmem] = useState<ReviewStore | null>(null);
    const reviewItems = (rmem || storedReviews).items || [];
    const rupdate = (fn: (l: Review[]) => Review[]) => { const next = { items: fn(reviewItems) }; setRmem(next); setStoredReviews(next); };
    const addReview = (r: Review) => rupdate((l) => [r, ...l]);
    const rejectReview = (id: string) => rupdate((l) => l.filter((r) => r.id !== id));
    const acceptReview = (r: Review) => {
        add({
            id: `d${Date.now()}${Math.floor(Math.random() * 1000)}`, kind: r.kind, club: r.club,
            title: r.kind === 'kit' ? `يونيفورم ${labelOf(r.club)}` : 'كورة الدوري المصري',
            at: Date.now(), likes: 0, liked: false, image: r.image,
        });
        rejectReview(r.id);
    };
    const top = [...items].sort((a, b) => b.likes - a.likes || b.at - a.at);
    const kits = top.filter((d) => d.kind === 'kit');
    const balls = top.filter((d) => d.kind === 'ball');
    const mine = club ? kits.filter((d) => d.club === club) : [];
    const counts: Record<string, number> = {};
    kits.forEach((d) => { counts[d.club] = (counts[d.club] || 0) + 1; });

    // منع التكرار: بنقارن بصمة الصورة الجديدة بكل اللي في الجاليريتين وبقائمة المراجعة.
    const findDupe = (f: Fp): DupeHit => {
        const inGallery = items.find((d) => sameImage(d.fp, f));
        if (inGallery) {
            return { where: inGallery.kind === 'kit' ? `جاليري ${labelOf(inGallery.club)}` : 'جاليري كورة الدوري المصري' };
        }
        const inReview = reviewItems.find((r) => sameImage(r.fp, f));
        if (inReview) return { where: 'قائمة «محتاج مراجعة»' };
        return null;
    };

    // التصاميم القديمة (قبل منع التكرار) ملهاش بصمة — بنحسبها مرة واحدة عشان المقارنة تشملها.
    const backfilled = useRef(false);
    useEffect(() => {
        if (backfilled.current) return;
        backfilled.current = true;
        const oldD = items.filter((d) => !d.fp);
        const oldR = reviewItems.filter((r) => !r.fp);
        if (oldD.length === 0 && oldR.length === 0) return;
        let alive = true;
        (async () => {
            const dfp: Record<string, Fp> = {};
            for (const d of oldD) dfp[d.id] = await fingerprint(d.image);
            const rfp: Record<string, Fp> = {};
            for (const r of oldR) rfp[r.id] = await fingerprint(r.image);
            if (!alive) return;
            if (Object.keys(dfp).length) update((l) => l.map((d) => (dfp[d.id] ? { ...d, fp: dfp[d.id] } : d)));
            if (Object.keys(rfp).length) rupdate((l) => l.map((r) => (rfp[r.id] ? { ...r, fp: rfp[r.id] } : r)));
        })();
        return () => { alive = false; };
    }, [items, reviewItems]);

    const openD = openId ? items.find((d) => d.id === openId) : undefined;
    const viewer = openD ? <DesignViewer d={openD} onLike={() => like(openD.id)} onClose={onBack} /> : null;

    const bar = (title: string, back?: boolean) => <div className="fz-screen-bar">
        <span className="fz-screen-title">{title}</span>
        {back ? <button type="button" className="fz-cr-back" onClick={() => onBack()}>رجوع</button> : null}
    </div>;

    if (view.v === 'balls') {
        return <div className="fz-screen fz-cr">
            {bar('كورة الدوري المصري', true)}
            <p className="fz-cr-note">كل تصاميم كورة الدوري المصري اللي اترفعت. دوس على أي صورة تشوفها كاملة، واللايك من هنا.</p>
            {balls.length
                ? <div className="fz-cr-grid">
                    {balls.map((d) => <DesignCard key={d.id} d={d} onLike={() => like(d.id)} onDelete={() => remove(d.id)} onOpen={() => onOpen(d.id)} />)}
                </div>
                : <p className="fz-empty-note">مفيش تصاميم كورة لسه. ارفع واحدة من شاشة ابداع.</p>}
            {viewer}
        </div>;
    }

    if (view.v === 'review') {
        return <div className="fz-screen fz-cr">
            {bar('محتاج مراجعة', true)}
            <p className="fz-cr-note">{tx('review.n1')}</p>
            <p className="fz-cr-note">{tx('review.n2')}</p>
            {reviewItems.length
                ? <div className="fz-rv-list">
                    {reviewItems.map((r) => <article key={r.id} className="fz-rv-card">
                        <img decoding="async" className="fz-rv-img" src={r.image} alt="" />
                        <div className="fz-rv-body">
                            <div className="fz-rv-kind">{r.kind === 'kit' ? `طقم · ${labelOf(r.club)}` : 'كورة الدوري المصري'}</div>
                            <p className="fz-rv-reason">{r.reason}</p>
                            <div className="fz-rv-row">
                                <button type="button" className="fz-rv-ok" onClick={() => acceptReview(r)}>قبول</button>
                                <button type="button" className="fz-rv-no" onClick={() => rejectReview(r.id)}>رفض</button>
                            </div>
                        </div>
                    </article>)}
                </div>
                : <p className="fz-empty-note">مفيش حاجة محتاجة مراجعة دلوقتي.</p>}
        </div>;
    }

    if (view.v === 'club') {
        const c = view.club;
        const list = top.filter((d) => d.club === c && d.kind === 'kit');
        return <div className="fz-screen fz-cr">
            {bar(labelOf(c), true)}
            <p className="fz-cr-note">تصميمات الفانز للنادي ده. دوس على أي صورة تشوفها بالكامل، والرفع من شاشة ابداع بس.</p>
            {list.length
                ? <div className="fz-cr-grid">
                    {list.map((d) => <DesignCard key={d.id} d={d} onLike={() => like(d.id)} onDelete={() => remove(d.id)} onOpen={() => onOpen(d.id)} />)}
                </div>
                : <p className="fz-empty-note">مفيش تصميمات للنادي ده لسه. ارفع واحد من شاشة ابداع.</p>}
            {viewer}
        </div>;
    }

    return <div className="fz-screen fz-cr">
        {bar('ابداع')}

        <p className="fz-cr-note">{tx('home.n')}</p>
        {savedMsg ? <p className="fz-cr-note fz-cr-savedmsg">{savedMsg}</p> : null}
        <div className="fz-cr-season">
            <b>موسم 2026/2027</b>
            <span>الإعجابات مفتوحة لحد نهاية الموسم، والتصميم الأكثر إعجاباً هو اللي يتتوّج.</span>
        </div>

        <div className="fz-cr-tips">
            <p className="fz-cr-tips-h">{tx('tips.h')}</p>
            <ol className="fz-cr-tips-list">
                <li>{tx('tip.1')}</li>
                <li>{tx('tip.2')}</li>
                <li>{tx('tip.3')}</li>
                <li>{tx('tip.4')}</li>
                <li>{tx('tip.5')}</li>
                <li>{tx('tip.6')}</li>
            </ol>
        </div>

        <button type="button" className="fz-cr-sec fz-cr-reviewbtn" onClick={() => onView({ v: 'review' })}>
            {`محتاج مراجعة (${reviewItems.length})`}
        </button>
        <p className="fz-cr-note">قائمة «محتاج مراجعة» بتشوف الرفع اللي على الجهاز ده بس — مفيش سيرفر، فمش بتشوف رفع الفانز من أجهزتهم التانية.</p>

        <section className="fz-cr-sec">
            <h2 className="fz-cr-sec-h">يونيفورم النادي</h2>
            <p className="fz-cr-sub">اختار النادي الأول، وبعدين ارفع صورة الطقم كامل (تيشيرت وشورت وشراب) من الموبايل.</p>
            <div className="fz-cr-clubchips">
                {CLUBS.map((c) => <button type="button" key={c.id} className="fz-cr-chip" aria-pressed={club === c.id}
                    onClick={() => setClub(c.id)}>
                    <span className="fz-cr-chip-crest">{CLUB_CREST[c.id] ? <img loading="lazy" decoding="async" src={CLUB_CREST[c.id]} alt="" /> : <i style={{ background: CLUB_COLOR[c.id] || '#585254' }} />}</span>
                    {labelOf(c.id)}
                </button>)}
            </div>
            <UploadCard key="kit" kind="kit" club={club || undefined} onPublish={add} onReview={addReview} findDupe={findDupe} />
            <KeyPanel />
        </section>

        <section className="fz-cr-sec">
            <h2 className="fz-cr-sec-h">كورة الدوري المصري</h2>
            <p className="fz-cr-sub">ارفع صورة الكورة، والصورة بتظهر زي ما هي بالكامل — مش محتاجة تختار نادي.</p>
            <UploadCard key="ball" kind="ball" onPublish={add} onReview={addReview} findDupe={findDupe} />
            <p className="fz-cr-note">تصاميم الكورة بتتحفظ جوه «ابداع الفانز لشكل كورة الدوري المصري» تحت، ومش بتظهر في أي مكان تاني.</p>
        </section>

        <BallBanner count={balls.length} onOpen={() => onView({ v: 'balls' })} />

        <h2 className="fz-cr-h">ابداع الفانز لملابس الأندية</h2>
        <div className="fz-cr-clubs">
            {CLUBS.map((c) => <button type="button" key={c.id} className="fz-cr-club" onClick={() => onView({ v: 'club', club: c.id })}>
                <span className="fz-cr-club-crest">{CLUB_CREST[c.id] ? <img loading="lazy" decoding="async" src={CLUB_CREST[c.id]} alt="" /> : <i style={{ background: CLUB_COLOR[c.id] || '#585254' }} />}</span>
                <span className="fz-cr-club-name">{labelOf(c.id)}</span>
                <span className="fz-cr-club-count">{counts[c.id] ? `${counts[c.id]} تصميم` : 'فاضي'}</span>
            </button>)}
        </div>

        {viewer}
    </div>;
}
