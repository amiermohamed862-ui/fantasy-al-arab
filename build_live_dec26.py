# -*- coding: utf-8 -*-
# ============================================================================
# قاعدتان دائمتان في خط التحديث اليومي (طلب أمير ٢٦ ديسمبر ٢٠٢٦):
#   ١) أي حد في قايمة المدربين (تاب «المدربين» = fz-g19/src/coachesData.ts)
#      دخل بول اللاعبين بيتشال أوتوماتيك قبل النشر، في أي نادي.
#      العلامة: مركزه مش معروف + مفيش رقم قميص (أو ٠ / -١) + مفيش قيمة سوقية،
#      والنادي بتاعه فيه مدرب في القايمة. كل حالة بتتطبع في لوج البيلد.
#   ٢) أي اسم لاتيني في بول اللاعبين بيتعرب قبل النشر: قاموس
#      ar-names-extra.json (إنجليزي ← عربي) الأول، وبعدين تعريب صوتي تقريبي،
#      ولو فضل حرف لاتيني واحد البيلد بيقف وما بيتنشرش.
# ============================================================================
import json, io, collections, statistics, datetime, re, os

LAT = re.compile(r'[A-Za-z]')

def apply_kickoff_overrides(games):
    """تصحيح مواعيد اتأكدت من جدول رابطة الأندية (kickoff-overrides.json) فوق المصدر الآلي."""
    path = 'kickoff-overrides.json'
    if not os.path.exists(path):
        return games
    try:
        d = json.load(io.open(path, encoding='utf-8'))
    except Exception:
        return games
    until = d.get('applyUntil')
    if until:
        try:
            if datetime.datetime.now(datetime.timezone.utc) > datetime.datetime.fromisoformat(until):
                return games
        except ValueError:
            pass
    ov = {str(k): v['kickoff'] for k, v in (d.get('games') or {}).items() if isinstance(v, dict) and v.get('kickoff')}
    for g in games:
        k = ov.get(str(g.get('id')))
        if k:
            g['kickoff'] = k
    return games


def apply_home_away_fixes(games):
    """تصحيح جهة الأرض (home-away-fixes.json): بعض ماتشات المصدر الآلي بتيجي مقلوبة."""
    path = 'home-away-fixes.json'
    if not os.path.exists(path):
        return games
    try:
        d = json.load(io.open(path, encoding='utf-8'))
    except Exception:
        return games
    until = d.get('applyUntil')
    if until:
        try:
            if datetime.datetime.now(datetime.timezone.utc) > datetime.datetime.fromisoformat(until):
                return games
        except ValueError:
            pass
    swaps = {str(k) for k in (d.get('swaps') or {})}
    for g in games:
        if str(g.get('id')) in swaps:
            g['homeId'], g['awayId'] = g.get('awayId'), g.get('homeId')
    return games


def _norm(x):
    x = (x or '').strip().lower()
    for a, b in (('أ','ا'),('إ','ا'),('آ','ا'),('ى','ي'),('ة','ه')):
        x = x.replace(a, b)
    return re.sub(r'\s+', ' ', x)

def coach_clubs(rows):
    """أندية المدربين من قايمة تاب «المدربين» نفسها (مصدر واحد للحقيقة)."""
    src = io.open('fz-g19/src/coachesData.ts', encoding='utf-8').read()
    pairs = re.findall(r'"club": "([^"]+)",\s*\n\s*"coach": "([^"]+)"', src)
    clubs = sorted({r['clubName'] for r in rows})
    out = set()
    for cc, co in pairs:
        if cc in clubs:
            out.add(cc)
        else:
            cand = sorted([c for c in clubs if c in cc], key=len)
            if cand:
                out.add(cand[0])
    return out, dict((_norm(co), cc) for cc, co in pairs)

def arabize_stats(rows):
    """نفس القاعدة على تاب «الإحصائيات» (stats.json): مفيش اسم لاتيني على أي شاشة."""
    p = 'fz-g19/src/stats.json'
    d = json.load(io.open(p, encoding='utf-8'))
    en = dict(((r.get('nameEn') or ''), r['name']) for r in rows)
    extra = load('ar-names-extra.json')
    changed = []
    for c in d.get('categories', []):
        for row in c.get('rows') or []:
            nm = row.get('player')
            if nm and LAT.search(nm):
                new = en.get(nm) or extra.get(nm) or translit(nm)
                if LAT.search(new):
                    raise SystemExit('STOP: latin name in stats: %r' % nm)
                row['player'] = new
                changed.append((nm, new))
    if changed:
        io.open(p, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    print('stats names arabized:', changed)

def drop_coaches(rows):
    """قاعدة ١: شيل أي مدرب دخل كلاعب."""
    cc, _ = coach_clubs(rows)
    out, dropped = [], []
    for r in rows:
        num = r.get('num')
        try:
            num = int(num)
        except (TypeError, ValueError):
            num = None
        sig = r.get('posUnknown') and (num is None or num <= 0) and r.get('mv') is None
        if sig and r['clubName'] in cc:
            dropped.append((r['name'], r['clubName'], r['pid']))
            continue
        out.append(r)
    print('coaches dropped from player pool:', dropped)
    return out

_DIGR = [('kh','خ'),('gh','غ'),('sh','ش'),('th','ث'),('ch','ش'),('ph','ف'),('ck','ك'),('qu','ك'),
         ('oo','و'),('ee','ي'),('ea','ي'),('ou','و'),('au','و'),('ai','ي'),('ay','ي'),('ey','ي'),
         ('ei','ي'),('aa','ا')]
_CONS = {'b':'ب','c':'ك','d':'د','f':'ف','g':'ج','h':'ه','j':'ج','k':'ك','l':'ل','m':'م','n':'ن',
         'p':'ب','q':'ق','r':'ر','s':'س','t':'ت','v':'ف','w':'و','x':'كس','y':'ي','z':'ز'}
_VOW = {'a':'ا','e':'ي','i':'ي','o':'و','u':'و'}

def translit(name):
    """تعريب صوتي تقريبي (آخر حل لو الاسم مش في القاموس)."""
    s = (name or '').lower()
    for a, b in (('é','e'),('è','e'),('ï','i'),('ü','u'),('ö','o'),('ä','a'),('ç','c'),('ñ','n')):
        s = s.replace(a, b)
    out, i = [], 0
    while i < len(s):
        ch = s[i]
        if ch in ' -':
            if ch == ' ':
                out.append(' ')
            i += 1
            continue
        two = s[i:i+2]
        hit = [v for k, v in _DIGR if two == k]
        if hit:
            out.append(hit[0]); i += 2; continue
        if ch in _CONS:
            out.append(_CONS[ch]); i += 1; continue
        if ch in _VOW:
            if i == 0:
                out.append('ا' if ch == 'a' else _VOW[ch])
            elif i == len(s)-1 or s[i+1] in ' -':
                out.append(_VOW[ch])
            i += 1; continue
        i += 1
    return re.sub(r'\s+', ' ', ''.join(out)).strip()

def arabize(rows):
    """قاعدة ٢: عرّب كل اسم لاتيني قبل النشر، وممنوع يفضل حرف لاتيني."""
    extra = load('ar-names-extra.json')
    approx, fixed = [], 0
    for r in rows:
        if not LAT.search(r['name']):
            continue
        src = r['name']
        new = extra.get(src) or extra.get(r.get('nameEn') or '')
        if not new:
            new = translit(r.get('nameEn') or src)
            approx.append((src, new))
        if LAT.search(new or ''):
            raise SystemExit('STOP: latin name left over: %r -> %r' % (src, new))
        r['name'] = new
        fixed += 1
    left = [r['name'] for r in rows if LAT.search(r['name'])]
    if left:
        raise SystemExit('STOP: latin names still in the pool: %r' % left)
    print('names arabized:', fixed, '| approximate (add to ar-names-extra.json):', approx)
    return rows


OLD_EXPORT = 'export-egypt-a6253cda.json'
# مفيش أسماء ملفات مثبّتة هنا (كانت بتخلّي البيلد يقرا توليد قديم بالسكوت).
# لكل دوري: ملف الدوري الثابت اللي fetch_data.py بيكتب فيه لو موجود، وإلا أحدث
# توليد كامل. وبنطبع اسم الملف اللي اتقرا فعلاً — إثبات لكل دوري في اللوج.
import glob


def newest_generation(prefix, key):
    live = '%s-%s-live.json' % (prefix, key)
    if os.path.exists(live):
        d = json.load(io.open(live, encoding='utf-8'))
        return (live, d.get('fetchedAt') or d.get('generatedAt') or 'live')
    best = None
    for path in glob.glob('%s-%s-*.json' % (prefix, key)):
        try:
            d = json.load(io.open(path, encoding='utf-8'))
        except Exception:
            continue
        ts = d.get('generatedAt') or d.get('fetchedAt')
        if not ts:
            continue
        rank = ((ts or '')[:10], len(d.get('players') or []), d.get('rebuiltAt') or '', path)
        if best is None or rank > best[0]:
            best = (rank, path, ts)
    return (best[1], best[2]) if best else (None, None)


DATA, MERGED, DATA_TS, MERGED_TS = {}, {}, {}, {}
for _key in ('egypt', 'saudi', 'morocco'):
    _d = newest_generation('data', _key)
    _m = newest_generation('merged', _key)
    if not _d[0] or not _m[0]:
        raise SystemExit('مفيش ملف توليد للدوري %s' % _key)
    DATA[_key], MERGED[_key] = _d[0], _m[0]
    DATA_TS[_key], MERGED_TS[_key] = _d[1], _m[1]
    print('توليد %s: بيانات=%s (%s) · مدموج=%s (%s)' % (_key, _d[0], _d[1], _m[0], _m[1]))
LIVE_PATH = 'fz-g19/src/liveData.json'
AGES_PATH = 'fz-g19/src/ages.json'

def load(p): return json.load(io.open(p, encoding='utf-8'))

old_live = load('liveData.dec24.json')
prev_live = load('liveData.orig.json')
old_export = load(OLD_EXPORT)

# Arabic club names + app ids carried over from the current live file (same 365scores club ids)
AR_CLUB, APP_ID, CLUB_COLOR = {}, {}, {}
for L in old_live['leagues']:
    for c in L['clubs']:
        AR_CLUB[(L['key'], str(c['id']))] = c['name']
        if c.get('appId'): APP_ID[(L['key'], str(c['id']))] = c['appId']
        if c.get('color'): CLUB_COLOR[(L['key'], str(c['id']))] = c['color']

AR_NAME = {p['pid']: p['nameAr'] for p in old_export['players'] if p.get('nameAr')}
for _p in prev_live['egyptPlayers']:
    AR_NAME.setdefault(_p['pid'], _p['name'])
for _p in old_live['egyptPlayers']:
    AR_NAME.setdefault(_p['pid'], _p['name'])
OLD_PRICE = {p['pid']: p['price'] for p in old_live['egyptPlayers']}
_oldm = load('merged-egypt-1c4c8c6b.json')
OLD_MERGED_PRICE = {p['pid']: p.get('price') for p in _oldm['players']}
NEW_MERGED_PRICE = {p['pid']: p.get('price') for p in load('merged-egypt-76179ee1.json')['players']}

# مراجعة مراكز اللاعبين (٢٦ ديسمبر): لكل لاعب مجموعة المركز النهائية (GK/DF/MF/FWD)،
# واللي اتغير عن تصنيف 365، واللي لسه مش متأكد منه (ماينزلش في البول).
POS_REVIEW = load('positions-egypt.json') if os.path.exists('positions-egypt.json') else {}
MOVED = {pid for pid, v in NEW_MERGED_PRICE.items()
         if v is not None and OLD_MERGED_PRICE.get(pid) is not None and v != OLD_MERGED_PRICE[pid]}

SUB = {
    'Goalkeeper': 'GK',
    'Defender': 'DF', 'Centre Back': 'DF', 'Left Back': 'DF', 'Right Back': 'DF', 'Sweeper': 'DF',
    'Wing Back': 'DF', 'Left Wing Back': 'DF', 'Right Wing Back': 'DF',
    'Midfield': 'MF', 'Central Midfield': 'MF', 'Attacking Midfield': 'MF', 'Defensive Midfield': 'MF',
    'Left Midfield': 'MF', 'Right Midfield': 'MF',
    'Attack': 'FW', 'Centre Forward': 'FW', 'Left Forward': 'FW', 'Right Forward': 'FW',
    'Striker': 'FW', 'Left Winger': 'FW', 'Right Winger': 'FW',
}

def bucket(p):
    for key in ('position', 'positionTm'):
        v = p.get(key)
        if v and v in SUB:
            return SUB[v]
    return None

def build_league(key):
    d = load(DATA[key])
    clubs = []
    for c in d['clubs']:
        cid = str(c['id'])
        clubs.append({
            'id': cid,
            'name': AR_CLUB.get((key, cid), c['name']),
            'color': CLUB_COLOR.get((key, cid), c.get('color')),
            'appId': APP_ID.get((key, cid)),
        })
    ids = {c['id'] for c in clubs}
    def appid(cid):
        return APP_ID.get((key, str(cid)))
    table = [{
        'clubId': str(r['clubId']), 'rank': r['rank'], 'played': r['played'], 'won': r['won'],
        'drawn': r['drawn'], 'lost': r['lost'], 'gf': r['goalsFor'], 'ga': r['goalsAgainst'],
        'diff': r['diff'], 'points': r['points'], 'form': r.get('form') or '',
    } for r in d['table']]
    games = [g for g in d['games'] if str(g['homeId']) in ids and str(g['awayId']) in ids]
    games = apply_kickoff_overrides(games)
    games = apply_home_away_fixes(games)
    fin = sorted([g for g in games if g['status'] == 'Ended'], key=lambda g: g['kickoff'], reverse=True)
    up = sorted([g for g in games if g['status'] != 'Ended'], key=lambda g: g['kickoff'])
    def g(g):
        return {'id': str(g['id']), 'round': g['round'], 'kickoff': g['kickoff'],
                'home': str(g['homeId']), 'away': str(g['awayId']),
                'homeApp': appid(g['homeId']), 'awayApp': appid(g['awayId']),
                'homeGoals': g.get('homeGoals'), 'awayGoals': g.get('awayGoals')}
    return {
        'key': key, 'nameAr': d['league']['nameAr'], 'clubs': clubs, 'table': table,
        'results': [g(x) for x in fin], 'upcoming': [g(x) for x in up],
        'counts': {'clubs': len(clubs), 'games': len(games), 'gamesFinished': len(fin),
                   # العدّادات بقت تيجي من الملفات الجديدة ناقصة، فبنحسبها من الداتا نفسها بدل ما البيلد يقع.
                   'players': d['counts'].get('players') or len(d['players']),
                   'playersWithStats': d['counts'].get('playersWithStats')
                   or sum(1 for p in d['players'] if p.get('rating') is not None)},
    }

leagues = [build_league(k) for k in ('egypt', 'saudi', 'morocco')]

# ---- player layer: merged egypt, priced from the current live file where the player is already there
egy = leagues[0]
club_by_id = {c['id']: c for c in egy['clubs']}
merged = load(MERGED['egypt'])
AR_EXTRA = load('ar-names-extra.json')
COACHES = {(str(c['id']), (c.get('coach') or '').strip().lower()) for c in merged['clubs'] if c.get('coach')}
seen, rows = set(), []
for p in merged['players']:
    pid = p.get('pid')
    cid = str(p.get('clubId'))
    if not pid or pid in seen or cid not in club_by_id:
        continue
    if (cid, (p.get('nameTm') or p.get('name') or '').strip().lower()) in COACHES:
        continue
    seen.add(pid)
    pos = bucket(p)
    # المراجعة هي الحكم: مجموعتها بتحل مكان تصنيف 365 (الأجنحة والوسط المهاجم = وسط).
    rev = POS_REVIEW.get(pid) or {}
    # المراجعة مدمجة جوه ملف اللاعبين نفسه (positionGroup)؛ الخريطة القديمة احتياطي بس.
    # المجموعات بالإنجليزي (MID/FWD) والتطبيق بيشتغل بـMF/FW.
    # لو الملف فيه الحقل، هو المرجع حتى لو فاضي (None = غير مؤكد) — الخريطة احتياطي للملفات القديمة بس.
    group = p['positionGroup'] if 'positionGroup' in p else rev.get('g')
    if group is not None:
        pos = {'GK': 'GK', 'DEF': 'DF', 'MID': 'MF', 'FWD': 'FW'}.get(group)
    club = club_by_id[cid]
    rows.append({
        'pid': pid, 'id': pid,
        'name': AR_EXTRA.get(p.get('nameTm') or p.get('name') or '') or AR_NAME.get(pid) or p.get('nameTm') or p.get('name') or '',
        'nameEn': p.get('nameTm') or p.get('name') or '',
        'pos': pos or 'MF',
        'posUnknown': pos is None,
        'posSelectable': (p['positionSelectable'] if 'positionSelectable' in p else rev.get('s', True)) is not False,
        'posChangedFrom': {'GK': 'GK', 'DF': 'DF', 'MID': 'MF', 'FWD': 'FW'}.get((p.get('positionChangedFrom') if 'positionChangedFrom' in p else rev.get('f')) or ''),
        'posConfidence': p.get('positionConfidence') or rev.get('c'),
        'club': club['appId'], 'clubName': club['name'],
        'price': (p.get('price') if p.get('price') is not None else OLD_PRICE.get(pid)),
        'num': p.get('number') or p.get('jersey'),
        'goals': p.get('goals'), 'assists': p.get('assists'), 'rating': p.get('rating'),
        'mv': p.get('marketValueEur'),
    })

# price for players new to the app: same scale as the players already priced, by position and market value
def fill_prices(rows):
    by_pos = collections.defaultdict(list)
    for r in rows:
        if r['price'] is not None and r['mv']:
            by_pos[r['pos']].append((r['mv'], r['price']))
    for v in by_pos.values(): v.sort()
    fallback = {pos: min(v)[1] for pos, v in by_pos.items()}
    added = 0
    for r in rows:
        if r['price'] is not None: continue
        pool = by_pos.get(r['pos'], [])
        if r['mv'] and pool:
            near = sorted(pool, key=lambda x: abs(x[0] - r['mv']))[:9]
            r['price'] = round(statistics.median(p for _, p in near), 1)
        else:
            r['price'] = round(fallback.get(r['pos'], 4.0), 1)
        added += 1
    return added

added = fill_prices(rows)


def apply_positions(rows):
    """خطوة البحث اليومي: مراكز اتأكدت من قوايم الأندية (ar-positions.json) بتتطبق قبل النشر."""
    p = 'ar-positions.json'
    if not os.path.exists(p):
        print('positions map: none')
        return rows
    m = json.load(io.open(p, encoding='utf-8'))
    fixed = []
    for r in rows:
        hit = m.get(r['pid'])
        if hit and r.get('posUnknown') and hit.get('pos') in ('GK', 'DF', 'MF', 'FW'):
            r['pos'] = hit['pos']
            r['posUnknown'] = False
            fixed.append((r['name'], r['clubName'], hit['pos']))
    print('positions applied from research:', len(fixed), fixed)
    return rows


def drop_unknown_positions(rows):
    """قاعدة أمير: مفيش اسم في البول من غير مركز. اللي لسه مش متأكد منه بيتشال."""
    out, dropped = [], []
    for r in rows:
        if r.get('posUnknown'):
            dropped.append((r['name'], r['clubName'], r['pid']))
        else:
            out.append(r)
    print('dropped (position still unknown):', len(dropped), dropped)
    return out


def dedupe_arabic(rows):
    """نفس اللاعب مرتين بنفس النادي بعد التعريب (اسمين لاتينيين مختلفين بيقفلوا على نفس الاسم العربي).
    بنشيل الصف الأقل بيانات بس لو: نفس رقم القميص، أو الصف الجديد جاي من FotMob بس ومفيش له
    tmId ولا 365 id، أو الصف التاني مش قابل للاختيار أصلاً.
    الأسماء اللي رقمها ومركزها مختلفين بتفضل زي ما هي (ممكن يكونوا لاعبين مختلفين)."""
    groups = collections.defaultdict(list)
    for r in rows:
        groups[(r['clubName'], r['name'])].append(r)
    dropped = []
    for key, g in groups.items():
        if len(g) < 2:
            continue
        keep = max(g, key=lambda r: ((r.get('price') is not None) + (r.get('num') is not None)
                                     + (r.get('mv') is not None) + (not r['pid'].startswith('fm'))
                                     + (r.get('posSelectable') is not False)))
        for r in g:
            if r is keep:
                continue
            same_num = r.get('num') is not None and r.get('num') == keep.get('num')
            synth = r['pid'].startswith('fm')
            if same_num or synth or r.get('posSelectable') is False:
                dropped.append((r['name'], r['clubName'], r['pid'], r.get('pos'), r.get('num'), r.get('price')))
            else:
                keep = keep  # مختلفين: بيفضلوا الاتنين
                dropped.append(None)
    gone = [d for d in dropped if d]
    for d in gone:
        for i, r in enumerate(rows):
            if r['pid'] == d[2]:
                rows.pop(i)
                break
    print('duplicate arabic names removed:', len(gone), gone)
    return rows


def apply_overrides(rows):
    """تصحيحات ثابتة على البول: دمج صفوف مكررة لنفس اللاعب + زيادة لاعبين اتأكدوا من مصدر.
    ملف player-overrides.json هو المصدر، والخطوة دي بتشتغل كل يوم بعد التعريب، فالتصحيح
    مش بيضيع مع التحديث اليومي. بترجع كمان خريطة الـids اللي اتشالت (pidAliases) عشان
    التطبيق يقدر يفتح تشكيلات محفوظة على الـid القديم."""
    p = 'player-overrides.json'
    if not os.path.exists(p):
        print('overrides: none')
        return rows, {}
    o = json.load(io.open(p, encoding='utf-8'))
    aliases = {}
    for m in o.get('merges', []):
        keep, drop = m.get('keep'), m.get('drop')
        keep_row = next((r for r in rows if r['pid'] == keep), None)
        if keep_row is None:
            print('override merge skipped (keep missing):', m.get('name'), keep)
            continue
        drop_row = next((r for r in rows if r['pid'] == drop), None)
        if drop_row is not None:
            if m.get('name'):
                keep_row['name'] = m['name']
            if keep_row.get('mv') is None and drop_row.get('mv') is not None:
                keep_row['mv'] = drop_row['mv']
            if keep_row.get('num') is None and drop_row.get('num') is not None:
                keep_row['num'] = drop_row['num']
            rows[:] = [r for r in rows if r['pid'] != drop]
            aliases[drop] = keep
            print('override merged', m.get('name') or keep_row['name'], drop, '->', keep)
        else:
            print('override merge (drop already absent):', drop)
    club_by_app = {c['appId']: c for L in leagues if L['key'] == 'egypt' for c in L['clubs']}
    # انتقال لاعب من نادي لنادي (بقى في العقد بتاع خط التحديث من ١ يناير).
    for mv in o.get('moves', []):
        row = next((r for r in rows if r['pid'] == mv.get('pid')), None)
        c = club_by_app.get(mv.get('clubApp'))
        if row is None or c is None:
            print('override move skipped:', mv.get('pid'), mv.get('clubApp'))
            continue
        old_club = row['clubName']
        row['club'], row['clubName'] = c['appId'], c['name']
        if 'num' in mv:
            row['num'] = mv['num']
        print('override moved', row['name'], old_club, '->', c['name'], 'num', row.get('num'))
    have = {r['pid'] for r in rows}
    for a in o.get('adds', []):
        if a.get('pid') in have:
            print('override add skipped (exists):', a.get('pid'))
            continue
        c = club_by_app.get(a.get('clubApp'))
        if not c or a.get('pos') not in ('GK', 'DF', 'MF', 'FW'):
            print('override add skipped (club/pos):', a.get('name'))
            continue
        rows.append({
            'pid': a['pid'], 'id': a['pid'], 'name': a['name'], 'nameEn': a.get('nameEn'),
            'pos': a['pos'], 'posUnknown': False, 'posSelectable': True, 'posChangedFrom': None,
            'posConfidence': a.get('posConfidence') or 'confirmed',
            'club': c['appId'], 'clubName': c['name'],
            'price': None, 'num': a.get('num'),
            'goals': None, 'assists': None, 'rating': None, 'mv': a.get('mv'),
        })
        print('override added', a['name'], a['clubApp'], a['pos'], a.get('num'))
    return rows, aliases


rows = drop_coaches(rows)
rows = apply_positions(rows)
rows = drop_unknown_positions(rows)
rows = arabize(rows)
rows = dedupe_arabic(rows)
rows, pid_aliases = apply_overrides(rows)
fill_prices(rows)
arabize_stats(rows)
missing_names = sum(1 for r in rows if not r['nameEn'] == r['name'])

out = {
    'generatedAt': max(load(DATA[k])['fetchedAt'] for k in DATA),
    'leagues': leagues,
    'egyptPlayers': rows,
    'pidAliases': pid_aliases,
}
io.open(LIVE_PATH, 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))

# ===== سجل التوليد (append-only) =====
# كل نشر بيتكتب فيه سطر لكل دوري: اسم الملف اللي اتقرا فعلاً ووقته والكونت.
# السطر بيتكتب بس لما المحتوى اللي بيظهر في التطبيق يتغيّر (بصمة على الجدول
# والنتايج والماتشات والكونت) — عشان السجل يفضل صغير ومفيد مش لوج كل ٥ دقايق.
LOG_PATH = 'data-generation-log.jsonl'
LOG_MAX_LINES = 4000


def _league_fingerprint(league):
    import hashlib
    blob = json.dumps({k: league[k] for k in ('table', 'results', 'upcoming', 'counts')},
                      ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(blob.encode('utf-8')).hexdigest()[:12]


def log_generation(out):
    prev = {}
    lines = []
    if os.path.exists(LOG_PATH):
        for line in io.open(LOG_PATH, encoding='utf-8'):
            line = line.strip()
            if not line:
                continue
            lines.append(line)
            try:
                row = json.loads(line)
            except ValueError:
                continue
            prev[row.get('league')] = row
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    run = os.environ.get('GITHUB_RUN_ID') or ''
    sha = (os.environ.get('GITHUB_SHA') or '')[:7]
    new_rows = []
    for L in out['leagues']:
        fp = _league_fingerprint(L)
        if (prev.get(L['key']) or {}).get('fp') == fp:
            continue
        new_rows.append({
            'at': stamp, 'run': run, 'commit': sha, 'league': L['key'],
            'data': DATA[L['key']], 'dataAt': DATA_TS.get(L['key'], ''),
            'merged': MERGED[L['key']], 'mergedAt': MERGED_TS.get(L['key'], ''),
            'players': L['counts'].get('players'), 'games': L['counts'].get('games'),
            'finished': L['counts'].get('gamesFinished'), 'tableRows': len(L['table']),
            'fp': fp,
        })
    if not new_rows:
        print('سجل التوليد: مفيش تغيير حقيقي — مفيش سطر جديد')
        return
    for r in new_rows:
        lines.append(json.dumps(r, ensure_ascii=False, separators=(',', ':')))
    if len(lines) > LOG_MAX_LINES:
        lines = lines[-LOG_MAX_LINES:]
    io.open(LOG_PATH, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('سجل التوليد: +%d سطر في %s' % (len(new_rows), LOG_PATH))


log_generation(out)

# ages straight from the merged birth dates, so every player the app knows carries a real age
by_id = {}
for p in merged['players']:
    pid, dob = p.get('pid'), p.get('dob')
    if pid and dob and len(str(dob)) == 10:
        by_id[pid] = dob
io.open(AGES_PATH, 'w', encoding='utf-8').write(json.dumps({
    'asOf': datetime.date.today().isoformat(), 'source': 'transfermarkt (merged daily dataset)', 'byId': by_id,
}, ensure_ascii=False, separators=(',', ':')))

print('leagues', [(L['key'], len(L['clubs']), len(L['results']), len(L['upcoming'])) for L in leagues])
print('price moves applied (full sync)', 'all source prices')
print('players', len(rows), 'priced new', added, 'unknown pos', sum(1 for r in rows if r['posUnknown']))
print('latin names left', sum(1 for r in rows if LAT.search(r['name'])))
print('ages', len(by_id))
print('today fixtures:', [ (u['kickoff'], u['homeApp'], u['awayApp']) for u in egy['upcoming'][:4] ])
print('egypt counts', egy['counts'])
