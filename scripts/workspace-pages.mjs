import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {verifyRevision,readWorkspace} from "./workspace-gate.mjs";
const read=(...args)=>execFileSync("git",args,{maxBuffer:4*1024*1024});
const sha=/^[0-9a-f]{40}$/;
const env=process.env;
const trusted=env.GITHUB_SHA;
if(env.GITHUB_REPOSITORY!=="haidn-BHLD/minh-hai-admin-staging" ||
   env.GITHUB_REF!=="refs/heads/staging" || !sha.test(trusted||"") ||
   read("rev-parse","origin/staging").toString().trim()!==trusted)throw Error("Untrusted checkout.");
const publishing=env.GITHUB_EVENT_NAME==="repository_dispatch";
const revision=publishing?env.CANDIDATE:trusted;
if(!sha.test(revision||"") || (publishing
  ?read("rev-parse","origin/content-workspace").toString().trim()!==revision
  :env.GITHUB_EVENT_NAME!=="push"))throw Error("Invalid candidate.");
const data=publishing?await verifyRevision(trusted,env.BASE,revision):await readWorkspace(trusted);
const escape=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const html='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">'+
 '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src &apos;self&apos;; base-uri &apos;none&apos;; form-action &apos;none&apos;">'+
 '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Workspace staging</title>'+
 '<main><p>DỮ LIỆU TỔNG HỢP · STAGING</p><h1>'+escape(data.site.hero.title)+'</h1>'+
 '<p>'+escape(data.site.hero.description||"")+'</p><ul>'+
 data.products.map(p=>'<li>'+escape(p.name)+' · '+escape(p.description||"")+
 (p.image?'<br><img alt="" width="96" src="'+escape(p.image.replace(/^\//,""))+'">':'')+'</li>').join("")+
 '</ul><p>Phiên bản <code>'+revision+'</code></p></main></html>';
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const published={};
mkdirSync("_site",{recursive:false});
for(const [path,bytes] of data.files){
 if(path.startsWith("data/")&&path.endsWith(".json"))continue;
 const target="_site/"+path;
 mkdirSync(target.slice(0,target.lastIndexOf("/")),{recursive:true});
 writeFileSync(target,bytes,{flag:"wx"});
 published[path]=digest(bytes);
}
writeFileSync("_site/index.html",html,{flag:"wx"});
writeFileSync("_site/version.json",JSON.stringify({environment:"staging",mode:"workspace-v1",sha:revision,
 trusted_sha:trusted,html_sha256:digest(html),media:published}),{flag:"wx"});
