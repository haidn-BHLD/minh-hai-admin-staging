import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname} from "node:path";
import {productSlug, productSlugAliases} from "../lib/catalog-model.mjs";
import {verifyRevision} from "./workspace-gate.mjs";

const read=(...args)=>execFileSync("git",args,{maxBuffer:4*1024*1024});
const sha=/^[0-9a-f]{40}$/;
const {GITHUB_SHA:trusted,GITHUB_REF:ref,GITHUB_REPOSITORY:repo,GITHUB_EVENT_NAME:event,BASE:base,CANDIDATE:revision}=process.env;
const contentBaseline="8bc64d139b2e087bc91c061709b7e5b5e86e3fd3";
const renderer="eb6b6514c3b53006029c26f87d075452bb50ee44";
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
const documentRoot="https://haidn-bhld.github.io"+prefix;
const escape=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const sitemap=new Set();
const audit=[];
function absolute(path) {
  const url=new URL(String(path).replace(/^\//,""),documentRoot);
  if(url.protocol!=="https:"||url.username||url.password||url.port)throw new Error("Invalid metadata link.");
  return url.href;
}
function template(section, output, options={}) {
  const {category,product,page,brand,seo={},name,description,image,structured,include=true} = options;
  const route=absolute(output.replace(/index\.html$/,""));
  const canonical=seo.canonical ? absolute(seo.canonical) : route;
  const title=(seo.title||name||"Minh Hải Studio").trim();
  const summary=(seo.description||description||"").trim();
  const share=seo.image||image;
  const metadata=[
    '<link rel="canonical" href="'+escape(canonical)+'">',
    '<meta name="description" content="'+escape(summary)+'">',
    '<meta property="og:title" content="'+escape(title)+'">',
    '<meta property="og:description" content="'+escape(summary)+'">',
    '<meta property="og:url" content="'+escape(canonical)+'">',
    share?'<meta property="og:image" content="'+escape(absolute(share))+'">':"",
    structured?'<script type="application/ld+json">'+JSON.stringify({"@context":"https://schema.org",...structured})
      .replace(/</g,"\\u003c")+'</script>':""
  ].join("");
  const attrs=Object.entries({"data-category":category,"data-product-slug":product,"data-content-page":page,"data-brand-id":brand})
    .filter(([,value])=>value).map(([key,value])=>" "+key+'="'+escape(value)+'"').join("");
  const html=source("preview-design/"+(section?section+"/":"")+"index.html").toString()
    .replace('<script src="/media-draft.js" defer></script>',"")
    .replaceAll(/(src|href)="\/(?!\/)/g,'$1="'+prefix)
    .replace(/<title>[^<]*<\/title>/,()=>'<title>'+escape(title)+'</title>'+metadata)
    .replace('data-root="/"','data-published data-root="'+prefix+'"'+attrs)
    .replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="studio-revision" content="'+revision+'">');
  if(!html.includes("data-published"))throw new Error("Invalid renderer shell.");
  write(output,html);
  if(include&&canonical===route)sitemap.add(route);
  audit.push({url:route,canonical,title,hasExplicitTitle:Boolean(seo.title),hasExplicitDescription:Boolean(seo.description),
    hasImage:Boolean(share),included:include&&canonical===route,indexable:false});
}
template("","index.html",{seo:data.site.seo,name:data.site.hero.title,description:data.site.hero.description,image:data.site.hero.image});
template("catalog","san-pham/index.html",{name:"Sản phẩm"});
template("category","danh-muc/index.html",{name:"Danh mục"});
template("product","san-pham/chi-tiet.html",{name:"Chi tiết sản phẩm",include:false});
template("brands","thuong-hieu/index.html",{name:"Thương hiệu"});
for(const category of data.categories){
  if(category.visible===false)continue;
  const path=category.path ? category.path.replace(/^\//,"").replace(/\/$/,"")
    : "danh-muc/"+(category.slug||category.key);
  if(!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/.test(path)||! /^[a-z0-9_-]+$/.test(category.key))
    throw new Error("Invalid category route.");
  template("category",path+"/index.html",{category:category.key,seo:category.seo,name:category.name,
    description:category.description,image:category.image});
}
for(const item of data.products) {
  if(item.visible===false)continue;
  const slug=productSlug(item);
  const output="san-pham/"+slug+"/index.html";
  const canonical=absolute(output.replace(/index\.html$/,""));
  const options={product:slug,seo:item.seo,name:item.name,description:item.description,image:item.image,
    structured:{"@type":"Product",name:item.name,url:canonical,
      ...(item.brand&&{brand:{"@type":"Brand",name:item.brand}}),
      ...(item.image&&{image:absolute(item.image)})}};
  template("product",output,options);
  for (const alias of productSlugAliases(item)) {
    if(alias===slug)continue;
    template("product","san-pham/"+alias+"/index.html",{
      ...options,seo:{...options.seo,canonical},include:false
    });
  }
}
for(const [id,name] of Object.entries(data.site.layout?.pageNames||{})){
  const settings=data.site.layout?.pageSettings?.[id];
  if(settings?.visible===false) continue;
  if(!/^[a-z0-9_-]+$/i.test(id))throw new Error("Invalid page route.");
  template("","trang/"+id+"/index.html",{page:id,seo:settings?.seo,name});
}
for(const profile of data.site.brands||[]) {
  if(profile.visible===false) continue;
  template("catalog","thuong-hieu/"+profile.id+"/index.html",{brand:profile.id,seo:profile.seo,name:profile.name,
    description:profile.description,image:profile.logo,
    structured:{"@type":"Brand",name:profile.name,...(profile.logo&&{logo:absolute(profile.logo)})}});
}
write("404.html",'<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Không tìm thấy trang</title><h1>Không tìm thấy trang</h1><a href="'+prefix+'">Về trang chủ</a></html>');
write("sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
  [...sitemap].sort().map(url=>"<url><loc>"+escape(url)+"</loc></url>").join("")+"</urlset>\n");
write("seo-report.json",JSON.stringify({environment:"staging",sha:revision,indexable:false,pages:audit,linkIssues:data.linkIssues}));
write("robots.txt","User-agent: *\nDisallow: /\nSitemap: "+documentRoot+"sitemap.xml\n");
writeFileSync("_site/version.json",JSON.stringify({environment:"staging",mode:"workspace-v1",sha:revision,
  trusted_sha:trusted,renderer_sha:renderer,html_sha256:hashes["index.html"],media,files:hashes}),{flag:"wx"});
