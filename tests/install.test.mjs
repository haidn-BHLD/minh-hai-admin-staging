import assert from 'node:assert/strict';
import test from 'node:test';
import {authorized,safeHandle} from '../worker/auth.mjs';

test('only the exact GitHub App, owner, permission set and selected staging repo can create an admin session',async t=>{
  const env={AUTH_ORIGIN:'https://minh-hai-admin-staging.haidn-8f7.workers.dev',GITHUB_APP_ID:'6484450',
    GITHUB_CLIENT_ID:'fixture',GITHUB_CLIENT_SECRET:crypto.randomUUID(),
    SESSIONS:{getByName:()=>({allow:()=>true,current:()=>({access:'test',until:Date.now()+10000})})}};
  const id=1519644566, owner={id:338984463};
  const install={id:9,app_id:6484450,account:owner,repository_selection:'selected',permissions:{contents:'write',actions:'read',metadata:'read'}};
  const scope={total_count:1,repositories:[{id}]};
  const routes={'/user':owner,'/user/installations':{total_count:1,installations:[install]},
    '/user/installations/9/repositories':scope,
    '/repos/haidn-BHLD/minh-hai-admin-staging':{owner,id,full_name:'haidn-BHLD/minh-hai-admin-staging',default_branch:'staging',permissions:{push:true}}};
  t.mock.method(globalThis,'fetch',async url=>Response.json(routes[new URL(url).pathname]));
  const check=()=>authorized('test',env.GITHUB_APP_ID);
  for(const [obj,key,value] of [[install,'app_id',99],[install,'repository_selection','all'],[install,'suspended_at','2026-01-01'],
    [install.permissions,'actions','write'],[install.permissions,'actions',null],[install.permissions,'workflows','write'],
    [install.permissions,'administration','read'],[scope,'total_count',2],[scope,'repositories',[{id:1}]],
    [scope,'repositories',[{id},{id:1}]]]){
    const old=obj[key];obj[key]=value;
    assert.equal(await check(),false,key);if(old===undefined) delete obj[key];else obj[key]=old;
  }
  const view=async (p,signed)=>safeHandle(new Request(env.AUTH_ORIGIN+p,{headers:signed?{Cookie:'__Host-mh-session='+'x'.repeat(43)}:{}}),env);
  assert.match(await (await view('/admin/',false)).text(),/Đăng nhập GitHub/);
  assert.match(await (await view('/admin/',true)).text(),/Đã xác minh quyền truy cập/);
  const evidence=await (await view('/api/session',true)).json();
  assert.equal(evidence.repositoryID,id);assert.equal(evidence.repositoryCount,1);
  assert.equal(evidence.publishing,false);assert(!('access_token' in evidence));
});
