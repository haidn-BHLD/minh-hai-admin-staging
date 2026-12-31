import test from 'node:test';
import assert from 'node:assert/strict';
import {safeHandle} from '../worker/auth.mjs';

const origin='https://minh-hai-admin-staging.haidn-8f7.workers.dev';
const env={AUTH_ORIGIN:origin};
test('staging callback and locked state',async()=>{
 const r=await safeHandle(new Request(origin+'/health'),env);
 assert.deepEqual(await r.json(),{environment:'staging',repository_id:1519644566,
    callback:origin+'/auth/callback',publishing:false,auth:'not_configured'});
 const cb=await safeHandle(new Request(origin+'/auth/callback?code=never-render-this'),env);
 assert.equal(cb.status,503);
 assert(!(await cb.text()).includes('never-render-this'));
 assert.equal(cb.headers.get('cache-control'),'no-store');
 assert.equal((await safeHandle(new Request('https://other.invalid/health'),env)).status,403);
});
test('login limit runs before creating a session or calling GitHub',async()=>{
 let checks=0;
 const r=await safeHandle(new Request(origin+'/auth/login',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'}}),
   {...env,GITHUB_APP_ID:'1',GITHUB_CLIENT_ID:'fixture',GITHUB_CLIENT_SECRET:crypto.randomUUID(),
    SESSIONS:{getByName(name){assert.equal(name,'limit:/auth/login');return {allow(n){checks++;assert.equal(n,10);return false}}}}});
 assert.equal(checks,1); assert.equal(r.status,429); assert(!r.headers.has('Set-Cookie'));
});
