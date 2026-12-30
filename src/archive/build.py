from pathlib import Path
import json,os,base64,shutil,html,re,urllib.parse,hashlib
import snapshot
def readfile(f):return Path(f).read_text(encoding='utf8')
D=Path('.site-stage');esc=html.escape
root=os.getenv('SITE_URL','').rstrip('/')
if root and not re.fullmatch(r'https://[a-zA-Z0-9.-]+(?::[0-9]+)?(?:/[\w./-]+)?',root):raise SystemExit('Check SITE_URL')
live=bool(os.getenv('SNAPSHOT'))
if not live:raise SystemExit('Required: SNAPSHOT')
data,audit=snapshot.read(os.environ['SNAPSHOT'])
sample=readfile('sample.csv')
if os.getenv('RELEASE')=='1' and (not live or not root):raise SystemExit('Release needs SITE_URL and verified API data')
if D.exists() and not (D/'.generated').exists():raise SystemExit('Move existing site/ aside')
if D.exists():shutil.rmtree(D)
D.mkdir();(D/'.generated').touch();shutil.copytree('fonts',D/'fonts')
origin='https://www.genrank.com/ko-kr/'
def src(k,slug):return origin+k+'/'+urllib.parse.quote(slug,safe='')
def link(url,t):return '<a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(t)+' ↗</a>'
def js(x):return json.dumps(x,ensure_ascii=False).replace('<',r'\u003c')
def out(f,s):
    path=D/f;path.parent.mkdir(parents=True,exist_ok=True);path.write_text(s,encoding='utf8')
urls=[]
def meta(route,title,desc='카드 CSV와 한국 주간 순위를 내 기기에서 대조합니다.'):
    urls.append(route)
    absurl=root+'/'+urllib.parse.quote(route);pic=hashlib.sha256(route.encode()).hexdigest()[:12]+'.png'
    folder=D/'og';folder.mkdir(exist_ok=True)
    from PIL import Image, ImageDraw, ImageFont
    image=Image.new('RGB',(1200,630),'#faf7f0');p=ImageDraw.Draw(image)
    f=os.getenv('OG_FONT','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc')
    def line(pos,s,size,red=False):
        while True:
            font=ImageFont.truetype(f,size)
            if p.textlength(s,font=font)<1050 or size<16:break
            size-=3
        p.text(pos,s,fill='#bd301e' if red else '#171717',font=font)
    line((70,56),'AI RECEIPT   /   '+data['week'],38,True);p.line((70,150,1130,150),fill='#171717',width=4)
    line((70,220),title[:52]+('…' if len(title)>52 else ''),73);line((70,365),'내 카드값과 AI 추천이 겹치는 금액을 확인하세요.',38)
    line((70,510),'AI 영수증   ×   GenRank.com',36,True);image.save(folder/pic)
    return '<meta property="og:locale" content="ko_KR"><meta property="og:type" content="website"><meta property="og:site_name" content="AI 영수증"><meta property="og:url" content="'+absurl+'"><meta name="twitter:card" content="summary_large_image"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:image" content="'+root+'/og/'+pic+'">'+('<link rel="canonical" href="'+absurl+'">' if root else '')
css=readfile('style.css')
template=readfile('template.html')
refs=''.join('<div class="ref">'+link(src('c',c['key']),c['name'])+'<span>'+str(len(c['brands']))+' / '+str(c['total'])+'</span></div>' for c in data['cats'])
for k,v in {'<!--SCOPE-->':str(len(data['cats']))+'개 분야','<!--WEEK-->':data['week'],'<!--MODE-->':'API v2 저장본','<!--REF-->':refs,'/*DATA*/':js(data),'/*SAMPLE*/':js(sample),'/*LOGIC*/':readfile('logic.js'),'/*APP*/':readfile('app.js')}.items():template=template.replace(k,v)
portable=css
for file in Path('fonts').glob('*.woff2'):
    portable=portable.replace(str(file.as_posix()),'data:font/woff2;base64,'+base64.b64encode(file.read_bytes()).decode())
licenses=''.join(readfile(f) for f in sorted(Path('fonts').glob('*.txt'),reverse=True))
standalone=(template.replace('/*CSS*/',portable).replace('<!--META-->','')+'<!-- '+licenses.replace('--','—')+' -->')
def page(route,title,desc,body):
    out(route+'index.html',f'''<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{esc(title)} | AI 영수증</title><meta name="description" content="{esc(desc)}">{meta(route,title,desc)}<style>{css.replace("fonts/","../../fonts/")}</style><main style="margin-top:45px"><article><a href="../../index.html">← AI 영수증</a><h1>{esc(title)}</h1><p>{esc(desc)}</p>{body}<section class="cut">측정 주 {data["week"]} 시작 · 출처: GenRank.com<p>AI 추천 순위는 품질·판매 순위가 아닙니다.</p></section></article></main></html>''')
index=''
def slugify(s):
    return re.sub('[^a-zA-Z0-9가-힣_-]','-',s)[:50]+'-'+hashlib.sha256(s.encode()).hexdigest()[:8]
for c in data['cats']:
    key=c['key'];rows=''
    index+=f'<a class="ref" href="c/{key}/index.html">{esc(c["name"])} →</a>'
    for b in c['brands']:
        title=b['name'];slug=b.get('slug');path=slugify(key+'-'+(slug or title))
        target=src('e',slug) if slug else src('c',key)
        label=c['name']+' '+str(b['rank'])+'위'
        nearby=' · '.join(str(other['rank'])+'위 '+other['name'] for other in c['brands'] if abs(other['rank']-b['rank'])==1)
        cutoff='상위 3위와 10위 양쪽에 포함됩니다.' if b['rank']<=3 else '상위 10위에 포함됩니다.' if b['rank']<=10 else '전체 순위에서 확인하세요.'
        name=data['merges'].get(title,title)
        pair=[v for v in c['brands'] if data['merges'].get(v['name'],v['name'])==name]
        if len(pair)>1:
            cutoff='영수증에서는 '+name+'로 통합해 '+str(min(v['rank'] for v in pair))+'위를 적용합니다.'
        blurb=title+' · '+label+' · '+cutoff
        extra='<p>앞뒤 순위 · '+esc(nearby)+'</p><p>분야별 기준입니다. 다른 분야에서도 일치하는 결제는 한 번만 더합니다.</p>'
        if len(pair)>1:extra+='<p>원본 순위 · '+esc(' / '.join(t['name']+' '+str(t['rank'])+'위' for t in pair))+'</p>'
        if b.get('reason'):extra+='<p>추천 이유 · '+esc(b['reason'])+'</p>'
        if b.get('mentions'):extra+='<p>질문 한 건의 AI별 언급 수 · 분야 종합 점수와 다릅니다.</p>'+link(src('q',b['question']['slug']),b['question']['text'])+'<p>'+esc(' / '.join(a+' '+str(t)+'회' for a,t in b['mentions'].items()))+'</p>'
        page('b/'+path+'/',title,blurb,extra+link(target,'GenRank.com 순위 근거')+f'<p><a href="../../c/{key}/index.html">분야 수록분 보기</a></p>')
        rows+=f'<a class="ref" href="../../b/{path}/index.html">{b["rank"]}위 {esc(title)}</a>'
    for q in c['questions']:
        path=slugify(key+'-'+q['slug']);title=q['text']
        page('q/'+path+'/',title,c['name']+' 분야의 질문입니다. 개별 응답과 종합 순위는 다를 수 있습니다.',link(src('q',q['slug']),'GenRank.com 질문 원문')+f'<p><a href="../../c/{key}/index.html">분야 순위로</a></p>')
        rows+=f'<a class="ref" href="../../q/{path}/index.html">{esc(title)}</a>'
    page('c/'+key+'/',c['name'],c['name']+' 분야 '+str(len(c['brands']))+'개 수록 / 전체 '+str(c['total'])+'개 · 상품과 서비스 포함',link(src('c',key),'GenRank.com 원문')+rows)
out('index.html',template.replace('/*CSS*/',css).replace('<!--META-->',meta('','AI 영수증')).replace('</article>','<details class="cut"><summary>분야별 브랜드·질문 보기</summary>'+index+'</details></article>'))
out('robots.txt','User-agent: *\nDisallow: /\n' if not root else 'User-agent: *\nAllow: /\n'+('Sitemap: '+root+'/sitemap.xml\n' if root else ''))
if root:out('sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+root+'/'+urllib.parse.quote(u)+'</loc></url>' for u in urls)+'</urlset>')
if live:
    for doc in [standalone,readfile(D/'index.html')]:
        embedded=json.JSONDecoder().raw_decode(doc.split('<script>const data=',1)[1])[0]
        snapshot.check(embedded==data,'embedding mismatch')
        actual=sorted((c['key'],b['slug'],b['name'],b['rank']) for c in embedded['cats'] for b in c['brands'])
        snapshot.check(actual==sorted((k,slug,name,rank) for k,i,slug,name,rank in audit['checked']),'row mismatch')
    snapshot.check(len(list(D.glob('b/*/index.html')))==audit['rows'],'brand pages mismatch')
    Path('audit.json').write_text(js(audit))
else:Path('audit.json').unlink(missing_ok=True)
assert Path('../AIReceipt-0.3.6.html').read_text()==standalone
dest=Path('site')
backup=Path('.site-old')
if backup.exists():raise SystemExit('Check .site-old')
if dest.exists():
    if not (dest/'.generated').exists():raise SystemExit('Move existing site/ aside')
    dest.rename(backup)
try:D.rename(dest)
except Exception:
    if backup.exists():backup.rename(dest)
    raise
if backup.exists():shutil.rmtree(backup)
print(len(urls),'pages',data['source'])
