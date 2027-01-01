// Revoke only this authorization token, never the grant or the installation.
export async function revoke(env,access) {
  try {
    const id=env.GITHUB_CLIENT_ID;
    const r=await fetch('https://api.github.com/applications/'+id+'/token',{
      method:'DELETE',redirect:'manual',signal:AbortSignal.timeout(5000),
      headers:{Authorization:'Basic '+btoa(id+':'+env.GITHUB_CLIENT_SECRET),
        'Content-Type':'application/json',Accept:'application/vnd.github+json','User-Agent':'MH-Admin-Staging'},
      body:JSON.stringify({access_token:access})
    });
    return r.status===204;
  } catch {return false}
}
