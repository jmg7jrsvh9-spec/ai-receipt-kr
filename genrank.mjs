// Server only. The browser GETs /api/genrank without any card or user data.
export const categories = [
  'services-retail-convenience','services-food','software-ecommerce-shopping',
  'products-fashion-casual','products-beauty-makeup','products-beauty-derma',
  'services-retail-drugstores','services-retail-supermarkets','services-retail-variety',
  'products-home','places-cafes','products-food-instant'
];

export async function fetchGenRank(key, env, fetch = globalThis.fetch, week = '') {
  if (!categories.includes(key) || !env.GENRANK_API_KEY) throw Error('configuration');
  const url = 'https://www.genrank.com/api/v2/categories/' + key + '/rankings?language=ko&limit=50'+(week?'&week='+encodeURIComponent(week):'');
  const response = await fetch(url, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: {Authorization: 'Bearer ' + env.GENRANK_API_KEY, Accept: 'application/json'}
  });
  if (!response.ok) throw Error('upstream');
  const {meta, category, week_start, total, rankings} = await response.json();
  const safe = s => typeof s === 'string' && s.trim() && s.length <= 250 &&
    !/grk[_]|bearer\s/i.test(s) && !s.includes(env.GENRANK_API_KEY);
  if ((week && week_start!==week) || typeof week_start!=='string' || meta?.is_demo || (meta?.language && meta.language !== 'ko') ||
      category?.key !== key || !safe(category.name_ko) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(week_start) || new Date(week_start).getUTCDay() !== 0 ||
      !Number.isInteger(total) || total < 1 || !Array.isArray(rankings) ||
      rankings.length !== Math.min(50,total)) throw Error('invalid edition');
  const ids = new Set();
  const brands = rankings.map(({id,slug,name,rank}, i) => {
    if (![id,slug,name].every(safe) || ids.has(id) || rank !== i+1) throw Error('invalid row');
    ids.add(id);
    return {id,slug,name,rank};
  });
  return {week:week_start, key, name:category.name_ko, total, brands};
}

function reply(body,status=200) {
  return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}

// Verify a completed Korean national edition before promoting any new table.
async function completedWeek(env,request) {
  const res=await request('https://www.genrank.com/api/v2/runs?language=ko&scope=national&weeks=4',{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(4500),
    headers:{Authorization:'Bearer '+env.GENRANK_API_KEY,Accept:'application/json'}
  });
  if(!res.ok) throw Error('runs');
  const {meta,runs}=await res.json();
  if(meta?.is_demo || !Array.isArray(runs))throw Error('runs');
  const week=runs.filter(r=>r.language==='ko'&&r.scope==='national'&&r.status==='completed'&&
    Number.isInteger(r.questions_total)&&r.questions_total>0&&r.questions_completed===r.questions_total&&
    typeof r.week_start==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.week_start)&&new Date(r.week_start).getUTCDay()===0)
    .map(r=>r.week_start).sort().at(-1);
  if(!week)throw Error('no completed edition');
  return week;
}

// An explicit diagnostic is separate from ordinary receipt loads. Never attach
// a key to the unauthenticated check or read/forward its response body.
export async function status(env,request=fetch,now=Date.now()){
  if(env.GENRANK_API_KEY?.trim()){
    const response=await rankings(env,request,now);
    if(!response.ok)return response;
    const {week,cats,fetchedAt,source}=await response.json();
    return reply({source,week,fetchedAt,categories:cats.length,rows:cats.reduce((n,c)=>n+c.brands.length,0)});
  }
  const name='genrank/connection-v1.json';
  try{
    const entry=await env.BUCKET.get(name);
    if(entry){
      const record=await entry.json();
      if(record.until>now)return reply(record.report);
    }
    const report={source:'not_configured',authenticated:false,checkedAt:new Date(now).toISOString()};
    const token=await env.BUCKET.put(name,JSON.stringify({until:now+30000,report}),
      {onlyIf:entry?{etagMatches:entry.etag}:{etagDoesNotMatch:'*'}});
    if(!token)return reply({source:'checking'},202);
    const res=await request('https://www.genrank.com/api/v2/categories/places-cafes/rankings?language=ko&limit=1',
      {method:'GET',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
    report.upstreamHTTP=res.status;
    await res.body?.cancel();
    await env.BUCKET.put(name,JSON.stringify({until:now+86400000,report}),{onlyIf:{etagMatches:token.etag}});
    return reply(report);
  }catch{return reply({source:'not_configured',authenticated:false,error:'diagnostic_unavailable'},503)}
}

// A conditional R2 write limits concurrent refreshes across Worker instances.
// Save validated parts for a retry, never serve an incomplete or mixed edition.
export async function rankings(env, request=fetch, now=Date.now()) {
  if (!env.GENRANK_API_KEY?.trim()) return reply({error:'not_configured'},503);
  const bucket = env.BUCKET;
  const path = 'genrank/ko-v2.json';
  let previous={};
  const fail=(error,code)=>previous.ready?reply({...previous.ready,source:'stale',reason:error}):reply({error},code);
  try {
    const entry = await bucket.get(path);
    previous = entry ? await entry.json() : {};
    if (previous.ready && previous.until > now) return reply({...previous.ready,source:'cache'});
    if (previous.retry > now) return fail('retry_later',503);
    const parts = previous.expires > now ? previous.parts || {} : {};
    const state = {ready:previous.ready,parts,retry:now+90000,expires:now+1800000};
    const lock = await bucket.put(path, JSON.stringify(state),{
      onlyIf:entry ? {etagMatches:entry.etag} : {etagDoesNotMatch:'*'}
    });
    if (!lock) return fail('refreshing',503);
    const save = value => bucket.put(path,JSON.stringify(value),{onlyIf:{etagMatches:lock.etag}});
    const weekRequested=previous.expires>now && previous.weekRequested || await completedWeek(env,request);
    if(previous.ready?.week===weekRequested){
      await save({ready:previous.ready,until:now+21600000});
      return reply({...previous.ready,source:'cache'});
    }
    state.weekRequested=weekRequested;
    const missing = categories.filter(k=>!parts[k]);
    for(let i=0;i<missing.length;i+=4){
      const batch = await Promise.allSettled(missing.slice(i,i+4).map(k=>fetchGenRank(k,env,request,weekRequested)));
      for(const r of batch) if(r.status==='fulfilled') parts[r.value.key]=r.value;
      if(batch.some(r=>r.status==='rejected')){
        await save(state);
        return fail('upstream_unavailable',502);
      }
    }
    const cats=categories.map(k=>parts[k]);
    const week=cats[0].week;
    if(week!==weekRequested||!cats.every(c=>c.week===week)){
      await save({ready:previous.ready,retry:state.retry});
      return fail('edition_mismatch',502);
    }
    const ready={week,cats,fetchedAt:new Date(now).toISOString(),edition:'completed'};
    if(!await save({ready,until:now+21600000})) throw Error('cache');
    return reply({...ready,source:'api'});
  }catch{return fail('service_unavailable',503)}
}

// Fetch only fixed Korean national categories. No receipt values cross this boundary.
export async function questionAPI(path,env,request){
 const res=await request('https://www.genrank.com/api/v2/'+path,{
  method:'GET',redirect:'error',signal:AbortSignal.timeout(13000),
  headers:{Authorization:'Bearer '+env.GENRANK_API_KEY,Accept:'application/json'}
 });
 if(!res.ok){
  const e=Object.assign(Error('api'),{code:res.status,delay:Math.max(65,Number(res.headers.get('retry-after'))||0)});
  throw e;
 }
 const data=await res.json();
 if(data.meta?.is_demo||data.meta?.language&&data.meta.language!=='ko')throw Error('invalid');
 return data;
}
function clean(s,env){
 if(typeof s!=='string'||!s.trim()||s.length>600||/grk[_]|bearer\s/i.test(s)||s.includes(env.GENRANK_API_KEY))throw Error('invalid');
 return s;
}
export function reduceAnswers(data,slugs,week,env){
 const seen=new Set(),records=[];
 if(!Array.isArray(data.results)||!Array.isArray(data.missing))throw Error('schema');
 for(const r of data.results){
  const slug=r.question.slug;
  if(!slugs.includes(slug)||seen.has(slug)||r.question.region_id)throw Error('question');
  seen.add(slug);
  if(!r.week_start||r.week_start<week)continue;
  if(r.week_start!==week)throw Error('edition');
  const models=new Map(r.models.map(m=>[m.model_id,clean(m.name,env)]));
  const entities=new Map(),ok=new Set();
  for(const a of r.responses){
   if(a.status!=='ok')continue;
   if(a.week_start&&a.week_start!==week)throw Error('edition');
   const model=models.get(a.model_id);
   if(!model||!Array.isArray(a.entities))throw Error('panel');
   ok.add(model);
   for(const ent of a.entities){
    const id=clean(ent.id,env);
    if(!entities.has(id))entities.set(id,new Set());
    entities.get(id).add(model);
   }
  }
  if(ok.size)records.push({slug,text:clean(r.question.text,env),ok:[...ok],hits:[...entities].map(([id,names])=>[id,[...names]])});
 }
 for(const s of slugs)if(!seen.has(s)&&!data.missing.includes(s))throw Error('incomplete');
 return records;
}
// Page through every category. Resume in R2 after a throttle or a bounded batch.
// Publish only a finished edition, never mix weeks or cache raw model text.
export async function questionFeed(env,request=fetch,now=Date.now(),summary=false){
 const key='genrank/questions-v3.json',db=env.BUCKET;
 let prior={},state={},token;
 function respond(ready,source,extra={}){
  if(!ready)return reply({source,...extra},202);
  const {records,...meta}=ready;
  return reply({...meta,source,...extra,...(summary?{}:{records})});
 }
 const pending=(reason,delay=6)=>respond(prior.ready,prior.ready?'stale':'pending',{
  reason,retryAfter:Math.max(1,Math.ceil(delay)),completed:state.done||0,listed:state.slugs?.length||0,fields:state.field||0
 });
 const save=v=>db.put(key,JSON.stringify(v),{onlyIf:{etagMatches:token.etag}});
 try{
  const entry=await db.get(key);
  prior=entry?await entry.json():{};
  state=prior.work||{};
  if(!env.GENRANK_API_KEY?.trim())return pending('configuration',3600);
  const ranking=await rankings(env,request,now);
  if(!ranking.ok)return pending('ranking',90);
  const table=await ranking.json(),week=table.week;
  if(table.source==='stale')return pending('ranking',90);
  if(prior.ready?.week===week&&prior.until>now)return respond(prior.ready,'cache');
  if(prior.retry>now)return pending(prior.reason||'refreshing',(prior.retry-now)/1000);
  if(state.week!==week)state={week,slugs:[],field:0,offset:0,done:0,records:[]};
  token=await db.put(key,JSON.stringify({ready:prior.ready,work:state,retry:now+90000}),{onlyIf:entry?{etagMatches:entry.etag}:{etagDoesNotMatch:'*'}});
  if(!token)return pending('refreshing',10);
  let budget=24;
  const start=Date.now();
  while(budget>0&&Date.now()-start<16500){
   if(state.field<categories.length){
    const name=categories[state.field];
    const page=await questionAPI('categories/'+name+'/questions?language=ko&limit=200&offset='+state.offset,env,request);
    if(page.category?.key!==name||!Number.isInteger(page.total)||!Array.isArray(page.questions)||(!page.questions.length&&state.offset<page.total))throw Error('page');
    const unique=new Set(state.slugs);
    for(const q of page.questions){
     if(q.status==='retired'||q.region_id)continue;
     const slug=clean(q.slug,env);
     if(slug.includes(','))throw Error('invalid');
     unique.add(slug);
    }
    state.slugs=[...unique];state.offset+=page.questions.length;
    if(state.offset>=page.total){state.field++;state.offset=0}
    budget--;continue;
   }
   const slugs=state.slugs.slice(state.done,state.done+25);
   if(!slugs.length)break;
   const bulk=await questionAPI('questions/results?language=ko&slugs='+slugs.map(encodeURIComponent).join(','),env,request);
   const rows=reduceAnswers(bulk,slugs,week,env);
   state.records.push(...rows);state.done+=slugs.length;budget--;
  }
  if(state.field<categories.length||state.done<state.slugs.length){
   const delay=budget===0?65:3;
   await save({ready:prior.ready,work:state,retry:now+delay*1000,reason:'collecting'});
   return pending('collecting',delay);
  }
  const records=state.records,models=[...new Set(records.flatMap(q=>q.ok))],links=records.reduce((n,q)=>n+q.hits.length,0);
  if(!links||models.length<2)throw Error('empty');
  const ready={week,records,models,links,listed:state.slugs.length,used:records.length,fields:state.field,fetchedAt:new Date(now).toISOString()};
  if(!await save({ready,until:now+86400000}))return pending('refreshing');
  return respond(ready,'api');
 }catch(e){
  const delay=e.delay||90,reason=e.code?'http_'+e.code:['schema','edition','panel','invalid','question','page','empty','incomplete'].includes(e.message)?e.message:'unavailable';
  if(token)await save({ready:prior.ready,work:reason==='empty'?null:state,retry:now+delay*1000,reason}).catch(()=>{});
  return pending(reason,delay);
 }
}

export default {
  async fetch(req,env){
    const u=new URL(req.url);
    if(['/api/genrank/questions','/api/genrank/questions/status'].includes(u.pathname)){
      if(req.method!=='GET'||u.search)return reply({error:'invalid_request'},400);
      return questionFeed(env,fetch,Date.now(),u.pathname.endsWith('/status'));
    }
    if(u.pathname==='/api/genrank'||u.pathname==='/api/genrank/status'){
      if(req.method!=='GET') return reply({error:'get_only'},405);
      if(u.search) return reply({error:'no_parameters'},400);
      return u.pathname.endsWith('/status')?status(env):rankings(env);
    }
    return env.ASSETS.fetch(req);
  }
};
