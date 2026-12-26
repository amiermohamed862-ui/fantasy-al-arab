# -*- coding: utf-8 -*-
"""
بحث مراكز اللاعبين من قوايم 365scores — خطوة يومية بديلة/مساندة لقوايم FilGoal.

ليه: صفحات لاعيبة FilGoal بقت بتترندر بالجافاسكريبت وبقت ترجع صفحة فاضية من غير
قايمة لاعبين (اختبرناها بـChromium/Playwright وبرضه مفيش جدول). لكن 365scores —
نفس المصدر اللي بنسحب منه الجدول والماتشات — عندها endpoint بسيط لقايمة الفريق
بالمراكز:

    https://webws.365scores.com/web/squads/?competitors=<clubId>&langId=1

بيرجع JSON عادي: كل لاعب بالاسم + رقم القميص + المركز
(Goalkeeper / Defender / Midfielder / Attacker). يعني مفيش متصفح ولا Playwright.

إيه اللي بيعمله:
  ١) بيقرأ بول اللاعبين (fz-g19/src/liveData.json) ويلاقي اللي مركزه مش معروف.
  ٢) لكل نادي فيه لاعب ناقص، بيسحب قايمة الفريق من 365scores.
  ٣) بيطابق بالرقم + تشابه الاسم اللاتيني (nameEn). لو المركز متأكد (تطابق واحد
     من غير تعارض) بيكتبه في ar-positions.json بنفس شكل positions_research.py
     (pid → pos + source + url + match + date) فالبيلد بيطبّقه زي ما هو.
  ٤) أي لاعب مش متأكد منه بيفضل من غير مركز، والبيلد بيشيله (قاعدة أمير:
     مفيش اسم من غير مركز).

الاستخدام:
    python3 squads_365.py             # يطبّق ويكتب ar-positions.json
    python3 squads_365.py --dry       # يقول بس
    python3 squads_365.py --check     # يقارن بمراكز البول الحالية ويطلع نسبة الاتفاق
"""
import json, io, sys, glob, re, unicodedata, urllib.request, datetime, difflib

SQUAD_URL = 'https://webws.365scores.com/web/squads/?competitors=%d&langId=1'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; fantasy-al-arab/1.0)'}
LIVE = 'fz-g19/src/liveData.json'
POSMAP = 'ar-positions.json'
POS = {'Goalkeeper': 'GK', 'Defender': 'DF', 'Midfielder': 'MF', 'Attacker': 'FW'}
POS_AR = {'GK': 'حارس مرمى', 'DF': 'مدافع', 'MF': 'وسط', 'FW': 'مهاجم'}
DRY = '--dry' in sys.argv
CHECK = '--check' in sys.argv


def load(p):
    return json.load(io.open(p, encoding='utf-8'))


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def norm_latin(x):
    x = unicodedata.normalize('NFKD', (x or '')).encode('ascii', 'ignore').decode('ascii')
    x = re.sub(r'[^a-z ]', ' ', x.lower())
    return re.sub(r'\s+', ' ', x).strip()


def similar(a, b):
    """تشابه اسمين لاتينيين: تطابق/احتواء/تشابه حروف عالي."""
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    if a in b or b in a:
        return 0.95
    ta, tb = set(a.split()), set(b.split())
    jac = len(ta & tb) / len(ta | tb) if (ta | tb) else 0.0
    ratio = difflib.SequenceMatcher(None, a, b).ratio()
    last = difflib.SequenceMatcher(None, a.split()[-1], b.split()[-1]).ratio()
    return max(jac, ratio, last * 0.95)


def club_ids(live=None):
    """appId النادي ← id بتاع 365scores، من نفس ملف البول (مصدر واحد للحقيقة)."""
    live = live or load(LIVE)
    out = {}
    for lg in live.get('leagues') or []:
        for c in lg.get('clubs') or []:
            if c.get('appId') and c.get('id'):
                out[str(c['appId'])] = int(c['id'])
    return out


def squad(competitor_id):
    d = fetch(SQUAD_URL % competitor_id)
    squads = d.get('squads') or []
    if not squads:
        return []
    rows = []
    for a in squads[0].get('athletes') or []:
        pos = (a.get('position') or {}).get('name')
        if pos not in POS:
            continue
        rows.append({
            'num': a.get('jerseyNum'),
            'name': a.get('name') or a.get('shortName') or '',
            'short': a.get('shortName') or '',
            'pos': POS[pos],
            'posAr': POS_AR[POS[pos]],
        })
    return rows


def pick(player, rows):
    """أفضل تطابق للاعب في القايمة: بالرقم أولاً، وبعدين بالاسم."""
    en = norm_latin(player.get('nameEn') or player.get('name'))
    num = player.get('num')
    try:
        num = int(num) if num not in (None, '') else None
    except (TypeError, ValueError):
        num = None
    scored = []
    for r in rows:
        s_name = max(similar(en, norm_latin(r['name'])), similar(en, norm_latin(r['short'])))
        same_num = num is not None and r.get('num') == num
        score = s_name + (0.35 if same_num else 0)
        scored.append((score, s_name, same_num, r))
    if not scored:
        return None, 'no roster'
    scored.sort(key=lambda x: -x[0])
    best = scored[0]
    if best[1] < 0.72:
        return None, 'no name match'
    if len(scored) > 1:
        second = scored[1]
        # تعارض: تطابقان بنفس القوة ومركزين مختلفين
        if abs(best[0] - second[0]) < 0.02 and best[3]['pos'] != second[3]['pos']:
            return None, 'ambiguous'
    r = best[3]
    tag = '%s #%s %s' % (r['name'], r.get('num') if r.get('num') is not None else '-', r['posAr'])
    return r, tag


def main():
    live = load(LIVE)
    pool = live['egyptPlayers']
    ids = club_ids(live)
    cache = {}

    if CHECK:
        # قارن المراكز المحسوبة من 365scores بمراكز البول الحالية
        ok = bad = miss = 0
        diffs = []
        for p in pool:
            club = p.get('club')
            if club not in ids:
                continue
            if club not in cache:
                try:
                    cache[club] = squad(ids[club])
                except Exception as e:
                    cache[club] = []
                    print('  fetch failed', club, e)
            hit, tag = pick(p, cache[club])
            if not hit:
                miss += 1
                continue
            if hit['pos'] == p.get('pos'):
                ok += 1
            else:
                bad += 1
                diffs.append((p['name'], p.get('nameEn'), p.get('pos'), hit['pos'], tag, club))
        total = ok + bad
        print('agreement: %d/%d = %.1f%% | unmatched %d' % (ok, total, (100.0 * ok / total) if total else 0, miss))
        for d in diffs[:25]:
            print('   diff', d)
        return

    missing = [p for p in pool if p.get('posUnknown')]
    print('players without position:', len(missing))
    if not missing:
        print('nothing to research — كل اللاعيبة عندها مركز')
        return

    old = load(POSMAP) if glob.glob(POSMAP) else {}
    fixed, unknown = [], []
    for p in missing:
        if old.get(p['pid'], {}).get('pos'):
            continue  # مركزه متسجل بالفعل من بحث سابق (FilGoal مثلاً) — مش بنكتب فوقه
        club = p.get('club')
        if club not in ids:
            unknown.append((p['name'], club, 'no club id'))
            continue
        if club not in cache:
            try:
                cache[club] = squad(ids[club])
            except Exception as e:
                cache[club] = []
                print('  fetch failed', club, e)
        hit, tag = pick(p, cache[club])
        if not hit:
            unknown.append((p['name'], club, tag))
            continue
        fixed.append((p['pid'], p['name'], club, hit, tag))
        old[p['pid']] = {
            'pos': hit['pos'], 'name': p['name'], 'club': club,
            'source': '365scores', 'url': SQUAD_URL % ids[club],
            'match': tag, 'date': datetime.date.today().isoformat(),
        }

    print('positions fixed from 365scores squads:', len(fixed))
    for pid, name, club, hit, tag in fixed:
        print('   +', name, club, '->', hit['posAr'], '(%s)' % tag)
    print('still missing:', len(unknown))
    for name, club, why in unknown:
        print('   -', name, club, '|', why)

    if not DRY and fixed:
        io.open(POSMAP, 'w', encoding='utf-8').write(json.dumps(old, ensure_ascii=False, indent=1))
        print('written', POSMAP)


if __name__ == '__main__':
    main()
