# -*- coding: utf-8 -*-
"""
تحديث البيانات الخام اليومي — الخطوة الأولى في خط تحديث فانتزي العرب.

إيه اللي بيعمله:
  ١) بيقرأ لكل دوري (مصر/السعودية/المغرب) رقم المسابقة (sourceCompetitionId) من
     ملف الداتا الموجود نفسه، فمفيش أرقام مكتوبة هنا.
  ٢) بيسحب من 365scores: الترتيب (standings) + ماتشات الجولة الحالية والجاية
     (games/current) + آخر النتايج (games/results) — كلها JSON عادي من غير متصفح.
  ٣) بيحدّث في ملف الداتا: الجدول، الأندية (الاسم/اللون/اللوجو)، والماتشات
     (بيدمج بالمعرّف: بيحدّث النتيجة والحالة والموعد، ويضيف الجديد، ويسيب القديم).
  ٤) مبيلمسش بول اللاعبين ولا الصور — دول في ملفات تانية.

لو السحب فشل لأي دوري، بيسيب بياناته زي ما هي ويكمّل، وبيطلع بكود 0 عشان
البيلد اليومي ما يقفش بسبب مصدر خارجي.

الاستخدام:
    python3 fetch_data.py            # يطبّق ويكتب
    python3 fetch_data.py --dry      # يقول بس من غير ما يكتب
"""
import json, io, os, sys, glob, urllib.request, datetime, collections

API = 'https://webws.365scores.com/web/%s?competitions=%d&langId=1&timezoneName=Africa%%2FCairo'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; fantasy-al-arab/1.0)'}
DRY = '--dry' in sys.argv


def load(p):
    return json.load(io.open(p, encoding='utf-8'))


def fetch(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def utc(stamp):
    """'2026-12-22T17:00:00+02:00' -> '2026-12-22T15:00:00+00:00' (زي باقي الملف)."""
    if not stamp:
        return stamp
    try:
        d = datetime.datetime.fromisoformat(stamp)
    except ValueError:
        return stamp
    if d.tzinfo is None:
        return stamp
    return d.astimezone(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S+00:00')


def games_of(comp_id, which):
    d = fetch(API % (which, comp_id))
    return d.get('games') or []


def norm_game(g):
    home, away = g.get('homeCompetitor') or {}, g.get('awayCompetitor') or {}
    ended = (g.get('statusText') or '') == 'Ended'
    return {
        'id': g['id'],
        'round': g.get('roundNum'),
        'kickoff': utc(g.get('startTime')),
        'status': 'Ended' if ended else 'Scheduled',
        'homeId': home.get('id'),
        'awayId': away.get('id'),
        'homeGoals': int(home['score']) if ended and home.get('score') is not None else None,
        'awayGoals': int(away['score']) if ended and away.get('score') is not None else None,
        'venue': None,
    }


def table_of(comp_id):
    d = fetch(API % ('standings', comp_id))
    st = (d.get('standings') or [{}])[0]
    rows, clubs = [], []
    for r in st.get('rows') or []:
        c = r.get('competitor') or {}
        if not c.get('id'):
            continue
        clubs.append({
            'id': c['id'],
            'name': c.get('name'),
            'short': c.get('symbolicName'),
            'color': c.get('color'),
            'logo': 'https://imagecache.365scores.com/image/upload/f_png,w_80,h_80,c_limit/v2/Competitors/%d' % c['id'],
        })
        form = ''.join(
            'W' if (x.get('winner') == c['id'] or x.get('isWinner')) else
            ('D' if x.get('isDraw') else 'L')
            for x in (r.get('detailedRecentForm') or [])
        )
        rows.append({
            'clubId': c['id'],
            'rank': r.get('position'),
            'played': r.get('gamePlayed'),
            'won': r.get('gamesWon'),
            'drawn': r.get('gamesEven'),
            'lost': r.get('gamesLost'),
            'goalsFor': r.get('for'),
            'goalsAgainst': r.get('against'),
            'diff': int(r.get('ratio') or 0),
            'points': int(r.get('points') or 0),
            'form': form,
        })
    return rows, clubs, st.get('seasonNum')


OVERRIDES = 'kickoff-overrides.json'


def kickoff_overrides():
    """مواعيد اتأكدت يدويًا (جدول رابطة الأندية) بترجّح على المصدر لحد ما المصدر يتصلّح.

    لو الملف مش موجود أو انتهت صلاحيته، بنرجع فاضي وبنمشي على المصدر زي ما هو.
    """
    if not os.path.exists(OVERRIDES):
        return {}
    try:
        d = json.load(io.open(OVERRIDES, encoding='utf-8'))
    except Exception as e:
        print('%s: مش مقروء (%s) — بنمشي على المصدر' % (OVERRIDES, e))
        return {}
    until = d.get('applyUntil')
    if until:
        try:
            if datetime.datetime.now(datetime.timezone.utc) > datetime.datetime.fromisoformat(until):
                return {}
        except ValueError:
            pass
    out = {}
    for gid, o in (d.get('games') or {}).items():
        if isinstance(o, dict) and o.get('kickoff'):
            out[str(gid)] = o['kickoff']
    return out


def apply_overrides(games):
    ov = kickoff_overrides()
    if not ov:
        return games, []
    changed = []
    for g in games:
        k = ov.get(str(g.get('id')))
        if k and g.get('kickoff') != k:
            changed.append((g.get('id'), g.get('kickoff'), k))
            g['kickoff'] = k
    return games, changed


LEAGUE_KEYS = ('egypt', 'saudi', 'morocco')


def _gen_rank(path):
    """ترتيب توليد: اليوم الأول، وبعده أكبر بول لاعبين (التوليد الكامل)، وبعده الاسم."""
    d = load(path)
    day = (d.get('fetchedAt') or '')[:10]
    players = len(d.get('players') or [])
    return (day, players, d.get('rebuiltAt') or '', path)


def current_files():
    """لكل دوري: ملف واحد ثابت بنكتب فيه (data-<league>-live.json).
    لو مش موجود، بنبدأ من أحدث توليد كامل. التوليدات القديمة مبنكتبش فوقها —
    قبل كده كان بيلف على كل ملفات data-*.json ويكتب فوقها كلها، فالتوليدات
    القديمة كانت بتتمسح وتاخد تاريخ النهاردة، ومحدش يعرف البيلد قرا إيه."""
    out = []
    for key in LEAGUE_KEYS:
        live = 'data-%s-live.json' % key
        if os.path.exists(live):
            out.append((key, live))
            continue
        cands = [p for p in sorted(glob.glob('data-%s-*.json' % key)) if not p.endswith('-live.json')]
        if not cands:
            continue
        out.append((key, max(cands, key=_gen_rank)))
    return out


def main():
    files = current_files()
    print('بيحدّث ملف واحد لكل دوري: %s' % ', '.join('%s ← %s' % (k, p) for k, p in files))
    changed_any = False
    for key, path in files:
        d = load(path)
        league = d.get('league') or {}
        comp = league.get('sourceCompetitionId')
        if not comp:
            print('%s: no sourceCompetitionId, skipped' % path)
            continue
        key = league.get('key')
        try:
            rows, clubs, season = table_of(comp)
            games = []
            for which in ('games/current', 'games/results'):
                games += [norm_game(g) for g in games_of(comp, which)]
        except Exception as e:
            print('%s: FETCH FAILED (%s) — leaving repo data as is' % (path, e))
            continue

        by_id = {}
        for g in games:
            if g.get('id') and g.get('homeId') and g.get('awayId'):
                by_id[g['id']] = g
        old = {g['id']: g for g in d.get('games') or []}
        added = [i for i in by_id if i not in old]
        updated = [i for i in by_id if i in old and any(old[i].get(k) != by_id[i].get(k) for k in ('status', 'homeGoals', 'awayGoals', 'kickoff'))]
        merged = list(old.values())
        for i, g in by_id.items():
            merged = [x for x in merged if x['id'] != i] + [g]
        merged, ov_changed = apply_overrides(merged)
        for gid, was, now in ov_changed:
            print('%s: kickoff %s -> %s (تصحيح مؤكد من جدول الرابطة)' % (gid, was, now))
        merged.sort(key=lambda g: (g.get('kickoff') or '', g.get('id') or 0))

        d['league'] = dict(league, seasonNum=season or league.get('seasonNum'))
        d['fetchedAt'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        d['clubs'] = clubs or d.get('clubs')
        d['table'] = rows or d.get('table')
        d['games'] = merged
        counts = dict(d.get('counts') or {})
        counts.update({
            'clubs': len(d['clubs']),
            'games': len(merged),
            'gamesFinished': sum(1 for g in merged if g.get('status') == 'Ended'),
        })
        d['counts'] = counts
        print('%s (%s): table %d rows, games %d (new %d, updated %d)' % (path, key, len(rows), len(merged), len(added), len(updated)))
        if not DRY:
            # بنكتب في ملف الدوري الثابت، مش في ملف التوليد اللي قريناه.
            out_path = 'data-%s-live.json' % key
            io.open(out_path, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
            print('%s: اتحفظ في %s' % (key, out_path))
            changed_any = True
    print('done', '(dry run)' if DRY else '')


if __name__ == '__main__':
    main()
