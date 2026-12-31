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
async function github(path,access) {
  const r=await fetch('https://api.github.com'+path,{
    headers:{Authorization:'Bearer '+access,Accept:'application/vnd.github+json','User-Agent':'MH-Admin-Staging'},
    redirect:'error',signal:AbortSignal.timeout(7000)
  });
  if (!r.ok) throw new Error('permission unavailable');
  return r.json();
}
export async function authorized(access,appID) {
  const user=await github('/user',access);
  if(user.id!==userID) return false;
  const list=await github('/user/installations?per_page=2',access);
  if(list.total_count!==1 || list.installations?.length!==1) return false;
  const install=list.installations[0];
  if(!Number.isSafeInteger(install.id) || install.app_id!==Number(appID) || install.account.id!==userID ||
     install.repository_selection!=='selected' || install.suspended_at!=null ||
     install.permissions?.contents!=='write' || install.permissions.actions!=='read' || install.permissions.metadata!=='read' ||
     Object.keys(install.permissions).some(k=>!['metadata','contents','actions'].includes(k) ||
       (k!=='contents' && install.permissions[k]!=='read'))) return false;
  const scope=await github('/user/installations/'+install.id+'/repositories?per_page=2',access);
  if(scope.total_count!==1 || scope.repositories?.length!==1 || scope.repositories[0].id!==repoID) return false;
  const data=await github('/repos/'+repository,access);
  return data.id===repoID && data.full_name===repository && data.owner.id===userID &&
    !data.archived && data.permissions?.push===true && data.default_branch==='staging';
}

export async function handle(req,env) {
  const u=new URL(req.url);
  const callback=env.AUTH_ORIGIN+'/auth/callback';
  if (u.origin!==env.AUTH_ORIGIN ||
      !/^https:\/\/minh-hai-admin-staging\.[a-z0-9-]+\.workers\.dev$/.test(u.origin))
    return reply(403,'Sai địa chỉ dịch vụ.');
  const configured=Boolean(env.SESSIONS && env.GITHUB_CLIENT_SECRET &&
    env.GITHUB_CLIENT_ID && /^\d+$/.test(env.GITHUB_APP_ID));
  if(req.method==='GET' && u.pathname==='/health'){
    return Response.json({environment:'staging',repository_id:repoID,callback,
      publishing:false,auth:configured?'configured_unverified':'not_configured'},{headers:secure});
  }
  if(req.method==='GET' && u.pathname==='/admin/access.css') return reply(200,css,{'Content-Type':'text/css; charset=utf-8'});
  if(!configured){
    if(req.method==='GET' && u.pathname==='/admin/') return reply(503,
      'Minh Hải Admin Studio · Thử nghiệm. Đang chờ cấu hình GitHub App. Chưa thể đăng nhập hoặc xuất bản.');
    return reply(503,'Chưa cấu hình GitHub App.');
  }
  const path=u.pathname;
  const origin=req.headers.get('Origin');
  if((origin && origin!==u.origin) || !['GET','POST'].includes(req.method) ||
    (req.method==='POST' && (origin!==u.origin || req.headers.get('Sec-Fetch-Site')!=='same-origin'))) return reply(403,'Từ chối nguồn yêu cầu.');
  if ((path==='/auth/login' && req.method==='POST') ||
      (path==='/auth/callback' && req.method==='GET' && read(req,flow)) ||
      ((path==='/api/session'||path==='/admin/') && req.method==='GET' && read(req,sid)) ||
      (path==='/auth/logout' && req.method==='POST' && (read(req,sid)||read(req,flow)))) {
    // Hard cap before allocating random per-login objects or calling GitHub.
    const cap=path==='/auth/login'?10:path==='/api/session'||path==='/admin/'?12:20;
    const allowed=await env.SESSIONS.getByName('limit:'+path).allow(cap);
    if(!allowed) return reply(429,'Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.',{'Retry-After':'60'});
  }
  const ref=async (kind,value)=>env.SESSIONS.getByName(kind+':'+await hash(value));
  const redirect_uri=callback;
  const client_id=env.GITHUB_CLIENT_ID;
  const screen=verified=>reply(200,loginScreen(verified),{
    'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'
  });
  if(req.method==='POST' && path==='/auth/login') {
    const key=random(),state=random(),verifier=random();
    const params=new URLSearchParams({client_id,redirect_uri,state,code_challenge:await hash(verifier),code_challenge_method:'S256'});
    await (await ref('flow',key)).save({state,verifier,until:Date.now()+300000});
    return cookie(reply(303,null,{Location:'https://github.com/login/oauth/authorize?'+params}),flow,key,300);
  }
  if(req.method==='GET' && path==='/auth/callback') {
    const key=read(req,flow);
    const fail=(message='Phiên xác thực hết hạn hoặc phản hồi không hợp lệ.')=>
      cookie(reply(403,message+' Quay lại /admin/ để thử lại.'),flow,'',0);
    if(!key) return fail();
    const record=await (await ref('flow',key)).take();
    const q=u.searchParams;
    if(!record || q.has('error') || q.getAll('state').length!==1 || q.getAll('code').length!==1 ||
       record.state!==q.get('state') || !/^[A-Za-z0-9_-]{1,256}$/.test(q.get('code'))) return fail();
    const r=await fetch('https://github.com/login/oauth/access_token',{
      method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id,client_secret:env.GITHUB_CLIENT_SECRET,code:q.get('code'),
        redirect_uri,code_verifier:record.verifier}),redirect:'error',signal:AbortSignal.timeout(7000)
    });
    if(!r.ok) return fail();
    const {access_token,expires_in}=await r.json();
    if(!access_token) return fail('GitHub chưa cấp thông tin phiên.');
    if(!Number.isSafeInteger(expires_in) || expires_in<60) return fail('Cần bật thời hạn token trong GitHub App.');
    if(!await authorized(access_token,env.GITHUB_APP_ID)) return fail('Tài khoản, phạm vi cài đặt hoặc quyền GitHub App chưa đúng. Không cấp phiên.');
    const prev=read(req,sid);
    if(prev) await (await ref('session',prev)).take();
    const id=random(),duration=Math.min(ttl,expires_in-30);
    await (await ref('session',id)).save({access:access_token,until:Date.now()+duration*1000});
    return cookie(cookie(reply(303,null,{Location:u.origin+'/admin/'}),flow,'',0),sid,id,duration);
  }
  const id=read(req,sid);
  if(req.method==='POST' && path==='/auth/logout') {
    if(id) await (await ref('session',id)).take();
    const pending=read(req,flow);
    if(pending) await (await ref('flow',pending)).take();
    return cookie(cookie(reply(303,null,{Location:u.origin+'/admin/'}),sid,'',0),flow,'',0);
  }
  if(req.method==='GET' && (path==='/api/session' || path==='/admin/')) {
    const session=id && await (await ref('session',id)).current();
    if(!session) return cookie(path==='/admin/'?screen(false):reply(401,'Chưa đăng nhập hoặc phiên hết hạn.'),sid,'',0);
    if(!await authorized(session.access,env.GITHUB_APP_ID)) {
      await (await ref('session',id)).take();
      return cookie(reply(403,'Đã thu hồi quyền.'),sid,'',0);
    }
    if(path==='/admin/') return screen(true);
    return Response.json({environment:'staging',appID:Number(env.GITHUB_APP_ID),repository,
      repositoryID:repoID,repositoryCount:1,access:'selected',userID,permissions:{contents:'write',actions:'read',metadata:'read'},
      checkedAt:new Date().toISOString(),expiresAt:new Date(session.until).toISOString(),publishing:false},{headers:secure});
  }
  return reply(404,'Không có chức năng này.');
}

export async function safeHandle(request,env) {
  try {return await handle(request,env)}
  catch {return reply(503,'Không xác minh được phiên. Thử lại sau.')}
}
