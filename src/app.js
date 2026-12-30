const $=id=>document.getElementById(id);
async function chooseRankings(fallback,request=fetch){
 if(location.protocol==='file:') return {...fallback,mode:'오프라인 저장본'};
 try{
   const res=await request('/api/genrank',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(22000)});
   const live=await res.json();
   if(res.status===503 && live.error==='not_configured') return {...fallback,mode:'저장본 · API 키 미등록'};
   if(!res.ok || !['api','cache'].includes(live.source) || !Array.isArray(live.cats) ||
      live.cats.length!==12 || !live.cats.every((c,i)=>c.key===fallback.cats[i].key &&
       c.week===live.week && c.brands?.length>0)) throw Error('incomplete');
   return {...live,merges:fallback.merges,mode:live.source==='api'?'GenRank API 조회':'GenRank API 캐시'};
 }catch{return {...fallback,mode:'저장본 · API 조회 불가'}}
}
chooseRankings(data).then(startReceipt);
function startReceipt(data){
 document.querySelectorAll('.origin').forEach(el=>el.textContent=data.mode);
 document.querySelectorAll('.edition').forEach(el=>el.textContent=data.week);
 for(const c of data.cats){
   const row=node('div','','ref'),a=node('a',c.name+' ↗');
   a.href='https://www.genrank.com/ko-kr/c/'+encodeURIComponent(c.key);
   a.target='_blank';a.rel='noreferrer';
   row.append(a,node('span',c.brands.length+' / '+c.total));$('refs').append(row);
 }
 const brands=catalog(data),won=n=>n.toLocaleString('ko-KR')+'원';
const autoMatch=matcher(brands);
let baseline=[],target=brands.has(norm('컴포즈커피'))?norm('컴포즈커피'):[...brands.keys()][0];
let info={},items=[],skipped=0,limit=10,visible=30,demo=true,version=0;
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
 if(demo&&items[i].name==='간편 결제대행')box.append(node('p','샘플의 실제 가맹점은 '+brands.get(target).name+'예요. 직접 연결해 보세요.','red'));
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
   $('hint').textContent=count+'건 변경 · 전체 결제액 유지 · 겹치는 금액 '+(delta>0?'+':'')+won(delta);
 }
 function options(){
   list.replaceChildren();
   const add=(k,t)=>{const b=node('button',t,'option');b.onclick=()=>choose(k);list.append(b)};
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
 $('quick').hidden=!demo;
 if(el.hidden)return;
 for(const [label,x] of [['확인 전',prev],['확인 후',s]]){
  const col=node('div','');col.append(node('small',label),node('strong',x.ratio+'%'),node('small',won(x.hit)));el.append(col)
 }
 const diff=s.hit-prev.hit;
 el.append(node('p','총 '+won(s.total)+' 그대로 · '+threshold()+' 일치액'),node('b',(diff>0?'+':'')+won(diff)));
 const undo=node('button','처음 연결로 되돌리기','line');undo.onclick=()=>{items=baseline.map(x=>({...x}));render()};el.append(undo);
}
$('quick').onclick=()=>{
 version++;load(sample,true);
 applyMatch(items,items.findIndex(x=>x.name==='간편 결제대행'),target,false);render();
 $('compare').prepend(node('p','간편 결제대행 → '+brands.get(target).name));
 $('compare').scrollIntoView({block:'center'});
};
$('topAll').onclick=()=>{limit=Infinity;render()};
function needsReview(){
 return !demo && items.length>0 && (info.review.length>0 || info.cancelled>0);
}
function locked(){return !items.length || (needsReview() && !$('ack').checked)}
function syncShare(){
 $('share').disabled=locked();
 $('share').textContent=locked()&&items.length?'원거래 확인 후 이미지 공유 가능':'결과 이미지 미리보기 ↓';
 $('risk').classList.toggle('checked',$('ack').checked);
}
$('ack').onchange=syncShare;
function showRisk(){
 const el=$('risk'), msg=$('riskText');
 el.hidden=!needsReview();msg.replaceChildren();
 if(!el.hidden){
   if(info.pairs.length){
     const [a,b]=info.pairs[0];
     msg.append(node('p','같은 상호·금액의 원승인과 취소 후보 '+info.pairs.length+'건 (CSV '+a+'행과 '+b+'행'+(info.pairs.length>1?' 등':'')+'). 원승인이 합계에 남아 있어요.'));
   }else if(info.cancelled)msg.append(node('p','취소·환불 등을 제외했지만 원승인이 남아 합계가 클 수 있어요.'));
   if(info.review.length)msg.append(node('p','취소·환불이 불분명한 '+info.review.length+'건을 포함했어요 (CSV '+info.review.slice(0,3).join(', ')+'행'+(info.review.length>3?' 등':'')+').'));
   msg.append(node('p','자동 상계하지 않아요. 금액이 다르면 CSV를 수정해 다시 여세요.'));
 }
 syncShare();
}
function render(){
 $('topAll').setAttribute('aria-pressed',limit===Infinity);
 const s=sumRows(items,brands,limit);
 compare(s);
 $('type').textContent=demo?'SAMPLE · 01':items.length?'PRIVATE':'EMPTY';
 $('kind').textContent=demo?'샘플 영수증':items.length?'내 영수증':'내역 없음';
 $('top3').setAttribute('aria-pressed',limit===3);$('top10').setAttribute('aria-pressed',limit===10);
 $('result').replaceChildren(node('b',won(s.hit)),node('i',s.ratio+'%'));
 $('fill').style.width=s.ratio+'%';
 $('detail').replaceChildren(node('p','총 '+won(s.total)+' 중 '+threshold()+' 브랜드 결제 '+s.count+'건'),node('p','미확인 '+won(s.unknown)+' · 기준 밖 '+won(s.total-s.hit-s.unknown)));
 $('n').textContent=items.length+'건'+(skipped?' · 제외 '+skipped+'건':'');
 const notes=$('notes');notes.replaceChildren();
 if(!demo&&items.length){
   notes.append(node('p','자동 연결 '+items.filter(x=>x.match&&x.method!=='직접 선택').length+'건 · 직접 연결 '+items.filter(x=>x.method==='직접 선택').length+'건 · 합계행 제외 '+info.totals+'건'));
   if(info.totals){const d=node('details','');d.append(node('summary','제외한 합계 행 보기'));for(const label of info.excluded)d.append(node('p',label));notes.append(d)}
   if(info.review.length)notes.append(node('p','취소·환불 완료를 확인할 수 없는 '+info.review.length+'건을 결제에 포함했어요. CSV의 '+info.review.slice(0,10).join(', ')+'행'+(info.review.length>10?' 등':'')+'을 확인하세요.','red'));
   if(info.cancelled)notes.append(node('p','취소·환불 등 '+info.cancelled+'건 제외. 원래 결제가 남아 합계가 실제보다 클 수 있어요. 원거래를 확인해 주세요.','red'));
 }
 const biggest=items.filter(x=>brands.get(x.match)?.refs.some(r=>r.rank<=limit)).sort((a,b)=>b.cost-a.cost)[0];
 const insight=$('insight');insight.hidden=!biggest||items.length<2;insight.replaceChildren();
 if(!insight.hidden){
   const alt=sumRows(items.filter(x=>x!==biggest),brands,limit);
   insight.append(node('strong','겹치는 지출 중 가장 큰 한 건을 빼면?'),
     node('p',biggest.name+' '+won(biggest.cost)+' 결제를 전체와 일치 금액 양쪽에서 빼면 겹치는 비율이 '+s.ratio+'%에서 '+alt.ratio+'%로 바뀝니다.'),
     node('p','가정한 결과이며 위 영수증에는 반영되지 않아요.'));
 }
 const idx=items.findIndex(x=>!x.match);$('review').hidden=idx<0;
 if(idx>=0){
   const j=demo?items.findIndex(x=>x.name==='간편 결제대행'&&!x.match):-1;
   $('review').textContent='미확인 '+items.filter(x=>!x.match).length+'건 · '+(j>=0?'브랜드 연결해 보기':'상호 확인하기')+' →';
   $('review').onclick=()=>watch(j>=0?j:idx);
 }
 $('rows').replaceChildren();showRisk();
 $('hint').textContent=items.length?'상호를 누르면 연결한 브랜드를 바꿀 수 있어요.':'내역을 지웠어요. 새 CSV를 열거나 샘플을 선택하세요.';
 items.slice(0,visible).forEach((x,i)=>{
   const b=brands.get(x.match),row=node('button','','entry'),name=node('span',x.name);
   const r=b?.refs[0];
   name.append(node('small',b?x.method+' · '+(b.labels.size>1?'통합 ':'')+b.name+' · '+r.cat.name+' '+r.rank+'위'+(r.rank>limit?' · 기준 밖':''):x.candidate?'확인 필요 · '+brands.get(x.candidate).name+' 추정':'미확인 · 직접 연결',b?'':'red'));
   row.append(name,node('b',won(x.cost)+'  ›'));row.onclick=()=>watch(i);$('rows').append(row);
 });
 $('more').hidden=visible>=items.length;
}
function load(text,isSample){
 let parsed=parseCSV(text);
 $('ack').checked=false;info=parsed;items=parsed.items;skipped=parsed.skipped;demo=isSample;limit=10;visible=30;
 items.forEach(x=>Object.assign(x,autoMatch(x.name)));
 baseline=items.map(x=>({...x}));$('error').hidden=true;render();
}
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const v=++version;
 try{
   if(f.size>2000000)throw Error('2MB 이하의 파일을 선택하세요.');
   const bytes=await f.arrayBuffer();if(v!==version)return;
   let s;
   try{s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{s=new TextDecoder('euc-kr',{fatal:true}).decode(bytes)}
   load(s,false);if(needsReview())$('risk').scrollIntoView({block:'start',behavior:'instant'});
 }catch(err){$('error').textContent=(err instanceof TypeError?'UTF-8 또는 CP949 CSV를 선택하세요.':err.message)+' 이전 결과를 유지합니다.';$('error').hidden=false}
};
$('open').onclick=()=>$('file').click();
$('reset').onclick=()=>{version++;load(sample,true)};
$('clear').onclick=()=>{version++;$('ack').checked=false;baseline=[];info={};items=[];skipped=0;demo=false;$('error').hidden=true;render()};
$('more').onclick=()=>{visible+=30;render()};
for(const l of [3,10])$('top'+l).onclick=()=>{limit=l;render()};
$('format').onclick=()=>{
 const b=pop('CSV 준비하기'),a=node('a','예제 CSV 받기','download');a.href='data:text/csv;charset=utf-8,%EF%BB%BF'+encodeURIComponent(sample);a.download='sample.csv';
 b.append(node('p','첫 50행에서 가맹점명과 이용금액 열을 찾고 합계·소계행을 제외합니다. 카드번호와 개인정보는 미리 지워 주세요. UTF-8 또는 CP949, 2MB·2,000건까지 열 수 있어요.'),
 node('p','원화 양수 결제를 더합니다. 환불·취소된 원거래와 중복 행은 미리 제거하세요. 날짜 필터 없이 전체 기간을 계산합니다.'),a);
};
$('help').onclick=()=>{
 const b=pop('숫자를 읽는 방법');
 for(const s of [
 'GenRank.com 한국 지수의 '+data.cats.length+'개 분야에서 선택한 범위의 브랜드와 겹치는 금액을 전체 양수 결제액으로 나눕니다. 같은 결제는 한 번만 셉니다.',
 '가맹점명에서 띄어쓰기·가운뎃점·영문 대소문자를 정리한 뒤 기본 상호, 등록 별칭을 연결합니다. 지점명 추정은 확인 후 반영합니다. 잘못 연결된 상호는 직접 변경하거나 해제하세요. 미확인은 순위 밖이라는 뜻이 아닙니다.',
 '메가엠지씨커피와 메가커피는 3위, Temu와 테무는 10위로 대조합니다. 두 표기의 원본 순위는 유지하고 같은 결제는 한 번만 더합니다.',
 '외식 프랜차이즈 분야는 이번 순위표에 없습니다. 음식 배달·밀키트 분야는 포함합니다. 미확인 결제도 전체 금액에는 들어갑니다.',
 '측정 주 '+data.week+' 시작 기준으로 과거 결제도 같은 순위와 비교합니다. AI가 구매에 영향을 주었는지는 알 수 없습니다. AI 추천 순위는 품질·판매 순위가 아닙니다.',
 '명세서는 브라우저 메모리에서만 처리합니다. 원문 링크를 누르면 GenRank.com이 열립니다. 공유 이미지에는 비율과 비교 기준만 담습니다.'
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
load(sample,true);
$('help').disabled=false;document.querySelector('main').removeAttribute('inert');
}
