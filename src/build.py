"""Build an API-first browser shell. No API credentials or private files needed."""
from pathlib import Path
import json, base64, re
def read(path):
    return Path(path).read_text(encoding='utf8')
def js(value):
    return json.dumps(value,ensure_ascii=False).replace('<',r'\u003c')
fallback=json.loads(read('fallback.json'))
for c in fallback['cats']:
    for b in c['brands']:
        b.pop('mentions',None)
        b.pop('question',None)
template=read('template.html')
for marker,value in {'<!--SCOPE-->':'12개 분야','<!--WEEK-->':fallback['week'],
    '/*DATA*/':js(fallback),'/*SAMPLE*/':js(read('sample.csv')),
    '/*LOGIC*/':read('logic.js'),'/*APP*/':read('app.js')}.items():
    template=template.replace(marker,value)
css=read('style.css')
web=template.replace('/*CSS*/',css).replace('<!--META-->',read('archive/meta.html'))
links=re.sub(r'(<a class="ref" href="c/([-a-z0-9]+)/index.html">.*?</a>)',
    r'\1<a class="original" target="_blank" rel="noopener noreferrer" href="https://www.genrank.com/ko-kr/c/\2">GenRank 분야 원문 ↗</a>',read('archive/links.html'))
Path('site/index.html').write_text(web.replace('</article>',links+'</article>'))
for font in Path('fonts').glob('*.woff2'):
    css=css.replace(font.as_posix(),'data:font/woff2;base64,'+base64.b64encode(font.read_bytes()).decode())
licenses=''.join(read(f) for f in sorted(Path('fonts').glob('*.txt'),reverse=True))
Path('../AIReceipt-0.4.0.html').write_text(template.replace('/*CSS*/',css).replace('<!--META-->','').replace('href="/source/"','href="https://ai-receipt-kr.daintycurlew64.chatgpt.site/source/"')+'<!-- '+licenses.replace('--','—')+' -->')
