import {allowedPath,fileLimit,maxTotal,maxFiles,jsonPaths,check,VerifiedMedia} from "../lib/snapshot.mjs";
import {PublicationConflict} from "../lib/publishing.mjs";

const repo="haidn-BHLD/minh-hai-admin-staging";
const branch="content-workspace";
const api="https://api.github.com";
const repository=api+"/repos/"+repo;
const pages="https://haidn-bhld.github.io/minh-hai-admin-staging/";
const isSHA=value=>typeof value==="string"&&/^[0-9a-f]{40}$/.test(value);
export class GitHubUnavailable extends Error {}

export function githubWorkspace(access,trusted,historicalGate){
  check(!historicalGate||isSHA(historicalGate),"SHA Gate lịch sử không hợp lệ.");
  check(isSHA(trusted),"Chưa ghim Security Gate.");
  const cache=new Map();
  let remaining=39; // Reserve subrequests for authentication and session Durable Objects.
  async function send(url,body){
    check(remaining-->0,"Tác vụ vượt ngân sách yêu cầu của staging.");
    check(url.startsWith(api+"/")||url.startsWith(pages),"Đích mạng ngoài phạm vi.");
    const headers={Accept:"application/vnd.github+json","User-Agent":"Minh-Hai-Workspace-Staging"};
    if(url.startsWith(api+"/"))headers.Authorization="Bearer "+access;
    if(body)headers["Content-Type"]="application/json";
    let response;
    try{
      response=await fetch(url,{headers,redirect:"manual",signal:AbortSignal.timeout(8000),
        ...(body?{method:"POST",body:JSON.stringify(body)}:{})});
    }catch{throw new GitHubUnavailable("Dịch vụ chưa phản hồi. Hãy kiểm tra SHA trước khi thử lại.");}
    if(!response.ok)throw new GitHubUnavailable("Dịch vụ từ chối yêu cầu hoặc chưa sẵn sàng.");
    return response;
  }
  async function json(url,body){
    return (await send(url,body)).json();
  }
  async function graph(query,variables={}){
    const result=await json(api+"/graphql",{query,variables});
    if(!result.data||result.errors?.length)throw new GitHubUnavailable("GitHub chưa xác nhận thao tác.");
    return result.data;
  }
  async function headDetails(){
    const {repository:r}=await graph(`query WorkspaceRefs {
      repository(owner:"haidn-BHLD",name:"minh-hai-admin-staging"){
        gate:ref(qualifiedName:"refs/heads/staging"){target{oid ... on Commit {tree{oid}}}}
        content:ref(qualifiedName:"refs/heads/content-workspace"){target{oid ... on Commit {tree{oid} parents(first:1){totalCount nodes{oid}}}}}
      }
    }`);
    const c=r?.content?.target;
    check(r?.gate?.target?.oid===trusted&&isSHA(c?.oid),"Nhánh hoặc SHA của Security Gate đã đổi.");
    check(c.oid===trusted||c.parents?.totalCount===1,"Lịch sử ứng viên không hợp lệ.");
    const gateTree=r.gate.target.tree?.oid;
    const contentTree=c.tree?.oid;
    check(isSHA(gateTree)&&isSHA(contentTree),"Cây Git chưa xác minh.");
    return {sha:c.oid,parent:c.parents?.nodes?.[0]?.oid,baseline:contentTree===gateTree};
  }
  const historyCache=new Map();
  async function history(sha){
    check(isSHA(sha),"SHA không hợp lệ.");
    if(!historyCache.has(sha))historyCache.set(sha,(async()=>{
      const event=sha===trusted?"push":"repository_dispatch";
      const data=await json(repository+"/actions/workflows/pages.yml/runs?branch=staging&event="+event+"&per_page=40");
      return data.workflow_runs.find(run=>run.event===event&&run.head_sha===trusted&&run.display_title==="Studio "+sha);
    })());
    return historyCache.get(sha);
  }

  async function provedRevision(sha){
    if((await history(sha))?.conclusion==="success")return true;
    if(!historicalGate||historicalGate===trusted)return false;
    const event=sha===historicalGate?"push":"repository_dispatch";
    const runs=await json(repository+"/actions/workflows/pages.yml/runs?branch=staging&event="+event+"&per_page=40");
    return runs.workflow_runs.some(run=>run.event===event&&run.head_sha===historicalGate&&
      run.display_title==="Studio "+sha&&run.conclusion==="success");
  }
  async function recentDeployments(){
    const data=await json(repository+"/actions/workflows/pages.yml/runs?branch=staging&event=repository_dispatch&per_page=25");
    return data.workflow_runs.filter(run=>run.head_sha===trusted&&/^Studio [a-f0-9]{40}$/.test(run.display_title)&&
      Number.isSafeInteger(run.id)).slice(0,12).map(run=>({
        sha:run.display_title.slice(7),id:run.id,time:run.updated_at,status:run.status,conclusion:run.conclusion
      }));
  }

  async function readBlob(row) {
    if(!cache.has(row.sha))cache.set(row.sha,(async()=>{
      const blob=await json(repository+"/git/blobs/"+row.sha);
      check(blob.sha===row.sha&&blob.encoding==="base64"&&typeof blob.content==="string"&&
        blob.content.length<=Math.ceil(row.size/3)*4+Math.ceil(row.size/40)+8,"Blob Git không hợp lệ.");
      const contents=blob.content.replaceAll("\n","");
      return typeof Uint8Array.fromBase64==="function"?Uint8Array.fromBase64(contents):
        Uint8Array.from(atob(contents),character=>character.charCodeAt(0));
    })());
    const data=await cache.get(row.sha);
    check(data.length===row.size,"Blob Git lệch kích thước.");
    return data;
  }
  return {
    headDetails,history,recentDeployments,
    async readHead(){return (await headDetails()).sha;},
    async readSnapshot(sha){
      check(isSHA(sha),"SHA không hợp lệ.");
      check(await provedRevision(sha),"SHA chưa qua Security Gate đã ghim.");
      const commit=await json(repository+"/git/commits/"+sha);
      check(commit.sha===sha&&isSHA(commit.tree?.sha),"Cây Git không hợp lệ.");
      const tree=await json(repository+"/git/trees/"+commit.tree.sha+"?recursive=1");
      check(tree.sha===commit.tree.sha&&tree.truncated===false,"Danh sách Git không đầy đủ.");
      const rows=tree.tree.filter(entry=>allowedPath(entry.path));
      check(rows.length<=maxFiles,"Bản nội dung vượt giới hạn số tệp đã kiểm tra.");
      let bytes=0;
      for(const row of rows){
        bytes+=row.size;
        check(row.type==="blob"&&row.mode==="100644"&&Number.isSafeInteger(row.size)&&row.size>0&&
          row.size<=fileLimit(row.path)&&bytes<=maxTotal&&isSHA(row.sha),"Tệp Git ngoài chính sách.");
      }
      const files=new Map();
      for(const row of rows) if(!jsonPaths.includes(row.path)) {
        files.set(row.path,new VerifiedMedia(row.path,row.sha,row.size,()=>readBlob(row)));
      }
      await Promise.all(rows.filter(row=>jsonPaths.includes(row.path)).map(async row=>{
        files.set(row.path,await readBlob(row));
      }));
      return files;
    },
    async isDeployedAncestor(sha,base){
      if(!isSHA(sha)||!isSHA(base)||sha===base)return false;
      if(!await provedRevision(sha))return false;
      const comparison=await json(repository+"/compare/"+sha+"..."+base+"?per_page=1");
      return comparison.merge_base_commit?.sha===sha&&comparison.status==="ahead";
    },
    async commit({base,additions,deletions,restore}){
      check(isSHA(base)&&additions.length+deletions.length>0&&[...additions,...deletions].every(f=>allowedPath(f.path)),
        "Không thể ghi ngoài phạm vi.");
      const input={branch:{repositoryNameWithOwner:repo,branchName:branch},expectedHeadOid:base,
        message:{headline:restore?"Restore Workspace staging snapshot":"Publish Workspace staging snapshot"},
        fileChanges:{additions,deletions}};
      let data;
      try{
        data=await graph(`mutation WorkspaceCommit($input:CreateCommitOnBranchInput!){
          createCommitOnBranch(input:$input){commit{oid parents(first:1){totalCount nodes{oid}}}}
        }`,{input});
      }catch(error){
        if(await this.readHead()!==base)throw new PublicationConflict("SHA đã đổi. Kiểm tra commit hiện tại trước khi thử lại.");
        throw error;
      }
      const commit=data.createCommitOnBranch?.commit;
      check(isSHA(commit?.oid)&&commit.parents?.totalCount===1&&commit.parents.nodes[0]?.oid===base,"GitHub chưa xác nhận đúng commit.");
      return commit.oid;
    },
    async dispatch({base,sha}){
      check(isSHA(base)&&isSHA(sha),"SHA yêu cầu không hợp lệ.");
      const head=await headDetails();
      check(head.sha===sha&&head.parent===base,"Yêu cầu không khớp đầu nhánh và SHA cha.");
      const response=await send(repository+"/dispatches",{event_type:"studio-workspace",client_payload:{base,sha}});
      check(response.status===204,"GitHub chưa xác nhận yêu cầu triển khai.");
    },
    async seoReport(manifest){
      const expected=manifest.files?.["seo-report.json"];
      check(/^[a-f0-9]{64}$/.test(expected||""),"Bản Pages chưa có báo cáo SEO đã xác minh.");
      const response=await send(pages+"seo-report.json?check="+Date.now());
      const limit=1048576;
      const reader=response.body?.getReader();
      check(reader,"Không đọc được báo cáo SEO.");
      const chunks=[];
      let size=0;
      try {
        for(;;){
          const {done,value}=await reader.read();
          if(done)break;
          size+=value.length;
          if(size>limit){
            await reader.cancel();
            check(false,"Báo cáo SEO vượt giới hạn.");
          }
          chunks.push(value);
        }
      }finally{reader.releaseLock();}
      const bytes=new Uint8Array(size);
      let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
      const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,0)).join("");
      check(actual===expected,"Báo cáo SEO không khớp checksum của Pages.");
      const report=JSON.parse(new TextDecoder().decode(bytes));
      check(report.environment==="staging"&&report.sha===manifest.sha&&Array.isArray(report.pages)&&Array.isArray(report.linkIssues),
        "Báo cáo SEO không khớp phiên bản đang phục vụ.");
      return report;
    },
    async served(){
      const stamp="?check="+Date.now();
      const manifest=await json(pages+"version.json"+stamp);
      check(manifest.environment==="staging"&&manifest.mode==="workspace-v1"&&manifest.trusted_sha===trusted&&
        isSHA(manifest.sha)&&/^[a-f0-9]{64}$/.test(manifest.html_sha256),"Pages chưa phục vụ bản từ Security Gate hiện hành.");
      const response=await send(pages+"index.html"+stamp);
      const html=await response.arrayBuffer();
      check(html.byteLength<=524288,"HTML staging vượt giới hạn.");
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",html)),v=>v.toString(16).padStart(2,"0")).join("");
      const document=new TextDecoder().decode(html);
      const marker=manifest.renderer_sha
        ? '<meta name="studio-revision" content="'+manifest.sha+'">'
        : "<code>"+manifest.sha+"</code>";
      check(hash===manifest.html_sha256&&document.includes(marker),
        "HTML và thông tin phiên bản chưa đồng bộ.");
      return manifest;
    }
  };
}
