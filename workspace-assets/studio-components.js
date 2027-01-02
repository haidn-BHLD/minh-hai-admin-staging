"use strict";

(() => {
  const definitions = Object.freeze({
    hero: { label: "Banner trang chủ", selector: "[data-home-hero]", fields: [] },
    categories: { label: "Danh mục sản phẩm", selector: "#danh-muc-noi-bat", fields: [] },
    about: { label: "Giới thiệu doanh nghiệp", selector: "#gioi-thieu", fields: [] },
    contact: { label: "Thông tin liên hệ", selector: "#lien-he", fields: [] },
    heading: { label: "Tiêu đề", fields: [["text", "Tiêu đề"]] },
    text: { label: "Đoạn nội dung", fields: [["text", "Nội dung", "textarea"]] },
    image: { label: "Hình ảnh", fields: [["src", "Ảnh hiển thị"], ["alt", "Mô tả ảnh"], ["caption", "Chú thích"]] },
    button: { label: "Nút liên kết", fields: [["text", "Nhãn nút"], ["href", "Đường dẫn"]] },
    video: {
      label: "Video", fields: [
        ["src", "Đường dẫn tệp video", "text", "Dùng tệp MP4 hoặc WebM từ thư mục assets, hoặc đường dẫn HTTPS trực tiếp."],
        ["poster", "Ảnh đại diện video"],
        ["title", "Tiêu đề video"], ["captions", "Đường dẫn phụ đề WebVTT", "text", "Dùng tệp .vtt từ thư mục assets."],
        ["description", "Mô tả hoặc bản chép lời", "textarea"],
      ],
    },
    map: {
      label: "Google Maps", fields: [
        ["title", "Tên địa điểm trên bản đồ"],
        ["embed", "URL nhúng Google Maps", "text", "Để trống để dùng bản đồ trong phần liên hệ. Khi nhập URL riêng, dán src từ mục Chia sẻ → Nhúng bản đồ."],
        ["href", "Liên kết Google Maps", "text", "Dùng liên kết Chia sẻ của địa điểm trên bản đồ."],
      ],
    },
    section: { label: "Khu vực nội dung", container: true, fields: [["title", "Tiêu đề khu vực"], ["description", "Lời dẫn", "textarea"]] },
    row: { label: "Hàng bố cục", container: true, fields: [] },
  });

  const fixedTypes = ["hero", "categories", "about", "contact"];
  const addableTypes = ["heading", "text", "image", "button", "video", "map", "section", "row"];
  const blockLimit = 240;
  const depthLimit = 8;
  const responsiveSizes = ["tablet", "mobile"];
  const styles = Object.freeze({
    align: [["left", "Trái"], ["center", "Giữa"], ["right", "Phải"]],
    spacing: [["compact", "Gọn"], ["regular", "Vừa"], ["wide", "Rộng"]],
    columns: [["one", "1 cột"], ["two", "2 cột"], ["three", "3 cột"]],
    gap: [["compact", "Gọn"], ["regular", "Vừa"], ["wide", "Rộng"]],
    width: [["narrow", "Hẹp"], ["regular", "Vừa"], ["full", "Toàn khung"]],
    tone: [["surface", "Nền thẻ"], ["soft", "Nền dịu"]],
    radius: [["square", "Vuông"], ["small", "Bo nhẹ"], ["large", "Bo rộng"]],
    ratio: [["wide", "16:9"], ["classic", "4:3"], ["square", "1:1"]],
    display: [["hidden", "Ẩn trên thiết bị này"]],
  });

  function string(value) {
    return typeof value === "string" ? value : "";
  }

  function allowsStyle(key, type, device) {
    if (key === "display") return device !== "base";
    if (["columns", "gap"].includes(key)) return definitions[type].container === true;
    if (key === "ratio") return ["image", "video", "map"].includes(type);
    if (["width", "tone", "radius"].includes(key)) return !definitions[type].selector;
    return true;
  }

  function styleValues(input, type, device = "base") {
    const presets = Object.fromEntries(Object.entries(styles).flatMap(([key, options]) => {
      if (!allowsStyle(key, type, device)) return [];
      return options.some(([value]) => value === input?.[key]) ? [[key, input[key]]] : [];
    }));
    return { ...presets, ...window.MHLayout?.clean(input || {}, type, device) };
  }

  // Sparse values are important: an explicitly blank caption differs from an inherited one.
  function fields(input, type, sparse) {
    const props = styleValues(input?.props, type);
    for (const [key] of definitions[type].fields) {
      if (!sparse || Object.hasOwn(input?.props || {}, key)) props[key] = string(input?.props?.[key]);
    }
    return {
      props,
      responsive: Object.fromEntries(responsiveSizes.map(size => [
        size, styleValues(input?.responsive?.[size], type, size),
      ])),
    };
  }

  // Slots describe editable siblings only. Selectors never come from a draft.
  // Each page reads its own copy and URLs after the catalogue and CMS have loaded.
  const regions = [];
  const flexible = new Set(["banner","heroButtons","company","companyButton","contactCopy","galleryHeading",
    "categoryResults","categoryActions","catalogGroups","catalogHead","brandsHead","productHead","productInfo","related","discovery"]);
  function region(scope, key, name, parent, entries, section = "") {
    const parts = entries.map(([type, selector, title], index) => ({
      type, selector: ":scope > " + selector, name:title, id:"part-" + key + "-" + index,
    }));
    const restricted = {brandText:"text",brandLogo:"image",categoryNeeds:"text"}[key];
    regions.push({scope,key,name,parent,parts,section,restricted,flexible:flexible.has(key)});
  }
  const intro = [["text",".eyebrow","Dòng dẫn"],["heading","h1","Tiêu đề trang"],["text","p","Giới thiệu"]];
  const pair = [["text",".eyebrow","Dòng dẫn"],["heading","h2","Tiêu đề"]];
  const actions = [["button",".btn-primary","Nút chính"],["button",".btn-ghost","Nút phụ"]];
  region("home","banner","Nội dung banner",".hero-copy",[
    ...intro.slice(0,2),["text","[data-hero-subtitle]","Tiêu đề phụ"],["text","[data-hero-description]","Mô tả"]
  ],"hero");
  region("home","heroButtons","Nút trên banner",".hero-copy .hero-actions",actions,"hero");
  region("home","heroPhoto","Ảnh nền chính",".hero-grid",[["image",".showcase-hero-photo","Ảnh banner"]],"hero");
  region("home","discovery","Đầu danh mục",".home-category-heading",[
    ["heading","#home-categories-title","Tiêu đề danh mục"],["button","[data-showcase-all]","Xem tất cả"]
  ],"categories");
  region("home","company","Nội dung giới thiệu","[data-home-about] > div:first-child",[
    ...pair,["text","[data-about-description]","Giới thiệu"]
  ],"about");
  region("home","companyButton","Nút giới thiệu",".about-actions",[["button","[data-about-cta]","Nút tư vấn"]],"about");
  region("home","companyPhoto","Ảnh giới thiệu","[data-home-about]",[["image","[data-about-image]","Ảnh doanh nghiệp"]],"about");
  region("home","galleryHeading","Đầu thư viện ảnh","[data-company-gallery-section] .section-heading > div",pair,"about");
  region("home","contactCopy","Lời mời liên hệ",".contact-home-copy",[...pair,["text","p","Lời dẫn"]],"contact");
  for (const scope of ["category","catalog","brands"]) region(scope,scope+"Head","Đầu trang",".category-hero > .container",intro);
  region("category","categoryActions","Nút danh mục",".category-hero .hero-actions",actions);
  region("category","categoryNeeds","Các nhu cầu tham khảo",".category-copy > ul",
    [1,2,3].map(i=>["text","li:nth-child("+i+")","Nhu cầu "+i]));
  region("category","categoryResults","Đầu danh sách",".category-products-heading > div:first-child",pair);
  region("category","categoryArticle","Bài giới thiệu",".category-copy",[
    ["heading","h2","Tiêu đề bài"],["text","p:first-of-type","Lời giới thiệu"],["heading","h3:first-of-type","Nhóm nhu cầu"]
  ]);
  region("category","categoryAdvice","Tư vấn",".category-copy",[
    ["heading","h3:nth-of-type(2)","Tiêu đề tư vấn"],["text","p:nth-of-type(2)","Nội dung tư vấn"],
    ["heading","h3:nth-of-type(3)","Danh mục khác"]
  ]);
  region("catalog","catalogGroups","Chọn nhóm",".products-section .section-heading > div",pair);
  region("product","productHead","Giới thiệu sản phẩm",".product-detail-copy",[
    ["text","[data-product-category]","Nhóm sản phẩm"],["heading","h1","Tên hiển thị"],
    ["text","[data-product-brand]","Thương hiệu"],["text","[data-product-summary]","Mô tả ngắn"],["button","a.btn","Yêu cầu báo giá"]
  ]);
  region("product","productInfo","Thông tin sản phẩm",".product-detail-info-grid > div:first-child",[
    ...pair,["text","[data-product-details]","Thông tin chi tiết"]
  ]);
  region("product","specHeading","Đầu thông số",".product-spec-section",[["heading","h2","Tiêu đề thông số"]]);
  region("product","productContact","Liên hệ sản phẩm","[data-product-contact]",[["heading","h2","Tiêu đề"],["text","p","Lời tư vấn"]]);
  region("product","related","Sản phẩm liên quan",".related-product-section .section-heading > div",pair);
  region("page","pageHeading","Tên trang","main",[["heading",".mh-page-title","Tiêu đề trang"]]);
  region("global","brandText","Tên và mô tả đầu trang",".site-header .brand > span:not(.brand-mark)",[
    ["text","strong","Tên thương hiệu"],["text","small","Dòng mô tả"]
  ]);
  region("global","brandLogo","Logo đầu trang",".site-header .brand-mark",[["image","img","Ảnh logo"]]);
  region("global","footerText","Giới thiệu ở chân trang",".site-footer .footer-grid > div:first-child",[
    ["text","strong","Tên doanh nghiệp"],["text","p","Mô tả chân trang"]
  ]);

  function regionsFor(pageKey) {
    const scope = templateKey(pageKey) || pageKey;
    return regions.filter(r => r.scope === scope || r.scope === "global");
  }

  function defaultRegion(region) {
    const create = (id,type,name) => ({id,type,name,visible:true,locked:false,children:[],...fields({},type,true)});
    const row = create("region-"+region.key,"row",region.name);
    row.children = region.parts.map(p=>({...create(p.id,p.type,p.name), origin:p.id}));
    return row;
  }

  function regionTree(layout,region,pageKey) {
    if (pageKey && region.scope !== "global" && layout.regionCopies?.[pageKey]?.[region.key])
      return layout.regionCopies[pageKey][region.key];
    return layout.regions?.[region.key] || defaultRegion(region);
  }

  function inheritedRegions(layout,key) {
    if (!templateKey(key)) return [];
    return regionsFor(key).filter(r=>r.scope !== "global" && !layout.regionCopies?.[key]?.[r.key])
      .map(r=>resolve(regionTree(layout,r),layout.shared));
  }

  function normalize(input) {
    const ids = new Set();
    const shared = Object.create(null);
    const validId = key => /^[a-zA-Z0-9_-]{1,80}$/.test(key) && !Object.hasOwn(Object.prototype, key);
    let counter = 0;
    function uniqueId(value) {
      let id = string(value);
      while (!validId(id) || ids.has(id)) id = "block-" + (++counter);
      ids.add(id);
      return id;
    }
    function readTree(items, home = false, library = false, region) {
      const bound = new Set();
      const fixed = new Set();
      let count = 0;
      function readBlocks(list, depth) {
        if (!Array.isArray(list) || depth > depthLimit) return [];
        return list.flatMap(item => {
          const ref = !library && string(item?.ref);
          const source = ref && shared[ref];
          const type = source?.type || string(item?.type);
          if (!Object.hasOwn(definitions, type)) return [];
          const definition = definitions[type];
          if (definition.selector) {
            if (!home || depth || fixed.has(type)) return [];
            fixed.add(type);
          } else if (++count > blockLimit) return [];
          const origin = depth === 1 && !bound.has(item.origin) && region?.parts.find(p=>p.id===item.origin && p.type===type);
          if (origin) bound.add(origin.id);
          const block = {
            ...(origin ? {origin:origin.id} : {}),
            id: uniqueId(item.id), type,
            visible: item.visible !== false,
            locked: typeof item.locked === "boolean" ? item.locked : Boolean(definition.selector),
            ...fields(item, type, Boolean(source || origin)),
            children: [],
          };
          if (item.name) block.name = string(item.name).slice(0, 100);
          if (source) {
            block.ref = ref;
            block.overrides = Object.create(null);
            function readOverrides(child) {
              const patch = item.overrides?.[child.id];
              if (patch) {
                const local = fields(patch, child.type, true);
                if (typeof patch.visible === "boolean") local.visible = patch.visible;
                if (Object.keys(local.props).length || responsiveSizes.some(size => Object.keys(local.responsive[size]).length)
                    || Object.hasOwn(local, "visible")) block.overrides[child.id] = local;
              }
              child.children.forEach(readOverrides);
            }
            if (item.overrides) source.children.forEach(readOverrides);
          } else if (definition.container || definition.selector) {
            block.children = readBlocks(item.children, depth + 1);
          }
          return [block];
        });
      }
      const blocks = readBlocks(items, 0);
      if (home) {
        for (const type of fixedTypes) {
          if (fixed.has(type)) continue;
          blocks.push({ id: uniqueId(type), type, visible: true, locked: true, ...fields({}, type), children: [] });
        }
      }
      return blocks;
    }
    // Source trees cannot hold references. This makes self-referencing layouts impossible.
    for (const [key, source] of Object.entries(input?.shared || {})) {
      if (!validId(key)) continue;
      const [block] = readTree([source], false, true);
      if (block) shared[key] = block;
    }
    const blocks = readTree(input?.blocks, true);
    const pages = Object.create(null);
    for (const [key, items] of Object.entries(input?.pages || {})) {
      if (Array.isArray(items)) pages[key] = readTree(items);
    }
    const layout = { ...input, blocks, pages, shared };
    layout.regions = Object.create(null);
    layout.regionCopies = Object.create(null);
    for (const [key,copies] of Object.entries(input?.regionCopies || {})) {
      const scope = templateKey(key);
      if (!scope) continue;
      for (const region of regions.filter(r=>r.scope===scope)) {
        const row = copies?.[region.key];
        if (!Array.isArray(row?.children)) continue;
        const [copy] = readTree([{...defaultRegion(region),id:row.id,...fields(row,"row",true),children:row.children}],false,false,region);
        (layout.regionCopies[key] ||= Object.create(null))[region.key] = copy;
      }
    }
    for (const region of regions) {
      const row = input?.regions?.[region.key];
      if (!row || !Array.isArray(row.children)) continue;
      const base = defaultRegion(region);
      const [clean] = readTree([{...base, ...fields(row,"row",true), children:row.children}], false, false, region);
      if (region.restricted) clean.children = clean.children.filter(child=>child.type===region.restricted);
      if (clean) layout.regions[region.key] = clean;
    }
    if (input?.pageOverrides) {
      // Do not retain references into the editor model or write empty overrides
      // just because a row was selected. Drop stale patches on deleted nodes.
      layout.pageOverrides = Object.create(null);
      for (const [key, entries] of Object.entries(input.pageOverrides)) {
        const patches = Object.create(null);
        function collect(source) {
          const item = entries?.[source.id];
          if (item?.type === source.type) {
            const patch = {type:source.type, ...fields(item,source.type,true)};
            if (typeof item.visible === "boolean") patch.visible = item.visible;
            if (Object.keys(patch.props).length || Object.hasOwn(patch,"visible") ||
                responsiveSizes.some(size=>Object.keys(patch.responsive[size]).length)) patches[source.id] = patch;
          }
          source.children.forEach(collect);
        }
        [...templateBlocks(layout,key),...inheritedRegions(layout,key)].forEach(collect);
        if (Object.keys(patches).length) layout.pageOverrides[key] = patches;
      }
    }
    return layout;
  }

  function resolve(block, shared) {
    const source = block.ref && shared[block.ref];
    if (!source) return { ...block, children: block.children.map(child => resolve(child, shared)) };
    function merge(node) {
      const root = node === source;
      const local = root ? block : block.overrides[node.id];
      return {
        ...node,
        ...(root && block.origin ? {origin:block.origin} : {}),
        id: root ? block.id : block.id + "--" + node.id,
        locked: root ? block.locked : node.locked,
        visible: local?.visible ?? node.visible,
        props: { ...node.props, ...local?.props },
        responsive: Object.fromEntries(responsiveSizes.map(size => [
          size, { ...node.responsive[size], ...local?.responsive[size] },
        ])),
        children: node.children.map(merge),
      };
    }
    return merge(source);
  }

  function safeURL(value, media = false) {
    const address = string(value).trim();
    if (!address || /^[\\/]{2}|[\u0000-\u001f\\]/.test(address)) return "";
    if (media && !/^https:\/\//i.test(address) && !/^\/?(?:assets|data\/assets)\//.test(address)) return "";
    try {
      const parsed = new URL(address, document.baseURI);
      return !parsed.username && !parsed.password && ["http:", "https:"].includes(parsed.protocol)
        && (!media || parsed.protocol === "https:" || parsed.origin === location.origin) ? address : "";
    } catch {
      return "";
    }
  }

  function publicURL(value, media = false) {
    const address = safeURL(value, media);
    if (!address || address.startsWith("#") || address.startsWith("?")) return address;
    const root = new URL(document.body.dataset.root || "./", document.baseURI);
    const path = document.body.hasAttribute("data-published") ? address.replace(/^\//, "") : address;
    return new URL(path, root).href;
  }

  function mapURL(value, embed) {
    if (!string(value).trim()) return "";
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
      const google = ["www.google.com", "maps.google.com"].includes(url.hostname);
      if (embed) {
        const data = url.searchParams.get("pb");
        return google && url.pathname === "/maps/embed" && url.searchParams.size===1 && !url.hash && /^!\d+[a-z]/i.test(data||"")
          ? `https://www.google.com/maps/embed?${new URLSearchParams({ pb: data })}` : "";
      }
      const mapsPage = google && /^\/maps(?:\/|$)/.test(url.pathname);
      const shortLink = url.hostname === "maps.app.goo.gl" || (url.hostname === "goo.gl" && url.pathname.startsWith("/maps/"));
      return mapsPage || shortLink ? url.href : "";
    } catch {
      return "";
    }
  }

  function mediaInputValue(type,key,value) {
    const input=String(value||"").trim();
    if(!input)return "";
    if(type==="map"&&key==="embed"){
      const markup=/^<iframe\b([^<>]*)>\s*<\/iframe>$/i.exec(input);
      if(markup){
        const attributes=[...markup[1].matchAll(/\s+src\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
        if(attributes.length!==1)return null;
        return mapURL((attributes[0][1]??attributes[0][2]).replace(/&amp;/g,"&"),true)||null;
      }
      return mapURL(input,true)||null;
    }
    if(type==="map"&&key==="href")return mapURL(input,false)||null;
    if(type==="video"&&key==="src"){
      try {
        const host=new URL(input);
        return host.protocol==="https:"&&!host.username&&!host.password&&!host.port&&
          /\.(?:mp4|webm)$/i.test(host.pathname)?host.href:null;
      } catch {return null;}
    }
    return null;
  }

  function validField(type, key, value) {
    if (!string(value).trim()) return true;
    if (type === "map" && ["embed", "href"].includes(key) || type==="video"&&key==="src") return mediaInputValue(type,key,value)!==null;
    if (type === "video" && key === "captions") return /^\/?(?:assets|data\/assets)\/[^?#]+\.vtt$/i.test(value.trim())
      && Boolean(safeURL(value, true));
    if (["image", "video"].includes(type) && ["src", "poster"].includes(key)) return Boolean(safeURL(value, true));
    if (type === "button" && key === "href") return Boolean(safeURL(value));
    return true;
  }

  function createMap(props, site) {
    const contact = site?.contact || {};
    const map = contact.map || {};
    const custom = Boolean(props.embed.trim() || props.href.trim());
    const embed = mapURL(custom ? props.embed : map.embed_url, true);
    const latitude = Number(map.latitude);
    const longitude = Number(map.longitude);
    const coordinates = String(map.latitude ?? "").trim() && String(map.longitude ?? "").trim()
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? `${latitude},${longitude}` : "";
    const query = coordinates || string(contact.address).trim();
    const parameters = new URLSearchParams({ api: "1", query });
    if (string(map.place_id).trim()) parameters.set("query_place_id", map.place_id);
    const open = custom ? mapURL(props.href, false) : mapURL(contact.map_url, false)
      || (query ? `https://www.google.com/maps/search/?${parameters}` : "");
    if (!embed && !open) return null;
    const wrap = document.createElement("div");
    wrap.className = "mh-component-map";
    if (embed) {
      const frame = document.createElement("iframe");
      frame.loading = "lazy";
      frame.title = props.title || "Vị trí trên Google Maps";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.src = embed;
      wrap.append(frame);
    }
    if (open || embed) {
      const link = document.createElement("a");
      link.className = "btn btn-primary";
      link.href = open || embed;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = open ? "Mở Google Maps ↗" : "Mở bản đồ lớn ↗";
      wrap.append(link);
    }
    return wrap;
  }

  function createVideo(props) {
    const src = publicURL(props.src, true);
    if (!src) return null;
    const wrap = document.createElement("figure");
    wrap.className = "mh-component-video";
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.preload = "none";
    if (props.title.trim()) video.setAttribute("aria-label", props.title);
    const poster = publicURL(props.poster, true);
    if (poster) video.poster = poster;
    const captions = safeURL(props.captions, true);
    if (captions && validField("video", "captions", captions)) {
      const track = document.createElement("track");
      track.kind = "captions";
      track.label = "Tiếng Việt";
      track.srclang = "vi";
      track.src = publicURL(captions, true);
      video.append(track);
    }
    const fallback = document.createElement("a");
    fallback.href = src;
    fallback.textContent = "Mở tệp video";
    video.append(fallback);
    video.src = src;
    wrap.append(video);
    const error = document.createElement("p");
    error.hidden = true;
    error.textContent = "Không tải được video. ";
    error.append(fallback.cloneNode(true));
    wrap.append(error);
    video.addEventListener("error", () => { error.hidden = false; });
    if (props.description.trim()) {
      const caption = document.createElement("figcaption");
      caption.textContent = props.description;
      wrap.append(caption);
    }
    return wrap;
  }

  function applyStyles(element, block) {
    for (const key of Object.keys(styles)) {
      for (const size of ["base", ...responsiveSizes]) {
        const properties = size === "base" ? block.props : block.responsive[size];
        const attr = `data-mh-${size}-${key}`;
        if (properties?.[key]) element.setAttribute(attr, properties[key]);
        else element.removeAttribute(attr);
      }
    }
  }

  function renderBlock(block, site, headingLevel = 2) {
    if (!block.visible) return null;
    const { type, props } = block;
    let content;
    if (definitions[type].container) {
      content = document.createElement(type === "section" && props.title.trim() ? "section" : "div");
      const childLevel = type === "section" && props.title.trim() ? Math.min(6, headingLevel + 1) : headingLevel;
      if (type === "section") {
        if (props.title.trim()) {
          const title = document.createElement(`h${headingLevel}`);
          title.textContent = props.title;
          content.append(title);
        }
        if (props.description.trim()) {
          const description = document.createElement("p");
          description.textContent = props.description;
          content.append(description);
        }
      }
      const children = document.createElement("div");
      children.className = `mh-component-row${type === "section" ? " mh-component-section" : ""}`;
      for (const child of block.children) {
        const element = renderBlock(child, site, childLevel);
        if (element) children.append(element);
      }
      if (!content.firstChild && !children.firstChild) return null;
      content.append(children);
    } else if (type === "map") {
      content = createMap(props, site);
    } else if (type === "video") {
      content = createVideo(props);
    } else if (type === "image") {
      const src = window.MHData?.draftImage?.(props.src) || publicURL(props.src, true);
      if (!src) return null;
      content = document.createElement("figure");
      const image = document.createElement("img");
      image.src = src;
      image.alt = props.alt;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => {
        image.remove();
        if (!props.caption.trim()) content.closest(".mh-component")?.setAttribute("data-mh-hidden", "");
      }, { once: true });
      const crop = document.createElement("span");
      crop.className = "mh-photo-window";
      crop.append(image);
      content.append(crop);
      if (props.caption) {
        const caption = document.createElement("figcaption");
        caption.textContent = props.caption;
        content.append(caption);
      }
    } else if (type === "button") {
      if (!props.text || !safeURL(props.href)) return null;
      content = document.createElement("a");
      content.className = "btn btn-primary";
      content.href = publicURL(props.href);
      content.textContent = props.text;
    } else {
      if (!props.text) return null;
      content = document.createElement(type === "heading" ? `h${headingLevel}` : "p");
      content.textContent = props.text;
    }
    if (!content) return null;
    const frame = document.createElement("div");
    frame.className = "mh-component";
    frame.dataset.mhComponent = block.id;
    frame.dataset.mhComponentType = type;
    applyStyles(frame, block);
    frame.append(content);
    window.MHLayout?.apply(frame, block);
    return frame;
  }

  const pageStates = new WeakMap();
  function reusesContactMap(block) {
    return (block.type === "map" && !block.props.embed.trim() && !block.props.href.trim())
      || block.children.some(reusesContactMap);
  }

  // Keep the template, its shared references and record-specific changes separate.
  // Resolve IDs first so two uses of one library block can be styled independently.
  function templateKey(key) {
    if (key.startsWith("brand:")) return "catalog";
    if (key.startsWith("category:")) return "category";
    if (key.startsWith("product:")) return "product";
    if (key.startsWith("page:")) return "page";
    return "";
  }

  function templateBlocks(layout, key) {
    const custom = key.startsWith("page:") && layout.pageSettings?.[key.slice(5)]?.template;
    const template = custom ? "template:" + custom : templateKey(key);
    return template ? (layout.pages[template] || []).map(item => resolve(item,layout.shared)) : [];
  }

  function applyPageOverrides(source, patches) {
    if (!patches) return source;
    const local = patches[source.id];
    const result = { ...source, children:source.children.map(child=>applyPageOverrides(child,patches)) };
    if (!local || local.type !== source.type) return result;
    const clean = fields(local,source.type,true);
    if (typeof local.visible === "boolean") result.visible = local.visible;
    result.props = { ...source.props, ...clean.props };
    result.responsive = Object.fromEntries(responsiveSizes.map(size =>
      [size, {...source.responsive[size], ...clean.responsive[size]}]));
    return result;
  }

  // A preview must return to clean source markup before site.js applies the next
  // CMS snapshot. Keep the original elements, including listeners and anchors.
  const originals = new Map();
  const undoRegion = [];
  function clearRegions() {
    while (undoRegion.length) undoRegion.pop()();
    originals.clear();
  }

  function relative(source) {
    if (!source || source.startsWith("#")) return source || "";
    const url = new URL(source,document.baseURI);
    return url.origin === location.origin ? url.pathname.slice(1)+url.search+url.hash : url.href;
  }

  function sourceProps(node,type) {
    if (type === "image") {
      const img = node.matches("img") ? node : node.querySelector("img");
      return {src:relative(img?.getAttribute("src")),alt:img?.alt || "",caption:node.querySelector("figcaption")?.textContent || ""};
    }
    const props = {text:node.textContent.trim()};
    if (type === "button") props.href = relative(node.getAttribute("href"));
    return props;
  }

  function preserve(node) {
    const saved = new Map([...node.attributes].map(a=>[a.name,a.value]));
    const children = node.childElementCount ? null : node.textContent;
    undoRegion.push(()=>{
      for (const attr of [...node.attributes]) {
        if (!saved.has(attr.name) && (attr.name.startsWith("data-mh-") || ["hidden","style","src","href","alt"].includes(attr.name))) node.removeAttribute(attr.name);
      }
      for (const [name,value] of saved) if (node.getAttribute(name)!==value) node.setAttribute(name,value);
      if (children !== null && node.textContent !== children) node.textContent = children;
    });
  }

  function bindNative(node,block) {
    const {type,props} = block;
    node.dataset.mhNative = type;
    node.dataset.mhComponent = block.id;
    node.dataset.mhComponentType = type;
    node.toggleAttribute("data-mh-hidden",!block.visible);
    applyStyles(node,block);
    window.MHLayout?.apply(node,block);
    if (type === "image") {
      const img = node.matches("img") ? node : node.querySelector("img");
      if (!img) return;
      if (img !== node) preserve(img);
      if (Object.hasOwn(props,"src")) {
        const url = window.MHData?.draftImage?.(props.src) || publicURL(props.src,true);
        if (url) img.src = url;
        img.hidden = node.hidden = !url;
      }
      if (Object.hasOwn(props,"alt")) img.alt = props.alt;
      const caption = node.querySelector("figcaption");
      if (caption && Object.hasOwn(props,"caption")) {
        preserve(caption);
        caption.textContent = props.caption;
        caption.hidden = !props.caption;
      }
    } else {
      if (Object.hasOwn(props,"text")) {
        node.textContent = props.text;
        node.hidden = !props.text;
      }
      if (type === "button" && Object.hasOwn(props,"href")) {
        const href = publicURL(props.href);
        if (href) node.href = href;
        else node.removeAttribute("href");
      }
    }
  }

  function renderRegions(layout,site,key) {
    const preview = window.parent !== window && new URLSearchParams(location.search).get("mh-preview") === "1";
    const bindings = regionsFor(key).map(region=>{
      const host = document.querySelector(region.parent);
      const nodes = new Map();
      if (host) for (const part of region.parts) {
        const node = host.querySelector(part.selector);
        if (node) nodes.set(part.id,node);
      }
      return {region,host,nodes};
    });
    for (const {region,host,nodes} of bindings) {
      const patches = region.scope === "global" ? null : layout.pageOverrides?.[key];
      if (!preview && !layout.regions?.[region.key] && !layout.regionCopies?.[key]?.[region.key] && !patches) continue;
      if (!host || !nodes.size) continue;
      for (const part of region.parts) {
        const node = nodes.get(part.id);
        if (!node) continue;
        originals.set(part.id,sourceProps(node,part.type));
      }
      const group = applyPageOverrides(resolve(regionTree(layout,region,key),layout.shared),patches);
      if (region.flexible) {
        preserve(host);
        host.dataset.mhNative = "row";
        host.dataset.mhComponent = group.id;
        host.dataset.mhComponentType = "row";
        applyStyles(host,group);
        window.MHLayout?.apply(host,group);
      }
      const native = [...nodes.values()];
      const before = native[0].previousSibling;
      const originalOrder = [...host.childNodes];
      const adjusted = group.children.length !== native.length ||
        group.children.some((b,i)=>nodes.get(b.origin)!==native[i]);
      if (adjusted) undoRegion.push(()=>{
        for (let i=originalOrder.length-1;i>=0;i--) {
          const next = originalOrder[i+1];
          if (native.includes(originalOrder[i])) host.insertBefore(originalOrder[i],next?.parentNode===host ? next : null);
        }
      });
      for (const node of native) {
        preserve(node);
        node.setAttribute("data-mh-hidden","");
      }
      let cursor = before;
      for (const child of group.children) {
        let el = nodes.get(child.origin);
        if (el) bindNative(el,child);
        else {
          if (child.origin) continue;
          if (region.restricted) {
            if (region.restricted !== child.type) continue;
            el = document.createElement(region.key==="categoryNeeds" ? "li" : child.type==="image" ? "img" : "small");
            bindNative(el,child);
          } else el = renderBlock(child,site,region.scope === "home" ? 3 : 2);
          if (!el) continue;
          undoRegion.push(()=>el.remove());
        }
        if (adjusted) host.insertBefore(el,cursor ? cursor.nextSibling : host.firstChild);
        cursor = el;
      }
    }
  }

  function renderHome(main, input, site) {
    renderPage(main, input, site, "home");
  }

  function renderPage(main, input, site, pageKey) {
    const home = pageKey === "home";
    clearRegions();
    const layout = normalize(input);
    renderRegions(layout,site,pageKey);
    const items = home ? input?.blocks : input?.pages?.[pageKey];
    if (!main || (!Array.isArray(items) && !templateBlocks(layout,pageKey).length && !pageStates.has(main))) return;
    if (!pageStates.get(main)?.marker.isConnected) {
      const sources = new Map((home ? fixedTypes : []).map(type => [type, main.querySelector(definitions[type].selector)])
        .filter(([, element]) => element?.parentNode === main));
      if (home && !sources.size) return;
      const original = [...main.children].filter(el => [...sources.values()].includes(el));
      const marker = document.createComment("Minh Hải: điểm bắt đầu bố cục");
      if (original.length) original[0].before(marker);
      else main.append(marker);
      pageStates.set(main, { sources, marker, generated: new Map() });
    }
    const state = pageStates.get(main);
    const generated = new Map();
    const contact = site?.contact || {};
    const map = contact.map || {};
    const mapStamp = JSON.stringify([
      string(contact.address), string(contact.map_url), string(map.embed_url),
      Number(map.latitude), Number(map.longitude), string(map.place_id),
      Boolean(String(map.latitude ?? "").trim() && String(map.longitude ?? "").trim()),
    ]);
    let cursor = state.marker;
    const blocks = home ? layout.blocks : (layout.pages[pageKey] || []);
    const inherited = templateBlocks(layout, pageKey).map(block =>
      applyPageOverrides(block,layout.pageOverrides?.[pageKey]));
    for (const block of [...inherited, ...blocks.map(item=>resolve(item,layout.shared))]) {
      const existing = state.sources.get(block.type);
      if (existing) {
        existing.toggleAttribute("data-mh-hidden", !block.visible);
        applyStyles(existing, block);
        window.MHLayout?.apply(existing, block);
        existing.dataset.mhComponent = block.id;
        const signature = JSON.stringify(block.children) + (reusesContactMap(block) ? mapStamp : "");
        const previous = state.generated.get(block.id);
        if (block.children.length) {
          let slot = previous?.element;
          if (!slot || previous.signature !== signature) {
            slot = document.createElement("div");
            slot.className = "container mh-component-row mh-component-top";
            slot.dataset.mhSlot = block.type;
            for (const child of block.children) {
              const node = renderBlock(child, site, 3);
              if (node) slot.append(node);
            }
          }
          if (slot.childElementCount) {
            if (slot.parentNode !== existing) existing.append(slot);
            generated.set(block.id, { signature, element: slot });
          }
        }
        if (cursor.nextSibling !== existing) cursor.after(existing);
        cursor = existing;
      } else if (addableTypes.includes(block.type)) {
        const signature = JSON.stringify(block) + (reusesContactMap(block) ? mapStamp : "");
        const previous = state.generated.get(block.id);
        const element = previous?.signature === signature ? previous.element : renderBlock(block, site);
        if (!element) continue;
        element.classList.add("container", "mh-component-top");
        if (cursor.nextSibling !== element) cursor.after(element);
        generated.set(block.id, { signature, element });
        cursor = element;
      }
    }
    for (const [id, item] of state.generated) {
      if (generated.get(id)?.element !== item.element) item.element.remove();
    }
    state.generated = generated;
  }

  window.MHStudio = Object.freeze({ regionsFor, regionTree, defaultRegion, applyPageOverrides, originals, clearRegions, definitions, addableTypes, blockLimit, depthLimit, styles, allowsStyle, validField, mediaInputValue, normalize, resolve, templateKey, templateBlocks, renderHome, renderPage });
})();
