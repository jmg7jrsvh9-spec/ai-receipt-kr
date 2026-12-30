"""Pair static GenRank pages with direct originals, without guessing public slugs."""
from pathlib import Path
import re,sys
root=Path(sys.argv[1]).resolve()
refs={}
for folder,kind in [('b','e'),('q','q'),('c','c')]:
    pages=list((root/folder).glob('*/index.html'))
    for p in pages:
        m=re.search(r'href="(https://www\.genrank\.com/ko-kr/'+kind+r'/[^"<>?#]+)"',p.read_text())
        assert m,p
        refs[p]=m[1]
    print(folder,len(pages))
def link(url):
    return f'<a class="direct" target="_blank" rel="noopener noreferrer" href="{url}">GenRank 원문 ↗</a>'
for p in refs:
    s=p.read_text()
    if 'class="direct"' in s:continue
    def pair(m):
        return m[0]+link(refs[(p.parent/m[1]).resolve()])
    s=re.sub(r'<a [^>]*href="(../../[cbq]/[^"]+/index.html)"[^>]*>.*?</a>',pair,s)
    assert 'class="direct"' in s,p
    s=s.replace('</style>', '.direct{display:inline-block;min-height:44px;padding:10px 0;font-size:14px;color:#11584f;text-underline-offset:4px}article a{overflow-wrap:anywhere}</style>')
    p.write_text(s)
print('direct',sum(p.read_text().count('class="direct"') for p in refs))
