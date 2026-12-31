'use strict';
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·]/g,'');
const names=['가맹점명','가맹점','이용가맹점','이용가맹점명','사용처','상호명','상호','merchant','거래처','거래내용','받는분','이용하신가맹점','가맹점(이용처)','적요','가맹점명(한글)','이용가맹점명(한글)','사용가맹점','이용하신곳','거래처명','거래적요'];
const amounts=['금액','이용금액','결제금액','사용금액','승인금액','amount','출금액','출금금액','찾으신금액','출금','거래금액','이용금액(krw)','이용금액(원)','승인금액(원)','출금액(원)','거래금액(원)','출금금액(원)'];
const headerKey=s=>norm(s).replace(/\(원\)$/,'');
function locateHeader(lines){
 for(let i=0;i<Math.min(50,lines.length);i++){
   for(const sep of [',','\t']){
     const cells=lines[i].split(sep).map(s=>headerKey(s.trim().replace(/^"|"$/g,'')));
     if(cells.some(s=>names.includes(s))&&cells.some(s=>amounts.includes(s)))return {i,sep};
   }
 }
 throw Error('첫 50행에서 가맹점명과 이용금액 열을 찾지 못했어요.');
}
// Compile column roles once per file. Free text never supplies a status flag.
function statementSchema(head){
 function required(keys){
   let found=head.flatMap((k,i)=>keys.includes(k)?[i]:[]);
   if(keys===names&&found.length>1)found=found.filter(i=>!['적요','거래내용'].includes(head[i]));
   if(found.length!==1)throw Error('가맹점명과 이용금액 열을 각각 하나씩 넣어 주세요.');
   return found[0];
 }
 const schema={name:required(names),amount:required(amounts),status:[],flags:[],kind:/메모|비고|적요|memo|note/.test(head[0])?[]:[0],signals:[],markers:[]};
 head.forEach((key,i)=>{
   if(key==='취소여부')schema.flags.push(i);
   else if(['상태','승인상태','거래상태','거래구분','구분','취소구분','승인구분'].includes(key))schema.status.push(i);
   else if(/취소|환불/.test(key))schema.markers.push(i);
   else if(/상태|구분|처리결과|승인결과|status/.test(key))schema.signals.push(i);
   if(key==='취소구분')schema.markers.push(i);
   if(['이용일','이용일자','거래일','거래일자','날짜','구분','거래구분','승인구분','내역구분','항목'].includes(key))schema.kind.push(i);
 });
 return schema;
}
const countPattern=/^총?(?:\d{1,3}(?:,\d{3})+|\d+)건$/;
function countOnly(text){
 return countPattern.test(norm(text).replace(/^\((.+)\)$|^\[(.+)\]$/,'$1$2'));
}
function summaryCell(value){
 // Strip optional counters independently of the full-cell label.
 const v=norm(value).replace(/^[*※#:：\-=\[【]+|[*※#:：\-=\]】]+$/g,'');
 if(v.startsWith('총')&&countOnly(v))return true;
 const base=v.replace(/\(원\)$/,'').replace(/:?[\[(]?총?(?:\d{1,3}(?:,\d{3})+|\d+)건[\])]?$/,'').replace(/\(원\)$/,'');
 if(/^(?:총?결제대금|총이용대금|결제금액총합|(?:0?[1-9]|1[0-2])월청구금액|당월결제금액|총승인금액|총(?:결제|이용|사용)금액)$/.test(base))return true;
 if(/^(?:(?:당월|총)?(?:청구금액|결제예정금액)|총(?:\d+|\d{1,3}(?:,\d{3})+)건합계)$/.test(base))return true;
 if(/^(?:당월|총)?(?:할부금|결제예정금액|이용대금(?:명세서)?|결제대금)(?:합계|소계|총계)(?:금액|액)?$/.test(base))return true;
 return /^(?:(?:총|전체|카드|월별|일별|이용|사용|청구|결제|승인|국내|해외|일시불|할부|금액|내역|건수|\d{1,2}월)*(?:합계|소계|총계|누계|합산|총액)|total|subtotal|grandtotal)(?:금액|액)?$/.test(base);
}
function summaryLabel(row,schema){
 const merchant=row[schema.name]||'';
 if(!merchant)return row.find(summaryCell)||'';
 if(summaryCell(merchant))return merchant;
 if(countOnly(merchant)){
   const i=schema.kind.find(j=>summaryCell(row[j]||''));
   if(i!==undefined)return row[i]+' · '+merchant;
 }
 return '';
}
function paymentState(row,schema){
 const value=i=>norm(row[i]||'').replace(/[（(](완료|승인|요청|실패|처리중|대기)[）)]$/,'$1');
 const flags=schema.flags.map(value);
 const states=[...schema.status.map(value),...flags];
 if(flags.some(s=>/^(?:true|y|yes|1|예|o)$/.test(s)))return 'cancelled';
 if(states.some(s=>/^(?:매출|승인|부분|거래|결제|전액)?(?:취소|환불|거절)(?:완료|승인)?$/.test(s)))return 'cancelled';
 // Only legacy, explicitly supported fields can exclude a positive purchase.
 const marked=s=>s&&!/^(?:0+|0+[-./]0+[-./]0+|false|no|n|x|아니오|아니요|없음|해당없음|정상|미취소|미환불|null|-+)$/.test(s);
 if([...states,...schema.signals.map(value)].some(s=>marked(s)&&/취소|환불|cancel|refund/.test(s)))return 'review';
 if([...flags,...schema.markers.map(value)].some(marked))return 'review';
 return 'payment';
}
const aliases={
 '올리브영':['oliveyoung','씨제이올리브영','cj올리브영'],'다이소':['daiso','아성다이소'],'이마트':['emart'],
 'Costco':['코스트코','코스트코코리아','costcowholesale','코스트코홀세일'],
 '이마트트레이더스':['트레이더스','트레이더스홀세일클럽','이마트트레이더스홀세일클럽','emarttraders','emart트레이더스'],
 '이마트 에브리데이':['이마트에브리데이','emarteveryday','emart에브리데이','이마트everyday'],
 '노브랜드':['nobrand'],'롯데마트':['lottemart'],'홈플러스':['homeplus'],'홈플러스 익스프레스':['homeplusexpress'],
 '교보문고':['kyobobook'],'파리바게뜨':['파리바게트','parisbaguette'],'할리스':['할리스커피','hollys','hollyscoffee'],
 '스타벅스':['스타벅스코리아','에스씨케이컴퍼니','스타벅스커피코리아','starbucks','starbuckskorea'],
 '투썸':['투썸플레이스','atwosomeplace','twosomeplace'],
 '컴포즈커피':['컴포즈','composecoffee'],'메가커피':['메가엠지씨커피','메가mgc커피','megacoffee','메가엠지씨'],
 '이디야':['이디야커피','ediyacoffee'],'더벤티':['theventi'],'빽다방':['paikscoffee'],
 'CU':['씨유','씨유편의점','cu편의점'],'GS25':['지에스25','지에스이십오','gs25편의점'],
 '세븐일레븐':['7-eleven','7eleven'],'이마트24':['emart24','이마트이십사'],
 '맘스터치':['momstouch'],'버거킹':['burgerking'],'교촌치킨':['교촌치킨주식회사'],
 'bhc':['비에이치씨','bhc치킨','비에이치씨치킨'],'BBQ':['비비큐치킨','비비큐','bbq치킨'],
 '무신사':['musinsa','무신사스토어'],'쿠팡':['coupang'],'네이버 쇼핑':['navershopping']
};
const stores=new Set(['이마트 에브리데이','이마트트레이더스','롯데마트','홈플러스','노브랜드','Costco','롯데슈퍼','영풍문고','홈플러스 익스프레스','교보문고 핫트랙스','이마트 자연주의','이마트 와우샵','스타벅스 리저브','하나로마트','GS 더 프레시','미니스톱','모닝글로리','한살림','초록마을','자연드림','씨스페이스','테라로사','이성당','삼송빵집','노티드','매머드커피','매머드익스프레스','왓슨스','롭스','시코르','스타벅스','투썸','컴포즈커피','메가커피','이디야','더벤티','빽다방','성심당','뚜레쥬르','CU','GS25','세븐일레븐','이마트24','올리브영','다이소','이마트','교보문고','파리바게뜨','할리스','이케아','유니클로','무인양품','아트박스','폴바셋','설빙','블루보틀','디저트39','하삼동커피'].map(norm));
const merchantKey=s=>norm(s).replace(/^(?:주식회사|\(주\)|유한회사|\(유\))|(?:주식회사|\(주\)|유한회사|\(유\))$/g,'');
// Preserve a brand boundary before normalising a possible Latin branch name.
function branchMatches(label,token,tail){
 if(!/^[가-힣a-z0-9]{1,20}(?:점|매장|점dt|dt점?)$/.test(tail))return false;
 if(/^(버거|피자|에브리데이|트레이더스|트레이더즈|에브리데|에브리데일리|트레이더|traders|everyday|몰|온라인몰|익스프레스|express)/.test(tail))return false;
 if(/이츠|배달|상품권|페이|결제|대행|기프트|온라인|쇼핑|플러스|가맹점|마트|주유소|미용|헤어|뷰티|네일|세탁|부동산|약국|의원|치과|학원|공인중개|hair|salon|beauty|clinic|pay|gift/.test(tail))return false;
 const raw=label.normalize('NFKC').toLowerCase().trim().replace(/^(?:주식회사|\(주\)|유한회사|\(유\))\s*/,'');
 const separated=raw.startsWith(token)&&/^[\s(·_./:-]/.test(raw.slice(token.length));
 // Do not read e.g. CUCKOO as a CU branch. Treat unclear compound names conservatively.
 if(/^[a-z]/.test(tail)&&!separated)return false;
 if((token==='cu'||token==='씨유')&&!separated&&/\s/.test(raw.slice(token.length)))return false;
 return true;
}
function matcher(brands){
 const lookup=new Map();
 for(const [key,b] of brands){
   for(const label of [b.name,...b.labels,...(aliases[b.name]||[])]){
     const token=norm(label);
     if(!lookup.has(token))lookup.set(token,new Set());
     lookup.get(token).add(key);
   }
 }
 return label=>{
   const name=merchantKey(label);
   if(brands.has(name))return {match:name,method:'상호'};
   const keys=new Set(lookup.get(name)||[]);
   const exact=keys.size>0;
   // A longer catalog prefix owns the suffix, even when that brand is not a store.
   // Never retry a shorter parent name after rejecting a more specific match.
   let longest=0;
   if(!exact)for(const token of lookup.keys())if(name.startsWith(token))longest=Math.max(longest,token.length);
   if(!exact)for(const [token,targets] of lookup){
     if(token.length!==longest||!name.startsWith(token))continue;
     const tail=name.slice(token.length).replace(/^[-_./:]/,'').replace(/^\((.+)\)$/,'$1');
     if(!branchMatches(label,token,tail))continue;
     for(const k of targets)if(stores.has(k))keys.add(k);
   }
   if(!exact&&keys.size===1)return {match:'',method:'확인 필요',candidate:[...keys][0]};
   return keys.size===1?{match:[...keys][0],method:'별칭'}:{match:'',method:''};
 };
}
// Keep legal form, punctuation and branch boundaries when grouping manual decisions.
const groupKey=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function applyMatch(rows,i,key,all){
 const selected=groupKey(rows[i].name);let count=0;
 for(const [j,row] of rows.entries()){
   if(j!==i&&(!all||groupKey(row.name)!==selected))continue;
   row.match=key;delete row.candidate;row.method=key?'직접 선택':'';count++;
 }
 return count;
}
function parseCSV(raw){
 const lines=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
 const {i:start,sep}=locateHeader(lines);
 const text=lines.slice(start).join('\n');
 const rows=[];let row=[],v='',quoted=false,closed=false;
 for(let i=0;i<=text.length;i++){
   const c=text[i]??'\n';
   if(quoted){
     if(c!=='"')v+=c;
     else if(text[i+1]==='"'){v+='"';i++}
     else{quoted=false;closed=true}
   }else if(c===sep||c==='\n'){
     row.push(v.trim());v='';closed=false;
     if(row.length>100)throw Error('열이 너무 많습니다.');
     if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
   }else if(c==='"'&&!v&&!closed)quoted=true;
   else if(closed||c==='"')throw Error('CSV 따옴표 형식을 확인해 주세요.');
   else v+=c;
 }
 if(quoted||!rows.length||rows.length>2101)throw Error('빈 파일, 닫히지 않은 따옴표 또는 2,000건 초과입니다.');
 const head=rows.shift().map(headerKey);
 const schema=statementSchema(head),{name,amount}=schema;
 const seen=new Set(),duplicates=[],installments=[];
 const bank=['출금액','출금금액','찾으신금액','출금'].includes(head[amount]);
 const credit=head.findIndex(x=>['입금금액','입금액','입금','맡기신금액'].includes(x));
 const plan=head.findIndex(x=>/할부|결제방법|이용구분/.test(x));
 const items=[],excluded=[],review=[];let skipped=0,totals=0,cancelled=0;
 // Collect potential counterparts in either order. Never deduct a pair.
 const positives=new Map(), reversals=[];
 rows.forEach((r,i)=>{
   const label=summaryLabel(r,schema);
   if(label){totals++;excluded.push((i+2+start)+'행 · '+label.slice(0,60));return}
   if(r.length===head.length&&r.every((x,j)=>headerKey(x)===head[j]))return;
   if(items.length+skipped>=2000)throw Error('2,000건을 초과했습니다.');
   if(bank&&r.length===head.length&&credit>=0&&/^[0-9,]+$/.test(r[credit])&&Number(r[credit].replaceAll(',',''))>0&&['','0','-'].includes(r[amount])){skipped++;return}
   if(r.length!==head.length||!r[name]||r[name].length>100)throw Error((i+2+start)+'행의 열 수 또는 가맹점명을 확인하세요.');
   let a=r[amount].replace(/^₩|원$/g,'').trim();
   if(!/^-?(?:\d+|\d{1,3}(,\d{3})+)$/.test(a))throw Error((i+2+start)+'행은 원화 정수로 입력하세요. 쉼표 포함 금액은 따옴표로 묶어 주세요.');
   let cost=Number(a.replaceAll(',',''));
   if(!Number.isSafeInteger(cost)||Math.abs(cost)>1e9)throw Error((i+2+start)+'행의 금액이 너무 큽니다. 건당 최대 1,000,000,000원입니다.');
   const state=paymentState(r,schema);
   const cancel=cost<0||state==='cancelled';
   if(state==='review'&&cost>0)review.push(i+2+start);
   const key=norm(r[name])+'|'+Math.abs(cost), line=i+2+start;
   if(cancel)reversals.push({key,line});
   else if(cost>0&&!positives.has(key))positives.set(key,line);
   if(cost<=0||cancel){skipped++;if(cancel)cancelled++;return}
   const fingerprint=JSON.stringify(r);
   if(seen.has(fingerprint))duplicates.push(line);
   seen.add(fingerprint);
   if(plan>=0&&/할부|[1-9]/.test(r[plan])&&!/일시불|^0+개월$/.test(r[plan]))installments.push(line);
   items.push({name:r[name],cost});
 });
 if(!items.length)throw Error('계산할 양수 결제 건이 없습니다.');
 const pairs=reversals.filter(x=>positives.has(x.key)).map(x=>[positives.get(x.key),x.line]);
 return {items,excluded,duplicates,installments,review,pairs,skipped,totals,cancelled,prelude:start};
}
function catalog(data){
 const byName=new Map();
 for(const cat of data.cats)for(const b of cat.brands){
   const name=data.merges&&Object.hasOwn(data.merges,b.name)?data.merges[b.name]:b.name;
   const key=norm(name);
   if(!byName.has(key))byName.set(key,{name,labels:new Set(),refs:[]});
   const item=byName.get(key);
   item.labels.add(b.name);
   item.refs.push({cat,rank:b.rank,slug:b.slug,id:b.id,sourceName:b.name});
 }
 for(const item of byName.values())item.refs.sort((a,b)=>a.rank-b.rank);
 return byName;
}
function sumRows(items,brands,limit=10){
 let total=0,hit=0,unknown=0,count=0;
 for(const i of items){
   total+=i.cost;
   const brand=brands.get(i.match);
   if(!brand)unknown+=i.cost;
   else if(brand.refs.some(r=>r.rank<=limit)){hit+=i.cost;count++}
 }
 return {total,hit,unknown,count,ratio:total?Math.round(hit/total*1000)/10:0};
}
if(typeof module!=='undefined')module.exports={matcher,applyMatch,norm,parseCSV,catalog,sumRows};

// Each matched payment goes to one brand, even if listed in several categories.
function traceReceipt(rows,db,limit){
 const groups=new Map();
 let pending=-1;
 rows.forEach((row,i)=>{
   const b=db.get(row.match);
   if(!b){
     if(pending<0||rows[pending].cost<row.cost)pending=i;
     return;
   }
   if(b.refs[0].rank>limit)return;
   if(!groups.has(row.match))groups.set(row.match,{brand:b,total:0,indices:[]});
   const group=groups.get(row.match);
   group.total+=row.cost;group.indices.push(i);
 });
 const list=[...groups.values()].sort((a,b)=>b.total-a.total);
 const repeat=list.filter(g=>g.indices.length>1).reduce((sum,g)=>sum+g.total,0);
 const hit=list.reduce((sum,g)=>sum+g.total,0);
 return {list,repeat,one:hit-repeat,pending};
}
// Only public catalog data and aggregate percentages may cross sessions.
const cutoffs=[3,10,Infinity];
function comparisonBase(rows,db,week,day){
 if(!rows.length)throw Error('empty receipt');
 // Hold the matching rule constant across periods. Manual edits stay in the main receipt.
 const match=matcher(db);
 const auto=rows.map(x=>({cost:x.cost,...match(x.name)}));
 const rates=cutoffs.map(l=>sumRows(auto,db,l).ratio);
 const index=[...db].map(([key,b])=>[key,b.name,[...b.labels],b.refs[0].rank]);
 return {week,day,index,rates};
}
function restoreBase(value){
 if(!value||!Array.isArray(value.index)||!value.index.length||value.index.length>600||
   !value.index.every(r=>Array.isArray(r)&&r.length===4&&typeof r[0]==='string'&&typeof r[1]==='string'&&
     Array.isArray(r[2])&&r[2].every(x=>typeof x==='string')&&Number.isInteger(r[3])&&r[3]>0&&r[3]<=50)||
   ![value.week,value.day].every(x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x))||
   !Array.isArray(value.rates)||value.rates.length!==3||!value.rates.every(x=>Number.isFinite(x)&&x>=0&&x<=100))return null;
 return value;
}
function periodChange(previous,rows,db,limit){
 const old=new Map(previous.index.map(([k,name,labels,rank])=>[k,{name,labels,refs:[{rank}]}]));
 function score(table){
   const match=matcher(table);
   return sumRows(rows.map(x=>({cost:x.cost,...match(x.name)})),table,limit).ratio;
 }
 const a=previous.rates[cutoffs.indexOf(limit)],b=score(old),c=score(db);
 const diff=(x,y)=>Math.round((x-y)*10)/10;
 return {a,b,c,spending:diff(b,a),ranking:diff(c,b),net:diff(c,a)};
}
if(typeof module!=='undefined')Object.assign(module.exports,{traceReceipt,comparisonBase,restoreBase,periodChange});

// Across all categories, count a payment once at its brand's best rank.
function overlapCurve(rows,db){
 const amounts=Array(51).fill(0),added=Array.from({length:51},()=>new Set());
 let total=0,half=0;
 for(const x of rows){
   total+=x.cost;
   const b=db.get(x.match);
   if(!b)continue;
   const k=b.refs[0].rank;
   amounts[k]+=x.cost;added[k].add(b.name);
 }
 for(let k=1;k<=50;k++){
   amounts[k]+=amounts[k-1];
   if(total&&!half&&amounts[k]*2>=total)half=k;
 }
 return {amounts,added,total,half};
}
if(typeof module!=='undefined')module.exports.overlapCurve=overlapCurve;

// The question archive and the live category table have independent dates.
// Join by entity ID, union positive mentions, and count a charge once per service.
function mentionStudy(rows, db, archive) {
 const panel=new Set(archive.models||[]), index=new Map();
 for(const q of archive.records||[]){
   for(const [id,sources] of q.hits){
     if(!index.has(id))index.set(id,[]);
     index.get(id).push({question:{slug:q.slug,text:q.text},sources,ok:q.ok});
   }
 }
 const costByModel=new Map([...panel].map(name=>[name,0]));
 const groups=new Map();
 let covered=0,total=0,common=0;
 for(const [i,row] of rows.entries()){
   total+=row.cost;
   const b=db.get(row.match);if(!b)continue;
   if(!groups.has(row.match)){
     const merged=new Map();
     for(const r of b.refs)for(const q of index.get(r.id)||[]){
       const prior=merged.get(q.question.slug);
       merged.set(q.question.slug,{...q,sources:[...new Set([...(prior?.sources||[]),...q.sources])]});
     }
     const evidence=[...merged.values()];
     groups.set(row.match,{name:b.name,cost:0,indices:[],evidence,sources:new Set(evidence.flatMap(q=>q.sources))});
   }
   const g=groups.get(row.match);
   if(!g.sources.size)continue;
   g.indices.push(i);g.cost+=row.cost;covered+=row.cost;
   if(g.sources.size===panel.size)common+=row.cost;
   for(const name of g.sources)costByModel.set(name,costByModel.get(name)+row.cost);
 }
 const models=[...costByModel].map(([name,cost])=>({name,cost})).sort((a,b)=>b.cost-a.cost);
 return {models,covered,total,common,groups:[...groups.values()].filter(g=>g.cost).sort((a,b)=>b.cost-a.cost)};
}
function compareServices(study,first,second){
 const categories={both:[],first:[],second:[],neither:[]};
 for(const g of study.groups){
   const a=g.sources.has(first),b=g.sources.has(second);
   categories[a&&b?'both':a?'first':b?'second':'neither'].push(g);
 }
 const sum=list=>list.reduce((n,g)=>n+g.cost,0);
 return {...categories,delta:sum(categories.first)-sum(categories.second)};
}
// Generic, all-day calendar entry. No receipt data or tracking parameters.
function reminder(date,uid,stamp,monthly=false){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^[-a-z0-9]+$/i.test(uid))throw Error('date');
 const d=new Date(date);
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)throw Error('date');
 const fmt=x=>x.toISOString().slice(0,10).replaceAll('-','');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//AI Receipt//KR//KO','BEGIN:VEVENT',
  'UID:'+uid+'@ai-receipt-kr.daintycurlew64.chatgpt.site',
  'DTSTAMP:'+stamp.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
  ...(monthly?['DTSTART:'+fmt(d).slice(0,6)+'01T000000Z','DURATION:PT15M','RRULE:FREQ=MONTHLY;BYMONTHDAY=1']:['DTSTART;VALUE=DATE:'+fmt(d),'DTEND;VALUE=DATE:'+fmt(new Date(+d+86400000))]),
  'SUMMARY:AI 영수증 비교하기','URL:https://ai-receipt-kr.daintycurlew64.chatgpt.site/',
  'DESCRIPTION:새 명세서와 지난번 기준을 비교하세요.','BEGIN:VALARM','ACTION:DISPLAY',monthly?'TRIGGER:PT0S':'TRIGGER;VALUE=DATE-TIME:'+fmt(d)+'T000000Z','DESCRIPTION:AI 영수증 비교하기','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
if(typeof module!=='undefined')Object.assign(module.exports,{mentionStudy,compareServices,reminder});

// Compare like-for-like questions. An unavailable model is never counted as a negative.
function contrasts(study){
 const findings=[];
 for(const g of study.groups){
  const names=study.models.map(m=>m.name);
  let best=null;
  for(const [i,a] of names.entries())for(const b of names.slice(i+1)){
   const shared=g.evidence.filter(q=>q.ok.includes(a)&&q.ok.includes(b));
   if(!shared.length)continue;
   const count=n=>shared.filter(q=>q.sources.includes(n)).length;
   const x=count(a),y=count(b),gap=Math.abs(x-y);
   if(!best||gap>best.gap||gap===best.gap&&shared.length>best.shared.length)
    best={a:x>=y?a:b,b:x>=y?b:a,x:Math.max(x,y),y:Math.min(x,y),shared,gap};
  }
  if(best)findings.push({...best,g,portion:Math.round(1000*g.cost/study.total)/10});
 }
 return findings.sort((a,b)=>Number(!!b.gap)-Number(!!a.gap)||b.g.cost-a.g.cost||b.gap-a.gap);
}
const choices=['유지','줄이기','대체하기','관찰하기'];
function makeGoal(day,kind,amount,target){
 if(!choices.includes(kind)||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(target)||target<0||target>amount||
  (['줄이기','대체하기'].includes(kind)&&target>=amount)||!/^\d{4}-\d\d-\d\d$/.test(day))throw Error('이번 총액보다 작은 목표 금액을 입력하세요. 0원도 가능해요.');
 return {day,kind,amount,target,done:null};
}
function checkGoal(goal,total,day){
 const change=total-goal.amount;
 return {due:day.slice(0,7)>goal.day.slice(0,7),change,rate:Math.round(change*1000/goal.amount)/10,remaining:total-goal.target};
}
if(typeof module!=='undefined')Object.assign(module.exports,{contrasts,makeGoal,checkGoal});

// Brand-conditioned, amount-weighted non-mention index. All models use exactly
// the same denominator. Unknown payments and unanswered cells are not zeros.
const point=n=>Math.round(Math.max(0,Math.min(100,n))*10)/10;
function spendingMap(study){
 const names=study.models.map(m=>m.name);
 if(names.length<2)return null;
 const rows=[],questions=new Set();
 for(const g of study.groups){
  const common=g.evidence.filter(q=>names.every(n=>q.ok.includes(n)));
  if(!common.length)continue;
  common.forEach(q=>questions.add(q.question.slug));
  const counts=names.map(n=>common.filter(q=>q.sources.includes(n)).length);
  const rates=counts.map(x=>x/common.length);
  rows.push({weight:0,effect:null,cat:null,g,common,counts,rates,miss:100*(1-rates.reduce((a,b)=>a+b,0)/names.length)});
 }
 const amount=rows.reduce((t,r)=>t+r.g.cost,0);
 if(!amount)return null;
 for(const r of rows)r.weight=r.g.cost/amount;
 const models=names.map((name,i)=>{
  const match=rows.reduce((t,r)=>t+r.weight*r.rates[i],0);
  const cost=rows.reduce((t,r)=>t+(r.counts[i]?r.g.cost:0),0);
  return {name,score:point(100*(1-match)),cost,ratio:point(100*cost/amount)};
 });
 const raw=rows.reduce((t,r)=>t+r.weight*r.miss,0);
 for(const r of rows){
  // Signed change in the full score compared with the basket minus this brand.
  const delta=rows.length===1?0:raw-(raw-r.weight*r.miss)/(1-r.weight);
  r.effect=rows.length===1?null:Math.sign(delta)*Math.round(10*Math.abs(delta))/10;
 }
 return {amount,total:study.total,questions:questions.size,score:point(raw),models,rows};
}
// Only the opt-in field may contain the public brand and its aggregate amount.
function cardData(map,top,week,show=false){
 const finding=top?{a:top.a,b:top.b,x:top.x,y:top.y,n:top.shared.length}:null;
 return {week,score:map.score,questions:map.questions,models:map.models.map(({name,score})=>({name,score})),
  finding,detail:show&&top?{brand:top.g.name,cost:top.g.cost}:null};
}
async function shareImage(api,file){
 const payload={files:[file],title:'AI 영수증 · 소비 판독기'};
 try{
  if(!api.share||!api.canShare?.({files:[file]}))return 'unsupported';
  await api.share(payload);return 'sent';
 }catch(e){return e.name==='AbortError'?'cancelled':'failed'}
}
if(typeof module!=='undefined')Object.assign(module.exports,{spendingMap,cardData,shareImage});

function checkManualAmount(value,row){
 if(Number(value.replaceAll(',',''))>1e9)throw Error(row+'행의 금액이 너무 큽니다. 건당 최대 1,000,000,000원입니다.');
}
// Hold the observed question sets fixed. Reweight after omitting one payment.
function pivotal(map,items){
 let best=null;
 const raw=map.rows.reduce((s,r)=>s+r.miss*r.weight,0);
 for(const r of map.rows)for(const i of r.g.indices){
  const cost=items[i].cost;
  if(cost>=map.amount)continue;
  const delta=(r.miss-raw)*cost/(map.amount-cost);
  if(!best||Math.abs(delta)>Math.abs(best.delta))best={i,cost,delta,r};
 }
 return best;
}
