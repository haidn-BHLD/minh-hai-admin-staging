"use strict";

// One root for Pages, nested catalog routes and the workspace.
(() => {
  const base = new URL("./", document.currentScript.src);
  const url = path => new URL(path, base);
  const published = document.body.hasAttribute("data-published");
  const params = new URLSearchParams(location.search);
  const local = ["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  const draftId = !published && parent === window && params.get("mh-draft");
  const fullDraft = draftId && stored("minh-hai-staging-workspace-site-v1")?.drafts?.find(item => item.id === draftId);
  const embedded=!published&&parent!==window&&params.get("mh-preview")==="1";
  const standalone = !published && (params.get("mh-catalog-preview") === "1" || Boolean(draftId));
  const preview = !published && (standalone || embedded);
  function categoryURL(category) {
    return url(/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\/?$/i.test(category.path || "")
      ? category.path : "danh-muc/?category=" + encodeURIComponent(category.key)).href;
  }
  const types = ["products", "categories"];
  const model = () => import(url("catalog-model.mjs").href);
  function stored(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }

  function draft() {
    const data = stored("minh-hai-staging-workspace-catalog-v1");
    if (types.every(type => Array.isArray(data?.[type]))) return data;
    const legacy = stored("minh-hai-admin-workspace-drafts-v1");
    return Array.isArray(legacy) ? { products: legacy } : {};
  }

  // Read a single version per page. Normal customer requests never read draft storage.
  const pendingCatalog = preview && params.get("mh-catalog-draft")==="1" ? (fullDraft?.bundle?.catalog||draft()) : {};
  let previewMedia = fullDraft?.bundle?.media?.images;
  const expected = fullDraft?.baseSHA || params.get("mh-base");
  const snapshot = expected && pendingCatalog.baseSHA===expected ? pendingCatalog : {};
  const editorSnapshot = embedded ? new Promise(resolve => {
    function receive(event) {
      if (event.origin!==location.origin||event.source!==parent) return;
      if(event.data?.type==="mh-editor-unavailable"){
        window.removeEventListener("message",receive);
        clearTimeout(timeout);
        resolve(null);
        return;
      }
      if(event.data?.type!=="mh-editor-snapshot")return;
      const value=event.data.snapshot;
      if (!value?.site||!types.every(type=>Array.isArray(value[type]))||! /^[a-f0-9]{40}$/.test(value.base)) return;
      window.removeEventListener("message",receive);
      clearTimeout(timeout);
      previewMedia=Array.isArray(value.media)?value.media:undefined;
      resolve(value);
    }
    window.addEventListener("message",receive);
    const timeout=setTimeout(()=>{
      window.removeEventListener("message",receive);
      resolve(null);
    },12000);
    parent.postMessage({type:"mh-editor-ready"},location.origin);
  }) : null;
  let sourcePromise;
  const snapshotResponse=()=>sourcePromise||=fetch("/api/workspace/site",{cache:"no-store"});
  async function request(path, options) {
    if (published) {
      const target = new URL(path, document.baseURI);
      const kind = types.find(name=>target.origin===base.origin&&target.pathname===url("data/"+name+".json").pathname);
      const response = await fetch(path, options);
      if (!kind || !response.ok) return response;
      const records = await response.json();
      const items = Array.isArray(records) ? records : records[kind];
      return Response.json({[kind]:items.filter(item=>item.visible!==false)});
    }
    if (embedded) {
      const name=["site",...types].find(kind=>new URL(path,document.baseURI).href.split(/[?#]/,1)[0]===url("data/"+kind+".json").href);
      if (name) {
        const snapshot=await editorSnapshot;
        if (!snapshot) return Response.json({message:"Đã mất kết nối với khung chỉnh sửa."},{status:409});
        return Response.json(name==="site"?snapshot.site:{[name]:snapshot[name]});
      }
    }
    if (preview) {
      const target = new URL(path, document.baseURI);
      if (fullDraft?.baseSHA && target.origin === base.origin && target.pathname === url("data/site.json").pathname)
        return new Response(JSON.stringify(fullDraft.data),{headers:{"Content-Type":"application/json"}});
      const type = types.find(name => target.origin === base.origin &&
        target.pathname === url("data/" + name + ".json").pathname);
      if (type && snapshot[type]) return new Response(JSON.stringify({ [type]:snapshot[type] }), {
        headers: { "Content-Type":"application/json" },
      });
    }
    const target = new URL(path,document.baseURI);
    const name = target.pathname.match(/\/data\/(site|products|categories)\.json$/)?.[1];
    if(target.origin===base.origin&&name){
      const response=await snapshotResponse();
      if(!response.ok)return response.clone();
      const payload=await response.clone().json();
      if (standalone&&expected&&expected!==payload.base) {
        return Response.json({message:"Bản nháp không cùng phiên bản catalog."},{status:409});
      }
      return Response.json(name==="site"?payload.site:{[name]:payload[name]});
    }
    return fetch(path, options);
  }

  async function source(name) {
    const response = await request(url("data/" + name + ".json"), {cache:"no-store"});
    if (!response.ok) throw new Error("Không đọc được dữ liệu " + name);
    return response.json();
  }
  async function catalog() {
    const { normalizeCatalogEntries } = await model();
    return Object.fromEntries(await Promise.all(types.map(async name => {
      const records = snapshot[name] || (await source(name))[name];
      return [name, normalizeCatalogEntries(name, records)];
    })));
  }

  let sites, catalogModel;
  async function loadReferences() {
    const [site, api] = await Promise.all([source("site"), model()]);
    catalogModel = api;
    sites = [{name:"Nội dung gốc", data:site}, ...(stored("minh-hai-staging-workspace-site-v1")?.drafts || [])];
    const unsaved = window.MinhHaiSiteEditor?.pendingData?.();
    if (unsaved) sites.push({name:"Nội dung đang sửa", data:unsaved});
  }

  function references(page, matches) {
    const hits = new Set();
    for (const {name, data} of sites) {
      if (data?.layout?.pages?.[page]?.length || Object.keys(data?.layout?.pageOverrides?.[page] || {}).length ||
          Object.keys(data?.layout?.regionCopies?.[page] || {}).length) hits.add(name + " · Bố cục riêng");
      function visit(node, group) {
        if (!node || typeof node !== "object") return;
        for (const [field, value] of Object.entries(node)) {
          if (typeof value === "string" && matches(field, value)) hits.add(name + " · " + group);
          else visit(value, group);
        }
      }
      for (const [key, value] of Object.entries(data || {})) {
        visit(value, ({header:"Đầu trang",footer:"Chân trang",hero:"Banner",showcase:"Danh mục nổi bật",layout:"Thư viện khối"})[key] || key);
      }
    }
    return [...hits];
  }
  function link(field, value, predicate) {
    if (!/(url|href|destination)$/i.test(field)) return false;
    try {
      const target = url(value);
      return target.origin === base.origin && predicate(target);
    } catch { return false; }
  }
  function categoryReferences(key, path) {
    const hits = references("category:" + key, (field, value) =>
      (field === "key" && value === key) || link(field, value, target =>
        target.searchParams.get("category") === key ||
        (path && target.pathname.replace(/\/$/, "") === url(path).pathname.replace(/\/$/, ""))));
    for (const {name,data} of sites) {
      if (Object.keys(data?.layout?.consultation?.categories?.[key] || {}).length)
        hits.push(name + " · Tư vấn riêng");
    }
    return hits;
  }
  function productReferences(item) {
    const slugs = [catalogModel.productSlug(item), ...catalogModel.productSlugAliases(item)];
    return references("product:" + catalogModel.catalogId("products", item), (field,value) =>
      link(field, value, target => slugs.includes(target.searchParams.get("sp")) ||
        slugs.some(slug => target.pathname.endsWith("/san-pham/" + slug + "/"))));
  }

  const defaults = Object.freeze({
    visible:true, title:"Chưa tìm thấy sản phẩm ưng ý?",
    text:"Hãy liên hệ ngay với chúng tôi để được tư vấn thêm.",
    label:"Liên hệ tư vấn", channel:"phone", destination:"",
    align:"center", font:"inherit", size:26, color:"#233852", background:"#f1f5f9",
    padding:32, margin:32,
  });
  function consultation(site, key) {
    const options = site?.layout?.consultation;
    return {...defaults, ...options?.defaults, ...(key ? options?.categories?.[key] : {})};
  }
  function destination(settings, contact = {}) {
    const input = String(settings.destination || "").trim();
    switch (settings.channel) {
      case "phone": {
        const phone = String(input || contact.phone || "").replace(/[\s().-]/g, "");
        return /^\+?\d{7,15}$/.test(phone) ? "tel:" + phone : "";
      }
      case "email": {
        const mail = input || contact.email || "";
        return /^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/.test(mail) ? "mailto:" + mail : "";
      }
      case "zalo": {
        const channel = String(input || contact.zalo || contact.phone || "").replace(/\s/g, "");
        if (/^\+?\d{7,15}$/.test(channel)) return "https://zalo.me/" + channel.replace(/^\+/,"");
        return /^https:\/\/zalo\.me\/[\w.-]+\/?$/i.test(channel) ? channel : "";
      }
      case "url":
        if (!input || /[\\\x00-\x1f]/.test(input)) return "";
        try {
          const target = url(input);
          return (target.protocol === "https:" || target.origin === base.origin) && !target.username && !target.password ? target.href : "";
        } catch { return ""; }
      default: return "";
    }
  }
  function renderConsultation(host, site, key, empty) {
    const config = consultation(site, key);
    host.hidden = config.visible === false;
    host.className = "mh-consultation";
    host.classList.toggle("mh-consultation-empty", empty);
    const align = empty ? "center" : config.align;
    const length = (prop,min,max) => {
      const n = Number(config[prop]);
      return (Number.isFinite(n) && n >= min && n <= max ? n : defaults[prop]) + "px";
    };
    const options = site?.layout?.consultation;
    const color = (prop, token) => {
      const override = options?.categories?.[key]?.[prop] ?? options?.defaults?.[prop];
      return /^#[a-f0-9]{6}$/i.test(override) ? override : `var(--mh-ds-${token}, ${defaults[prop]})`;
    };
    Object.assign(host.style, {
      textAlign:["left","right"].includes(align) ? align : "center",
      fontFamily:["serif","sans-serif"].includes(config.font) ? config.font : "inherit",
      padding:length("padding",8,120), marginTop:empty ? "0" : length("margin",12,160),
      color:color("color", "text"), backgroundColor:color("background", "surface"),
    });
    const heading = document.createElement("h2");
    heading.id = "category-contact-title";
    heading.style.fontSize = length("size",16,64);
    heading.textContent = config.title;
    const description = document.createElement("p");
    description.textContent = config.text;
    host.replaceChildren(heading, description);
    const href = destination(config,site?.contact);
    if (href && config.label) {
      const action = document.createElement("a");
      action.className = "btn btn-primary";
      action.href = href;
      action.textContent = config.label;
      host.append(action);
    }
  }

  async function previewDestination(href) {
    if (!preview) return null;
    const target=new URL(href,location.href);
    if (target.origin!==base.origin||!target.pathname.startsWith(base.pathname)) return null;
    const path=target.pathname.slice(base.pathname.length).replace(/\/$/,"");
    let name="";
    if (path===""||path==="index.html"||path==="preview-design") name="";
    else if (["san-pham","preview-design/catalog"].includes(path)) name="catalog/";
    else if (["thuong-hieu","preview-design/brands"].includes(path)) name="brands/";
    else if (["danh-muc","preview-design/category"].includes(path)) name="category/";
    else if (["san-pham/chi-tiet.html","preview-design/product"].includes(path)) name="product/";
    else {
      const product=/^san-pham\/([a-z0-9-]+)$/.exec(path);
      const page=/^trang\/([a-z0-9_-]+)$/i.exec(path);
      const brand=/^thuong-hieu\/(brand-[a-z0-9-]+)$/.exec(path);
      if (product) { name="product/"; target.searchParams.set("sp",product[1]); }
      else if (page) target.searchParams.set("trang",page[1]);
      else if (brand) { name="catalog/"; target.searchParams.set("brand",brand[1]); }
      else {
        const [{categories},{catalogSlug}]=await Promise.all([source("categories"),model()]);
        const category=categories.find(item=>
          item.path?.replace(/^\//,"").replace(/\/$/,"")===path||
          "danh-muc/"+(item.slug||catalogSlug(item.name)||item.key)===path);
        if (!category) return null;
        name="category/";
        target.searchParams.set("category",category.key);
      }
    }
    const next=url("preview-design/"+name);
    next.hash=target.hash;
    next.search=target.search;
    for (const flag of ["mh-preview","mh-draft","mh-catalog-preview","mh-catalog-draft","mh-base"]) {
      next.searchParams.delete(flag);
      if (params.has(flag)) next.searchParams.set(flag,params.get(flag));
    }
    return next.href;
  }

  window.MHData = Object.freeze({
    draftImage:path => preview ? window.MHMediaDraft?.imageURL(path,previewMedia) || "" : "",
    fetch:request, catalog, categoryURL, previewDestination, loadReferences, categoryReferences, productReferences,
    pickImage:(...args) => window.MHMedia.pickImage(...args),
    consultation, destination, renderConsultation,
  });

  if (standalone && parent === window) {
    const exit = document.createElement("a");
    exit.className = "mh-exit-preview";
    exit.textContent = (draftId ? (fullDraft ? "Nháp · " + fullDraft.name : "Không tìm thấy bản nháp") : "Xem thử danh mục") + " · Về trang gốc";
    exit.href = "/admin/workspace/#giao-dien";
    document.body.append(exit);
    document.addEventListener("click", async event => {
      const link=event.target.closest("a[href]");
      if (!link||link===exit||link.getAttribute("href").startsWith("#")) return;
      event.preventDefault();
      if (link.hasAttribute("download")) return;
      const next=await previewDestination(link.href).catch(()=>null);
      if (next) location.assign(next);
    },true);
  }
})();
