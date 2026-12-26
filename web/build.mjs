// Static build: bundles src/ into dist/main.js and copies public/ next to it.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

await build({
    entryPoints: [path.join(root, 'web/entry.tsx')],
    bundle: true,
    minify: true,
    sourcemap: false,
    format: 'iife',
    target: ['es2019'],
    // المصدر مكتوب بـJSX الجديد (automatic runtime) زي بيلد الاستضافة؛ من غير السطرين دول
    // esbuild بيولّد React.createElement وملفات كتير مش مستوردة React فالشاشة بتقع.
    jsx: 'automatic',
    jsxImportSource: 'react',
    outfile: path.join(dist, 'main.js'),
    loader: { '.png': 'file', '.webp': 'file', '.jpg': 'file', '.svg': 'file', '.woff2': 'file' },
    alias: { '@instinct/files': path.join(root, 'web/instinct-files-shim.tsx') },
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [keepAbsolute],
    logLevel: 'info',
});

// الداتا في ملف لوحدها: بيتحمّل بالتوازي مع main.js وبيتكاش لوحده،
// فالباندل بيصغر والصفحة الأولى مش مستنية الـ٢٠٠ كيلو داتا تتحل جوه الـJS.
const liveRaw = readFileSync(path.join(root, 'fz-g19/src/liveData.json'), 'utf8');
mkdirSync(path.join(dist, 'data'), { recursive: true });
writeFileSync(path.join(dist, 'data/liveData.js'), `window.__LIVE__=JSON.parse(${JSON.stringify(liveRaw)});`);

// بصمة على اسم الملفات عشان الكاش يبقى سنة كاملة من غير ما التحديث اليومي يكسره
const short = (f) => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 10);
const jsHash = short(path.join(dist, 'main.js'));
const cssHash = short(path.join(dist, 'main.css'));
renameSync(path.join(dist, 'main.js'), path.join(dist, `main.${jsHash}.js`));
renameSync(path.join(dist, 'main.css'), path.join(dist, `main.${cssHash}.css`));

// index.html + static assets (crests, photos, leagues, fonts, icons, manifest)
let html = readFileSync(path.join(root, 'web/index.html'), 'utf8')
    .replace('/main.css', `/main.${cssHash}.css`)
    .replace('/main.js', `/main.${jsHash}.js`);
writeFileSync(path.join(dist, 'index.html'), html);
cpSync(path.join(root, 'web/manifest.webmanifest'), path.join(dist, 'manifest.webmanifest'));
cpSync(path.join(root, 'web/icons'), path.join(dist, 'icons'), { recursive: true });
cpSync(path.join(root, 'fz-g19/public'), dist, { recursive: true });

console.log('built ->', dist);
