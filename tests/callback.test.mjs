import test from 'node:test';
import assert from 'node:assert/strict';
import {safeHandle} from '../worker/auth.mjs';

test('strict issuer, expiry, PKCE binding, no redirects and safe diagnostics',async t=>{
  const origin='https://minh-hai-admin-staging.fixture.workers.dev',rows=new Map(),logs=[];
  const env={AUTH_ORIGIN:origin,GITHUB_APP_ID:'6484450',GITHUB_CLIENT_ID:'fixture',GITHUB_CLIENT_SECRET:crypto.randomUUID(),
    SESSIONS:{getByName(k){return {allow:()=>true,save:v=>rows.set(k,v),take:()=>{const v=rows.get(k);rows.delete(k);return v}}}}};
  t.mock.method(console,'warn',(...x)=>logs.push(x));
  const issuer='https://github.com/login/oauth';
  let count=0,mode='';
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    count++;assert.equal(init.redirect,'manual');
    if(mode==='throw')throw Error('unsafe-'+crypto.randomUUID());
    if(mode==='redirect'||url.endsWith('/user'))return Response.redirect('https://example.invalid/',302);
    return Response.json({access_token:crypto.randomUUID(),expires_in:3600});
  });
  async function check(tag,mutate,status=403) {
    const login=await safeHandle(new Request(origin+'/auth/login',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'}}),env);
    const cookie=login.headers.get('Set-Cookie').split(';')[0];
    const q=new URLSearchParams({code:'example',state:new URL(login.headers.get('Location')).searchParams.get('state'),iss:issuer});
    mutate(q,[...rows.values()][0]);
    const res=await safeHandle(new Request(origin+'/auth/callback?'+q,{headers:{cookie}}),env);
    assert.equal(res.status,status);assert.equal(res.headers.get('X-MH-Error'),tag);
    assert.match(res.headers.get('set-cookie'),/^__Host-mh-flow=;.*Max-Age=0$/);
    assert.deepEqual(logs.splice(0),[[tag]]);
    assert(!(await res.text()).includes('unsafe-'));
  }
  await check('MH_ISSUER',q=>q.delete('iss'));
  await check('MH_ISSUER',q=>q.append('iss',issuer));
  await check('MH_ISSUER',q=>q.set('iss',issuer+'/'));
  await check('MH_STATE',q=>q.append('state','bad'));
  await check('MH_FLOW_EXPIRED',(_,r)=>r.until=1);
  await check('MH_PKCE',(_,r)=>r.challenge='broken');
  assert.equal(count,0);
  mode='redirect';await check('MH_GH_EXCHANGE_REDIRECT',()=>{},503);
  assert.equal(count,1);
  mode='throw';await check('MH_GH_EXCHANGE_NETWORK',()=>{},503);
  mode='api';await check('MH_GH_USER_REDIRECT',()=>{},503);
  assert.equal(count,4);
});
