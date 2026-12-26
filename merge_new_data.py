# -*- coding: utf-8 -*-
"""يدمج ملف داتا جديد في الشكل اللي build_live_dec26.py بيقراه:
pid = 365 id وإلا tm id وإلا مفتاح من النادي+الاسم، وclubId من اسم النادي لو ناقص."""
import json, io, re, sys, collections

src = sys.argv[1]
dst = sys.argv[2]
new = json.load(io.open(src, encoding='utf-8'))
name2id = {c['name']: c['id'] for c in new['clubs']}
slug = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())[:24] or 'x'
rows, fixed, made = [], 0, []
for p in new['players']:
    q = dict(p)
    if not q.get('clubId'):
        q['clubId'] = name2id.get(q.get('clubName'))
        fixed += 1 if q['clubId'] else 0
    q['pid'] = str(q['id']) if q.get('id') else ('tm%s' % q['tmId'] if q.get('tmId') else 'fm%s-%s' % (q.get('clubId'), slug(q.get('name'))))
    if not q.get('id') and not q.get('tmId'):
        made.append(q['name'])
    rows.append(q)
out = {k: v for k, v in new.items() if k != 'players'}
out['players'] = rows
out['generatedAt'] = new.get('fetchedAt')
out['provenance'] = src + ' + pid/clubId موحّدين'
io.open(dst, 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('players', len(rows), '| clubs filled from name', fixed, '| synthesized pids', len(made))
print('counts', json.dumps(new.get('counts'), ensure_ascii=False)[:200])
