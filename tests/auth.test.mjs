import test from 'node:test';
import assert from 'node:assert/strict';
import {safeHandle} from '../worker/auth.mjs';

test('local-only OAuth protocol and denial cases, synthetic service responses',async t=>{
  const origin='https://minh-hai-admin-staging.fixture.workers.dev';
  const rows=new Map();
  const env={AUTH_ORIGIN:origin,GITHUB_CLIENT_ID:'fixture',GITHUB_APP_ID:'99',GITHUB_CLIENT_SECRET:crypto.randomUUID(),SESSIONS:{
    getByName(k){
      const current=()=>rows.get(k)?.until>Date.now()?rows.get(k):null;
      return {allow:()=>true,save:v=>rows.set(k,v),current,close(){rows.delete(k);return 'revoked'},take(){const v=current();rows.delete(k);return v}};
    }
  }};
  const headers={Origin:origin,'Sec-Fetch-Site':'same-origin'};
  const send=(path,method='GET',h={},e=env)=>safeHandle(new Request(origin+path,{method,headers:h}),e);
  const session='/api/session',cb='/auth/callback',login='/auth/login';
  assert.equal((await send('/admin/','GET',{},{AUTH_ORIGIN:origin})).status,503);
  assert.equal((await send(login,'POST',{})).status,403);
  assert.equal((await send(login,'POST',{...headers,Origin:'https://other.invalid'})).status,403);
  assert.equal((await send('/api/publish','POST',headers)).status,404);
  assert.equal((await send(session)).status,401);
  assert.equal((await send(cb)).status,403);
  let user=338984463,canWrite=true,many=false,network=true,challenge;
  const githubSession=crypto.randomUUID();
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    if(!network) throw Error('offline');
    const target=new URL(url);
    assert.equal(init.redirect,'manual');
    if(target.hostname==='github.com' && target.pathname==='/login/oauth/access_token'){
      const verifier=new URLSearchParams(init.body).get('code_verifier');
      assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))).toString('base64url'),challenge);
      assert.equal(new URLSearchParams(init.body).get('redirect_uri'),origin+cb);
      return Response.json({access_token:githubSession,expires_in:28800});
    }
    assert.equal(target.hostname,'api.github.com');
    if(init.method==='DELETE')return new Response(null,{status:204});
    assert.equal(init.headers.Authorization,'Bearer '+githubSession);
    const id=1519644566;
    const data={
      '/user':{id:user},
      '/user/installations':{total_count:1,installations:[{id:1,app_id:99,account:{id:338984463},repository_selection:'selected',permissions:{contents:'write',actions:'read',metadata:'read'}}]},
      '/user/installations/1/repositories':{total_count:many?2:1,repositories:[{id}]},
      '/repos/haidn-BHLD/minh-hai-admin-staging':{id,full_name:'haidn-BHLD/minh-hai-admin-staging',owner:{id:338984463},default_branch:'staging',permissions:{push:canWrite}}
    };
    return Response.json(data[target.pathname]);
  });
  async function begin(){
    const start=await send(login,'POST',headers);
    assert.equal(start.status,303);
    const url=new URL(start.headers.get('Location'));
    assert.equal(url.origin,'https://github.com');
    assert.equal(url.searchParams.get('code_challenge_method'),'S256');
    challenge=url.searchParams.get('code_challenge');
    const h={cookie:start.headers.get('Set-Cookie').split(';')[0]};
    return {path:cb+'?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&code=example&state='+url.searchParams.get('state'),h};
  }
  const done=({path,h})=>send(path,'GET',h);
  const attempt=async()=>done(await begin());
  const broken=await begin();
  assert.equal((await done({...broken,path:broken.path+'x'})).status,403);
  assert.equal((await done(broken)).status,403);
  user=1;assert.equal((await attempt()).status,403);user=338984463;
  canWrite=false;assert.equal((await attempt()).status,403);canWrite=true;
  many=true;assert.equal((await attempt()).status,403);many=false;
  const once=await begin();
  const ok=await done(once);assert.equal(ok.status,303);
  assert.equal((await done(once)).status,403);
  function auth(r){
    const c=r.headers.getSetCookie().find(v=>v.startsWith('__Host-mh-session='));
    assert.match(c,/Secure; HttpOnly; SameSite=Lax; Path=\/; Max-Age=900/);
    assert(!c.includes(githubSession));return {cookie:c.split(';')[0]};
  }
  const logged=auth(ok);
  const verified=await send(session,'GET',logged);
  assert.equal(verified.status,200);assert(!(await verified.text()).includes(githubSession));
  network=false;assert.equal((await send(session,'GET',logged)).status,503);network=true;
  assert.equal((await send('/auth/logout','POST',{...headers,...logged})).status,303);
  assert.equal((await send(session,'GET',logged)).status,401);
  const expired=auth(await attempt());
  for(const v of rows.values())v.until=1;
  assert.equal((await send(session,'GET',expired)).status,401);
  const revoked=auth(await attempt());
  canWrite=false;assert.equal((await send(session,'GET',revoked)).status,403);
  assert.equal((await send(session,'GET',revoked)).status,401);
});
