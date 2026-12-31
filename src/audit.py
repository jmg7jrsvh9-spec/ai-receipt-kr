"""Run from src with python audit.py CACHE_DIR CHROMIUM. Live assets may be replayed byte for byte."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,json
from urllib.parse import urlsplit
folder=Path(sys.argv[1])
base='https://ai-receipt-kr.daintycurlew64.chatgpt.site/'
def page(width,fail=False):
 p=browser.new_page(viewport={'width':width,'height':568 if width==320 else 720},is_mobile=width<600,has_touch=width<600)
 errors=[]
 p.on('pageerror',lambda err:errors.append(str(err)))
 def route(r):
  req=r.request
  path=urlsplit(req.url).path
  assert req.method=='GET' and not req.post_data and req.url.startswith(base) and '?' not in req.url
  if path=='/':f=folder/'index.html'
  elif path.startswith('/fonts/'):f=folder/path[1:]
  elif path in ['/api/genrank','/api/genrank/questions']:
   if fail:return r.fulfill(status=503,json={'error':'offline'})
   f=folder/(path.split('/')[-1]+'.json')
  else:errors.append(req.url);return r.abort()
  r.fulfill(path=f)
 p.route('**/*',route)
 p.goto(base)
 p.wait_for_function('!document.querySelector("#try").disabled')
 p.evaluate("document.fonts.ready")
 return p,errors
metrics="""()=>{const L=s=>Array.from(document.querySelectorAll(s)).filter(e=>e.checkVisibility()&&e.offsetWidth>0&&e.getBoundingClientRect().height),r=e=>e.getBoundingClientRect(),name=e=>e.id||e.className||e.textContent.slice(0,10),controls=L('button,summary,a,input:not([type=checkbox]),select'),pairs=[];
 for(let [i,a] of controls.entries())for(let b of controls.slice(i+1)){
 if(a.contains(b)||b.contains(a)||a.closest('nav')||b.closest('nav'))continue;
 let x=r(a),y=r(b);if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)pairs.push([name(a),name(b)])}
 return {width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,hero:r(document.querySelector('#headline h2')||document.querySelector('#open')).bottom,clip:L('article *,header *').filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2&&e.tagName!=='INPUT').map(name).slice(0,6),small:controls.filter(e=>r(e).height<43.9||r(e).width<43.9).map(name).slice(0,8),pairs:pairs.slice(0,5)}}"""
def run():
 for w in [320,375,390,430,1360]:
  p,e=page(w)
  print('start',w,p.evaluate(metrics),e,flush=True)
  def check(initial=False):
   m=p.evaluate(metrics)
   assert m['width']==w and not m['small'] and not m['clip'] and not m['pairs'],m
   if initial:assert 0<m['hero']<p.viewport_size['height']-56
   if initial and w==375:assert m['height']<=4000
  check(True)
  p.screenshot(path=f'/tmp/home{w}.png')
  p.click('#try')
  p.wait_for_timeout(450)
  print('end',w,p.evaluate(metrics),e,p.locator('.planet').count(),flush=True)
  check(True)
  assert p.locator('.planet').count()==6
  assert p.locator('#receiptNav').bounding_box()['y']==p.viewport_size['height']-56
  p.screenshot(path=f'/tmp/hero{w}.png')
  p.locator('#atlas').screenshot(path=f'/tmp/dial{w}.png')
  p.click('.planet')
  p.locator('.chip').last.click()
  p.click('.mapPanel summary')
  assert p.locator('.mapPanel a[href*="/q/"]').count()
  print('detail',p.evaluate(metrics),flush=True)
  check()
  p.click('#quick')
  with p.expect_download(timeout=4500) as dl:p.click('#body a[download]')
  dl.value.save_as('/tmp/share.png')
  assert not p.locator('#body input').is_checked()
  p.click('#close')
  p.click('#alarm')
  with p.expect_download(timeout=4500) as dl:p.click('#body .download')
  assert b'RRULE:FREQ=MONTHLY;BYMONTHDAY=1' in dl.value.path().read_bytes()
  assert not e,e
  p.close()
 p,e=page(375)
 p.clock.install(time='2026-12-20T03:00:00Z')
 p.click('#analyze')
 assert '한 건' in p.inner_text('#invalid')
 def upload(cost):
  csv='가맹점명,이용금액\n무신사,'+str(cost)+'\nCU,8700\n스타벅스,4000'
  p.set_input_files('#file',dict(name='private.csv',mimeType='text/csv',buffer=csv.encode('cp949')))
  p.wait_for_function("v=>document.querySelector('#headline').innerText.includes(v)",arg=f'{cost:,}원')
 upload(42000)
 assert '57.1' in p.inner_text('#atlas')
 p.click('#saveGoal')
 p.select_option('[aria-label="소비 결정"]',label='줄이기')
 p.click('#decision .download')
 assert '저장 완료' in p.inner_text('#decision')
 p.clock.fast_forward(14*86400000)
 upload(32000)
 p.get_by_text('실행함',exact=True).first.click()
 assert '직접 기록 · 실행함' in p.inner_text('#decision') and '-10,000원' in p.inner_text('#decision')
 p.locator('#refs').evaluate('e=>e.closest("details").open=true')
 p.wait_for_selector('#refs a[href*="/e/"]',state='attached')
 refs=p.locator('#refs a').evaluate_all("els=>els.map(e=>e.href)")
 assert len(refs)==580
 (folder/'dynamic.json').write_text(json.dumps(refs))
 assert not e,e
 print('CP949 57.1, goal, rollover, execution, 580 reference anchors OK')
 p.close()
 p,e=page(375,True)
 p.fill('#fields input','PRIVATE123')
 p.locator('#fields input').nth(1).fill('9999999999999999')
 p.click('#analyze')
 print(p.inner_text('#invalid'))
 assert '1행의 금액이 너무 큽니다.' in p.inner_text('#invalid')
 p.locator('#fields input').nth(1).fill('3000')
 p.click('#analyze')
 assert p.is_visible('#headline') and not p.is_visible('#atlas') and not e
 print('offline ok')
if __name__=='__main__':
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
  run()
