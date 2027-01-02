import {githubWorkspace,GitHubUnavailable} from "./workspace-github.mjs";
import {PublicationConflict,publishWorkspace,workspaceJSON} from "../lib/publishing.mjs";
import {check} from "../lib/snapshot.mjs";

const stateLabels={
  queued:"Đang chờ GitHub Actions",
  in_progress:"Đang kiểm tra và triển khai",
  failed:"Lần kiểm tra hoặc triển khai thất bại",
  missing:"Chưa tìm thấy lần triển khai cho commit",
  success:"Actions đã hoàn tất. Đang đối chiếu Pages"
};
const heading="Workspace staging · Đã xuất bản thử";
const productDescription="Bản ghi tổng hợp đã đổi qua Admin Studio.";
const encoder=new TextDecoder("utf-8",{fatal:true});
function syntheticChange(files){
  const site=JSON.parse(encoder.decode(files.get("data/site.json")));
  const products=JSON.parse(encoder.decode(files.get("data/products.json")));
  const categories=JSON.parse(encoder.decode(files.get("data/categories.json")));
  const product=products.products.find(p=>p.id==="product-demo");
  const category=categories.categories.find(c=>c.key==="extra");
  check(product&&category,"Thiếu bản ghi tổng hợp.");
  site.hero.title=heading;
  site.hero.image="assets/products/poster.jpg";
  product.description=productDescription;
  product.image="assets/products/poster.jpg";
  category.description="Danh mục bổ sung đã cập nhật.";
  return new Map([["data/site.json",workspaceJSON(site)],["data/products.json",workspaceJSON(products)],
    ["data/categories.json",workspaceJSON(categories)]]);
}

function form(mode,base,label){
  return '<form method="post" action="/api/publish"><input type="hidden" name="base" value="'+base+
    '"><input type="hidden" name="mode" value="'+mode+'"><button>'+label+'</button></form>';
}
function html(result,head,live){
  return "<h2>"+result+"</h2><p>SHA trên GitHub<br><code>"+head+
    "</code></p><p>SHA đang phục vụ<br><code>"+live+"</code></p>";
}
export async function workspaceRecovery(env,access) {
  const branch=githubWorkspace(access,env.WORKSPACE_GATE_SHA,env.WORKSPACE_PREVIOUS_GATE_SHA);
  const [head,manifest,history]=await Promise.all([branch.headDetails(),branch.served(),branch.recentDeployments()]);
  const active=history.find(entry=>entry.sha===head.sha);
  return {head:head.sha,serving:manifest.sha,history,
    state:head.sha===manifest.sha?"live":active?.conclusion==="failure"?"failed":active?.status||"missing"};
}

export async function workspacePublishing(req,env,access,active,claim){
  const branch=githubWorkspace(access,env.WORKSPACE_GATE_SHA,env.WORKSPACE_PREVIOUS_GATE_SHA);
  try{
    const write=req.method==="POST";
    let input;
    if(write){
      const length=Number(req.headers.get("content-length"));
      check(req.headers.get("content-type")?.split(";")[0]==="application/x-www-form-urlencoded"&&
        Number.isSafeInteger(length)&&length>0&&length<=100,"Yêu cầu ngoài phạm vi.");
      input=/^base=([a-f0-9]{40})&mode=(publish|restore|retry)$/.exec(await req.text());
      check(input,"Yêu cầu ngoài phạm vi.");
    }
    const head=await branch.headDetails();
    if(write&&head.sha!==input[1])throw new PublicationConflict("SHA cơ sở đã thay đổi.");
    const [manifest,run]=await Promise.all([branch.served(),branch.history(head.sha)]);
    const verified=manifest.sha===head.sha&&run?.conclusion==="success";
    const status=run?.status==="completed"?(run.conclusion==="success"?"success":"failed"):run?.status||"missing";
    const retry=!verified&&["failed","missing"].includes(status)&&manifest.sha===head.parent;
    let mode=null;
    if(verified){
      const current=await branch.readSnapshot(head.sha);
      mode=head.baseline?"publish":"restore";
      if(!write)return {status:200,html:html("Đã xác minh nội dung trên Pages",head.sha,manifest.sha)+
        (mode==="restore"?form(mode,head.sha,"Khôi phục phiên bản trước"):
          "<p>Thử đổi tiêu đề, mô tả sản phẩm, ảnh và mô tả danh mục.</p>"+form(mode,head.sha,"Xuất bản dữ liệu thử Workspace"))};
      check(input[2]===mode,"Thao tác không phù hợp với phiên bản đang phục vụ.");
      check(await claim()&&await active(),"Phiên hết hạn hoặc có thao tác mới trong phút này.");
      // Reuse the immutable current snapshot obtained above.
      const readSnapshot=branch.readSnapshot;
      branch.readSnapshot=sha=>sha===head.sha?current:readSnapshot(sha);
      const request=mode==="restore"?{restore:head.parent}:{edits:syntheticChange(current)};
      const result=await publishWorkspace(branch,{...request,base:head.sha,active});
      return {status:202,html:html(result.status==="queued"?"Đã commit, đang chờ triển khai":"Đã commit, chưa gửi được yêu cầu triển khai",
        result.sha,manifest.sha)};
    }
    if(!write)return {status:200,html:html(stateLabels[status]||stateLabels.queued,head.sha,manifest.sha)+
      (retry?form("retry",head.sha,"Gửi lại đúng commit đã tạo"):"")};
    check(retry&&input[2]==="retry","Đang có triển khai hoặc trạng thái chưa nhất quán.");
    check(await claim()&&await active(),"Phiên hết hạn hoặc có thao tác mới trong phút này.");
    await branch.dispatch({sha:head.sha,base:head.parent});
    return {status:202,html:html("Đã yêu cầu triển khai lại commit hiện có",head.sha,manifest.sha)};
  }catch(error){
    const status=error instanceof PublicationConflict?409:error instanceof GitHubUnavailable?503:422;
    return {status,html:"<p>"+(status===409?"SHA đã thay đổi. Tải lại trạng thái trước khi thao tác.":
      status===503?"GitHub hoặc Pages chưa xác nhận. Kiểm tra SHA và trạng thái trước khi thử lại.":
      "Yêu cầu hoặc dữ liệu không đạt điều kiện của Workspace staging.")+"</p>"};
  }
}
