import {validateCatalog} from "./catalog.mjs";
import {validateSite} from "./site.mjs";
import {validateMedia,maxMedia,maxCaption} from "./media.mjs";

export const jsonPaths=["data/site.json","data/products.json","data/categories.json"];
export const maxJSON=262144, maxTotal=2097152;
const captionPath=/^(?:assets|data\/assets)\/(?:[a-z0-9_-]+\/){0,5}[a-z0-9_-]+\.vtt$/;
export const mediaPath=/^(?:assets\/(?:products|company|brand|showcase)|data\/assets\/company)\/(?:[a-z0-9_-]+\/){0,3}[a-z0-9_-]+\.(?:png|jpe?g|webp)$/;
const isMedia=path=>mediaPath.test(path)||captionPath.test(path);
export const allowedPath=path=>typeof path==="string" && path.length<=180 && !/[\x00-\x20\x7f]/.test(path) && (jsonPaths.includes(path)||isMedia(path));
export const fileLimit=path=>jsonPaths.includes(path)?maxJSON:path.endsWith(".vtt")?maxCaption:maxMedia;
const decoder=new TextDecoder("utf-8",{fatal:true});

export function check(ok,message){ if(!ok) throw new Error(message); }

export function validateJSON(value) {
  let count=0;
  function walk(v, depth) {
    check(++count<=50000&&depth<=32,"Dữ liệu lồng quá sâu hoặc quá lớn.");
    if(typeof v==="string"){
      check(v.length<=32768&&!/[<>\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/u.test(v) &&
        !/(?:javascript\s*:|vbscript\s*:|data\s*:|\bgh[pousr]_[a-z0-9]{20,}|github_pat_|-----BEGIN [A-Z ]+ KEY-----|\b(?:client_secret|access_token|password)\s*[=:])/i.test(v),"Nội dung hoặc thông tin xác thực ngoài phạm vi.");
    } else if(Array.isArray(v)) {
      for(const item of v) walk(item,depth+1);
    } else if(v!==null && typeof v==="object") {
      check(Object.getPrototypeOf(v)===Object.prototype,"Đối tượng không phải JSON.");
      for(const [key,item] of Object.entries(v)){
        check(key.length<=256 && !Object.hasOwn(Object.prototype,key) && key!=="prototype","Khóa JSON bị cấm.");
        walk(item,depth+1);
      }
    } else check(v===null||typeof v==="boolean"||Number.isFinite(v),"Giá trị JSON không hợp lệ.");
  }
  walk(value,0);
  return value;
}

function safeURL(value){
  check(typeof value==="string" && value.length>0 && value.length<=2048 &&
    !/[\x00-\x20\x7f\\<>"']/.test(value) && !/^\/\//.test(value) &&
    !/%(?![a-f0-9]{2})|%(?:0[0-9a-f]|1[0-9a-f]|25|2e|2f|5c|7f)/i.test(value) &&
    !/(?:^|\/)\.\.(?:\/|[?#]|$)/.test(value),"URL không an toàn.");
  if (/^tel:\+?[0-9]{7,15}$/.test(value) || /^mailto:[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)) return true;
  const url=new URL(value,"https://workspace.invalid/");
  check(url.protocol==="https:"&& !url.username&&!url.password&&!url.port &&
    !/^\/(?:admin|\.github|api|auth)(?:\/|$)/i.test(url.pathname),"URL ngoài phạm vi.");
  return true;
}

export async function validateSnapshot(files,previous) {
  check(files instanceof Map&&files.size<=64,"Số tệp vượt giới hạn.");
  let size=0;
  const data={};
  for(const [path,body] of files){
    check(allowedPath(path)&&body instanceof Uint8Array,"Tệp ngoài phạm vi nội dung.");
    const json=jsonPaths.includes(path);
    size+=body.length;
    check(size<=maxTotal&&body.length>0&&body.length<=fileLimit(path),"Tệp vượt giới hạn.");
    if(json)data[path.slice(5,-5)]=validateJSON(JSON.parse(decoder.decode(body)));
    else await validateMedia(path,body);
  }
  for(const kind of ["products","categories"]) {
    check(Object.keys(data[kind]||{}).length===1&&Array.isArray(data[kind][kind]),"Thiếu danh sách "+kind+".");
  }
  const ctx={url:safeURL,media(path,kind="image"){
    const normalized=path.replace(/^\//,"");
    check(isMedia(normalized)&&normalized.endsWith(".vtt")===(kind==="captions")&&files.has(normalized),"Tệp ảnh tham chiếu chưa tồn tại.");
    return true;
  }};
  const products=data.products.products, categories=data.categories.categories;
  Object.assign(ctx,validateCatalog(products,categories,ctx,previous));
  ctx.productIds=new Set(products.map(v=>v.id).filter(Boolean));
  ctx.brands=new Set(products.map(v=>v.brand));
  ctx.productRecords=products;
  validateSite(data.site,ctx);
  return {site:data.site,products,categories};
}
