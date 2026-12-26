// Static build: bundles src/ into dist/ with code splitting, then writes index.html.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// Absolute URLs like /fonts/... /crests/... are served from public/, not bundled.
const keepAbsolute = {
    name: 'keep-absolute-assets',
    setup(b) {
        b.onResolve({ filter: /^\// }, (a) => (a.kind === 'url-token' ? { path: a.path, external: true } : undefined));
    },
};

// ESM + splitting: التابات التقيلة (اسكاوتنج، ابداع، الإحصائيات، الدوريات، المدربين)
// بقت chunks بتتنزّل عند الطلب بدل ما تكون كلها في باندل واحد بيتحمّل مع أول فتحة.
const result = await build({
    entryPoints: [{ in: path.join(root, 'web/entry.tsx'), out: 'main' }],
    bundle: true,
    minify: true,
    sourcemap: false,
    format: 'esm',
    splitting: true,
    target: ['es2019'],
    // المصدر مكتوب بـJSX الجديد (automatic runtime) زي بيلد الاستضافة؛ من غير السطرين دول
    // esbuild بيولّد React.createElement وملفات كتير مش مستوردة React فالشاشة بتقع.
    jsx: 'automatic',
    jsxImportSource: 'react',
    outdir: dist,
    entryNames: '[name].[hash]',
    chunkNames: 'chunk.[hash]',
    assetNames: 'asset.[hash]',
    loader: { '.png': 'file', '.webp': 'file', '.jpg': 'file', '.svg': 'file', '.woff2': 'file' },
    // Preact بدل React: نفس الـAPI (hooks + createRoot + lazy/Suspense) بحجم أقل بكتير،
    // وده اللي بيقلل وقت تحليل الـJS على الموبايل.
    alias: {
        '@instinct/files': path.join(root, 'web/instinct-files-shim.tsx'),
        'react-dom/client': 'preact/compat/client',
        'react-dom': 'preact/compat',
        'react/jsx-runtime': 'preact/jsx-runtime',
        'react/jsx-dev-runtime': 'preact/jsx-dev-runtime',
        'react': 'preact/compat',
    },
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [keepAbsolute],
    metafile: true,
    logLevel: 'info',
});

// أسماء الملفات فيها بصمة من esbuild نفسه، فالكاش بيبقى سنة كاملة من غير ما التحديث اليومي يكسره
const outputs = Object.keys(result.metafile.outputs);
const entryJs = outputs.find((f) => /main\.[A-Za-z0-9]+\.js$/.test(f));
const entryCss = outputs.find((f) => /main\.[A-Za-z0-9]+\.css$/.test(f));
if (!entryJs || !entryCss) throw new Error('main bundle not found in build output');

// الداتا في ملف لوحدها: بيتحمّل بالتوازي مع main.js وبيتكاش لوحده،
// فالباندل بيصغر والصفحة الأولى مش مستنية الداتا تتحل جوه الـJS.
const liveRaw = readFileSync(path.join(root, 'fz-g19/src/liveData.json'), 'utf8');
mkdirSync(path.join(dist, 'data'), { recursive: true });
writeFileSync(path.join(dist, 'data/liveData.js'), `window.__LIVE__=JSON.parse(${JSON.stringify(liveRaw)});`);

// رقم نسخة على رابط الداتا: من غير كده المتصفح بيفضل يقرا نسخة قديمة من الكاش
// والتحديث اليومي مبيبانش. الرقم بيتغير مع أي تغيير في محتوى liveData.json.
const liveVer = createHash('sha1').update(liveRaw).digest('hex').slice(0, 10);

// مسار النشر: GitHub Pages بيخدم المشروع تحت /<repo>/، فكل مسار مطلق بيتحول للمسار ده.
// على Netlify BASE_PATH فاضي فكل حاجة زي ما هي.
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');

// index.html + static assets (crests, photos, leagues, fonts, icons, manifest)
// الـCSS بيتحط جوه الـHTML: طلب أقل قبل أول رسم، والملف نفسه مش بيتغير مع كل بيلد
// (الـindex.html بيتحقق من السيرفر كل مرة فمش بيتنزّل تاني لو مش متغير).
const cssText = readFileSync(entryCss, 'utf8');
rmSync(entryCss, { force: true });
let html = readFileSync(path.join(root, 'web/index.html'), 'utf8')
    .replace('<link rel="stylesheet" href="/main.css" />', '<style>' + cssText + '</style>')
    .replace('/main.js', '/' + path.basename(entryJs))
    .split('/data/liveData.js').join('/data/liveData.js?v=' + liveVer);
writeFileSync(path.join(dist, 'index.html'), html);
// الـmanifest بيتولّد بالمسار الصح: start_url وscope وid والأيقونات كلهم تحت مجلد المشروع
// (على Netlify BASE فاضي فيبقوا من الجذر، وعلى GitHub Pages بيبقوا /fantasy-al-arab/).
{
    const tpl = JSON.parse(readFileSync(path.join(root, 'web/manifest.webmanifest'), 'utf8'));
    const withBase = (u) => (BASE && u.indexOf('/') === 0 ? BASE + u : u);
    const man = {
        ...tpl,
        id: withBase(tpl.id || '/'),
        start_url: withBase(tpl.start_url || '/'),
        scope: withBase(tpl.scope || '/'),
        icons: (tpl.icons || []).map((ic) => ({ ...ic, src: withBase(ic.src) })),
    };
    writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify(man, null, 2));
}
cpSync(path.join(root, 'web/sw.js'), path.join(dist, 'sw.js'));
cpSync(path.join(root, 'web/icons'), path.join(dist, 'icons'), { recursive: true });
cpSync(path.join(root, 'fz-g19/public'), dist, { recursive: true });

// تحويل المسارات المطلقة لمسارات تحت مجلد المشروع (Pages) — في الـHTML والـJS والـCSS
if (BASE) {
    const prefixes = ['/main.', '/chunk.', '/data/', '/crests/', '/photos/', '/leagues/', '/fonts/', '/icons/', '/sounds/', '/sw.js', '/manifest.webmanifest'];
    const fix = (text) => {
        let out = text;
        for (const pre of prefixes) {
            out = out.split('"' + pre).join('"' + BASE + pre);
            out = out.split("'" + pre).join("'" + BASE + pre);
            out = out.split('`' + pre).join('`' + BASE + pre);
            out = out.split('url(' + pre).join('url(' + BASE + pre);
        }
        return out;
    };
    const jsFiles = readdirSync(dist).filter((f) => f.endsWith('.js'));
    for (const f of jsFiles) {
        const full = path.join(dist, f);
        writeFileSync(full, fix(readFileSync(full, 'utf8')));
    }
    writeFileSync(path.join(dist, 'index.html'), fix(readFileSync(path.join(dist, 'index.html'), 'utf8')));
}

console.log('built ->', dist, path.basename(entryJs), path.basename(entryCss), 'chunks:', outputs.filter((f) => f.includes('chunk.')).length, 'base:', BASE || '(none)');
