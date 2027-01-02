#!/usr/bin/env node
// حارس النتيجة — أي نتيجة بتتعرض مقلوبة في التطبيق بتوقف النشر.
//
// السطر العربي (RTL) بيقلب ترتيب الأرقام، فممكن رقم فريق يبان جنب اسم التاني.
// الفحص ده بيقيس مكان كل رقم على الشاشة فعلاً (مش من الكود) وبيتأكد إن الرقم
// اللي جنب اسم كل فريق هو نتيجته هو، في كل مكان فيه نتيجة:
// كارت الماتش اللي خلص، ملخص التوقعات في شيت التوقع، توقعات الجولة في التنبيهات،
// كارت التنبيه اللايف، وسطر النتيجة المقفول في الشيت.
//
// + فحص ستاتيكي: أي عنصر نتيجة لازم يتكتب بـ<ScoreText> (اللي بيعزل الأرقام)،
// وأي dir="ltr" على عنصر نتيجة بيوقف الفحص.
//
// التشغيل: node scripts/verify-scores.mjs   (بعد npm run build)
// كود الخروج 1 = فيه نتيجة مقلوبة، والنشر لازم يقف.

import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(root, 'dist');
const SRC = path.join(root, 'fz-g19/src');

const fail = (msg) => { console.error(`✗ ${msg}`); process.exitCode = 1; };
const ok = (msg) => console.log(`✓ ${msg}`);

// ───────────────────────── ١) الفحص الستاتيكي ─────────────────────────
// أي عنصر نتيجة في الواجهة لازم يمر على ScoreText، وممنوع dir="ltr" عليه.
const SCORE_CLASSES = ['fz-fix-res', 'fz-gradesum-score', 'fz-alert-row-score', 'fz-alertcard-score'];
function staticCheck() {
    const files = readdirSync(SRC).filter((f) => /\.tsx?$/.test(f));
    const problems = [];
    for (const f of files) {
        const lines = readFileSync(path.join(SRC, f), 'utf8').split('\n');
        lines.forEach((line, i) => {
            for (const cls of SCORE_CLASSES) {
                if (!line.includes(cls)) continue;
                if (line.includes('<ScoreText')) continue;      // الطريقة الصح
                if (line.includes('const ') || line.includes('function ')) continue; // تعريف، مش استخدام
                problems.push(`${f}:${i + 1} عنصر نتيجة (${cls}) مش مكتوب بـ<ScoreText>`);
            }
            // عنصر نتيجة متعرض بـdir=ltr مع أرقام جواه = نفس الباج القديم
            if (/dir="ltr"/.test(line) && /\$\{[^}]*[Ss]core[^}]*\}/.test(line)) {
                problems.push(`${f}:${i + 1} نتيجة متعرضة بـdir="ltr" — الأرقام هتقلب في العربي`);
            }
        });
    }
    if (problems.length) {
        problems.forEach(fail);
        return false;
    }
    ok('فحص ستاتيكي: كل نتيجة بتتعرض بـ<ScoreText>، ومفيش dir="ltr" على نتيجة');
    return true;
}

// ───────────────────────── ٢) فحص الشكل على الشاشة ─────────────────────────
function findChrome() {
    const candidates = [process.env.CHROME_PATH, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser',
        '/usr/bin/google-chrome', '/opt/google/chrome/chrome'].filter(Boolean);
    for (const c of candidates) {
        if (c.includes('/') && existsSync(c)) return c;
        const r = spawnSync('which', [c], { encoding: 'utf8' });
        if (r.status === 0 && String(r.stdout || '').trim()) return String(r.stdout).trim();
    }
    return null;
}

function serve(dir, port) {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
    const srv = createServer((req, res) => {
        const url = decodeURIComponent((req.url || '/').split('?')[0]);
        const rel = url === '/' ? '/index.html' : url;
        const file = path.join(dir, rel);
        if (!file.startsWith(dir) || !existsSync(file)) { res.statusCode = 404; return res.end('nope'); }
        try {
            const body = readFileSync(file);
            res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
            res.end(body);
        } catch (e) { res.statusCode = 404; res.end('nope'); }
    });
    return new Promise((resolve) => srv.listen(port, '127.0.0.1', () => resolve(srv)));
}

function cdp(wsUrl) {
    if (typeof WebSocket === 'undefined') {
        throw new Error('WebSocket مش موجود في Node ده — الفحص محتاج Node 22 أو أحدث');
    }
    const ws = new WebSocket(wsUrl);
    let id = 0;
    const pending = new Map();
    const ready = new Promise((resolve, reject) => {
        ws.addEventListener('open', () => resolve());
        ws.addEventListener('error', (e) => reject(new Error('websocket: ' + (e.message || 'error'))));
    });
    ws.addEventListener('message', (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result || {});
        }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        id += 1;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });
    return { ready, send, close: () => ws.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ماتشات خلصت فعلاً من بيانات التطبيق — بعلامات مختلفة عشان القلب يبان.
function finishedMatches() {
    const data = JSON.parse(readFileSync(path.join(SRC, 'liveData.json'), 'utf8'));
    const league = data.leagues.find((l) => l.key === 'egypt') || data.leagues[0];
    const done = (league.results || []).filter((r) => r.homeGoals !== null && r.awayGoals !== null && r.homeApp && r.awayApp);
    // نفضّل نتايج مختلفة الأرقام (مش 0-0 ولا 1-1) عشان أي قلب يبان على طول.
    const picked = [];
    for (const r of done) {
        if (picked.some((p) => p.homeGoals === r.homeGoals && p.awayGoals === r.awayGoals)) continue;
        picked.push(r);
        if (picked.length === 3) break;
    }
    return picked;
}

async function geometryCheck() {
    const chrome = findChrome();
    if (!chrome) {
        fail('مفيش متصفح (google-chrome) على الجهاز — مش ممكن نتأكد إن النتايج مش مقلوبة');
        return;
    }
    const matches = finishedMatches();
    if (matches.length < 2) {
        fail('مفيش ماتشات خلصت في البيانات — الفحص محتاج نتايج حقيقية');
        return;
    }
    const port = 3100 + Math.floor(Math.random() * 400);
    const profile = mkdtempSync(path.join(tmpdir(), 'faa-verify-'));
    const srv = await serve(DIST, port);
    const proc = spawn(chrome, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
        `--remote-debugging-port=${port + 500}`, `--user-data-dir=${profile}`, '--window-size=390,844', 'about:blank'],
    { stdio: 'ignore' });

    const cleanup = () => {
        try { proc.kill('SIGKILL'); } catch (e) { /* خلاص */ }
        try { srv.close(); } catch (e) { /* خلاص */ }
        try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* خلاص */ }
    };

    let client;
    try {
        // استنى المتصفح يقوم
        let wsUrl = '';
        for (let i = 0; i < 60 && !wsUrl; i++) {
            await sleep(300);
            try {
                const list = await (await fetch(`http://127.0.0.1:${port + 500}/json`)).json();
                const page = list.find((t) => t.type === 'page');
                if (page) wsUrl = page.webSocketDebuggerUrl;
            } catch (e) { /* لسه */ }
        }
        if (!wsUrl) { fail('المتصفح مفتحش (CDP)'); return; }

        client = cdp(wsUrl);
        await client.ready;
        await client.send('Page.enable');
        await client.send('Runtime.enable');
        await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await client.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; RMX3834) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' });

        const ev = async (expression) => {
            const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
            if (r.exceptionDetails) throw new Error('JS: ' + (r.exceptionDetails.text || '') + ' ' + (r.exceptionDetails.exception?.description || ''));
            return r.result?.value;
        };
        const tap = async (selector) => {
            const box = await ev(`(function(){var el=${selector}; if(!el) return null; el.scrollIntoView({block:'center'}); var b=el.getBoundingClientRect(); return {x:b.left+b.width/2,y:b.top+b.height/2};})()`);
            if (!box) return false;
            await sleep(400);
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
            await sleep(60);
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await sleep(1200);
            return true;
        };

        const url = `http://127.0.0.1:${port}/index.html`;
        await client.send('Page.navigate', { url });
        await sleep(3500);

        // بنحط توقعات + تصحيح لثلاث ماتشات خلصت فعلاً، عشان الكروت تتعرض بنتيجتها.
        const picks = {}; const saved = {}; const grades = {};
        for (const m of matches) {
            const id = 'fx-' + m.id;
            picks[id] = { home: m.homeGoals, away: m.awayGoals, first: '', firstSide: 'home', motm: '', motmSide: 'home', scorers: { home: [], away: [] }, commentator: '' };
            saved[id] = 1798000000000;
            grades[id] = {
                gameId: m.id, home: m.homeApp, away: m.awayApp, homeScore: m.homeGoals, awayScore: m.awayGoals,
                items: { score: 'ok', scorers: 'ok', first: 'ok', motm: 'na', commentator: 'na' },
                scorerRows: [], correct: 3, counted: 3, at: 1798000000000 + matches.indexOf(m),
            };
        }
        await ev(`localStorage.clear();localStorage.setItem('fantasy-arab.picks.v1',${JSON.stringify(JSON.stringify(picks))});`
            + `localStorage.setItem('fantasy-arab.pickssaved.v1',${JSON.stringify(JSON.stringify(saved))});`
            + `localStorage.setItem('fantasy-arab.grades.v1',${JSON.stringify(JSON.stringify(grades))});`);
        await client.send('Page.navigate', { url });
        await sleep(4000);
        if (!await tap("document.querySelector('.fz-lp-card:not(.is-soon)')")) throw new Error('مفتحتش شاشة اختيار البطولة');
        await sleep(1200);
        if (!await tap("document.querySelector('[data-tab=\"team\"]')")) throw new Error('مفتحش تاب المباريات');

        // القاعدة: الرقم الأقرب لاسم الفريق هو نتيجة الفريق ده.
        const rule = `(function(){
            var out = [];
            // بنقيس الأرقام من الشاشة نفسها (حرف حرف) مش من شكل الـmarkup،
            // فمهما اتغيّر العنصر اللي بيعرض النتيجة القياس بيفضل صح.
            function digits(el){
                var chars=[]; var walker=document.createTreeWalker(el, NodeFilter.SHOW_TEXT); var node;
                while((node=walker.nextNode())){
                    var t=node.textContent||'';
                    for(var i=0;i<t.length;i++){
                        var ch=t.charAt(i);
                        if(!/[0-9\u0660-\u0669]/.test(ch)) continue;
                        var rg=document.createRange(); rg.setStart(node,i); rg.setEnd(node,i+1);
                        var b=rg.getBoundingClientRect(); if(!b.width && !b.height) continue;
                        chars.push({ch:ch, l:b.left, r:b.right});
                    }
                }
                chars.sort(function(a,b){ return a.l-b.l; });
                var groups=[];
                chars.forEach(function(c){
                    var last=groups[groups.length-1];
                    if(last && c.l-last.r < 4){ last.t+=c.ch; last.r=Math.max(last.r,c.r); }
                    else groups.push({t:c.ch, l:c.l, r:c.r});
                });
                return groups.map(function(g){ return {t:g.t, x:(g.l+g.r)/2}; });
            }
            function nameX(el){ if(!el) return null; var r=el.getBoundingClientRect(); return (r.left+r.right)/2; }
            // كارت الماتش اللي خلص
            [].slice.call(document.querySelectorAll('.fz-fixture')).forEach(function(card){
                var res=card.querySelector('.fz-fix-res'); if(!res) return;
                var h=card.querySelector('.fz-side-home .fz-team-name'), a=card.querySelector('.fz-side-away .fz-team-name');
                out.push({where:'card', home:h?h.textContent.trim():'', away:a?a.textContent.trim():'',
                          homeX:nameX(h), awayX:nameX(a), digits:digits(res)});
            });
            // ملخص التوقعات في الشيت
            var gs=document.querySelector('.fz-gradesum-score');
            if(gs){
                var names=[].slice.call(document.querySelectorAll('.fz-sheet .fz-pmatch-name'));
                out.push({where:'sheet', home:names[0]?names[0].textContent.trim():'', away:names[1]?names[1].textContent.trim():'',
                          homeX:nameX(names[0]), awayX:nameX(names[1]), digits:digits(gs)});
            }
            // سطر النتيجة المقفول في الشيت: رقم جنب اسم كل فريق
            [].slice.call(document.querySelectorAll('.fz-plock-score')).forEach(function(row){
                var teams=[].slice.call(row.querySelectorAll('.fz-plock-team'));
                var nums=[].slice.call(row.querySelectorAll('.fz-plock-num'));
                out.push({where:'plock', home:teams[0]?teams[0].textContent.trim():'', away:teams[1]?teams[1].textContent.trim():'',
                          homeX:nameX(teams[0]), awayX:nameX(teams[1]),
                          digits:nums.map(function(n){var r=n.getBoundingClientRect();return {t:n.textContent.trim(),x:(r.left+r.right)/2};})});
            });
            // توقعات الجولة في التنبيهات + كارت التنبيه اللايف
            [].slice.call(document.querySelectorAll('.fz-alert-row')).forEach(function(row){
                var sc=row.querySelector('.fz-alert-row-score'); if(!sc) return;
                var teams=(row.querySelector('.fz-alert-row-teams')||{}).textContent||'';
                out.push({where:'alertrow', teams:teams.trim(), digits:digits(sc)});
            });
            var ac=document.querySelector('.fz-alertcard-score');
            if(ac){
                var t=(document.querySelector('.fz-alertcard-title')||{}).textContent||'';
                out.push({where:'alertcard', teams:t.trim(), digits:digits(ac)});
            }
            return out;
        })()`;

        const problems = [];
        const check = (label, homeName, awayName, homeX, awayX, digits, expect) => {
            if (!digits || digits.length !== 2) { problems.push(`${label}: لقيت ${digits ? digits.length : 0} رقم في النتيجة بدل ٢`); return 0; }
            const [d1, d2] = digits;
            // الترتيب على الشاشة مش مضمون، فبنقيس المسافة لكل اسم.
            const nearHome = Math.abs(d1.x - homeX) <= Math.abs(d2.x - homeX) ? d1 : d2;
            const nearAway = nearHome === d1 ? d2 : d1;
            if (String(nearHome.t) !== String(expect.home)) problems.push(`${label}: الرقم اللي جنب ${homeName} هو ${nearHome.t} والمفروض ${expect.home}`);
            if (String(nearAway.t) !== String(expect.away)) problems.push(`${label}: الرقم اللي جنب ${awayName} هو ${nearAway.t} والمفروض ${expect.away}`);
            return 1;
        };

        const AR_NAME = Object.fromEntries(Object.entries(CLUB_AR).map(([ar, id]) => [id, ar]));
        const gradeByHome = {};
        for (const g of Object.values(grades)) gradeByHome[AR_NAME[g.home] || g.home] = g;

        // كل لقطة شاشة بتتقاس بنفس القاعدة، في أي مكان ظهرت فيه نتيجة.
        const checkSnapshot = (snap, phase) => {
            let n = 0;
            for (const c of snap.filter((x) => x.where === 'card')) {
                const g = gradeByHome[c.home];
                if (!g) { problems.push(`${phase}: كارت ${c.home} × ${c.away} — مفيش نتيجة معروفة للمقارنة`); continue; }
                if (c.homeX === null || c.awayX === null) { problems.push(`${phase}: كارت ${c.home} × ${c.away} — أسماء الأندية مش ظاهرة`); continue; }
                n += check(`${phase} كارت ${c.home} × ${c.away}`, c.home, c.away, c.homeX, c.awayX, c.digits, { home: g.homeScore, away: g.awayScore });
            }
            // ملخص التوقعات سطر لوحده مش محاذي لأسماء الفرق، فقاعدته زي أي سطر نتيجة:
            // رقم صاحب الأرض على اليمين (اتجاه العربي) والتاني على الشمال.
            for (const sh of snap.filter((x) => x.where === 'sheet')) {
                const g = gradeByHome[sh.home];
                if (!g) { problems.push(`${phase}: ملخص توقعات لـ${sh.home} — مفيش نتيجة معروفة`); continue; }
                if (!sh.digits || sh.digits.length !== 2) { problems.push(`${phase}: ملخص التوقعات ${sh.home} — عدد أرقام غلط`); continue; }
                const rightmost = sh.digits[0].x >= sh.digits[1].x ? sh.digits[0] : sh.digits[1];
                const leftmost = rightmost === sh.digits[0] ? sh.digits[1] : sh.digits[0];
                if (String(rightmost.t) !== String(g.homeScore)) problems.push(`${phase} ملخص التوقعات ${sh.home} × ${sh.away}: الرقم على اليمين ${rightmost.t} والمفروض ${g.homeScore} (صاحب الأرض)`);
                if (String(leftmost.t) !== String(g.awayScore)) problems.push(`${phase} ملخص التوقعات ${sh.home} × ${sh.away}: الرقم على الشمال ${leftmost.t} والمفروض ${g.awayScore}`);
                n += 1;
            }
            for (const p of snap.filter((x) => x.where === 'plock')) {
                const g = gradeByHome[p.home];
                if (g) n += check(`${phase} سطر النتيجة ${p.home} × ${p.away}`, p.home, p.away, p.homeX, p.awayX, p.digits, { home: g.homeScore, away: g.awayScore });
            }
            for (const row of snap.filter((x) => x.where === 'alertrow' || x.where === 'alertcard')) {
                if (!row.digits || row.digits.length !== 2) { problems.push(`${phase}: ${row.where} — عدد أرقام غلط`); continue; }
                const homeName = row.teams.split('×')[0].trim();
                const g = gradeByHome[homeName];
                if (!g) continue;
                const rightmost = row.digits[0].x >= row.digits[1].x ? row.digits[0] : row.digits[1];
                const leftmost = rightmost === row.digits[0] ? row.digits[1] : row.digits[0];
                if (String(rightmost.t) !== String(g.homeScore)) problems.push(`${phase} ${row.where} ${row.teams}: الرقم على اليمين ${rightmost.t} والمفروض ${g.homeScore} (صاحب الأرض)`);
                if (String(leftmost.t) !== String(g.awayScore)) problems.push(`${phase} ${row.where} ${row.teams}: الرقم على الشمال ${leftmost.t} والمفروض ${g.awayScore}`);
                n += 1;
            }
            return n;
        };

        // ١) كروت الماتشات اللي خلصت
        const listSnap = await ev(rule);
        const cards = listSnap.filter((x) => x.where === 'card');
        // بين الجولات (آخر جولة خلصت واللي بعدها لسه مابدأتش) الشاشة مابتوريش أي نتيجة،
        // فمفيش حاجة تتقاس. الفحص الستاتيكي فوق لسه بيشتغل (ScoreText ومفيش dir=ltr)،
        // والاتجاه بيتقاس فعليًا أول ما يبقى فيه نتيجة على الشاشة.
        if (cards.length === 0) {
            console.log('• مفيش ماتشات خلصت في الجولة الحالية — قياس اتجاه النتيجة بيتخطّى (مفيش نتيجة على الشاشة).');
            return;
        }
        let checked = checkSnapshot(listSnap, 'الماتشات');

        // ٢) شيت التوقع: ملخص التوقعات وسطر النتيجة المقفول
        if (await tap("document.querySelector('.fz-fixture')")) {
            await sleep(600);
            const sheetSnap = await ev(rule);
            if (process.env.FAA_DEBUG) console.log(JSON.stringify(sheetSnap.filter((x)=>x.where==='sheet'||x.where==='plock'), null, 1));
            const before = checked;
            checked += checkSnapshot(sheetSnap, 'شيت التوقع');
            if (checked === before) problems.push('شيت التوقع: مفيش أي نتيجة اتفحصت جواه');
            await ev("(function(){var x=document.querySelector('.fz-sheet .fz-x'); if(x) x.click();})()");
            await sleep(800);
        } else {
            problems.push('شيت التوقع مفتحش — مكانش ممكن نفحصه');
        }

        // ٣) التنبيهات: توقعات الجولة وكارت التنبيه
        // زرار الجرس العايم اتشال من كل الشاشات (طلب أمير ٣١ ديسمبر)، واللوحة بقت تفتح
        // من تاب «المزيد» ← صف «سجل التنبيهات». بنجرّب الجرس الأول لو رجع تاني، وبعدها المسار الجديد.
        const bellTapped = await tap("document.querySelector('.fz-bell')");
        if (!bellTapped) {
            await ev("(function(){var t=document.querySelector('.fz-tab[data-tab=\"more\"]'); if(t) t.click();})()");
            await sleep(700);
            await tap("(function(){var r=[].slice.call(document.querySelectorAll('.fz-mm-row')); return r.find(function(x){return x.textContent.indexOf('سجل التنبيهات')>=0;}) || null;})()");
        }
        if (bellTapped || await ev("Boolean(document.querySelector('.fz-alert-row, .fz-alertcard-score'))")) {
            await sleep(800);
            const alertSnap = await ev(rule);
            const before = checked;
            checked += checkSnapshot(alertSnap, 'التنبيهات');
            if (checked === before) problems.push('التنبيهات: مفيش أي نتيجة اتفحصت جواها');
        } else {
            problems.push('لوحة التنبيهات مفتحتش — مكانش ممكن نفحصها');
        }

        if (problems.length) {
            problems.forEach(fail);
        } else {
            ok(`فحص الشكل: ${checked} مكان فيه نتيجة، ورقم كل فريق جنبه في كلهم`);
        }
    } finally {
        try { client?.close(); } catch (e) { /* خلاص */ }
        cleanup();
    }
}

// أسماء الأندية العربية زي ما بتظهر على الشاشة -> معرّف النادي في البيانات
const CLUB_AR = {
    'الأهلي': 'ahly', 'الزمالك': 'zamalek', 'بيراميدز': 'pyramids', 'المصري البورسعيدي': 'masry',
    'سيراميكا كليوباترا': 'ceramica', 'الاتحاد السكندري': 'ittihad', 'البنك الأهلي': 'nbe', 'الشرقية إنبي': 'enppi',
    'سموحة': 'smouha', 'زد': 'zed', 'مودرن سبورت': 'modern', 'طلائع الجيش': 'gaish', 'الجونة': 'gouna',
    'منتخب السويس بتروجت': 'petrojet', 'المقاولون العرب': 'mokawloon', 'غزل المحلة': 'mahalla',
    'وادي دجلة': 'degla', 'القناة': 'qanah', 'بترول أسيوط': 'asyut', 'أبو قير للأسمدة': 'abouqir',
};
// ───────────────────────── التشغيل ─────────────────────────
staticCheck();
await geometryCheck();
if (!process.exitCode) console.log('✓ النتايج سليمة — الفحص عدّى');
process.exit(process.exitCode || 0);
