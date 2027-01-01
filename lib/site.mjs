// C9: use the same data-only checks at the Worker boundary and in independently pinned CI.
function check(condition, part = "trường hoặc cấu trúc") {
  if (!condition) throw new Error("Dữ liệu website không hợp lệ: " + part + ".");
}
const own = (o, k) => Object.hasOwn(o, k);
function entries(o, limit = 256) {
  check(o && typeof o === "object" && !Array.isArray(o) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(o)));
  const result = Object.entries(o);
  check(result.length <= limit, "quá nhiều mục");
  for (const [k] of result) check(k && k.length <= 256 && !own(Object.prototype,k) && k !== "prototype", "khóa dữ liệu");
  return result;
}
function shape(o, rules, required = []) {
  for (const [key, value] of entries(o)) {
    check(own(rules,key), "trường ngoài danh sách cho phép");
    rules[key](value);
  }
  for (const key of required) check(own(o,key), "thiếu trường bắt buộc " + key);
}
const object = (rules, required) => value => shape(value, rules, required);
const optional = rule => v => { if (v !== "") rule(v); };
const list = (max, rule) => items => {
  check(Array.isArray(items) && items.length <= max, "danh sách");
  for (const item of items) rule(item);
};
const words = allowed => value => check(allowed.split(" ").includes(value), "lựa chọn");
const match = regex => v => check(typeof v === "string" && regex.test(v), "định dạng");
const text = v => check(typeof v === "string" && v.length <= 8000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/u.test(v), "văn bản");
const label = v => { text(v); check(v.trim().length > 0 && v.length <= 300, "tên hoặc tiêu đề"); };
const bool = v => check(typeof v === "boolean", "bật/tắt");
const range = (min, max, step = 1) => v => check(Number.isFinite(v) && v >= min && v <= max &&
  (!step || Math.abs(v/step - Math.round(v/step)) < 1e-8), "số ngoài giới hạn");
const size = (min,max) => v => {
  if (typeof v === "string") match(/^\d{1,4}$/)(v);
  range(min,max)(typeof v === "string" ? Number(v) : v);
};
const color = match(/^#[0-9a-f]{6}$/i);
const phone = v => { match(/^\+?[0-9 ().-]{7,28}$/)(v); match(/^\+?\d{7,15}$/)(v.replace(/[ ().-]/g,"")); };
const email = match(/^[a-z0-9._+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i);
const zalo = v => typeof v === "string" && /^https:\/\/zalo\.me\/[a-z0-9_-]+\/?$/i.test(v) ? undefined : phone(v);
const ratio = optional(words("16:9 4:3 3:2 1:1"));
const align = words("left center right");
const font = words("inherit serif sans-serif");
function web(value) {
  text(value);
  check(/^https:\/\/[^/\s@?#]+(?:[/?#][^\s\\]*)?$/i.test(value), "đường dẫn HTTPS");
  let url;
  try { url = new URL(value); } catch { check(false, "URL"); }
  check(!url.username && !url.password && !url.port && !/[\s\\]/.test(value), "URL");
  return url;
}
function maps(value, embed = false) {
  const url = web(value);
  const google = ["www.google.com","maps.google.com"].includes(url.hostname);
  if (embed) {
    const pb = url.searchParams.get("pb");
    check(google && url.pathname === "/maps/embed" && !url.hash && url.searchParams.size === 1 &&
      /^!\d+[a-z]/i.test(pb) && !/[\x00-\x1f<>"\\]/.test(pb), "URL nhúng Google Maps");
  } else {
    check((google && /^\/maps(?:\/|$)/.test(url.pathname)) ||
      (url.hostname === "maps.app.goo.gl" && /^\/[a-z0-9_-]+\/?$/i.test(url.pathname)) ||
      (url.hostname === "goo.gl" && /^\/maps\/[a-z0-9_-]+\/?$/i.test(url.pathname)), "địa điểm Google Maps");
  }
}
const mapFields = object({
  visible:bool, embed_url:optional(v=>maps(v,true)), latitude:range(-90,90,0), longitude:range(-180,180,0),
  place_id:optional(match(/^[a-zA-Z0-9_-]{1,255}$/)), position:optional(words("left right below")),
  aspect_ratio:ratio, radius:range(0,64), max_width:range(240,1600), desktop_height:range(200,800),
  tablet_height:range(180,700), mobile_height:range(160,650),
});

export function validateSite(site, ctx) {
  check(ctx && typeof ctx.url === "function" && typeof ctx.media === "function" &&
    ctx.categories instanceof Set && ctx.products instanceof Set, "thiếu dữ liệu đối chiếu");
  const category = key => check(ctx.categories.has(key), "danh mục không tồn tại");
  function url(value) {
    text(value);
    check(value && value.length <= 2048 && !/[\s\\]/.test(value) && !/^\/\//.test(value), "liên kết");
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
      if (value.startsWith("tel:")) phone(value.slice(4));
      else if (value.startsWith("mailto:")) email(value.slice(7));
      else web(value);
    }
    check(ctx.url(value) !== false, "đích liên kết");
    let target;
    try { target = new URL(value, "https://example.invalid/"); } catch { check(false,"liên kết"); }
    if (target.origin === "https://example.invalid" && target.searchParams.has("trang")) {
      check(target.searchParams.getAll("trang").length === 1 && own(site.layout?.pageNames || {},target.searchParams.get("trang")), "trang không tồn tại");
    }
  }
  const asset = ext => value => {
    text(value);
    check(/^\/?(?:data\/)?assets\//.test(value) && ext.test(value) && !/[?#%\\]/.test(value) &&
      !/(?:^|\/)\.{1,2}(?:\/|$)/.test(value) && !value.includes("//") && ctx.media(value) !== false, "tệp phương tiện");
  };
  const image = asset(/\.(?:png|jpe?g|webp|avif|gif)$/i);
  const media = optional(image);
  const link = {label, url, visible:bool};
  const links = list(60,object(link,["label","url"]));
  const contact = {
    legal_name:text, brand_name:text, business_id:text, title:text, description:text, address:text,
    phone, phone_display:text, secondary_phone:optional(phone), email:optional(email), hours:text, website:optional(web),
    zalo:optional(zalo), facebook:optional(v=>check(["facebook.com","www.facebook.com","m.facebook.com"].includes(web(v).hostname),"Facebook")),
    map_url:optional(maps), map:mapFields,
  };
  const feature = {visible:bool, eyebrow:text, title:label, description:text, image:media, image_alt:text};
  shape(site,{
    header:object({logo:media,brand_name:text,description:text,phone_label:text,menu:links}),
    hero:object({...feature,subtitle:text,show_image:bool,image_caption:text,background_image:media,
      image_position:optional(words("left right")),image_ratio:ratio,height:range(180,720),
      alignment:optional(align),show_actions:bool,primary_cta_label:text,primary_cta_url:optional(url),
      secondary_cta_label:text,secondary_cta_url:optional(url),
      capabilities:list(24,object({...link,description:text,image:media,image_alt:text},["label","url"])),
      hotspots:list(100,object({key:category,x:range(0,100,0),y:range(0,100,0)},["key","x","y"])),
    },["title"]),
    showcase:object({title:text,all_label:text,view_label:text,illustration_label:text,
      illustrations:list(256,object({key:category,image,alt:text},["key","image"]))}),
    about:object({...feature,cta_label:text,cta_url:optional(url),highlights:list(100,object({title:text,description:text})),
      images:list(150,object({image,alt:text,caption:text},["image"]))},["title"]),
    gallery:object({visible:bool,layout:optional(words("grid carousel gallery")),aspect_ratio:ratio}),
    contact:object(contact,["phone"]),
    footer:object({visible:bool,logo:media,brand_name:text,legal_text:text,description:text,copyright:text,
      show_contact:bool,show_social:bool,links}),
    seo:object({title:text,description:text,image:media,canonical:optional(url)}),
    layout:value=>validateLayout(value,ctx,site.contact,{url,image:media,asset}),
  },["hero","about","contact"]);
  const map = site.contact.map;
  check((map?.latitude === undefined) === (map?.longitude === undefined),"cần đủ cặp tọa độ");
  if (site.contact.phone_display) {
    phone(site.contact.phone_display);
    check(site.contact.phone_display.replace(/[^+0-9]/g,"") === site.contact.phone.replace(/[^+0-9]/g,""),"số liên hệ hiển thị");
  }
  for (const items of [site.hero.hotspots,site.showcase?.illustrations]) {
    if (items) check(new Set(items.map(i=>i.key)).size === items.length, "trùng danh mục");
  }
}

// Accept the typed layout fields supported by this publication schema.
function validateLayout(layout,ctx,contact,{url,image,asset}) {
  const nodeId=match(/^[a-z0-9_-]{1,80}$/i);
  const sizes=object({
    align, spacing:words("compact regular wide"), columns:words("one two three"),
    gap:words("compact regular wide"), width:words("narrow regular full"), tone:words("surface soft"),
    radius:words("square small large"), ratio:words("wide classic square"), display:words("hidden"),
    widthMode:words("fill fit fixed"), heightMode:words("fill fit fixed"),
    fixedWidth:size(1,3840), fixedHeight:size(1,4096), minWidth:size(0,3840), maxWidth:size(1,3840),
    minHeight:size(0,4096), maxHeight:size(1,4096), insetX:size(0,240), insetY:size(0,360),
    outerX:size(0,240), outerY:size(0,360), justify:words("start center end stretch"),
    items:words("start center end stretch"), flow:words("grid auto wrap stack"), gapSize:size(0,240),
    photoFit:words("contain cover"), focalX:size(0,100), focalY:size(0,100), photoZoom:size(100,300),
    ink:color, fontSize:size(10,144), family:font, weight:v=>check([400,700,"400","700"].includes(v)),
    surface:color, effect:words("none rise reveal")
  });
  const fields={hero:{},categories:{},about:{},contact:{},heading:{text},text:{text},section:{title:text,description:text},row:{},
    image:{src:image,alt:text,caption:text},button:{text,href:optional(url)},
    map:{title:text,embed:optional(v=>maps(v,true)),href:optional(maps)}};
  const ids=new Set();
  const library=new Map();
  function props(value,type) {
    const visuals={};
    for(const [key,v] of entries(value,80)){
      if(own(fields[type],key))fields[type][key](v);
      else visuals[key]=v;
    }
    sizes(visuals);
  }
  function block(value,depth=0,source=false) {
    check(depth<=8&&ids.size<1500&&own(fields,value?.type),"loại hoặc số lượng khối");
    const type=value.type;
    const children=["hero","categories","about","contact","section","row"].includes(type);
    shape(value,{
      id:v=>{nodeId(v);check(!ids.has(v),"mã khối trùng");ids.add(v);},type:words(Object.keys(fields).join(" ")),
      visible:bool,locked:bool,name:label,props:v=>props(v,type),responsive:object({mobile:sizes,tablet:sizes}),
      ref:v=>check(!source&&library.get(v)===type,"khối dùng chung không tồn tại hoặc sai kiểu"),
      children:list(240,v=>{check(children&&!value.ref,"khối không nhận mục con");block(v,depth+1,source);})
    },["id","type"]);
  }
  const theme=object({bg:color,surface:color,text:color,muted:color,line:color,accent:color,action:color,"action-text":color,
    radius:range(0,40),gap:range(8,48),"type-scale":range(0.85,1.25,0.01),motion:range(0,400,10)});
  const screen=object({base:theme,mobile:theme,tablet:theme});
  const consultation=object({visible:bool,title:text,text,label:text,channel:words("phone email zalo url"),destination:text,
    align,font,size:size(12,72),color,background:color,padding:size(0,160),margin:size(0,160)});
  function help(value){
    consultation(value);
    if(!value.destination) return;
    const validate={phone,email,zalo,url}[value.channel];
    check(validate,"kênh tư vấn");validate(value.destination);
  }
  function record(value,test,rule){
    for(const [key,item] of entries(value)){test(key);rule(item);}
  }
  const names=layout?.pageNames||{};
  const pageKey=key=>{
    if (/^(home|catalog|brands|category|product|page|template:(?:category|product|catalog|page))$/.test(key)) return;
    const [type,id,extra]=key.split(":");
    check(!extra && ((type==="page"&&own(names,id)) || (type==="category"&&ctx.categories.has(id)) ||
      (type==="product"&&ctx.productIds.has(id))||(type==="brand"&&ctx.brands.has(id))),"trang không tồn tại");
  };
  if(layout?.shared) record(layout.shared,nodeId, item=>block(item,0,true));
  for(const [key,item] of Object.entries(layout?.shared||{})) library.set(key,item.type);
  shape(layout,{
    blocks:list(240,v=>block(v)),
    pages:v=>record(v,pageKey,list(240,x=>block(x))),
    pageNames:v=>record(v,nodeId,label),
    shared:v=>entries(v),
    consultation:object({defaults:help,categories:v=>record(v,k=>check(ctx.categories.has(k),"danh mục tư vấn"),help)}),
    design:object({scopes:v=>record(v,k=>{
      if(k==="global") return;
      if(k.startsWith("component:")){
        const [page,id,extra]=k.slice(10).split("/");
        check(!extra&&ids.has(id),"khối thiết kế không tồn tại");pageKey(page);
      } else pageKey(k);
    },object({light:screen,dark:screen}))})
  });
}
