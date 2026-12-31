from pathlib import Path
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 for f in ['../AIReceipt-0.4.0.html','site/index.html']:
  for w,h in [(320,568),(390,844),(1360,768)]:
   t=b.new_page(viewport={'width':w,'height':h},has_touch=w<500)
   t.set_default_timeout(3500)
   t.goto(Path(f).resolve().as_uri())
   t.evaluate("document.querySelectorAll('.fold').forEach(d=>d.open=true)")
   t.evaluate('document.fonts.ready')
   def upload(k,wait):
    t.set_input_files('#file','review036-'+k+'.csv')
    t.locator('#notes' if k=='date' else '#riskText',has_text=wait.split("'")[-2]).wait_for()
   upload('date',"document.querySelector('#notes').textContent.includes('합계행 제외 1건')")
   assert '10,000원' in t.inner_text('#detail') and '30%' in t.inner_text('#result') and t.is_enabled('#share')
   upload('risk',"document.querySelector('#riskText').textContent.includes('6건')")
   assert '25,000원' in t.inner_text('#detail') and t.is_disabled('#share')
   t.check('#ack')
   upload('pair',"document.querySelector('#riskText').textContent.includes('원승인과 취소 후보')")
   assert '10,000원' in t.inner_text('#detail') and '30%' in t.inner_text('#result')
   assert t.is_disabled('#share') and not t.is_checked('#ack')
   t.evaluate("document.querySelector('#share').onclick()")
   assert not t.is_visible('dialog') and not t.locator('canvas').count()
   for dy in (0,330):
    t.evaluate('window.scrollBy({top:'+str(dy)+',behavior:"instant"})')
    r=t.locator('#risk').bounding_box()
    assert 0<=r['y']<20 and r['y']+r['height']<h,r
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
   t.check('#ack');t.click('#share')
   with t.expect_download() as d:t.click('a[download="AI-Receipt.png"]')
   assert d.value.path().read_bytes().startswith(b'\x89PNG')
   t.keyboard.press('Escape')
   upload('risk',"document.querySelector('#riskText').textContent.includes('6건')")
   assert t.is_disabled('#share')
   t.click('#reset');assert t.is_hidden('#results') and t.is_hidden('#risk')
   print('PASS',f,w,h,'date/unknown/pair/sticky/block/PNG/relock/reset',flush=True)
   t.close()
 b.close()
