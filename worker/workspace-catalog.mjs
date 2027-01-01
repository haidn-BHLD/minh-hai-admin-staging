import {githubWorkspace,GitHubUnavailable} from "./workspace-github.mjs";
import {PublicationConflict,publishWorkspace,workspaceJSON} from "../lib/publishing.mjs";
import {check,maxJSON,validateJSON,validateSnapshot} from "../lib/snapshot.mjs";

const maxBody=3*maxJSON+2048;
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
async function readRequest(req,siteMode){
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
  const draft=validateJSON(JSON.parse(parts.join("")));
  const combined=files.some(kind=>Object.hasOwn(draft||{},kind));
  check(draft&&sha(draft.base)&&(siteMode
    ?(draft.site&&typeof draft.site==="object"&&!Array.isArray(draft.site)&&
       (combined?Object.keys(draft).length===4&&files.every(kind=>Array.isArray(draft[kind])):Object.keys(draft).length===2))
    :Object.keys(draft).length===3&&files.every(f=>Array.isArray(draft[f]))),
    "Cần đủ SHA gốc, sản phẩm và danh mục.");
  return draft;
}

export async function catalogRequest(req,env,access,active,claim){
  const path=new URL(req.url).pathname;
  try {
    const siteMode=path.startsWith("/api/workspace/site");
    const draft=req.method==="POST"?await readRequest(req,siteMode):null;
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
      return data({base:head,products:previous.products,categories:previous.categories,site:previous.site,media});
    }
    const edits=siteMode&&!Object.hasOwn(draft,"products")?new Map():catalogEdits(draft,previous);
    if(siteMode&&!equivalent(draft.site,previous.site))edits.set("data/site.json",workspaceJSON(draft.site));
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
