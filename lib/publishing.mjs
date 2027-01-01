import {allowedPath,check,validateSnapshot,VerifiedMedia} from "./snapshot.mjs";
const oid=/^[a-f0-9]{40}$/;
const encoder=new TextEncoder();

function equal(a,b){
  if(a instanceof VerifiedMedia||b instanceof VerifiedMedia)
    return a instanceof VerifiedMedia&&b instanceof VerifiedMedia&&a.oid===b.oid&&a.byteLength===b.byteLength;
  return a?.length===b?.length && a.every((byte,i)=>byte===b[i]);
}
export class PublicationConflict extends Error {}

// Adapter contract: readHead also pins the approved gate revision. commit is a
// compare-and-swap operation on one fixed content branch.
export async function publishWorkspace(repository,{base,edits,restore,active}){
  check(typeof base==="string"&&oid.test(base),"Thiếu SHA cơ sở hợp lệ.");
  check((restore===undefined)!==(edits===undefined),"Chọn chỉnh sửa hoặc khôi phục.");
  const head=await repository.readHead();
  if(head!==base) throw new PublicationConflict("Phiên bản nguồn đã đổi. Hãy tải lại trước khi ghi.");
  const current=await repository.readSnapshot(base);
  const previous=await validateSnapshot(current);
  let candidate;
  if(restore!==undefined){
    check(typeof restore==="string"&&oid.test(restore)&&await repository.isDeployedAncestor(restore,base),
      "Chỉ khôi phục phiên bản đã triển khai thuộc lịch sử được duyệt.");
    candidate=await repository.readSnapshot(restore);
  }else{
    check(edits instanceof Map&&edits.size>0&&edits.size<=64,"Số thay đổi không hợp lệ.");
    candidate=new Map(current);
    for(const [path,body] of edits){
      check(allowedPath(path),"Tệp ngoài phạm vi.");
      if(body===null) candidate.delete(path);
      else candidate.set(path,body);
    }
  }
  await validateSnapshot(candidate,previous);
  const additions=[],deletions=[];
  for(const path of new Set([...current.keys(),...candidate.keys()])){
    const before=current.get(path), after=candidate.get(path);
    if(before&&after&&equal(before,after))continue;
    if(after){
      const bytes=after instanceof VerifiedMedia?await after.read():after;
      let raw="";
      for(let offset=0;offset<bytes.length;offset+=8192)raw+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
      additions.push({path,contents:btoa(raw)});
    } else deletions.push({path});
  }
  check(additions.length+deletions.length>0,"Không có thay đổi để xuất bản.");
  check(await active(),"Phiên quản trị hết hạn.");
  if(await repository.readHead()!==base) throw new PublicationConflict("SHA đã đổi trong khi chuẩn bị commit.");
  const sha=await repository.commit({base,additions,deletions,restore:restore!==undefined});
  check(typeof sha==="string"&&oid.test(sha)&&sha!==base,"Không xác minh được SHA ứng viên.");
  // A failed dispatch must not cause the caller to resubmit the commit.
  try{
    if(!await active())return {status:"committed",sha,base};
    await repository.dispatch({sha,base});
    return {status:"queued",sha,base};
  }catch{return {status:"committed",sha,base};}
}

export function workspaceJSON(value){
  return encoder.encode(JSON.stringify(value)+"\n");
}
