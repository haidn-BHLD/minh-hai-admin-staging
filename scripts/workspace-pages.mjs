import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname} from "node:path";
import {verifyRevision} from "./workspace-gate.mjs";

const read=(...args)=>execFileSync("git",args,{maxBuffer:4*1024*1024});
const sha=/^[0-9a-f]{40}$/;
const {GITHUB_SHA:trusted,GITHUB_REF:ref,GITHUB_REPOSITORY:repo,GITHUB_EVENT_NAME:event,BASE:base,CANDIDATE:revision}=process.env;
const contentBaseline="8bc64d139b2e087bc91c061709b7e5b5e86e3fd3";
const renderer="caa3fef653073e62c49f549988259ef9b0c0105d";
const prefix="/minh-hai-admin-staging/";
const head=name=>read("rev-parse","origin/"+name).toString().trim();
if(repo!=="haidn-BHLD/minh-hai-admin-staging"||ref!=="refs/heads/staging"||event!=="repository_dispatch"||
  ![trusted,base,revision].every(value=>sha.test(value||""))||head("staging")!==trusted||head("content-workspace")!==revision)
  throw new Error("Untrusted checkout or candidate.");

const data=await verifyRevision(contentBaseline,base,revision);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const hashes={};
function write(path,bytes){
  const target="_site/"+path;
  mkdirSync(dirname(target),{recursive:true});
  writeFileSync(target,bytes,{flag:"wx"});
  hashes[path]=digest(bytes);
}
function source(path){
  return read("show",renderer+":workspace-assets/"+path);
}
const media={};
mkdirSync("_site");
for(const [path,bytes] of data.files){
  write(path,bytes);
  if(!path.endsWith(".json"))media[path]=hashes[path];
}
for(const path of [
  "assets/fonts/OFL.txt","assets/fonts/be-bold.ttf","assets/fonts/be-regular.ttf",
  "styles.css","foundation.css","design-system.css","home-showcase.css","studio-layout.css","studio-components.css",
  "catalog-model.mjs","preview-foundation.js","preview-site.js","preview-script.js","preview-category-page.js",
  "preview-product-detail.js","preview-brands.js","theme.js","studio-layout.js","studio-components.js",
  "home-showcase.js","design-system.js"
])write(path,source(path));

const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' https:; frame-src https://www.google.com https://maps.google.com; base-uri 'none'; form-action 'none'; object-src 'none'";
function template(section, output, category){
  const html=source("preview-design/"+(section?section+"/":"")+"index.html").toString()
    .replace('<script src="/media-draft.js" defer></script>',"")
    .replaceAll(/(src|href)="\/(?!\/)/g,'$1="'+prefix)
    .replace('data-root="/"','data-published data-root="'+prefix+'"'+(category?' data-category="'+category+'"':""))
    .replace("<meta charset=\"utf-8\">",'<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="studio-revision" content="'+revision+'">');
  if(!html.includes("data-published"))throw new Error("Invalid renderer shell.");
  write(output,html);
}
template("","index.html");
template("catalog","san-pham/index.html");
template("category","danh-muc/index.html");
template("product","san-pham/chi-tiet.html");
template("brands","thuong-hieu/index.html");
for(const category of data.categories){
  if(!category.path)continue;
  const path=category.path.replace(/^\//,"").replace(/\/$/,"");
  if(!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(path)||! /^[a-z0-9_-]+$/.test(category.key))
    throw new Error("Invalid category route.");
  template("category",path+"/index.html",category.key);
}
writeFileSync("_site/version.json",JSON.stringify({environment:"staging",mode:"workspace-v1",sha:revision,
  trusted_sha:trusted,renderer_sha:renderer,html_sha256:hashes["index.html"],media,files:hashes}),{flag:"wx"});
