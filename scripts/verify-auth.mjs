// فحص أمان الدخول: بيفشل البيلد لو القواعد اتفتحت أو الدخول اتوصّل والقواعد لسه ناقصة.
// ١) ممنوع أي `if true` (وضع الاختبار) في firestore.rules.
// ٢) ملف اللاعب لازم يكون مقفول على صاحبه (request.auth.uid == uid).
// ٣) مجموعات الأدمن لازم تكون على حساب أمير بس (isOwner).
// ٤) لو الدخول بقى متوصّل فعلاً (registerProvider في authprovider)، لازم uid أمير
//    يبقى متحط في القواعد — ممنوع تنشر دخول بصلاحية أدمن معمّلة.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fails = [];
const rulesPath = path.join(root, 'firestore.rules');

if (!existsSync(rulesPath)) fails.push('firestore.rules مش موجود');
const rules = existsSync(rulesPath) ? readFileSync(rulesPath, 'utf8') : '';
// بنشيل التعليقات قبل الفحص، عشان شرح في تعليق ميتحسبش نداء حقيقي.
const provider = readFileSync(path.join(root, 'fz-g19/src/authprovider.ts'), 'utf8')
    .split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');

if (rules) {
    // وضع الاختبار: أي allow بـ if true
    const lines = rules.split('\n');
    lines.forEach((line, i) => {
        if (/allow\s+[a-z,\s]+:\s*if\s+true/.test(line)) fails.push(`وضع اختبار في firestore.rules سطر ${i + 1}: ${line.trim()}`);
    });
    const usersBlock = /match \/users\/\{uid\} \{([\s\S]*?)\n    \}/.exec(rules);
    if (!usersBlock) fails.push('مفيش قاعدة لـ users/{uid}');
    else {
        const b = usersBlock[1];
        if (!/allow read:\s*if[^;]*isMe\(uid\)/.test(b)) fails.push('قراءة ملف اللاعب مش مقفولة على صاحبه (isMe(uid))');
        if (!/allow (create|update):\s*if[^;]*isMe\(uid\)/.test(b)) fails.push('كتابة ملف اللاعب مش مقفولة على صاحبه (isMe(uid))');
        if (/role\s*==\s*'admin'/.test(b)) fails.push('القواعد بتسمح للاعب يبقى أدمن');
    }
    const adminBlock = /match \/admin\/\{doc\} \{([\s\S]*?)\n    \}/.exec(rules);
    if (!adminBlock) fails.push('مفيش قاعدة لمجموعات الأدمن');
    else if (!/allow read, write:\s*if isOwner\(\)/.test(adminBlock[1])) fails.push('مجموعات الأدمن مش على حساب أمير لوحده (isOwner)');
}

// "متوصّل" يعني فيه نداء حقيقي لمزوّد، مش تعريف الدالة نفسها.
const authWired = /registerProvider\(\s*['"](google|facebook)['"]/.test(provider);
if (authWired && /OWNER_UID_PENDING/.test(rules)) {
    fails.push('الدخول متوصّل وuid أمير لسه مش متحط في firestore.rules');
}

if (fails.length) {
    console.error('فشل فحص أمان الدخول:');
    fails.forEach((f) => console.error(' - ' + f));
    process.exit(1);
}
console.log(`فحص أمان الدخول تمام${authWired ? '' : ' (الدخول لسه مش متوصّل، فقواعد الأدمن مش مستخدمة بعد)'}.`);
