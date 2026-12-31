from pathlib import Path
import json,hashlib,re,unicodedata
from collections import Counter
DIGEST='4eb6a063988e7ba754c775338b9c105379dbfee5dacd4af2a09942257325b4eb'
WEEK='2026-12-27'
def check(ok,why):
    if not ok:raise ValueError(why)
def unique(pairs):
    check(len(dict(pairs))==len(pairs),'duplicate JSON keys')
    return dict(pairs)
def clean(x):
    if isinstance(x,dict):
        for k,v in x.items():
            check(not re.search(r'api.?key|header|authorization|cookie|secret|credential|(?:^|_)token$|password',k,re.I),'credential field')
            clean(k);clean(v)
    elif isinstance(x,list):
        for v in x:clean(v)
    elif isinstance(x,str):
        check(not re.search(r'grk[_]|bearer\s|x-api-key|authorization[:=]|[?&](?:key|token)=',x,re.I),'credential marker')
def read(path):
    raw=Path(path).read_bytes()
    check(hashlib.sha256(raw).hexdigest()==DIGEST,'unapproved input hash')
    x=json.loads(raw.decode('utf8'),object_pairs_hook=unique)
    clean(x)
    return convert(x)
def convert(x):
    m=x['meta'];cs=x['categories'];entities=x['entities'];qs=x['questions']
    check(not m['is_demo'] and m['week_start']==WEEK and m['language']=='ko','metadata')
    runs=[r for r in x['runs'] if r['scope']=='national' and r['language']=='ko' and r['status']=='completed' and r['questions_total']==r['questions_completed']]
    check(max(r['week_start'] for r in runs)==WEEK,'week')
    check(len(cs)==12 and len(entities)==109 and len(qs)==8,'scope')
    cats=[];ids={};names={};slugs={};rows=[];profiles=[];count=0
    for k,c in cs.items():
        check(c['week_start']==WEEK and k==c['key'] and re.fullmatch('[a-z0-9-]+',k),'category')
        check(len(c['rankings'])==min(c['total'],50) and len(c['questions'])==min(c['questions_total'],200),'depth')
        questions=[dict(slug=q['slug'],text=q['text']) for q in c['questions'] if q['status']=='active']
        mentions={}
        for q in questions:
            if q['slug'] not in qs:continue
            detail=qs[q['slug']]
            check(k in detail['categories'] and detail['week_start']==WEEK and detail['text']==q['text'],'question')
            count+=1
            labels={z['model_id']:z['name'] for z in detail['models']}
            for b in detail['brands']:
                mentions[b['slug']]=(q,{labels[a]:v['mentions'] for a,v in b['by_model'].items()})
        brands=[]
        for rank,r in enumerate(c['rankings'],1):
            i,s,n=r['id'],r['slug'],r['name']
            key=re.sub(r'[\s·]','',unicodedata.normalize('NFKC',n).lower())
            check(rank==r['rank'] and key and names.setdefault(key,i)==i and slugs.setdefault(s,i)==i and ids.setdefault(i,(s,n))==(s,n),'rank or identity')
            b=dict(name=n,slug=s,rank=rank,id=i)
            if s in mentions:b['question'],b['mentions']=mentions[s]
            rows.append([k,i,s,n,rank]);brands.append(b)
        cats.append(dict(key=k,name=c['name_ko'],brands=brands,total=c['total'],questions=questions))
    check(len(rows)==538 and len(ids)==505 and count==8,'coverage')
    for s,e in entities.items():
        i=e['id'];hits=0
        check(e['week_start']==WEEK and s==e['slug'] and (s not in slugs or slugs[s]==i),'profile')
        if i in ids:check(ids[i]==(s,e['name']),'profile id')
        for t in e['categories']:
            k=t['key']
            if k in cs and t['rank'] and t['rank']<=len(cs[k]['rankings']):
                check(cs[k]['rankings'][t['rank']-1]['id']==i,'profile rank')
                hits+=1
        check(hits==sum(j==i for _,j,*_ in rows),'profile count')
        profiles.append([s,e['name'],i,hits])
    audit=dict(sha256=DIGEST,week=WEEK,unique=len(ids),rows=len(rows),categories=len(cs),checked=rows,profiles=profiles,
        coverage=[[k,len(c['rankings']),c['total'],len(c['questions']),c['questions_total']] for k,c in cs.items()],
        runs=dict(Counter(r['status'] for r in x['runs'] if r['week_start']==WEEK)),catalog=len(m['categories_all']))
    # Approved name groups for matching only. Source IDs and original ranks are immutable.
    merges={'메가엠지씨커피':'메가커피','Temu':'테무'}
    check(all(any(b['name']==n for c in cats for b in c['brands']) for n in [*merges,*merges.values()]),'missing merge member')
    audit.update(merges=merges,match_groups=len(ids)-len(merges))
    return dict(week=WEEK,source='snapshot',cats=cats,merges=merges),audit
