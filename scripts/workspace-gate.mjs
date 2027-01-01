// Execute from a trusted checkout. Never load modules or run code from a content revision.
import {execFileSync} from "node:child_process";
import {allowedPath,fileLimit,maxTotal,validateSnapshot,check} from "../lib/snapshot.mjs";
const sha=/^[0-9a-f]{40}$/;
const git=(...args)=>execFileSync("git",args,{maxBuffer:4*1024*1024});
const read=(...args)=>git(...args).toString("utf8").trim();
function entries(revision){
  check(read("cat-file","-t",revision)==="commit","SHA không trỏ tới commit.");
  const paths=new Map();
  const decoder=new TextDecoder("utf-8",{fatal:true});
  for(const entry of decoder.decode(git("ls-tree","-r","-z",revision)).split("\0").filter(Boolean)){
    const tab=entry.indexOf("\t");
    const [mode,type,oid]=entry.slice(0,tab).split(" ");
    paths.set(entry.slice(tab+1),{mode,type,oid});
  }
  return paths;
}
function files(tree) {
  const output=new Map();
  let total=0;
  for(const [path,entry] of tree) if(allowedPath(path)){
    check(entry.mode==="100644"&&entry.type==="blob","Chỉ chấp nhận tệp nội dung thông thường.");
    const limit=fileLimit(path);
    const size=Number(read("cat-file","-s",entry.oid));
    total+=size;
    check(size<=limit&&total<=maxTotal,"Tệp Git vượt giới hạn.");
    check(output.size<64,"Quá nhiều tệp.");
    output.set(path,git("cat-file","blob",entry.oid));
  }
  return output;
}
export async function readWorkspace(revision,previous){
  check(typeof revision==="string"&&sha.test(revision),"SHA không hợp lệ.");
  const input=files(entries(revision));
  return {...await validateSnapshot(input,previous),files:input};
}

export async function verifyRevision(trusted,base,candidate) {
  check([trusted,base,candidate].every(x=>typeof x==="string"&&sha.test(x)),"SHA không hợp lệ.");
  check(read("rev-list","--parents","-n","1",candidate)===candidate+" "+base,"Ứng viên không có đúng SHA cha.");
  const trustedTree=entries(trusted), baseTree=entries(base), candidateTree=entries(candidate);
  function compare(a,b){
    for(const path of new Set([...a.keys(),...b.keys()])){
      const before=a.get(path),after=b.get(path);
      if(before?.oid===after?.oid&&before?.mode===after?.mode) continue;
      check(allowedPath(path),"Thay đổi tệp ngoài phạm vi.");
    }
  }
  compare(trustedTree,baseTree);
  compare(trustedTree,candidateTree);
  const previous=await validateSnapshot(files(baseTree));
  const input=files(candidateTree);
  return {...await validateSnapshot(input,previous),files:input};
}
if(process.argv[1]?.endsWith("/workspace-gate.mjs")){
  try {await verifyRevision(...process.argv.slice(2)); console.log("Workspace content gate PASS");}
  catch {console.error("Workspace content gate rejected the revision.");process.exitCode=1;}
}
