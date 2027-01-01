import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {validateSnapshot,allowedPath} from "../lib/snapshot.mjs";
import {verifyRevision} from "../scripts/workspace-gate.mjs";
import {sampleCatalog} from "./catalog-sample.mjs";
import {image} from "../worker/fixtures.mjs";

const png="assets/products/sample.png";
const files=()=>{
  const {products,categories}=sampleCatalog();
  const site={
    hero:{title:"Workspace thử",image:png,hotspots:[{key:"sample",x:1,y:30}]},
    about:{title:"Giới thiệu thử",images:[{image:png,alt:"Ảnh mẫu"}]},
    contact:{phone:"+12025550101",map:{visible:false}},
    header:{brand_name:"Studio thử"},showcase:{illustrations:[{key:"extra",image:png}]},
    layout:{
      shared:{sample:{id:"shared-card",type:"image",props:{src:png,alt:"Ảnh mẫu"}}},
      blocks:[{id:"main-row",type:"row",props:{flow:"auto"},children:[
        {id:"photo",type:"image",ref:"sample",responsive:{mobile:{widthMode:"fill",focalX:50}}},
        {id:"cta",type:"button",props:{text:"Xem thử",href:"/danh-muc/?category=sample"}}
      ]}],
      design:{scopes:{global:{light:{base:{accent:"#204b82"}}}}},
      consultation:{categories:{extra:{title:"Tư vấn mẫu",channel:"phone",destination:"+12025550101"}}}
    }
  };
  return new Map([["data/site.json",Buffer.from(JSON.stringify(site))],["data/products.json",Buffer.from(JSON.stringify({products}))],
    ["data/categories.json",Buffer.from(JSON.stringify({categories}))],[png,Buffer.from(image,"base64")]]);
};
function change(map,path,update){
  const value=JSON.parse(map.get(path));update(value);map.set(path,Buffer.from(JSON.stringify(value)));return map;
}
test("Workspace-compatible catalog, images, design, shared blocks and responsive overrides",async()=>{
  const result=await validateSnapshot(files());
  assert.deepEqual(result.products[0].categories,["extra"]);
  assert.equal(result.site.layout.blocks[0].children[0].ref,"sample");
});
test("referential integrity, structural allowlists, file budgets and safe links",async()=>{
  const site="data/site.json";
  const bad=[
    change(files(),site,v=>{v.hero.hotspots[0].key="unknown";}),
    change(files(),site,v=>{v.layout.blocks[0].children[0].ref="unknown";}),
    change(files(),site,v=>{v.hero.primary_cta_url="http://example.invalid";}),
    change(files(),site,v=>{v.hero.primary_cta_url="/admin/";}),
    change(files(),site,v=>{v.hero.title="<div>";}),
    change(files(),site,v=>{v.layout.blocks[0].props.css="test";}),
    change(files(),"data/categories.json",v=>{v.categories[0].parent="extra";}),
    change(files(),"data/products.json",v=>{v.products[0].categories=["missing"];}),
    files().set(png,Buffer.concat([files().get(png),Buffer.from("extra")])),
    files().set(png,Buffer.alloc(524289)),
    files().set("data/site.json",Buffer.alloc(262145)),
    files().set("data/products.json",Buffer.from('{"products":[],"__proto__":{}}'))
  ];
  const missing=files();missing.delete(png);bad.push(missing);
  for(const input of bad) await assert.rejects(validateSnapshot(input));
  for(const path of ["/data/site.json","assets/products/../test.png","assets/products/one.svg",".github/workflows/pages.yml"])
    assert.equal(allowedPath(path),false);
});
test("independent gate checks Git files, commits multi-file edits and verifies reversal",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"mh-stage-gate-")), original=process.cwd();
  const git=(...args)=>execFileSync("git",args).toString().trim();
  function put(path,body,mode="100644"){
    const blob=execFileSync("git",["hash-object","-w","--stdin"],{input:body}).toString().trim();
    git("update-index","--add","--cacheinfo",mode,blob,path);
  }
  function commit(parent){
    return git("-c","user.name=Test","-c","user.email=test@example.invalid","commit-tree",
      git("write-tree"),...(parent?["-p",parent]:[]),"-m","Synthetic Workspace revision");
  }
  try{
    process.chdir(dir);git("init","-q");
    for(const [path,body] of files())put(path,body);
    put("scripts/build.mjs","// trusted");
    const root=commit();
    const modified=change(files(),"data/site.json",v=>{v.hero.title="Phiên bản thứ hai";});
    change(modified,"data/products.json",v=>{v.products[0].description="Mô tả mới";});
    for(const [path,body] of modified)put(path,body);
    const published=commit(root);
    assert.equal((await verifyRevision(root,root,published)).site.hero.title,"Phiên bản thứ hai");
    git("read-tree",root);const reversed=commit(published);
    assert.equal((await verifyRevision(root,published,reversed)).site.hero.title,"Workspace thử");
    await assert.rejects(verifyRevision(root,root,reversed),/SHA cha/);
    put("scripts/build.mjs","// outside scope");
    await assert.rejects(verifyRevision(root,root,commit(root)),/ngoài phạm vi/);
    git("read-tree",root);put(png,Buffer.from("data/site.json"),"120000");
    await assert.rejects(verifyRevision(root,root,commit(root)),/thông thường/);
  }finally{process.chdir(original);rmSync(dir,{recursive:true,force:true});}
});

test("publication coordinator sends single compare-and-swap commit and preserves result when dispatch fails", async()=>{
  const {publishWorkspace,PublicationConflict,workspaceJSON}=await import("../lib/publishing.mjs");
  const base="a".repeat(40), result="b".repeat(40);
  let head=base, commits=0;
  const current=files();
  const repo={
    readHead:async()=>head,readSnapshot:async()=>current,
    commit:async request=>{
      assert.equal(request.base,head);
      assert.equal(request.additions.length,2);
      assert.equal(request.deletions.length,0);
      commits++;head=result;
      return result;
    },
    dispatch:async()=>{throw new Error("Unavailable");}
  };
  const site=JSON.parse(current.get("data/site.json"));
  site.hero.title="Nội dung mới";
  const catalog=JSON.parse(current.get("data/products.json"));
  catalog.products[0].description="Mô tả bản tiếp theo";
  const request={base,active:async()=>true,edits:new Map([
    ["data/site.json",workspaceJSON(site)],["data/products.json",workspaceJSON(catalog)]
  ])};
  assert.deepEqual(await publishWorkspace(repo,request),{status:"committed",sha:result,base});
  await assert.rejects(publishWorkspace(repo,request),PublicationConflict);
  assert.equal(commits,1);
});
