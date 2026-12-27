#!/bin/sh
# حارس قبل أي push: مفيش مفتاح Gemini ولا أي مفتاح API بيتكتب في الريبو.
# المفتاح بيتخزن في متصفح المستخدم بس، فمفيش سبب يظهر هنا.
cd "$(dirname "$0")/.." || exit 1
PAT='AIza[0-9A-Za-z_-]{20,}'
hits=$(grep -rnE "$PAT" --include='*.ts' --include='*.tsx' --include='*.js' --include='*.json' --include='*.html' --include='*.css' --include='*.sh' . 2>/dev/null | grep -v node_modules | grep -v '^\./dist/')
if [ -n "$hits" ]; then
  echo "$hits"
  echo "مفتاح ظاهر في الملفات اللي فوق — ممنوع." >&2
  exit 1
fi
tracked=$(git ls-files -z | xargs -0 grep -lE "$PAT" 2>/dev/null)
if [ -n "$tracked" ]; then
  echo "$tracked"
  echo "مفتاح في ملف متتبَّع في الريبو — ممنوع." >&2
  exit 1
fi
echo "مفيش أي مفتاح في الريبو."
