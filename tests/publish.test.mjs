import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {baseline,originalTree,sampleTree,image,changed,initial} from '../worker/fixtures.mjs';
import {publishing} from '../worker/publish.mjs';
import {safeHandle} from '../worker/auth.mjs';

const origin='https://minh-hai-admin-staging.haidn-8f7.workers.dev';
const sid='__Host-mh-session='+'f'.repeat(43);
const auth={Origin:origin,'Sec-Fetch-Site':'same-origin',Cookie:sid};
const env={AUTH_ORIGIN:origin,GITHUB_APP_ID:'6484450',GITHUB_CLIENT_ID:'Iv23licg0xF1JRpXT4Hz',
  GITHUB_CLIENT_SECRET:crypto.randomUUID(),PUBLISH_MODE:'fixture-v1',
  SESSIONS:{getByName:()=>({allow:()=>true,current:()=>({access:'synthetic',until:Date.now()+30000})})}};
const post=(body,headers=auth)=>new Request(origin+'/api/publish',{method:'POST',body,
  headers:{...headers,'content-type':'application/x-www-form-urlencoded','content-length':String(body.length)}});
test('same-origin and session required, unrelated paths and stale data rejected before mutation',async()=>{
  assert.equal((await safeHandle(post('',{...auth,Origin:'https://invalid.example'}),env)).status,403);
  assert.equal((await safeHandle(post('',{...auth,Cookie:''}),env)).status,401);
  for(const input of ['base='+baseline+'&mode=publish&path=extra','base='+baseline+'&mode=other','']) {
    assert.equal((await publishing(post(input),'synthetic')).status,400);
  }
});
test('staging only: compare-and-swap, partial failure, retry, live evidence and reverse commit',async t=>{
  const sample='b'.repeat(40),restored='c'.repeat(40);
  let head=baseline,live=baseline,tree=originalTree,previous='a'.repeat(40),runs=true,broken=false,
    commits=0,dispatches=0,failed=false,unsafe=false;
  const body=()=>'<p>'+Buffer.from(live===sample?changed:initial,'base64').toString().trim().split('"description":"')[1].split('"')[0]+
    '</p><code>'+live+'</code>'+(live===sample?'<img src="sample.png">':'');
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    const u=new URL(url);
    assert.equal(opts.redirect,'manual');
    if(u.hostname==='haidn-bhld.github.io'){
      if(opts.headers.Authorization)unsafe=true;
      if(u.pathname.endsWith('/version.json'))return Response.json({environment:'staging',sha:live,trusted_sha:baseline,
        image:live===sample,html_sha256:createHash('sha256').update(body()).digest('hex')});
      if(u.pathname.endsWith('/sample.png'))return new Response(Buffer.from(image,'base64'));
      return new Response(broken?'invalid':body());
    }
    assert.equal(u.hostname,'api.github.com');
    assert.equal(opts.headers.Authorization,'Bearer synthetic');
    const id=1519644566,owner={id:338984463};
    const account={'/user':owner,
      '/user/installations':{total_count:1,installations:[{id:1,app_id:6484450,account:owner,repository_selection:'selected',
        permissions:{contents:'write',actions:'read',metadata:'read'}}]},
      '/user/installations/1/repositories':{total_count:1,repositories:[{id}]},
      '/repos/haidn-BHLD/minh-hai-admin-staging':{id,owner,full_name:'haidn-BHLD/minh-hai-admin-staging',default_branch:'staging',permissions:{push:true}}};
    if(account[u.pathname])return Response.json(account[u.pathname]);
    if(u.pathname==='/graphql'){
      const {query,variables}=JSON.parse(opts.body);
      if(query.startsWith('query'))return Response.json({data:{repository:{trusted:{target:{oid:baseline}},candidate:{target:{
        oid:head,tree:{oid:tree},parents:{totalCount:1,nodes:[{oid:previous,tree:{oid:head===sample?originalTree:sampleTree}}]}}}}}});
      const input=variables.input;
      assert.deepEqual(input.branch,{repositoryNameWithOwner:'haidn-BHLD/minh-hai-admin-staging',branchName:'content-staging'});
      assert.equal(input.expectedHeadOid,head);
      const restore=head===sample;
      const path='assets/products/sample.png';
      assert.deepEqual(input.fileChanges,restore?{additions:[{path:'data/site.json',contents:initial}],deletions:[{path}]}:
        {additions:[{path:'data/site.json',contents:changed},{path,contents:image}]});
      commits++;previous=head;head=restore?restored:sample;tree=restore?originalTree:sampleTree;runs=false;
      return Response.json({data:{createCommitOnBranch:{commit:{oid:head,tree:{oid:tree},parents:{totalCount:1,nodes:[{oid:previous}]}}}}});
    }
    if(u.pathname.endsWith('/runs'))return Response.json({workflow_runs:runs?[{head_sha:baseline,event:head===baseline?'push':'repository_dispatch',
      display_title:'Studio '+head,status:'completed',conclusion:'success'}]:[]});
    assert.equal(u.pathname,'/repos/haidn-BHLD/minh-hai-admin-staging/dispatches');
    assert.deepEqual(JSON.parse(opts.body),{event_type:'studio-content',client_payload:{sha:head,base:previous}});
    dispatches++;
    if(failed)throw Error('transient');
    runs=true;return new Response(null,{status:204});
  });
  const write=(sha,mode)=>safeHandle(post('base='+sha+'&mode='+mode),env);
  const view=async()=>await (await safeHandle(new Request(origin+'/admin/publish',{headers:auth}),env)).text();
  assert.match(await view(),/Xác nhận xuất bản thử/);
  assert.equal((await write(sample,'publish')).status,409);
  assert.equal((await write(baseline,'restore')).status,409);
  assert.equal(commits,0);
  failed=true;
  const partial=await write(baseline,'publish');assert.equal(partial.status,503);assert.match(await partial.text(),/Đã commit/);
  failed=false;assert.equal((await write(baseline,'publish')).status,409);
  assert.match(await view(),/Chạy lại kiểm tra/);
  assert.equal((await write(sample,'retry')).status,202);assert.equal(commits,1);
  assert.doesNotMatch(await view(),/Website thử đã cập nhật/);
  live=sample;broken=true;assert.doesNotMatch(await view(),/Website thử đã cập nhật/);
  broken=false;assert.match(await view(),/Website thử đã cập nhật/);
  assert.equal((await write(sample,'restore')).status,202);live=restored;
  assert.match(await view(),/Đã khôi phục dữ liệu mẫu/);
  assert.equal(commits,2);assert.equal(dispatches,3);assert.equal(unsafe,false);
});
