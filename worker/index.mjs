// The staging origin is not an authorization boundary. No write endpoint until app setup.
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
};
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.protocol !== 'https:') {
      return new Response(null, {status: 403, headers});
    }
    if (url.pathname === '/health') return Response.json({
      environment: 'staging', repository_id: 1519644566, publishing: false, auth: 'not_configured'
    }, {headers});
    if (['/admin/', '/auth/login', '/auth/callback'].includes(url.pathname)) {
      return new Response('Minh Hải Admin Studio · Thử nghiệm. Chưa cấu hình GitHub App. Chức năng ghi đang khóa.', {
        status: 503, headers: {...headers, 'Content-Type': 'text/plain; charset=utf-8'}
      });
    }
    return new Response(null, {status:404,headers});
  }
};
