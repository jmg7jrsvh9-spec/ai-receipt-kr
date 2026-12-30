const $=id=>document.getElementById(id);
async function chooseRankings(fallback,request=fetch){
 if(location.protocol==='file:') return {...fallback,mode:'오프라인 저장본'};
 try{
   const res=await request('/api/genrank',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(22000)});
   const live=await res.json();
   if(res.status===503 && live.error==='not_configured') return {...fallback,mode:'저장본 · API 키 미등록'};
   if(!res.ok || typeof live.week!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(live.week) ||
      !['api','cache','stale'].includes(live.source) || !Array.isArray(live.cats) ||
      live.cats.length!==12 || !live.cats.every((c,i)=>c.key===fallback.cats[i].key &&
       c.week===live.week && Array.isArray(c.brands) && c.brands.length>0 && c.brands.length===Math.min(50,c.total) &&
       c.brands.every((b,j)=>b.rank===j+1 && typeof b.name==='string' && typeof b.id==='string'))) throw Error('incomplete');
   return {...live,merges:fallback.merges,mode:live.source==='stale'?'마지막 정상 순위 저장본':live.source==='api'?'GenRank API 조회':'GenRank API 캐시'};
 }catch{return {...fallback,mode:'저장본 · API 조회 불가'}}
}
chooseRankings(data).then(openOnce);
const archive=data;
let started=false;
function openOnce(result){
 if(started)return;
 started=true;startReceipt(result);
}
$('skipWait').onclick=()=>openOnce({...archive,mode:'저장본 · 직접 선택'});
function startReceipt(data){
 $('freshness').textContent=data.fetchedAt?'서버 조회 '+new Date(data.fetchedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST · '+data.cats.reduce((n,c)=>n+c.brands.length,0)+'개 순위 행':'현재 저장된 순위표를 사용해요. 실시간 조회 결과가 아닙니다.';
 document.querySelectorAll('.origin').forEach(el=>el.textContent=data.mode);
 document.querySelectorAll('.edition').forEach(el=>el.textContent=data.week);
 function source(type,slug,title){
   const a=node('a',title+' ↗','original');
   a.href='https://www.genrank.com/ko-kr/'+type+'/'+encodeURIComponent(slug);
   a.target='_blank';a.rel='noopener noreferrer';return a;
 }
 function links(brand){
   const box=node('div','','sources');
   for(const ref of brand.refs)box.append(source('e',ref.slug,ref.sourceName),source('c',ref.cat.key,ref.cat.name+' '+ref.rank+'위'));
   return box;
 }
 function questions(){
   const d=node('details',''),qs=new Map();
   for(const q of feed.records)qs.set(q.slug,q.text);
   d.append(node('summary','GenRank 질문 원문 '+qs.size+'개 · '+feed.week));
   for(const [slug,title] of qs)d.append(source('q',slug,title));
   return d;
 }
 for(const c of data.cats){
   const row=node('div','','ref'),a=node('a',c.name+' ↗');
   a.href='https://www.genrank.com/ko-kr/c/'+encodeURIComponent(c.key);
   a.target='_blank';a.rel='noreferrer';
   row.append(a,node('span',c.brands.length+' / '+c.total));const more=node('details','');more.append(node('summary',c.name+' 브랜드별 원문'));
   for(const b of c.brands)more.append(source('e',b.slug,b.rank+'위 · '+b.name));
   $('refs').append(row,more);
 }
 const brands=catalog(data),won=n=>n.toLocaleString('ko-KR')+'원';
const autoMatch=matcher(brands);
let baseline=[],target=norm('컴포즈커피');
let info={},items=[],skipped=0,limit=10,visible=30,demo=false,version=0;
function node(tag,text,cls=''){
 const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;
}
function pop(title){
 $('title').textContent=title;$('body').replaceChildren();$('dialog').showModal();$('dialog').scrollTop=0;return $('body');
}
$('close').onclick=()=>$('dialog').close();
$('dialog').onclose=()=>$('body').replaceChildren();
function watch(i){
 const v=version,old=sumRows(items,brands,limit).hit;
 const box=pop('가맹점 연결하기'),input=node('input',''),list=node('div','');
 input.placeholder='브랜드 검색';input.setAttribute('aria-label','브랜드 검색');
 box.append(node('p',items[i].name+' · '+won(items[i].cost)));
 if(demo&&brands.has(target)&&items[i].name==='간편 결제대행')box.append(node('p','샘플의 실제 가맹점은 '+brands.get(target).name+'예요. 직접 연결해 보세요.','red'));
 const size=items.filter(x=>groupKey(x.name)===groupKey(items[i].name)).length;
 const all=node('input','');all.type='checkbox';all.id='allMatches';
 if(size>1){
   const label=node('label','','bulk');label.append(all,node('span','같은 상호 '+size+'건에 모두 적용'));box.append(label,node('small','체크하면 기존 연결도 바뀝니다. 간편결제 상호는 실제 매장이 같은지 확인하세요.'));
 }
 if(items[i].candidate){
   const k=items[i].candidate,confirm=node('button',brands.get(k).name+' 맞아요 · 연결','download');
   confirm.onclick=()=>choose(k);box.append(node('p','지점명 추정 · 다른 업종일 수 있어요. 확인 전에는 일치액에 포함되지 않습니다.'),confirm);
 }
 box.append(input,list);
 function choose(k){
   if(v!==version)return;
   const count=applyMatch(items,i,k,all.checked);$('dialog').close();render();
   const delta=sumRows(items,brands,limit).hit-old;
   $('headline').scrollIntoView({block:'start'});
   $('hint').textContent=count+'건 변경 · 전체 결제액 유지 · 겹치는 금액 '+(delta>0?'+':'')+won(delta);
 }
 function options(){
   list.replaceChildren();
   const add=(k,t)=>{const b=node('button',t,'option');b.onclick=()=>choose(k);list.append(b);if(k)list.append(source('e',brands.get(k).refs[0].slug,'브랜드 원문'))};
   add('','연결 해제 · 미확인으로 두기');
   const query=norm(input.value),matched=autoMatch(input.value).match;for(const [k,b] of brands)if([...b.labels].some(t=>norm(t).includes(query))||(aliases[b.name]||[]).some(t=>norm(t).startsWith(query))||matched===k)add(k,[...b.labels].join(' / ')+' · '+b.refs[0].cat.name+' '+b.refs[0].rank+'위');
   if(list.children.length===1)list.append(node('p','목록에 없는 브랜드는 미확인으로 남겨 주세요.'));
 }
 input.oninput=options;options();
}
function threshold(){return limit===Infinity?'수록 순위':'상위 '+limit+'위'}
function compare(s){
 const el=$('compare'),prev=sumRows(baseline,brands,limit);
 el.replaceChildren();el.hidden=!items.length||!items.some((x,i)=>x.match!==baseline[i].match);

 if(el.hidden)return;
 for(const [label,x] of [['확인 전',prev],['확인 후',s]]){
  const col=node('div','');col.append(node('small',label),node('strong',x.ratio+'%'),node('small',won(x.hit)));el.append(col)
 }
 const diff=s.hit-prev.hit;
 el.append(node('p','총 '+won(s.total)+' 그대로 · '+threshold()+' 일치액'),node('b',(diff>0?'+':'')+won(diff)));
 const undo=node('button','처음 연결로 되돌리기','line');undo.onclick=()=>{items=baseline.map(x=>({...x}));render()};el.append(undo);
 el.append(action('AI별 차이 확인하기 ↓',()=>$('study').scrollIntoView({block:'start'}),'jump'));
}
function openExample(){
 version++;load(sample,true);
 if(!brands.has(target)){$('study').scrollIntoView({block:'start'});return}
 applyMatch(items,items.findIndex(x=>x.name==='간편 결제대행'),target,false);render();
 $('compare').prepend(node('p','간편 결제대행 → '+brands.get(target).name));
 $('compare').scrollIntoView({block:'center'});
};
$('topAll').onclick=()=>{limit=Infinity;render()};
function needsReview(){
 return !demo && items.length>0 && (info.review.length>0 || info.cancelled>0 || info.duplicates.length>0);
}
function locked(){return !items.length || (needsReview() && !$('ack').checked)}
function syncShare(){
 $('share').disabled=locked();
 $('share').textContent=locked()&&items.length?'원거래 확인 후 이미지 공유 가능':'결과 이미지 미리보기 ↓';
 $('risk').classList.toggle('checked',$('ack').checked);
}
$('ack').onchange=()=>{syncShare();drawStudy();drawPeriod();drawDecision()};
function showRisk(){
 const el=$('risk'), msg=$('riskText');
 el.hidden=!needsReview();msg.replaceChildren();
 if(!el.hidden){
   if(info.duplicates.length)msg.append(node('p','동일한 행이 반복돼요 · '+info.duplicates.slice(0,8).join(', ')+'행. 중복일 경우 CSV를 수정하세요. 임의로 빼지 않았어요.'));
   if(info.pairs.length){
     const [a,b]=info.pairs[0];
     msg.append(node('p','같은 상호·금액의 원승인과 취소 후보 '+info.pairs.length+'건 (CSV '+a+'행과 '+b+'행'+(info.pairs.length>1?' 등':'')+'). 원승인이 합계에 남아 있어요.'));
   }else if(info.cancelled)msg.append(node('p','취소·환불 등을 제외했지만 원승인이 남아 합계가 클 수 있어요.'));
   if(info.review.length)msg.append(node('p','취소·환불이 불분명한 '+info.review.length+'건을 포함했어요 (CSV '+info.review.slice(0,3).join(', ')+'행'+(info.review.length>3?' 등':'')+').'));
   msg.append(node('p','자동 상계하지 않아요. 금액이 다르면 CSV를 수정해 다시 여세요.'));
 }
 syncShare();
}
const storageKey='ai-receipt.compare.v1';
let prior=null,unreadable=false;
try{
 const raw=localStorage.getItem(storageKey);
 if(raw){prior=restoreBase(JSON.parse(raw));unreadable=!prior}
}catch{unreadable=true}
function action(label,fn,cls='line'){
 const b=node('button',label,cls);b.onclick=fn;return b;
}
let firstModel='',secondModel='',tempBase=null;
let feed=null;
function feedSummary(){
 if(!feed)return $('feedStatus').textContent;
 return (feed.source==='stale'?'마지막 정상 저장본':feed.source==='api'?'GenRank API':'GenRank API 캐시')+
  ' · '+feed.week+' 시작 주 · '+feed.fields+'개 분야 · 질문 '+feed.listed+'개 중 '+feed.used+'개 사용 · AI '+feed.models.length+'곳 · '+new Date(feed.fetchedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST 조회';
}
async function syncQuestions(){
 if(location.protocol==='file:'){$('feedStatus').textContent='오프라인 · AI 질문은 온라인에서만 조회합니다.';return}
 const label=$('feedStatus');
 label.textContent='GenRank 질문을 확인하고 있어요. 결제는 먼저 입력할 수 있어요.';
 try{
  const res=await fetch('/api/genrank/questions',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(40000)});
  const f=await res.json();
  if(!res.ok)throw Error();
  if(f.source==='pending'){
   label.textContent='질문 동기화 대기 · '+f.completed+' / '+f.listed+'개 처리. 순위 분석은 사용할 수 있어요.';
  }else{
   if(!['api','cache','stale'].includes(f.source)||!f.used||f.records?.length!==f.used||f.models.length<2||
      !f.records.every(q=>q.slug&&q.text&&Array.isArray(q.ok)&&q.hits.every(([id,n])=>id&&Array.isArray(n))))throw Error();
   feed=f;label.textContent=feedSummary();
  }
  if(f.retryAfter&&f.retryAfter<=120&&attempts++<5)setTimeout(syncQuestions,1000*f.retryAfter);
 }catch{
  label.textContent='질문 조회 실패 · AI별 결론을 보류해요. 순위 출처는 별도 표시합니다.';
 }
 drawStudy();
}
let attempts=0;
function drawHeadline(study){
 const hero=$('headline');hero.replaceChildren();
 if(!items.length)return;
 if(locked()){hero.append(node('h2','거래 검토 후 발견을 열어 보세요.'));return}
 const findings=study?contrasts(study):[],top=findings[0];
 const total=items.reduce((s,x)=>s+x.cost,0);
 function evidence(f){
  const {g,a,b,shared}=f;
  const detail=node('details','','trail');
  detail.append(node('summary','결제 '+g.indices.length+'건 · 비교 질문 '+shared.length+'개 확인'));
  detail.append(links(brands.get(items[g.indices[0]].match)));
  for(const i of g.indices)detail.append(action('#'+(i+1)+' '+items[i].name+' · '+won(items[i].cost)+' ›',()=>watch(i)));
  const ordered=shared.slice().sort((p,q)=>Number(q.sources.includes(a)!==q.sources.includes(b))-Number(p.sources.includes(a)!==p.sources.includes(b)));
  for(const q of ordered){
   detail.append(source('q',q.question.slug,q.question.text),node('p',[a,b].map(n=>n+' '+(q.sources.includes(n)?'언급':'기록 없음')).join(' · ')));
  }
  detail.append(node('p',feedSummary()+' · 브랜드를 한 번 이상 언급한 질문 중 두 AI가 모두 응답한 질문만 비교해요. 같은 결제는 한 번만 합산해요.'));
  return detail;
 }
 function show(f,box){
  const {g,a,b,x,y,shared,portion}=f;
  box.append(node('div',g.name+'  /  전체 지출의 '+portion+'%','kicker'),node('h2',won(g.cost)),
    node('strong',f.gap?'같은 질문에서 '+a+'의 언급이 '+f.gap+'개 더 많아요.':'비교한 AI의 언급 질문 수가 같아요.'));
  for(const [name,n] of [[a,x],[b,y]]){
   const row=node('div','','axis'),bar=node('i','');
   bar.style.width=n*100/shared.length+'%';
   row.append(node('span',name),node('b',n+' / '+shared.length),bar);box.append(row);
  }
  box.append(node('p','관련 질문 '+shared.length+'개에서 차이가 가장 큰 두 AI예요. 소비 원인이나 품질을 뜻하지 않아요.'),evidence(f));
 }
 hero.append(node('div','이번 결제에서 발견한 점','overline'));
 if(feed?.source==='stale'||data.source==='stale')hero.append(node('p','갱신 대기 · 마지막 정상 저장본 사용'));
 if(feed)hero.append(node('p',feed.week+' · 질문 '+feed.used+'개 · AI '+feed.models.length+'곳'));
 if(top){
  show(top,hero);
  if(findings.length>1){
   const more=node('details','');more.append(node('summary','다른 브랜드 '+(findings.length-1)+'곳 보기'));
   more.ontoggle=()=>{if(more.open&&more.children.length===1)for(const f of findings.slice(1)){
    const card=node('div','','subcard');show(f,card);more.append(card);
   }};
   hero.append(more);
  }
 }else{
  const s=sumRows(items,brands,limit);
  hero.append(node('h2',won(s.hit)+' · '+s.ratio+'%'),node('strong','전체 '+won(total)+' 중 '+threshold()+' 브랜드에 쓴 금액'),
    node('p',feed?'두 AI를 비교할 만한 공통 응답이 없어요.':feedSummary()),action('근거 결제 확인 ↓',()=>$('rows').scrollIntoView()));
 }
 hero.append(action(demo?'내 결제로 시작하기 ↑':'다음 달 소비 결정하기 ↓',()=>demo?$('clear').click():$('decision').scrollIntoView(),'go'));
}
const goalKey='receipt.goal.v1';
const dayKST=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
function readGoal(){
 try{
  const v=JSON.parse(localStorage.getItem(goalKey));
  if(!v)return null;
  return {...makeGoal(v.day,v.kind,v.amount,v.target),done:typeof v.done==='boolean'?v.done:null};
 }catch{return null}
}
function drawDecision(saved=false){
 const box=$('decision'),goal=readGoal(),notice=$('returning');
 box.replaceChildren();box.hidden=demo||locked();
 function erase(){
  try{localStorage.removeItem(goalKey);drawPeriod();drawDecision()}
  catch{box.append(node('p','저장소 권한을 확인하세요.'))}
 }
 if(!items.length&&goal){
  notice.hidden=false;notice.append(node('p',goal.day+' · '+goal.kind+' 목표가 있어요. 다음 달 전체 내역으로 확인하세요.'),action('소비 목표 삭제',erase));return;
 }
 if(box.hidden)return;
 const total=items.reduce((s,x)=>s+x.cost,0);
 box.append(node('strong','다음 달 소비 결정'),node('p','같은 기간의 전체 지출끼리 비교하세요. 입력한 결제만 합산해요.'));
 if(goal){
  const diff=checkGoal(goal,total,dayKST()),check=node('div','','reviewGoal');
  check.append(node('strong',goal.day+' · '+goal.kind+' · 목표 '+won(goal.target)),
   node('p','기준 '+won(goal.amount)+' → 이번 '+won(total)+' · '+(diff.change>0?'+':'')+won(diff.change)+' ('+diff.rate+'%)'),
   node('p',diff.due?'목표 대비 '+(diff.remaining>0?'초과 ':diff.remaining<0?'미만 ':'일치 ')+won(Math.abs(diff.remaining)):'저장한 달이에요. 위 차이는 미리보기이며 다음 달부터 실행 여부를 기록해요.'));
  if(diff.due){
   check.append(node('strong',goal.done===null?'지난 결정을 실행했나요?':goal.done?'직접 기록 · 실행함':'직접 기록 · 실행하지 않음'));
   for(const done of [true,false])check.append(action(done?'실행함':'실행하지 않음',()=>{
    try{localStorage.setItem(goalKey,JSON.stringify({...goal,done}));drawDecision()}catch{check.append(node('p','저장 실패'))}
   }));
  }
  check.append(action('소비 목표 삭제',erase));box.append(check);
 }
 const form=node('details','','goalForm');form.open=!goal;
 form.append(node('summary',goal?'새 목표로 교체하기':'행동과 목표 금액 정하기'));
 const kind=node('select',''),input=node('input',''),out=node('p',''),warning=node('p','','red');
 kind.setAttribute('aria-label','소비 결정');
 for(const k of choices)kind.append(node('option',k));
 input.inputMode='numeric';input.setAttribute('aria-label','다음 달 목표 총액');input.maxLength=15;
 const swap=node('div','','swap'),chosen=node('select',''),price=node('input',''),hint=node('p','');
 chosen.setAttribute('aria-label','바꿔 볼 결제');
 items.forEach((item,i)=>{const o=node('option','#'+(i+1)+' '+item.name+' · '+won(item.cost));o.value=i;chosen.append(o)});
 chosen.value=String(items.reduce((best,r,i)=>r.cost>items[best].cost?i:best,0));
 price.setAttribute('aria-label','대체 결제 예상 금액');price.inputMode='numeric';price.maxLength=15;
 swap.append(node('p','결제 한 건을 골라 더 저렴한 대안의 금액을 입력하세요. 선택한 상호는 저장하지 않아요.'),chosen,node('p','대체 결제 예상 금액 (원)'),price);
 function replaceCost(){
  const old=items[Number(chosen.value)].cost;
  input.value=/^\d+$/.test(price.value)&&Number(price.value)<old?String(total-old+Number(price.value)):'';
  calc();
  if(!input.value)out.textContent='대체 금액은 '+won(old)+'보다 작게 입력하세요.';
 }
 chosen.onchange=()=>{price.value=String(Math.floor(items[Number(chosen.value)].cost*.9));replaceCost()};
 price.oninput=replaceCost;
 const read=()=>makeGoal(dayKST(),kind.value,total,/^\d+$/.test(input.value)?Number(input.value):NaN);
 function calc(){
  warning.textContent='';
  try{const g=read();out.textContent='이번 '+won(total)+' → 목표 '+won(g.target)+' · 예상 절약 '+won(total-g.target)+' (목표 달성 가정)'}
  catch(e){out.textContent=e.message}
 }
 kind.onchange=()=>{
  swap.hidden=kind.value!=='대체하기';
  const adjust=kind.value==='줄이기';
  hint.textContent=({'유지':'이번 총액을 다음 달 상한으로 삼아요.','줄이기':'이번 달보다 10% 적은 예시예요. 원하는 한도로 수정하세요.','대체하기':'다른 결제는 모두 그대로라는 가정이에요.','관찰하기':'감액 목표 없이 이번 총액을 비교 기준으로 삼아요.'})[kind.value];
  if(!swap.hidden){input.readOnly=true;chosen.onchange();return}
  input.readOnly=!adjust;input.value=String(adjust?Math.floor(total*.9):total);calc();
 };
 input.oninput=calc;kind.onchange();
 form.append(kind,hint,swap,node('p','다음 달 목표 총액 (원)'),input,out,
 node('p','누르면 이 브라우저에 총액·목표·결정·날짜와 월별 비교 기준을 저장해요. 거래별 상호와 원본 파일은 저장하지 않아요. 공용 기기에서는 저장하지 마세요.'),
 action('결정과 비교 기준 저장',()=>{
  try{
   const g=read(),prev=localStorage.getItem(goalKey);
   if((prev||prior)&&!confirm('저장한 소비 목표와 월별 비교 기준을 교체할까요?'))return;
   const base=comparisonBase(items,brands,data.week,g.day);
   localStorage.setItem(goalKey,JSON.stringify(g));
   try{localStorage.setItem(storageKey,JSON.stringify(base))}catch(err){
    if(prev)localStorage.setItem(goalKey,prev);else localStorage.removeItem(goalKey);throw err;
   }
   prior=base;tempBase=null;drawPeriod();drawDecision(true);
  }catch(e){warning.textContent=e.message.includes('목표 금액')?e.message:'저장 실패 · 브라우저 권한을 확인하세요.'}
 },'download'),warning);
 box.append(form);
 if(goal)box.append(node('p',saved?'저장 완료 · 이제 달력에 확인일을 추가하세요.':'소비 목표와 월별 비교 기준은 각각 삭제할 수 있어요.'),calendarButton());
}

function drawStudy(){
 const el=$('study');el.replaceChildren();el.hidden=!items.length;
 if(el.hidden)return;
 if(!feed){
  drawHeadline(null);el.append(node('p',feedSummary()));return;
 }
 const study=mentionStudy(items,brands,feed);
 drawHeadline(study);
 const {models,covered,common,total}=study;
 el.append(node('div','AI별 언급 비교','eyebrow'),node('p',feedSummary()));
 if(locked()){
   el.append(node('h2','먼저 검토가 필요한 거래를 확인하세요.'));return;
 }
 if(!covered){
   el.append(node('h2','질문 기록과 연결된 결제가 없어요.'),node('p','이번 주 질문에서 언급을 확인할 수 있는 브랜드만 비교합니다. 미확인은 비추천을 뜻하지 않아요.'));
   el.append(questions(),action('가맹점 연결 확인하기',()=>$('rows').scrollIntoView({block:'start'})));return;
 }
 const high=models[0],low=models.at(-1);
 el.append(node('h2',high.cost===low.cost?'서비스별로 겹치는 금액이 같아요.':'같은 결제인데 최대 '+won(high.cost-low.cost)+' 차이'),
   node('p','질문에서 한 번이라도 언급된 브랜드를 합산했어요. AI '+models.length+'곳 모두에서 확인된 금액은 '+won(common)+'이에요.'));
 function receiptProof(g,model){
   const card=node('div','','evidence');
   card.append(node('strong',g.name+' · '+won(g.cost)),links(brands.get(items[g.indices[0]].match)));
   const payments=node('details','');
   payments.append(node('summary','결제 '+g.indices.length+'건 확인 · 연결 수정'));
   for(const i of g.indices)payments.append(action('#'+(i+1)+' '+items[i].name+' · '+won(items[i].cost)+' ›',()=>watch(i)));
   card.append(payments);
   for(const q of g.evidence){
     if(model&&!q.sources.includes(model))continue;
     card.append(source('q',q.question.slug,'질문 · '+q.question.text),node('p',q.sources.join(' · ')));
   }
   return card;
 }
 const graph=node('div','','services');
 for(const m of models){
   const row=node('div','','band'),track=node('div','','track'),bar=node('i','');
   bar.style.width=100*m.cost/total+'%';track.append(bar);
   const d=node('details',''),summary=node('summary','');
   row.append(node('span',m.name+' ▾'),node('b',won(m.cost)),track);summary.append(row);d.append(summary);
   d.ontoggle=()=>{
     while(d.children.length>1)d.lastChild.remove();
     if(d.open){
       for(const g of study.groups)if(g.sources.has(m.name))d.append(receiptProof(g,m.name));
       if(!m.cost)d.append(node('p','이 질문 기록에서 확인된 결제가 없어요.'),questions());
     }
   };
   graph.append(d);
 }
 el.append(graph,node('p','전체 '+won(total)+' 중 대조 가능 '+won(covered)+' · 자료 부족 또는 미연결 '+won(total-covered),'coverage'));
 const picker=node('div','','picks'),result=node('div','','diff');
 result.setAttribute('aria-live','polite');
 function select(label,selected){
   const e=node('select','');e.setAttribute('aria-label',label);
   for(const m of models){const o=node('option',m.name);o.value=m.name;e.append(o)}
   e.value=selected;return e;
 }
 const a=select('첫 번째 서비스',firstModel||high.name),b=select('두 번째 서비스',secondModel||low.name);
 picker.append(a,node('span','↔'),b);
 function explain(changed){
   if(a.value===b.value){
     if(changed===a)b.value=firstModel;else a.value=secondModel;
   }
   firstModel=a.value;secondModel=b.value;
   const pair=compareServices(study,a.value,b.value);
   result.replaceChildren(node('div','새 발견 · 두 AI의 차이','eyebrow'),node('strong',pair.delta===0?'두 서비스의 합계가 같아요.':(pair.delta>0?a.value:b.value)+' 쪽이 '+won(Math.abs(pair.delta))+' 더 겹쳐요.'));
   for(const [label,groups] of [[a.value,pair.first],[b.value,pair.second]]){
     if(!groups.length)continue;
     const amount=groups.reduce((n,g)=>n+g.cost,0);
     result.append(node('p',label+'에서만 확인 · '+won(amount),'exclusive'));
     for(const g of groups){
      const detail=node('details','');detail.append(node('summary',g.name+' · '+won(g.cost)+' · 전체의 '+Math.round(1000*g.cost/total)/10+'%'),receiptProof(g,label));result.append(detail);
     }
   }
   if(pair.both.length){
     const both=node('details','');both.append(node('summary','양쪽 공통 · '+won(pair.both.reduce((sum,g)=>sum+g.cost,0))));
     for(const g of pair.both)both.append(receiptProof(g));
     result.append(both);
   }
   result.append(node('p','공통 결제는 차액에서 빠져요. 선택한 두 서비스의 기록만 비교하며 미언급은 비추천을 뜻하지 않아요.'));
 }
 a.onchange=()=>explain(a);b.onchange=()=>explain(b);explain();
 el.append(picker,result);
 const proof=node('details','');
 proof.append(node('summary','어떤 질문이 차이를 만들었을까?'));
 for(const g of study.groups)proof.append(receiptProof(g));
 proof.append(questions());
 proof.append(node('p','출처: GenRank.com · '+feed.week+' 시작 주의 질문 '+feed.used+'개에서 확인된 언급만 합산했어요. 한 서비스에서 여러 번 언급돼도 결제는 한 번만 셉니다. 누락과 미언급은 구별할 수 없어요. 원문 페이지의 최신 주차는 다를 수 있어요.'));
 el.append(proof,node('p','응답 누락에 따라 서비스별 표본이 달라요. 위의 순위 기준과 별개이며 서비스의 품질이나 추천 효과를 뜻하지 않아요.','coverage'));
 const notice=node('p','','coverage');
 if(demo)el.append(action('샘플 비교 링크 복사',async()=>{
   const link='https://ai-receipt-kr.daintycurlew64.chatgpt.site/?example=1#study';
   try{await navigator.clipboard.writeText(link);notice.textContent='결제 정보 없이 샘플 링크만 복사했어요.'}
   catch{notice.textContent=link}
 }),notice);
 el.append(action('내가 확인할 결제 보기 →',()=>$('next').scrollIntoView({block:'start'}),'forward'));
}
function calendarButton(){
 return action('다음 달 비교 알림 만들기',()=>{
   const panel=pop('다음 명세서 확인일'),date=node('input',''),out=node('p','');
   date.type='date';date.setAttribute('aria-label','확인할 날짜');
   const today=new Date(Date.now()+9*3600000);
   date.min=today.toISOString().slice(0,10);
   date.value=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,1)).toISOString().slice(0,10);
   panel.append(node('p','날짜를 고르고 일정 파일을 캘린더에서 열어 추가하세요. 선택한 날 오전 9시(한국 시간) 알림이에요. 실제 알림은 캘린더 앱과 알림 권한에 따라 달라져요. 결제 정보는 포함하지 않아요.'),date,
   action('캘린더 파일 받기 (.ics)',()=>{
     if(!date.value||!date.checkValidity()){out.textContent='오늘 이후 날짜를 선택하세요.';return}
     const file=new Blob([reminder(date.value,crypto.randomUUID(),new Date())],{type:'text/calendar;charset=utf-8'});
     const url=URL.createObjectURL(file),link=node('a','저장');link.href=url;link.download='ai-receipt.ics';link.click();
     setTimeout(()=>URL.revokeObjectURL(url),30000);out.textContent='파일을 열어 일정을 캘린더에 추가하세요.';
   },'download'),out);
 });
}
function selectPrevious(){
 const input=node('input','');input.type='file';input.accept='.csv,.tsv,text/csv';
 const v=++version;
 input.onchange=async()=>{
   const f=input.files[0];if(!f)return;
   try{
     const text=await decodeStatement(f);
     if(v!==version||demo||locked())return;
     const previous=parseCSV(text);
     if(previous.cancelled||previous.review.length)throw Error('이전 파일에서 취소·환불 후보를 정리한 뒤 다시 여세요.');
     tempBase=comparisonBase(previous.items,brands,data.week,data.week);
     drawPeriod();$('period').scrollIntoView({block:'start'});
   }catch(err){if(v===version)$('savedNote').textContent=err.message}
 };
 input.click();
}

function drawCurve(){
 const el=$('curve');el.replaceChildren();el.hidden=!items.length;
 if(el.hidden)return;
 const {half,amounts,added,total}=overlapCurve(items,brands);
 const pct=x=>Math.round(1000*x/total)/10+'%';
 el.append(node('small','내 결제액의 절반과 겹치려면?','tag'),
  node('h2',half?'분야별 상위 '+half+'위에서 처음 절반 이상 겹쳐요.':'수록된 브랜드를 모두 합쳐도 절반 미만이에요.'));
 if(half){
   const names=[...added[half]];
   el.append(node('p',names.slice(0,2).join(' · ')+(names.length>2?' 외 '+(names.length-2)+'곳':'')+' 포함 전 '+pct(amounts[half-1])+' → 포함 후 '+pct(amounts[half])+'.'));
 }else el.append(node('p','전체 수록분과 겹치는 금액은 '+won(amounts[50])+'이에요. 미확인 결제는 전체 금액에만 포함해요.'));
 const rail=node('div','','rail'),gauge=node('input',''),out=node('div','','row readout'),explain=node('p','');
 gauge.type='range';gauge.min=1;gauge.max=50;gauge.value=half||50;
 gauge.setAttribute('aria-label','분야별로 몇 위까지 비교할지 선택');
 out.setAttribute('aria-live','polite');
 for(let k=1;k<=50;k++){
   const bar=node('i','');bar.style.height=amounts[k]*100/total+'%';rail.append(bar);
 }
 rail.setAttribute('aria-hidden','true');
 function inspect(){
   const k=Number(gauge.value),names=[...added[k]];
   [...rail.children].forEach((b,i)=>b.className=i<k?'active':'');
   out.replaceChildren(node('strong','상위 '+k+'위'),node('b',won(amounts[k])+' · '+pct(amounts[k])));
   explain.textContent=names.length?k+'위에서 추가된 결제 · '+names.slice(0,3).join(', ')+(names.length>3?' 외 '+(names.length-3)+'곳':'')+' +'+won(amounts[k]-amounts[k-1]):k+'위에서 새로 겹치는 결제는 없어요.';
 }
 gauge.oninput=inspect;inspect();
 el.append(rail,gauge,out,explain,node('small','슬라이더로 1~50위를 비교하세요. 점선은 전체 결제액의 50%예요. 위 영수증의 기준은 바뀌지 않아요.'));
}

function drawFinding(s){
 drawCurve();
 const el=$('finding'),next=$('next');
 el.hidden=next.hidden=!items.length;el.replaceChildren();
 if(!items.length)return;
 const {list,repeat,one,pending}=traceReceipt(items,brands,limit);
 el.append(node('span',threshold()+' · 일치액 분석','tag'));
 if(!list.length){
   el.append(node('h2','지금 기준에서 겹치는 결제가 없어요.'),node('p','미확인 상호는 순위 밖으로 단정할 수 없어요. 먼저 실제 매장을 확인하세요.'));
 }else{
   const top=list[0],n=top.indices.length;
   const pct=x=>Math.round(1000*x/s.hit)/10;
   el.append(node('h2',top.brand.name+' '+n+'건이 일치액의 '+pct(top.total)+'%예요.'),
     node('p',won(s.hit)+' 중 '+won(top.total)+' · '+top.brand.refs[0].cat.name+' '+top.brand.refs[0].rank+'위'));
   const bar=node('div','','splitbar'),labels=node('div','','legend row');
   for(const [name,amount] of [['한 번',one],['두 번 이상',repeat]]){
     const part=node('i','');part.style.width=amount/s.hit*100+'%';bar.append(part);
     labels.append(node('span',name+' '+won(amount)));
   }
   el.append(bar,labels,node('p','이 파일에서 같은 브랜드로 결제한 횟수로 나눴어요. 전체 카드값이 아닌 일치액 기준이에요.'));
   const proof=node('details','');
   proof.append(node('summary','근거 확인 · 브랜드 '+list.length+'곳, 결제 '+s.count+'건'));
   for(const group of list){
     const ref=group.brand.refs[0],box=node('div','','proofRow'),line=node('div','','row');
     line.append(node('strong',group.brand.name+' · '+group.indices.length+'건'),node('b',won(group.total)));
     const a=node('a',ref.cat.name+' '+ref.rank+'위 · GenRank 원문 ↗');
     a.href='https://www.genrank.com/ko-kr/c/'+encodeURIComponent(ref.cat.key);
     a.target='_blank';a.rel='noreferrer';box.append(line,a);
     for(const i of group.indices)box.append(action(items[i].name+' · '+won(items[i].cost)+' · 연결 수정',()=>watch(i)));
     proof.append(box);
   }
   el.append(proof);
   if(top.total<s.total){
     const alt=Math.round(1000*(s.hit-top.total)/(s.total-top.total))/10;
     const result=node('div','','scenario');result.hidden=true;
     result.append(node('p','나머지 결제 '+won(s.total-top.total)+' 중 '+won(s.hit-top.total)+' 일치 · '+s.ratio+'% → '+alt+'%. 실제 내역은 그대로예요.'));
     const toggle=action(top.brand.name+' 결제를 모두 빼고 보기',()=>{
       result.hidden=!result.hidden;toggle.setAttribute('aria-expanded',String(!result.hidden));
       toggle.textContent=result.hidden?top.brand.name+' 결제를 모두 빼고 보기':'가정 닫기';
     });
     toggle.setAttribute('aria-expanded','false');el.append(toggle,result);
   }
 }
 // The sample has a known payment processor. For personal files select the largest unknown.
 const known=demo&&brands.has(target)?items.findIndex(x=>x.name==='간편 결제대행'&&!x.match):-1;
 const candidate=items.reduce((best,x,j)=>!x.match&&x.candidate&&(best<0||x.cost>items[best].cost)?j:best,-1);
 const i=known>=0?known:candidate>=0?candidate:pending;
 if(i>=0){
   const x=items[i],delta=Math.round(1000*x.cost/s.total)/10;
   $('priority').textContent=(known>=0?'샘플 속 간편결제':candidate>=0?'확인 가능한 지점명 후보':'미확인 중 가장 큰 결제')+' · '+x.name+' '+won(x.cost)+'. '+threshold()+' 브랜드라면 일치 비율이 약 '+delta+'%p 올라가요. 영수증에 나온 실제 매장을 확인한 경우에만 연결하세요.';
   $('review').textContent=x.name+' 확인하기 →';$('review').onclick=()=>watch(i);
 }else{
   $('priority').textContent='미확인 결제가 없어요. 순위 기준을 바꾸면 어디까지 결과가 유지되는지 확인할 수 있어요.';
   const to=limit===3?10:3;
   $('review').textContent='상위 '+to+'위로 다시 계산 →';
   $('review').onclick=()=>{limit=to;render();$('headline').scrollIntoView({block:'start'})};
 }
}
function drawPeriod(){
 const panel=$('period'),el=$('changes'),controls=$('controls'),banner=$('returning');
 panel.hidden=!items.length;el.replaceChildren();controls.replaceChildren();banner.replaceChildren();
 $('savedNote').textContent='';
 banner.hidden=(!prior&&!unreadable)||(!demo&&items.length>0);
 function forget(){
   try{localStorage.removeItem(storageKey);prior=null;unreadable=false;drawPeriod();drawDecision();$('savedNote').textContent='비교 기준을 삭제했어요.'}
   catch{$('error').hidden=false;$('error').textContent='저장소 접근이 차단됐어요. 브라우저에서 사이트 데이터를 삭제하세요.'}
 }
 if(!banner.hidden){
   banner.append(node('p',prior?prior.day+'에 저장한 비교 기준이 있어요. 새 결제를 입력하거나 CSV를 열면 바로 비교해요.':'브라우저 저장소를 사용할 수 없거나 기록이 손상됐어요.'),action('비교 기록 삭제',forget));
 }
 if(!items.length)return;
 $('periodMode').textContent=demo?'가상 예시':threshold();
 if(locked()){el.append(node('p','거래 검토 후 비교할 수 있어요.'));return}
 const basis=node('details','','basis');
 basis.append(node('summary','GenRank 비교 기준 · 분야 원문'));
 for(const c of data.cats)basis.append(source('c',c.key,c.name));
 el.append(basis);
 let base=tempBase||prior;
 if(demo){
   // Deliberately fictional prior basket; no synthetic GenRank ranks.
   const before=items.map(x=>({...x,cost:x.name==='무신사'?22000:x.name==='동네서점'?38000:x.cost}));
   base=comparisonBase(before,brands,data.week,data.week);
   el.append(node('p','가상 지난달도 11만 원이에요. 무신사는 2만 원 적게, 동네서점은 2만 원 더 썼다고 가정했어요. 두 달 모두 같은 순위표를 씁니다.'));
 }
 if(!demo){
   el.append(action(tempBase?'이전 파일 비교 끝내기':'이전 CSV도 열어 바로 비교',()=>{
     if(tempBase){tempBase=null;drawPeriod()}else selectPrevious();
   },'forward'));
   el.append(node('p',tempBase?'두 파일 모두 이번 순위표를 적용했어요. 이전 파일은 저장되지 않아요.':'기간 길이가 비슷한 두 파일을 선택하세요. 날짜 필터 없이 전체 행을 비교해요.'));
 }
 if(base){
   const {a,b,c,spending,ranking,net}=periodChange(base,items,brands,limit);
   const change=x=>(x>0?'+':'')+x.toFixed(1)+'%p';
   const box=node('div','','bridge');
   box.append(node('strong',(demo?'가상 지난달':tempBase?'이전 CSV':base.day+' 저장분')+' '+a+'% → 이번 '+c+'%'));
   for(const [text,val] of [['결제 내역 차이',spending],['순위표·수록 범위 차이',ranking],['전체 차이',net]]){
     const row=node('div','','row');row.append(node('span',text),node('b',change(val)));box.append(row);
   }
   const adjusted=sumRows(items,brands,limit).ratio;
   if(adjusted!==c)el.append(node('p','이번 자동 연결 '+c+'% · 직접 수정 후 '+adjusted+'%'));
   el.append(box,node('p',threshold()+' · 두 기간 모두 자동 연결만 비교해요. 직접 연결한 결제는 위 영수증에만 반영돼요.'));
   const details=node('details','');details.append(node('summary','비교식과 측정 주 확인'),
     node('p','① 이전 내역 × 이전 순위표 ('+base.week+') = '+a+'%'),
     node('p','② 이번 내역 × 이전 순위표 = '+b+'%'),
     node('p','③ 이번 내역 × 이번 순위표 ('+data.week+') = '+c+'%'),
     node('p','②−①은 내역 차이, ③−②는 순위표 차이예요. 기간 길이와 미확인 거래도 영향을 줍니다. AI가 구매를 유도했다는 의미는 아니에요.'));
   el.append(details);
 }else el.append(node('p','이번 비율을 저장하고 다음 달 같은 브라우저에서 새 CSV를 열어 보세요. 같은 순위표로 두 내역을 비교한 뒤 순위 변화만 따로 계산해요.'));
 if(demo){
   controls.append(action('내 CSV로 비교 시작하기',()=>$('file').click(),'download'));
   return;
 }
 controls.append(calendarButton());
 controls.append(node('p','이 브라우저에 저장일, 자동 일치 비율 3개와 공개 순위표만 남겨요. 결제 금액·상호·파일은 저장하지 않아요. 공용 기기에서는 저장하지 마세요.'));
 controls.append(action(prior?'이번 결과로 비교 기준 교체':'다음 달 비교 기준 저장',()=>{
   if(locked()||demo)return;
   if(prior&&!confirm('이전에 저장한 비율을 이번 결과로 바꿀까요?'))return;
   const day=dayKST();
   const value=comparisonBase(items,brands,data.week,day);
   try{
     localStorage.setItem(storageKey,JSON.stringify(value));prior=value;tempBase=null;unreadable=false;drawPeriod();
     $('savedNote').textContent='저장했어요. 지금은 같은 내역이라 차이가 0이에요. 다음 달 같은 브라우저에서 새 내역을 입력하세요. 위에서 캘린더 알림도 추가할 수 있어요.';
   }catch{$('savedNote').textContent='저장하지 못했어요. 브라우저 저장 권한과 여유 공간을 확인하세요.'}
 },'download'));
 if(prior||unreadable)controls.append(action('비교 기록 삭제',forget));
}

function render(){
 $('results').hidden=!items.length;
 document.querySelector('main').classList.toggle('empty',!items.length);
 $('receiptNav').hidden=!items.length;
 $('topAll').setAttribute('aria-pressed',limit===Infinity);
 const s=sumRows(items,brands,limit);
 compare(s);
 $('type').textContent=demo?'SAMPLE · 01':'PRIVATE';
 $('kind').textContent=demo?'샘플 영수증':items.length?'내 영수증':'내역 없음';
 $('top3').setAttribute('aria-pressed',limit===3);$('top10').setAttribute('aria-pressed',limit===10);
 $('result').replaceChildren(node('b',won(s.hit)),node('i',s.ratio+'%'));
 $('fill').style.width=s.ratio+'%';
 $('detail').replaceChildren(node('p','총 '+won(s.total)+' 중 '+threshold()+' 브랜드 결제 '+s.count+'건'),node('p','미확인 '+won(s.unknown)+' · 기준 밖 '+won(s.total-s.hit-s.unknown)));
 $('n').textContent=items.length+'건'+(skipped?' · 제외 '+skipped+'건':'');
 const notes=$('notes');notes.replaceChildren();
 if(!demo&&items.length){
   notes.append(node('p','자동 연결 '+items.filter(x=>x.match&&x.method!=='직접 선택').length+'건 · 직접 연결 '+items.filter(x=>x.method==='직접 선택').length+'건 · 합계행 제외 '+info.totals+'건'));
   if(info.installments.length)notes.append(node('p','할부 '+info.installments.length+'건 · 파일의 금액 열 그대로 반영했어요. 승인 총액과 월 청구액을 구분하세요.'));
   if(info.totals){const d=node('details','');d.append(node('summary','제외한 합계 행 보기'));for(const label of info.excluded)d.append(node('p',label));notes.append(d)}
   if(info.review.length)notes.append(node('p','취소·환불 완료를 확인할 수 없는 '+info.review.length+'건을 결제에 포함했어요. CSV의 '+info.review.slice(0,10).join(', ')+'행'+(info.review.length>10?' 등':'')+'을 확인하세요.','red'));
   if(info.cancelled)notes.append(node('p','취소·환불 등 '+info.cancelled+'건 제외. 원래 결제가 남아 합계가 실제보다 클 수 있어요. 원거래를 확인해 주세요.','red'));
 }
 drawFinding(s);drawStudy();drawPeriod();drawDecision();
 if(!items.length)$('headline').replaceChildren();
 if(items.length){
   const used=[...new Set(items.map(x=>brands.get(x.match)).filter(Boolean))];
   for(const id of ['detail','curve','finding']){
     const refs=node('details','','basis');refs.append(node('summary','GenRank 순위 원문 · 이번 내역'));
     for(const brand of used)refs.append(links(brand));
     if(!used.length)refs.append(node('p','연결된 브랜드가 없어요.'));
     const all=node('a','전체 분야와 브랜드 보기 ↓','original');all.href='#refs';refs.append(all);$(id).append(refs);
   }
 }
 $('rows').replaceChildren();showRisk();
 $('hint').textContent=items.length?'상호를 누르면 연결한 브랜드를 바꿀 수 있어요.':'내역을 지웠어요. 새 결제를 입력하세요.';
 items.slice(0,visible).forEach((x,i)=>{
   const b=brands.get(x.match),row=node('button','','entry'),name=node('span',x.name);
   const r=b?.refs[0];
   name.append(node('small',b?x.method+' · '+(b.labels.size>1?'통합 ':'')+b.name+' · '+r.cat.name+' '+r.rank+'위'+(r.rank>limit?' · 기준 밖':''):x.candidate?'확인 필요 · '+brands.get(x.candidate).name+' 추정':'미확인 · 직접 연결',b?'':'red'));
   row.append(name,node('b',won(x.cost)+'  ›'));row.onclick=()=>watch(i);$('rows').append(row);if(b)$('rows').append(links(b));
 });
 $('more').hidden=visible>=items.length;
}
function load(text,isSample){
 let parsed=parseCSV(text);tempBase=null;
 $('ack').checked=false;info=parsed;items=parsed.items;skipped=parsed.skipped;demo=isSample;limit=10;visible=30;
 items.forEach(x=>Object.assign(x,autoMatch(x.name)));
 baseline=items.map(x=>({...x}));$('error').hidden=true;render();
}
async function decodeStatement(f){
   if(f.size>2000000)throw Error('2MB 이하의 파일을 선택하세요.');
   const bytes=await f.arrayBuffer();
   let s;
   try{s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{try{s=new TextDecoder('euc-kr',{fatal:true}).decode(bytes)}catch{throw Error('UTF-8 또는 CP949 CSV를 선택하세요.')}}
   return s;
}
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const v=++version;
 try{
   const s=await decodeStatement(f);if(v!==version)return;
   load(s,false);resetForm();(needsReview()?$('risk'):$('headline')).scrollIntoView({block:'start',behavior:'instant'});
 }catch(err){if(v!==version)return;$('error').textContent=(err instanceof TypeError?'UTF-8 또는 CP949 CSV를 선택하세요.':err.message)+' 이전 결과를 유지합니다.';$('error').hidden=false}
};
$('open').onclick=()=>$('file').click();
$('reset').onclick=()=>$('clear').click();
$('clear').onclick=()=>{resetForm();window.scrollTo(0,0);version++;tempBase=null;$('priority').replaceChildren();$('review').replaceChildren();$('review').onclick=null;$('error').replaceChildren();$('ack').checked=false;baseline=[];info={};items=[];skipped=0;demo=false;$('error').hidden=true;render()};
$('more').onclick=()=>{visible+=30;render()};
for(const l of [3,10])$('top'+l).onclick=()=>{limit=l;render()};
const fields=$('fields'),blank=fields.firstElementChild.cloneNode(true),error=$('invalid');
for(const field of blank.querySelectorAll('input'))field.value='';
function resetForm(){fields.replaceChildren(blank.cloneNode(true));error.textContent=''}
fields.onclick=e=>{
 if(e.target.tagName!=='BUTTON')return;
 if(fields.childElementCount===1)resetForm();else e.target.parentNode.remove();
};
$('add').onclick=()=>{
 if(fields.childElementCount>=30){error.textContent='직접 입력은 30건까지 가능해요.';return}
 const row=blank.cloneNode(true);fields.append(row);row.firstElementChild.focus();
};
$('manualForm').onsubmit=e=>{
   e.preventDefault();error.textContent='';
   const entries=[...fields.children].map(row=>({name:row.children[0],price:row.children[1]}));
   try{
     const csv=['가맹점명,이용금액'];
     for(const x of entries){
       const name=x.name.value.trim(),v=x.price.value.trim();
       if(!name&&!v)continue;
       if(!name||summaryCell(name)||! /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v)||Number(v.replaceAll(',',''))<=0)throw Error('매장명과 1원 이상의 정수 금액을 확인하세요.');
       csv.push('"'+name.replaceAll('"','""')+'",'+v.replaceAll(',',''));
     }
     if(csv.length<2)throw Error('한 건 이상 입력하세요.');
     version++;load(csv.join('\n'),false);(needsReview()?$('risk'):$('headline')).scrollIntoView({block:'start'});
   }catch(e){error.textContent=e.message}
};

$('format').onclick=()=>{
 const b=pop('CSV 준비하기'),a=node('a','예제 CSV 받기','download');a.href='data:text/csv;charset=utf-8,%EF%BB%BF'+encodeURIComponent(sample);a.download='sample.csv';
 b.append(node('p','첫 50행에서 가맹점명과 이용금액 열을 찾고 합계·소계행을 제외합니다. 카드번호와 개인정보는 미리 지워 주세요. UTF-8 또는 CP949, 2MB·2,000건까지 열 수 있어요.'),
 node('p','은행 CSV는 거래처와 출금액을 사용하세요. 이체도 포함되니 소비 외 거래는 미리 빼세요. 원화 양수 결제를 더합니다. 환불·취소된 원거래와 중복 행은 미리 제거하세요. 날짜 필터 없이 전체 기간을 계산합니다.'),a);
};
$('help').onclick=()=>{
 const b=pop('숫자를 읽는 방법');
 for(const s of [
 'GenRank.com 한국 지수의 '+data.cats.length+'개 분야에서 선택한 범위의 브랜드와 겹치는 금액을 전체 양수 결제액으로 나눕니다. 같은 결제는 한 번만 셉니다.',
 '가맹점명에서 띄어쓰기·가운뎃점·영문 대소문자를 정리한 뒤 기본 상호, 등록 별칭을 연결합니다. 지점명 추정은 확인 후 반영합니다. 잘못 연결된 상호는 직접 변경하거나 해제하세요. 미확인은 순위 밖이라는 뜻이 아닙니다.',
 '같은 브랜드로 묶인 이름은 해당 순위표에서 가장 높은 순위를 적용합니다. 두 표기의 원본 순위는 유지하고 같은 결제는 한 번만 더합니다.',
 '외식 프랜차이즈 분야는 이번 순위표에 없습니다. 음식 배달·밀키트 분야는 포함합니다. 미확인 결제도 전체 금액에는 들어갑니다.',
 '측정 주 '+data.week+' 시작 기준으로 과거 결제도 같은 순위와 비교합니다. AI가 구매에 영향을 주었는지는 알 수 없습니다. AI 추천 순위는 품질·판매 순위가 아닙니다.',
 '명세서는 브라우저 메모리에서만 처리합니다. 비교 기준을 저장하면 비율과 저장일, 공개 순위표가 남습니다. 별도로 비교 기록을 삭제할 수 있습니다. 원문 링크를 누르면 GenRank.com이 열립니다. 공유 이미지에는 비율과 비교 기준만 담습니다.'
 ])b.append(node('p',s));
};
$('share').onclick=()=>{
 if(locked())return;
 const box=pop('금액과 상호를 뺀 영수증'),cv=document.createElement('canvas');
 cv.width=900;cv.height=930;const ctx=cv.getContext('2d');ctx.fillStyle='#faf7f0';ctx.fillRect(0,0,900,930);
 function print(t,y,size,font='P',color='#171717'){
  ctx.textAlign='center';ctx.fillStyle=color;ctx.font='700 '+size+'px '+font+', sans-serif';ctx.fillText(t,450,y,810);
 }
 print('AI RECEIPT   /   KR'+(demo?'   /   SAMPLE':''),94,32,'M');
 print('내 카드값과 AI 추천이 겹친 비율',214,51);
 const before=sumRows(baseline,brands,limit),after=sumRows(items,brands,limit);
 print($('compare').hidden?'일치 비율':'확인 전                  확인 후',305,32);
 print(($('compare').hidden?'':before.ratio+'% → ')+after.ratio+'%',435,104,'M, sans-serif','#bd301e');
 print(data.cats.length+'개 분야 · '+threshold()+ ' · 외식 프랜차이즈 제외',553,35);
 print('측정 주 '+data.week+' 시작',635,32);print(data.mode,695,26);
 print('출처: GenRank.com/ko-kr',758,36);print('AI 추천 순위는 품질·판매 순위가 아닙니다.',836,28);
 const a=node('a','PNG 저장','download');a.href=cv.toDataURL();a.download='AI-Receipt.png';box.append(cv,a);
};
render();syncQuestions();
if(new URLSearchParams(location.search).get('example')==='1'){
 openExample();
 if(location.hash==='#study')$('study').scrollIntoView({block:'start'});
}
for(const id of ['analyze','open','format','help'])$(id).disabled=false;$('loading').hidden=true;
}
