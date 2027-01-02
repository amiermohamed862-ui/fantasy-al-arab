#!/usr/bin/env node
// ===== حارس الارتجاع (regressions) =====
// كل مشكلة حصلت في التطبيق واتصلحت ليها مدخل في REGRESSIONS.md وفحص هنا.
// الفحص بيشتغل بعد البيلد وقبل أي نشر (خطوة في daily.yml)، ولو واحد فشل
// الـworkflow بيفشل ومفيش نشر بيحصل. مفيش شبكة ومفيش متصفح: قراءة ملفات بس.
//
// تشغيل: npm run verify:regressions   (أو: node scripts/verify-regressions.mjs)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
const src = path.join(root, 'fz-g19/src');
const read = (p) => readFileSync(p, 'utf8');
const srcFile = (n) => read(path.join(src, n));
const distFiles = () => readdirSync(dist).filter((f) => f.endsWith('.js'));

const results = [];
function check(id, title, fn) {
    try {
        const note = fn();
        results.push({ id, title, ok: true, note: note || '' });
    } catch (e) {
        results.push({ id, title, ok: false, note: e.message });
    }
}
function must(cond, msg) { if (!cond) throw new Error(msg); }

// ── R1: السحب-للتحديث كان بياكل السحب جوه اللوحة (شكوى أمير ١/١) ──
check('R1', 'السحب-للتحديث مبيلمسش السحب جوه أي طبقة فوق الشاشة', () => {
    const r = srcFile('refresh.tsx');
    must(/OVERLAY_SEL/.test(r), 'refresh.tsx: مفيش OVERLAY_SEL');
    must(/inOverlay\(e\.target\)/.test(r), 'refresh.tsx: onStart/onMove مش بيتأكدوا من الطبقات');
    must(r.includes('.fz-adm-wrap'), 'refresh.tsx: قايمة الطبقات مفيهاش لوحة التحكم');
    const startBlock = r.slice(r.indexOf('const onStart'), r.indexOf('const onMove'));
    must(startBlock.includes('inOverlay'), 'refresh.tsx: onStart مش بيمنع نفسه جوه الطبقات');
    return 'onStart + onMove بيقفلوا على .fz-adm-wrap/.fz-bio-veil/[role=dialog]';
});

// ── R2: الضغطة المطولة في نسخة ٢ كانت بتفتح شاشة باسورد اللوحة ──
check('R2', 'نسخة ٢: الضغطة المطولة متفتحش أي حاجة ومفيش كود لوحة في باندلها', () => {
    const app = srcFile('App.tsx');
    must(!/else\s+setAdminOpen\(true\)/.test(app), 'App.tsx: لسه فيه else setAdminOpen(true) في الضغطة المطولة');
    must(/__OWNER__\s*\n?\s*\?\s*lazyScreen\(\(\) => import\('\.\/Admin'\)/.test(app) || app.includes('const AdminGate = __OWNER__'),
        'App.tsx: import لوحة التحكم مش محروس بـ__OWNER__');
    const banned = ['fz-adm-gate', 'fz-bio-tap', 'لوحة التحكم', 'fantasy-arab.admin.ads.v1', 'isUserVerifyingPlatformAuthenticatorAvailable'];
    // ملفات الفانز بس — control.*.js هو باندل نسخة ١ ومسموح له.
    const fanFiles = distFiles().filter((f) => !/^control\.[A-Za-z0-9]+\.js$/.test(f));
    for (const f of fanFiles) {
        const t = read(path.join(dist, f));
        for (const b of banned) must(!t.includes(b), `باندل الفانز ${f} فيه «${b}»`);
    }
    return 'مفيش أي كود لوحة/بصمة/إعلانات في ملفات الفانز';
});

// ── R3: نسخة ١ لازم تفضل شايلة مدخلها (البصمة واللوحة) ──
check('R3', 'نسخة ١ لسه فيها شاشة البصمة ولوحة التحكم', () => {
    const ctl = distFiles().find((f) => /^control\.[A-Za-z0-9]+\.js$/.test(f));
    must(ctl, 'مفيش control.*.js في البيلد');
    const t = read(path.join(dist, ctl));
    must(t.includes('fz-lk-'), 'باندل المالك مفيهوش قفل اللوحة (بصمة + باسورد)');
    must(t.includes('fz-lk-must'), 'قفل اللوحة بلا السطر اللي بيقول إن الباسورد والبصمة مع بعض');
    must(t.includes('fz-lk-step'), 'الاسترجاع بلا خطوتين البصمة (بصمة ١ / بصمة ٢)');
    must(t.includes('fz-lk-fp-txt'), 'البصمة رجعت رسم جوه الخانة بدل الكلمة (طلب أمير ١/١: شيل الرسم)');
    must(t.includes('fz-adm-gate'), 'باندل المالك مفيهوش لوحة التحكم');
    return `${ctl}: البصمة واللوحة موجودين`;
});

// ── R4: الشاشة البيضاء (esbuild كان بيولّد React.createElement والملفات مش مستوردة React) ──
check('R4', 'الشاشة مش بتقع: jsx automatic + باندل حقيقي + داتا محمّلة', () => {
    const b = read(path.join(root, 'web/build.mjs'));
    must((b.match(/jsx: 'automatic'/g) || []).length >= 2, "build.mjs: jsx مش 'automatic' في البيلدين");
    const html = read(path.join(dist, 'index.html'));
    const m = html.match(/src="[^"]*?(main\.[A-Za-z0-9]+\.js)"/) || html.match(/(main\.[A-Za-z0-9]+\.js)/);
    must(m, 'index.html مش بيشاور على main.<hash>.js');
    const mainFile = m[1];
    must(existsSync(path.join(dist, mainFile)), `index.html بيشاور على ${mainFile} وهو مش موجود`);
    must(statSync(path.join(dist, mainFile)).size > 100000, `${mainFile} صغير أوي — يمكن البيلد ناقص`);
    const entry = read(path.join(dist, mainFile));
    must(!/\bReact\.createElement\(/.test(entry), `${mainFile} فيه React.createElement — الشاشة هتقع`);
    const data = path.join(dist, 'data/liveData.js');
    must(existsSync(data), 'مفيش data/liveData.js');
    must(read(data).startsWith('window.__LIVE__'), 'data/liveData.js مش بيحمّل الداتا');
    must(/<style>/.test(html), 'index.html مفيهوش الـCSS المدمج');
    return `${mainFile} (${Math.round(statSync(path.join(dist, mainFile)).size / 1024)} كيلو) + liveData`;
});

// ── R19: «تحديد مساحة» (وضع التعديل على الشاشة) — نسخة المالك بس ──
check('R19', 'تحديد مساحة: نسخة المالك بس، مش بيسحب-للتحديث، والتعديلات بتتطبق بالتحقق', () => {
    const clip = srcFile('clipedit.tsx');
    must(/fantasy-arab\.clips\.v1/.test(clip), 'clipedit.tsx: مفتاح التخزين مش موجود');
    must(/fz-clip-css/.test(clip), 'clipedit.tsx: مفيش <style> واحد بيتحكم في التعديلات');
    must(/function stillSame/.test(clip), 'clipedit.tsx: مفيش تحقق من نص العنصر قبل تطبيق القاعدة');
    must(/startClipSync/.test(clip), 'clipedit.tsx: مفيش مزامنة وقت الفتح (التعديلات مش هترجع بعد reload)');
    const owner = read(path.join(root, 'web/entry-owner.tsx'));
    must(/startClipSync\(\)/.test(owner), 'entry-owner.tsx: startClipSync مش متنادى');
    const app = srcFile('App.tsx');
    must(/const ClipLayer = __OWNER__/.test(app), 'App.tsx: ClipLayer مش محروس بـ__OWNER__');
    must(/onClips=\{/.test(app), 'App.tsx: مفيش مدخل لـ«تحديد مساحة» من اللوحة');
    const adm = srcFile('Admin.tsx');
    must(adm.includes('تحديد مساحة'), 'Admin.tsx: مفيش قسم «تحديد مساحة» في اللوحة');
    must(adm.includes('fz-pa-tile is-clips'), 'Admin.tsx: مدخل «تحديد مساحة» مش متسجل');
    const rf = srcFile('refresh.tsx');
    must(rf.includes('.fz-clip-layer'), 'refresh.tsx: طبقة «تحديد مساحة» مش في قايمة الطبقات (السحب هيتلخبط)');
    const st = read(path.join(src, 'style.css'));
    must(st.includes('.fz-clip-layer'), 'style.css: مفيش ستايل لطبقة «تحديد مساحة»');
    // نسخة الفانز: مفيش أي أثر للوضع ده
    const banned = ['fantasy-arab.clips.v1', 'faa-clips-changed', 'fz-clip-sheet', 'تحديد مساحة'];
    const fanFiles = distFiles().filter((f) => !/^control\.[A-Za-z0-9]+\.js$/.test(f));
    for (const f of fanFiles) {
        const t = read(path.join(dist, f));
        for (const b of banned) must(!t.includes(b), `باندل الفانز ${f} فيه «${b}»`);
    }
    const ctl = distFiles().find((f) => /^control\.[A-Za-z0-9]+\.js$/.test(f));
    must(ctl, 'مفيش control.*.js في البيلد');
    const ct = read(path.join(dist, ctl));
    must(ct.includes('fz-clip-sheet'), 'باندل المالك مفيهوش طبقة «تحديد مساحة»');
    must(ct.includes('fz-clip-title'), 'باندل المالك مفيهوش شريط «تحديد مساحة»');
    return 'المدخل في اللوحة + الطبقة في المالك بس + التحقق النصي + المزامنة وقت الفتح';
});

// ── R20: «الترتيب» = الدوري المصري بس (طلب أمير ٢/١) ──
check('R20', 'تاب «الترتيب» فيه جدول مصر بس — مفيش تابات المغرب/السعودية', () => {
    const lg = srcFile('Leagues.tsx');
    const start = lg.indexOf('export function StandingsScreen');
    must(start >= 0, 'Leagues.tsx: مفيش StandingsScreen');
    const body = lg.slice(start, lg.indexOf('export function LeaguesScreen'));
    must(!body.includes('<LeagueTabs'), 'StandingsScreen لسه بيرسم تابات الدوريات');
    must(/l\.key === 'egypt'/.test(body), 'StandingsScreen مش مثبّت على الدوري المصري');
    must(body.includes('TableCard'), 'StandingsScreen بلا جدول');
    // تاب «الدوريات» لسه فيه تابات (التغيير على «الترتيب» بس)
    const leaguesBody = lg.slice(lg.indexOf('export function LeaguesScreen'));
    must(leaguesBody.includes('<LeagueTabs'), 'تاب «الدوريات» فقد التابات بتاعته');
    return 'الترتيب: جدول مصر بس، والدوريات زي ما هو';
});

// ── R21: ملف المدرب في تاب «المدربين» ──
check('R21', 'ملف المدرب: ٢٠ مدرب، «غير متوفر» بدل أي اختراع، والشاشة القديمة زي ما هي', () => {
    const data = srcFile('coachesProfiles.ts');
    const n = (data.match(/^    coach: "/gm) || []).length;
    must(n === 20, `coachesProfiles.ts فيه ${n} مدرب مش ٢٠`);
    must(/export function profileFor/.test(data), 'coachesProfiles.ts: مفيش profileFor');
    must(/trophies: \{ title: string; count: number \| null \}\[\]/.test(data), 'الألقاب لازم تكون {title,count} مش نص');
    const cp = srcFile('coachprofile.tsx');
    must(cp.includes('غير متوفر'), 'coachprofile.tsx: مفيش «غير متوفر» للحقول الفاضية');
    must(/const NA = 'غير متوفر'/.test(cp), 'coachprofile.tsx: NA مش معرّف');
    for (const f of ['سجل الموسم', 'الرسم المفضل', 'أسلوب اللعب', 'الألقاب', 'محطات سابقة']) {
        must(cp.includes(f), `coachprofile.tsx: قسم «${f}» ناقص`);
    }
    const hub = srcFile('coacheshub.tsx');
    must(hub.includes("from './coachprofile'"), 'coacheshub.tsx: CoachProfile مش مستورد');
    must(/onOpen=\{\(nm, lite\) => setProf\(\{ name: nm, lite \}\)\}/.test(hub), 'coacheshub.tsx: اسم المدرب مش بيفتح الملف');
    must(hub.includes('liteProfile'), 'coacheshub.tsx: مفيش ملف مختصر للمدربين اللي مالهمش ملف كامل');
    must(/const has = true/.test(hub), 'coacheshub.tsx: فيه أسماء مش بتفتح ملف');
    must(/fallback=\{prof\.lite\}/.test(hub), 'coacheshub.tsx: الملف المختصر مش بيتبعت للشاشة');
    must(hub.includes('fz-ch-open'), 'coacheshub.tsx: زرار الاسم مش متسجل');
    must(hub.includes('fz-ch-hub') && hub.includes('TILES'), 'خريطة الفئات القديمة اتغيّرت');
    return '٢٠ ملف + كل الأقسام + الاسم بيفتح الملف + الفئات زي ما هي';
});

// ── R5: سلم الرجوع في أندرويد (زر الرجوع بيرجع خطوة واحدة) ──
check('R5', 'سلم الرجوع موجود (history.pushState + popstate)', () => {
    const app = srcFile('App.tsx');
    must(app.includes('history.pushState'), 'App.tsx: مفيش history.pushState — سلم الرجوع اتشال');
    must(app.includes("addEventListener('popstate'"), 'App.tsx: مفيش مستمع popstate');
    must(/removeEventListener\('popstate'/.test(app), 'App.tsx: مستمع popstate مش بيتشال (تسريب)');
    return 'pushState + popstate + تنظيف';
});

// ── R6: لوحة التحكم لازم تسكرول (كارت اللوحة أطول من الشاشة) ──
check('R6', 'لوحة التحكم بتسكرول: .fz-adm-wrap فيها overflow-y', () => {
    const css = srcFile('style.css');
    const m = css.match(/\.fz-adm-wrap\s*\{[^}]*\}/);
    must(m, 'مفيش قاعدة .fz-adm-wrap');
    must(/overflow-y:\s*auto/.test(m[0]), '.fz-adm-wrap مفيهاش overflow-y: auto');
    must(/-webkit-overflow-scrolling:\s*touch/.test(m[0]), '.fz-adm-wrap مفيهاش سكرول لمس سلس');
    return 'overflow-y:auto + -webkit-overflow-scrolling:touch';
});

// ── R7: حقول الإعلان متخزنة بشكل متوافق (لو غابت، الإعلان القديم يتكسر) ──
check('R7', 'الإعلانات: الحقول الجديدة ليها قيم افتراضية عند القراءة', () => {
    if (!existsSync(path.join(src, 'ads.ts'))) return 'متخطّى: كود الإعلانات لسه مش في الريبو';
    const ads = srcFile('ads.ts');
    // الميزة نفسها لسه ما اتنشرتش؟ (مفيش حقول تكبير/إزاحة في الريبو) — الفحص بيتخطى
    // لحد ما تتنشر، وبعدها بيشتغل لوحده.
    if (!/imgScale/.test(ads)) return 'متخطّى: تحريك الصورة لسه ما اتنشرش';
    must(/imgScale:\s*number/.test(ads), 'ads.ts: مفيش imgScale في النوع');
    const view = srcFile('adview.tsx');
    must(/ad\.imgScale/.test(view) && /ad\.imgScale > 0 \?/.test(view), 'adview.tsx: مش بيتعامل مع إعلان قديم من غير imgScale');
    must(/typeof ad\.imgX === 'number'/.test(view), 'adview.tsx: مش بيتعامل مع إعلان قديم من غير imgX');
    return 'قيم افتراضية للتكبير والإزاحة';
});

// ── R8: ملعب اسكاوتنج من غير أي علامة جانب القميص (قرار أمير ١/١ مساءً) ──
check('R8', 'ملاعب اسكاوتنج والأكثر ترشيحًا: مفيش أي علامة جانب القميص', () => {
    const sc = srcFile('Scout.tsx');
    must(!sc.includes('fz-scout-slot-dot'), 'Scout.tsx: لسه فيه النقطة الليمون');
    must(!sc.includes('NomBadges'), 'Scout.tsx: لسه بيرسم شارات');
    must(!sc.includes('fz-scout-badge'), 'Scout.tsx: لسه فيه كود شارات');
    must(!sc.includes('fz-scout-count'), 'Scout.tsx: لسه فيه شارة العدد جانب القميص في «الأكثر ترشيحًا»');
    const css = read(path.join(src, 'style.css'));
    must(!css.includes('fz-scout-slot-dot'), 'style.css: لسه فيه ستايل النقطة');
    must(!css.includes('fz-scout-badge'), 'style.css: لسه فيه ستايل الشارات');
    must(!css.includes('fz-scout-count'), 'style.css: لسه فيه ستايل شارة العدد');
    const bundles = distFiles().map((f) => read(path.join(dist, f))).join('\n');
    must(!bundles.includes('fz-scout-slot-dot'), 'الباندل: لسه فيه النقطة');
    must(!bundles.includes('fz-scout-badge'), 'الباندل: لسه فيه الشارات');
    must(!bundles.includes('fz-scout-count'), 'الباندل: لسه فيه شارة العدد');
    return 'مفيش نقطة ولا شارة ولا شارة عدد جانب القميص';
});

// ── R9: الدكة اتشالت من ملعب اسكاوتنج — ١٥ خانة على الملعب ──
check('R9', 'ملعب اسكاوتنج: ١٥ خانة على الملعب ومفيش صف دكة', () => {
    const sc = srcFile('Scout.tsx');
    const xi = sc.match(/const XI_POS: Pos\[\] = \[([^\]]+)\]/);
    must(xi, 'Scout.tsx: مش لاقي XI_POS');
    const xiCount = (xi[1].match(/'[A-Z]+'/g) || []).length;
    must(xiCount === 11, `XI_POS فيه ${xiCount} خانة بدل ١١`);
    const bench = sc.match(/const BENCH_ROW: Record<Pos, number> = \{([^}]+)\}/);
    must(bench, 'Scout.tsx: مش لاقي BENCH_ROW');
    const benchCount = (bench[1].match(/[A-Z]+:\s*\d/g) || []).length;
    must(benchCount === 4, `BENCH_ROW فيه ${benchCount} بديل بدل ٤`);
    must(sc.includes('BENCH_ROW[row.pos]'), 'Scout.tsx: البديل مش قاعد جوه صف الملعب');
    return `١١ + ${benchCount} = ١٥ خانة على الملعب`;
});

// ── R10: تفصيل ترشيح اللاعب من «الأكثر ترشيحًا» ──
check('R10', 'الأكثر ترشيحًا: دوسة على اللاعب بتفتح تفصيل ترشيحاته', () => {
    const sc = srcFile('Scout.tsx');
    must(sc.includes('fz-bd-row'), 'Scout.tsx: مفيش صفوف تفصيل الترشيح');
    must((sc.match(/setSheet\('bd'\)/g) || []).length >= 2, 'Scout.tsx: التفصيل مش موصول بالملعب وكروت الإضافيين');
    must(sc.includes('fz-rank-slot'), 'Scout.tsx: قميص الأكثر ترشيحًا مش قابل للدوس');
    must(distFiles().some((f) => read(path.join(dist, f)).includes('fz-bd-row')), 'الباندل: مفيش شاشة التفصيل');
    return 'قميص ← تفصيل: طيّارة/نادي + ✓ + العدد، تنازلي';
});

// ── R11: «اللينك مبيفتحش» — الـservice worker القديم بيفضل يخدم نسخة قديمة ──
check('R11', 'الـservice worker بياخد النسخة الجديدة فورًا ويمسح الكاش القديم', () => {
    const sw = read(path.join(root, 'web/sw.js'));
    must(sw.includes('skipWaiting()'), 'sw.js: مفيش skipWaiting في install');
    must(/caches\.keys\(\)/.test(sw) && /caches\.delete\(/.test(sw), 'sw.js: activate مش بيمسح الكاشات');
    must(sw.includes('clients.claim()'), 'sw.js: مفيش clients.claim');
    must(sw.includes('faa-skip-waiting'), 'sw.js: مفيش رسالة skipWaiting للنسخة المستنية');
    const reg = (f) => {
        const t = read(path.join(root, f));
        must(t.includes("/sw.js?v=__SWV__"), `${f}: التسجيل مش برقم نسخة (?v=)`);
        must(t.includes('faa-skip-waiting'), `${f}: مفيش skipWaiting للنسخة المستنية`);
        must(t.includes('controllerchange'), `${f}: مفيش reload بعد ما النسخة الجديدة تمسك الصفحة`);
        must(/caches\.keys\(\)/.test(t), `${f}: مش بيمسح الكاش القديم`);
    };
    reg('web/index.html');
    reg('web/control.html');
    for (const f of ['index.html', 'control.html']) {
        const built = read(path.join(dist, f));
        must(!built.includes('__SWV__'), `dist/${f}: البصمة __SWV__ ما اتبدلتش وقت البيلد`);
        must(/sw\.js\?v=[0-9a-f]{6,}/.test(built), `dist/${f}: رابط التسجيل مفيهوش رقم نسخة`);
    }
    const dsw = read(path.join(dist, 'sw.js'));
    must(dsw.includes('clients.claim()') && /caches\.delete\(/.test(dsw), 'dist/sw.js: مش محدّث');
    return 'skipWaiting + مسح كل الكاشات + clients.claim + تسجيل بـ?v=<بصمة> + reload واحد';
});

// ── R12: ملعب اسكاوتنج بنفس تخطيط ملعب انتقالات بالحرف ──
check('R12', 'ملعب اسكاوتنج بنفس تخطيط انتقالات: نفس الكلاسات ونفس حشوة الصفوف', () => {
    const sc = srcFile('Scout.tsx');
    const i = sc.lastIndexOf('fz-scout-pitchwrap');
    must(i > 0, 'Scout.tsx: مش لاقي ملعب اسكاوتنج');
    const block = sc.slice(i, sc.indexOf('{slotView}', i));
    must(block.includes('className="fz-pitch fz-pitch-xv"'), 'ملعب اسكاوتنج مش بنفس كلاسات انتقالات');
    must(!block.includes('fz-scout-pitch"'), 'ملعب اسكاوتنج عليه كلاس fz-scout-pitch (بيغيّر مقاسات انتقالات)');
    must(block.includes('paddingInline: PITCH_PAD[row.pos]'), 'صفوف الملعب مش بنفس حشوة انتقالات');
    const grab = (src, name) => {
        const m = src.match(new RegExp(name + ": Record<Pos, string> = \\{([^}]+)\\}"));
        must(m, `${name} مش موجود`);
        return m[1].replace(/\s/g, '');
    };
    must(grab(sc, 'PITCH_PAD') === grab(srcFile('App.tsx'), 'PAD_XV'),
        'حشوة صفوف اسكاوتنج مختلفة عن حشوة انتقالات');
    must(srcFile('pitchkit.tsx').includes('paddingInline: pads[pos]'), 'pitchkit: صفوف انتقالات اتغيرت');
    return 'نفس الكلاسات + نفس حشوة الصفوف (PITCH_PAD = PAD_XV)';
});

// ── R13: الضغطة المطولة على «المزيد» لازم تفتح لوحة المالك ──
check('R13', 'الضغطة المطولة على «المزيد» بتفتح بوابة المالك وباندل المالك فيه المدخل', () => {
    const app = srcFile('App.tsx');
    must(/if \(__OWNER__\) \{[\s\S]{0,400}setBioOpen\(true\)/.test(app), 'App.tsx: الضغطة المطولة مش بتفتح بوابة المالك');
    must(app.includes("closest('[data-tab=\"more\"]')"), 'App.tsx: تاب «المزيد» مش من مداخل الضغطة');
    must(/addEventListener\('touchmove', move/.test(app), 'App.tsx: أي حركة إيد بتلغي الضغطة (touchmove مش متسامح)');
    must(/\? p\.clientX : 0/.test(app) || /clientX - sx/.test(app), 'App.tsx: مفيش قياس لحركة الصبع');
    must(/> 12/.test(app), 'App.tsx: مفيش حد للحركة المسموحة');
    const ctl = distFiles().find((f) => /^control\.[A-Za-z0-9]+\.js$/.test(f));
    must(ctl, 'مفيش control.*.js في البيلد');
    const t = read(path.join(dist, ctl));
    for (const mark of ['fz-lk-fp-txt', 'fz-lk-step', 'fz-adm-gate']) {
        must(t.includes(mark), `باندل المالك ${ctl} فاقد «${mark}» — الضغطة مش هتوصل للوحة`);
    }
    return 'المدخل موجود في باندل المالك + تسامح ١٢px لحركة الصبع';
});

// ── R14: جهاز المالك بيفضل على نسخة المالك ──
check('R14', 'جهاز فتح نسخة المالك مرة بيفضل عليها واللينك العادي بيوديه لها', () => {
    const idx = read(path.join(root, 'web/index.html'));
    must(idx.includes('fantasy-arab.owner.v1'), 'index.html: مفيش علامة جهاز المالك');
    must(idx.includes("location.replace('/control.html?app=1')"), 'index.html: مفيش تحويل لنسخة المالك');
    must(idx.includes('fan=1'), 'index.html: مفيش طريق رجوع لنسخة الفانز (?fan=1)');
    const ctl = read(path.join(root, 'web/control.html'));
    must(/localStorage\.setItem\('fantasy-arab\.owner\.v1', '1'\)/.test(ctl), 'control.html: مش بيسجّل إن الجهاز جهاز مالك');
    const built = read(path.join(dist, 'index.html'));
    must(/control\.html\?app=1/.test(built), 'dist/index.html: التحويل مش موجود بعد البيلد');
    return 'علامة الجهاز + تحويل اللينك العادي لنسخة المالك (والرجوع بـ?fan=1)';
});

// ── R15: «عدد ترشيحات تشكيلك» = التشكيلة الترشيحية بنقاط كل لاعب ──
check('R15', '«عدد ترشيحات تشكيلك»: ملعب تشكيلته ونقاط كل لاعب = مجموع ترشيحاته', () => {
    const sc = srcFile('Scout.tsx');
    must(sc.includes('عدد ترشيحات تشكيلك'), 'Scout.tsx: مفيش مدخل «عدد ترشيحات تشكيلك»');
    must(sc.includes('fantasy-arab.squad.v1'), 'Scout.tsx: مش بيقرا تشكيلته من نفس مفتاح انتقالات');
    must(sc.includes('التشكيلة الترشيحية'), 'Scout.tsx: مفيش ملعب التشكيلة الترشيحية');
    must(sc.includes('fz-sq-points'), 'Scout.tsx: مفيش نقاط على القميص');
    must(/points: list\.reduce\(\(a, r\) => a \+ r\.count, 0\)/.test(sc), 'Scout.tsx: النقاط مش مجموع كل ترشيحاته');
    must(sc.includes('fz-sq-pitch'), 'Scout.tsx: الملعب مش بكلاس الشاشة');
    must(sc.includes('fz-bd-total'), 'Scout.tsx: مفيش الإجمالي تحت التفصيل');
    const css = read(path.join(src, 'style.css'));
    must(css.includes('.fz-sq-points'), 'style.css: مفيش ستايل النقاط');
    const bundles = distFiles().map((f) => read(path.join(dist, f))).join('\n');
    must(bundles.includes('fz-sq-points'), 'الباندل: مفيش النقاط');
    must(bundles.includes('fz-sq-pitch'), 'الباندل: مفيش الملعب');
    must(bundles.includes('is-sq'), 'الباندل: مفيش كارت الدخول');
    return 'ملعب التشكيلة + نقاط = مجموع ترشيحاته، والإجمالي في التفصيل';
});

// ── R16: شبكة الأمان — أي خطأ بيبان بالعربي والتطبيق بيفضل شغال ──
check('R16', 'شبكة أمان: ErrorBoundary + معالج عام + تصليح بيانات محفوظة بنسخة .bak', () => {
    const safety = read(path.join(src, 'safety.tsx'));
    must(safety.includes('getDerivedStateFromError'), 'safety.tsx: مفيش ErrorBoundary');
    must(safety.includes('unhandledrejection'), 'safety.tsx: مش بيمسك الوعود المرفوضة');
    must(safety.includes('healStorage'), 'safety.tsx: مفيش تصليح للبيانات المحفوظة');
    must(safety.includes(".bak"), 'safety.tsx: مفيش نسخة احتياطية قبل التصليح');
    must(safety.includes('حاول تاني'), 'safety.tsx: مفيش زرار «حاول تاني» بالعربي');
    for (const entry of ['web/entry.tsx', 'web/entry-owner.tsx']) {
        const t = read(path.join(root, entry));
        must(t.includes('installGlobalSafety()'), `${entry}: مفيش شبكة الأمان`);
        must(t.includes('healStorage()'), `${entry}: مفيش تصليح التخزين`);
        must(t.includes('<ErrorBoundary>'), `${entry}: مفيش ErrorBoundary`);
    }
    for (const f of ['main', 'control']) {
        const b = distFiles().find((x) => new RegExp('^' + f + '\\.[A-Za-z0-9]+\\.js$').test(x));
        must(b, `مفيش ${f}.*.js في البيلد`);
        must(read(path.join(dist, b)).includes('fantasy-arab.errors.v1'), `باندل ${f}: مفيش سجل الأخطاء`);
    }
    return 'ErrorBoundary + معالج عام + تصليح تخزين بنسخة .bak في النسختين';
});

// ── R17: مفيش دالة مستخدمة من غير تعريف (ده اللي كسر التطبيق ٢/١) ──
check('R17', 'اسكاوتنج: كل دالة مستخدمة معرّفة (مفيش ReferenceError وقت الفتح)', () => {
    const sc = srcFile('Scout.tsx');
    const helpers = ['isNominated', 'nomsFor', 'readSquadIds', 'planeVariant', 'PlaneMark', 'sqCardCount', 'sqRows', 'sqByPos'];
    const defined = (h) => new RegExp('(?:const|function)\\s+' + h + '\\b').test(sc)
        || new RegExp('import[^;]*\\b' + h + '\\b').test(sc);
    const used = (h) => new RegExp('\\b' + h + '\\s*[(<]').test(sc);
    const missing = helpers.filter((h) => used(h) && !defined(h));
    must(missing.length === 0, `مستخدمة ومن غير تعريف: ${missing.join(', ')}`);
    must(sc.includes('مترشح'), 'Scout.tsx: كارت الخانة مبقاش بيقول «مترشح»');
    return 'كل الدوال المستخدمة معرّفة + لافتة «مترشح» موجودة';
});

// ── R18: إصلاح ذاتي وقت الفتح (inline، محاولتين، شاشة تصليح) ──
check('R18', 'إصلاح ذاتي وقت الفتح: inline + محاولتين + شاشة عربية + نسخة احتياطية', () => {
    const bf = read(path.join(root, 'web/bootfix.js'));
    must(bf.includes('fantasy-arab.bootfix.v1'), 'bootfix.js: مفيش عدّاد محاولات');
    must(/MAX = 2/.test(bf), 'bootfix.js: مفيش حد أقصى محاولتين');
    must(bf.includes('unregister()'), 'bootfix.js: مش بيلغي الـservice worker');
    must(bf.includes('caches.delete'), 'bootfix.js: مش بيمسح الكاش');
    must(bf.includes('.bak'), 'bootfix.js: مفيش نسخة احتياطية قبل التصليح');
    must(bf.includes('صلّح التطبيق'), 'bootfix.js: مفيش زرار «صلّح التطبيق»');
    must(bf.includes('افتح نسخة احتياطية'), 'bootfix.js: مفيش «افتح نسخة احتياطية»');
    must(bf.includes('fantasy-arab.errors.v1'), 'bootfix.js: مش بيسجل المحاولات');
    for (const f of ['index.html', 'control.html']) {
        const t = read(path.join(dist, f));
        must(t.includes('fantasy-arab.bootfix.v1'), `dist/${f}: سكربت الإصلاح مش inline`);
        must(!t.includes('__BOOTFIX__'), `dist/${f}: البلاسهولدر ماتبدلش وقت البيلد`);
    }
    return 'inline في النسختين + محاولتين + شاشة تصليح + نسخة احتياطية + سجل';
});

// ── R22: تحديد مساحة — سكرول بإصبعين + سكرول تلقائي عند الحافة + شريط تراجع جوه الشريط ──
check('R22', 'تحديد مساحة: سكرول بإصبعين، سكرول تلقائي عند الحافة، والتحديد بيفضل مظبوط بعد السكرول', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    must(ce.includes('findScroller'), 'clipedit: مفيش findScroller (مش عارف يلاقي الحاوية اللي بتسكرول)');
    must(ce.includes('const scrollBy'), 'clipedit: مفيش scrollBy');
    must(/ptrs\.current\.size >= 2/.test(ce), 'clipedit: مفيش سكرول بإصبعين');
    must(ce.includes('startEdge') && ce.includes('stopEdge'), 'clipedit: مفيش سكرول تلقائي عند الحافة');
    must(/s\.y -= dy/.test(ce) && /s\.y -= step/.test(ce), 'clipedit: نقطة بداية التحديد مش بتتحرك مع السكرول (التحديد مش هيكبر مع المحتوى الجديد)');
    must(/look !== 'b'[\s\S]{0,60}fz-clip-foot/.test(ce), 'clipedit: شريط تراجع/رجّع الأصل لسه بيرسم في الشكل ب وبيغطي الأزرار');
    must(ce.includes('fz-clip-barbtn'), 'clipedit: أزرار تراجع/رجّع الأصل مش جوه الشريط العائم');
    return 'سكرول بإصبعين + حافة + إحداثيات صفحة + شريط بلا تعارض';
});

// ── R23: قفل اللوحة مرة واحدة في الجلسة (نسخة المالك) ──
check('R23', 'نسخة المالك: الضغطة المطولة بتطلب البصمة والباسورد مرة واحدة في الجلسة، وبعدها اللوحة بتفتح على طول', () => {
    const st = read(path.join(root, 'fz-g19/src/adminstore.ts'));
    const ap = read(path.join(root, 'fz-g19/src/App.tsx'));
    const bio = read(path.join(root, 'fz-g19/src/biosheet.owner.tsx'));
    must(st.includes("fantasy-arab.owner.session.v1"), 'adminstore: مفيش مفتاح جلسة المالك');
    must(/sessionStorage\.setItem\(OWNER_SESSION/.test(st), 'adminstore: علامة الجلسة مش في sessionStorage');
    must(st.includes('timeOrigin'), 'adminstore: علامة الجلسة مش مربوطة بتحميل الصفحة (هتعيش بعد قفل التطبيق)');
    must(/passSet\(\) && sessionUnlocked\(\)[\s\S]{0,80}setAdminOpen\(true\)/.test(ap), 'App: الضغطة المطولة مش بتفتح اللوحة على طول في جلسة مفتوحة');
    must(/else setBioOpen\(true\)/.test(ap), 'App: القفل مش بيتطلب لما الجلسة مقفولة');
    must(/onPass=\{[\s\S]{0,120}markSessionUnlocked\(\)/.test(ap), 'App: الجلسة مش بتتعلّم كمفتوحة بعد البصمة والباسورد');
    must(/\(!bioNeeded \|\| bioOk\)/.test(bio), 'biosheet: البوابة بقت بتفتح من غير بصمة');
    return 'قفل مرة واحدة في الجلسة + رجوع القفل مع أي فتح جديد';
});

// ── R24: دقة الإطار + أزرار فوق/تحت + التنقّل بين التابات ──
check('R24', 'تحديد مساحة: الإطار والمقاس بإحداثيات الشاشة (مش بيتزحلق مع السكرول) + ▲▼ + تنقّل بين التابات', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    const ap = read(path.join(root, 'fz-g19/src/App.tsx'));
    must(/setRect\(\{ x: e\.clientX, y: e\.clientY, w: 0, h: 0 \}\)/.test(ce), 'clipedit: بداية التحديد مش بإحداثيات الشاشة');
    must(/w: Math\.abs\(e\.clientX - s\.x\), h: Math\.abs\(e\.clientY - s\.y\)/.test(ce), 'clipedit: المقاس مش من فرق إحداثيات الشاشة');
    must(/style=\{\{ left: rect\.x, top: rect\.y, width: rect\.w, height: rect\.h \}\}/.test(ce), 'clipedit: الإطار لسه بيطرح السكرول (هيتزحلق)');
    must(!/left: rect\.x - \(window\.scrollX/.test(ce), 'clipedit: لسه فيه طرح scrollX في الرسم');
    must(/pickTarget\(\{ x: rect\.x, y: rect\.y/.test(ce), 'clipedit: اختيار الهدف لسه بيحوّل الإحداثيات');
    must(ce.includes('nudgePage') && ce.includes('aria-label="فوق"') && ce.includes('aria-label="تحت"'), 'clipedit: مفيش أزرار فوق/تحت');
    must(ce.includes("new CustomEvent('fz-clip-goto'"), 'clipedit: مفيش تنقّل بين التابات');
    must(ap.includes("addEventListener('fz-clip-goto'"), 'App: مش سامع تنقّل التابات من الوضع');
    return 'إحداثيات شاشة + ▲▼ + تنقّل تابات';
});

// ── R26: محرّر التحديد — هايلايت جوّه الإطار + أوامر الكلام ──
check('R26', 'محرّر التحديد: هايلايت لكل اللي جوّه الإطار + كبّر/صغّر الكلام + امسح كلمة + ضيف كلمات', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    must(ce.includes('function pickAll'), 'clipedit: مفيش pickAll (هايلايت اللي جوّه الإطار)');
    must(ce.includes('fz-clip-hl'), 'clipedit: الهايلايت مش بيترسم');
    must(ce.includes('fz-clip-inside'), 'clipedit: مفيش عدّاد «جوه التحديد»');
    must(/'font'/.test(ce) && /'text'/.test(ce) && /'word'/.test(ce), 'clipedit: أنواع الكلام (font/text/word) ناقصة');
    must(ce.includes('wrapWords'), 'clipedit: مفيش تقسيم الكلام لكلمات');
    must(ce.includes('fz-clip-word'), 'clipedit: اختيار الكلمة مش بيترسم');
    must(ce.includes('fz-clip-newtext'), 'clipedit: الكلام الجديد مش بيترسم');
    for (const t of ['كبّر الكلام', 'صغّر الكلام', 'امسح كلمة', 'ضيف كلمات']) {
        must(ce.includes(t), `clipedit: أمر «${t}» ناقص`);
    }
    return 'هايلايت + عدّاد + ٤ أوامر كلام';
});

// ── R27: شريط التحديد مايرسمش العنوان والعدّاد فوق بعض ──
check('R27', 'محرّر التحديد: شريط «تحديد مساحة» مايتزاحمش مع عدّاد «جوه التحديد»', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(/phase === 'pick'[\s\S]{0,220}fz-clip-title/.test(ce), 'clipedit: العنوان والعدّاد لسه بيترسموا مع بعض (تراكب في الشريط)');
    must(ce.includes("'التحديد جاهز'"), 'clipedit: مفيش نص بديل للعدّاد لما التحديد يبقى فاضي');
    must(/\.fz-clip-inside \{[^}]*white-space: nowrap/.test(css), 'style: عدّاد التحديد ممكن يتكسر على سطرين');
    return 'حالة واحدة في الشريط (عنوان أو عدّاد)';
});

// ── R28: مساحة فاضية / إعلان — مقاسات بمعاينة + تأكيد المكان ──
check('R28', 'مساحة فاضية وإعلان: اختيار المقاس بمعاينة حقيقية وتأكيد المكان قبل الحفظ', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(ce.includes('const SIZES'), 'clipedit: قايمة مقاسات المساحة الفاضية ناقصة');
    must(ce.includes('fz-clip-sztile'), 'clipedit: مربّعات المقاس مش بتترسم');
    must(ce.includes('fz-clip-szbox'), 'clipedit: مفيش معاينة بنسبة المقاس');
    must(ce.includes('commitSpot'), 'clipedit: مفيش تأكيد مكان قبل الحفظ');
    must(ce.includes('حط هنا ✓'), 'clipedit: زرار التأكيد «حط هنا» ناقص');
    must(ce.includes('fz-clip-frame is-spot'), 'clipedit: مفيش إطار معاينة لمكان الحط');
    must(/\.fz-clip-sztile\.is-on/.test(css), 'style: المقاس المختار مش متعيّن');
    return 'مقاسات + معاينة + تأكيد';
});

// ── R29: حارس تحميل الملفات — مفيش شاشة سودا بعد أي نشر ──
check('R29', 'شاشة سودا: حارس chunk بيعمل تحديث تلقائي بكاش نضيف + زرار «حدّث الصفحة» في شاشة الخطأ', () => {
    const bf = read(path.join(root, 'web/bootfix.js'));
    must(/dynamically imported module/.test(bf), 'bootfix: مفيش رصد لفشل الاستيراد الديناميكي');
    must(bf.includes('ChunkLoadError'), 'bootfix: مفيش رصد لأخطاء الـchunk');
    must(/tagName === 'SCRIPT'/.test(bf), 'bootfix: مفيش رصد لفشل تحميل سكربت');
    must(bf.includes('chunkGuard') && bf.includes('repair('), 'bootfix: الحارس مش موصّل بالإصلاح');
    const sf = read(path.join(root, 'fz-g19/src/safety.tsx'));
    must(sf.includes('حدّث الصفحة'), 'safety: زرار «حدّث الصفحة» ناقص');
    must(sf.includes('data-faa-crash'), 'safety: شاشة الخطأ مش معلّمة');
    return 'حارس chunk + تحديث + شاشة خطأ عربية';
});

// ── R30: ملف المدرب — سطر الميتا مايكررش «غير متوفر» ──
check('R30', 'ملف المدرب: سطر (الجنسية/السن/الموسم) بيعرض الموجود بس، ومفيش تكرار «غير متوفر»', () => {
    const cp = read(path.join(root, 'fz-g19/src/coachprofile.tsx'));
    must(cp.includes('metaBits'), 'coachprofile: مفيش تجميع لحقول الميتا المتاحة');
    must(/\.filter\(Boolean\)/.test(cp), 'coachprofile: الحقول الفاضية لسه بتتعرض');
    must(!/<span>\{p\.nationality \|\| NA\}<\/span>/.test(cp), 'coachprofile: لسه بيرسم «غير متوفر» للجنسية على طول');
    return 'ميتا بلا تكرار';
});

// ── R31: الشكل النهائي — تعتيم + شريط معتم (مفيش كلام صفحة من ورا الشريط) ──
check('R31', 'محرّر التحديد: تعتيم خفيف على الصفحة وشريط/لوحة معتمين في الشكل الافتراضي', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(ce.includes('fz-clip-scrim'), 'clipedit: مفيش طبقة تعتيم');
    must(/\.fz-clip-scrim \{[^}]*background: rgba\(6,8,10/.test(css), 'style: التعتيم مش متعرّف');
    must(/\.fz-clip-look-b \.fz-clip-bar \{[^}]*background: #0d1014/.test(css), 'style: الشريط لسه شفاف');
    return 'تعتيم + شريط معتم';
});

// ── R32: النسخ واللصق شغال في التطبيق (وممنوع على الشرايط والتابات) ──
check('R32', 'النسخ واللصق: نص التطبيق بيتحدد ويتنسخ، والشرايط والتابات وطبقة التحديد مش بتتحدد', () => {
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(/html, body, body \* \{[^}]*user-select: text/.test(css), 'style: التحديد لسه مقفول على مستوى الصفحة');
    must(/\.fz-tabs, \.fz-tabs \*[\s\S]{0,400}user-select: none/.test(css), 'style: التابات لسه قابلة للتحديد (هتبوّظ اللمس)');
    must(/\.fz-clip-layer[\s\S]{0,200}user-select: none/.test(css), 'style: طبقة التحديد لسه قابلة للتحديد');
    must(/input, textarea, select, \[contenteditable/.test(css), 'style: الحقول مش مضمونة للتحديد');
    must(/\.fz-clip-layer input[\s\S]{0,300}user-select: text/.test(css), 'style: حقول طبقة التحديد لسه مقفولة');
    return 'نص قابل للنسخ + شرايط محمية';
});

// ── R33: توحيد شكل الملعب على مقاس ملعب اسكاوتنج ──
check('R33', 'الملاعب: نقاطي وفريقي وانتقالات واسكاوتنج بنفس المساحة والنسب (١:١، ٣٩٠×٣٩٠)', () => {
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(/\.fz-pitch \{[^}]*aspect-ratio: 1 \/ 1/.test(css), 'style: الملعب مش مربّع زي اسكاوتنج');
    must(/\.fz-pitch \.fz-lines \{[^}]*flex: 1 1 auto/.test(css), 'style: الصفوف مش بتتوزّع على نفس الارتفاع');
    must(/\.fz-pitch \.fz-lines \{[^}]*gap: 16px/.test(css), 'style: مسافة الصفوف مش ١٦ زي اسكاوتنج');
    must(/\.fz-pitch \.fz-turf \{[^}]*polygon\(12% 0, 88% 0/.test(css), 'style: شكل التيرف مختلف بين الملاعب');
    must(/\.fz-cv12-card \{ margin-inline: -11px/.test(css), 'style: كارت نقاطي/فريقي لسه بيضيّق الملعب');
    return 'ملعب واحد في كل التابات';
});

// ── R34: إعادة هيكلة «تحديد مساحة» — دوس بيختار، أوامر سياقية، شريط وضع تعديل، ستاك تراجع ──
check('R34', 'وضع التعديل: الدوس بيختار العنصر، الأوامر سياقية، شريط «وضع التعديل/خلصت»، وتراجع بستاك', () => {
    const ce = read(path.join(root, 'fz-g19/src/clipedit.tsx'));
    const css = read(path.join(root, 'fz-g19/src/style.css'));
    must(ce.includes('دوسة واحدة = اختيار العنصر'), 'clipedit: الدوس لسه مش بيختار عنصر');
    must(ce.includes('fz-clip-top') && ce.includes('خلصت'), 'clipedit: مفيش شريط وضع تعديل/خلصت');
    must(ce.includes('hasText') && ce.includes('كل الأوامر'), 'clipedit: الأوامر لسه مش سياقية');
    must(ce.includes('readHist') && ce.includes('undoSteps'), 'clipedit: مفيش ستاك تراجع');
    must(/snapshot\(\);/.test(ce), 'clipedit: مفيش حفظ حالة قبل التعديل');
    must(/\.fz-clip-toprow \{/.test(css), 'style: صف أزرار الشريط العلوي مش متعرّف');
    return 'دوس + سياقي + ستاك';
});

// ── R35: بلاطة «مصريين بالخارج» + حالة فاضية + ملف من الملف الخارجي ──
check('R35', 'المدربين: بلاطة «مصريين بالخارج» بتقرا data/coaches-egypt-abroad.json وبينها حالة فاضية', () => {
    const ab = read(path.join(root, 'fz-g19/src/coachesAbroad.ts'));
    const hub = read(path.join(root, 'fz-g19/src/coacheshub.tsx'));
    must(ab.includes('coaches-egypt-abroad.json'), 'coachesAbroad: مسار الملف غلط');
    must(ab.includes('abroadProfile'), 'coachesAbroad: مفيش تحويل لملف المدرب');
    must(/new URL\(URL_JSON, window\.location\.href\)/.test(ab), 'coachesAbroad: مسار الملف مش متحسب من الصفحة (هيفشل على GitHub Pages)');
    must(/if \(!res\.ok\) return \{ list: \[\]/.test(ab), 'coachesAbroad: الملف الناقص مش بيتعامل كقايمة فاضية');
    must(hub.includes("open === 'abroad'"), 'coacheshub: شاشة «بالخارج» مش موجودة');
    must(hub.includes('لسه بيتم تجميع الأسماء'), 'coacheshub: الحالة الفاضية مش موجودة');
    must(hub.includes('abroadTile'), 'coacheshub: البلاطة مش مضافة');
    return 'بلاطة + ملف + حالة فاضية';
});

// ── R36: ملف المدربين بالخارج في الريبو + قسم «اشتغلوا بره» + تعليم ضعيف المصدر ──
check('R36', 'المدربين بالخارج: الملف متنسوخ على data/ + قسم «اشتغلوا بره» + وسم «غير مؤكد»', () => {
    const bm = read(path.join(root, 'web/build.mjs'));
    const ab = read(path.join(root, 'fz-g19/src/coachesAbroad.ts'));
    const hub = read(path.join(root, 'fz-g19/src/coacheshub.tsx'));
    must(bm.includes("coaches-egypt-abroad.json"), 'build: الملف مش بيتنسخ لـ data/');
    must(existsSync(path.join(root, 'coaches-egypt-abroad.json')), 'الملف نفسه مش في الريبو');
    must(ab.includes('former') && ab.includes('isWeak'), 'coachesAbroad: مفيش قسم السابقين/تعليم الضعيف');
    must(hub.includes('اشتغلوا بره'), 'coacheshub: قسم «اشتغلوا بره» مش موجود');
    must(hub.includes('غير مؤكد'), 'coacheshub: وسم «غير مؤكد» مش موجود');
    return 'ملف + قسم + وسم';
});

// ── التقرير ──
let failed = 0;
console.log('── حارس الارتجاع ─────────────────────────────');
for (const r of results) {
    if (!r.ok) failed++;
    console.log(`${r.ok ? '✓' : '✗'} ${r.id} ${r.title}${r.note ? `\n    ${r.note}` : ''}`);
}
console.log('─────────────────────────────────────────────');
if (failed) {
    console.error(`\n${failed} فحص فشل — النشر بيتوقف هنا. شوف REGRESSIONS.md.`);
    process.exit(1);
}
console.log(`كل الفحوصات نجحت (${results.length}).`);
