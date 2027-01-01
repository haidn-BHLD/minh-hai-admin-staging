import test from 'node:test';
import assert from 'node:assert/strict';
import {safeHandle} from '../worker/auth.mjs';
import {baseline,initial,originalTree} from '../worker/fixtures.mjs';
import {createHash} from 'node:crypto';

const origin='https://minh-hai-admin-staging.haidn-8f7.workers.dev';
const choice='base='+baseline+'&mode=publish';
const cookie='__Host-mh-session='+'m'.repeat(43);
const owner={id:338984463},repoID=1519644566,repo='haidn-BHLD/minh-hai-admin-staging';
const opts={Origin:origin,'Sec-Fetch-Site':'same-origin',Cookie:cookie,'Content-Type':'application/x-www-form-urlencoded'};
const install={id:1,app_id:6484450,account:owner,repository_selection:'selected',
 permissions:{contents:'write',actions:'read',metadata:'read'}};
const body='<code>'+baseline+'</code>'+JSON.parse(Buffer.from(initial,'base64')).description;
const routes={
 '/user':owner,
 '/user/installations':{total_count:1,installations:[install]},
 '/user/installations/1/repositories':{total_count:1,repositories:[{id:repoID}]},
 ['/repos/'+repo]:{id:repoID,owner,full_name:repo,default_branch:'staging',permissions:{push:true}},
 ['/repos/'+repo+'/actions/workflows/pages.yml/runs']:{workflow_runs:[{event:'push',head_sha:baseline,display_title:'Studio '+baseline,status:'completed',conclusion:'success'}]}
};
function harness(t,scenario){
 const value={access:crypto.randomUUID(),until:Date.now()+900000};
 const stats={reads:0,secrets:0,mutations:0,dispatch:0,closed:0,receipts:0};
 const env={PUBLISH_MODE:'fixture-v1',AUTH_ORIGIN:origin,GITHUB_APP_ID:'6484450',GITHUB_CLIENT_ID:'Iv23licg0xF1JRpXT4Hz',
  GITHUB_CLIENT_SECRET:crypto.randomUUID(),SESSIONS:{getByName:key=>({
    allow:()=>scenario!=='busy'||key!=='limit:content-staging-write',
    current:()=>{stats.reads++;return scenario==='during'&&stats.reads===3?null:value},
    receipts:()=>{stats.receipts++;return {}},close:()=>{stats.closed++}
  })}};
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  const u=new URL(url);
  if(o.redirect!=='manual'||(u.hostname!=='api.github.com'&&o.headers.Authorization))stats.secrets++;
  if(u.hostname==='haidn-bhld.github.io'){
   if(u.pathname.endsWith('version.json'))return Response.json({environment:'staging',trusted_sha:baseline,sha:baseline,image:false,
     html_sha256:createHash('sha256').update(body).digest('hex')});
   return new Response(body);
  }
  if(u.pathname==='/user'&&scenario==='redirect')return new Response(null,{status:302,headers:{location:'https://invalid.example/'}});
  if(u.pathname==='/user/installations'&&scenario==='suspended')return Response.json({total_count:1,installations:[{...install,suspended_at:'2027-01-01'}]});
  if(u.pathname==='/graphql'){
    if(JSON.parse(o.body).query.startsWith('mutation')){stats.mutations++;return Response.json({errors:[{message:'internal'}]})}
    if(scenario==='limit')return new Response(null,{status:403,headers:{'x-ratelimit-remaining':'0'}});
    return Response.json({data:{repository:{trusted:{target:{oid:scenario==='drift'?'a'.repeat(40):baseline}},
      candidate:{target:{oid:baseline,tree:{oid:originalTree},parents:{nodes:[]}}}}}});
  }
  if(u.pathname.endsWith('dispatches'))stats.dispatch++;
  return Response.json(routes[u.pathname]);
 });
 return {stats,send:(path='/api/publish',headers=opts,b=choice)=>safeHandle(new Request(origin+path,path==='/api/session'?{headers}:
   {method:'POST',headers:{...headers,'Content-Length':String(b.length)},body:b}),env)};
}
for(const [scenario,status] of [['suspended',403],['redirect',503],['during',401],['limit',429],['drift',409],['busy',429]]){
 test('no publication when '+scenario,async t=>{
   const {send,stats}=harness(t,scenario);
   const r=await send();assert.equal(r.status,status);
   assert.equal(stats.closed,scenario==='suspended'?1:0);
   assert.equal(stats.secrets+stats.mutations+stats.dispatch+stats.receipts,0);
 });
}
test('no receipt for ambiguous cookie, no invalid write formats, no referrer disclosure',async t=>{
 const {send,stats}=harness(t,'formats');
 const res=await send('/api/session',{Cookie:cookie+'; '+cookie});
 assert.equal(res.status,401);assert.equal(stats.receipts,0);
 for(const type of ['application/json','text/plain','multipart/form-data']){
   const r=await send('/api/publish',{...opts,'Content-Type':type});
   assert.equal(r.status,400);
   assert.equal(r.headers.get('x-frame-options'),'DENY');assert.match(r.headers.get('content-security-policy'),/default-src 'none'/);
   assert.equal(r.headers.get('cache-control'),'no-store');
 }
 assert.equal(stats.secrets+stats.mutations+stats.dispatch,0);
});
