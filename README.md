# 같은 카드값, 다른 합계?

**11만 원은 그대로인데 AI 추천과 겹치는 비율은 64.7%에서 70.9%로 바뀝니다.** 샘플에서 간편 결제대행 6,800원의 실제 매장을 확인한 결과입니다. 지출이 줄거나 추천 때문에 구매했다는 뜻은 아닙니다.

![AI 영수증에서 샘플 버튼을 눌러 두 영수증을 비교하는 화면](compare.gif)

## 3초 체험

AIReceipt-0.3.6.html을 열고 **샘플 3초 체험**을 한 번 누르세요. 샘플의 연결을 시연하며, 실제 CSV를 열면 체험 버튼은 숨겨집니다. 처음 상태로 되돌리거나 상위 3개·10개·수록분 범위를 바꿔 볼 수 있습니다. 수록분은 현재 파일에 수록된 순위 범위입니다. 공유 PNG에는 확인 전후 비율, 기준과 주차만 공개하며 금액·상호·거래 행은 항상 숨깁니다. 비율도 민감할 수 있으니 공유 전에 확인하세요. 3초는 연출 목표이며 전 기기 로딩 보장은 없습니다.

[웹에서 열기](https://ai-receipt-kr.daintycurlew64.chatgpt.site/) · [75초 시연](https://ai-receipt-kr.daintycurlew64.chatgpt.site/demo.mp4)

## 결과 읽기

GenRank.com 한국 2026-12-27 시작 주의 12개 분야, 538개 순위 행, 고유 ID 505개를 사용합니다. 외식 프랜차이즈는 범위 밖입니다. 추천 순위는 판매량이나 상품 품질을 나타내지 않습니다. 결제 내역은 브라우저에서 처리합니다. 취소 후보는 자동 상계하지 않습니다. 금액이 다르면 원본을 보존한 채 CSV 사본을 정리하고 다시 여세요.

## 재현

저장소 루트의 HTML은 단독 실행 파일입니다. src/site는 비교 테스트용 홈 화면입니다. 상세 페이지를 포함한 서비스는 위 웹 링크를 이용하세요. 원본 API 응답과 인증정보는 배포하지 않습니다. 스냅샷이 없어도 아래 테스트를 실행할 수 있습니다.

~~~sh
cd src
sha256sum -c CSV-FREEZE.sha256
node --test test.js
python3 -m pip install playwright
python3 -m playwright install chromium
python3 gate.py
~~~

Node.js 20 이상, Python 3.12 기준입니다. review036-pair.csv는 원승인과 취소, review036-risk.csv는 미확정 표시, review036-date.csv는 요약 행을 재현하는 합성 자료입니다. 전체 사이트 재빌드는 별도의 동일한 비공개 스냅샷과 Pillow, 한글 글꼴 및 SITE_URL, SNAPSHOT 환경변수가 필요합니다.

## AI 도구 사용

ChatGPT와 Codex로 제품 설계, 구현, 문구, 테스트 및 영상 생성 코드를 작성했습니다. Claude는 반례 중심으로 이전 버전을 검토했습니다. 실제 결제 내역은 생성형 AI에 보내지 않습니다. 순위 출처는 [GenRank.com](https://www.genrank.com/ko-kr)입니다. 포함된 글꼴의 라이선스는 src/fonts에 있습니다.
