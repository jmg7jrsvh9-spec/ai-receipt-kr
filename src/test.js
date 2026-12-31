const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('site/index.html','utf8');
const bundle=html.split('<script>const data=')[1].split('const $=id=>')[0];
const {live,sample,norm,parseCSV,catalog,sumRows,matcher,applyMatch}=vm.runInThisContext('(()=>{const data='+bundle+';return {live:data,sample,norm,parseCSV,catalog,sumRows,matcher,applyMatch}})()');
const db=catalog(live),match=matcher(db),index=db,auto=match;
function demo(){return parseCSV(sample).items.map(i=>({...i,...match(i.name)}))}
test('배포 코드와 단일 HTML의 순위·로직 일치',()=>{
 assert.equal(bundle,fs.readFileSync('../AIReceipt-0.4.0.html','utf8').split('<script>const data=')[1].split('const $=id=>')[0]);
 assert.ok(bundle.includes(fs.readFileSync('logic.js','utf8')));
});
test('11만원 샘플과 수동 확인',()=>{
 let rows=demo();
 assert.deepEqual(sumRows(rows,db),{total:110000,hit:71200,count:5,unknown:38800,ratio:64.7});
 rows[3].match=norm('컴포즈커피');
 assert.equal(sumRows(rows,db).hit,78000);
 assert.equal(sumRows(rows,db,3).hit,74000);
});
test('동일 브랜드가 두 분야에 있어도 결제별 한 번',()=>{
 const b={name:'x',rank:1};const index=catalog({cats:[{brands:[b]},{brands:[b]}]});
 assert.equal(sumRows([{match:'x',cost:5},{match:'x',cost:5}],index).hit,10);
});
test('UTF BOM, 따옴표, 콤마, 줄바꿈, 탭',()=>{
 assert.equal(parseCSV('\ufeff가맹점명,금액\r\n"가, ""게""","1,200"').items[0].cost,1200);
 assert.equal(parseCSV('merchant\tamount\nx\t5').items[0].name,'x');
});
test('취소 상태, 음수, 0원 건 제외',()=>{
 assert.equal(parseCSV('가맹점,금액,상태\na,1,승인\na,-1,승인\na,0,승인\na,4,취소').skipped,3);
});
test('열 모호·금액 오류·과대 입력 차단',()=>{
 for(const x of ['','금액,금액,가맹점\n1,2,a','가맹점,금액\na,"1,23"','가맹점,금액\na,5.4','가맹점,금액\na,3,4','가맹점,금액\n'+('a,1\n').repeat(2001)])assert.throws(()=>parseCSV(x));
});
test('알 수 없는 가게와 빈 상태',()=>{
 assert.equal(sumRows([{cost:100,match:''}],db).unknown,100);
 assert.equal(sumRows([],db).ratio,0);
 assert.equal(db.has(norm('CU테스트')),false);
});

test('검수 예시 3개와 추가 합성 13개',()=>{
 const cases=[
 ['스타벅스코리아','스타벅스'],['씨유 역삼점','CU'],['투썸플레이스','투썸'],
 ['(주)스타벅스커피코리아 강남역점','스타벅스'],['GS25 강남역점','GS25'],['세븐일레븐(홍대점)','세븐일레븐'],
 ['주식회사 투썸플레이스','투썸'],['메가MGC커피 역삼점','메가커피'],['컴포즈커피 강남점','컴포즈커피'],
 ['지에스이십오 잠실2호점','GS25'],['이디야커피','이디야'],['㈜쿠팡','쿠팡'],['할리스커피','할리스'],
 ['교보문고 포항점','교보문고'],['무신사스토어','무신사'],['(주)에스씨케이컴퍼니','스타벅스']];
 for(const [s,b] of cases)assert.equal((match(s).match||match(s).candidate),norm(b),s);
});
test('부분 일치 및 관련 서비스 오탐 억제',()=>{
 for(const s of ['쿠팡이츠 강남점','쿠팡페이','쿠팡플레이','쿠팡물류센터','CUCKOO','씨유기프트점','무신사페이','스타벅스상품권','카카오페이','GS칼텍스','GS25마트점','스타벅스 근처','씨유결제대행'])assert.equal(match(s).match,'',s)
});
test('안내행·합계행·다중 헤더와 취소 경고 수',()=>{
 const r=parseCSV('OO카드 고객님\n이용대금명세서\n날짜,가맹점명,이용금액(원),구분\n1,씨유 역삼점,"5,000",승인\n2,CU,3000,승인취소\n,합 계,5000,\n소계,,5000,\n총 합계 (2건),,5000,\n,합계마트,1000,승인');
 assert.deepEqual([r.items.length,r.prelude,r.totals,r.skipped,r.cancelled],[2,2,3,1,1]);
 assert.equal(r.items.reduce((a,b)=>a+b.cost,0),6000);
});
test('요약 행 단독 및 구분자 자동 판별',()=>{
 const r=parseCSV('제목,테스트\n가맹점명\t이용금액\nCU\t5000\n합계\t5000\n소계\n총계\t5000\nTOTAL\t5000');
 assert.equal(r.totals,4);assert.equal(r.items.length,1);
 assert.throws(()=>parseCSV('가맹점명,금액\n합계,5000'));
});
test('한 건 선택·일괄 해제·다른 지점 분리',()=>{
 const rows=['카페 역삼점','카페 역삼점','카페 홍대점'].map(name=>({name,cost:3000,match:''}));
 assert.equal(applyMatch(rows,0,'cu',false),1);assert.equal(sumRows(rows,db).hit,3000);
 assert.equal(applyMatch(rows,1,'gs25',true),2);assert.equal(sumRows(rows,db).hit,6000);
 applyMatch(rows,1,'',true);assert.equal(sumRows(rows,db).hit,0);
});
test('외식 순위 미수록 및 배달 서비스 구분',()=>{
 assert.ok(html.includes('외식 프랜차이즈 제외'));
 assert.ok(!live.cats.some(c=>c.key==='services-restaurant-brands'));
 for(const s of ['bhc','맘스터치','버거킹','BBQ','비에이치씨','비에이치씨 역삼점','비알코리아','네이버페이']){
  assert.equal(match(s).match,'',s);assert.equal(match(s).candidate,undefined,s)
 }
 assert.equal(match('쿠팡이츠').match,'쿠팡이츠')
});
test('0.2.1 재검수 요약행 5종과 연결 합계',()=>{
 const {items,totals}=parseCSV(fs.readFileSync('review021.csv','utf8'));
 assert.equal(totals,5);assert.equal(items.length,3);
 items.forEach(x=>Object.assign(x,match(x.name)));
 assert.deepEqual(sumRows(items,db),{total:30000,hit:10000,count:2,unknown:20000,ratio:33.3});
});
test('0.2.1 합계 건수·원화 표기·유사 상호 보존',()=>{
 const r=parseCSV('구분,가맹점명,금액\n,청구금액마트,1500\n,결제예정금액서점,2500\n총 12건 합계,,4000\n,결제 예정 금액(원),4000\n,"총 1,000건 합계",4000');
 assert.equal(r.totals,3);assert.equal(r.items.length,2);
});
test('0.2.2 할부금·결제예정금액 요약행과 정상 상호 구분',()=>{
 for(const label of ['할부금 합계','결제예정금액 합계','당월 할부금 합계(원)','총 결제 예정 금액 소계','할부금 합계 (3건)']){
   const r=parseCSV('가맹점명,금액\nCU,5000\n'+label+',5000');
   assert.equal(r.totals,1,label);assert.equal(r.items.length,1);
   assert.equal(sumRows([{...r.items[0],match:'cu'}],db).ratio,100);
 }
 const r=parseCSV('구분,가맹점명,금액\n할부금 합계,,9000\n,할부금 합계상점,4000\n,결제예정금액 합계마트,5000');
 assert.equal(r.totals,1);assert.equal(r.items.length,2);
});
test('0.2.2 비슷한 상호는 자동 연결하지 않음',()=>{
 for(const name of ['씨유미용실 강남점','씨유 미용실 강남점','씨유미용실강남점','씨유헤어 역삼점','CU편의점 미용실점','CUCKOO 강남점','CUBE IFC몰점','CU Hair점','쿠팡이츠 역삼점'])assert.equal(match(name).match,'',name);
});
test('0.2.2 한영 혼합 지점명과 영문 지점명',()=>{
 for(const label of ['스타벅스 강남R점','스타벅스강남R점','스타벅스(강남R점)','STARBUCKS Gangnam점','스타벅스 잠실DT점'])assert.equal(match(label).candidate,'스타벅스',label);
 for(const label of ['CU IFC몰점','씨유 IFC몰점','ＣＵ（ＩＦＣ몰점）','CU-IFC몰점','CU 역삼점','CU역삼점'])assert.equal(match(label).candidate,'cu',label);
});
test('0.2.2 검수용 5행의 실제 결제 합계·상위 3위 및 10위',()=>{
 const {items,totals}=parseCSV(fs.readFileSync('review022.csv','utf8'));
 assert.equal(totals,2);items.forEach(x=>Object.assign(x,match(x.name)));
 assert.equal(sumRows(items,db).hit,0);for(const [i,x] of items.entries())if(x.candidate)applyMatch(items,i,x.candidate,false);
 assert.deepEqual(sumRows(items,db),{total:38000,hit:8000,unknown:30000,count:2,ratio:21.1});
 assert.equal(sumRows(items,db,3).hit,3500);
});
test('독립 검수 반례는 확인 없이 집계하지 않는다',()=>{
 for(const name of ['씨유안경점','CU 마사지 강남점','CU 휴대폰 강남점','씨유 분식 본점','스타벅스 앞 김밥점','성심당 안경점','bhc 동물병원점','버거킹 옆 꽃집 본점'])assert.equal(match(name).match,'',name)
});
test('대금 합계 6종을 제외하되 유사 상호 유지',()=>{
 const labels=['이용대금 합계','총 이용대금','결제대금','12월 청구금액','당월 결제금액','총 승인금액'];
 const a=parseCSV('가맹점,금액\n'+labels.map(s=>s+',500\n'+s+'마트,10').join('\n'));
 assert.equal(a.excluded.length,6);assert.equal(a.items.length,6)
});
test('배포 538행과 원본 ID 505개를 503개 그룹으로 대조',()=>{
 const all=live.cats.flatMap(c=>c.brands),name=t=>t.name==='Temu'?'테무':t.name==='메가엠지씨커피'?'메가커피':t.name;
 assert.equal(new Set(all.map(t=>t.id)).size,505);assert.equal(index.size,503);
 let n=0;
 for(const c of live.cats)for(const r of c.brands){
  const key=auto(r.name).match;assert.equal(key,norm(name(r)));
  assert.ok(index.get(key).refs.some(t=>t.cat.key===c.key&&t.rank===r.rank&&t.slug===r.slug&&t.id===r.id));
  for(const l of [3,10,Infinity])assert.equal(sumRows([{match:key,cost:100}],index,l).hit,all.some(t=>name(t)===name(r)&&t.rank<=l)?100:0);
  n++;
 }assert.equal(n,538);
});
test('실응답 8개 오인 후보와 서비스 분리',()=>{
 for(const name of ['씨유안경점','CU 마사지 강남점','CU 휴대폰 강남점','씨유 분식 본점','스타벅스 앞 김밥점','성심당 안경점','bhc 동물병원점','버거킹 옆 꽃집 본점'])assert.equal(auto(name).match,'');
 assert.equal(auto('쿠팡이츠').match,'쿠팡이츠');assert.equal(auto('쿠팡').match,'쿠팡');
});
test('한영 중복 상호 경계, 원본 보존과 일치액 중복 방지',()=>{
 for(const [names,key,ranks] of [[['메가엠지씨커피','메가커피','메가MGC커피','MEGACOFFEE'],'메가커피',[3,11]],[['테무','TEMU','Temu','ｔｅｍｕ'],'테무',[10,40]]]){
  assert.deepEqual(db.get(key).refs.map(r=>r.rank),ranks);
  const rows=names.map(n=>({cost:100,...match(n)}));
  assert.ok(rows.every(x=>x.match===key));
  assert.equal(sumRows(rows,db,10).hit,400);
  assert.equal(sumRows(rows,db,3).hit,key==='테무'?0:400);
  assert.equal(sumRows(rows,db,Infinity).hit,400);
 }
});
test('신규 지점은 확정 전 미합산, 같은 상호만 일괄 적용',()=>{
 for(const [name,rank] of [['올리브영',1],['다이소',2],['이마트',1],['교보문고',47],['파리바게뜨',14],['할리스',21]]){
  const rows=[' 강남점',' 강남점',' 홍대점'].map(x=>({name:name+x,cost:100,...match(name+x)}));
  assert.ok(rows.every(r=>r.match===''&&r.candidate===name),name);
  assert.equal(sumRows(rows,db,Infinity).hit,0);
  assert.equal(applyMatch(rows,0,rows[0].candidate,true),2);
  assert.equal(sumRows(rows,db,10).hit,rank<=10?200:0);
  assert.equal(sumRows(rows,db,Infinity).hit,200);
 }
});
test('유사 브랜드 지점 및 관련 서비스는 분리',()=>{
 assert.equal(match('이마트24 강남점').candidate,'이마트24');
 assert.equal(match('이마트 강남점').candidate,'이마트');
 assert.equal(match('메가엠지씨커피 강남점').candidate,'메가커피');
 for(const s of ['이마트몰','올리브영 앱','쿠팡이츠'])assert.equal(match(s).match,norm(s));
 for(const s of ['TEMU몰','메가커피상품권','올리브영 강남점','파리바게트 강남점'])assert.equal(match(s).match,'');
});
test('이마트 계열과 신규 지점은 각각 실제 브랜드의 순위만 적용',()=>{
 const cases=[['이마트 에브리데이 역삼점','이마트 에브리데이',11],['이마트트레이더스 하남점','이마트트레이더스',6],['트레이더스 하남점','이마트트레이더스',6],['이마트24 역삼점','이마트24',4],['이마트 강남점','이마트',1],['롯데마트 서울역점','롯데마트',2],['홈플러스 강남점','홈플러스',5],['노브랜드 역삼점','노브랜드',4],['코스트코 양재점','Costco',3],['롯데슈퍼 강남점','롯데슈퍼',17],['영풍문고 역삼점','영풍문고',26],['CJ올리브영 강남점','올리브영',1],['홈플러스 익스프레스 강남점','홈플러스 익스프레스',18]];
 for(const [name,brand,rank] of cases){
   const x={name,cost:100,...match(name)};
   assert.equal(x.candidate,norm(brand),name);assert.equal(x.match,'');
   assert.equal(sumRows([x],db,Infinity).hit,0);
   applyMatch([x],0,x.candidate,false);
   assert.equal(db.get(x.match).refs[0].rank,rank,name);
   for(const l of [3,10,Infinity])assert.equal(sumRows([x],db,l).hit,rank<=l?100:0,name);
 }
 assert.equal(match('코스트코').match,'costco');
});
test('더 긴 상호가 거절되어도 모브랜드로 후퇴하지 않는다',()=>{
 for(const s of ['이마트몰 역삼점','이마트 에브리데이 미용실점','이마트트레이더스 상품권점','이마트 트레이더즈 역삼점','노브랜드버거 강남점','다이소몰 강남점']){
  assert.ok(!match(s).candidate&&!match(s).match,s);
 }
});
test('매장형 5분야 전 행에 지점명을 추가해 다른 상호로 오제안하지 않는지 점검',()=>{
 let n=0,ok=0;
 for(const c of live.cats.filter(c=>c.key.startsWith('services-retail-')||c.key==='places-cafes'))for(const b of c.brands){
   const x=match(b.name+' 역삼점');n++;
   assert.equal(x.match,'',b.name);
   if(x.candidate){assert.equal(x.candidate,match(b.name).match,b.name);ok++}
 }
 assert.equal(n,188);console.log('5개 분야 '+n+'행 · 올바른 후보 '+ok+' · 미확인 '+(n-ok));
});
test('review033 파일 31000원, 상위 3위 5000원·10위 20000원',()=>{
 const a=parseCSV(fs.readFileSync('review033.csv','utf8'));
 assert.equal(a.totals,1);
 const rows=a.items.map(r=>({...r,...match(r.name)}));
 assert.equal(sumRows(rows,db).hit,0);
 rows.forEach((x,i)=>applyMatch(rows,i,x.candidate,false));
 assert.deepEqual([3,10,Infinity].map(l=>sumRows(rows,db,l).hit),[5000,20000,31000]);
});
const labels034=['총 결제대금','총 이용대금 합계','결제금액 총합','총 2건','이용대금명세서 합계'];
const fixture034=s=>fs.readFileSync('review034-'+s+'.csv','utf8');
const result034=r=>sumRows(r.items.map(x=>({...x,...match(x.name)})),db);
test('합계 표기 5종을 제외하고 총액과 비율을 유지',()=>{
 for(const label of [...labels034,'총 12건','총 １，０００건','[총 결제대금(원)]']){
  const r=parseCSV(fixture034('summary').replace('총 결제대금','"'+label+'"'));
  assert.equal(r.totals,1,label);assert.equal(r.excluded.length,1);
  assert.deepEqual(result034(r),{total:10000,hit:3000,unknown:7000,count:1,ratio:30});
 }
});
test('유사 상호와 메모가 합계처럼 보이는 결제 보호',()=>{
 for(const label of labels034){
   const r=parseCSV('메모,가맹점명,이용금액\n'+label+',CU,3000\n,'+label+'마트,7000\n'+label+',,10000');
   assert.equal(r.totals,1);assert.equal(result034(r).total,10000);
 }
});
test('상태·거래상태·승인상태에서 승인취소 제외',()=>{
 for(const key of ['상태','거래상태','승인상태','거래 상태']){
  const r=parseCSV(fixture034('cancel').replace('거래상태',key));
  assert.equal(r.cancelled,1);assert.equal(r.skipped,1);
  assert.deepEqual(result034(r),{total:7000,hit:0,unknown:7000,count:0,ratio:0});
 }
});
test('TSV 여러 상태 열, 취소와 합계 동시 처리',()=>{
 const r=parseCSV('거래상태\t상태\t가맹점명\t금액\n승인 취소\t승인\tCU\t3000\n승인\t승인\t동네서점\t7000\n\t\t총 2건\t10000');
 assert.deepEqual([r.totals,r.cancelled,r.items.length,result034(r).total],[1,1,1,7000]);
});
for(const key of ['columns','count','boolean','status']){
 test('v0.3.5 원본 재현 '+key,()=>{
  const r=parseCSV(fs.readFileSync('review035-'+key+'.csv','utf8')),s=result034(r);
  const summary=['columns','count'].includes(key);
  assert.deepEqual([s.total,s.hit,s.ratio,r.totals,r.cancelled,r.review.length],
   summary?[10000,3000,30,1,0,0]:[7000,0,0,0,1,0]);
 });
}
test('요약 행과 정상 메모·상호를 구분하고 열 순서와 TSV 허용',()=>{
 const r=parseCSV('금액\t메모\t가맹점명\t거래구분\n3000\t합계\tCU\t승인\n7000\t\t합계마트\t승인\n10000\t\t(총 2건)\t합계');
 assert.equal(r.totals,1);assert.equal(result034(r).ratio,30);
 for(const x of ['총 이용대금 합계 (2건)마트','총 이용대금 합계점','2건','총 2건상회']){
  assert.equal(parseCSV('메모,가맹점명,금액\n합계,'+x+',1000').items.length,1)
 }
});
test('건수·원 단위·전각 괄호 조합',()=>{
 for(const x of ['총 이용대금 합계 (총 ２건)','총 이용대금 합계 [2건]','이용대금명세서 합계 (2건)(원)','총 결제대금(원)(2건)','결제금액 총합（2건）','총 이용대금 합계 (1,234건)']){
  const r=parseCSV('가맹점명,금액\nCU,3000\n"'+x+'",3000');assert.equal(r.totals,1,x)
 }
});
test('취소 여부 전용 열만 불리언 처리',()=>{
 const r=parseCSV('가맹점명,금액,취소 여부,거래상태,메모\nCU,3000,false,TRUE,취소\nGS25,4000,ＴＲＵＥ,승인,일반\n매장,5000,0,승인,TRUE');
 assert.equal(result034(r).total,8000);assert.equal(r.cancelled,1)
});
test('취소 요청·실패·대기는 경고하고 완료된 취소만 제외',()=>{
 for(const x of ['승인취소(요청)','승인취소 실패','취소(대기)','환불처리중']){
  const r=parseCSV('가맹점명,금액,거래상태\nCU,3000,'+x+'\nGS25,4000,승인 취소（완료）');
  assert.deepEqual(r.review,[2]);assert.equal(r.cancelled,1);assert.equal(result034(r).total,3000);
 }
});
for(const [h,v] of [['상태','매입취소'],['상태','취소됨'],['상태','취소접수'],['결제상태','취소'],['매입상태','취소'],['취소일자','2026-12-30'],['취소여부','접수'],['환불일시','20261230'],['거래상태','환불보류'],['매입구분','부분환불접수'],['환불여부','Y']]){
 test(h+' '+v+'는 경고 후 유지',()=>{
 const r=parseCSV('상호,금액,'+h+'\nCU,3000,'+v+'\n동네서점,7000,');
 assert.deepEqual(r.review,[2]);assert.equal(r.items.length,2);
 });
}
test('자유 메모와 음성 표시',()=>{
 assert.deepEqual(parseCSV('가맹점명,금액,취소일자,환불여부,메모\n환불마트,2000,-,N,취소').review,[]);
});
test('합계와 건수의 조합만 제거',()=>{
 const r=parseCSV(fs.readFileSync('review036-date.csv','utf8'));
 assert.equal(r.totals,1);assert.equal(r.items.reduce((a,b)=>a+b.cost,0),10000);
 assert.equal(parseCSV('기타,상호,금액\n합계,2건,10000\n합계,합계마트,500\n일반,2건,300').items.length,2);
});
test('역순·중복 후보도 삭제 금지',()=>{
 const r=parseCSV('상호,금액\nCU,-3000\nCU,3000\nCU,3000\nCU,-2500\nGS25,-3000');
 assert.deepEqual(r.pairs,[[3,2]]);assert.equal(r.items.length,2);
});

const {traceReceipt,comparisonBase,restoreBase,periodChange,overlapCurve}=require('./logic.js');
const exampleDay='2026-12-30';
function confirmed(){
 const rows=demo();rows[3].match=norm('컴포즈커피');return rows;
}
test('절반을 처음 넘는 순위와 누적액 · 다중 분야 CU 한 번만',()=>{
 const curve=overlapCurve(demo(),db);
 assert.equal(curve.half,2);assert.equal(curve.amounts[1],25200);assert.equal(curve.amounts[2],67200);
 assert.equal(curve.amounts[8],67200);assert.equal(curve.amounts[9],71200);
 for(let k=1;k<=50;k++)assert.equal(curve.amounts[k],sumRows(demo(),db,k).hit);
});
test('정확히 절반과 50%로 반올림된 절반 미만 구별',()=>{
 const rows=[{match:'cu',cost:5000},{match:'',cost:5000}];
 assert.equal(overlapCurve(rows,db).half,1);rows[1].cost++;
 assert.equal(overlapCurve(rows,db).half,0);
 assert.equal(overlapCurve([],db).half,0);
});
test('직접 연결 전후 반복 결제와 미확인 최대 금액',()=>{
 const a=traceReceipt(demo(),db,10),b=traceReceipt(confirmed(),db,10);
 assert.equal(a.repeat,0);assert.equal(b.repeat,11300);assert.equal(b.one,66700);
 assert.equal(b.pending,2);assert.equal(b.list[0].brand.name,'무신사');assert.equal(b.list[0].total,42000);
 assert.equal(traceReceipt(confirmed(),db,3).one,62700);
});
test('공개 순위표와 집계 비율만 저장하고 직접 연결·원문·금액 제외',()=>{
 const rows=confirmed();
 rows[3].name='비공개 대행 테스트 상호';rows[3].cost=87241359;
 const value=comparisonBase(rows,db,live.week,exampleDay);
 assert.deepEqual(Object.keys(value),['week','day','index','rates']);
 assert.ok(!JSON.stringify(value).includes(rows[3].name)&&!JSON.stringify(value).includes('87241359'));
 assert.deepEqual(value.index,comparisonBase(demo(),db,live.week,exampleDay).index);
 assert.equal(comparisonBase(confirmed(),db,live.week,exampleDay).rates[1],64.7);
});
test('동일 순위표에서 기간 차이만 분리하고 합계 검산',()=>{
 const old=demo();old[4].cost-=20000;old[2].cost+=20000;
 const base=restoreBase(JSON.parse(JSON.stringify(comparisonBase(old,db,live.week,exampleDay))));
 assert.deepEqual(periodChange(base,confirmed(),db,10),{a:46.5,b:64.7,c:64.7,spending:18.2,ranking:0,net:18.2});
});
test('같은 결제에서 순위와 수록 범위만 변경',()=>{
 const value=comparisonBase(demo(),db,live.week,exampleDay);
 const changed=catalog(live);changed.get('무신사').refs[0].rank=11;
 const result=periodChange(value,demo(),changed,10);
 assert.equal(result.spending,0);assert.equal(result.ranking,-38.2);
 assert.equal(periodChange(value,demo(),changed,Infinity).net,0);
});
test('손상된 기록과 허용하지 않은 순위는 거부',()=>{
 const base=comparisonBase(demo(),db,live.week,exampleDay);
 for(const v of [null,[],{}, {...base,rates:[1,2,101]},{...base,index:[['k','n',[],55]]}])assert.equal(restoreBase(v),null);
});

// Historical regression fixture, never sent to the browser.
function oldPanel(cats){
 const models=new Set(),records=[];
 for(const c of cats)for(const b of c.brands)if(b.mentions&&b.question){
  const sources=Object.keys(b.mentions).filter(n=>b.mentions[n]>0);
  sources.forEach(n=>models.add(n));
  records.push({...b.question,hits:[[b.id,sources]]});
 }
 return {models:[...models],records};
}
const fixture=oldPanel(JSON.parse(fs.readFileSync('legacy-test.json','utf8')));
const {mentionStudy,compareServices,reminder}=require('./logic.js');
test('실제 보관 질문에서 서비스별 언급 금액과 공통 금액 재현',()=>{
 const s=mentionStudy(confirmed(),db,fixture);
 assert.deepEqual(s.models.map(m=>m.cost),[78000,74000,74000,62000,62000,32000]);
 assert.equal(s.total,110000);assert.equal(s.common,20000);assert.equal(s.covered,78000);
 assert.equal(s.groups.length,5);
});
test('서비스별 차이의 근거는 중복 없는 무신사와 스타벅스 결제',()=>{
 const s=mentionStudy(confirmed(),db,fixture),p=compareServices(s,'Google AI Overviews','Claude Haiku 5.5');
 assert.equal(p.delta,46000);assert.deepEqual(p.first.map(g=>g.name),['무신사','스타벅스']);
 assert.equal(compareServices(s,'Claude Haiku 5.5','Google AI Overviews').delta,-46000);
});
test('동일 ID가 여러 질문에 있어도 같은 서비스 내 중복 합산 금지',()=>{
 const x={id:'a',mentions:{X:1},question:{slug:'q'}};
 const s=mentionStudy([{match:'a',cost:800}],new Map([['a',{name:'A',refs:[{id:'a'},{id:'a'}]}]]),oldPanel([{brands:[x,x]}]));
 assert.equal(s.models[0].cost,800);assert.equal(s.common,800);
});
test('공개 ID가 달라지면 상호가 같아도 언급으로 단정하지 않음',()=>{
 const changed=catalog(live);changed.get('무신사').refs[0].id='unrelated';
 assert.equal(mentionStudy([{match:'무신사',cost:500}],changed,fixture).covered,0);
});
test('자료 없는 결제는 대조 가능 금액에서 제외하고 전체에 유지',()=>{
 const s=mentionStudy([{match:'',cost:100}],db,fixture);
 assert.equal(s.total,100);assert.equal(s.covered,0);assert.equal(s.common,0);
});
test('일정에 명세서·브랜드가 없고 연말과 윤일 처리',()=>{
 const date=new Date('2026-12-30T04:00:00Z');
 const s=reminder('2026-12-31','uid-1',date);
 assert.ok(s.includes('DTEND;VALUE=DATE:20270101'));assert.ok(!/무신사|110000|가맹점/.test(s));
 assert.ok(reminder('2028-02-29','uid-2',date).includes('20280301'));
 assert.throws(()=>reminder('2027-02-29','uid-2',date));
 assert.throws(()=>reminder('2027-03-01','x\nX:bad',date));
});
test('새 발견에서 반복 결제의 실제 행과 질문을 추적한다',()=>{
 const rows=confirmed(),i=rows.findIndex(row=>row.name==='무신사');
 rows.push({...rows[i],cost:3000});
 const s=mentionStudy(rows,db,fixture),p=compareServices(s,'Google AI Overviews','Claude Haiku 5.5');
 assert.deepEqual(p.first[0].indices,[i,rows.length-1]);
 assert.equal(p.delta,49000);
 assert.ok(p.first[0].evidence.some(e=>e.question.slug==='ecommerce-best-general'&&e.sources.includes('Google AI Overviews')));
 for(const g of s.groups)assert.equal(g.cost,g.indices.reduce((n,j)=>n+rows[j].cost,0));
});
test('선택일 오전 9시 한국 시각 알림에는 거래 정보가 없다',()=>{
 const value=reminder('2027-01-01','test',new Date());
 assert.match(value,/BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER;VALUE=DATE-TIME:20270101T000000Z/);
 assert.ok(!value.includes('무신사'));
});
const {contrasts,makeGoal,checkGoal}=require('./logic.js');
test('공통 응답만 비교, 실패 모델과 다른 질문 및 중복 ID 배제',()=>{
 const f={models:['A','B','C'],records:[
 {slug:'q1',text:'질문1',hits:[['x',['A']],['y',['B']]],ok:['A','B']},
 {slug:'q2',text:'질문2',hits:[['x',['A']]],ok:['A','B']},
 {slug:'q3',text:'질문3',hits:[['x',['A']]],ok:['A']} ]};
 const study=mentionStudy([{cost:300,match:'X'},{cost:200,match:''}],new Map([['X',{refs:[{id:'x'},{id:'y'}],name:'X'}]]),f);
 const [c]=contrasts(study);assert.deepEqual([c.a,c.b,c.x,c.y,c.portion,c.shared.length],['A','B',2,1,60,2]);
});
for(const kind of ['유지','줄이기','대체하기','관찰하기'])test('소비 결정과 다음 해 비교 '+kind,()=>{
 const target=['유지','관찰하기'].includes(kind)?10000:8500;
 const g=makeGoal('2026-12-31',kind,10000,target);
 assert.equal(checkGoal(g,7000,'2026-12-31').due,false);
 assert.deepEqual(checkGoal(g,7000,'2027-01-01'),{change:-3000,rate:-30,remaining:7000-target,due:true});
 assert.deepEqual(Object.keys(g),['day','kind','amount','target','done']);
});
test('잘못된 목표 금액 거부',()=>{
 for(const n of [-1,10000,10001,NaN,0.5])assert.throws(()=>makeGoal('2026-12-31','줄이기',10000,n));
});
for(const [name,csv,sum] of [
 ['카드 A · BOM · 일자 · 쉼표','\uFEFF이용일,가맹점명,이용금액(원)\r\n2026-12-01,테스트,"12,500"',12500],
 ['카드 B · 탭 · 열 순서','승인금액\t승인일자\t이용가맹점명\n1000\t20261201\tCU',1000],
 ['카드 C · 따옴표 · 영문','date,amount,merchant\n12/02/2026,5300,"Shop, Branch"',5300],
 ['은행 A · 입금 제외','거래일자,거래처,출금액,입금액\n2026.12.01,CU,2500,\n2026.12.02,입금,,35000',2500],
 ['은행 B · 적요','적요,찾으신금액,맡기신금액\n가게,700,0\n급여,0,10000',700],
 ['카드 D · 환불·취소','상태,결제금액,상호명\n정상,1300,CU\n취소,1300,CU\n환불,500,가게',1300]
])test(name,()=>assert.equal(parseCSV(csv).items.reduce((n,x)=>n+x.cost,0),sum));
test('반복 결제는 유지하고 할부와 동일 행을 표시',()=>{
 const r=parseCSV('이용일자,상호,금액,할부개월\n12/31,A,300,03\n12/31,A,300,03');
 assert.deepEqual(r.duplicates,[3]);assert.deepEqual(r.installments,[2,3]);assert.equal(r.items.length,2);
});
test('빈 이름 및 금액 차단',()=>{
 for(const row of [',100','CU,'])assert.throws(()=>parseCSV('상호,금액\n'+row));
});
test('실제 브라우저 디코더로 CP949와 UTF-8 동일 금액 확인',async()=>{
 const decode=vm.runInThisContext('('+fs.readFileSync('app.js','utf8').split('async function decodeStatement')[1].split("$('file').onchange")[0].replace(/^/,'async function decodeStatement')+')');
 const bytes=Buffer.from(fs.readFileSync('mobile.html','utf8').match(/atob\('([^']+)'/)[1],'base64');
 for(const b of [bytes,Buffer.from(new TextDecoder('euc-kr').decode(bytes))]){
  const parsed=parseCSV(await decode(new Blob([b])));
  assert.equal(parsed.items[0].name,'무신사');assert.equal(parsed.items.reduce((n,x)=>n+x.cost,0),54700);
 }
});
test('결제 요청 경로 고정 · 전송 수단 점검 · 8문항 저장본 제외',()=>{
 const app=fs.readFileSync('app.js','utf8');
 assert.deepEqual([...app.matchAll(/(?:request|fetch)\('([^']+)'/g)].map(m=>m[1]),['/api/genrank','/api/genrank/questions']);
 assert.doesNotMatch(app,/sendBeacon|XMLHttpRequest|WebSocket|\bbody\s*:/);
 assert.ok(live.cats.every(c=>c.brands.every(b=>!b.question&&!b.mentions)));
});
test('다음 달 결정 UI · 실행 기록 저장과 재표시, 목표 초과액 분리',()=>{
 const source=fs.readFileSync('app.js','utf8');
 const ui=source.slice(source.indexOf('function readGoal'),source.indexOf('function drawStudy'));
 const nodes=[];
 function node(tag,textContent=''){
  const e={tag,textContent,append(){},replaceChildren(){},setAttribute(){}};
  nodes.push(e);return e;
 }
 const ids={decision:node('section'),returning:node('div')};
 let record=JSON.stringify(makeGoal('2026-12-31','줄이기',54700,45000));
 const draw=vm.runInNewContext(ui+';drawDecision',{
  makeGoal,checkGoal,goalKey:'test',localStorage:{getItem:()=>record,setItem:(k,v)=>{record=v}},
  demo:false,locked:()=>false,dayKST:()=>'2027-01-31',items:[{name:'test',cost:47000}],$:(id)=>ids[id],
  won:n=>n+'원',choices:['유지','줄이기','대체하기','관찰하기'],node,calendarButton:()=>node('button'),
  action:(label,fn)=>Object.assign(node('button',label),{onclick:fn})
 });
 draw();
 assert.ok(nodes.some(n=>n.textContent.includes('초과 2000원')));
 nodes.find(n=>n.textContent==='실행함').onclick();
 assert.equal(JSON.parse(record).done,true);
 assert.ok(nodes.some(n=>n.textContent==='직접 기록 · 실행함'));
 assert.ok(!record.includes('test'));
 nodes.find(n=>n.textContent==='실행하지 않음').onclick();
 assert.equal(JSON.parse(record).done,false);
});
const {spendingMap,cardData,shareImage}=require('./logic.js');
function mapFixture(){
 const groups=[
  {name:'비공개상호',cost:75000,indices:[0,1],evidence:[
   {question:{slug:'one'},ok:['A','B'],sources:['A']},
   {question:{slug:'two'},ok:['A','B'],sources:['A','B']},
   {question:{slug:'partial'},ok:['B'],sources:['B']}]},
  {name:'비공개카페',cost:25000,indices:[2],evidence:[
   {question:{slug:'one'},ok:['A','B'],sources:['B']}]},
  {name:'미확인',cost:30000,indices:[3],evidence:[
   {question:{slug:'failed'},ok:['B'],sources:['B']}]}
 ];
 return {total:160000,models:[{name:'A'},{name:'B'}],groups};
}
test('비교 금액 10만원에서 75:25 가중, 질문 중복·응답 누락·미확인 제외',()=>{
 const m=spendingMap(mapFixture());
 assert.equal(m.amount,100000);assert.equal(m.total-m.amount,60000);assert.equal(m.questions,2);
 assert.deepEqual(m.models.map(x=>x.score),[25,37.5]);
 assert.equal(m.score,31.3);assert.deepEqual(m.rows.map(r=>r.weight),[.75,.25]);
 assert.deepEqual(m.models.map(x=>x.cost),[75000,100000]);
 assert.deepEqual(m.models.map(x=>x.ratio),[75,100]);
});
test('결제 제외 민감도는 브랜드별로 재산정한 값과 일치',()=>{
 const m=spendingMap(mapFixture());
 assert.deepEqual(m.rows.map(r=>r.effect),[-18.8,6.3]);
});
test('점수 0점과 100점, 한 브랜드와 공통 질문 없음 구별',()=>{
 const f=mapFixture();f.groups=f.groups.slice(1,2);
 const m=spendingMap(f);assert.equal(m.score,50);assert.deepEqual(m.models.map(x=>x.score),[100,0]);
 assert.equal(m.rows[0].effect,null);
 f.groups[0].evidence[0].ok=['B'];assert.equal(spendingMap(f),null);
 assert.equal(spendingMap({...f,groups:[]}),null);
});
test('금액 단위와 AI 열 순서를 바꿔도 전체 점수 유지',()=>{
 const f=mapFixture(),m=spendingMap(f);f.models.reverse();
 f.groups.forEach(g=>g.cost*=10);f.total*=10;
 assert.equal(spendingMap(f).score,m.score);
});
test('다중 분야의 동일 ID와 반복 결제 연결 시 질문 및 금액 중복 합산 금지',()=>{
 const panel={models:['A','B'],records:[{slug:'one',text:'text',ok:['A','B'],hits:[['a',['A']],['b',['B']]]}]};
 const m=spendingMap(mentionStudy([{match:'k',cost:10},{match:'k',cost:11}],new Map([['k',{name:'K',refs:[{id:'a'},{id:'a'},{id:'b'}]}]]),panel));
 assert.equal(m.amount,21);assert.equal(m.questions,1);assert.equal(m.score,0);
 assert.deepEqual(m.rows[0].g.indices,[0,1]);
});
test('공유 카드 기본값에서 상호·금액·행·출처 질문 제거, 동의한 한 브랜드만 공개',()=>{
 const f=mapFixture(),m=spendingMap(f),top=contrasts(f)[0];
 const a=cardData(m,top,'2026-12-27');
 assert.doesNotMatch(JSON.stringify(a),/비공개|75000|25000|indices|cost|slug|거래/);
 assert.equal(a.finding.n,2);assert.equal(a.score,31.3);
 const opt=cardData(m,top,'2026-12-27',true);
 assert.deepEqual(opt.detail,{brand:'비공개상호',cost:75000});
 assert.equal(cardData(m,top,'2026-12-27').detail,null);
});
test('공유 지원 시 원본 거래 문자열 없이 이미지 한 장만 공유 메뉴로 전달',async()=>{
 const image={type:'image/png',name:'AI-Receipt.png'};let request;
 assert.equal(await shareImage({canShare:()=>true,share:x=>{request=x}},image),'sent');
 assert.deepEqual(request,{files:[image],title:'AI 영수증 · 소비 판독기'});
});
test('파일 공유 미지원, 취소, 전달 실패를 구분',async()=>{
 assert.equal(await shareImage({},{}),'unsupported');
 assert.equal(await shareImage({canShare:()=>false,share:()=>assert.fail()},{}),'unsupported');
 for(const name of ['AbortError','NotAllowedError']){
  assert.equal(await shareImage({canShare:()=>true,share:()=>{throw {name}}},{}),name==='AbortError'?'cancelled':'failed');
 }
});

const p0=vm.runInThisContext('(()=>{const data='+bundle+';return {checkManualAmount,pivotal,reminder}})()');
for(const n of [1,2,30])test('직접 입력 표시 행 '+n,()=>{
 assert.throws(()=>p0.checkManualAmount('9999999999999999',n),new RegExp('^Error: '+n+'행의 금액이 너무 큽니다\\.'));
 p0.checkManualAmount('1,000,000,000',n);
});
test('CSV 헤더는 실제 파일의 행 번호에 포함',()=>{
 assert.throws(()=>parseCSV('가맹점명,이용금액\nCU,1000000001'),/2행의 금액이 너무 큽니다/);
 assert.equal(parseCSV('가맹점명,이용금액\nCU,1000000000').items[0].cost,1e9);
});
test('한 브랜드 여러 결제에서 한 건만 제외하고 재계산',()=>{
 const x=p0.pivotal({amount:100,rows:[{g:{indices:[0,1]},weight:.6,miss:80},{g:{indices:[2]},weight:.4,miss:20}]},[{cost:30},{cost:30},{cost:40}]);
 assert.equal(x.i,2);assert.equal(x.delta,-24);
});
test('매월 첫날 09시 KST 및 반복 알림',()=>{
 const text=p0.reminder('2027-01-01','t',new Date('2026-12-31'),true);
 assert.match(text,/DTSTART:20270101T000000Z/);
 assert.match(text,/RRULE:FREQ=MONTHLY;BYMONTHDAY=1/);assert.match(text,/TRIGGER:PT0S/);
});
for(const [issuer,h,row] of [
 ['신한','이용일,가맹점명,이용금액','2026.12.01,CU,900'],
 ['삼성','승인금액(원),이용하신곳,승인일','900,CU,20261201'],
 ['현대','사용가맹점,이용일자,이용금액(원)','CU,2026/12/01,900'],
 ['KB','승인일자,이용가맹점명(한글),승인금액','2026-12-01,CU,900'],
 ['카카오뱅크','거래일시,거래내용,출금액(원)','2026-12-01 10:00:00,CU,900'],
 ['토스','출금금액(원),거래처명,거래일','900,CU,20261201']
])test(issuer+' 유사 합성 열 매핑',()=>{
 const a=parseCSV(h+'\n'+row);assert.equal(a.items[0].name,'CU');assert.equal(a.items[0].cost,900)
});
test('2천 건과 초과 경계',()=>{
 const raw='가맹점명,이용금액\n'+'CU,10\n'.repeat(2000);
 assert.equal(parseCSV(raw).items.length,2000);assert.throws(()=>parseCSV(raw+'CU,10'),/2,000/);
});
test('12월 27일 제한 저장본은 편의점 전체 52개와 수록 20개를 구분',()=>{
 const c=live.cats.find(c=>c.key==='services-retail-convenience');
 assert.equal(c.total,52);assert.equal(c.brands.length,20);
 assert.equal(live.cats.find(c=>c.key==='services-retail-variety').total,89);
});
