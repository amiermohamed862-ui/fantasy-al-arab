// حارس باندل الفانز: نسخة الفانز (v2) ممنوع يكون فيها أي مفتاح أو أي طريق للموديل.
// بيفحص كل ملفات dist ما عدا باندل نسخة المالك (control.*.js) وصفحته.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const files = readdirSync(dist).filter((f) => f.endsWith('.js') && !/^control\.[A-Za-z0-9]+\.js$/.test(f));

const rules = [
    { name: 'Gemini endpoint', re: /generativelanguage\.googleapis\.com/i },
    { name: 'Gemini key storage', re: /fantasy-arab\.geminikey/i },
    { name: 'Gemini key function', re: /getVisionKey|setVisionKey|clearVisionKey/ },
    { name: 'Gemini model name', re: /gemini-[0-9]/i },
    { name: 'Google API key', re: /AIza[0-9A-Za-z_-]{20,}/ },
    { name: 'vision module', re: /visioncheck|kitverify/ },
    { name: 'key rotation endpoint', re: /\/key\b[^a-z]/ },
];

let bad = 0;
for (const f of files) {
    const text = readFileSync(path.join(dist, f), 'utf8');
    for (const r of rules) {
        if (r.re.test(text)) {
            bad++;
            console.error(`✗ ${f}: لقيت ${r.name} في باندل الفانز`);
        }
    }
}
if (!files.length) {
    console.error('✗ dist فاضي — البيلد ما اشتغلش');
    process.exit(1);
}
if (bad) {
    console.error(`\nباندل الفانز فيه ${bad} حاجة ممنوعة. البيلد لازم يفشل قبل النشر.`);
    process.exit(1);
}
console.log(`✓ باندل الفانز نضيف: ${files.length} ملف، مفيش مفتاح ولا نداء لموديل رؤية.`);
