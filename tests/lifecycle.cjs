// Local SQLite integration. No OAuth login, no outbound network and no production bindings.
const {Miniflare,Log,LogLevel,convertV4MiniflareOptions}=require('miniflare');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base='https://minh-hai-admin-staging.fixture.workers.dev';
const modules=fs.readdirSync('worker').filter(n=>n.endsWith('.mjs')&&n!=='index.mjs').map(n=>({
 type:'ESModule',path:n,contents:fs.readFileSync('worker/'+n,'utf8')}));
modules.sort((a,b)=>Number(b.path==='entry.mjs')-Number(a.path==='entry.mjs'));
const main=modules[0];
// Test-only seeding through a local wrapper. Never included in the Worker build.
main.contents=main.contents.replace('export default {fetch:safeHandle};',`
export default {async fetch(req,env){
 if(new URL(req.url).pathname==='/receipts')return Response.json(await env.SESSIONS.getByName('audit:closures').receipts());
 if(new URL(req.url).pathname!='/seed')return safeHandle(req,env);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(req.headers.get('fixture')));
 const name=btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 await env.SESSIONS.getByName('session:'+name).save({access:'synthetic',until:Date.now()+Number(req.headers.get('ttl'))});
 return new Response(null,{status:204});
}};`);
let mf,mode=0,deleted=0;
async function run(){
 mf=new Miniflare(convertV4MiniflareOptions({cf:false,logRequests:false,host:'127.0.0.1',log:new Log(LogLevel.NONE),workers:[{name:'staging',modules,compatibilityDate:'2026-01-01',
 bindings:{AUTH_ORIGIN:base,GITHUB_APP_ID:'6484450',GITHUB_CLIENT_ID:'test',GITHUB_CLIENT_SECRET:crypto.randomUUID()},
 durableObjects:{SESSIONS:{className:'Session',useSQLite:true}},
 outboundService:async req=>{
   if(req.method==='DELETE'){
    if(req.url!=='https://api.github.com/applications/test/token'||!req.headers.get('authorization')?.startsWith('Basic ')||
     (await req.json()).access_token!=='synthetic')return new Response(null,{status:400});
    deleted++;return new Response(null,{status:mode===500?500:204});
   }
   return mode===200?Response.json({id:1}):new Response(null,{status:mode||401});
 }}]}));
 let fixture;
 async function seed(ttl=60000){
  fixture=require('node:crypto').randomBytes(32).toString('base64url');
  assert.equal((await mf.dispatchFetch(base+'/seed',{headers:{fixture,ttl:String(ttl)}})).status,204);
 }
 const request=async(logout=false,origin=base)=>mf.dispatchFetch(base+(logout?'/auth/logout':'/api/session'),{
  redirect:'manual',method:logout?'POST':'GET',headers:{cookie:'__Host-mh-session='+fixture,Origin:origin,'Sec-Fetch-Site':'same-origin'}});
 await seed();assert.equal((await request(true,'https://other.invalid')).status,403);assert.equal(deleted,0);
 const receipts=async()=>await (await mf.dispatchFetch(base+'/receipts')).json();
 const bye=await request(true);assert.equal(bye.status,303);assert.match(bye.headers.get('set-cookie'),/Max-Age=0/);
 assert.equal((await request()).status,401);assert.equal(deleted,1);
 assert.equal((await receipts()).logout.outcome,'revoked');
 mode=500;await seed();assert.equal((await request(true)).status,202);assert.equal((await request()).status,401);
 assert.equal((await receipts()).logout.outcome,'pending');
 for(mode of [200,401,403,404]){await seed();assert.equal((await request()).status,403);assert.equal((await request()).status,401)}
 await seed();mode=503;assert.equal((await request()).status,503);mode=401;assert.equal((await request()).status,403);
 const before=deleted;await seed(120);await new Promise(r=>setTimeout(r,1150));
 const page=await mf.dispatchFetch(base+'/admin/',{headers:{cookie:'__Host-mh-session='+fixture}});
 assert.equal(page.status,200);assert.match(await page.text(),/Đăng nhập GitHub/);assert.equal(deleted,before+1);
 const evidence=await receipts();
 assert.equal(evidence.expiry.outcome,'revoked');assert.equal(evidence.access.outcome,'revoked');
 assert.ok(Date.parse(evidence.expiry.checkedAt)>=Date.parse(evidence.expiry.expiresAt));
 for(const v of Object.values(evidence))assert.deepEqual(Object.keys(v).sort(),['checkedAt','expiresAt','outcome']);
 console.log('SQLite receipts PASS: expiry, logout, pending, access, no credential fields');
 console.log('SQLite session PASS: expiry alarm, origin, logout, replay, revocation, identity, lost permission, outage');
}
run().catch(e=>{console.error(e.name,e.code,e.actual,e.expected,e.stack?.split('\n').find(x=>x.includes('lifecycle.cjs')));process.exitCode=1}).finally(()=>mf?.dispose());
