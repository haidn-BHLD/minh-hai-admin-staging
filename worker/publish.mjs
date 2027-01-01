// Only two reviewed Git trees are usable in the isolated publication rehearsal.
import {baseline,originalTree,sampleTree,initial,changed,image} from './fixtures.mjs';
const repo='haidn-BHLD/minh-hai-admin-staging';
const api='https://api.github.com';
const rest=api+'/repos/'+repo;
const pages='https://haidn-bhld.github.io/minh-hai-admin-staging/';
const branch='content-staging';
const query=`query {
  repository(owner:"haidn-BHLD",name:"minh-hai-admin-staging") {
    trusted:ref(qualifiedName:"refs/heads/staging"){target{oid}}
    candidate:ref(qualifiedName:"refs/heads/content-staging"){
      target{oid ... on Commit {tree{oid} parents(first:1){totalCount nodes{oid tree{oid}}}}}
    }
  }
}`;
const mutation=`mutation Publish($input:CreateCommitOnBranchInput!){
  createCommitOnBranch(input:$input){commit{oid tree{oid} parents(first:1){totalCount nodes{oid}}}}
}`;
const oid=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
class Stop extends Error {
  constructor(status,message){super(message);this.status=status}
}
function check(ok,msg='Phiên bản nguồn đã thay đổi ngoài phạm vi thử. Đã khóa thao tác ghi.',status=409){
  if(!ok) throw new Stop(status,msg);
}
async function request(url,access,body){
  const headers={Accept:'application/vnd.github+json','User-Agent':'MH-Admin-Staging'};
  if(access)headers.Authorization='Bearer '+access;
  if(body)headers['Content-Type']='application/json';
  const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(6500),headers,
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  if(res.status===429 || (res.status===403&&(res.headers.has('retry-after')||res.headers.get('x-ratelimit-remaining')==='0')))
    throw new Stop(429,'Đã chạm hạn mức. Chờ một phút rồi kiểm tra trạng thái trước khi thử lại.');
  check(res.ok,[401,403].includes(res.status)?'GitHub từ chối quyền. Kiểm tra phiên và quyền của ứng dụng.':'Dịch vụ chưa phản hồi thành công. Kiểm tra lại trạng thái.',502);
  return res;
}
async function graph(access,query,variables){
  const data=await (await request(api+'/graphql',access,{query,variables})).json();
  check(!data.errors && data.data,'GitHub chưa xác nhận thao tác. Kiểm tra quyền, SHA gốc và trạng thái trước khi thử lại.');
  return data.data;
}
async function head(access){
  const data=(await graph(access,query,{})).repository;
  const c=data?.candidate?.target;
  check(data?.trusted?.target?.oid===baseline && oid(c?.oid) && [originalTree,sampleTree].includes(c.tree?.oid));
  const sample=c.tree.oid===sampleTree;
  const prev=c.parents.nodes[0];
  if(c.oid!==baseline)check(c.parents.totalCount===1&&oid(prev?.oid)&&prev.tree.oid===(sample?originalTree:sampleTree));
  return {sha:c.oid,parent:prev?.oid,sample};
}
async function live(){
  const key='?v='+Date.now();
  const meta=await (await request(pages+'version.json'+key)).json();
  check(meta.environment==='staging'&&oid(meta.sha)&&meta.trusted_sha===baseline&&typeof meta.image==='boolean');
  const html=await (await request(pages+'index.html'+key)).arrayBuffer();
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',html));
  const digest=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const text=new TextDecoder().decode(html);
  check(meta.html_sha256===digest && text.includes('<code>'+meta.sha+'</code>') &&
    text.includes('<img src="sample.png"')===meta.image &&
    text.includes(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(meta.image?changed:initial),x=>x.charCodeAt(0)))).description),
    'HTML và phiên bản chưa đồng bộ. Hãy kiểm tra lại sau.',503);
  if(meta.image){
    const png=new Uint8Array(await (await request(pages+'sample.png'+key)).arrayBuffer());
    check(png.length===atob(image).length&&btoa(String.fromCharCode(...png))===image,'Ảnh đang phục vụ chưa khớp bản dựng.',503);
  }
  return meta;
}
async function workflow(access,sha){
  const event=sha===baseline?'push':'repository_dispatch';
  const runs=await (await request(rest+'/actions/workflows/pages.yml/runs?event='+event+'&branch=staging&per_page=30',access)).json();
  const run=runs.workflow_runs.find(x=>x.head_sha===baseline&&x.display_title==='Studio '+sha&&x.event===event);
  if(!run)return 'missing';
  if(run.status==='completed')return run.conclusion==='success'?'success':'failed';
  if(run.status!=='in_progress')return 'queued';
  check(Number.isSafeInteger(run.id));
  const {jobs}=await (await request(rest+'/actions/runs/'+run.id+'/jobs',access)).json();
  return jobs.some(j=>j.name==='deploy'&&j.status==='in_progress')?'deploy':'build';
}
const statusLabel={
  missing:'Chưa thấy lượt chạy Actions tương ứng.',queued:'Đang chờ GitHub Actions.',
  build:'Đang kiểm tra và dựng trang.',deploy:'Đang triển khai Pages.',
  failed:'Kiểm tra hoặc triển khai thất bại.',success:'Actions thành công. Đang chờ đối chiếu Pages.'
};
function view(c,serving,status){
  const same=serving.sha===c.sha&&serving.image===c.sample;
  const verified=same&&status==='success';
  const retry=!same&&serving.sha===c.parent&&serving.image!==c.sample&&['failed','missing'].includes(status);
  const mode=verified?(c.sample?'restore':'publish'):retry?'retry':null;
  const title=verified?(c.sha===baseline?'Bản nền đã xác minh':c.sample?'Website thử đã cập nhật':'Đã khôi phục dữ liệu mẫu'):statusLabel[status];
  const note=mode==='publish'?'Đổi mô tả thành “Bản thử xuất bản nội dung và ảnh từ Minh Hải Admin Studio.” và thêm ảnh mẫu PNG 96 × 64.':
    mode==='restore'?'Đưa mô tả về bản nền và gỡ ảnh thử bằng một commit mới.':
    mode==='retry'?'Chỉ yêu cầu chạy lại kiểm tra và triển khai SHA hiện tại. Không tạo thêm commit.':'';
  const button={restore:'Xác nhận khôi phục mẫu',publish:'Xác nhận xuất bản thử',retry:'Chạy lại kiểm tra và triển khai'};
  return {mode,html:`<h2>${title}</h2><p>Commit trên GitHub<br><code>${c.sha}</code></p>
    <p>Phiên bản đang phục vụ<br><code>${serving.sha}</code></p>
    ${mode?`<p>${note}</p><form action="/api/publish" method="post">
    <input type="hidden" name="base" value="${c.sha}"><input type="hidden" name="mode" value="${mode}">
    <button>${button[mode]}</button></form>`:''}
    <a href="/admin/publish">Kiểm tra trạng thái</a> · <a rel="noreferrer" target="_blank" href="${pages}">Mở trang thử</a>`};
}
function changes(restore){
  const path='assets/products/sample.png';
  const additions=[{path:'data/site.json',contents:restore?initial:changed}];
  if(!restore)additions.push({path,contents:image});
  return restore?{additions,deletions:[{path}]}:{additions};
}
export async function publishing(req,access,active,claim){
  let committed='';
  try {
    const write=req.method==='POST';
    let input;
    if(write){
      check(req.headers.get('content-type')?.split(';')[0]==='application/x-www-form-urlencoded'&&
        /^[1-9]\d{0,2}$/.test(req.headers.get('content-length')||'')&&Number(req.headers.get('content-length'))<=100,
        'Yêu cầu không đúng định dạng.',400);
      input=/^base=([0-9a-f]{40})&mode=(publish|restore|retry)$/.exec(await req.text());
      check(input,'Chỉ chấp nhận thao tác thử có sẵn.',400);
    }
    const c=await head(access);
    if(write)check(input[1]===c.sha,'Bản gốc đã đổi. Mở lại bản xem trước để kiểm tra.');
    const [serving,status]=await Promise.all([live(),workflow(access,c.sha)]);
    const {mode,html}=view(c,serving,status);
    if(!write)return {status:200,html};
    check(mode&&mode===input[2],'Thao tác không phù hợp với phiên bản hoặc trạng thái đang chạy.');
    check(await claim(),'Đang xử lý một yêu cầu. Hãy kiểm tra trạng thái trước khi thử lại.',429);
    check(await active(),'Phiên đã hết hạn.',401);
    let base=c.parent;
    if(mode!=='retry'){
      base=c.sha;
      const payload={branch:{repositoryNameWithOwner:repo,branchName:branch},expectedHeadOid:base,
        message:{headline:c.sample?'Restore isolated fixture':'Publish isolated fixture'},fileChanges:changes(c.sample)};
      const result=(await graph(access,mutation,{input:payload})).createCommitOnBranch?.commit;
      check(oid(result?.oid)&&result.parents.totalCount===1&&result.parents.nodes[0].oid===base&&
        result.tree.oid===(c.sample?originalTree:sampleTree),'Chưa xác minh được commit. Kiểm tra lại trạng thái.');
      committed=result.oid;
    } else committed=c.sha;
    check(await active(),'Phiên đã hết hạn.',401);
    const res=await request(rest+'/dispatches',access,{event_type:'studio-content',client_payload:{sha:committed,base}});
    check(res.status===204,'Chưa xác nhận được yêu cầu triển khai.');
    return {status:202,html:'<h2>Đã commit lên GitHub</h2><code>'+committed+'</code><p>Đã gửi yêu cầu kiểm tra. Chưa xác nhận website cập nhật.</p>'};
  } catch(e) {
    const note=e instanceof Stop?e.message:'Không nhận được xác nhận. Hãy kiểm tra trạng thái trước khi gửi lại.';
    return {status:e instanceof Stop?e.status:503,html:(committed?'<p>Đã commit <code>'+committed+'</code>. Chưa xác nhận triển khai.</p>':'')+'<p>'+note+'</p>'};
  }
}
