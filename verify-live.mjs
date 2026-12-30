// Public black-box check. This script never receives a secret.
import assert from 'node:assert/strict';
import {categories} from './genrank.mjs';
const endpoint='https://ai-receipt-kr.daintycurlew64.chatgpt.site/api/genrank';
const res=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(25000)});
if (!res.ok) throw Error('Proxy HTTP '+res.status+' — authenticated rankings not verified');
const data=await res.json();
assert.ok(['api','cache'].includes(data.source));
assert.deepEqual(data.cats.map(c=>c.key),categories);
assert.ok(data.cats.every(c=>c.week===data.week && c.brands.length>0 &&
 c.brands.length===Math.min(50,c.total) && c.brands.every((b,i)=>b.rank===i+1)));
console.log(data.source==='api'?'New API result':'Cached API result',data.week,data.fetchedAt,data.cats.length);
