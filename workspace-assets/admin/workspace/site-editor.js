"use strict";

(() => {
  const catalogKey="minh-hai-staging-workspace-catalog-v1";
  const libraryKey = "minh-hai-staging-workspace-site-v1";
  const indexURL = new URL("../../", location.href);
  const previewURL=new URL("/preview-design/",indexURL);
  const reserved=new Set(["__proto__","constructor","prototype"]);
  function safeDraft(value,depth=0){
    if(depth>32)throw new Error("Bản nháp quá sâu.");
    if(value&&typeof value==="object")for(const [key,item] of Object.entries(value)){
      if(reserved.has(key)||Object.hasOwn(Object.prototype,key))throw new Error("Khóa bản nháp không hợp lệ.");
      safeDraft(item,depth+1);
    }
  }
  const devices = [
    ["Desktop", 1440, 900],
    ["Laptop", 1280, 800],
    ["Tablet ngang", 1024, 768],
    ["Tablet dọc", 768, 1024],
    ["Mobile", 390, 844],
  ];
  const imageRatios = [["16:9", "16:9"], ["4:3", "4:3"], ["3:2", "3:2"], ["1:1", "Vuông 1:1"]];
  const linkFields = [
    ["label", "Tên liên kết"],
    ["url", "Đường dẫn"],
    ["visible", "Hiển thị", "checkbox"],
  ];
  const sections = {
    layout: { label: "Bố cục & thư viện", fields: [] },
    design: { label: "Hệ thiết kế", fields: [] },
    brandProfiles: { label: "Hồ sơ thương hiệu", fields: [] },
    pageSettings: { label: "Thông tin trang và SEO", fields: [] },
    consultation: { label: "Tư vấn cuối danh mục", fields: [] },
    header: {
      label: "Header",
      fields: [
        ["logo", "Logo", "asset"], ["brand_name", "Tên thương hiệu"],
        ["description", "Dòng mô tả"], ["phone_label", "Nhãn nút gọi"],
        ["menu", "Menu điều hướng", "list", linkFields],
      ],
    },
    hero: {
      label: "Banner trang chủ",
      fields: [
        ["visible", "Hiện banner", "checkbox"], ["eyebrow", "Dòng nhỏ"],
        ["title", "Tiêu đề chính"], ["subtitle", "Tiêu đề phụ"], ["description", "Giới thiệu", "textarea"],
        ["show_image", "Hiện ảnh banner", "checkbox"], ["image", "Ảnh banner", "asset"],
        ["image_alt", "Mô tả ảnh banner"], ["image_caption", "Chú thích ảnh banner"],
        ["capabilities", "Lối vào năng lực", "list", [
          ...linkFields, ["description", "Mô tả", "textarea"],
          ["image", "Ảnh giới thiệu", "asset"], ["image_alt", "Mô tả ảnh (Alt Text)"],
        ]],
        ["hotspots", "Điểm dẫn tới danh mục trên ảnh", "list", [
          ["key", "Danh mục", "category"],
          ["x", "Vị trí từ trái (%)", "number", [0, 100, "0 ở mép trái, 100 ở mép phải.", "any"]],
          ["y", "Vị trí từ trên (%)", "number", [0, 100, "0 ở mép trên, 100 ở mép dưới.", "any"]],
        ]],
        ["background_image", "Ảnh nền banner", "asset"],
        ["image_position", "Vị trí ảnh", "select", [["right", "Phải"], ["left", "Trái"]]],
        ["image_ratio", "Tỷ lệ ảnh", "select", imageRatios],
        ["height", "Chiều cao tối thiểu (px)", "number", [180, 720, "Tự điều chỉnh khi để trống."]],
        ["alignment", "Căn nội dung", "select", [["left", "Trái"], ["center", "Giữa"], ["right", "Phải"]]],
        ["show_actions", "Hiện các nút", "checkbox"],
        ["primary_cta_label", "Nhãn nút chính"], ["primary_cta_url", "Liên kết nút chính"],
        ["secondary_cta_label", "Nhãn nút phụ"], ["secondary_cta_url", "Liên kết nút phụ"],
      ],
    },
    showcase: {
      label: "Danh mục nổi bật",
      target: "#danh-muc-noi-bat",
      fields: [
        ["title", "Tiêu đề khu vực"], ["all_label", "Nhãn xem tất cả"],
        ["view_label", "Nhãn xem danh mục"], ["illustration_label", "Chú thích ảnh minh họa"],
        ["illustrations", "Ảnh minh họa theo danh mục", "list", [
          ["key", "Danh mục", "category"],
          ["image", "Ảnh minh họa", "asset"], ["alt", "Mô tả ảnh (Alt Text)"],
        ]],
      ],
    },
    about: {
      label: "Giới thiệu doanh nghiệp",
      target: "#gioi-thieu",
      fields: [
        ["visible", "Hiện phần giới thiệu", "checkbox"], ["eyebrow", "Dòng nhỏ"],
        ["title", "Tiêu đề"], ["description", "Nội dung", "textarea"],
        ["image", "Ảnh giới thiệu", "asset"], ["image_alt", "Mô tả ảnh (Alt Text)"],
        ["cta_label", "Nhãn nút"],
        ["cta_url", "Liên kết nút"],
        ["highlights", "Các khối nổi bật", "list", [["title", "Tiêu đề"], ["description", "Nội dung", "textarea"]]],
      ],
    },
    gallery: {
      label: "Hình ảnh doanh nghiệp",
      target: "#gioi-thieu",
      fields: [
        ["visible", "Hiện thư viện ảnh", "checkbox"],
        ["layout", "Kiểu hiển thị", "select", [["grid", "Lưới"], ["carousel", "Cuộn ngang"], ["gallery", "Thư viện"]]],
        ["aspect_ratio", "Tỷ lệ khung ảnh", "select", imageRatios],
        ["about.images", "Danh sách ảnh", "list", [
          ["image", "Hình ảnh", "asset"], ["alt", "Mô tả ảnh (Alt Text)"],
          ["caption", "Chú thích"],
        ]],
      ],
    },
    contact: {
      label: "Thông tin liên hệ",
      target: "#lien-he",
      fields: [
        ["title", "Tiêu đề"], ["description", "Lời giới thiệu", "textarea"],
        ["legal_name", "Tên pháp lý"], ["brand_name", "Tên thương hiệu"],
        ["business_id", "Mã số doanh nghiệp"], ["address", "Địa chỉ", "textarea"],
        ["phone", "Số điện thoại chính", "tel"], ["phone_display", "Cách hiển thị số chính"],
        ["secondary_phone", "Số điện thoại phụ", "tel"], ["email", "Email", "email"],
        ["hours", "Giờ làm việc"], ["website", "Website"], ["zalo", "Zalo"], ["facebook", "Facebook"],
      ],
    },
    map: {
      label: "Google Maps",
      target: "#lien-he",
      fields: [
        ["contact.map.visible", "Hiện bản đồ", "checkbox"],
        ["contact.map_url", "Liên kết mở Google Maps","map-link","Dán liên kết từ nút Chia sẻ trong Google Maps."],
        ["contact.map.embed_url", "Bản đồ nhúng", "map-embed", "Trong Google Maps, chọn Chia sẻ → Nhúng bản đồ → Sao chép HTML rồi dán vào đây."],
        ["contact.map.latitude", "Vĩ độ", "number", [-90, 90, "", "any"]],
        ["contact.map.longitude", "Kinh độ", "number", [-180, 180, "", "any"]],
        ["contact.map.place_id", "Place ID"],
        ["contact.map.position", "Vị trí bản đồ", "select", [["right", "Bên phải"], ["left", "Bên trái"], ["below", "Bên dưới"]]],
        ["contact.map.max_width", "Chiều rộng tối đa (px)", "number", [240, 1600]],
        ["contact.map.desktop_height", "Cao trên desktop (px)", "number", [200, 800]],
        ["contact.map.tablet_height", "Cao trên tablet (px)", "number", [180, 700]],
        ["contact.map.mobile_height", "Cao trên điện thoại (px)", "number", [160, 650]],
        ["contact.map.aspect_ratio", "Tỷ lệ khung", "select", imageRatios],
        ["contact.map.radius", "Bo góc (px)", "number", [0, 64]],
      ],
    },
    footer: {
      label: "Footer",
      target: "footer",
      fields: [
        ["visible", "Hiện footer", "checkbox"], ["logo", "Logo", "asset"],
        ["brand_name", "Tên doanh nghiệp"], ["legal_text", "Thông tin pháp lý"],
        ["description", "Giới thiệu ngắn", "textarea"], ["copyright", "Bản quyền"],
        ["show_contact", "Hiện liên hệ", "checkbox"], ["show_social", "Hiện mạng xã hội", "checkbox"],
        ["links", "Liên kết nhanh", "list", linkFields],
      ],
    },
    seo: {
      label: "SEO trang chủ",
      fields: [
        ["title", "SEO Title"], ["description", "Meta Description", "textarea"],
        ["image", "Ảnh chia sẻ", "asset"], ["canonical", "URL Canonical"],
      ],
    },
  };
  const clone = value => structuredClone(value);
  const keyFor = (section, field) => field.includes(".") ? field : `${section}.${field}`;
  const read = (record, path) => path.split(".").reduce((value, part) => value?.[part], record);
  const identical = (left, right) => {
    if (left === right) return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key =>
      Object.hasOwn(right, key) && identical(left[key], right[key]));
  };

  function write(record, path, value) {
    const parts = path.split(".");
    const last = parts.pop();
    if (value === undefined) {
      const parent = parts.length ? read(record, parts.join(".")) : record;
      if (parent) delete parent[last];
      return;
    }
    const parent = parts.reduce((item, part) => (item[part] ??= {}), record);
    parent[last] = value;
  }

  function element(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function action(label, run, className) {
    const button = element("button", label, className);
    button.type = "button";
    button.addEventListener("click", run);
    return button;
  }

  const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
  const isSite = value => isRecord(value) && isRecord(value.hero) && isRecord(value.about) && isRecord(value.contact);
  const validDraft = value => isRecord(value) && typeof value.id === "string" &&
    typeof value.name === "string" && isSite(value.base) && isSite(value.data);
  const validVersion = value => isRecord(value) && isSite(value.data) &&
    (value.at === null || (typeof value.at === "string" && !Number.isNaN(Date.parse(value.at))));
  const versionsOf = item => Array.isArray(item?.history) ? item.history.filter(validVersion) : [];
  const snapshot = data => ({ at: new Date().toISOString(), data: clone(data) });

  let librarySnapshot;
  function readLibrary() {
    try {
      const raw = localStorage.getItem(libraryKey);
      const saved = JSON.parse(raw);
      if (!raw || (Array.isArray(saved?.drafts) && saved.drafts.every(validDraft))) librarySnapshot = raw;
      if (Array.isArray(saved?.drafts)) return { active: saved.active, drafts: saved.drafts.filter(validDraft) };
    } catch {}
    return { active: "", drafts: [] };
  }

  let session;

  let device = matchMedia("(max-width: 680px)").matches ? devices.length - 1 : 0;
  let customWidth=1280, viewZoom=100;
  let mobilePane = "properties";
  let previewOnly = false;
  let attachedCleanup;

  function activate(item) {
    session.id = item?.id || "";
    session.bundle = item?.bundle || null;
    session.value = clone(item?.data || session.base);
    session.saved = clone(session.value);
    session.undo = [];
    session.redo = [];
    session.conflict = Boolean(item && (item.baseSHA!==session.baseSHA || !identical(item.base, session.base)));
  }

  async function mount(main, notify) {
    attachedCleanup?.();
    const progress = element("p", "Đang tải dữ liệu giao diện…", "panel");
    progress.setAttribute("role", "status");
    main.append(progress);
    if (!session) {
      try {
        const response = await fetch("/api/workspace/site", {cache:"no-store"});
        if (!response.ok) throw new Error(String(response.status));
        const payload=await response.json();
        const base=payload.site;
        if (!isSite(base)||!(/^[a-f0-9]{40}$/.test(payload.base||""))) throw new Error("Dữ liệu không hợp lệ");
        const library=readLibrary();
        session={base,baseSHA:payload.base,library,id:"",value:clone(base),saved:clone(base),undo:[],redo:[],conflict:false};
        activate(library.drafts.find(item => item.id === library.active));
      } catch {
        if (!progress.isConnected) return;
        progress.textContent = "Không tải được nội dung website.";
        progress.append(action("Thử lại", () => { progress.remove(); mount(main, notify); }));
        return;
      }
    }
    if (!progress.isConnected) return;
    let catalog;
    let normalizeCatalogEntries;
    const initialSnapshot=window.MHWorkspaceSnapshot;
    try {
      if (initialSnapshot?.base!==session.baseSHA) throw new Error("Hãy đối chiếu phiên bản đang phục vụ.");
      ({normalizeCatalogEntries}=await import(new URL("catalog-model.mjs",indexURL)));
      catalog={
        categories:normalizeCatalogEntries("categories",initialSnapshot.categories),
        products:normalizeCatalogEntries("products",initialSnapshot.products)
      };
    }
    catch (error) {
      catalog = { categories:[], products:[] };
      notify("Không tải được danh mục và sản phẩm. " + error.message);
    }
    if (!progress.isConnected) return;
    progress.remove();
    let selected = "layout", selectedId;
    let designScope = "global", designTheme = "light";
    const frameWidth=()=>devices[device]?.[1]||customWidth;
    const designDevice = () => frameWidth() <= 680 ? "mobile" : frameWidth() <= 1024 ? "tablet" : "base";
    let websiteURL=new URL("?mh-preview=1",previewURL);
    const pages=new Map([["home",["Trang chủ","./"]],["catalog",["Tất cả sản phẩm","catalog/"]],
      ["brands",["Thương hiệu","brands/"]]]);
    const categoryPath=c=>"category/?category="+encodeURIComponent(c.key);
    const productPath=p=>"product/?sp="+encodeURIComponent(p.slug);
    let pageKey = "home";
    const categoryKey = () => pageKey.startsWith("category:") ? pageKey.slice(9) : "";
    const isCategory = () => pageKey === "category" || !!categoryKey();

    const title = element("h1", "Giao diện & Nội dung website");
    const status = element("p", "", "muted");
    status.setAttribute("role", "status");
    const titleGroup = element("div");
    titleGroup.append(title, status);
    const header = element("header", "", "site-edit-heading");
    const toolbar = element("div", "", "site-edit-actions");
    const undo = action("Hoàn tác", () => restoreFrom("undo", "redo"));
    const redo = action("Làm lại", () => restoreFrom("redo", "undo"));
    const save = action("Lưu bản nháp", saveDraft, "primary");
    const publish=action("Kiểm tra và xuất bản",publishDraft);
    const includeCatalog=element("input");
    includeCatalog.type="checkbox";
    includeCatalog.checked=Boolean(session.bundle);
    const includeLabel=element("label","Kèm nháp sản phẩm và danh mục ");
    includeLabel.append(includeCatalog);
    includeCatalog.addEventListener("change", () => {
      if (includeCatalog.checked&&!catalogForPreview()) {
        includeCatalog.checked=false;
        notify("Nháp catalog cần cùng SHA gốc với nháp website.");
      }
      drawPages();
      choosePage(pages.has(pageKey)?pageKey:"home");
    });
    const testPublished=element("a","Trạng thái xuất bản");
    testPublished.href="/admin/publish";
    testPublished.target = "_blank";
    testPublished.rel = "noopener";
    const fullPreview = element("a","Mở bản nháp ↗");
    fullPreview.target = "_blank";
    fullPreview.rel = "noopener noreferrer";
    fullPreview.title = "Xem đúng kích thước với bản nháp đã lưu và dữ liệu danh mục trên máy này";
    toolbar.append(undo,redo,save,fullPreview,includeLabel,publish,testPublished);
    header.append(titleGroup, toolbar);

    const draftBar = element("div", "", "site-edit-drafts");
    const draftLabel = element("label", "Bản nháp");
    const picker = element("select");
    draftLabel.append(picker);
    const importControl = element("input");
    importControl.type = "file";
    importControl.accept = "application/json,.json";
    importControl.hidden = true;
    importControl.addEventListener("change", importDraft);
    const attach = action("Gắn catalog và ảnh vào nháp", attachBundle);
    const detach = action("Bỏ gắn catalog và ảnh", detachBundle);
    const rename = action("Đổi tên", renameDraft);
    const duplicate = action("Nhân bản", duplicateDraft);
    const history = action("Lịch sử & so sánh", openHistory);
    const deleteDraft = action("Xóa bản nháp", () => {
      if (!session.id || !canSwitchDraft() || !confirm("Xóa bản nháp website đang chọn khỏi trình duyệt?")) return;
      const others = session.library.drafts.filter(item => item.id !== session.id);
      if (persist(others,"")) switchDraft(null,false);
    });
    draftBar.append(draftLabel, action("Bản nháp mới", newDraft), rename,
      duplicate, deleteDraft, attach, detach, history, action("Nhập JSON", () => importControl.click()), action("Tải bản nháp", download), importControl);
    picker.addEventListener("change", () => {
      if (!canSwitchDraft()) { picker.value = session.id; return; }
      switchDraft(session.library.drafts.find(item => item.id === picker.value));
    });

    const layout = element("div", "", "site-edit-layout");
    const navigation = element("section", "", "site-edit-sections");
    const pagePicker = element("select");
    pagePicker.setAttribute("aria-label","Trang đang chỉnh sửa");
    const pageHint = element("p","","mh-studio-hint");
    function orderedIDs(registry,order) {
      return [...new Set([...(order||[]).filter(id=>Object.hasOwn(registry,id)),...Object.keys(registry)])];
    }
    function sortCurrent(delta) {
      const [type,id]=pageKey.split(":");
      const source=session.value.layout;
      const names=type==="template"?source.templateNames:source.pageNames;
      const key=type==="template"?"templateOrder":"pageOrder";
      const order=orderedIDs(names,source[key]);
      const index=order.indexOf(id);
      if(index<0||index+delta<0||index+delta>=order.length)return;
      checkpoint();
      [order[index],order[index+delta]]=[order[index+delta],order[index]];
      source[key]=order;
      drawFields();
      update();
    }
    function drawPages() {
      for(const key of pages.keys()) if(["category","product"].includes(key)||/^(?:category|product|brand):/.test(key))pages.delete(key);
      const activeCatalog=catalogForPreview()||catalog;
      const available={
        categories:normalizeCatalogEntries?normalizeCatalogEntries("categories",activeCatalog.categories):activeCatalog.categories,
        products:normalizeCatalogEntries?normalizeCatalogEntries("products",activeCatalog.products):activeCatalog.products
      };
      if(available.categories.length)pages.set("category",["Mẫu danh mục",categoryPath(available.categories[0])]);
      if(available.products.length)pages.set("product",["Mẫu sản phẩm",productPath(available.products[0])]);
      for(const c of available.categories)pages.set("category:"+c.key,[c.name,categoryPath(c)]);
      for(const p of available.products)pages.set("product:"+p.id,[p.name,productPath(p)]);
      for(const brand of new Set(available.products.map(p=>p.brand).filter(Boolean)))
        pages.set("brand:"+brand,[brand,"catalog/?brand="+encodeURIComponent(brand)]);
      for (const key of pages.keys()) if (key.startsWith("page:")||key.startsWith("template:")) pages.delete(key);
      const entries=session.value.layout?.pageNames||{};
      const templates=session.value.layout?.templateNames||{};
      for (const id of orderedIDs(entries,session.value.layout?.pageOrder)) {
        if (/^[a-z0-9_-]+$/i.test(id) && typeof entries[id] === "string")
          pages.set("page:"+id,[entries[id],"./?trang="+encodeURIComponent(id)]);
      }
      const example = [...pages].find(([key])=>key.startsWith("page:"));
      if (example) {
        pages.set("page",["Mẫu trang nội dung",example[1][1]]);
        for(const id of orderedIDs(templates,session.value.layout?.templateOrder)) {
          pages.set("template:"+id,[templates[id],example[1][1]]);
        }
      }
      else pages.delete("page");
      pagePicker.replaceChildren();
      for (const [prefix, label] of [["","Trang và mẫu chung"],["category:","Riêng từng danh mục"],["product:","Riêng từng sản phẩm"],["brand:","Theo thương hiệu"],["page:","Trang nội dung"],["template:","Mẫu tự tạo"]]) {
        const group = element("optgroup");
        group.label = label;
        for (const [key, [name]] of pages) {
          if (prefix ? key.startsWith(prefix) : !key.includes(":")) group.append(new Option(name,key));
        }
        if (group.children.length) pagePicker.append(group);
      }
      pagePicker.value = pageKey;
    }
    const newPage = action("+ Tạo trang", async () => {
      const {catalogSlug} = await import(new URL("catalog-model.mjs",indexURL));
      const title = prompt("Tên trang nội dung")?.trim().slice(0,100);
      if (!title) return;
      const slug = catalogSlug(title).slice(0,65) || "trang";
      let id = slug, suffix = 2;
      while (pages.has("page:" + id) || Object.hasOwn(Object.prototype,id)) id = slug + "-" + suffix++;
      checkpoint();
      const layout = session.value.layout ||= {};
      (layout.pageNames ||= {})[id] = title;
      (layout.pages ||= {})["page:" + id] = [];
      drawPages();
      choosePage("page:" + id);
    });
    const renamePage = action("Đổi tên trang", () => {
      const title = prompt("Tên mới, giữ nguyên liên kết", pages.get(pageKey)[0])?.trim().slice(0,100);
      if (!title) return;
      checkpoint();
      session.value.layout.pageNames[pageKey.slice(5)] = title;
      drawPages();
      update();
    });
    const cloneBlocks = (items,map) => items.map(item => {
      const id="component-"+crypto.randomUUID();
      map.set(item.id,id);
      const copy=clone(item);
      copy.id=id;
      if (copy.children) copy.children=cloneBlocks(copy.children,map);
      return copy;
    });
    function createTemplate(copy){
      const source=pageKey;
      const name=prompt("Tên mẫu trang",copy?(pages.get(source)[0]+" (bản sao)"):"")?.trim().slice(0,100);
      if (!name) return;
      const layout=session.value.layout;
      const id="custom-"+crypto.randomUUID();
      checkpoint();
      (layout.templateNames ||= {})[id]=name;
      (layout.pages ||= {})["template:"+id]=cloneBlocks(layout.pages[source]||[],new Map());
      drawPages();
      choosePage("template:"+id);
    }
    const newTemplate=action("Tạo mẫu từ trang",()=>createTemplate(false));
    const copyTemplate=action("Nhân bản mẫu",()=>createTemplate(true));
    const sortUp=action("Đưa mục lên",()=>sortCurrent(-1));
    const sortDown=action("Đưa mục xuống",()=>sortCurrent(1));
    const renameTemplate=action("Đổi tên mẫu",()=>{
      const id=pageKey.slice(9);
      const names=session.value.layout.templateNames;
      const name=prompt("Tên mới của mẫu",names[id])?.trim().slice(0,100);
      if(!name)return;
      checkpoint();
      names[id]=name;
      drawFields();
      update();
    });
    const removeTemplate=action("Xóa mẫu",()=>{
      const id=pageKey.slice(9);
      const layout=session.value.layout;
      if(Object.values(layout.pageSettings||{}).some(value=>value.template===id)){
        notify("Mẫu đang được dùng. Hãy đổi mẫu ở các trang liên quan trước."); return;
      }
      if(!confirm("Xóa mẫu tự tạo và các khối thuộc mẫu này?"))return;
      checkpoint();
      delete layout.templateNames[id];
      if(layout.templateOrder)layout.templateOrder=layout.templateOrder.filter(key=>key!==id);
      delete layout.pages[pageKey];
      for(const key of Object.keys(layout.design?.scopes||{}))
        if(key===pageKey||key.startsWith("component:"+pageKey+"/")) delete layout.design.scopes[key];
      drawPages();
      choosePage("home");
    });
    const duplicatePage = action("Nhân bản trang", () => {
      const sourceKey = pageKey;
      const layout = session.value.layout;
      const title = prompt("Tên bản sao", pages.get(sourceKey)[0] + " (bản sao)")?.trim().slice(0,100);
      if (!title) return;
      const stem = sourceKey.slice(5,65) + "-ban-sao";
      let id = stem;
      for (let suffix=2; Object.hasOwn(layout.pageNames,id); suffix++) id=stem+"-"+suffix;
      const targetKey = "page:" + id;
      checkpoint();
      layout.pageNames[id] = title;
      const ids=new Map();
      (layout.pages ||= {})[targetKey]=cloneBlocks(layout.pages[sourceKey]||[],ids);
      if(layout.pageOverrides?.[sourceKey]) layout.pageOverrides[targetKey]=clone(layout.pageOverrides[sourceKey]);
      if(layout.regionCopies?.[sourceKey]) layout.regionCopies[targetKey]=Object.fromEntries(
        Object.entries(layout.regionCopies[sourceKey]).map(([key,block])=>[key,cloneBlocks([block],ids)[0]]));
      if(layout.pageSettings?.[sourceKey]) {
        const settings=clone(layout.pageSettings[sourceKey]);
        if(settings.seo) delete settings.seo.canonical;
        layout.pageSettings[id]=settings;
      }
      for (const [scope,value] of Object.entries(layout.design?.scopes || {})) {
        if (scope === sourceKey) layout.design.scopes[targetKey] = clone(value);
        else if (scope.startsWith("component:"+sourceKey+"/")) {
          const former=scope.split("/").at(-1);
          layout.design.scopes["component:"+targetKey+"/"+(ids.get(former)||former)] = clone(value);
        }
      }
      drawPages();
      choosePage(targetKey);
    });
    const removePage = action("Xóa trang", () => {
      const id = pageKey.slice(5);
      const linked = object => object && typeof object === "object" && Object.entries(object).some(([key,value]) => {
        if (typeof value !== "string") return linked(value);
        if (!/(href|url|destination)$/i.test(key)) return false;
        try { return new URL(value,indexURL).searchParams.get("trang") === id; } catch { return false; }
      });
      const {layout, ...other} = session.value;
      if (linked(other) || linked({...layout, pages:{...layout.pages,[pageKey]:[]}})) {
        notify("Hãy gỡ liên kết đến trang này trong các khối và menu trước khi xóa."); return;
      }
      if (!confirm("Xóa trang và các khối riêng của trang này khỏi bản nháp?")) return;
      checkpoint();
      delete layout.pageNames[id];
      if(layout.pageOrder)layout.pageOrder=layout.pageOrder.filter(key=>key!==id);
      if (layout.pages) delete layout.pages[pageKey];
      if (layout.pageSettings) delete layout.pageSettings[id];
      if (layout.pageOverrides) delete layout.pageOverrides[pageKey];
      if (layout.regionCopies) delete layout.regionCopies[pageKey];
      for (const scope of Object.keys(layout.design?.scopes || {})) {
        if (scope === pageKey || scope.startsWith("component:" + pageKey + "/")) delete layout.design.scopes[scope];
      }
      drawPages();
      choosePage("home");
    });
    drawPages();
    function choosePage(key) {
      finishField();
      pageKey = key;
      selectedId = undefined;
      if (selected !== "design") selected = "layout";
      else if (designScope === "component") designScope = "page";
      pagePicker.value = key;
      pageHint.textContent = key === "page" ? "Áp dụng cho mọi trang nội dung." : key === "category" || key === "product"
        ? "Áp dụng cho tất cả. Xem thử với " + (key === "category" ? catalog.categories : catalog.products)[0].name
        : key.startsWith("page:") ? "Chọn trang này trong liên kết của nút hoặc menu." : key.startsWith("brand:") ? "Áp dụng khi lọc thương hiệu này." : key.includes(":") ? "Khối riêng nằm sau khối của mẫu chung." : "";
      websiteURL = new URL(pages.get(key)[1],previewURL);
      websiteURL.searchParams.set("mh-preview","1");
      if (includeCatalog.checked) {
        websiteURL.searchParams.set("mh-catalog-draft","1");
        websiteURL.searchParams.set("mh-base",session.baseSHA);
      }
      if (["category","product","page"].includes(key) || key.startsWith("template:")) websiteURL.searchParams.set("mh-template",key);
      frame.src = websiteURL.href;
      frame.title = "Xem thử · " + pages.get(key)[0];
      drawFields();
      update();
    }
    pagePicker.addEventListener("change", () => choosePage(pagePicker.value));
    const treeHost = element("div","","mh-studio-panel");
    navigation.append(element("h2", "Trang đang sửa"), pagePicker, newPage, renamePage, duplicatePage, removePage, newTemplate, copyTemplate, renameTemplate, removeTemplate, sortUp, sortDown, pageHint, treeHost);
    const choices = element("div", "", "site-edit-tab-list");
    navigation.append(choices);

    const preview = element("section", "", "site-edit-preview");
    preview.id = "site-edit-preview-pane";
    preview.setAttribute("aria-label", "Xem trước website");
    const previewTop = element("div", "", "site-edit-preview-top");
    const deviceLabel = element("label", "Thiết bị ");
    const deviceControl = element("select");
    devices.forEach(([name, width, height], index) => deviceControl.add(new Option(`${name} · ${width} × ${height}`, index)));
    deviceControl.add(new Option("Chiều rộng tùy chỉnh","custom"));
    deviceControl.value = String(device);
    deviceLabel.append(deviceControl);
    const widthText = element("span");
    const customLabel=element("label","Rộng (px) ");
    const widthInput=element("input");
    widthInput.type="number"; widthInput.min=320; widthInput.max=1920; widthInput.step=1;
    widthInput.value=customWidth;
    customLabel.append(widthInput);
    customLabel.hidden=device!=="custom";
    widthInput.addEventListener("change",()=>{
      if(!widthInput.validity.valid||!widthInput.value){widthInput.value=customWidth;return;}
      customWidth=widthInput.valueAsNumber;
      fitFrame();
      if(selected==="design")drawFields();
    });
    const zoomLabel=element("label","Tỷ lệ ");
    const zoomControl=element("select");
    for(const [value,label] of [[100,"Vừa khung"],[85,"85% khung"],[70,"70% khung"],[50,"50% khung"]])
      zoomControl.add(new Option(label,value));
    zoomControl.value=String(viewZoom);
    zoomControl.onchange=()=>{viewZoom=Number(zoomControl.value);fitFrame();};
    zoomLabel.append(zoomControl);
    const previewMode = action("Chế độ xem trước", () => {
      previewOnly = !previewOnly;
      syncPreviewMode();
      if (!previewOnly && frame.contentWindow?.location.href.split("#")[0] !== websiteURL.href) {
        frame.src = websiteURL.href;
      }
    });
    previewTop.append(deviceLabel, customLabel, zoomLabel, widthText, previewMode);
    const viewport = element("div", "", "site-edit-viewport");
    const deviceFrame = element("div", "", "site-edit-device");
    const frame = element("iframe");
    frame.title = "Bản xem trước trang chủ Minh Hải";
    frame.src = websiteURL.href;
    deviceFrame.append(frame);
    viewport.append(deviceFrame);
    preview.append(previewTop, viewport);
    const properties = element("section", "", "site-edit-properties");
    properties.id = "site-edit-properties-pane";
    properties.setAttribute("aria-label", "Thuộc tính khu vực");
    const paneControls = element("div", "", "site-edit-pane-controls");
    const propertyToggle = action("Chỉnh sửa", () => setPane("properties"));
    const previewToggle = action("Xem trước", () => setPane("preview"));
    propertyToggle.setAttribute("aria-controls", properties.id);
    previewToggle.setAttribute("aria-controls", preview.id);
    paneControls.append(propertyToggle, previewToggle);
    layout.append(navigation, paneControls, preview, properties);
    setPane(mobilePane);

    function setPane(pane) {
      mobilePane = pane;
      layout.dataset.mobilePane = pane;
      propertyToggle.setAttribute("aria-pressed", String(pane === "properties"));
      previewToggle.setAttribute("aria-pressed", String(pane === "preview"));
    }

    const conflictNotice = element("div", "", "panel site-edit-conflict");
    conflictNotice.hidden = !session.conflict;
    conflictNotice.append(
      element("p", "Website đã thay đổi kể từ khi tạo bản nháp. Bạn có thể tải bản nháp cũ xuống hoặc tạo bản nháp mới từ dữ liệu hiện tại."),
      action("Tạo từ dữ liệu hiện tại", newDraft)
    );
    main.append(header, draftBar, conflictNotice, layout);

    let previewUpdate = 0;
    let stopMeasuring;
    let inputSnapshot;
    const resize = new ResizeObserver(fitFrame);
    resize.observe(viewport);
    deviceControl.addEventListener("change", () => {
      device = deviceControl.value==="custom"?"custom":Number(deviceControl.value);
      customLabel.hidden=device!=="custom";
      fitFrame();
      if (selected === "design") drawFields();
    });
    frame.addEventListener("load", () => {
      sendPreviewSnapshot();
      updatePreview();
      syncPreviewMode();
      focusPreview();
    });
    window.addEventListener("message", selectFromPreview);

    function fitFrame() {
      const width=frameWidth(),height=devices[device]?.[2]||900;
      const available = Math.max(1, viewport.clientWidth - 20);
      const zoom = Math.min(1, available / width)*viewZoom/100;
      deviceFrame.style.width = `${Math.round(width*zoom)}px`;
      deviceFrame.style.height = `${Math.round(height * zoom)}px`;
      frame.style.width = `${width}px`;
      frame.style.height = `${height}px`;
      frame.style.transform = `scale(${zoom})`;
      widthText.textContent = `Tỷ lệ xem ${Math.round(zoom * 100)}%`;
    }

    function syncPreviewMode() {
      previewMode.setAttribute("aria-pressed", String(previewOnly));
      previewMode.textContent = previewOnly ? "Quay lại chỉnh sửa" : "Chế độ xem trước";
      frame.contentWindow?.postMessage({ type: "mh-site-editor-mode", editing: !previewOnly }, location.origin);
    }

    function focusPreview() {
      const design = selected === "design";
      const id = design && designScope !== "component" ? undefined : selectedId;
      frame.contentWindow?.postMessage({ type: "mh-site-focus", section: design ? "layout" : selected, id }, location.origin);
    }

    function selectFromPreview(event) {
      if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
      if (event.data?.type==="mh-editor-ready") { sendPreviewSnapshot(); return; }
      if (previewOnly || event.data?.type !== "mh-site-section" || !Object.hasOwn(sections, event.data.section)) return;
      if (event.data.section === "layout") {
        selectedId = event.data.id;
        if (selected === "design" && selectedId) {
          designScope = "component";
          selectSection("design", false);
          return;
        }
      }
      selectSection(event.data.section, false, event.data.item);
    }

    function catalogForPreview() {
      if (!includeCatalog.checked) return catalog;
      if(session.bundle?.catalog?.baseSHA===session.baseSHA)return session.bundle.catalog;
      try {
        const saved=JSON.parse(localStorage.getItem(catalogKey));
        if (saved?.baseSHA===session.baseSHA&&Array.isArray(saved.products)&&Array.isArray(saved.categories)) return saved;
      } catch {}
      return null;
    }

    function sendPreviewSnapshot() {
      const values=catalogForPreview();
      const target=frame.contentWindow;
      if (!values) {
        target?.postMessage({type:"mh-editor-unavailable"},location.origin);
        return;
      }
      target?.postMessage({type:"mh-editor-snapshot",snapshot:{
        base:session.baseSHA,site:session.value,products:values.products,categories:values.categories,
        media:includeCatalog.checked?session.bundle?.media?.images:undefined
      }},location.origin);
    }

    function updatePreview() {
      frame.contentWindow?.postMessage({ type: "mh-site-preview", data: session.value }, location.origin);
      frame.contentWindow?.postMessage({ type: "mh-design-theme", theme: selected === "design" ? designTheme : "system" }, location.origin);
    }

    function update() {
      const changed = !identical(session.value, session.saved);
      status.textContent = changed ? "Có thay đổi chưa lưu"
        : identical(session.value, session.base) ? "Đang xem dữ liệu website" : "Đã lưu bản nháp trong trình duyệt";
      save.disabled = !changed || session.conflict;
      fullPreview.hidden = !session.id || changed || session.conflict;
      if (!fullPreview.hidden) {
        const target = new URL(websiteURL);
        target.searchParams.delete("mh-preview");
        target.searchParams.set("mh-draft",session.id);
        fullPreview.href = target.href;
      }
      // The destination requires the saved draft on this origin.
      publish.hidden = changed || session.conflict || !session.id ||
        (!includeCatalog.checked&&identical(session.saved,session.base));
      attach.disabled=!session.id||session.conflict;
      detach.hidden=!session.bundle;
      includeLabel.hidden=session.conflict;
      conflictNotice.hidden = !session.conflict;
      rename.disabled = !session.id;
      duplicate.disabled = !session.id;
      deleteDraft.disabled = !session.id;
      history.disabled = !session.id && !session.library.drafts.length;
      undo.disabled = !session.undo.length;
      redo.disabled = !session.redo.length;
      cancelAnimationFrame(previewUpdate);
      previewUpdate = requestAnimationFrame(updatePreview);
    }

    function checkpoint(previous = clone(session.value)) {
      if (!session.undo.length || !identical(previous, session.undo.at(-1))) session.undo.push(previous);
      if (session.undo.length > 40) session.undo.shift();
      session.redo = [];
    }

    function finishField() {
      if (inputSnapshot && !identical(inputSnapshot, session.value)) checkpoint(inputSnapshot);
      inputSnapshot = undefined;
    }

    function restoreFrom(from, to) {
      finishField();
      if (!session[from].length) return;
      session[to].push(clone(session.value));
      session.value = session[from].pop();
      drawFields();
      update();
    }

    function persist(drafts, active) {
      const library = { drafts, active };
      try {
        if (librarySnapshot === undefined || localStorage.getItem(libraryKey) !== librarySnapshot) {
          notify("Không ghi đè thư viện đã thay đổi. Hãy tải bản nháp đang sửa xuống trước khi mở lại Workspace.");
          return false;
        }
        const raw = JSON.stringify(library);
        localStorage.setItem(libraryKey,raw);
        librarySnapshot = raw;
      }
      catch {
        notify("Trình duyệt không lưu được. Hãy tải bản nháp xuống để giữ nội dung.");
        return false;
      }
      session.library = library;
      return true;
    }

    function drawDraftPicker() {
      picker.replaceChildren(new Option("Dữ liệu website", ""));
      session.library.drafts.forEach(item => picker.add(new Option(item.name, item.id)));
      picker.value = session.id;
    }

    function canSwitchDraft() {
      finishField();
      return identical(session.value, session.saved) || confirm("Bỏ các chỉnh sửa chưa lưu của bản nháp đang mở?");
    }

    function switchDraft(draft, remember = true) {
      if (remember && !persist(session.library.drafts, draft?.id || "")) {
        drawDraftPicker();
        return;
      }
      activate(draft);
      includeCatalog.checked=Boolean(draft?.bundle);
      openItem = undefined;
      drawDraftPicker();
      drawPages();
      choosePage(pages.has(pageKey)?pageKey:"home");
    }

    function replaceBundle(bundle) {
      const item=session.library.drafts.find(entry=>entry.id===session.id);
      if(!item)return false;
      const next={...item};
      if(bundle)next.bundle=bundle;
      else delete next.bundle;
      if(!persist(session.library.drafts.map(entry=>entry.id===next.id?next:entry),next.id))return false;
      session.bundle=bundle;
      includeCatalog.checked=Boolean(bundle);
      drawPages();
      choosePage(pages.has(pageKey)?pageKey:"home");
      return true;
    }

    function attachBundle() {
      try{
        const saved=JSON.parse(localStorage.getItem(catalogKey));
        if(saved&&saved.baseSHA!==session.baseSHA)throw new Error("Nháp catalog không cùng SHA gốc.");
        const source=saved||catalog;
        if(!Array.isArray(source.products)||!Array.isArray(source.categories))throw new Error("Thiếu dữ liệu catalog.");
        const bundle={
          catalog:{baseSHA:session.baseSHA,products:source.products,categories:source.categories},
          media:window.MHMediaDraft.capture(session.baseSHA)
        };
        if(replaceBundle(bundle))notify("Đã giữ bản catalog và ảnh riêng trong nháp này.");
      }catch(error){notify(error.message||"Chưa gắn được bản nháp catalog.");}
    }
    function detachBundle() {
      if(confirm("Bỏ phần catalog và ảnh đã gắn khỏi bản nháp này?"))replaceBundle(null);
    }

    function draftName(defaultName = "") {
      return prompt("Đặt tên bản nháp", defaultName)?.trim().slice(0, 100) || "";
    }

    function createDraft(name, base = session.base, data = session.base) {
      return { id: crypto.randomUUID(), name, baseSHA:session.baseSHA, base: clone(base), data: clone(data), history: [snapshot(data)] };
    }

    function newDraft() {
      if (!canSwitchDraft()) return;
      const name = draftName();
      if (!name) return;
      const item = createDraft(name);
      if (persist([...session.library.drafts, item], item.id)) switchDraft(item, false);
    }

    function renameDraft() {
      const current = session.library.drafts.find(item => item.id === session.id);
      if (!current) return;
      const name = draftName(current.name);
      if (!name || name === current.name) return;
      const drafts = session.library.drafts.map(item => item.id === current.id ? { ...item, name } : item);
      if (persist(drafts, current.id)) drawDraftPicker();
    }

    function duplicateDraft() {
      finishField();
      const current = session.library.drafts.find(item => item.id === session.id);
      if (!current) return;
      const name = draftName(`${current.name} (bản sao)`);
      if (!name) return;
      const item = createDraft(name, current.base, session.value);
      item.baseSHA=current.baseSHA;
      if(current.bundle)item.bundle=clone(current.bundle);
      if (persist([...session.library.drafts, item], item.id)) {
        switchDraft(item, false);
        notify("Đã tạo bản nháp độc lập từ nội dung đang mở.");
      }
    }

    function saveDraft() {
      finishField();
      if (session.conflict) return;
      const valid = [...properties.querySelectorAll("input,textarea,select")].find(input => !input.validity.valid);
      if (valid) { valid.reportValidity(); return; }
      const current = session.library.drafts.find(item => item.id === session.id);
      const name = current?.name || draftName();
      if (!name) return;
      const previous = versionsOf(current);
      const saved = previous.length ? previous : current ? [{ at: null, data: clone(current.data) }] : [];
      const item = current
        ? { ...current, data: clone(session.value), history: [...saved, snapshot(session.value)] }
        : createDraft(name, session.base, session.value);
      const drafts = current ? session.library.drafts.map(draft => draft.id === item.id ? item : draft)
        : [...session.library.drafts, item];
      if (!persist(drafts, item.id)) return;
      session.id = item.id;
      session.saved = clone(item.data);
      drawDraftPicker();
      update();
      notify("Đã lưu bản nháp trong trình duyệt.");
    }

    async function publishDraft() {
      if(!session.id||session.conflict||publish.disabled||!identical(session.value,session.saved))return;
      publish.disabled=true;
      const captured=librarySnapshot;
      let catalogRaw;
      try {
        const payload={base:session.baseSHA,site:session.saved};
        if(includeCatalog.checked){
          if(!session.bundle)catalogRaw=localStorage.getItem(catalogKey);
          const catalog=session.bundle?.catalog||JSON.parse(catalogRaw);
          if(!catalog||catalog.baseSHA!==session.baseSHA)
            throw new Error("Nháp catalog cần có cùng SHA gốc với nháp website.");
          Object.assign(payload,{products:catalog.products,categories:catalog.categories});
        }
        const body=JSON.stringify(window.MHMediaDraft.forPayload(payload,includeCatalog.checked?session.bundle?.media:undefined));
        const request=async suffix=>{
          const response=await fetch("/api/workspace/site/"+suffix,{method:"POST",body,
            headers:{"Content-Type":"application/json"},redirect:"error"});
          const result=await response.json();
          if(!response.ok)throw new Error(result.message||"Chưa xác nhận thao tác.");
          return result;
        };
        const checked=await request("check");
        if(!checked.valid||checked.base!==payload.base)throw new Error("SHA kiểm tra không khớp bản nháp.");
        const labels={"data/site.json":"giao diện và nội dung","data/products.json":"sản phẩm","data/categories.json":"danh mục"};
        const scope=checked.paths.map(path=>labels[path]||(checked.removed?.includes(path)?"gỡ "+path.split("/").at(-1):"ảnh mới")).join(", ");
        const usage=checked.capacity;
        const budget=usage?" Bản mới: "+usage.files+"/"+usage.maxFiles+" tệp, "+usage.bytes+"/"+usage.maxBytes+" byte.":"";
        if(!confirm("Xuất bản staging từ SHA "+payload.base.slice(0,7)+" gồm "+scope+"?"+budget))return;
        if(captured!==localStorage.getItem(libraryKey)||
           (catalogRaw!==undefined&&catalogRaw!==localStorage.getItem(catalogKey))||
           !identical(session.saved,payload.site)||!identical(session.value,payload.site))
          throw new Error("Bản nháp đã đổi. Lưu và kiểm tra lại.");
        const result=await request("publish");
        session.conflict=true;
        notify((result.status==="queued"?"Đã commit và gửi triển khai ":"Đã commit. Kiểm tra triển khai ")+result.sha.slice(0,7));
        update();
      }catch(error){notify(error.message||"Chưa xác nhận xuất bản.");}
      finally{publish.disabled=false;}
    }

    async function importDraft() {
      const file = importControl.files[0];
      importControl.value = "";
      if (!file || !canSwitchDraft()) return;
      let base, data, name, history, importedSHA, bundle;
      try {
        if(file.size>4194304)throw new Error("Tệp bản nháp vượt giới hạn 4 MiB.");
        const record = JSON.parse(await file.text());
        safeDraft(record);
        if (record?.format === "minh-hai-site-draft-v1") {
          ({base,data,name,history,baseSHA:importedSHA,bundle}=record);
          if(importedSHA&&!/^[a-f0-9]{40}$/.test(importedSHA))throw new Error("SHA của bản nháp không hợp lệ.");
          if(bundle&&(!importedSHA||bundle.catalog?.baseSHA!==importedSHA||
            !Array.isArray(bundle.catalog.products)||!Array.isArray(bundle.catalog.categories)||
            !window.MHMediaDraft.validCapture(bundle.media)))throw new Error("Gói catalog hoặc ảnh không hợp lệ.");
          if (!isSite(base) || !isSite(data)) throw new Error("Tệp bản nháp thiếu dữ liệu website.");
        } else if (isSite(record)) {
          base = session.base;
          data = record;
        } else throw new Error("Chọn bản nháp đã tải xuống hoặc tệp site.json.");
      } catch (error) {
        notify(error instanceof SyntaxError ? "Tệp JSON không hợp lệ." : error.message);
        return;
      }
      const title = draftName(typeof name === "string" ? name : file.name.replace(/\.json$/i, ""));
      if (!title) return;
      const item = createDraft(title, base, data);
      if(importedSHA)item.baseSHA=importedSHA;
      if(bundle)item.bundle=bundle;
      const importedHistory = versionsOf({ history });
      if (importedHistory.length) item.history = importedHistory;
      if (persist([...session.library.drafts, item], item.id)) {
        switchDraft(item, false);
        notify("Đã nhập một bản nháp riêng.");
      }
    }

    function download() {
      const current = session.library.drafts.find(item => item.id === session.id);
      const data = {
        format: "minh-hai-site-draft-v1", name: current?.name || "Bản nháp",
        baseSHA:current?.baseSHA||session.baseSHA, base: current?.base || session.base, data: session.value, history: versionsOf(current),
        ...(current?.bundle?{bundle:current.bundle}:{}),
      };
      const file = new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = element("a");
      link.href = url;
      link.download = "minh-hai-site-draft.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function changesBetween(previous, next, path = []) {
      if (identical(previous, next)) return [];
      if (isRecord(previous) && isRecord(next)) {
        const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
        return [...keys].flatMap(key => changesBetween(previous[key], next[key], [...path, key]));
      }
      return [{ path, previous, next }];
    }

    function openHistory() {
      finishField();
      const current = session.library.drafts.find(item => item.id === session.id);
      const versions = versionsOf(current).toReversed();
      const alternatives = session.library.drafts.filter(item => item.id !== session.id)
        .map(item => ({ label: item.name, data: item.data }));
      const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "medium" });
      alternatives.unshift(...versions.map((version, index) => ({
        label: version.at === null ? "Bản lưu trước khi có lịch sử"
          : `Phiên bản ${versions.length - index} · ${dateFormat.format(new Date(version.at))}`,
        data: version.data, restorable: true,
      })));
      alternatives.push({ label: "Dữ liệu website hiện tại", data: session.base });

      const dialog = element("dialog", "", "site-edit-history");
      dialog.setAttribute("aria-labelledby", "site-edit-history-title");
      const title = element("h2", "Lịch sử & so sánh");
      title.id = "site-edit-history-title";
      const heading = element("header");
      heading.append(title, action("Đóng", () => dialog.close()));
      const body = element("div", "", "site-edit-history-body");
      const label = element("label", "Đối chiếu nội dung đang mở với");
      const select = element("select");
      alternatives.forEach((item, index) => select.add(new Option(item.label, index)));
      select.value = "0";
      label.append(select);
      const result = element("div");
      const footer = element("footer");
      const restore = action("Nạp phiên bản vào trình chỉnh sửa", () => {
        const target = alternatives[Number(select.value)];
        if (!target.restorable || identical(target.data, session.value)) return;
        checkpoint();
        session.value = clone(target.data);
        drawFields();
        update();
        dialog.close();
        notify("Đã nạp phiên bản. Lưu bản nháp để giữ thay đổi này.");
      }, "primary");
      footer.append(restore);
      body.append(label, result);
      dialog.append(heading, body, footer);
      main.append(dialog);
      dialog.addEventListener("close", () => { dialog.remove(); history.focus(); }, { once: true });
      select.addEventListener("change", drawComparison);
      drawComparison();
      dialog.showModal();

      function drawComparison() {
        const target = alternatives[Number(select.value)];
        const changes = changesBetween(target.data, session.value);
        const summary = element("p", changes.length ? `${changes.length} mục khác nhau` : "Nội dung trùng khớp.", "muted");
        summary.setAttribute("role", "status");
        result.replaceChildren(summary);
        restore.hidden = !target.restorable;
        restore.disabled = changes.length === 0;
        footer.hidden = restore.hidden;
        const stringify = value => value === undefined ? "Chưa có giá trị"
          : typeof value === "string" ? value || "Chuỗi trống" : JSON.stringify(value, null, 2);
        for (const { path, previous, next } of changes) {
          const item = element("details", "", "site-edit-comparison");
          const [section, ...fields] = path;
          const field = sections[section]?.fields.find(([key]) => key === fields.join("."));
          const heading = element("summary", [sections[section]?.label || section, field?.[1] || fields.join(" → ")].filter(Boolean).join(" → "));
          const comparison = element("div", "", "site-edit-comparison-values");
          for (const [label, value] of [["Bản đối chiếu", previous], ["Nội dung đang mở", next]]) {
            const column = element("div");
            column.append(element("h3", label), element("pre", stringify(value)));
            comparison.append(column);
          }
          item.append(heading, comparison);
          result.append(item);
        }
      }
    }

    let openItem;
    let dragging;
    function selectSection(name, fromNavigator, entry) {
      finishField();
      selected = name;
      openItem = typeof entry === "string" ? entry : undefined;
      if (!fromNavigator || matchMedia("(max-width: 680px)").matches) setPane("properties");
      drawFields();
      if (openItem) {
        const item = properties.querySelector(".site-edit-item[open]");
        if (item) {
          item.querySelector("summary").focus({preventScroll:true});
          item.scrollIntoView({block:"nearest",behavior:"instant"});
          update();
          return;
        }
      }
      if (fromNavigator) {
        choices.querySelector('[aria-pressed="true"]').focus();
        focusPreview();
      } else {
        properties.querySelector("h2").focus();
      }
      update();
    }

    function drawFields() {
      stopMeasuring?.();
      drawPages();
      if (!pages.has(pageKey)) { choosePage("home"); return; }
      if (!["layout","design"].includes(selected)) selectedId = undefined;
      newTemplate.hidden = duplicatePage.hidden = renamePage.hidden = removePage.hidden = !pageKey.startsWith("page:");
      copyTemplate.hidden=renameTemplate.hidden=removeTemplate.hidden=!pageKey.startsWith("template:");
      sortUp.hidden=sortDown.hidden=!(pageKey.startsWith("page:")||pageKey.startsWith("template:"));
      if(!sortUp.hidden){
        const [type,id]=pageKey.split(":");
        const layout=session.value.layout;
        const order=orderedIDs(type==="page"?layout.pageNames:layout.templateNames,type==="page"?layout.pageOrder:layout.templateOrder);
        sortUp.disabled=order.indexOf(id)<=0;
        sortDown.disabled=order.indexOf(id)>=order.length-1;
      }
      treeHost.replaceChildren();
      choices.replaceChildren();
      for (const [name, section] of Object.entries(sections)) {
        if (name === "consultation" && !isCategory()) continue;
        if (name === "brandProfiles" && pageKey !== "brands") continue;
        if (name === "pageSettings" && !pageKey.startsWith("page:")) continue;
        if (pageKey !== "home" && !["layout","design","consultation","header","footer","contact","brandProfiles","pageSettings"].includes(name)) continue;
        const choice = action(section.label, () => selectSection(name, true));
        choice.setAttribute("aria-pressed", String(name === selected));
        choices.append(choice);
      }
      const section = sections[selected];
      const fields = element("div", "", "site-edit-fields");
      if (selected === "brandProfiles") {
        fields.append(makeList("brands","Hồ sơ thương hiệu",[
          ["name","Tên hiển thị"],["aliases","Tên cũ hoặc tên khác, mỗi tên một dòng","lines"],
          ["logo","Logo","asset"],["logo_alt","Mô tả logo"],["description","Giới thiệu","textarea"],
          ["website","Trang web chính thức"],["visible","Hiện trên trang thương hiệu","checkbox"],
          ["seo.title","Tiêu đề SEO"],["seo.description","Mô tả SEO","textarea"]
        ]));
      } else if (selected === "pageSettings") {
        const prefix = "layout.pageSettings." + pageKey.slice(5);
        fields.append(makeField(prefix+".template","Mẫu bố cục","select",Object.entries(session.value.layout?.templateNames||{})));
        for (const [suffix,label,type] of [
          ["visible","Cho phép khách truy cập","checkbox"], ["seo.title","Tiêu đề SEO","text"],
          ["seo.description","Mô tả SEO","textarea"], ["seo.image","Ảnh chia sẻ","asset"],
          ["seo.canonical","URL chính","text"]
        ]) fields.append(makeField(prefix+"."+suffix,label,type));
      } else if (selected === "layout") {
        const native = {hero:"hero",categories:"showcase",about:"about",contact:"contact"};
        function activeSection() {
          if (pageKey !== "home") return;
          const blocks = window.MHStudio.normalize(session.value.layout).blocks;
          return native[(selectedId ? blocks.find(b=>b.id===selectedId) : blocks[0])?.type];
        }
        const edit = action("Chỉnh nội dung khu vực", () => { if (activeSection()) selectSection(activeSection(),true); });
        edit.hidden = !activeSection();
        fields.append(edit);
        const componentPanel = element("div");
        const measurements = element("div");
        fields.append(measurements);
        function watch(id) {
          stopMeasuring?.();
          stopMeasuring = window.MHLayout?.watch(measurements,frame,id);
        }
        watch(selectedId);
        if (window.MHComponentPanel) {
          window.MHComponentPanel.mount(componentPanel, {
            value: session.value.layout, pageKey, selectedId, treeHost, pages,
            original: id => frame.contentWindow?.MHStudio?.originals.get(id) || {},
            onTemplate: key => choosePage(key),
            onFinish() { finishField(); update(); },
            onSelect(id) {
              selectedId = id;
              watch(id);
              edit.hidden = !activeSection();
              if (matchMedia("(max-width: 680px)").matches) {
                setPane("properties");
                paneControls.scrollIntoView({ block:"start", behavior:"instant" });
              }
              requestAnimationFrame(focusPreview);
            },
            onChange(value, typing = false) {
              if (typing) inputSnapshot ??= clone(session.value);
              else checkpoint();
              session.value.layout = value;
              update();
            },
          });
        } else {
          componentPanel.textContent = "Không tải được công cụ bố cục trang chủ.";
        }
        const styleBlock = action("Thiết kế khối này", () => {
          selectedId = treeHost.querySelector("[data-studio-open=true]")?.dataset.studioBlock;
          designScope = "component";
          selectSection("design", false);
          focusPreview();
        });
        if (window.MHDesign && treeHost.querySelector("[data-studio-block]")) fields.prepend(styleBlock);
        fields.append(componentPanel);
      }
      if (selected === "design") drawDesign(fields);
      for (const [path, label, type, options] of section.fields) {
        const key = keyFor(selected, path);
        if (type === "list") fields.append(makeList(key, label, options));
        else fields.append(makeField(key, label, type, options));
      }
      if (selected === "consultation") drawConsultation(fields);
      if (selected === "map" && !read(session.value, "contact.map.embed_url")) {
        fields.prepend(element("p", "Chưa có URL nhúng. Website sẽ hiện liên kết địa chỉ đã cấu hình.", "muted"));
      }
      if (selected === "seo") fields.append(makeSearchPreview());
      const reset = action("Khôi phục khu vực", () => {
        checkpoint();
        if (selected === "layout") {
          const layout = session.value.layout ||= {};
          selectedId = undefined;
          for (const r of window.MHStudio.regionsFor(pageKey)) {
            if (r.scope !== pageKey) continue;
            const initial = session.base.layout?.regions?.[r.key];
            if (initial) (layout.regions ||= {})[r.key] = clone(initial);
            else if (layout.regions) delete layout.regions[r.key];
          }
          if (pageKey === "home") layout.blocks = clone(session.base.layout?.blocks || []);
          else {
            (layout.pages ||= {})[pageKey] = clone(session.base.layout?.pages?.[pageKey] || []);
            if (layout.regionCopies) {
              const copy = session.base.layout?.regionCopies?.[pageKey];
              if (copy) layout.regionCopies[pageKey] = clone(copy);
              else delete layout.regionCopies[pageKey];
            }
            if (layout.pageOverrides) {
              const initial = session.base.layout?.pageOverrides?.[pageKey];
              if (initial) layout.pageOverrides[pageKey] = clone(initial);
              else delete layout.pageOverrides[pageKey];
            }
          }
        } else if (selected === "consultation") {
          const settings = session.value.layout?.consultation;
          if (categoryKey()) {
            if (settings?.categories) delete settings.categories[categoryKey()];
          } else if (settings) delete settings.defaults;
        }
        for (const [path] of section.fields) {
          const key = keyFor(selected, path);
          const original = read(session.base, key);
          write(session.value, key, original === undefined ? undefined : clone(original));
        }
        drawFields();
        update();
      });
      if (selected === "consultation") reset.textContent = categoryKey() ? "Khôi phục kế thừa" : "Về mặc định";
      if (selected === "layout") reset.textContent = "Khôi phục bố cục trang này";
      const heading = element("h2", section.label);
      heading.tabIndex = -1;
      properties.replaceChildren(heading, fields, reset);
      if (selected === "design") reset.remove();
    }

    function designComponents() {
      const { normalize, definitions, regionsFor, regionTree, templateBlocks, resolve } = window.MHStudio;
      const state = normalize(session.value.layout);
      const options = new Map();
      function add(block, context) {
        const name = (block.name || block.props.title || block.props.text || definitions[block.type].label).slice(0, 56);
        options.set(block.id, context ? context + " › " + name : name);
        block.children.forEach(child => add(child, name));
      }
      const generic = pages.get(pageKey)?.[1]?.includes("danh-muc/?");
      for (const region of regionsFor(pageKey)) {
        if (generic && ["categoryActions","categoryArticle","categoryAdvice","categoryNeeds"].includes(region.key)) continue;
        add(resolve(regionTree(state, region, pageKey), state.shared));
      }
      templateBlocks(state, pageKey).forEach(item => add(item, "Mẫu"));
      for (const item of pageKey === "home" ? state.blocks : state.pages[pageKey] || []) add(resolve(item, state.shared));
      return options;
    }

    function drawDesign(host) {
      const engine = window.MHDesign;
      if (!engine) {
        host.append(element("p", "Không tải được Hệ thiết kế. Vui lòng tải lại trang.", "mh-studio-error"));
        return;
      }
      const current = pages.get(pageKey)?.[0];
      const components = designComponents();
      const template = engine.scopeKey("template", pageKey,undefined,session.value.layout);
      const sample = ["category", "product", "page"].includes(pageKey)||pageKey.startsWith("template:");
      if (!components.has(selectedId)) selectedId = undefined;
      if (designScope === "template" && !template) designScope = "page";
      if (designScope === "page" && sample) designScope = "template";
      if (designScope === "component" && !selectedId) designScope = sample ? "template" : "page";
      const templateName = pages.get(template)?.[0] || pages.get(template?.slice(9))?.[0] || "Mẫu chung";
      const scopes = [
        ["global", "Toàn website"],
        ...(template ? [["template", "Mẫu · " + templateName.replace(/^Mẫu /,"")]] : []),
        ...(!sample ? [["page", "Trang · " + current]] : []),
        ...(components.size ? [["component", "Một khối"]] : []),
      ];
      const screen = designDevice();
      const theme = designTheme;
      const componentId = designScope === "component" ? selectedId : undefined;
      const key = engine.scopeKey(designScope, pageKey, componentId,session.value.layout);
      function picker(label, options, value, adjust) {
        const group = element("label", label);
        const control = element("select");
        for (const [id, text] of options) control.add(new Option(text, id));
        control.value = value;
        control.addEventListener("change", () => {
          finishField();
          adjust(control.value);
          drawFields();
          update();
          properties.querySelector('[data-design-picker="' + label + '"]')?.focus({preventScroll:true});
          requestAnimationFrame(focusPreview);
        });
        control.dataset.designPicker = label;
        group.append(control);
        return group;
      }
      host.classList.add("site-design");
      host.append(picker("Phạm vi chỉnh sửa", scopes, designScope, value => {
        designScope = value;
        if (value === "component") selectedId ||= components.keys().next().value;
      }));
      if (componentId) host.append(picker("Khối đang chỉnh", components, componentId, id => { selectedId = id; }));
      const modes = element("div", "", "site-design-modes");
      modes.append(
        picker("Giao diện", [["light","Sáng"],["dark","Tối"]], theme, value => { designTheme = value; }),
        picker("Thiết bị áp dụng", [["base","Mặc định"],["tablet","Máy tính bảng"],["mobile","Điện thoại"]], screen, value => {
          device = { base:0, tablet:3, mobile:4 }[value];
          deviceControl.value = String(device);
          customLabel.hidden=true;
          fitFrame();
        })
      );
      const rules = {
        global: "Mọi trang kế thừa các thiết lập này, trừ nơi đã đặt riêng.",
        template: "Áp dụng cho những trang dùng mẫu này, trừ nơi đã đặt riêng.",
        page: "Chỉ thay đổi trang “" + current + "”.",
        component: "Chỉ thay đổi khối được chọn. Kiểu riêng trong Bố cục & thư viện có thể được ưu tiên.",
      };
      host.append(modes, element("p", rules[designScope] + (screen === "base" ? " Thiết bị nhỏ hơn có thể kế thừa." : ""), "mh-studio-hint"));
      if (!key) return;
      const sourceName = source => {
        if (source === "default") return "Mặc định";
        if (source === "global") return "Toàn website";
        if (source.startsWith("template:")) return "Mẫu chung";
        if (source.startsWith("component:")) return source === key ? "Khối này" : "Khối trong mẫu";
        return "Trang này";
      };
      const design = () => session.value.layout?.design;
      const local = () => design()?.scopes?.[key]?.[theme]?.[screen];
      const resolve = () => {
        // Edit this layer's values, even if a more specific rule shadows them in the preview.
        const scopes = design()?.scopes || {};
        const visible = { global: scopes.global };
        if (designScope !== "global" && template) {
          const generic=engine.scopeKey("template",pageKey);
          if(generic)visible[generic]=scopes[generic];
          visible[template]=scopes[template];
        }
        if (designScope === "page" || componentId) visible[pageKey] = scopes[pageKey];
        if (componentId) return engine.resolve(design(), pageKey, componentId, theme, screen,{layout:session.value.layout});
        return engine.resolve({ scopes: visible }, pageKey, componentId, theme, screen,{layout:session.value.layout});
      };
      function commit(field, value) {
        const previous = local()?.[field];
        if (previous === value) return;
        finishField();
        checkpoint();
        if (value === undefined) {
          const layout = session.value.layout;
          const scopes = layout.design.scopes;
          const levels = [local(), scopes[key][theme], scopes[key], scopes, layout.design, layout];
          for (const [index, property] of [field,screen,theme,key,"scopes","design"].entries()) {
            delete levels[index][property];
            if (Object.keys(levels[index]).length) break;
          }
          if (!Object.keys(layout).length && !session.base.layout) delete session.value.layout;
        } else {
          const layout = session.value.layout ||= {};
          const scopes = (layout.design ||= {}).scopes ||= {};
          const mode = (scopes[key] ||= {})[theme] ||= {};
          (mode[screen] ||= {})[field] = value;
        }
        update();
      }
      const groups = new Map();
      const resolved = resolve();
      for (const [field, spec] of Object.entries(engine.fields)) {
        const color = spec.type === "color";
        const category = spec.group || (color ? "Màu sắc" : "Kích thước & khoảng cách");
        if (!groups.has(category)) {
          const group = element("details", "", "site-design-group");
          group.open = true;
          group.append(element("summary", category));
          host.append(group);
          groups.set(category, group);
        }
        const row = element("div", "", "site-design-field");
        const label = element("label", spec.label + (spec.unit ? " (" + spec.unit + ")" : ""));
        const inputs = element("div", "", "site-design-values");
        const control = element("input");
        control.type = spec.type;
        control.dataset.designToken = field;
        if (!color) {
          for (const attribute of ["min", "max", "step"]) {
            if (spec[attribute] != null) control[attribute] = String(spec[attribute]);
          }
        }
        control.setAttribute("aria-label",spec.label);
        label.htmlFor = control.id = "site-design-" + field;
        const hex = color && element("input");
        if (color) {
          hex.type = "text";
          hex.maxLength = 7;
          hex.pattern = "#[a-fA-F0-9]{6}";
          hex.spellcheck = false;
          hex.setAttribute("aria-label", "Mã màu " + spec.label.toLocaleLowerCase("vi"));
          control.addEventListener("input", () => { hex.value = control.value; });
        }
        const source = element("small", "", "mh-studio-hint");
        const error = element("small", "", "mh-studio-error");
        error.setAttribute("role","alert");
        const reset = action("Đặt lại", () => {
          commit(field, undefined);
          refresh(resolve()[field]);
          control.focus({preventScroll:true});
        });
        reset.setAttribute("aria-label","Đặt lại " + spec.label.toLocaleLowerCase("vi"));
        reset.title = "Xóa thiết lập riêng cho thuộc tính này";
        function refresh(result) {
          const own = Object.hasOwn(local() || {}, field);
          reset.disabled = !own;
          error.hidden = true;
          control.value = result.value;
          if (color) hex.value = control.value;
          const deviceName = { base: "Chung", tablet: "Máy tính bảng", mobile: "Điện thoại" }[result.device];
          source.textContent = (own ? "Đã đặt riêng" : "Kế thừa") + " · " + sourceName(result.source)
            + (result.source === "default" ? "" : " · " + deviceName);
          row.dataset.source = result.source;
          row.dataset.override = String(own);
        }
        function saveValue(input) {
          if (!input.value || !input.validity.valid) {
            error.textContent = color ? "Nhập mã màu gồm # và 6 ký tự từ 0–9, A–F." :
              "Chưa áp dụng. Nhập từ " + spec.min + " đến " + spec.max + (spec.step ? ", bước " + spec.step : "") + ".";
            error.hidden = false;
            return;
          }
          commit(field, color ? input.value.toLowerCase() : input.valueAsNumber);
          refresh(resolve()[field]);
        }
        control.addEventListener("change", () => saveValue(control));
        inputs.append(control);
        if (color) {
          hex.addEventListener("change", () => saveValue(hex));
          inputs.append(hex);
        }
        inputs.append(reset);
        row.append(label,inputs,source,error);
        refresh(resolved[field]);
        groups.get(category).append(row);
      }
    }

    function makeSearchPreview() {
      const result = element("section", "", "panel");
      result.dataset.seoPreview = "";
      result.append(
        element("h3", "Xem trước kết quả tìm kiếm"),
        element("p", read(session.value, "seo.title") || read(session.value, "hero.title") || "Minh Hải TN", "site-edit-seo-title"),
        element("p", read(session.value, "seo.canonical") || indexURL.origin, "muted"),
        element("p", read(session.value, "seo.description") || read(session.value, "hero.description") || "", "site-edit-seo-description")
      );
      return result;
    }

    function drawConsultation(fields) {
      const key = categoryKey();
      const values = window.MHData.consultation(session.value, key);
      const current = session.value.layout?.consultation;
      const own = key ? current?.categories?.[key] : current?.defaults;
      fields.append(element("p",key ? "Kế thừa mẫu chung. Sửa từng mục để áp dụng riêng cho danh mục này." :
        "Dùng cho mọi danh mục chưa tùy chỉnh. Khối chỉ hiện ở trang cuối, căn giữa khi danh mục trống.","muted"));
      const warning = element("p","","mh-studio-error");
      warning.setAttribute("role","status");
      function check() {
        warning.textContent = window.MHData.destination(window.MHData.consultation(session.value,key), session.value.contact)
          ? "" : "Đích chưa hợp lệ. Nút sẽ ẩn cho đến khi có liên kết dùng được.";
      }
      function edit(field, value) {
        const layout = session.value.layout ||= {};
        const settings = layout.consultation ||= {};
        const categories = settings.categories ||= {};
        if (key && !Object.hasOwn(categories,key)) Object.defineProperty(categories,key,{value:{},enumerable:true,configurable:true,writable:true});
        const target = key ? categories[key] : (settings.defaults ||= {});
        if (value === undefined) delete target[field];
        else target[field] = value;
        check();
        update();
      }
      for (const [field, title, type, options] of [
        ["visible","Hiện khối tư vấn","checkbox"],["title","Tiêu đề"],["text","Lời nhắn","textarea"],
        ["label","Nhãn nút"],["channel","Kênh liên hệ","select",[["phone","Điện thoại"],["email","Email"],["zalo","Zalo"],["url","Liên kết khác"]]],
        ["destination","Đích riêng (để trống dùng thông tin công ty)"],
        ["align","Căn nội dung","select",[["left","Trái"],["center","Giữa"],["right","Phải"]]],
        ["font","Kiểu chữ","select",[["inherit","Theo website"],["serif","Có chân"],["sans-serif","Không chân"]]],
        ["size","Cỡ tiêu đề","number",[16,64]],["color","Màu chữ","color"],["background","Màu nền","color"],
        ["padding","Đệm trong","number",[8,120]],["margin","Cách lưới sản phẩm","number",[12,160]],
      ]) {
        const label = element("label",title);
        const input = element(type === "select" || type === "textarea" ? type : "input");
        input.dataset.consultation = field;
        if (type === "select") options.forEach(([value,name]) => input.add(new Option(name,value)));
        else if (type !== "textarea") input.type = type || "text";
        if (type === "number") {
          [input.min,input.max] = options;
          label.append(element("small"," · " + options.join("–") + " px"));
        }
        if (type === "checkbox") { input.checked = values[field]; label.className = "site-edit-checkbox"; }
        else input.value = values[field];
        const reset = action(key ? "Dùng lại giá trị chung" : "Dùng mặc định", () => {
          checkpoint(); edit(field); drawFields();
        });
        reset.hidden = !own || !Object.hasOwn(own,field);
        label.append(input);
        input.addEventListener("input", () => {
          if (!input.validity.valid || type === "number" && !input.value) return;
          inputSnapshot ??= clone(session.value);
          edit(field,type === "checkbox" ? input.checked : type === "number" ? input.valueAsNumber : input.value);
          reset.hidden = false;
        });
        input.addEventListener("change", () => {
        if(mapKey&&input.validity.valid)input.value=read(session.value,path)||"";
        finishField(); update();
      });
        const wrap = element("div","","mh-consult-field");
        wrap.append(label,reset);
        fields.append(wrap);
        if (field === "destination") fields.append(warning);
      }
      check();
    }

    function makeField(path, text, type = "text", options) {
      if (type === "category") {
        type = "select";
        options = catalog.categories.map(c => [c.key,c.name]);
      }
      const label = element("label", "", type === "checkbox" ? "site-edit-checkbox" : "");
      label.append(element("span", text));
      const value = read(session.value, path);
      let input;
      if (type === "select") {
        input = element("select");
        input.add(new Option("Mặc định", ""));
        options.forEach(([key, label]) => input.add(new Option(label, key)));
        if (value != null && ![...input.options].some(option => option.value === String(value))) input.add(new Option(value, value));
      } else if (["textarea","lines","map-embed","map-link"].includes(type)) {
        input = element("textarea");
        input.rows = 3;
      } else {
        input = element("input");
        input.type = type === "asset" ? "hidden" : type;
        if (type === "number") [input.min, input.max, , input.step = "1"] = options;
      }
      if (type === "checkbox") input.checked = value !== false;
      else input.value = type === "lines" ? (value || []).join("\n") : value ?? "";
      if (/(^|\.)(?:url|\w+_cta_url)$/.test(path)) {
        const routes = element("select");
        routes.setAttribute("aria-label","Chọn liên kết nội bộ");
        routes.add(new Option("Chọn trang hoặc nhập liên kết",""));
        for (const [key,[name,target]] of pages) {
          if (!["product","category","page"].includes(key)) routes.add(new Option(name,target || "./"));
        }
        routes.onchange = () => {
          if (!routes.value) return;
          input.value = routes.value;
          input.dispatchEvent(new Event("input"));
          input.dispatchEvent(new Event("change"));
        };
        label.append(routes);
      }
      label.append(input);
      const hint = typeof options === "string" ? options : type === "number" ? options[2] : "";
      if (hint) {
        const explanation = element("small", hint);
        explanation.dataset.hint = "";
        label.append(explanation);
      }
      let image;
      if (type === "asset") {
        image = element("img", "", "site-edit-asset");
        image.alt = "";
        image.addEventListener("error", () => { image.hidden = true; });
        label.append(image);
        const choose = action(value ? "Thay ảnh" : "Chọn ảnh", () => window.MHData.pickImage(input.value, next => {
          input.value = next;
          input.dispatchEvent(new Event("input"));
          input.dispatchEvent(new Event("change"));
          choose.textContent = next ? "Thay ảnh" : "Chọn ảnh";
        }));
        label.append(choose);
        updateAsset();
      }
      function updateAsset() {
        image.hidden = true;
        image.removeAttribute("src");
        if (!input.value.trim()) return;
        try {
          const url = new URL(input.value, indexURL);
          if (url.protocol !== "https:" && url.origin !== indexURL.origin) return;
          image.hidden = false;
          image.src = window.MHMediaDraft.imageURL(input.value) || url.href;
        } catch {}
      }
      const mapKey=type==="map-embed"?"embed":type==="map-link"?"href":null;
      input.addEventListener("input", () => {
        if(mapKey){
          const clean=window.MHStudio.mediaInputValue("map",mapKey,input.value);
          input.setCustomValidity(clean===null?"Dán bản đồ hoặc liên kết hợp lệ từ Google Maps.":"");
          if(clean===null)return;
          inputSnapshot ??= clone(session.value);
          write(session.value,path,clean);
          update();
          return;
        }
        if (type === "number" && !input.validity.valid) return;
        inputSnapshot ??= clone(session.value);
        const next = type === "checkbox" ? input.checked
          : type === "number" ? input.value === "" ? undefined : input.valueAsNumber
          : type === "lines" ? input.value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean) : input.value;
        write(session.value, path, next);
        if (image) updateAsset();
        if (selected === "seo") properties.querySelector("[data-seo-preview]")?.replaceWith(makeSearchPreview());
        update();
      });
      input.addEventListener("change", () => {
        if(mapKey&&input.validity.valid)input.value=read(session.value,path)||"";
        finishField(); update();
      });
      return label;
    }

    function makeList(path, title, schema) {
      const fieldset = element("fieldset");
      fieldset.append(element("legend", title));
      const list = Array.isArray(read(session.value, path)) ? read(session.value, path) : [];
      const items = element("div", "", "site-edit-items");
      list.forEach((record, index) => {
        const card = element("details", "", "site-edit-item");
        card.open = openItem === `${path}.${index}`;
        const name = record?.name || record?.title || record?.label || record?.caption || record?.alt || record?.key || `Mục ${index + 1}`;
        card.append(element("summary", name));
        card.addEventListener("toggle", () => { if (card.open) openItem = `${path}.${index}`; });
        schema.forEach(([key, title, type, options]) => card.append(makeField(`${path}.${index}.${key}`, title, type, options)));
        const controls = element("div", "", "site-edit-reorder");
        const up = action("Lên ↑", () => reorder(index, index - 1));
        up.disabled = index === 0;
        const down = action("Xuống ↓", () => reorder(index, index + 1));
        down.disabled = index === list.length - 1;
        const remove = action("Xóa", () => {
          checkpoint();
          list.splice(index, 1);
          openItem = undefined;
          drawFields();
          update();
        });
        const grip = element("span", "Kéo để đổi chỗ", "site-edit-drag");
        grip.draggable = true;
        grip.addEventListener("dragstart", event => {
          dragging = { path, index };
          event.dataTransfer.setData("text/plain", String(index));
          event.dataTransfer.effectAllowed = "move";
        });
        grip.addEventListener("dragend", () => { dragging = undefined; });
        card.addEventListener("dragover", event => { if (dragging?.path === path) event.preventDefault(); });
        card.addEventListener("drop", event => {
          if (dragging?.path !== path) return;
          event.preventDefault();
          reorder(dragging.index, index);
          dragging = undefined;
        });
        const copy = action("Nhân bản", () => {
          checkpoint();
          const item = clone(record);
          if (path === "brands") {
            item.id = "brand-" + crypto.randomUUID();
            item.name = String(record.name || "").slice(0,138) + " (bản sao)";
            item.aliases = [];
          }
          list.splice(index + 1, 0, item);
          openItem = `${path}.${index + 1}`;
          drawFields();
          update();
        });
        controls.append(up, down, copy, remove, grip);
        card.append(controls);
        items.append(card);
      });
      if (!list.length) items.append(element("p", "Chưa có mục nào.", "muted"));
      fieldset.append(items, action("Thêm mục", () => {
        checkpoint();
        write(session.value, path, [...list, path === "brands" ? {id:"brand-"+crypto.randomUUID(),name:""} : {}]);
        openItem = `${path}.${list.length}`;
        drawFields();
        properties.querySelector("details[open] :is(input, textarea)")?.focus();
        update();
      }));

      function reorder(from, to) {
        if (from === to || to < 0 || to >= list.length) return;
        checkpoint();
        const [item] = list.splice(from, 1);
        list.splice(to, 0, item);
        openItem = `${path}.${to}`;
        drawFields();
        properties.querySelector("details[open] summary")?.focus();
        update();
      }
      return fieldset;
    }

    drawDraftPicker();
    drawFields();
    fitFrame();
    update();
    syncPreviewMode();
    attachedCleanup = () => {
      stopMeasuring?.();
      finishField();
      resize.disconnect();
      window.removeEventListener("message", selectFromPreview);
      cancelAnimationFrame(previewUpdate);
      attachedCleanup = undefined;
    };
  }

  window.MinhHaiSiteEditor = {
    pendingData() { return session && !identical(session.saved,session.value) ? clone(session.value) : null; },
    mount,
    unmount() { attachedCleanup?.(); },
    hasUnsavedChanges() { return Boolean(session && !identical(session.value, session.saved)); },
  };
})();
