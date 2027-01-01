import {catalogSlug,productSlug,productSlugAliases} from "./catalog-model.mjs";

const origin="https://workspace.invalid";
const primary=new Set(["workspace.invalid","baoholaodongminhhaitn.com","www.baoholaodongminhhaitn.com"]);
const pagesPrefix="/minh-hai-admin-staging/";
const pathKey=path=>path.replace(/\/index\.html$/,"/").replace(/\/+$/,"")||"/";

export function workspaceLinks({site,products,categories,media=new Set()}) {
  const paths=new Set(["/","/danh-muc","/san-pham","/san-pham/chi-tiet.html","/thuong-hieu"]);
  const keys=new Set();
  const productSlugs=new Set();
  const pageNames=site.layout?.pageNames||{};
  const pageSettings=site.layout?.pageSettings||{};
  const visiblePages=new Set(Object.keys(pageNames).filter(id=>pageSettings[id]?.visible!==false));
  const brandKeys=new Set(products.filter(item=>item.visible!==false).map(item=>String(item.brand||"").trim()).filter(Boolean));
  for (const profile of site.brands||[]) if(profile.visible!==false){
    paths.add("/thuong-hieu/"+profile.id);
    for(const key of [profile.id,profile.name,...(profile.aliases||[])])brandKeys.add(key);
  }
  for(const category of categories)if(category.visible!==false){
    keys.add(category.key);
    paths.add(pathKey(category.path?"/"+category.path.replace(/^\//,""):
      "/danh-muc/"+(category.slug||catalogSlug(category.name)||category.key)));
  }
  for(const product of products)if(product.visible!==false){
    for(const slug of [productSlug(product),...productSlugAliases(product)]){
      productSlugs.add(slug);
      paths.add("/san-pham/"+slug);
    }
  }
  for(const id of visiblePages)paths.add("/trang/"+id);
  function inspect(value) {
    let url;
    try { url=new URL(value,origin); } catch { return "URL không hợp lệ"; }
    if (!["https:","mailto:","tel:"].includes(url.protocol)||url.username||url.password||url.port)
      return "Giao thức URL không được hỗ trợ";
    if (url.protocol!=="https:") return "";
    let path=url.pathname;
    if (url.hostname==="haidn-bhld.github.io"&&path.startsWith(pagesPrefix))path="/"+path.slice(pagesPrefix.length);
    else if(!primary.has(url.hostname))return "";
    path=pathKey(path);
    if(/^\/(?:data\/)?assets\//.test(path))
      return media.has(path.slice(1))?"":"Tệp đích không tồn tại";
    if(!paths.has(path))return "Trang đích không tồn tại hoặc đã ẩn";
    for(const [param,values,allowedPaths] of [
      ["trang",visiblePages,["/"]],
      ["category",keys,["/danh-muc","/san-pham"]],
      ["sp",productSlugs,["/san-pham/chi-tiet.html"]],
      ["brand",brandKeys,["/san-pham"]]
    ]){
      const selections=url.searchParams.getAll(param);
      if ((param==="sp"&&allowedPaths.includes(path)&&selections.length!==1)||
        (selections.length&&(selections.length!==1||!allowedPaths.includes(path)||!values.has(selections[0]))))
        return "Định danh đích không tồn tại hoặc đã ẩn";
    }
    return "";
  }
  return {inspect};
}

export function auditWorkspaceLinks(site,inspect) {
  const issues=[];
  function walk(node,path=[]) {
    if (!node||typeof node!=="object") return;
    for(const [field,value] of Object.entries(node)){
      const current=[...path,field];
      if(typeof value==="string"&&value&&/^(?:href|url|canonical|(?:primary_|secondary_)?cta_url)$/.test(field)){
        const reason=inspect(value);
        if(reason)issues.push({field:current.join("."),target:value,reason});
      } else if(value&&typeof value==="object")walk(value,current);
    }
  }
  walk(site);
  return issues;
}
