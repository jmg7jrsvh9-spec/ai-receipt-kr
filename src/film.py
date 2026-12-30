"""Render 75 seconds of Korean captions with locally captured sample screens."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw,ImageFont
import io,os,subprocess,math
pics=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 t=b.new_page(viewport=dict(width=390,height=844),device_scale_factor=2,is_mobile=True,has_touch=True)
 t.goto(Path('site/index.html').resolve().as_uri());t.evaluate('document.fonts.ready')
 def shot(sel=None):
    if sel:t.locator(sel).first.evaluate("e=>e.scrollIntoView({block:'center'})")
    t.wait_for_timeout(460)
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
    pics.append(Image.open(io.BytesIO(t.screenshot())).convert('RGB').resize((420,909),Image.Resampling.LANCZOS))
 shot();t.set_input_files('#file','sample.csv');shot('#result')
 t.goto(Path('site/index.html').resolve().as_uri()+'?example=1');t.wait_for_timeout(900);shot('#compare')
 t.tap('#top3');shot('#compare');t.tap('#top10')
 t.set_input_files('#file','review033.csv');t.locator('.entry',has_text='양재점').wait_for();shot('#rows')
 for i,brand in enumerate(['이마트 에브리데이','이마트트레이더스','롯데마트','홈플러스','노브랜드','Costco']):
    t.locator('.entry').nth(i).tap()
    assert t.inner_text('#body button.download').startswith(brand)
    if i in (0,1):shot()
    t.tap('#body button.download')
 assert t.inner_text('#result b')=='20,000원';shot('#result')
 t.tap('#topAll');shot('#result')
 t.set_input_files('#file','review036-pair.csv');t.locator('#risk').wait_for()
 assert t.is_disabled('#share')
 t.evaluate('window.scrollBy(0,-100)');shot()
 t.tap('#reset');t.goto(Path('site/index.html').resolve().as_uri()+'?example=1');t.wait_for_timeout(1000);t.tap('#share');shot()
 with t.expect_download() as d:t.tap('a.download')
 assert d.value.path().read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
 t.tap('#close');t.tap('#clear');assert t.inner_text('#result b')=='0원';shot('#result')
 b.close()
scenes=[
(5,0,'같은 카드값,','다른 합계?','한 장의 영수증에 담긴 11만 원.','AI 추천과 겹치는 금액을 비교합니다.'),
(6,1,'AI 추천과 겹친','지출은 64.7%','12개 분야에서 상위 10위 안에 든','가맹점 결제액은 71,200원입니다.'),
(7,2,'가맹점 하나를','확인했더니','간편결제 6,800원을 컴포즈커피에 연결.','총액은 그대로, 일치 비율은 70.9%로.'),
(6,3,'상위 3위로','좁혀 볼까요?','기준을 바꾸면 두 영수증을 다시 계산해요.','같은 결제는 한 번만 셉니다.'),
(7,4,'이번엔 CSV로','지점 여섯 곳','가상 결제 6건, 총 31,000원.','지점을 확인하기 전엔 일치액이 0원입니다.'),
(7,5,'에브리데이는','이마트와 따로','이마트 에브리데이는 슈퍼마켓 11위.','확인해도 상위 10위에는 들지 않습니다.'),
(6,6,'트레이더스도','따로 확인해요','하남점은 이마트트레이더스 6위.','해당 지점이 맞을 때만 연결합니다.'),

(7,7,'상위 10위에','20,000원','지점 여섯 곳을 모두 확인했습니다.','에브리데이 결제 11,000원은 기준 밖입니다.'),
(5,8,'수록분으로 보면','31,000원','이제 11위 결제도 포함됩니다.','외식 프랜차이즈 분야는 제외했습니다.'),
(6,9,'취소가 보이면','공유는 잠시 멈춤','원승인은 자동으로 지우지 않아요.','원거래와 합계를 확인해야 공유할 수 있어요.'),
(7,10,'공유할 때는','비율만 남겨요','샘플로 돌아와 PNG를 저장합니다.','상호와 결제 금액은 이미지에 담지 않아요.'),
(6,11,'내역 지우기,','한 번이면 끝','카드 내역은 브라우저 안에서 처리합니다.','AI 추천 순위는 품질·판매 순위가 아닙니다.')]
assert sum(s[0] for s in scenes)==75
def font(size):return ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',size,index=1)
paper='#faf7f0';red='#ff7257'
out=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','15','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','18','-threads','4','-movflags','+faststart','../AIReceipt-0.3.6-demo.mp4'],stdin=subprocess.PIPE)
elapsed=0
for sec,j,title,accent,sub,sub2 in scenes:
 im=Image.new('RGB',(1280,720),'#1c1d1b');d=ImageDraw.Draw(im)
 def label(x,y,s,n,col):
    while d.textlength(s,font=font(n))>705:n-=1
    d.text((x,y),s,font=font(n),fill=col,anchor='lt')
 label(64,55,'AI 영수증   v0.3.6    /    '+str(j+1).zfill(2)+'   —   12',22,red)
 label(64,178,title,69,paper);label(64,276,accent,69,red)
 label(64,426,sub,30,paper);label(64,476,sub2,30,paper)
 label(64,628,'GenRank.com   ·   2026-12-27 시작 주   /   가상 결제 시연',20,'#b9bab4')
 d.rounded_rectangle((790,18,1240,697),28,fill='#292a28',outline='#434441',width=2)
 for i in range(sec*15):
    frame=im.copy();at=i/(sec*15);y=int(0 if j==9 else 80+min(1,max(0,(at-.16)*1.6))*70)
    frame.paste(pics[j].crop((0,y,420,y+650)),(805,32))
    ImageDraw.Draw(frame).rectangle((0,712,int(1280*(elapsed+i/15)/75),720),fill=red)
    if i==30:frame.save('/tmp/film33-%02d.jpg'%j,quality=92)
    out.stdin.write(frame.tobytes())
 elapsed+=sec
out.stdin.close();assert out.wait()==0
