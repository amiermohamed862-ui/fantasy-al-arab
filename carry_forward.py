# -*- coding: utf-8 -*-
# ============================================================================
# حارس الهوية: بعد ما البيلد اليومي يكتب liveData.json، السكربت ده بيقارنه بنسخة
# اليوم اللي فات (من git HEAD) ويتأكد إن مفيش لاعب اتشال ولا اتغير pid من غير سبب.
#   ١) لاعب موجود في الاتنين بنفس الـpid → زي ما هو.
#   ٢) لاعب نفس الشخص بس الـpid اتغير (نفس النادي + نفس الاسم الإنجليزي) → بيرجع
#      الـpid والاسم العربي القديمين، لأن التشكيلات المحفوظة على الأجهزة مربوطة بالـpid.
#   ٣) لاعب كان موجود ومش موجود خالص في الجديد → بيترجع زي ما هو (مش بنشيل حد بالسكوت).
# أي حالة بتتطبع في اللوج.
# ============================================================================
import json, io, re, subprocess, sys, collections, difflib

LIVE = 'fz-g19/src/liveData.json'


def norm(x):
    x = (x or '').strip().lower()
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ى', 'ي'), ('ة', 'ه')):
        x = x.replace(a, b)
    return re.sub(r'\s+', ' ', x)


def load_prev():
    try:
        raw = subprocess.check_output(['git', 'show', 'HEAD:' + LIVE], stderr=subprocess.DEVNULL)
        return json.loads(raw.decode('utf-8'))
    except Exception as e:
        print('carry-forward: مفيش نسخة قديمة نقارن بيها —', e)
        return None


def main():
    prev = load_prev()
    if not prev:
        return 0
    cur = json.load(io.open(LIVE, encoding='utf-8'))
    new_rows = cur['egyptPlayers']
    by_pid = {r['pid']: r for r in new_rows if r.get('pid') and r['pid'] != 'null'}
    key = lambda r: (r.get('club'), norm(r.get('nameEn') or r.get('name')))
    by_key = collections.defaultdict(list)
    for r in new_rows:
        by_key[key(r)].append(r)

    # تقاعدات يدوية معتمدة (pid-retire.json): مش بنرجّع الـpid القديم ولا بنعترض على شيله.
    import os
    retire = {}
    if os.path.exists('pid-retire.json'):
        retire = json.load(io.open('pid-retire.json', encoding='utf-8'))

    rekeyed, restored, dropped_null = [], [], []
    claimed = set()
    for old in prev['egyptPlayers']:
        opid = old.get('pid')
        if opid in retire:
            continue
        if opid in by_pid:
            claimed.add(opid)
            continue
        # نفس الشخص لو الاسم الإنجليزي متطابق، أو الاسم العربي قريب جدًا، في نفس النادي.
        cand, best = None, 0.0
        for c in new_rows:
            if c.get('club') != old.get('club') or c.get('pid') in claimed:
                continue
            en_same = norm(c.get('nameEn')) == norm(old.get('nameEn')) and norm(old.get('nameEn'))
            ar = difflib.SequenceMatcher(None, norm(c.get('name')), norm(old.get('name'))).ratio()
            score = 1.0 if en_same else ar
            if score >= 0.85 and score > best:
                cand, best = c, score
        if cand is not None:
            dropped_null.append((old['name'], cand.get('pid'), opid))
            cand['pid'] = opid
            cand['id'] = opid
            cand['name'] = old['name']
            by_pid[opid] = cand
            claimed.add(cand.get('pid'))
            rekeyed.append((old['name'], opid))
        else:
            restored.append((old['name'], old.get('clubName'), opid))
            new_rows.append(old)
            by_pid[opid] = old

    # أي سطر لسه من غير pid سليم بيخرج من البول (مش بنخترع هوية).
    bad = [r for r in new_rows if not r.get('pid') or r['pid'] == 'null']
    if bad:
        print('carry-forward: سطور من غير pid اتشالت:', [(r.get('name'), r.get('clubName')) for r in bad])
        new_rows = [r for r in new_rows if r.get('pid') and r['pid'] != 'null']

    cur['egyptPlayers'] = new_rows
    io.open(LIVE, 'w', encoding='utf-8').write(json.dumps(cur, ensure_ascii=False, separators=(',', ':')))
    print('carry-forward: pid اترجع لناسه', len(rekeyed), rekeyed)
    print('carry-forward: لاعبين رجعوا للبول', len(restored), restored)
    print('carry-forward: players now', len(new_rows))
    return 0


if __name__ == '__main__':
    sys.exit(main())
