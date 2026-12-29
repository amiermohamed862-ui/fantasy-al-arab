import json, unicodedata, re, collections
LIVE=json.load(open('fz-g19/src/liveData.json')); import sys
MS=json.load(open(sys.argv[1] if len(sys.argv)>1 else 'matchstats-all-0080e67e.json'))
STOP={'el','al','abdel','abd','de','ben','bin'}
COMMON={'mohamed','mohammed','ahmed','mahmoud','mostafa','moustafa','abdallah','abdullah','omar','amr','youssef','youssef','khalid','khaled','hassan','hussain','hussain','ali','hany','islam','adel','ziad','osama','magdy','atef','amin','ashraf','fathy','salah','mahdi','yehia','ahmed','ahmed','mohamed'}
def norm(s):
    s=unicodedata.normalize('NFKD',s or ''); s=''.join(c for c in s if not unicodedata.combining(c))
    s=re.sub(r"[^a-z0-9 ]+",' ',s.lower()); return re.sub(r'\s+',' ',s).strip()
pool=LIVE['egyptPlayers']; idx=collections.defaultdict(list)
for p in pool:
    for k in {norm(p.get('nameEn') or ''), norm(p['name'])}:
        if k: idx[k].append(p)
def uniq(c): return c[0] if len({p['id'] for p in c})==1 else None
team_club={'Abo Qir Semad':'abouqir','Al Masry':'masry','Al Mokawloon Al Arab':'mokawloon','ENPPI':'enppi','El Geish':'gaish','El Gounah':'gouna','El Qanah FC':'qanah','Ghazl El-Mehalla':'mahalla','National Bank Of Egypt':'nbe','Petrol Asyut':'asyut','Pyramids':'pyramids','Smouha':'smouha','Wadi Degla':'degla','Zamalek SC':'zamalek','Al Ahly SC':'ahly','Zed FC':'zed','Petrojet':'petrojet','Modern Sport FC':'modern','Ceramica Cleopatra':'ceramica','Al Ittehad':'ittihad'}
# أي فريق مش في الخريطة الثابتة بنستنتجه من اللاعبين اللي اتطابقوا بالاسم في نفس الفريق
_votes=collections.defaultdict(collections.Counter)
for _m in [x for x in MS['matches'] if x['league']=='egypt']:
    for _r in _m['players']:
        _p=uniq(idx.get(norm(_r['name']),[]))
        if _p: _votes[_m[_r['side']]['name']][_p['club']]+=1
for _t,_c in _votes.items():
    team_club.setdefault(_t,_c.most_common(1)[0][0])
byclub=collections.defaultdict(list)
for p in pool: byclub[p['club']].append(p)
def toks(p):
    return (set(norm(p.get('nameEn') or '').split()) | set(norm(p['name']).split())) - STOP
def firsttok(p):
    n=(p.get('nameEn') or '').strip().split()
    return norm(n[0]) if n else ''
def resolve(name, team):
    n=norm(name); p=uniq(idx.get(n,[]))
    if p: return p,'exact'
    club=team_club.get(team)
    if not club: return None,'no-club'
    ft=(n.split() or [''])[0]
    cands=[c for c in byclub.get(club,[]) if (toks(c) & (set(n.split())-STOP))]
    distinct=[c for c in cands if (toks(c) & (set(n.split())-STOP)) - COMMON]
    pick=None; how=''
    if len({c['id'] for c in distinct})==1:
        pick=distinct[0]; how='distinct'
    else:
        best=max(cands, key=lambda c: len(toks(c)&(set(n.split())-STOP)), default=None)
        if best and len([c for c in cands if len(toks(c)&(set(n.split())-STOP))==len(toks(best)&(set(n.split())-STOP))])==1 and len(toks(best)&(set(n.split())-STOP))>=2:
            pick=best; how='tokens2'
    if not pick: return None,'unresolved'
    # حرس الاسم الأول: لو الاتنين أسماء أول شايعة ومختلفة، مش هو
    cf=firsttok(pick)
    if ft in COMMON and cf in COMMON and ft!=cf: return None,'first-name-mismatch'
    return pick,how
rounds=collections.OrderedDict(); fuzzy=[]; unresolved=[]
for m in [x for x in MS['matches'] if x['league'] == 'egypt']:
    opp={'home':m['away'],'away':m['home']}
    e=rounds.setdefault((m['league'],m['round']),{'league':m['league'],'round':m['round'],'matches':[]})
    rows=[]
    for r in m['players']:
        if r.get('minutes') is None: continue
        p,how=resolve(r['name'], m[r['side']]['name'])
        if not p:
            unresolved.append((r['name'], m[r['side']]['name'], m['league'], how)); continue
        if how!='exact': fuzzy.append((r['name'],'→',p['name'],'|',p.get('nameEn'),'|',p['club'],how))
        gc=opp[r['side']].get('score')
        ps=r.get('penalties_saved')
        ps=int(re.match(r'\s*(\d+)',str(ps)).group(1)) if ps else (0 if m['league']=='egypt' else None)
        rows.append({'id':p['id'],'min':r['minutes'],'g':r.get('goals') or 0,'pg':r.get('penalty_goals') or 0,'a':r.get('assists') or 0,
                     'gc':gc,'ps':ps,'y':r.get('yellow_cards') or 0,'r':r.get('red_cards') or 0,'og':r.get('own_goals') or 0,'mp':0})
    e['matches'].append({'gameId':m['gameId'],'kickoff':m.get('kickoff'),'home':team_club.get(m['home']['name'],m['home']['name']),'away':team_club.get(m['away']['name'],m['away']['name']),'homeScore':m['home'].get('score'),'awayScore':m['away'].get('score'),'players':rows})
print('=== fuzzy accepted ==='); [print('  ',' '.join(map(str,x))) for x in fuzzy]
print('=== unresolved egypt ==='); [print('  ',x) for x in unresolved if x[2]=='egypt']
print('=== rounds ===')
for k,v in rounds.items(): print('  ',k,'matches',len(v['matches']),'rows',sum(len(x['players']) for x in v['matches']))
json.dump({'generatedAt':MS.get('generatedAt'),'source':'365scores game stats: lineups members stats + match events','eventsComplete':True,'rounds':list(rounds.values())}, open(sys.argv[2] if len(sys.argv)>2 else '/tmp/matchstats_new.json','w'), ensure_ascii=False, separators=(',',':'))
import os; import os
print('bytes', os.path.getsize('fz-g19/src/matchstats.json'))
for k,v in rounds.items():
    ids={p['id'] for mm in v['matches'] for p in mm['players']}
    print('round', k[1], 'matches', len(v['matches']), 'rows', sum(len(x['players']) for x in v['matches']), 'unique players', len(ids))
