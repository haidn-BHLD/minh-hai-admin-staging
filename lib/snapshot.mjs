import {validateCatalog} from "./catalog.mjs";
import {workspaceLinks,auditWorkspaceLinks} from "./workspace-links.mjs";
import {validateSite} from "./site.mjs";
import {validateMedia,maxMedia,maxCaption} from "./media.mjs";

export const jsonPaths=["data/site.json","data/products.json","data/categories.json"];
export const maxJSON=262144, maxTotal=2097152, maxFiles=64;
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

// Worker-only references are created from Git tree entries after trusted CI
// proves the exact source revision. JSON and Git checkout callers use bytes.
export class VerifiedMedia {
  constructor(path,oid,byteLength,download) {
    check(isMedia(path)&&/^[a-f0-9]{40}$/.test(oid)&&Number.isSafeInteger(byteLength)&&
      byteLength>0&&byteLength<=fileLimit(path)&&typeof download==="function","Blob đã kiểm tra không hợp lệ.");
    this.path=path;
    this.oid=oid;
    this.byteLength=byteLength;
    this.download=download;
    Object.freeze(this);
  }
  async read() {
    const bytes=await this.download();
    check(bytes instanceof Uint8Array&&bytes.byteLength===this.byteLength,"Blob ảnh lệch kích thước.");
    await validateMedia(this.path,bytes);
    return bytes;
  }
}

export async function validateSnapshot(files,previous) {
  check(files instanceof Map&&files.size<=maxFiles,"Số tệp vượt giới hạn.");
  let size=0;
  const data={};
  for(const [path,body] of files){
    const json=jsonPaths.includes(path);
    const known=!json&&body instanceof VerifiedMedia&&body.path===path;
    check(allowedPath(path)&&(body instanceof Uint8Array||known),"Tệp ngoài phạm vi nội dung.");
    size+=body.byteLength;
    check(size<=maxTotal&&body.byteLength>0&&body.byteLength<=fileLimit(path),"Tệp vượt giới hạn.");
    if(json)data[path.slice(5,-5)]=validateJSON(JSON.parse(decoder.decode(body)));
    else if(!known) await validateMedia(path,body);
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
  const {inspect}=workspaceLinks({site:data.site,products,categories,media:new Set(files.keys())});
  const linkIssues=auditWorkspaceLinks(data.site,inspect);
  if(previous) {
    const legacy=new Set((previous.linkIssues||[]).map(item=>JSON.stringify(item)));
    const introduced=linkIssues.find(issue=>!legacy.has(JSON.stringify(issue)));
    check(!introduced,"Liên kết nội bộ cần sửa: "+(introduced?.field||""));
  }
  return {site:data.site,products,categories,linkIssues};
}
