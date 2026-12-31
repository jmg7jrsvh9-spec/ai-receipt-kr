# python film.py CACHE_DIR CHROMIUM • same weekly assets as audit.py
import audit as a
from PIL import Image,ImageDraw,ImageFont
import io,subprocess
pics=[]
with a.sync_playwright() as pw:
 a.browser=pw.chromium.launch(executable_path=a.sys.argv[2],args=['--no-sandbox'])
 t,errors=a.page(390)
 def shot(sel=None):
    if sel:t.locator(sel).first.evaluate("e=>e.scrollIntoView({block:'start'})")
    t.wait_for_timeout(420)
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors
    pics.append(Image.open(io.BytesIO(t.screenshot())).convert('RGB').resize((420,776),Image.Resampling.LANCZOS))
 shot()
 t.click('#try');shot()
 t.click('#headline .trail summary');shot('#headline .trail')
 shot('#atlas')
 t.click('.planet');shot('.mapLegend')
 t.click('.mapPanel summary');shot('.mapPanel')
 t.click('#saveGoal');shot('#decision')
 t.click('#alarm');shot();t.click('#close')
 t.click('#quick');shot();t.click('#close')
 t.click('#clear');shot()
scenes=[
 (7,0,'월말 명세서 한 장','어떤 AI가 놓칠까?','가입 없이 직접 입력하거나 CSV를 열어요.','공개 질문만 받고 결제 내역은 기기에서 읽어요.'),
 (9,1,'같은 무신사 결제','6번 대 1번','관련 질문 9개에서 두 AI가 언급한 횟수예요.','이 결제 한 건을 빼면 점수는 7.7점 낮아져요.'),
 (7,2,'답을 확인하려면','영수증을 펼치세요','실제 결제 행과 질문을 나란히 확인해요.','질문을 누르면 GenRank 원문으로 이어져요.'),
 (9,3,'내 지출과 AI의','어긋남 56.3점','고리의 구간은 지출 비중, 색은 언급률이에요.','공통 응답만 계산하며 미언급은 비추천이 아니에요.'),
 (7,4,'AI 한 곳을 눌러','분야별로 읽기','내가 많이 쓴 브랜드가 자주 등장했을까요?','각 브랜드의 숫자는 언급한 질문 수예요.'),
 (7,5,'근거가 다르면','직접 확인해요','결제를 눌러 가맹점 연결을 바로잡을 수 있어요.','질문 표본으로 구매 원인을 알 수는 없어요.'),
 (8,6,'다음 달에는','어디를 줄일까요?','유지, 줄이기, 대체하기, 관찰하기 중 선택해요.','내 명세서로 목표를 저장하면 다음 달 대조해요.'),
 (6,7,'매월 1일','다시 열어 보기','일정 파일을 캘린더에 추가하세요.','알림 권한은 캘린더 앱에서 확인해요.'),
 (8,8,'공유 영수증은','상호와 금액을 숨겨요','점수와 AI별 차이만 담은 PNG를 저장해요.','브랜드와 합계는 선택한 경우에만 보여요.'),
 (7,9,'이번에는','내 영수증 차례','가상 명세서부터 부담 없이 시작하세요.','ai-receipt-kr.daintycurlew64.chatgpt.site')]
assert sum(i[0] for i in scenes)==75
def font(size):return ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',size,index=1)
paper='#faf7f0';red='#ff7257'
out=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','15','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','18','-threads','4','-movflags','+faststart','../AIReceipt-0.4.0-demo.mp4'],stdin=subprocess.PIPE)
elapsed=0
for sec,j,title,accent,sub,sub2 in scenes:
 im=Image.new('RGB',(1280,720),'#1c1d1b');d=ImageDraw.Draw(im)
 def label(x,y,s,n,col):
    while d.textlength(s,font=font(n))>705:n-=1
    d.text((x,y),s,font=font(n),fill=col,anchor='lt')
 label(64,55,'AI 영수증   v0.4.0    /    '+str(j+1).zfill(2)+'   —   10',22,red)
 label(64,178,title,69,paper);label(64,276,accent,69,red)
 label(64,426,sub,30,paper);label(64,476,sub2,30,paper)
 label(64,628,'출처: GenRank.com   ·   2026-12-27 시작 주   /   가상 결제 시연',20,'#b9bab4')
 d.rounded_rectangle((790,18,1240,697),28,fill='#292a28',outline='#434441',width=2)
 for i in range(sec*15):
    frame=im.copy();at=i/(sec*15);y=int(0 if j==9 else min(1,max(0,(at-.16)*1.6))*123)
    frame.paste(pics[j].crop((0,y,420,y+650)),(805,32))
    ImageDraw.Draw(frame).rectangle((0,712,int(1280*(elapsed+i/15)/75),720),fill=red)
    if i==30:frame.save('/tmp/film33-%02d.jpg'%j,quality=92)
    out.stdin.write(frame.tobytes())
 elapsed+=sec
out.stdin.close();assert out.wait()==0
