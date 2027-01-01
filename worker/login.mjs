// No interpolated GitHub responses, OAuth codes, tokens or query strings in HTML.
export function loginScreen(verified=false,enabled=false,body='',workspace=false) {
  const action=verified?'logout':'login';
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Minh Hải Admin Studio · Thử nghiệm</title>
<link rel="stylesheet" href="/admin/access.css"></head><body>
<main><header><span aria-hidden="true">///</span> Minh Hải Admin Studio</header>
<section><small>MÔI TRƯỜNG THỬ NGHIỆM</small>
<h1>${verified?'Đã xác minh quyền truy cập':'Đăng nhập quản trị'}</h1>
<p>${verified?'GitHub đã xác nhận tài khoản haidn-BHLD. Ứng dụng có quyền trên đúng một kho thử nghiệm. Phiên có thời hạn tối đa 15 phút.':'Sử dụng tài khoản GitHub của chủ sở hữu để xác minh quyền truy cập kho thử nghiệm.'}</p>
<p class="repo">haidn-BHLD/minh-hai-admin-staging</p>
${verified?'<p>Nội dung · Đọc và ghi<br>Actions và Metadata · Chỉ đọc</p>':''}
${verified&&enabled?'<section class="publish">'+body+(body.includes('href="/admin/publish"')?'':'<a href="/admin/publish">Xem trước và kiểm tra xuất bản</a>')+'</section>':''}
${verified&&workspace?'<p><a href="/admin/workspace/">Mở Workspace · Sản phẩm và danh mục</a></p>':''}
<form method="post" action="/auth/${action}"><button>${verified?'Đăng xuất':'Đăng nhập GitHub'}</button></form>
${verified?'<a href="/api/session">Xem thông tin xác minh phiên</a>':''}
</section><footer>${enabled?'Chỉ dùng dữ liệu mẫu. Không kết nối website chính thức.':'Chức năng xuất bản đang khóa.'}</footer></main></body></html>`;
}
export const css=`
*{box-sizing:border-box}body{margin:0;background:#f0f3f7;color:#19375f;display:grid;place-items:center;min-height:100svh;font:16px/1.6 system-ui,sans-serif;padding:16px}
main{width:min(100%,490px);background:white;border:1px solid #d2dce7;border-radius:14px;box-shadow:0 12px 40px #19375f0e;overflow-wrap:anywhere}
header,section,footer{padding:20px clamp(20px,5vw,36px)}header{font-weight:750;border-bottom:1px solid #dce3ec}span{color:#cf5911;font-weight:950;margin-right:8px}
h1{margin:8px 0 10px;font-size:clamp(1.6rem,5vw,2rem);line-height:1.24}small{font-weight:700;letter-spacing:.08em;color:#496382}
.repo{background:#f0f3f7;padding:12px;border-left:4px solid #ec8244;font-size:.94rem}
button{width:100%;font:inherit;font-weight:700;color:white;background:#21446c;padding:12px;border:0;border-radius:7px;cursor:pointer}button:hover{background:#19375f}
a{display:inline-block;margin-top:12px;color:#21446c}a:focus-visible,button:focus-visible{outline:3px solid #c3500a;outline-offset:3px}
.publish{padding:16px 0;margin-bottom:20px;border-block:1px solid #dce3ec}
.publish button{background:#98400f}.publish a{margin-right:8px}
h2{font-size:1.15rem;margin:0}code{font-size:.9rem}footer{color:#496382;border-top:1px solid #dce3ec;font-size:.9rem}`;
