import {allowedPath,jsonPaths} from "../lib/snapshot.mjs";
import {catalogRequest} from "./workspace-catalog.mjs";
import {workspacePublishing,workspaceRecovery} from "./workspace-publish.mjs";
import {publishing} from './publish.mjs';
import {revoke} from './revoke.mjs';
import {loginScreen,css} from './login.mjs';
// Staging only. Browser receives an opaque handle; GitHub credentials stay server-side.
const userID = 338984463;
const repository = 'haidn-BHLD/minh-hai-admin-staging';
const repoID = 1519644566;
const flow = '__Host-mh-flow';
const sid = '__Host-mh-session';
const ttl = 900;
const secure = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://github.com",
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
};
function reply(status, message, extras={}) {
  return new Response(message,{status,headers:{...secure,'Content-Type':'text/plain; charset=utf-8',...extras}});
}
function cookie(res,name,value,maxAge) {
  res.headers.append('Set-Cookie',name+'='+value+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+maxAge);
  return res;
}
function read(req,name) {
  const values=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).filter(x=>x.startsWith(name+'='));
  const v=values[0]?.slice(name.length+1);
  return values.length===1 && /^[\w-]{43}$/.test(v||'') ? v : null;
}
const b64=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async v=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))));
const issuer='https://github.com/login/oauth';
class AuthFailure extends Error {}
// Only developer-defined identifiers. Never copy request data, upstream bodies or exceptions into logs.
function problem(id,status=503) {
  const tag=/^MH_[A-Z0-9_]{1,42}$/.test(id)?id:'MH_INTERNAL';
  console.warn(tag);
  return reply(status,'Không thể xác minh phiên ('+tag+'). Quay lại /admin/ để đăng nhập. Chỉ chia sẻ mã lỗi trong ngoặc.',
    {'X-MH-Error':tag});
}
async function at(stage,op) {
  try {return await op()}
  catch(e) {throw e instanceof AuthFailure?e:new AuthFailure(stage)}
}
// This Workers compatibility date rejects redirect:error before network dispatch.
// Manual redirects are never followed, including when the origin is GitHub.
async function sendGitHub(url,options,stage) {
  const r=await at(stage+'_NETWORK',()=>fetch(url,{
    ...options,redirect:'manual',signal:AbortSignal.timeout(7000)
  }));
  if(r.type==='opaqueredirect'||(r.status>=300 && r.status<400)) throw new AuthFailure(stage+'_REDIRECT');
  if(r.status===429 || (r.status===403 && (r.headers.get('x-ratelimit-remaining')==='0'||r.headers.has('retry-after'))))
    throw new AuthFailure(stage+'_LIMIT');
  if(options.headers.Authorization && [401,403,404].includes(r.status)) throw new AuthFailure('MH_AUTH_REVOKED');
  if(!r.ok) throw new AuthFailure(stage+'_HTTP');
  return at(stage+'_JSON',()=>r.json());
}
async function github(path,access,stage) {
  return sendGitHub('https://api.github.com'+path,{
    headers:{Authorization:'Bearer '+access,Accept:'application/vnd.github+json','User-Agent':'MH-Admin-Staging'}
  },stage);
}
export async function authorized(access,appID) {
  const user=await github('/user',access,'MH_GH_USER');
  if(user.id!==userID) return false;
  const list=await github('/user/installations?per_page=2',access,'MH_GH_INSTALL');
  if(list.total_count!==1 || list.installations?.length!==1) return false;
  const install=list.installations[0];
  if(!Number.isSafeInteger(install.id) || install.app_id!==Number(appID) || install.account.id!==userID ||
     install.repository_selection!=='selected' || install.suspended_at!=null ||
     install.permissions?.contents!=='write' || install.permissions.actions!=='read' || install.permissions.metadata!=='read' ||
     Object.keys(install.permissions).some(k=>!['metadata','contents','actions'].includes(k) ||
       (k!=='contents' && install.permissions[k]!=='read'))) return false;
  const scope=await github('/user/installations/'+install.id+'/repositories?per_page=2',access,'MH_GH_SCOPE');
  if(scope.total_count!==1 || scope.repositories?.length!==1 || scope.repositories[0].id!==repoID) return false;
  const data=await github('/repos/'+repository,access,'MH_GH_REPO');
  return data.id===repoID && data.full_name===repository && data.owner.id===userID &&
    !data.archived && data.permissions?.push===true && data.default_branch==='staging';
}

export async function handle(req,env) {
  const u=new URL(req.url);
  const callback=env.AUTH_ORIGIN+'/auth/callback';
  if (u.origin!==env.AUTH_ORIGIN ||
      !/^https:\/\/minh-hai-admin-staging\.[a-z0-9-]+\.workers\.dev$/.test(u.origin))
    return reply(403,'Sai địa chỉ dịch vụ.');
  const workspaceMode=env.PUBLISH_MODE==='workspace-v1' && /^[a-f0-9]{40}$/.test(env.WORKSPACE_GATE_SHA||'');
  const publishingEnabled=(workspaceMode || env.PUBLISH_MODE==='fixture-v1') && env.GITHUB_APP_ID==='6484450' && env.GITHUB_CLIENT_ID==='Iv23licg0xF1JRpXT4Hz';
  const configured=Boolean(env.SESSIONS && env.GITHUB_CLIENT_SECRET &&
    env.GITHUB_CLIENT_ID && /^\d+$/.test(env.GITHUB_APP_ID));
  if(req.method==='GET' && u.pathname==='/health'){
    return Response.json({environment:'staging',repository_id:repoID,callback,
      publishing:configured&&publishingEnabled,auth:configured?'configured_unverified':'not_configured'},{headers:secure});
  }
  if(req.method==='GET' && u.pathname==='/admin/access.css') return reply(200,css,{'Content-Type':'text/css; charset=utf-8'});
  if(!configured){
    if(req.method==='GET' && u.pathname==='/admin/') return reply(503,
      'Minh Hải Admin Studio · Thử nghiệm. Đang chờ cấu hình GitHub App. Chưa thể đăng nhập hoặc xuất bản.');
    return reply(503,'Chưa cấu hình GitHub App.');
  }
  const path=u.pathname;
  const publishRoute=publishingEnabled && ((path==='/admin/publish' && req.method==='GET') ||
    (path==='/api/publish' && req.method==='POST'));
  const recoveryRoute=publishingEnabled&&workspaceMode&&req.method==="GET"&&path==="/api/workspace/recovery";
  const catalogRoute=publishingEnabled && workspaceMode && (
    (["/api/workspace/catalog","/api/workspace/site","/api/workspace/seo"].includes(path)&&req.method==="GET")||
    (["/api/workspace/catalog/check","/api/workspace/catalog/publish","/api/workspace/site/check","/api/workspace/site/publish","/api/workspace/media/check"]
      .includes(path)&&req.method==="POST"));
  const editorFile=/^\/admin\/workspace\/(?:workspace|media-picker|site-editor|component-panel)\.(?:css|js)$/.test(path);
  const rendererFile=/^\/(?:foundation|media-draft|preview-foundation|preview-site|studio-layout|studio-components|design-system|home-showcase|theme|styles|preview-script|preview-category-page|preview-product-detail|preview-brands)\.(?:js|css)$/.test(path);
  const previewPage=/^\/preview-design\/(?:catalog\/|category\/|product\/|brands\/)?$/.test(path);
  const workspacePage=path==="/admin/workspace/";
  const workspaceAsset=publishingEnabled&&workspaceMode&&req.method==="GET"&&(
    editorFile||rendererFile||previewPage||workspacePage||path==="/catalog-model.mjs"||
    ["/assets/fonts/be-regular.ttf","/assets/fonts/be-bold.ttf","/assets/fonts/OFL.txt"].includes(path));
  const contentPath=path.slice(1);
  if(workspaceMode&&req.method==="GET"&&allowedPath(contentPath)&&!jsonPaths.includes(contentPath))
    return Response.redirect("https://haidn-bhld.github.io/minh-hai-admin-staging"+path,302);
  const origin=req.headers.get('Origin');
  if((origin && origin!==u.origin) || !['GET','POST'].includes(req.method) ||
    (req.method==='POST' && (origin!==u.origin || req.headers.get('Sec-Fetch-Site')!=='same-origin'))) return reply(403,'Từ chối nguồn yêu cầu.');
  if (((publishRoute||catalogRoute||recoveryRoute) && read(req,sid)) || (path==='/auth/login' && req.method==='POST') ||
      (path==='/auth/callback' && req.method==='GET' && read(req,flow)) ||
      ((path==='/api/session'||path==='/admin/') && req.method==='GET' && read(req,sid))) {
    // Hard cap before allocating random per-login objects or calling GitHub.
    const cap=publishRoute||catalogRoute||recoveryRoute?10:path==='/auth/login'?10:path==='/api/session'||path==='/admin/'?12:20;
    const allowed=await at('MH_LIMIT_STORE',()=>env.SESSIONS.getByName('limit:'+path).allow(cap));
    if(!allowed) return reply(429,'Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.',{'Retry-After':'60'});
  }
  const ref=async (kind,value)=>env.SESSIONS.getByName(kind+':'+await hash(value));
  const redirect_uri=callback;
  const client_id=env.GITHUB_CLIENT_ID;
  const screen=(verified,body='',status=200)=>reply(status,loginScreen(verified,publishingEnabled,body,workspaceMode),{
    'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'
  });
  if(req.method==='POST' && path==='/auth/login') {
    const key=random(),state=random(),verifier=random();
    const challenge=await hash(verifier);
    const params=new URLSearchParams({client_id,redirect_uri,state,code_challenge:challenge,code_challenge_method:'S256'});
    await at('MH_FLOW_SAVE',async()=> (await ref('flow',key)).save({state,verifier,challenge,until:Date.now()+300000}));
    return cookie(reply(303,null,{Location:'https://github.com/login/oauth/authorize?'+params}),flow,key,300);
  }
  if(req.method==='GET' && path==='/auth/callback') {
    const key=read(req,flow);
    const fail=tag=>cookie(problem(tag,403),flow,'',0);
    if(!key) return fail('MH_COOKIE');
    const record=await at('MH_FLOW_TAKE',async()=> (await ref('flow',key)).take());
    const q=u.searchParams;
    if(!record) return fail('MH_FLOW_GONE');
    if(!Number.isSafeInteger(record.until) || Date.now()>=record.until) return fail('MH_FLOW_EXPIRED');
    if(q.getAll('state').length!==1 || !record.state || record.state!==q.get('state')) return fail('MH_STATE');
    if(q.getAll('iss').length!==1 || q.get('iss')!==issuer) return fail('MH_ISSUER');
    if(q.has('error')) return fail('MH_GH_DENIED');
    if(q.getAll('code').length!==1 || !/^[A-Za-z0-9_-]{1,256}$/.test(q.get('code'))) return fail('MH_CODE');
    if(!/^[A-Za-z0-9_-]{43}$/.test(record.verifier||'') ||
       await hash(record.verifier)!==record.challenge) return fail('MH_PKCE');
    const token=await sendGitHub(issuer+'/access_token',{
      method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded',
        'User-Agent':'MH-Admin-Staging'},
      body:new URLSearchParams({client_id,client_secret:env.GITHUB_CLIENT_SECRET,code:q.get('code'),
        redirect_uri,code_verifier:record.verifier}).toString()
    },'MH_GH_EXCHANGE');
    if(token?.error==='bad_verification_code') return fail('MH_GH_BAD_CODE');
    if(token?.error==='incorrect_client_credentials') return fail('MH_GH_CLIENT');
    if(token?.error==='redirect_uri_mismatch') return fail('MH_GH_CALLBACK');
    if(token?.error || typeof token?.access_token!=='string' || !token.access_token) return fail('MH_GH_TOKEN');
    const {access_token,expires_in}=token;
    const reject=async tag=>{await revoke(env,access_token);return fail(tag)};
    if(!Number.isSafeInteger(expires_in) || expires_in<60) return reject('MH_GH_EXPIRY');
    try {
      if(!await at('MH_AUTHZ',()=>authorized(access_token,env.GITHUB_APP_ID))) return reject('MH_ACCESS');
    } catch(e) {await revoke(env,access_token);throw e}
    const prev=read(req,sid);
    if(prev) await at('MH_SESSION_ROTATE',async()=> (await ref('session',prev)).close('rotation'));
    const id=random(),duration=Math.min(ttl,expires_in-30);
    await at('MH_SESSION_SAVE',async()=> (await ref('session',id)).save({access:access_token,until:Date.now()+duration*1000}));
    return cookie(cookie(reply(303,null,{Location:u.origin+'/admin/'}),flow,'',0),sid,id,duration);
  }
  const id=read(req,sid);
  if(req.method==='POST' && path==='/auth/logout') {
    const result=id && await (await ref('session',id)).close('logout');
    const pending=read(req,flow);
    if(pending) await (await ref('flow',pending)).take();
    const done=['pending','unconfirmed'].includes(result)
      ?reply(202,'Đã đóng phiên tại Studio. GitHub chưa xác nhận thu hồi token. Quay lại /admin/.')
      :reply(303,null,{Location:u.origin+'/admin/'+(result==='revoked'?'?logout=ok':'')});
    return cookie(cookie(done,sid,'',0),flow,'',0);
  }
  // Static source is public and contains no data. Protect the Workspace HTML and all data APIs.
  if(workspaceAsset&&!workspacePage&&!previewPage)return assetResponse(req,env);
  if(publishRoute || catalogRoute || recoveryRoute || workspaceAsset || (req.method==='GET' && (path==='/api/session' || path==='/admin/'))) {
    const session=id && await at('MH_SESSION_READ',async()=> (await ref('session',id)).current());
    if(!session) return cookie(path==='/admin/'?screen(false):reply(401,'Chưa đăng nhập hoặc phiên hết hạn.'),sid,'',0);
    const store=await ref('session',id);
    let allowed;
    try {allowed=await authorized(session.access,env.GITHUB_APP_ID)}
    catch(e){if(!(e instanceof AuthFailure && e.message==='MH_AUTH_REVOKED'))throw e}
    if(!allowed) {
      await store.close('access');
      return cookie(reply(403,'Đã thu hồi quyền.'),sid,'',0);
    }
    const active=async()=>Date.now()<session.until && (await store.current())?.access===session.access;
    if(!await active()) return cookie(reply(401,'Phiên không còn hiệu lực.'),sid,'',0);
    if(workspaceAsset)return assetResponse(req,env);
    if(recoveryRoute){
      try{return Response.json(await workspaceRecovery(env,session.access),{headers:secure});}
      catch{return Response.json({message:"Chưa xác minh được lịch sử triển khai."},{status:503,headers:secure});}
    }
    if(catalogRoute){
      const claim=()=>env.SESSIONS.getByName("limit:content-staging-write").allow(1);
      const result=await catalogRequest(req,env,session.access,active,claim);
      return Response.json(result.data,{status:result.status,headers:secure});
    }
    if(publishRoute) {
      const claim=()=>env.SESSIONS.getByName('limit:content-staging-write').allow(1);
      const result=workspaceMode ? await workspacePublishing(req,env,session.access,active,claim)
        : await publishing(req,session.access,active,claim);
      return screen(true,result.html,result.status);
    }
    if(path==='/admin/') return screen(true);
    let recentClosures=null;
    try {recentClosures=await env.SESSIONS.getByName('audit:closures').receipts()} catch {console.warn('MH_READ_RECEIPTS')}
    return Response.json({environment:'staging',recentClosures,appID:Number(env.GITHUB_APP_ID),repository,
      repositoryID:repoID,repositoryCount:1,access:'selected',userID,permissions:{contents:'write',actions:'read',metadata:'read'},
      checkedAt:new Date().toISOString(),expiresAt:new Date(session.until).toISOString(),publishing:configured&&publishingEnabled},{headers:secure});
  }
  return reply(404,'Không có chức năng này.');
}

async function assetResponse(req,env){
  if(!env.ASSETS)return reply(503,"Workspace chưa sẵn sàng.");
  const page=await env.ASSETS.fetch(req);
  const headers=new Headers(page.headers);
  for(const [key,value] of Object.entries(secure))headers.set(key,value);
  const preview=new URL(req.url).pathname.startsWith("/preview-design/");
  const policy=secure["Content-Security-Policy"].replace("frame-ancestors 'none'",preview?"frame-ancestors 'self'":"frame-ancestors 'none'");
  if(preview)headers.set("X-Frame-Options","SAMEORIGIN");
  headers.set("Content-Security-Policy",policy+"; script-src 'self'; img-src 'self' data: https://haidn-bhld.github.io; connect-src 'self'; font-src 'self'; frame-src 'self' https://www.google.com; media-src 'self' https:");

  return new Response(page.body,{status:page.status,headers});
}

export async function safeHandle(request,env) {
  try {return await handle(request,env)}
  catch(e) {
    const res=problem(e instanceof AuthFailure?e.message:'MH_INTERNAL');
    return new URL(request.url).pathname==='/auth/callback'?cookie(res,flow,'',0):res;
  }
}
