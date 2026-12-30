// Server only. The browser GETs /api/genrank without any card or user data.
export const categories = [
  'services-retail-convenience','services-food','software-ecommerce-shopping',
  'products-fashion-casual','products-beauty-makeup','products-beauty-derma',
  'services-retail-drugstores','services-retail-supermarkets','services-retail-variety',
  'products-home','places-cafes','products-food-instant'
];

export async function fetchGenRank(key, env, fetch = globalThis.fetch) {
  if (!categories.includes(key) || !env.GENRANK_API_KEY) throw Error('configuration');
  const url = 'https://www.genrank.com/api/v2/categories/' + key + '/rankings?language=ko&limit=50';
  const response = await fetch(url, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: {Authorization: 'Bearer ' + env.GENRANK_API_KEY, Accept: 'application/json'}
  });
  if (!response.ok) throw Error('upstream');
  const {meta, category, week_start, total, rankings} = await response.json();
  const safe = s => typeof s === 'string' && s.trim() && s.length <= 250 &&
    !/grk_|bearer\s/i.test(s) && !s.includes(env.GENRANK_API_KEY);
  if (meta?.is_demo || (meta?.language && meta.language !== 'ko') ||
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

// A conditional R2 write limits concurrent refreshes across Worker instances.
// Save validated parts for a retry, never serve an incomplete or mixed edition.
export async function rankings(env, request=fetch, now=Date.now()) {
  if (!env.GENRANK_API_KEY?.trim()) return reply({error:'not_configured'},503);
  const bucket = env.BUCKET;
  const path = 'genrank/ko-v1.json';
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
    const missing = categories.filter(k=>!parts[k]);
    for(let i=0;i<missing.length;i+=4){
      const batch = await Promise.allSettled(missing.slice(i,i+4).map(k=>fetchGenRank(k,env,request)));
      for(const r of batch) if(r.status==='fulfilled') parts[r.value.key]=r.value;
      if(batch.some(r=>r.status==='rejected')){
        await save(state);
        return reply({error:'upstream_unavailable'},502);
      }
    }
    const cats=categories.map(k=>parts[k]);
    const week=cats[0].week;
    if(!cats.every(c=>c.week===week)){
      await save({retry:state.retry});
      return reply({error:'edition_mismatch'},502);
    }
    const ready={week,cats,fetchedAt:new Date(now).toISOString()};
    if(!await save({ready,until:now+21600000})) throw Error('cache');
    return reply({...ready,source:'api'});
  }catch{return reply({error:'service_unavailable'},503)}
}

export default {
  async fetch(req,env){
    const u=new URL(req.url);
    if(u.pathname==='/api/genrank'){
      if(req.method!=='GET') return reply({error:'get_only'},405);
      if(u.search) return reply({error:'no_parameters'},400);
      return rankings(env);
    }
    return env.ASSETS.fetch(req);
  }
};
