import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 for filename,width in [('../AIReceipt-0.4.0.html',390),('site/index.html',1360),('../AIReceipt-0.4.0.html',320)]:
  tab=b.new_page(viewport=dict(width=width,height=940));err=[];external=[]
  tab.on('pageerror',lambda e:err.append(str(e)))
  tab.on('request',lambda r:external.append('network') if r.url.startswith('http') else None)
  tab.goto(Path(filename).resolve().as_uri());tab.evaluate('document.fonts.ready');tab.set_default_timeout(6000)
  assert not err,err
  tab.screenshot(path='/tmp/view%d.png'%width)
  assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth')
  def result():return tab.locator('#result b').inner_text()
  assert tab.is_hidden('#results') and tab.is_visible('#analyze')
  tab.fill('[aria-label="가맹점명"]','무신사')
  tab.fill('[aria-label="금액 (원)"]','42000')
  tab.click('#analyze')
  assert tab.is_visible('#headline') and '오프라인' in tab.inner_text('#feedStatus')
  tab.goto(Path(filename).resolve().as_uri()+'?example=1')
  tab.evaluate("document.querySelectorAll('.fold').forEach(d=>d.open=true)")
  assert result()=='78,000원' and '70.9%' in tab.inner_text('#compare')
  tab.wait_for_timeout(1000);tab.screenshot(path='/tmp/after%d.png'%width)
  tab.click('#compare button');assert result()=='71,200원'
  tab.click('#review');tab.locator('.option',has_text='컴포즈커피').first.click()
  assert result()=='78,000원',result()
  tab.click('#top3');assert result()=='74,000원';tab.click('#topAll');assert result()=='78,000원';tab.click('#share')
  with tab.expect_download() as d:tab.click('#body .download')
  d.value.save_as('/tmp/shared%d.png'%width)
  assert d.value.suggested_filename.endswith('.png')
  tab.click('#close')
  tab.set_input_files('#file',dict(name='test.csv',mimeType='text/csv',buffer='가맹점명,이용금액\nCU,1200\n<test>,200\nCU,-20'.encode('cp949')))
  tab.locator("#type").filter(has_text="PRIVATE").wait_for()
  assert result()=='1,200원' and tab.locator('#rows test').count()==0
  tab.set_input_files('#file',dict(name='broken.csv',mimeType='text/csv',buffer=b'bad,format'))
  tab.wait_for_selector('#error');assert result()=='1,200원'
  tab.click('#clear');assert result()=='0원' and '<test>' not in tab.inner_text('body')
  tab.click('#reset');assert tab.is_hidden('#results');tab.set_input_files('#file','sample.csv');tab.locator('.entry').first.wait_for();assert result()=='71,200원'
  tab.set_input_files('#file',dict(name='batch.csv',mimeType='text/csv',buffer='안내문\n가맹점명,이용금액\n스타벅스코리아,5000\n씨유 역삼점,2000\n투썸플레이스,4000\n결제대행,1000\n결제대행,3000\n쿠팡이츠,2500\n취소분,-500\n합계,17500'.encode()))
  tab.locator('#notes').filter(has_text='합계행 제외 1건').wait_for()
  assert result()=='11,500원',result()
  tab.click('#review');tab.click('#body button.download')
  assert result()=='13,500원' and '17,500원' in tab.inner_text('#detail')
  tab.click('#review');tab.check('#allMatches');tab.locator('.option',has_text='컴포즈커피').first.click()
  assert result()=='17,500원'
  tab.locator('.entry',has_text='결제대행').first.click();tab.check('#allMatches');tab.locator('.option').first.click()
  assert result()=='13,500원'
  tab.set_input_files('#file','review022.csv')
  tab.locator('#notes').filter(has_text='합계행 제외 2건').wait_for()
  assert result()=='0원'
  for label in ['스타벅스 강남R점','CU IFC몰점']:
   tab.locator('.entry',has_text=label).click();tab.click('#body button.download')
  assert result()=='8,000원' and '38,000원' in tab.inner_text('#detail')
  assert tab.locator('.entry').count()==3
  for label,expected in [('씨유미용실 강남점','미확인'),('스타벅스 강남R점','카페 및 베이커리'),('CU IFC몰점','편의점')]:
   assert expected in tab.locator('.entry',has_text=label).inner_text()
  tab.click('#top3');assert result()=='3,500원'
  tab.set_input_files('#file','review032.csv')
  tab.locator('.entry',has_text='TEMU').wait_for()
  assert '외식 프랜차이즈 제외' in tab.inner_text('#scopeNote')
  assert result()=='24,000원' and '40,000원' in tab.inner_text('#detail')
  assert tab.locator('.entry',has_text='확인 필요').count()==6
  for label,search,want in [('TEMU','tem','테무'),('메가엠지씨커피','메가엠','메가커피')]:
   tab.locator('.entry',has_text=label).click()
   tab.fill('#body input[placeholder]',search)
   assert tab.locator('.option').count()==2 and want in tab.locator('.option').last.inner_text()
   tab.click('#close')
  tab.click('#top3');assert result()=='4,000원'
  tab.click('#top10')
  for label in ['올리브영','다이소','이마트','교보문고','파리바게뜨','할리스']:
   tab.locator('.entry',has_text=label).click()
   assert label in tab.inner_text('#body button.download')
   tab.click('#body button.download')
  assert result()=='27,000원'
  tab.click('#topAll');assert result()=='30,000원'
  tab.click('#compare button');assert result()=='24,000원'
  tab.set_input_files('#file','review033.csv')
  tab.locator('.entry',has_text='양재점').wait_for()
  assert result()=='0원' and tab.locator('.entry',has_text='확인 필요').count()==6
  for i,label in enumerate(['이마트 에브리데이','이마트트레이더스','롯데마트','홈플러스','노브랜드','Costco']):
   tab.locator('.entry').nth(i).click()
   assert tab.inner_text('#body button.download').startswith(label+' 맞아요')
   tab.click('#body button.download')
  assert result()=='20,000원'
  tab.click('#top3');assert result()=='5,000원'
  tab.click('#topAll');assert result()=='31,000원'
  def upload_case(text):
   tab.set_input_files('#file',dict(name='review034.csv',mimeType='text/csv',buffer=text.encode()))
  for label in ['총 결제대금','총 이용대금 합계','결제금액 총합','총 2건','이용대금명세서 합계']:
   upload_case(Path('review034-summary.csv').read_text().replace('총 결제대금',label))
   tab.locator('#notes details p',has_text=label).wait_for(state='attached')
   assert result()=='3,000원' and '30%' in tab.inner_text('#result') and '10,000원' in tab.inner_text('#detail')
   assert tab.locator('.entry').count()==2 and '합계행 제외 1건' in tab.inner_text('#notes')
  for key in ['거래상태','승인상태','상태']:
   upload_case(Path('review034-cancel.csv').read_text().replace('거래상태',key))
   tab.locator('#notes',has_text='취소·환불 등 1건').wait_for()
   assert result()=='0원' and '7,000원' in tab.inner_text('#detail')
   assert tab.locator('.entry').count()==1 and '동네서점' in tab.inner_text('#rows')
  print('CSV 5+3 PASS',filename,width)
  for key in ('columns','count','boolean','status'):
   tab.click('#reset')
   tab.set_input_files('#file','review035-'+key+'.csv')
   tab.locator('.entry').first.wait_for()
   if key in ('columns','count'):
    assert result()=='3,000원' and '30%' in tab.inner_text('#result') and '10,000원' in tab.inner_text('#detail')
    assert '합계행 제외 1건' in tab.inner_text('#notes')
   else:
    assert result()=='0원' and '7,000원' in tab.inner_text('#detail') and '취소·환불 등 1건' in tab.inner_text('#notes')
  upload_case(Path('review035-status.csv').read_text().replace('완료','실패'))
  tab.locator('#notes',has_text='완료를 확인할 수 없는').wait_for()
  assert result()=='3,000원' and '10,000원' in tab.inner_text('#detail')
  print('CSV 035 PASS',filename,width)
  assert not external and not err,(err,external)
  if filename.startswith('site'):
   # The source checkout has a shell only. Point archive navigation at the rebuilt files.
   root=Path(os.environ['RECEIPT_CLIENT']).resolve()
   tab.goto((root/'index.html').as_uri())
   tab.click('details.cut summary');tab.locator('details.cut a.ref').first.click()
   assert '/c/' in tab.url
   link=tab.locator('li a[href^="/b/"]').first
   dest=link.get_attribute('href')
   assert link.is_visible()
   from urllib.parse import unquote
   tab.goto((root/unquote(dest).strip('/')/'index.html').as_uri())
   assert '/b/' in tab.url and tab.locator('a[href*="/ko-kr/e/"]').count()
  tab.close();print('PASS',width)
 b.close()
