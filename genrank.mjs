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
    !/grk_|bearer\s/i.test(s) && !s.includes(env.GENRANK_API_KEY);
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
  try {
    const entry = await bucket.get(path);
    const previous = entry ? await entry.json() : {};
    if (previous.ready && previous.until > now) return reply({...previous.ready,source:'cache'});
    if (previous.retry > now) return reply({error:'retry_later'},503);
    const parts = previous.expires > now ? previous.parts || {} : {};
    const state = {parts,retry:now+90000,expires:now+1800000};
    const lock = await bucket.put(path, JSON.stringify(state),{
      onlyIf:entry ? {etagMatches:entry.etag} : {etagDoesNotMatch:'*'}
    });
    if (!lock) return reply({error:'refreshing'},503);
    const save = value => bucket.put(path,JSON.stringify(value),{onlyIf:{etagMatches:lock.etag}});
    const weekRequested=previous.expires>now && previous.weekRequested || await completedWeek(env,request);
    state.weekRequested=weekRequested;
    const missing = categories.filter(k=>!parts[k]);
    for(let i=0;i<missing.length;i+=4){
      const batch = await Promise.allSettled(missing.slice(i,i+4).map(k=>fetchGenRank(k,env,request,weekRequested)));
      for(const r of batch) if(r.status==='fulfilled') parts[r.value.key]=r.value;
      if(batch.some(r=>r.status==='rejected')){
        await save(state);
        return reply({error:'upstream_unavailable'},502);
      }
    }
    const cats=categories.map(k=>parts[k]);
    const week=cats[0].week;
    if(week!==weekRequested||!cats.every(c=>c.week===week)){
      await save({retry:state.retry});
      return reply({error:'edition_mismatch'},502);
    }
    const ready={week,cats,fetchedAt:new Date(now).toISOString(),edition:'completed'};
    if(!await save({ready,until:now+21600000})) throw Error('cache');
    return reply({...ready,source:'api'});
  }catch{return reply({error:'service_unavailable'},503)}
}

export default {
  async fetch(req,env){
    const u=new URL(req.url);
    if(u.pathname==='/api/genrank'||u.pathname==='/api/genrank/status'){
      if(req.method!=='GET') return reply({error:'get_only'},405);
      if(u.search) return reply({error:'no_parameters'},400);
      return u.pathname.endsWith('/status')?status(env):rankings(env);
    }
    return env.ASSETS.fetch(req);
  }
};
