import {regions,styles} from "./registry.mjs";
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
  const asset = (ext,kind) => value => {
    text(value);
    check(/^\/?(?:data\/)?assets\//.test(value) && ext.test(value) && !/[?#%\\]/.test(value) &&
      !/(?:^|\/)\.{1,2}(?:\/|$)/.test(value) && !value.includes("//") && ctx.media(value,kind) !== false, "tệp phương tiện");
  };
  const image = asset(/\.(?:png|jpe?g|webp)$/i);
  const media = optional(image);
  const seo=object({title:text,description:text,image:media,canonical:optional(v=>{url(v);check(!/^[a-z][a-z0-9+.-]*:/i.test(v)||/^https:\/\//i.test(v),"canonical HTTPS");})});
  const brandId=match(/^brand-[a-z0-9-]{1,72}$/);
  const brandName = v => { label(v); check(v.length <= 160, "tên thương hiệu"); };
  const brand = object({
    id:brandId, name:brandName, aliases:list(25,brandName), logo:media, logo_alt:text,
    description:text, website:optional(web), visible:bool, seo
  },["id","name"]);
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
    seo, brands:list(200,brand),
    layout:value=>validateLayout(value,ctx,site.contact,{url,image:media,asset,seo}),
  },["hero","about","contact"]);
  const ids = new Set();
  const names = new Set();
  for (const profile of site.brands || []) {
    check(!ids.has(profile.id), "trùng mã thương hiệu");
    ids.add(profile.id);
    for (const name of [profile.name, ...(profile.aliases || [])]) {
      const key = name.trim().normalize("NFC").toLocaleLowerCase("vi");
      check(!names.has(key), "tên thương hiệu hoặc tên khác bị trùng");
      names.add(key);
    }
  }
  for (const product of ctx.productRecords || []) {
    check(!product.brand_id || ids.has(product.brand_id), "sản phẩm tham chiếu thương hiệu không tồn tại");
  }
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
function validateLayout(layout,ctx,contact,{url,image,asset,seo}) {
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
    video:{src:optional(v=>{
      url(v);
      const destination=new URL(v);
      check(destination.protocol==="https:" && /\.(?:mp4|webm)$/i.test(destination.pathname),"URL video HTTPS trực tiếp");
    }),poster:image,title:text,captions:optional(asset(/\.vtt$/i,"captions")),description:text},
    map:{title:text,embed:optional(v=>maps(v,true)),href:optional(maps)}};
  const ids=new Set();
  const library=new Map();
  function props(value,type,device="base") {
    const rules=styles[type], visuals={};
    for(const [key,v] of entries(value,80)){
      if(device==="base" && own(fields[type],key)) fields[type][key](v);
      else {
        check(rules[device==="base"?"base":"override"].includes(key)||rules.layout.includes(key),"thuộc tính không áp dụng cho khối");
        visuals[key]=v;
      }
    }
    sizes(visuals);
  }
  const responsive=type=>object({mobile:v=>props(v,type,"mobile"),tablet:v=>props(v,type,"tablet")});
  function enumerate(node, result, prefix="", inherited=false) {
    const id=prefix+node.id;
    check(!result.has(id),"mã khối hiển thị trùng");
    result.set(id,node.type);
    if(node.ref&&!inherited) {
      for(const child of library.get(node.ref).children||[]) enumerate(child,result,id+"--",true);
    }else for(const child of node.children||[]) enumerate(child,result,prefix,inherited);
  }
  function patches(value,targets){
    for(const [id,patch] of entries(value)){
      const type=targets.get(id);
      check(type,"khối ghi đè không tồn tại trong mẫu");
      shape(patch,{type:v=>check(v===type,"kiểu khối ghi đè"),visible:bool,
        props:v=>props(v,type),responsive:responsive(type)});
    }
  }
  const nativeTypes=new Set(["hero","categories","about","contact"]);
  function block(value,depth=0,source=false,region=null,bound=new Set(),home=false){
    check(depth<=8&&ids.size<1500&&own(fields,value?.type),"loại hoặc số lượng khối");
    const type=value.type;
    const children=["section","row"].includes(type)||nativeTypes.has(type);
    check(!nativeTypes.has(type)||(home&&depth===0&&!source&&!value.ref&&!bound.has(type)),"khối gốc sai vị trí hoặc bị lặp");
    if(nativeTypes.has(type))bound.add(type);
    const shared=library.get(value.ref);
    shape(value,{
      id:v=>{nodeId(v);check(!ids.has(v),"mã khối trùng");ids.add(v);},type:words(Object.keys(fields).join(" ")),
      visible:bool,locked:bool,name:label,props:v=>props(v,type),responsive:responsive(type),
      origin:v=>{
        // The editor may serialize an unset native origin as an empty string.
        if(v==="")return;
        check(depth===1&&region&&own(region.parts,v)&&region.parts[v]===type&&!bound.has(v),"mục gốc không hợp lệ");
        bound.add(v);
      },
      ref:v=>check(!source&&shared?.type===type,"khối dùng chung không tồn tại hoặc sai kiểu"),
      overrides:v=>{
        check(shared,"ghi đè cần khối dùng chung");
        const targets=new Map();
        for(const item of shared.children||[]) enumerate(item,targets);
        patches(v,targets);
      },
      children:list(240,v=>{
        check(children&&!value.ref,"khối không nhận mục con");
        if(region&&depth===0){
          check(!region.restricted||v?.type===region.restricted,"loại khối không hợp lệ cho vùng");
          check(region.flexible||Boolean(v?.origin),"vùng chỉ nhận mục gốc");
        }
        block(v,depth+1,source,region,bound,home);
      })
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
  const templateNames=layout?.templateNames||{};
  const templateId=match(/^custom-[a-z0-9-]{1,65}$/);
  const sortIds=registry=>value=>{
    list(256,id=>check(typeof id==="string"&&own(registry,id),"thứ tự chứa mục không tồn tại"))(value);
    check(new Set(value).size===value.length,"thứ tự có mục trùng");
  };
  const customTemplate=key=>key.startsWith("template:")&&own(templateNames,key.slice(9));
  const family=key=>key.slice(0,key.indexOf(":"));
  const inheritedScope=key=>({
    category:"category",product:"product",page:"page",brand:"catalog"
  })[family(key)];
  const pageKey=key=>{
    if (customTemplate(key)) return;
    if (/^(home|catalog|brands|category|product|page|template:(?:category|product|catalog|page))$/.test(key)) return;
    const type=family(key), id=key.slice(type.length+1);
    check(key.includes(":") && ((type==="page"&&own(names,id)) || (type==="category"&&ctx.categories.has(id)) ||
      (type==="product"&&ctx.productIds.has(id))||(type==="brand"&&ctx.brands.has(id))),"trang không tồn tại");
  };
  function actualPage(key){
    pageKey(key);
    check(inheritedScope(key),"ghi đè cần một trang cụ thể");
    return inheritedScope(key);
  }
  function regionRow(key,row,scope){
    check(own(regions,key)&&(!scope||regions[key].scope===scope),"vùng không thuộc trang");
    check(row?.type==="row"&&!row.ref&&Array.isArray(row.children),"cấu trúc vùng");
    block(row,0,false,regions[key]);
  }
  function pageTargets(key,{inheritOnly=false}={}){
    const scope=inheritedScope(key)||key, targets=new Map();
    const custom=key.startsWith("page:")&&layout.pageSettings?.[key.slice(5)]?.template;
    const inherited=custom ? "template:"+custom : scope;
    for(const node of layout.pages?.[inherited]||[]) enumerate(node,targets);
    if(key!==scope&&!inheritOnly){
      for(const node of layout.pages?.[key]||[]) enumerate(node,targets);
    }
    if(scope==="home")for(const node of layout.blocks||[])enumerate(node,targets);
    for(const [region,definition] of Object.entries(regions)){
      if(definition.scope!==scope&&!(definition.scope==="global"&&!inheritOnly))continue;
      const copy=layout.regionCopies?.[key]?.[region];
      if(copy&&inheritOnly)continue;
      const row=copy||layout.regions?.[region];
      if(row)enumerate(row,targets);
      else{
        targets.set("region-"+region,"row");
        for(const [id,type] of Object.entries(definition.parts))targets.set(id,type);
      }
    }
    return targets;
  }
  entries(layout);
  if(own(layout,"shared"))record(layout.shared,nodeId,()=>{});
  for(const [key,item] of Object.entries(layout.shared||{})){
    block(item,0,true);library.set(key,item);
  }
  const order=["shared","pageNames","templateNames","pageSettings","blocks","pages","regions","regionCopies","pageOverrides","consultation","design"];
  const sorted=Object.fromEntries(entries(layout).sort(([a],[b])=>order.indexOf(a)-order.indexOf(b)));
  shape(sorted,{
    shared:v=>entries(v),
    blocks:v=>{const seen=new Set();list(240,x=>block(x,0,false,null,seen,true))(v);},
    pages:v=>record(v,pageKey,list(240,x=>block(x))),
    pageNames:v=>record(v,nodeId,label),
    templateNames:v=>record(v,templateId,label),
    pageOrder:sortIds(names), templateOrder:sortIds(templateNames),
    pageSettings:v=>record(v,id=>check(own(names,id),"cấu hình trang không tồn tại"),object({
      visible:bool,seo,template:optional(id=>{templateId(id);check(own(templateNames,id),"mẫu trang không tồn tại");})
    })),
    regions:v=>{for(const [key,row] of entries(v))regionRow(key,row);},
    regionCopies:v=>{
      for(const [key,rows] of entries(v))for(const [region,row] of entries(rows))regionRow(region,row,actualPage(key));
    },
    pageOverrides:v=>{
      for(const [key,overrides] of entries(v)){
        actualPage(key);
        const targets=pageTargets(key,{inheritOnly:true});
        patches(overrides,targets);
      }
    },
    consultation:object({defaults:help,categories:v=>record(v,k=>check(ctx.categories.has(k),"danh mục tư vấn"),help)}),
    design:object({scopes:v=>record(v,k=>{
      if(k==="global") return;
      if(k.startsWith("component:")){
        const [page,id,extra]=k.slice(10).split("/");
        pageKey(page);
        check(!extra&&pageTargets(page).has(id),"khối thiết kế không thuộc trang");
      } else pageKey(k);
    },object({light:screen,dark:screen}))})
  });
}
