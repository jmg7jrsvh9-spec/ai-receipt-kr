"""python rebuild.py OUTPUT_DIR PUBLIC_API_CACHE (genrank.json and questions.json)"""
import sys,json
from pathlib import Path
from html import escape
from urllib.parse import quote
out,cache=map(Path,sys.argv[1:])
base="https://ai-receipt-kr.daintycurlew64.chatgpt.site/"
origin="https://www.genrank.com/ko-kr"
ranks,feed=[json.loads((cache/f).read_text()) for f in ('genrank.json','questions.json')]
week=ranks['week']
assert week==feed['week'] and feed['used']==len(feed['records']) and feed['fields']==12
routes=json.loads(Path('archive/routes.json').read_text())
cats={c['key']:c for c in ranks['cats']}
qs={q['slug']:q for q in feed['records']}
people={b['id']:b for c in cats.values() for b in c['brands']}
urls=[base]
titles=set()
def a(url,text):
    return f'<a href="{escape(url)}">{escape(text)}</a>'
def ref(k,s,t):
    return a(f'{origin}/{k}/'+quote(s,safe=''),t+' ↗')
def local(kind,key,s):
    return next(('/'+quote(route) for route,(cat,slug,_) in routes.items() if route[0]==kind and cat==key and slug==s),None)
for path,(key,slug,img) in routes.items():
    c=cats[key]
    cat=c['name']
    url=base+quote(path)
    kind=path[0]
    lead=ref('c',key,cat+' · '+week+' 시작 주')
    body=''
    if kind=='c':
        title=cat+' · 상위 10위'
        note=f"전체 {c['total']}개 중 상위 10개만 표시합니다."
        for b in c['brands'][:10]:
            sub=local('b',key,b['slug'])
            body+='<li>'+ref('e',b['slug'],str(b['rank'])+'위 · '+b['name'])+(' '+a(sub,'판독') if sub else '')+'</li>'
        body='<ul>'+body+'</ul>'+ref('c',key,'전체 순위는 GenRank.com 원문에서 보기')
    elif kind=='b':
        b=next(b for b in c['brands'] if b['slug']==slug)
        title=b['name']+' · '+cat
        matches=[(q,dict(q['hits'])[b['id']]) for q in qs.values() if b['id'] in dict(q['hits'])]
        note=f"{cat} {b['rank']}위 · 12개 분야 중 언급을 확인한 질문 {len(matches)}개"
        lead+=ref('e',slug,b['name'])
        for m in feed['models']:
            n=sum(m in q['ok'] for q,h in matches)
            hits=sum(m in h and m in q['ok'] for q,h in matches)
            body+=ref('e',slug,m+(' · 언급 '+str(hits)+' / 공통 브랜드 질문 중 정상 응답 '+str(n) if n else ' · 판독 보류'))
        body+='<h2>근거 질문</h2>'
        for q,h in matches:
            body+=ref('q',q['slug'],q['text']+' · '+', '.join(h))
    else:
        q=qs[slug]
        title=q['text']+' · '+cat
        note=f"AI {len(feed['models'])}곳 중 정상 응답 {len(q['ok'])}곳 · 수록 브랜드 언급 예시"
        lead+=ref('q',slug,q['text'])
        for m in feed['models']:
            hits=[people[i] for i,h in q['hits'] if m in h and i in people] if m in q['ok'] else []
            label=('응답 미확인' if m not in q['ok'] else '수록 범위에서 '+str(len(hits))+'곳 언급')
            body+='<section>'+ref('q',slug,m+' · '+label)+''.join(ref('e',b['slug'],b['name']) for b in hits[:2])+'</section>'
    assert title not in titles,title
    titles.add(title)
    desc=escape(title+' | '+week+' · '+note)
    title_html=escape(title)
    crumbs=[('AI 영수증',base)]+([] if kind=='c' else [(cat,base+'c/'+key+'/')])+[(title,url)]
    ld=json.dumps({'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':i,'name':t,'item':u} for i,(t,u) in enumerate(crumbs,1)]},ensure_ascii=False).replace('<',r'\u003c')
    html=f"""<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>{title_html} | AI 영수증</title><meta name="description" content="{desc}"><link rel="canonical" href="{url}">
<meta property="og:url" content="{url}"><meta property="og:type" content="article"><meta property="og:title" content="{title_html} | AI 영수증"><meta property="og:description" content="{desc}"><meta property="og:image" content="{base}og/{img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<script type="application/ld+json">{ld}</script>
<style>body{{background:#ebe8df;color:#173931;font:17px/1.6 system-ui;margin:auto;max-width:620px;overflow-wrap:anywhere}}main{{background:#fffcf4;padding:5%;margin:24px 3%}}h1{{font-size:27px;line-height:1.3}}h2{{font-size:19px}}a{{display:inline-block;color:#126150;min-height:44px;box-sizing:border-box;padding:10px 8px;vertical-align:middle}}ul{{padding:0;list-style:none}}li,section,footer{{border-top:1px dashed #868880;padding:8px 0}}li a:last-child{{float:none}}p{{font-size:15px}}.cta{{background:#143d35;color:white;display:block;text-align:center;margin-block:18px}}</style></head>
<body><main><a href="/">AI 영수증 / 소비 판독기</a>{a(origin,'출처: GenRank.com')}<h1>{title_html}</h1>{lead}<p>{ref('c' if kind=='c' else 'e' if kind=='b' else 'q',slug,note)}</p>
{body}<p>한국 주간 표본입니다. 응답 실패는 미언급으로 세지 않으며, 언급이 구매 원인이나 추천 의사를 입증하지 않습니다. 원문은 최신 주차로 바뀔 수 있습니다.</p><a class="cta" href="/">내 명세서로 판독하기 →</a>
<footer>{a('/c/'+key+'/',cat+' 자료실')} {a(origin,'출처: GenRank.com')}</footer></main></body></html>"""
    d=out/path
    d.mkdir(parents=True,exist_ok=True)
    (d/'index.html').write_text(html)
    urls.append(url)
(out/'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+u+'</loc></url>' for u in urls)+'</urlset>')
(out/'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: '+base+'sitemap.xml\n')
print(week,len(titles),len(urls))
