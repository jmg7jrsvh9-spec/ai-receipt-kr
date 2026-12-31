"""Verify downloaded public pages against the locally rebuilt client directory."""
import re,json,sys
from urllib.parse import unquote,urlsplit
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image
root,build=map(Path,sys.argv[1:])
base='https://ai-receipt-kr.daintycurlew64.chatgpt.site/'
urls=re.findall('<loc>(.*?)</loc>',(root/'sitemap.xml').read_text())
assert len(set(urls))==len(urls)==795 and base+'sitemap.xml' in (root/'robots.txt').read_text()
titles=set()
descs=set()
refs=set()
for url in urls:
    rel=unquote(url[len(base):])+'index.html'
    html=(root/rel).read_text()
    # Edge may append a browser challenge script immediately before </body>.
    assert re.sub(r'<script>\(function\(\)\{function c\(\).*?__CF\$cv\$params=.*?</script>','',html)==(build/rel).read_text(),rel
    page=BeautifulSoup(html,'html.parser')
    titles.add(page.title.text)
    descs.add(page.select_one('meta[name=description]')['content'])
    assert page.select_one('link[rel=canonical]')['href']==url
    for key in ['title','description','url','image','type']:
        assert page.find('meta',property='og:'+key)['content']
    img=page.find('meta',property='og:image')['content']
    assert Image.open(build/img.removeprefix(base)).size==(1200,630)
    assert json.loads(page.select_one('script[type="application/ld+json"]').string)['@type']==('SoftwareApplication' if url==base else 'BreadcrumbList')
    if rel.startswith('c/'):assert len(page.select('li'))==10 and '전체 순위는 GenRank.com 원문에서 보기' in page.text
    if rel.startswith('q/'):assert len(page.select('section'))==6
    assert '2026-12-27' in page.text and '출처: GenRank.com' in page.text
    for a in page.select('a[href]'):
        href=a['href']
        if href.startswith('https://www.genrank.com/ko-kr/'):refs.add(unquote(href.split('ko-kr/')[1]))
        elif href.startswith(('/','c/')):assert (build/unquote(href.lstrip('/'))).exists(),href
assert len(titles)==len(descs)==len(urls)
cats=json.loads((root/'genrank.json').read_text())['cats']
records=json.loads((root/'questions.json').read_text())['records']
expected={'e/'+b['slug'] for c in cats for b in c['brands']}|{'c/'+c['key'] for c in cats}|{'q/'+q['slug'] for q in records}
print('static unique',len(refs))
refs.update(unquote(h.split('ko-kr/')[1]) for h in json.loads((root/'dynamic.json').read_text()))
assert refs==expected,(len(refs-expected),len(expected-refs))
print('SEO',len(urls),'unique title/description canonical OG JSON-LD, references',len(refs))
