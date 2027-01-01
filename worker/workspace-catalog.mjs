import {githubWorkspace,GitHubUnavailable} from "./workspace-github.mjs";
import {PublicationConflict,publishWorkspace,workspaceJSON} from "../lib/publishing.mjs";
import {check,maxJSON,validateJSON,validateSnapshot} from "../lib/snapshot.mjs";

import {encodedMediaLimit,workspaceImage} from "./workspace-media.mjs";

const maxBody=3*maxJSON+2*encodedMediaLimit+4096;
const files=["products","categories"];
const sha=value=>typeof value==="string"&&/^[a-f0-9]{40}$/.test(value);
const data=(object,status=200)=>({data:object,status});
function equivalent(left,right){
  if(left===right)return true;
  if(!left||!right||typeof left!=="object"||typeof right!=="object"||Array.isArray(left)!==Array.isArray(right))return false;
  if(Array.isArray(left))return left.length===right.length&&left.every((item,i)=>equivalent(item,right[i]));
  const keys=Object.keys(left);
  return keys.length===Object.keys(right).length&&keys.every(k=>Object.hasOwn(right,k)&&equivalent(left[k],right[k]));
}
export function catalogEdits(draft,previous){
  return new Map(files.filter(kind=>!equivalent(draft[kind],previous[kind]))
    .map(kind=>["data/"+kind+".json",workspaceJSON({[kind]:draft[kind]})]));
}
async function readRequest(req,siteMode,mediaOnly){
  const length=Number(req.headers.get("content-length"));
  check(req.headers.get("content-type")?.split(";")[0]==="application/json"&&Number.isSafeInteger(length)&&length>0&&length<=maxBody,
    "Bản nháp vượt giới hạn hoặc định dạng không đúng.");
  const reader=req.body?.getReader();
  check(reader,"Thiếu dữ liệu bản nháp.");
  let size=0;
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const parts=[];
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      check(size<=maxBody,"Bản nháp vượt giới hạn.");
      parts.push(decoder.decode(value,{stream:true}));
    }
    parts.push(decoder.decode());
  } finally {await reader.cancel();}
  const input=JSON.parse(parts.join(""));
  check(input&&typeof input==="object"&&!Array.isArray(input),"Thiếu dữ liệu bản nháp.");
  const {media=[],...draft}=input;
  validateJSON(draft);
  check(Array.isArray(media)&&media.length<=2,"Tối đa hai ảnh mới mỗi lần xuất bản.");
  if(mediaOnly){
    check(Object.keys(draft).length===1&&sha(draft.base)&&media.length===1,"Cần SHA gốc và một ảnh.");
    return {...draft,media};
  }
  const combined=files.some(kind=>Object.hasOwn(draft||{},kind));
  check(draft&&sha(draft.base)&&(siteMode
    ?(draft.site&&typeof draft.site==="object"&&!Array.isArray(draft.site)&&
       (combined?Object.keys(draft).length===4&&files.every(kind=>Array.isArray(draft[kind])):Object.keys(draft).length===2))
    :Object.keys(draft).length===3&&files.every(f=>Array.isArray(draft[f]))),
    "Cần đủ SHA gốc, sản phẩm và danh mục.");
  return {...draft,media};
}

export async function catalogRequest(req,env,access,active,claim){
  const path=new URL(req.url).pathname;
  try {
    const siteMode=path.startsWith("/api/workspace/site");
    const mediaOnly=path==="/api/workspace/media/check";
    const draft=req.method==="POST"?await readRequest(req,siteMode,mediaOnly):null;
    const branch=githubWorkspace(access,env.WORKSPACE_GATE_SHA);
    const head=await branch.readHead();
    if(draft&&draft.base!==head)throw new PublicationConflict();
    const [manifest,run]=await Promise.all([branch.served(),branch.history(head)]);
    if(head!==manifest.sha||run?.conclusion!=="success")
      return data({message:"Đang chờ bản triển khai hiện tại. Mở trang trạng thái để kiểm tra."},409);
    const current=await branch.readSnapshot(head);
    const previous=await validateSnapshot(current);
    if(!draft){
      const media=Object.keys(manifest.media||{}).filter(path=>current.has(path)&&!path.endsWith(".vtt"));
      const mediaSizes=Object.fromEntries(media.map(path=>[path,current.get(path).byteLength]));
      return data({base:head,products:previous.products,categories:previous.categories,site:previous.site,media,mediaSizes});
    }
    if(mediaOnly){
      const image=await workspaceImage(draft.media[0]);
      return data({base:head,path:image.path,type:image.type,existing:current.has(image.path)});
    }
    const edits=siteMode&&!Object.hasOwn(draft,"products")?new Map():catalogEdits(draft,previous);
    if(siteMode&&!equivalent(draft.site,previous.site))edits.set("data/site.json",workspaceJSON(draft.site));
    const references=new Set();
    function collect(value){
      if(typeof value==="string")references.add(value.replace(/^\//,""));
      else if(value&&typeof value==="object")Object.values(value).forEach(collect);
    }
    if(draft.media.length)collect([draft.site,draft.products,draft.categories]);
    for(const entry of draft.media){
      const image=await workspaceImage(entry);
      check(references.has(image.path),"Ảnh mới chưa được dùng.");
      if(!current.has(image.path))edits.set(image.path,image.bytes);
    }
    check(new Set([...current.keys(),...edits.keys()]).size<=18,"Snapshot staging tối đa 18 tệp nội dung.");
    if(!edits.size)return data({message:"Bản nháp trùng dữ liệu đang phục vụ."},422);
    if(path.endsWith("/check")){
      const staged=new Map([...current,...edits]);
      await validateSnapshot(staged,previous);
      return data({base:head,products:(draft.products||previous.products).length,categories:(draft.categories||previous.categories).length,paths:[...edits.keys()],valid:true});
    }
    if(!await claim())return data({message:"Vui lòng đợi một phút giữa các thao tác ghi."},429);
    const readSnapshot=branch.readSnapshot;
    branch.readSnapshot=revision=>revision===head?current:readSnapshot(revision);
    const result=await publishWorkspace(branch,{base:head,edits,active});
    return data(result,202);
  } catch(error){
    if(error instanceof PublicationConflict)return data({message:"SHA gốc đã thay đổi. Bản nháp vẫn được giữ."},409);
    if(error instanceof GitHubUnavailable)return data({message:"GitHub hoặc Pages chưa phản hồi. Kiểm tra trạng thái trước khi thử lại."},503);
    if(error instanceof SyntaxError)return data({message:"Định dạng bản nháp không hợp lệ."},422);
    return data({message:"Bản nháp chưa đạt kiểm tra dữ liệu hoặc không có thay đổi."},422);
  }
}
