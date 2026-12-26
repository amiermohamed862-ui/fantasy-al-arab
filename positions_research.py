# -*- coding: utf-8 -*-
"""
بحث مراكز اللاعبين الناقصة — خطوة يومية في تحديث فانتزي العرب.

إيه اللي بيعمله:
  ١) بيقرأ بول اللاعبين (fz-g19/src/liveData.json) ويلاقي كل لاعب مركزه مش معروف.
  ٢) بيقرأ قوايم الأندية اللي اتسحبت من FilGoal (ملفات نصية في /downloads/fg/<club>.txt،
     اسم الملف = appId النادي). السحب نفسه بيحصل بأداة القراءة اللي بتشتغل الجافاسكريبت
     (FilGoal صفحاتها بتترندر في المتصفح، فـ curl لوحده بيرجع صفحة فاضية).
  ٣) بيطابق كل لاعب بالرقم + الاسم. لو القايمة متأكدة (مركز واحد بس) بيكتب المركز في
     ar-positions.json مع المصدر والتاريخ. لو في تعارض أو مفيش تطابق، اللاعب بيفضل
     من غير مركز، وبالتالي بيتشال من البول في البيلد (قاعدة أمير: مفيش اسم بدون مركز).
  ٤) بيطبع لوج: كام مركز اتظبط، وكام لسه ناقص بأسماءهم.

الاستخدام (من /downloads):
    python3 positions_research.py            # يطبّق ويحدّث ar-positions.json
    python3 positions_research.py --dry      # يقول بس، من غير ما يكتب
    python3 positions_research.py --pool PATH  # يشتغل على بول تاني (اختبار)

الأندية و ids بتاعة FilGoal (لو نادي جديد دخل الدوري: ضيف سطره هنا):
"""
import json, io, re, sys, glob, os, difflib

FG_IDS = {
    'ahly': 1, 'zamalek': 2, 'mahalla': 7, 'masry': 8, 'mokawloon': 11, 'qanah': 12,
    'ittihad': 13, 'enppi': 150, 'gaish': 304, 'asyut': 610, 'gouna': 617, 'petrojet': 653,
    'abouqir': 812, 'smouha': 860, 'degla': 1016, 'pyramids': 1451, 'zed': 1683,
    'nbe': 2188, 'ceramica': 12723, 'modern': 12724,
}
FG_URL = 'https://www.filgoal.com/teams/%d/players'
POS = {'حارس مرمى': 'GK', 'مدافع': 'DF', 'وسط': 'MF', 'مهاجم': 'FW'}

LIVE = 'fz-g19/src/liveData.json'
POSMAP = 'ar-positions.json'
ROSTERS = 'fg'


def norm(x):
    x = re.sub(r'[\u064B-\u0652\u0640]', '', x or '')
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ى', 'ي'), ('ة', 'ه'), ('ؤ', 'و'), ('ئ', 'ي')):
        x = x.replace(a, b)
    return re.sub(r'\s+', ' ', x).strip()


def parse_roster(path):
    """صفوف القايمة من نص الصفحة: | رقم | ...الاسم... | المركز | الجنسية |"""
    rows = []
    for line in io.open(path, encoding='utf-8'):
        m = re.match(r'\|\s*(\d*)\s*\|\s*!\[\]\([^)]*\)\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|', line)
        if not m:
            continue
        num, name, pos = m.group(1).strip(), m.group(2).strip(), m.group(3).strip()
        if pos in POS and name:
            rows.append({'num': num, 'name': name, 'pos': POS[pos], 'posAr': pos})
    return rows


def similar(a, b):
    """نفس الاسم تقريباً: تطابق، أو احتواء، أو تشابه حروف عالي."""
    if not a or not b:
        return False
    if a == b or a in b or b in a:
        return True
    if a.replace(' ', '') in b.replace(' ', '') or b.replace(' ', '') in a.replace(' ', ''):
        return True
    ta, tb = set(a.split()), set(b.split())
    if ta and tb and len(ta & tb) / len(ta | tb) >= 0.6:
        return True
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.78


def surname_ratio(a, b):
    """تشابه آخر كلمة في الاسم (اسم الشهرة) — بيتحمّل فرق حرف واحد."""
    ta, tb = a.split(), b.split()
    if not ta or not tb:
        return 0
    return difflib.SequenceMatcher(None, ta[-1], tb[-1]).ratio()


def pick(player, rows):
    """يرجع المركز لو التطابق واضح، وإلا None."""
    n = norm(player['name'])
    num = str(player.get('num') or '')
    cands = []
    for r in rows:
        rn = norm(r['name'])
        same_num = bool(num) and r['num'] == num and r['num'] not in ('', '0')
        if same_num:
            # الرقم هو المفتاح: بنسمح بتشابه في الاسم أو في اسم الشهرة
            ok = similar(n, rn) or surname_ratio(n, rn) >= 0.85
        else:
            # من غير رقم: لازم الاسم نفسه أو محتوى في التاني بالحرف
            ok = (not r['num']) and (rn == n or n in rn or rn in n)
        if ok:
            cands.append(r)
    if not cands:
        return None
    positions = {c['pos'] for c in cands}
    if len(positions) != 1:
        return None  # تعارض: مش متأكد
    best = cands[0]
    return {'pos': best['pos'], 'posAr': best['posAr'], 'match': '%s #%s %s' % (best['name'], best['num'], best['posAr'])}


def main():
    args = sys.argv[1:]
    dry = '--dry' in args
    pool_path = LIVE
    if '--pool' in args:
        pool_path = args[args.index('--pool') + 1]

    pool = json.load(io.open(pool_path, encoding='utf-8'))['egyptPlayers']
    unknown = [p for p in pool if p.get('posUnknown')]
    print('players without position:', len(unknown))
    if not unknown:
        print('nothing to research — كل اللاعيبة عندها مركز')
        return

    rosters = {}
    for f in glob.glob(os.path.join(ROSTERS, '*.txt')):
        club = os.path.basename(f)[:-4]
        rosters[club] = parse_roster(f)

    old = json.load(io.open(POSMAP, encoding='utf-8')) if os.path.exists(POSMAP) else {}
    fixed, missing = [], []
    for p in unknown:
        club = p.get('club')
        rows = rosters.get(club)
        if not rows:
            missing.append((p['name'], p.get('clubName'), 'مفيش قايمة مسحوبة للنادي'))
            continue
        hit = pick(p, rows)
        if not hit:
            missing.append((p['name'], p.get('clubName'), 'مفيش تطابق متأكد'))
            continue
        fixed.append((p['pid'], p['name'], club, hit))
        old[p['pid']] = {
            'pos': hit['pos'], 'name': p['name'], 'club': club,
            'source': 'filgoal', 'url': FG_URL % FG_IDS.get(club, 0),
            'match': hit['match'], 'date': 'auto',
        }

    print('positions fixed:', len(fixed))
    for pid, name, club, hit in fixed:
        print('   +', name, club, '->', hit['posAr'], '(%s)' % hit['match'])
    print('still missing:', len(missing))
    for name, club, why in missing:
        print('   -', name, club, '|', why)

    if not dry:
        io.open(POSMAP, 'w', encoding='utf-8').write(json.dumps(old, ensure_ascii=False, indent=1))
        print('written', POSMAP)


if __name__ == '__main__':
    main()
