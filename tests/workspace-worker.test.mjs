import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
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
  const snapshots=new Map([[trusted,base]]);
  let head=trusted, served=trusted, commits=0, calls=0, errors=0, dispatch=true, old;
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
      if(p.endsWith("version.json"))return Response.json({environment:"staging",mode:"workspace-v1",trusted_sha:trusted,sha:served,
        html_sha256:createHash("sha256").update(html).digest("hex")});
      return new Response(html);
    }
    if(u.hostname!=="api.github.com"||options.headers.Authorization!=="Bearer test-fixture")errors++;
    if(p==="/graphql"){
      if(!body.variables.input)return Response.json({data:{repository:{gate:{target:{oid:trusted}},
        content:{target:{oid:head,parents:{totalCount:1,nodes:[{oid:old}]}}}}}});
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
  assert.doesNotMatch((await ui()).html,/Khôi phục bản nền/);
  served=changed;
  assert.match((await ui()).html,/Khôi phục bản nền/);
  const count=calls;
  assert.equal((await ui("restore",changed)).status,202);
  assert.ok(calls-count<39);
  served=restored;
  assert.match((await ui()).html,/Xuất bản dữ liệu thử/);
  assert.equal(commits,2);assert.equal(errors,0);
  assert.deepEqual(JSON.parse(snapshots.get(restored).get("data/site.json")),JSON.parse(base.get("data/site.json")));
});
