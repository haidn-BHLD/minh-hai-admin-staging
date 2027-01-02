import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {catalogEdits,catalogRequest} from "../worker/workspace-catalog.mjs";
import {workspacePublishing} from "../worker/workspace-publish.mjs";
import {sampleCatalog} from "./catalog-sample.mjs";
import {image} from "../worker/fixtures.mjs";

test("staging adapter validates snapshot, commits with CAS, separates served and committed SHA, and restores",async t=>{
  const trusted="1".repeat(40), changed="2".repeat(40), restored="3".repeat(40);
  const {products,categories}=sampleCatalog();
  const base=new Map(Object.entries({
    "data/site.json":Buffer.from(JSON.stringify({hero:{title:"Thử Workspace"},about:{title:"Giới thiệu"},contact:{phone:"+12025550101"}})),
    "data/products.json":Buffer.from(JSON.stringify({products})),
    "data/categories.json":Buffer.from(JSON.stringify({categories})),
    "assets/products/sample.png":Buffer.from(image,"base64"),
    "assets/products/poster.jpg":readFileSync(new URL("./fixtures/workspace.jpg",import.meta.url))
  }));
  // Every one of these images is still referenced. A catalog edit must not
  // download their bytes, and the candidate must keep every reference.
  const original=JSON.parse(base.get("data/site.json"));
  original.about.images=Array.from({length:24},(_,i)=>({image:"assets/products/in-use-"+i+".png",alt:"Ảnh "+i}));
  for(const item of original.about.images) base.set(item.image,Buffer.from(image,"base64"));
  base.set("data/site.json",Buffer.from(JSON.stringify(original)));
  const snapshots=new Map([[trusted,base]]);
  let head=trusted, served=trusted, commits=0, calls=0, errors=0, mediaReads=0, dispatch=true, old, seoMismatch=false;
  const runs=new Set([trusted]);
  const blobs=new Map();
  const blobID=bytes=>createHash("sha1").update(bytes).digest("hex");
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    calls++;
    const u=new URL(url),p=u.pathname;
    const body=options.body&&JSON.parse(options.body);
    if(options.redirect!=="manual")errors++;
    if(u.hostname==="haidn-bhld.github.io"){
      if(options.headers.Authorization) errors++;
      const html="<code>"+served+"</code>";
      const report=JSON.stringify({environment:"staging",sha:served,indexable:false,pages:[],linkIssues:[]});
      if(p.endsWith("/seo-report.json"))return new Response(seoMismatch?report+" ":report);
      if(p.endsWith("version.json"))return Response.json({files:{"seo-report.json":createHash("sha256").update(report).digest("hex")},environment:"staging",mode:"workspace-v1",trusted_sha:trusted,sha:served,media:{"assets/products/sample.png":"mock","assets/products/poster.jpg":"mock"},
        html_sha256:createHash("sha256").update(html).digest("hex")});
      return new Response(html);
    }
    if(u.hostname!=="api.github.com"||options.headers.Authorization!=="Bearer test-fixture")errors++;
    if(p==="/graphql"){
      if(!body.variables.input)return Response.json({data:{repository:{gate:{target:{oid:trusted,tree:{oid:trusted}}},
        content:{target:{oid:head,tree:{oid:head===restored?trusted:head},parents:{totalCount:1,nodes:[{oid:old}]}}}}}});
      const input=body.variables.input;
      assert.deepEqual(input.branch,{repositoryNameWithOwner:"haidn-BHLD/minh-hai-admin-staging",branchName:"content-workspace"});
      assert.equal(input.expectedHeadOid,head);
      assert.equal(input.fileChanges.additions.length,3);
      const next=new Map(snapshots.get(head));
      for(const edit of input.fileChanges.additions)next.set(edit.path,Buffer.from(edit.contents,"base64"));
      const after=commits++===0?changed:restored;
      snapshots.set(after,next);old=head;head=after;
      return Response.json({data:{createCommitOnBranch:{commit:{oid:head,parents:{totalCount:1,nodes:[{oid:old}]}}}}});
    }
    if(p.includes("/git/commits/")){
      const sha=p.split("/").at(-1);
      return Response.json({sha,tree:{sha}});
    }
    if(p.includes("/git/trees/")){
      const sha=p.split("/").at(-1);
      const tree=[...snapshots.get(sha)].map(([path,b])=>{
        const oid=blobID(b);blobs.set(oid,b);
        return {path,sha:oid,type:"blob",mode:"100644",size:b.length};
      });
      return Response.json({sha,truncated:false,tree});
    }
    if(p.includes("/git/blobs/")){
      const sha=p.split("/").at(-1);
      if(sha===blobID(Buffer.from(image,"base64"))||sha===blobID(base.get("assets/products/poster.jpg")))mediaReads++;
      const content=blobs.get(sha).toString("base64");
      return Response.json({sha,encoding:"base64",content});
    }
    if(p.endsWith("/runs")){
      const event=u.searchParams.get("event");
      return Response.json({workflow_runs:[...runs].map(sha=>({head_sha:trusted,display_title:"Studio "+sha,status:"completed",conclusion:"success",
        event:sha===trusted?"push":"repository_dispatch"})).filter(run=>run.event===event)});
    }
    if(p.includes("/compare/"))return Response.json({merge_base_commit:{sha:trusted},status:"ahead"});
    assert.equal(p,"/repos/haidn-BHLD/minh-hai-admin-staging/dispatches");
    assert.deepEqual(body,{event_type:"studio-workspace",client_payload:{base:old,sha:head}});
    if(!dispatch) return new Response(null,{status:503});
    runs.add(head);return new Response(null,{status:204});
  });
  const ui=(mode,baseSha)=> {
    const body=mode?"base="+baseSha+"&mode="+mode:undefined;
    return workspacePublishing(new Request("https://staging.invalid/",body?{method:"POST",body,
      headers:{"Content-Type":"application/x-www-form-urlencoded","Content-Length":String(body.length)}}:undefined),
      {WORKSPACE_GATE_SHA:trusted},"test-fixture",async()=>true,async()=>true);
  };
  assert.match((await ui()).html,/Xuất bản dữ liệu thử/);
  dispatch=false;
  assert.match((await ui("publish",trusted)).html,/chưa gửi được yêu cầu/);
  assert.equal((await ui("publish",trusted)).status,409);
  assert.match((await ui()).html,/Gửi lại đúng commit/);
  dispatch=true;
  assert.equal((await ui("retry",changed)).status,202);
  assert.equal(commits,1);
  assert.doesNotMatch((await ui()).html,/Khôi phục phiên bản trước/);
  served=changed;
  assert.match((await ui()).html,/Khôi phục phiên bản trước/);
  const catalog=await catalogRequest(new Request("https://staging.invalid/api/workspace/catalog"),{WORKSPACE_GATE_SHA:trusted},"test-fixture",()=>true,()=>true);
  assert.equal(catalog.status,200);
  assert.equal(catalog.data.base,changed);
  assert.equal(catalog.data.products.length,1);
  assert.equal(catalog.data.site.about.images.length,24);
  assert.equal(mediaReads,0);
  const seo=()=>catalogRequest(new Request("https://staging.invalid/api/workspace/seo"),
    {WORKSPACE_GATE_SHA:trusted},"test-fixture",()=>true,()=>true);
  const seoResult=await seo();
  assert.equal(seoResult.status,200);
  assert.equal(seoResult.data.sha,changed);
  seoMismatch=true;
  assert.equal((await seo()).status,422);
  seoMismatch=false;
  const post=async draft=>catalogRequest(new Request("https://staging.invalid/api/workspace/catalog/check",{method:"POST",
    headers:{"Content-Type":"application/json","Content-Length":String(Buffer.byteLength(JSON.stringify(draft)))},
    body:JSON.stringify(draft)}),{WORKSPACE_GATE_SHA:trusted},"test-fixture",()=>true,()=>true);
  assert.equal((await post({base:trusted,products,categories})).status,409);
  assert.equal((await post({base:changed,products,categories})).data.valid,true);
  assert.equal((await post({base:changed,products,categories:[]})).status,422);
  const validateSiteDraft=async draft=>{
    const body=JSON.stringify(draft);
    return catalogRequest(new Request("https://staging.invalid/api/workspace/site/check",{method:"POST",
      headers:{"Content-Type":"application/json","Content-Length":String(Buffer.byteLength(body))},body}),
      {WORKSPACE_GATE_SHA:trusted},"test-fixture",()=>true,()=>true);
  };
  const siteDraft={...catalog.data.site,hero:{title:"Nháp giao diện thử"}};
  assert.deepEqual((await validateSiteDraft({base:changed,site:siteDraft})).data.paths,["data/site.json"]);
  const combo=await validateSiteDraft({base:changed,site:siteDraft,products,categories});
  assert.equal(combo.data.valid,true);
  assert.ok(combo.data.paths.includes("data/site.json"));
  assert.equal((await validateSiteDraft({base:trusted,site:siteDraft})).status,409);
  assert.equal((await validateSiteDraft({base:changed,site:siteDraft,products})).status,422);
  const png={extension:"png",contents:image};
  const pngPath="assets/products/draft-"+createHash("sha256").update(Buffer.from(image,"base64")).digest("hex")+".png";
  const combined={base:changed,site:{...siteDraft,hero:{...siteDraft.hero,image:pngPath}},products,categories,media:[png]};
  const mediaCheck=await validateSiteDraft(combined);
  assert.equal(mediaCheck.status,200);
  assert.deepEqual(mediaCheck.data.paths.sort(),["data/site.json","data/products.json","data/categories.json",pngPath].sort());
  assert.equal((await validateSiteDraft({...combined,media:[{...png,extension:"jpg"}]})).status,422);
  assert.equal((await validateSiteDraft({...combined,site:siteDraft})).status,422);
  assert.equal((await validateSiteDraft({base:changed,site:siteDraft,removeMedia:["data/site.json"]})).status,422);
  const roleProtected=await validateSiteDraft({base:changed,site:siteDraft,removeMedia:["assets/products/poster.jpg"]});
  assert.equal(roleProtected.status,422);
  assert.match(roleProtected.data.message,/vẫn đang được sử dụng/);
  const badLink={...siteDraft,hero:{...siteDraft.hero,primary_cta_url:"/san-pham/khong-ton-tai/"}};
  const rejectedLink=await validateSiteDraft({base:changed,site:badLink});
  assert.equal(rejectedLink.status,422);
  assert.match(rejectedLink.data.message,/Liên kết nội bộ cần sửa/);
  const count=calls;
  assert.equal((await ui("restore",changed)).status,202);
  assert.ok(calls-count<39);
  served=restored;
  assert.match((await ui()).html,/Xuất bản dữ liệu thử/);
  assert.equal(commits,2);assert.equal(errors,0);assert.equal(mediaReads,0);
  assert.deepEqual(JSON.parse(snapshots.get(restored).get("data/site.json")),JSON.parse(base.get("data/site.json")));
});

test("staging catalog and Workspace HTML reject anonymous and cross-origin requests",async()=>{
  const {safeHandle}=await import("../worker/auth.mjs");
  const origin="https://minh-hai-admin-staging.haidn-8f7.workers.dev";
  const env={AUTH_ORIGIN:origin,GITHUB_APP_ID:"6484450",GITHUB_CLIENT_ID:"Iv23licg0xF1JRpXT4Hz",
    GITHUB_CLIENT_SECRET:"fake-local-secret",SESSIONS:{},PUBLISH_MODE:"workspace-v1",WORKSPACE_GATE_SHA:"a".repeat(40)};
  for(const path of ["/api/workspace/catalog","/admin/workspace/","/api/workspace/site","/api/workspace/seo","/preview-design/"])
    assert.equal((await safeHandle(new Request(origin+path),env)).status,401);
  const picture=await safeHandle(new Request(origin+"/data/assets/company/banner.webp"),env);
  assert.equal(picture.status,302);
  assert.equal(picture.headers.get("location"),"https://haidn-bhld.github.io/minh-hai-admin-staging/data/assets/company/banner.webp");
  assert.equal((await safeHandle(new Request(origin+"/data/site.json"),env)).status,404);
  const endpoint=origin+"/api/workspace/catalog/publish";
  for(const [requestOrigin,expected] of [[origin,401],["https://invalid.example",403]]){
    const request=new Request(endpoint,{method:"POST",headers:{Origin:requestOrigin,"Sec-Fetch-Site":"same-origin"}});
    assert.equal((await safeHandle(request,env)).status,expected);
  }
});


test("catalog publication preserves unchanged blobs despite key order and JSON formatting",()=>{
  const previous={products:[{id:"p",description:"Cũ"}],categories:[{id:"c",name:"Danh mục"}]};
  const draft={products:[{description:"Mới",id:"p"}],categories:[{name:"Danh mục",id:"c"}]};
  assert.deepEqual([...catalogEdits(draft,previous).keys()],["data/products.json"]);
  assert.equal(catalogEdits(previous,previous).size,0);
});

test("named catalog drafts preserve concurrent changes and reject overlaps",async()=>{
  const {reconcileCatalog}=await import("../workspace-assets/catalog-model.mjs");
  const base=sampleCatalog();
  const draft=structuredClone(base);
  const live=structuredClone(base);
  draft.products[0].description="Mô tả trong nháp";
  live.categories[0].name="Danh mục vừa đổi trên website";
  const clear=reconcileCatalog(base,draft,live);
  assert.equal(clear.catalog.products[0].description,"Mô tả trong nháp");
  assert.equal(clear.catalog.categories[0].name,"Danh mục vừa đổi trên website");
  live.products[0].description="Sửa từ người khác";
  const conflict=reconcileCatalog(base,draft,live);
  assert.equal(conflict.catalog,null);
  assert.equal(conflict.conflicts.length,1);
});
