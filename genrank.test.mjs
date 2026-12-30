import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import worker,{categories,rankings} from './genrank.mjs';
import logic from './src/logic.js';
const fallback=JSON.parse(readFileSync(new URL('./src/fallback.json',import.meta.url)));
const code=readFileSync(new URL('./src/app.js',import.meta.url),'utf8').split('chooseRankings(data).then')[0];
const choose=vm.runInNewContext(code+';chooseRankings',{location:{protocol:'https:'},AbortSignal});
const url='https://receipt.example/api/genrank';
function setup(){
 let val,etag;
 const env={GENRANK_API_KEY:randomUUID(),BUCKET:{
   async get(){return val && {etag,json:()=>JSON.parse(val)}},
   async put(path,data,{onlyIf}){
     if(etag ? onlyIf.etagMatches!==etag : onlyIf.etagDoesNotMatch!=='*')return null;
     val=data;etag=randomUUID();return {etag};
   }
 }};
 const calls=[];
 async function upstream(u,options){
   const key=u.split('/')[6];
   assert.equal(u,'https://www.genrank.com/api/v2/categories/'+key+'/rankings?language=ko&limit=50');
   assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
   assert.ok(options.headers.Authorization==='Bearer '+env.GENRANK_API_KEY);
   calls.push(key);
   return Response.json({week_start:'2026-12-27',category:{key,name_ko:key},total:1,
      rankings:[{slug:key,id:key,name:'가상상점'+key,rank:1}],extra:env.GENRANK_API_KEY});
 }
 return {env,upstream,calls};
}
test('no key: no outbound calls and clearly labeled fallback',async()=>{
 let n=0;
 const res=await rankings({},()=>n++);
 assert.equal(n,0);assert.equal(res.status,503);
 const data=await choose(fallback,async p=>{assert.equal(p,'/api/genrank');return res});
 assert.match(data.mode,/미등록/);assert.equal(data.cats,fallback.cats);
});
test('fixed GET only',async()=>{
 assert.equal((await worker.fetch(new Request(url,{method:'POST'}),{})).status,405);
 assert.equal((await worker.fetch(new Request(url+'?url=other'),{})).status,400);
});
test('12 mock upstream calls, cache, client selection and changed receipt calculation',async()=>{
 const {env,upstream,calls}=setup();
 const res=await rankings(env,upstream);
 assert.equal(res.status,200);assert.deepEqual(calls,categories);
 assert.ok(!(await res.clone().text()).includes(env.GENRANK_API_KEY));
 const data=await choose(fallback,async()=>res);
 assert.equal(data.source,'api');
 function hit(d){
   const db=logic.catalog(d),name='가상상점'+categories[0];
   return logic.sumRows([{cost:9300,...logic.matcher(db)(name)}],db).hit;
 }
 assert.equal(hit(fallback),0);assert.equal(hit(data),9300);
 assert.equal((await (await rankings(env,upstream)).json()).source,'cache');
 assert.equal(calls.length,12);
});
test('partial quota failure resumes after lock without mixing fallback',async()=>{
 const {env,upstream,calls}=setup();
 const r=await rankings(env,(u,o)=>calls.length>=10?new Response(null,{status:429}):upstream(u,o),1000);
 assert.equal(r.status,502);assert.equal(calls.length,10);
 assert.equal((await rankings(env,upstream,2000)).status,503);
 assert.equal((await rankings(env,upstream,92000)).status,200);assert.equal(calls.length,12);
});
for(const problem of ['week','rank','leak','demo','timeout','auth']){
 test('reject '+problem+' without leaking errors',async()=>{
   const {env,upstream}=setup();
   const r=await rankings(env,async(u,o)=>{
     const b=await (await upstream(u,o)).json();
     if(b.category.key===categories[0]){
       if(problem==='week')b.week_start='2026-12-20';
       if(problem==='rank')b.rankings[0].rank=8;
       if(problem==='leak')b.rankings[0].name=env.GENRANK_API_KEY;
       if(problem==='demo')b.meta={is_demo:true};
       if(problem==='timeout')throw Error(env.GENRANK_API_KEY);
       if(problem==='auth')return new Response(env.GENRANK_API_KEY,{status:401});
     }
     return Response.json(b);
   });
   assert.equal(r.status,502);assert.ok(!(await r.clone().text()).includes(env.GENRANK_API_KEY));
   assert.match((await choose(fallback,async()=>r)).mode,/저장본/);
 });
}
