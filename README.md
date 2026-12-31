# AI 영수증 v0.4.0 · GenRank API v2

내 지출 × AI 사각지대 · A private Korean receipt reader for GenRank AI mentions.

[바로 쓰기](https://ai-receipt-kr.daintycurlew64.chatgpt.site/) · [가상 명세서 체험](https://ai-receipt-kr.daintycurlew64.chatgpt.site/?example=1) · [시연 영상](https://ai-receipt-kr.daintycurlew64.chatgpt.site/demo-040.mp4) · [변경 기록](RELEASE.md) · [MIT](LICENSE)

출처: [GenRank.com](https://www.genrank.com/ko-kr). MIT는 저작한 소스에 적용됩니다. 데이터와 브랜드, 서체는 별도 권리 및 이용 조건을 따릅니다. 공개 질문 표본으로 추천의 의도나 구매 원인을 추론할 수 없습니다.

서버의 [주차 선택과 순위 요청](genrank.mjs#L9-L53), [분야별 질문 페이지 순회와 일괄 응답 조회](genrank.mjs#L179-L237)를 먼저 확인하세요. 공식 v2 경로는 /runs, /categories/{key}/rankings, /categories/{key}/questions, /questions/results 입니다. 결제 원문을 보낼 경로는 없습니다.

## v0.4.0 재현

src에서 실행합니다. 운영 환경의 공개 응답만 내려받습니다. 주차 변경 시 기존 경로와 질문의 일치 여부부터 검토하세요. 정적 자료실은 별도 빌드이고 홈 판독기는 요청 때 캐시 만료를 확인합니다. legacy-test.json은 과거 회귀 테스트 전용입니다.

~~~sh
python build.py
node --test test.js ../genrank.test.mjs
mkdir -p /tmp/receipt-cache
url=https://ai-receipt-kr.daintycurlew64.chatgpt.site
curl -fsS "$url/api/genrank" > /tmp/receipt-cache/genrank.json
curl -fsS "$url/api/genrank/questions" > /tmp/receipt-cache/questions.json
python rebuild.py /tmp/receipt-client /tmp/receipt-cache
cp site/index.html /tmp/receipt-cache/
cp -r fonts /tmp/receipt-cache/
python audit.py /tmp/receipt-cache "$CHROME"
RECEIPT_CLIENT=/tmp/receipt-client python ui_test.py
~~~

CHROME은 Chromium 실행 파일 경로입니다. 브라우저 테스트에는 Python Playwright가 필요합니다. 시연 영상은 2026-12-27 기준 가상 명세서에 맞춘 film.py와 Pillow, FFmpeg, Noto CJK를 사용합니다. 검증용 verify_archive.py는 공개 HTML과 재빌드된 자료실 및 OG 이미지가 있는 배포 폴더를 대조합니다.


[실제 서버 호출 코드](genrank.mjs#L9-L16) · [브라우저 진입점](src/app.js#L2-L30) · [공개 프록시 응답](https://ai-receipt-kr.daintycurlew64.chatgpt.site/api/genrank) · [서비스](https://ai-receipt-kr.daintycurlew64.chatgpt.site/)

[연결 상태 확인](https://ai-receipt-kr.daintycurlew64.chatgpt.site/api/genrank/status) · [완료 주차 선택](genrank.mjs#L39-L53) · [AI별 대조 알고리즘](src/logic.js#L293)

## 소비 판독기와 어긋남 점수

[계산 코드](src/logic.js#L380) · [판독기](src/app.js#L188) · [이미지 렌더링](src/app.js#L818)

각 브랜드를 하나 이상의 AI가 언급하고 모든 AI가 응답한 관련 질문만 씁니다. 브랜드별로 (1 − 해당 AI의 언급 질문 수 ÷ 공통 질문 수)에 비교 가능한 결제액 중 브랜드 비중을 곱하고, 이를 더해 100배 합니다. 전체는 AI별 동일 가중 평균입니다. 반올림은 마지막에만 합니다. 문항이 없는 결제는 제외하고 표본이 비면 점수를 내지 않습니다. 결제 원인이나 품질 지표로 해석할 수 없습니다.

판독기에서 AI와 브랜드를 선택하면 근거 결제, 질문, 원문을 확인할 수 있습니다. 고리의 구간 길이는 결제액 비중이고 색이 채워진 길이는 언급 빈도를 반영합니다. 브랜드별 영향은 전체 점수에서 해당 브랜드를 제외한 재계산 점수를 뺀 값입니다. 공유용 PNG는 기본적으로 브랜드와 금액을 제외합니다. 직접 선택했을 때만 핵심 브랜드 한 곳과 합산 금액이 추가됩니다. 파일 전송은 사용자의 기기 공유 메뉴를 따릅니다.

## 실제 질문 수집과 월별 결정

[질문 수집 상태](https://ai-receipt-kr.daintycurlew64.chatgpt.site/api/genrank/questions/status) · [서버](genrank.mjs#L128) · [공식 API](https://www.genrank.com/api/v2/docs.md) · [가상 결제](https://ai-receipt-kr.daintycurlew64.chatgpt.site/?example=1)

브라우저는 결제와 무관하게 고정된 두 GET 경로만 사용합니다. 서버는 한국 전국 12개 분야의 활성 질문을 limit 200과 offset으로 끝까지 탐색하고 중복 슬러그를 제거합니다. questions/results는 25개 단위로 조회합니다. 정상 응답의 브랜드 ID와 AI 이름만 질문별로 묶고 답변 전문은 저장하지 않습니다. 순위는 분야별 최대 50위이며 이 범위 안에서 ID를 연결합니다. 질문 목록에 있어도 해당 완료 주차의 정상 응답이 없다면 분석에서 제외합니다.

순위는 6시간 후 첫 요청에서 완료 주차를 확인합니다. 질문은 주차 변경 또는 24시간 경과 시 방문 요청으로 갱신합니다. 서버 잠금과 진행 위치를 저장하며 조회 실패나 제한 발생 시 마지막 정상 결과를 표시합니다. 미완료 상태는 다음 요청에서 이어갑니다. 첫 동기화가 끝나기 전이나 오프라인에서는 AI 결론을 보류합니다. 기존 8문항은 회귀 테스트 전용입니다.

첫 카드는 같은 브랜드에 관해 두 AI 모두 답변한 질문에서 언급 질문 수가 다른 브랜드 중 지출액이 가장 큰 곳을 우선합니다. 브랜드별로 차이가 가장 큰 AI 쌍을 선택하므로 대표 표본이나 인과 추정치로 해석할 수 없습니다. 두 AI가 모두 답한 브랜드 관련 질문에서만 비교합니다. 전체 금액 비교는 AI별로 한 번 이상 언급된 브랜드와 연결된 결제를 한 번씩 합산합니다.

소비 목표 저장은 선택 사항입니다. 총액·목표액·결정·날짜·실행 기록과 기존 월별 비교 기준이 같은 브라우저에 남습니다. 원본 거래 행은 저장하지 않습니다. 같은 달은 미리보기, 다음 달부터는 직접 실행 여부를 기록합니다. 결제 원인은 추정하지 않습니다. 거래 삭제와 목표 삭제, 비교 기준 삭제는 별도입니다.

## 데이터 흐름

1. 페이지가 열리면 `chooseRankings`가 같은 사이트의 `GET /api/genrank`를 먼저 호출합니다. 요청에 파일이나 가맹점명, 사용자 식별자를 넣지 않습니다.
2. 서버가 /runs에서 전국 한국어 질문 수가 모두 채워진 최신 완료 주차를 고릅니다. 서버의 `fetchGenRank`가 [공식 순위 API](https://www.genrank.com/data/api)로 `GET https://www.genrank.com/api/v2/categories/{key}/rankings?language=ko&limit=50&week={week}`을 보냅니다. 서버 런타임의 비밀값만 인증에 사용합니다. 분야는 12개로 고정됩니다.
3. 응답의 주차, 순위, 필수 필드와 건수를 검증합니다. 12개 분야가 같은 주차일 때만 브라우저에서 `catalog → matcher → sumRows`가 해당 순위로 영수증을 계산합니다. CSV는 기기 안에서 처리합니다.
4. 서버가 새로 조회하면 `source=api`, 6시간 이내 재사용은 `source=cache`입니다. 응답에는 조회 시각과 측정 주가 포함됩니다. 일부 실패 시 90초 후 재조회하면 누락된 분야부터 이어갑니다. 일반 키의 분당 제한으로 첫 조회가 두 차례에 걸칠 수 있습니다.

**키가 없으면** 일반 영수증 요청에서 프록시가 외부 요청 없이 HTTP 503과 `not_configured`를 반환합니다. 이때와 네트워크 오류, 오프라인 실행 시에는 2026-12-27 저장본을 사용합니다. 화면과 공유 이미지에 사용한 자료를 구분해 표시합니다. 하위 자료실과 시연 영상은 고정된 과거 예시입니다.

## 이번 달 카드 명세서를 확인하는 사람을 위한 세 가지 질문

- **분야별 몇 위까지 봐야 내 결제액 절반이 겹칠까?** [순위별 누적 계산](src/logic.js)에서 각 브랜드의 최고 순위에 결제 한 건을 한 번만 배정합니다. 분모에는 미확인 금액도 남깁니다. 1~50위 슬라이더로 각 순위에서 새로 포함된 브랜드를 검산할 수 있습니다. 절반에 못 미치면 그대로 표시합니다.
- **큰 결제 한 건 때문일까?** [브랜드별 근거와 가정 계산](src/app.js)에서 같은 브랜드의 1회·반복 결제액을 분리하고 분야별 원문과 결제 행을 연결합니다. 가장 큰 브랜드를 분자와 분모에서 빼는 가정은 원본에 영향을 주지 않습니다. 지점명 후보를 우선 확인하고, 후보가 없으면 미확인 금액이 가장 큰 행을 안내합니다.
- **결제가 달라졌나, 순위표가 달라졌나?** 이전 내역과 이전 표의 비율 A, 이번 내역과 이전 표의 비율 B, 이번 내역과 이번 표의 비율 C를 비교합니다. B−A는 이전 표를 고정한 내역 차이, C−B는 이번 내역을 고정한 순위·수록 범위 차이입니다. 자동 연결 기준이며 각 비율을 소수점 한 자리로 반올림한 뒤 뺍니다. 인과관계를 의미하지 않습니다.

CSV가 없어도 ‘직접 입력’으로 30건까지 분석할 수 있습니다. 이전 CSV를 추가하면 두 파일 모두 이번 순위표로 비교하며 이전 비율은 브라우저 메모리에만 둡니다. 다음 명세서 확인일은 결제 내역이 들어가지 않는 캘린더 파일로 받을 수 있습니다.

비교는 같은 길이의 카드 명세서를 권장합니다. 날짜는 자동 필터링하지 않습니다. 사용자가 비교 기준 저장을 누른 경우에만 기기 내 localStorage에 저장일, 자동 연결 비율 3개, 공개 브랜드 순위 색인과 측정 주를 보관합니다. 거래 금액, 거래별 상호와 CSV는 저장하지 않습니다. 열어 둔 내역 지우기와 비교 기록 삭제는 별도입니다. 샘플은 실제 기록과 섞이지 않는 가상 지난달을 보여 줍니다.

## 합성 명세서 검증

[모바일 검사 페이지](https://ai-receipt-kr.daintycurlew64.chatgpt.site/source/mobile.html)에서 가상 CP949 명세서를 불러오세요. 3건 54,700원 중 무신사 42,000원은 76.8%입니다. 대체하기에서 이 결제를 35,000원으로 바꾸면 총액 47,700원과 예상 절약 7,000원이 표시됩니다. 카드 A~D와 은행 A~B는 열 배치 등을 달리한 합성 자료이며 특정 금융사의 호환 인증이 아닙니다. 화면 하단의 거래 검토 및 할부 안내를 확인하세요. 모바일 검사는 브라우저 프레임과 Resource Timing 기반이며 운영체제 푸시나 패킷 검사까지 포함하지 않습니다.

## 서버 설정과 재현

ChatGPT Sites에서 해당 사이트의 설정을 열고 프로덕션 런타임 비밀값으로 `GENRANK_API_KEY`를 등록한 후 다시 배포합니다. Worker 진입 파일은 `genrank.mjs`이며 정적 파일은 `ASSETS`, R2 캐시는 `BUCKET`에 연결합니다. 빌드에 키나 비공개 스냅샷은 필요 없습니다.

~~~sh
node --test genrank.test.mjs  # 모의 응답 및 실패 처리
(cd src && python3 build.py && sha256sum -c CSV-FREEZE.sha256 && node --test test.js)
node verify-live.mjs          # 배포본 검증. 미등록 시 실패하며 캐시 적중을 별도 표시
~~~

## 같은 카드값, 다른 합계?

아래 수치는 2026-12-27 저장본 기준이며 API 주차에 따라 달라질 수 있습니다.

**11만 원은 그대로인데 AI 추천과 겹치는 비율은 64.7%에서 70.9%로 바뀝니다.** 샘플에서 간편 결제대행 6,800원의 실제 매장을 확인한 결과입니다. 지출이 줄거나 추천 때문에 구매했다는 뜻은 아닙니다.

## 직접 입력과 검증

첫 화면에서 가맹점명과 원화 금액을 입력하고 분석하세요. CSV도 지원합니다. AI 6곳의 막대를 열면 서비스별 결제와 질문 출처가 나옵니다. 새 발견에서는 두 서비스를 고르고 한쪽에서만 확인한 금액과 공통 금액을 구분할 수 있습니다. 개별 거래는 이 기기에서만 확인합니다.

다음 달 비교 기준은 선택했을 때만 저장합니다. 캘린더 파일을 가져오면 매월 1일 또는 지정한 하루 오전 9시(한국 시간)에 알리도록 설정됩니다. 실제 알림은 앱 설정에 따릅니다. [모바일 폭 확인](https://ai-receipt-kr.daintycurlew64.chatgpt.site/source/mobile.html)

[웹에서 열기](https://ai-receipt-kr.daintycurlew64.chatgpt.site/) · [v0.4.0 75초 시연](https://ai-receipt-kr.daintycurlew64.chatgpt.site/demo-040.mp4)

## 결과 읽기

저장본은 GenRank.com 한국 2026-12-27 시작 주의 12개 분야, 538개 순위 행, 고유 ID 505개를 사용합니다. 외식 프랜차이즈는 범위 밖입니다. 추천 순위는 판매량이나 상품 품질을 나타내지 않습니다. 결제 내역은 브라우저에서 처리합니다. 취소 후보는 자동 상계하지 않습니다. 금액이 다르면 원본을 보존한 채 CSV 사본을 정리하고 다시 여세요.

## 오프라인 재현

저장소 루트의 HTML은 단독 실행 파일입니다. src/site는 비교 테스트용 홈 화면입니다. 상세 페이지를 포함한 서비스는 위 웹 링크를 이용하세요. 원본 API 응답과 인증정보는 배포하지 않습니다. 스냅샷이 없어도 아래 테스트를 실행할 수 있습니다.

~~~sh
cd src
sha256sum -c CSV-FREEZE.sha256
node --test test.js
python3 -m pip install playwright
python3 -m playwright install chromium
python3 gate.py
~~~

Node.js 20 이상, Python 3.12 기준입니다. review036-pair.csv는 원승인과 취소, review036-risk.csv는 미확정 표시, review036-date.csv는 요약 행을 재현하는 합성 자료입니다. src/archive에는 과거 상세 페이지 생성에 사용했던 도구와 링크를 보존합니다. 현재 서버와 홈 화면 빌드는 과거 생성 도구를 호출하지 않습니다.

## AI 도구 사용

ChatGPT와 Codex로 제품 설계, 구현, 문구, 테스트 및 영상 생성 코드를 작성했습니다. Claude는 반례 중심으로 이전 버전을 검토했습니다. 실제 결제 내역은 생성형 AI에 보내지 않습니다. 순위 출처는 [GenRank.com](https://www.genrank.com/ko-kr)입니다. 포함된 글꼴의 라이선스는 src/fonts에 있습니다.

기획 및 검수 체크리스트에는 Muse와 피키의 오더를 참고했습니다. 이번 버전의 독립 검수 결과를 의미하지 않습니다.
