import {
  catalogSlug, categoryParentOptions, categoryUsage, duplicateProductDraft, moveCategory,
  normalizeCatalogEntries, preserveProductURL, reconcileCatalog, exportProductTable, readProductTable, productCategoryKeys, productSlug, productSlugAliases,
} from "../../catalog-model.mjs";

const main = document.querySelector("main");
const dialog = document.querySelector("#editor");
const form = document.querySelector("#product-form");
const categoryDialog = document.querySelector("#category-editor");
const categoryForm = document.querySelector("#category-form");
const menu = document.querySelector("#menu");
const theme = document.querySelector("#theme");
const storeKey = "minh-hai-staging-workspace-catalog-v1";
const pagesRoot = new URL("https://haidn-bhld.github.io/minh-hai-admin-staging/");
let baseSHA, busy=false, catalogUndo=[], catalogRedo=[];
const catalogFileNames = ["products", "categories"];
const sections = {
  "tong-quan": "Tổng quan",
  "san-pham": "Sản phẩm",
  "danh-muc": "Danh mục",
  "thuong-hieu": "Thương hiệu",
  "thu-vien": "Thư viện ảnh",
  seo: "Trung tâm SEO",
  "ban-nhap": "Bản nháp",
  "an-toan": "Bảo mật & khôi phục",
  "giao-dien": "Giao diện & Nội dung",
};
let products, categories, catalogBase, storedDraftRaw, draft, sourceChanged;
let editing, copyTemplate, initialForm, toastTimer, undoFocus;
let galleryDraft=[], specificationDraft=[];
let categoryEditing, initialCategoryForm, categoryFocus, categoryQuery = "";
const view = { query: "", category: "", layout: "table", missingImage: false, sort: "original", page:1, visibility:"" };

function node(tag, content, className) {
  const item = document.createElement(tag);
  if (content) item.textContent = content;
  if (className) item.className = className;
  return item;
}

function notify(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function localNotice() {
  if (!draft) return;
  const text = sourceChanged
    ? "Dữ liệu nguồn đã đổi kể từ khi tạo bản nháp. Hãy đối chiếu bản nháp đã lưu với bản đang phục vụ trước khi áp dụng."
    : "Đang xem bản nháp lưu trên trình duyệt này. Dữ liệu công khai chưa thay đổi.";
  const notice = node("div", "", "catalog-local-notice");
  notice.append(node("p", text));
  if (sourceChanged) notice.append(button("Cất nháp cũ và mở bản đang phục vụ", archiveCatalogDraft),
    button("Đối chiếu để chuyển sang SHA mới",reconcileActiveDraft));
  main.append(notice);
}

const catalogArchiveKey = storeKey + "-archive";

async function reconcileActiveDraft() {
  if(busy||!sourceChanged)return;
  try{
    const current=window.MHWorkspaceSnapshot;
    const raw=localStorage.getItem(storeKey);
    if(!raw||raw!==storedDraftRaw)throw new Error("Bản nháp đã thay đổi ở tab khác. Hãy tải lại.");
    const saved=JSON.parse(raw);
    if(!catalogFileNames.every(kind=>Array.isArray(saved.base?.[kind])))
      throw new Error("Bản nháp cũ không đủ dữ liệu gốc để tự đối chiếu.");
    const {catalog,conflicts}=reconcileCatalog(saved.base,saved,current);
    if(conflicts.length){
      notify("Giữ nguyên bản nháp. Xung đột: "+conflicts.map(item=>item.name).slice(0,6).join(", ")+".");
      return;
    }
    if(window.MHMediaDraft.list(saved.baseSHA).length||window.MHMediaDraft.removals(saved.baseSHA).length){
      notify("Bản nháp cũ có thay đổi ảnh. Hãy lưu bản sao trước rồi chọn lại ảnh trên SHA mới.");
      return;
    }
    if(!confirm("Tạo bản nháp trên SHA "+current.base.slice(0,7)+" và giữ nguyên bản nháp cũ trong kho?"))return;
    const archive=readCatalogArchive();
    if(!archive.some(item=>item.raw===raw)){
      archive.push({id:crypto.randomUUID(),at:new Date().toISOString(),name:"Trước khi chuyển SHA",raw});
      writeCatalogArchive(archive);
    }
    if(localStorage.getItem(storeKey)!==raw)throw new Error("Bản nháp đã thay đổi ở tab khác.");
    localStorage.setItem(storeKey,JSON.stringify({
      ...catalog,base:{products:current.products,categories:current.categories},baseSHA:current.base
    }));
    await load();
    notify("Đã tạo bản nháp trên dữ liệu mới. Bản nháp cũ vẫn có trong kho.");
  }catch(error){notify(error.message||"Chưa thể chuyển bản nháp. Dữ liệu gốc vẫn được giữ.");}
}

async function archiveCatalogDraft() {
  if (busy || !sourceChanged || !confirm("Giữ bản nháp cũ trong kho lưu cục bộ và mở dữ liệu đang phục vụ?")) return;
  try {
    const raw = localStorage.getItem(storeKey);
    if (raw !== storedDraftRaw || !raw) throw new Error("Bản nháp đã thay đổi. Hãy tải lại trước.");
    const archive = JSON.parse(localStorage.getItem(catalogArchiveKey) || "[]");
    if (!archive.some(entry => entry.raw === raw)) {
      archive.push({ at: new Date().toISOString(), raw });
      localStorage.setItem(catalogArchiveKey, JSON.stringify(archive));
    }
    localStorage.removeItem(storeKey);
    await load();
    notify("Đã cất bản nháp cũ. Bạn đang xem dữ liệu công khai hiện hành.");
  } catch (error) { notify(error.message || "Không cất được bản nháp. Bản gốc vẫn được giữ."); }
}

function downloadCatalogArchive() {
  try {
    const items = JSON.parse(localStorage.getItem(catalogArchiveKey) || "[]");
    const archive = items.map(({at,raw}) => {
      const catalog = JSON.parse(raw);
      return {at,catalog,media:window.MHMediaDraft.list(catalog.baseSHA)};
    });
    const url = URL.createObjectURL(new Blob([JSON.stringify(archive,null,2)],{type:"application/json"}));
    const link = node("a");
    link.href = url;
    link.download = "ban-nhap-catalog-da-cat.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  } catch { notify("Không tải được kho bản nháp."); }
}

function readCatalogArchive() {
  const entries=JSON.parse(localStorage.getItem(catalogArchiveKey)||"[]");
  if(!Array.isArray(entries)) throw new Error("Không đọc được kho bản nháp.");
  return entries;
}
function writeCatalogArchive(entries) {
  localStorage.setItem(catalogArchiveKey,JSON.stringify(entries));
}
function namedDrafts() {
  heading("Bản nháp catalog");
  const panel = node("section","","panel");
  panel.append(studioLink("Mở bản nháp website và lịch sử","#giao-dien"));
  const copy = button("Lưu bản sao có tên",()=>{
    const name=prompt("Tên bản nháp catalog")?.trim().slice(0,100);
    if(!name)return;
    try{
      if(storedDraftRaw!==localStorage.getItem(storeKey)) throw new Error("Nháp đã đổi ở tab khác. Hãy tải lại.");
      const raw=JSON.stringify({base:catalogBase,baseSHA,products,categories});
      writeCatalogArchive([...readCatalogArchive(),{id:crypto.randomUUID(),at:new Date().toISOString(),name,raw}]);
      render();
    }catch(error){notify(error.message);}
  });
  panel.append(copy);
  const history=node("ul");
  try {
    const archive=readCatalogArchive();
    for(const [index,item] of archive.entries()){
      const row=node("li");
      const name=item.name||"Nháp đã cất";
      const revision=JSON.parse(item.raw);
      const label=node("strong",name+" · "+(revision.baseSHA||"").slice(0,7));
      row.append(label);
      const open=button("Mở lại",async()=>{
        if(!confirm("Cất nháp đang mở rồi mở bản đã chọn?"))return;
        try{
          const raw=localStorage.getItem(storeKey);
          if(raw!==storedDraftRaw) throw new Error("Nháp đã đổi ở tab khác. Hãy tải lại.");
          const current=readCatalogArchive();
          if(JSON.stringify(current)!==JSON.stringify(archive)) throw new Error("Kho nháp đã đổi ở tab khác.");
          if(raw&&raw!==item.raw&&!current.some(entry=>entry.raw===raw)){
            current.push({id:crypto.randomUUID(),at:new Date().toISOString(),name:"Nháp cất khi mở bản khác",raw});
            writeCatalogArchive(current);
          }
          localStorage.setItem(storeKey,item.raw);
          await load();
        }catch(error){notify(error.message);}
      });
      const mutate=(update)=>{
        try{
          const current=readCatalogArchive();
          if(JSON.stringify(current)!==JSON.stringify(archive)) throw new Error("Kho nháp đã đổi ở tab khác.");
          update(current);
          writeCatalogArchive(current);
          render();
        }catch(error){notify(error.message);}
      };
      row.append(open,button("Đổi tên",()=>{
        const value=prompt("Tên bản nháp",name)?.trim().slice(0,100);
        if(value)mutate(entries=>{entries[index]={...entries[index],name:value};});
      }),button("Nhân bản",()=>{
        mutate(entries=>entries.push({...item,id:crypto.randomUUID(),name:name.slice(0,88)+" (bản sao)"}));
      }),button("Xóa",()=>{
        if(confirm("Xóa bản sao này khỏi kho nháp trình duyệt?"))mutate(entries=>entries.splice(index,1));
      }));
      history.append(row);
    }
  }catch(error){panel.append(node("p",error.message));}
  if(!history.childElementCount) history.append(node("li","Chưa có bản sao được lưu."));
  panel.append(history);
  main.append(panel);
  localNotice();
}
function catalogHistory(from,to) {
  if(!from.length)return;
  const before={products,categories};
  const error=saveCatalog(from.at(-1),false);
  if(error){notify(error);return;}
  from.pop();
  to.push(before);
  render();
}

function saveCatalog(next,recordHistory=true) {
  if (busy || sourceChanged) return "Bản nháp đang xử lý hoặc cần đối chiếu SHA gốc.";
  try {
    next = {
      products: normalizeCatalogEntries("products", next.products, products),
      categories: normalizeCatalogEntries("categories", next.categories, categories),
    };
  } catch (error) {
    return error.message;
  }
  try {
    if (localStorage.getItem(storeKey) !== storedDraftRaw) {
      return "Bản nháp đã đổi ở tab khác. Hãy tải lại trước khi lưu.";
    }
    const raw = JSON.stringify({ base: catalogBase, baseSHA, ...next });
    localStorage.setItem(storeKey, raw);
    storedDraftRaw = raw;
  } catch {
    return "Không lưu được bản nháp trên trình duyệt.";
  }
  if(recordHistory) {
    catalogUndo=[...catalogUndo,{products,categories}].slice(-12);
    catalogRedo=[];
  }
  ({ products, categories } = next);
  draft = true;
  return "";
}

function exportDraft(collection) {
  const payload = collection === "products" ? { products } : { categories };
  const uri = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2) + "\n"], { type: "application/json" }));
  const download = node("a");
  download.href = uri;
  download.download = `${collection}.json`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1000);
}

function formSnapshot(form) {
  const extra=form.id==="product-form"?[galleryDraft,specificationDraft]:[];
  return JSON.stringify([[...new FormData(form)],...extra]);
}

function showFormError(form, message) {
  const error = form.querySelector("[data-editor-error]");
  error.textContent = message;
  error.hidden = !message;
}

const narrow = matchMedia("(max-width:680px)");
const sidebar = document.getElementById("sidebar");
const closeMenu = document.getElementById("menu-close");
const backdrop = document.getElementById("menu-backdrop");
const shell = document.querySelector(".shell");
let desktopMenuOpen = true;

function setMenu(open) {
  const drawer = narrow.matches && open;
  const returnFocus = document.activeElement === closeMenu ||
    (!open && sidebar.contains(document.activeElement));
  if (!narrow.matches) desktopMenuOpen = open;
  document.body.classList.toggle("menu-hidden", !open);
  document.body.classList.toggle("drawer-open", drawer);
  menu.setAttribute("aria-expanded", String(open));
  backdrop.hidden = closeMenu.hidden = !drawer;
  shell.inert = drawer;
  if (drawer) closeMenu.focus({ preventScroll: true });
  else if (returnFocus) menu.focus({ preventScroll: true });
}
const syncMenu = () => setMenu(!narrow.matches && desktopMenuOpen);
syncMenu();
narrow.addEventListener("change", syncMenu);
menu.addEventListener("click", () => setMenu(document.body.classList.contains("menu-hidden")));
closeMenu.addEventListener("click", () => setMenu(false));
backdrop.addEventListener("click", () => setMenu(false));
sidebar.addEventListener("click", event => {
  if (narrow.matches && event.target.closest("a[href]")) setMenu(false);
});
sidebar.addEventListener("keydown", event => {
  if (!narrow.matches) return;
  if (event.key === "Escape") {
    event.preventDefault();
    setMenu(false);
  } else if (event.key === "Tab") {
    const last = sidebar.querySelector(".visit");
    if ((event.shiftKey && event.target === closeMenu) || (!event.shiftKey && event.target === last)) {
      event.preventDefault();
      (event.shiftKey ? last : closeMenu).focus();
    }
  }
});

function setTheme(mode) {
  if (mode === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
}
try { theme.value = localStorage.getItem("minh-hai-admin-theme") || "system"; } catch {}
setTheme(theme.value || "system");
theme.addEventListener("change", () => {
  setTheme(theme.value);
  try { localStorage.setItem("minh-hai-admin-theme", theme.value); } catch {}
});

function heading(title, action) {
  const row = node("div", "", "heading");
  row.append(node("h1", title));
  if (action) row.append(action);
  main.append(row);
}

function button(label, action, className) {
  const control = node("button", label, className);
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

function catalogLink(label, missingImage = false) {
  const link = node("a", label);
  link.href = "#san-pham";
  link.addEventListener("click", () => {
    view.query = "";
    view.category = "";
    view.missingImage = missingImage;
  });
  return link;
}

function dashboard() {
  heading("Tổng quan", button("+ Thêm sản phẩm", () => openEditor(null), "primary"));
  if (draft) localNotice();
  else main.append(node("p", "Đang xem dữ liệu staging đã xác minh.", "muted"));
  const metrics = node("div", "", "metrics");
  const counts = [
    ["Sản phẩm", products.length],
    ["Danh mục", categories.length],
    ["Thương hiệu", new Set(products.map(p => p.brand?.trim().toLocaleLowerCase("vi")).filter(Boolean)).size],
    ["Thiếu ảnh đại diện", products.filter(p => !p.image?.trim()).length],
    ["Thiếu thông số", products.filter(p => !p.specifications?.some(s => s.label && s.value)).length],
    ["Thiếu trường SEO riêng", products.filter(p => !p.seo?.title || !p.seo?.description).length],
  ];
  for (const [label, count] of counts) {
    const item = label === "Sản phẩm" || label === "Thiếu ảnh đại diện"
      ? catalogLink("", label === "Thiếu ảnh đại diện") : node("div");
    item.className = "metric";
    item.append(node("strong", String(count)), node("span", label));
    metrics.append(item);
  }
  main.append(metrics);
  const panel = node("section", "", "panel");
  panel.append(node("h2", "Lưu và xuất bản"), node("p", "Bản nháp lưu trong trình duyệt. Xuất bản và theo dõi triển khai trong Studio staging.", "muted"));
  panel.append(previewLink("","Xem bản đang phục vụ ↗"),publishControls());
  main.append(panel);
}

const textKey = value => String(value ?? "").toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");

function thumbnail(product, compact) {
  const holder = node("div", "", compact ? "thumb table-thumb" : "thumb");
  const fallback = node("span", compact ? "—" : "Chưa có ảnh");
  holder.append(fallback);
  if (product.image) {
    try {
      const url = new URL(product.image.replace(/^\//,""),pagesRoot);
      const pending = window.MHMediaDraft.imageURL(product.image);
      if (pending || (url.origin===pagesRoot.origin&&url.pathname.startsWith(pagesRoot.pathname))) {
        const img = node("img");
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("load", () => { fallback.hidden = true; });
        img.addEventListener("error", () => img.remove());
        img.src = pending || url;
        holder.append(img);
      }
    } catch {}
  }
  return holder;
}

function previewLink(_path,label="Xem bản đang phục vụ ↗") {
  const link=node("a",label,"catalog-preview");
  link.href=pagesRoot.href;
  link.target="_blank";
  link.rel="noopener";
  return link;
}

function publishControls() {
  const controls=node("div","","catalog-actions");
  const status=node("a","Trạng thái xuất bản","catalog-preview");
  status.href="/admin/publish";
  const undo=button("Hoàn tác catalog",()=>catalogHistory(catalogUndo,catalogRedo));
  const redo=button("Làm lại catalog",()=>catalogHistory(catalogRedo,catalogUndo));
  undo.disabled=!catalogUndo.length||sourceChanged||busy;
  redo.disabled=!catalogRedo.length||sourceChanged||busy;
  controls.append(status,button("Đối chiếu bản đang phục vụ",load),undo,redo);
  if (localStorage.getItem(catalogArchiveKey)) controls.append(button("Tải bản nháp đã cất",downloadCatalogArchive));
  if ((!draft&&!window.MHMediaDraft.removals(baseSHA).length)||sourceChanged) return controls;
  const action=button("Kiểm tra và xuất bản",async()=>{
    if(busy)return;
    busy=true;
    action.disabled=true;
    try{
      const captured=storedDraftRaw, sha=baseSHA;
      const payload=JSON.stringify(window.MHMediaDraft.forPayload({base:sha,products,categories}));
      const post=async suffix=>{
        const response=await fetch("/api/workspace/catalog/"+suffix,{method:"POST",
          headers:{"Content-Type":"application/json"},body:payload,redirect:"error"});
        const result=await response.json();
        if(!response.ok)throw new Error(result.message||"Thao tác chưa được xác nhận.");
        return result;
      };
      const checked=await post("check");
      if(checked.valid!==true||checked.base!==sha)throw new Error("Kết quả kiểm tra không khớp bản nháp.");
      const usage=checked.capacity;
      const usageText=usage?" Bản mới: "+usage.files+"/"+usage.maxFiles+" tệp, "+usage.bytes+"/"+usage.maxBytes+" byte.":"";
      const removals=checked.removed?.length?" Gỡ "+checked.removed.length+" ảnh: "+checked.removed.map(path=>path.split("/").at(-1)).join(", ")+".":"";
      if(!confirm("Xuất bản staging "+checked.products+" sản phẩm và "+checked.categories+" danh mục từ SHA "+sha.slice(0,7)+"?"+removals+usageText))return;
      if(captured!==localStorage.getItem(storeKey))throw new Error("Bản nháp đã đổi ở tab khác.");
      const result=await post("publish");
      notify((result.status==="queued"?"Đã commit và gửi triển khai ":"Đã commit, cần kiểm tra triển khai ")+result.sha.slice(0,7));
      // Retain the draft independently of GitHub status so network errors cannot discard edits.
      sourceChanged=true;
      action.disabled=true;
    }catch(error){notify(error.message||"Chưa xác nhận xuất bản.");}
    finally{busy=false;action.disabled=sourceChanged;}
  });
  controls.append(action);
  return controls;
}

function frameControls(record={},field,label,onChange) {
  const details=node("details","","wide");
  details.append(node("summary",label));
  const frame={...record};
  function install(control,key,numeric=false) {
    if(!onChange){control.name=field+"_"+key;return;}
    control.addEventListener("change",()=>{
      if(!control.validity.valid)return;
      if(control.value==="")delete frame[key];
      else frame[key]=numeric?control.valueAsNumber:control.value;
      onChange({...frame});
    });
  }
  const fitChoices=[["","Theo thiết kế"],["cover","Phủ kín"],["contain","Giữ toàn ảnh"]];
  const ratios=[["","Theo thiết kế"],["1:1","Vuông"],["4:3","4:3"],["3:2","3:2"],["16:9","16:9"]];
  for(const [key,title,items] of [["fit","Kiểu vừa ảnh",fitChoices],["ratio","Tỷ lệ khung",ratios]]){
    const control=node("select");
    install(control,key);
    control.append(...items.map(([value,text])=>new Option(text,value)));
    control.value=record[key]||"";
    const wrapper=node("label",title);
    wrapper.append(control);
    details.append(wrapper);
  }
  for(const [key,label] of [["x","Điểm lấy nét ngang (%)"],["y","Điểm lấy nét dọc (%)"]]){
    const input=node("input");
    input.type="number";
    input.min="0"; input.max="100"; input.step="1";
    input.placeholder="Mặc định";
    install(input,key,true);
    input.value=record[key]??"";
    const wrapper=node("label",label);
    wrapper.append(input);
    details.append(wrapper);
  }
  return details;
}

function saveFrames(item,fields,names) {
  for(const field of names){
    const frame={};
    for(const key of ["fit","ratio","x","y"]){
      const value=fields.get(field+"_"+key);
      if(value&&(key==="x"||key==="y")) frame[key]=Number(value);
      else if(value) frame[key]=value;
    }
    if(Object.keys(frame).length) item[field]=frame;
    else delete item[field];
  }
}

function imagePicker(editor,record={}) {
  const input=editor.elements.image;
  const holder=editor.querySelector("[data-image-picker]");
  const preview=node("div");
  const fields=[frameControls(record.image_frame,"image_frame","Khung ảnh danh sách")];
  if (editor===form) fields.push(frameControls(record.detail_image_frame,"detail_image_frame","Khung ảnh trang chi tiết"));
  holder.replaceChildren(preview,...fields);
  const update=path=>{
    input.value=path;
    const choose=button(path?"Đổi ảnh":"Chọn ảnh",()=>window.MHData.pickImage(input.value,update));
    preview.replaceChildren(thumbnail({image:path},true),choose);
    if(path) preview.append(button("Bỏ ảnh khỏi bản ghi",()=>update("")));
  };
  update(input.value);
}

async function canRemove(kind, record) {
  try {
    await window.MHData.loadReferences();
    const references = kind === "products"
      ? window.MHData.productReferences(record)
      : window.MHData.categoryReferences(record.key, record.path);
    if (!references.length) return true;
    notify(`Hãy gỡ liên kết tới “${record.name}” trước khi xóa. Đang dùng tại ${references.join(", ")}.`);
  } catch {
    notify("Chưa thể kiểm tra các liên kết. Hãy thử lại trước khi xóa.");
  }
  return false;
}

function catalogHeading(title, collection, add) {
  const actions = node("div", "", "catalog-actions");
  actions.append(previewLink(""),publishControls());
  if (draft) actions.append(button("Tải JSON", () => exportDraft(collection)));
  actions.append(add);
  heading(title, actions);
  localNotice();
}

function productActions(product, index) {
  const controls = node("div", "", "catalog-actions");
  const edit = button("Chỉnh sửa", () => openEditor(index));
  edit.setAttribute("aria-label", `Chỉnh sửa ${product.name}`);
  const copy = button("Nhân bản", () => openEditor(null, duplicateProductDraft(product, products)));
  copy.setAttribute("aria-label", `Nhân bản ${product.name}`);
  const remove = button("Xóa", async () => {
    if (!await canRemove("products", product) || products[index] !== product) return;
    if (!confirm(`Xóa “${product.name}” khỏi bản nháp? Dữ liệu công khai chưa thay đổi.`)) return;
    const next = products.filter((item, position) => position !== index);
    const error = saveCatalog({ products: next, categories });
    if (error) { notify(error); return; }
    render();
    notify("Đã xóa sản phẩm khỏi bản nháp.");
  }, "catalog-danger");
  remove.setAttribute("aria-label", `Xóa ${product.name}`);
  controls.append(edit, copy, remove);
  return controls;
}

function productTableControls() {
  const host=node("div","","catalog-actions");
  const download=button("Tải bảng CSV",()=>{
    const url=URL.createObjectURL(new Blob([exportProductTable(products)],{type:"text/csv;charset=utf-8"}));
    const link=node("a");
    link.href=url;link.download="san-pham-minh-hai.csv";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const upload=node("input");
  upload.type="file";upload.accept=".csv,text/csv";upload.hidden=true;
  const importAction=button("Nhập bảng CSV",()=>upload.click());
  importAction.disabled=sourceChanged||busy;
  upload.onchange=async()=>{
    const file=upload.files[0]; upload.value="";
    if(!file)return;
    const observed=storedDraftRaw;
    try{
      if(file.size>200000)throw new Error("Tệp CSV vượt 200 KB.");
      const rows=readProductTable(await file.text());
      if(storedDraftRaw!==observed||localStorage.getItem(storeKey)!==observed)
        throw new Error("Bản nháp đã đổi trong khi đọc tệp. Hãy mở lại bản nháp trước.");
      if(!rows.length)throw new Error("Bảng không có sản phẩm.");
      const next=[...products];
      let added=0,updated=0;
      const handled=new Set();
      rows.forEach((item,index)=>{
        const line=index+2;
        const category=categories.find(group=>group.key===item.category);
        const possible=categories.filter(group=>textKey(group.name)===textKey(item.category));
        const key=category?.key||(possible.length===1?possible[0].key:"");
        const limits={name:200,sku:100,brand:160,description:5000};
        if(!key||!item.name||!item.brand||
          Object.entries(limits).some(([field,max])=>item[field].length>max||/[<>\p{Cc}]/u.test(item[field].replace(/\r?\n/g,""))))
          throw new Error("Dòng "+line+": kiểm tra tên, thương hiệu, danh mục và độ dài nội dung.");
        if(item.id&&handled.has(item.id))throw new Error("Dòng "+line+": ID xuất hiện nhiều lần.");
        const oldIndex=item.id?products.findIndex(product=>product.id===item.id):-1;
        if(item.id&&oldIndex<0)throw new Error("Dòng "+line+": ID không có trong catalog đang mở.");
        const old=products[oldIndex];
        const values={name:item.name,sku:item.sku,brand:item.brand,category:key,description:item.description};
        if(!old){
          next.push({...values,id:"product-"+crypto.randomUUID()});
          added++;
        }else{
          handled.add(old.id);
          const result=preserveProductURL(old,{...old,...values});
          if(item.brand!==old.brand)delete result.brand_id;
          result.categories=(result.categories||[]).filter(category=>category!==key);
          next[oldIndex]=result; updated++;
        }
      });
      normalizeCatalogEntries("products",next,products);
      if(!confirm("Nhập vào bản nháp "+added+" sản phẩm mới và "+updated+" sản phẩm theo ID hiện có?"))return;
      const error=saveCatalog({products:next,categories});
      if(error)throw new Error(error);
      render();
      notify("Đã nhập bảng sản phẩm vào bản nháp.");
    }catch(error){notify(error.message||"Không đọc được bảng CSV.");}
  };
  host.append(download,importAction,upload);
  return host;
}
function catalog() {
  catalogHeading("Sản phẩm", "products", button("+ Thêm sản phẩm", () => openEditor(null), "primary"));
  main.append(productTableControls());
  const filters = node("div", "", "filters");
  const query = node("input");
  query.type = "search";
  query.placeholder = "Tìm tên, mã, danh mục hoặc thương hiệu";
  query.setAttribute("aria-label", "Tìm sản phẩm");
  query.value = view.query;
  const category = node("select");
  category.setAttribute("aria-label", "Lọc theo danh mục");
  category.add(new Option("Tất cả danh mục", ""));
  categories.forEach(c => category.add(new Option(c.name, c.key)));
  category.value = view.category;
  const layout = button(view.layout === "table" ? "Xem dạng lưới" : "Xem dạng bảng", () => {
    view.layout = view.layout === "table" ? "grid" : "table";
    layout.textContent = view.layout === "table" ? "Xem dạng lưới" : "Xem dạng bảng";
    showResults();
  });
  const missing = button("Thiếu ảnh", () => {
    view.missingImage = !view.missingImage;
    showResults();
  });
  const visibility=node("select");
  visibility.setAttribute("aria-label","Lọc theo trạng thái");
  visibility.append(new Option("Mọi trạng thái",""),new Option("Đang hiển thị","shown"),new Option("Đang ẩn","hidden"));
  visibility.value=view.visibility;
  const count = node("p", "", "muted");
  count.setAttribute("role", "status");
  const results = node("div");
  const pager=node("div","","catalog-actions");
  const selection=new Set();
  const bulk=node("section","","panel");
  bulk.setAttribute("aria-label","Chỉnh sửa sản phẩm đã chọn");
  const actionType=node("select");
  actionType.setAttribute("aria-label","Thay đổi hàng loạt");
  actionType.append(new Option("Ẩn sản phẩm","hide"),new Option("Hiện sản phẩm","show"),new Option("Thêm danh mục bổ sung","category"));
  const destination=node("select");
  destination.setAttribute("aria-label","Chọn danh mục bổ sung");
  destination.append(new Option("Chọn danh mục",""),...categories.map(item=>new Option(item.name,item.key)));
  destination.hidden=true;
  actionType.onchange=()=>{destination.hidden=actionType.value!=="category";};
  const bulkCount=node("span","Chưa chọn sản phẩm");
  const bulkConfirm=button("Xem thay đổi",()=>{
    if(!selection.size||sourceChanged||busy)return;
    const mode=actionType.value, key=destination.value;
    if(mode==="category"&&!categories.some(item=>item.key===key)){notify("Hãy chọn danh mục bổ sung.");return;}
    const changes=products.filter(item=>selection.has(item.id)&&
      (mode==="category"?!productCategoryKeys(item).includes(key):(item.visible!==false)!==(mode==="show")));
    if(!changes.length){notify("Không có thay đổi với các sản phẩm đã chọn.");return;}
    const caption=mode==="category"
      ?"Thêm danh mục "+categories.find(item=>item.key===key).name
      :mode==="show"?"Hiện sản phẩm":"Ẩn sản phẩm";
    const names=changes.slice(0,8).map(item=>item.name).join(", ");
    if(!confirm(caption+" cho "+changes.length+" bản ghi vào nháp: "+names+(changes.length>8?"…":".")+"?"))return;
    const ids=new Set(changes.map(item=>item.id));
    const next=products.map(item=>!ids.has(item.id)?item:mode==="category"
      ?{...item,categories:[...(item.categories||[]),key]}:{...item,visible:mode==="show"});
    const error=saveCatalog({products:next,categories});
    if(error){notify(error);return;}
    render();
    notify("Đã cập nhật "+changes.length+" sản phẩm trong bản nháp.");
  });
  const clear=button("Bỏ chọn tất cả",()=>{selection.clear(); showResults();});
  bulk.append(bulkCount,actionType,destination,clear,bulkConfirm);
  function checkSelection(product) {
    const check=node("input");
    check.type="checkbox";
    check.setAttribute("aria-label","Chọn "+product.name);
    check.checked=selection.has(product.id);
    check.onchange=()=>{
      if(check.checked)selection.add(product.id);
      else selection.delete(product.id);
      updateSelection();
    };
    return check;
  }
  function updateSelection(){
    bulkCount.textContent=selection.size?"Đã chọn "+selection.size+" sản phẩm":"Chưa chọn sản phẩm";
    bulkConfirm.disabled=!selection.size||sourceChanged||busy;
    clear.disabled=!selection.size;
  }
  const sort=node("select");
  sort.setAttribute("aria-label","Sắp xếp sản phẩm");
  sort.append(new Option("Thứ tự catalog","original"),new Option("Tên A–Z","name"),new Option("Thương hiệu","brand"));
  sort.value=view.sort;
  sort.addEventListener("change",()=>{view.sort=sort.value;showResults();});
  filters.append(query, category, sort, visibility, missing, layout);
  main.append(filters,bulk,count,results,pager);
  visibility.onchange=()=>{view.visibility=visibility.value;view.page=1;showResults();};
  updateSelection();


  const names = new Map(categories.map(c => [c.key, c.name]));
  const categoryLabels = product => productCategoryKeys(product).map(key => names.get(key) || key).join(" · ");
  function showResults() {
    const matches = products.map((product, index) => ({ product, index })).filter(({ product }) =>
      (!view.category || productCategoryKeys(product).includes(view.category)) &&
      (!view.missingImage || !product.image?.trim()) &&
      (!view.visibility||(product.visible===false)===(view.visibility==="hidden")) &&
      textKey([product.name, product.sku, product.brand, categoryLabels(product)].join(" ")).includes(textKey(view.query.trim()))
    );
    if (view.sort==="name" || view.sort==="brand") {
      const field=view.sort;
      matches.sort((a,b)=>String(a.product[field]||"").localeCompare(String(b.product[field]||""),"vi"));
    }
    missing.setAttribute("aria-pressed", String(view.missingImage));
    missing.classList.toggle("primary", view.missingImage);
    count.textContent = `${matches.length} sản phẩm`;
    const pageCount=Math.max(1,Math.ceil(matches.length/20));
    view.page=Math.min(view.page,pageCount);
    const shown=matches.slice((view.page-1)*20,view.page*20);
    pager.replaceChildren();
    pager.hidden=pageCount<=1;
    if(pageCount>1){
      const previous=button("Trang trước",()=>{view.page--;showResults();});
      const next=button("Trang sau",()=>{view.page++;showResults();});
      previous.disabled=view.page===1; next.disabled=view.page===pageCount;
      pager.append(previous,node("span","Trang "+view.page+"/"+pageCount),next);
    }
    updateSelection();
    if (!matches.length) {
      results.replaceChildren(node("p", "Không có sản phẩm phù hợp.", "panel"));
      return;
    }
    if (view.layout === "grid") {
      const grid = node("div", "", "tiles");
      for (const { product, index } of shown) {
        const card = node("article", "", "tile");
        card.append(checkSelection(product),thumbnail(product), node("h3", product.name), node("p", [product.brand, categoryLabels(product)].filter(Boolean).join(" · "), "muted"),
          productActions(product, index));
        grid.append(card);
      }
      results.replaceChildren(grid);
      return;
    }
    const wrap = node("div", "", "table-wrap");
    const table = node("table");
    const head = table.createTHead().insertRow();
    ["Chọn", "Ảnh", "Tên sản phẩm", "Danh mục", "Thương hiệu", "Thao tác"].forEach(label => {
      const cell = node("th", label);
      cell.scope = "col";
      head.append(cell);
    });
    const body = table.createTBody();
    for (const { product, index } of shown) {
      const row = body.insertRow();
      row.insertCell().append(checkSelection(product));
      row.insertCell().append(thumbnail(product, true));
      row.insertCell().textContent = product.name;
      row.insertCell().textContent = categoryLabels(product) || "—";
      row.insertCell().textContent = (product.brand || "—") + (product.visible===false?" · Đang ẩn":"");
      row.insertCell().append(productActions(product, index));
    }
    wrap.append(table);
    results.replaceChildren(wrap);
  }
  query.addEventListener("input", () => { view.query = query.value; showResults(); });
  category.addEventListener("change", () => { view.category = category.value; showResults(); });
  showResults();
}

function categoryList() {
  catalogHeading("Danh mục", "categories", button("+ Thêm danh mục", () => openCategoryEditor(), "primary"));
  const filters = node("div", "", "filters");
  const search = node("input");
  search.type = "search";
  search.placeholder = "Tìm tên hoặc mã danh mục";
  search.setAttribute("aria-label", "Tìm danh mục");
  search.value = categoryQuery;
  const orderHint = node("p", "", "muted");
  filters.append(search, orderHint);
  main.append(filters);
  const list = node("ul", "", "category-admin-list");
  main.append(list);
  let dragging;

  function reorder(from, to, direction) {
    const next = moveCategory(categories, from, to);
    if (next === categories) return;
    const error = saveCatalog({ products, categories: next });
    if (error) { notify(error); return; }
    render();
    if (direction) {
      const row = document.querySelector(`[data-category-key="${CSS.escape(from)}"]`);
      const preferred = row?.querySelector(`[data-move="${direction}"]:not(:disabled)`);
      (preferred || row?.querySelector("[data-move]:not(:disabled)"))?.focus();
    }
    notify("Đã lưu thứ tự danh mục vào bản nháp.");
  }

  function showList() {
    const query = textKey(categoryQuery.trim());
    const names = new Map(categories.map(category => [category.key, category.name]));
    const visible = categories.filter(category => textKey([category.name, category.key, category.type_label].join(" ")).includes(query));
    orderHint.textContent = query ? "Xóa từ khóa để sắp xếp lại." : "Kéo tay nắm hoặc dùng nút lên, xuống để đổi thứ tự.";
    list.replaceChildren();
    if (!visible.length) {
      list.append(node("li", categories.length ? "Không có danh mục phù hợp." : "Chưa có danh mục.", "panel"));
      return;
    }
    for (const category of visible) {
      const card = node("li", "", "category-admin-card");
      card.dataset.categoryKey = category.key;
      const index = categories.indexOf(category);
      const handle = node("span", "⠿", "category-drag-handle");
      handle.draggable = !query;
      handle.setAttribute("aria-hidden", "true");
      handle.title = "Kéo để đổi thứ tự";
      handle.addEventListener("dragstart", event => {
        dragging = category.key;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", category.key);
      });
      handle.addEventListener("dragend", () => {
        dragging = undefined;
        list.querySelectorAll(".is-drop-target").forEach(item => item.classList.remove("is-drop-target"));
      });
      card.addEventListener("dragover", event => {
        if (!dragging || dragging === category.key || query) return;
        event.preventDefault();
        card.classList.add("is-drop-target");
      });
      card.addEventListener("dragleave", event => {
        if (!card.contains(event.relatedTarget)) card.classList.remove("is-drop-target");
      });
      card.addEventListener("drop", event => {
        event.preventDefault();
        card.classList.remove("is-drop-target");
        if (dragging && !query) reorder(dragging, category.key);
        dragging = undefined;
      });

      const usage = categoryUsage(category.key, products, categories);
      const info = node("div", "", "category-admin-info");
      const type = category.type === "custom" ? category.type_label :
        Array.from(categoryForm.elements.type.options).find(option => option.value === category.type)?.text;
      const details = [category.key, type, category.parent && `Nhóm cha ${names.get(category.parent) || category.parent}`].filter(Boolean);
      const link = node("a", `${usage.products} sản phẩm ↗`, "category-admin-link");
      link.href = "#san-pham";
      link.addEventListener("click", () => Object.assign(view, { category: category.key, query: "", missingImage: false }));
      info.append(node("h2", category.name), node("p", details.join(" · "), "muted"), link);
      if (usage.children) info.append(node("span", `${usage.children} nhóm con`, "category-admin-count"));

      const controls = node("div", "", "catalog-actions");
      for (const [direction, label, offset] of [["up", "Lên", -1], ["down", "Xuống", 1]]) {
        const target = categories[index + offset];
        const move = button(label, () => reorder(category.key, target.key, direction));
        move.disabled = Boolean(query) || !target;
        move.dataset.move = direction;
        move.setAttribute("aria-label", `Đưa ${category.name} ${label.toLowerCase()}`);
        controls.append(move);
      }
      const edit = button("Chỉnh sửa", () => openCategoryEditor(category));
      edit.setAttribute("aria-label", `Chỉnh sửa danh mục ${category.name}`);
      const remove = button("Xóa", () => removeCategory(category), "catalog-danger");
      remove.setAttribute("aria-label", `Xóa danh mục ${category.name}`);
      controls.append(edit,button("Nhân bản",()=>openCategoryEditor(null,category)), remove);
      card.append(handle, info, controls);
      list.append(card);
    }
  }

  search.addEventListener("input", () => { categoryQuery = search.value; showList(); });
  showList();
}

async function removeCategory(category) {
  const usage = categoryUsage(category.key, products, categories);
  if (usage.products || usage.children) {
    const references = [
      usage.products && `${usage.products} sản phẩm`,
      usage.children && `${usage.children} nhóm con`,
    ].filter(Boolean).join(" và ");
    notify(`Danh mục còn liên kết với ${references}. Hãy chuyển các mục đó trước khi xóa.`);
    return;
  }
  if (!await canRemove("categories", category) || !categories.includes(category)) return;
  if (!confirm(`Xóa “${category.name}” khỏi bản nháp? Dữ liệu công khai chưa thay đổi.`)) return;
  const next = categories.filter(item => item.key !== category.key);
  const error = saveCatalog({ products, categories: next });
  if (error) { notify(error); return; }
  if (view.category === category.key) view.category = "";
  render();
  notify("Đã xóa danh mục khỏi bản nháp.");
}

function syncTypeLabel() {
  const custom = categoryForm.elements.type.value === "custom";
  categoryForm.querySelector("[data-custom-group]").hidden = !custom;
  categoryForm.elements.type_label.required = custom;
}
categoryForm.elements.type.addEventListener("change", syncTypeLabel);

function openCategoryEditor(category = null, copy = null) {
  categoryEditing = category;
  categoryFocus = document.activeElement;
  categoryForm.reset();
  const fields = categoryForm.elements;
  const copied = copy ? {...copy,name:copy.name.slice(0,105)+" (bản sao)",key:"",path:""} : null;
  const current = category || copied || {};
  document.querySelector("#category-editor-title").textContent = category ? "Chỉnh sửa danh mục" : copy ? "Nhân bản danh mục" : "Thêm danh mục";
  fields.parent.replaceChildren(new Option("Không có nhóm cha", ""),
    ...categoryParentOptions(current.key, categories).map(item => new Option(item.name, item.key)));
  if (current.parent && !Array.from(fields.parent.options).some(option => option.value === current.parent)) {
    fields.parent.add(new Option(`Nhóm cha cần sửa: ${current.parent}`, current.parent));
  }
  fields.type.querySelector("[data-existing-type]")?.remove();
  if (current.type && !Array.from(fields.type.options).some(option => option.value === current.type)) {
    const legacy = new Option(current.type, current.type);
    legacy.dataset.existingType = "";
    fields.type.add(legacy);
  }
  for (const name of ["name", "key", "parent", "type", "type_label", "filter", "description", "image", "image_alt"]) fields[name].value = current[name] || "";
  fields.visible.checked=current.visible!==false;
  loadSEOFields(categoryForm,current);
  const groups = new Set(categories.map(item => item.type_label).filter(Boolean));
  document.getElementById("custom-groups").replaceChildren(...Array.from(groups, value => new Option(value, value)));
  syncTypeLabel();
  imagePicker(categoryForm,current);
  for (const position of ["home", "menu", "filter"]) fields[`show_${position}`].checked = current.placements?.[position] !== false;
  fields.key.readOnly = Boolean(category);
  fields.key.dataset.manual = "";
  if (copy) fields.key.value=catalogSlug(current.name).slice(0,70)+"-"+crypto.randomUUID().slice(0,8);
  fields.public_path.value = current.path || (current.key ? `danh-muc/?category=${encodeURIComponent(current.key)}` : "");
  showFormError(categoryForm, "");
  initialCategoryForm = formSnapshot(categoryForm);
  categoryDialog.showModal();
  fields.name.focus();
}

categoryForm.elements.name.addEventListener("input", () => {
  const fields = categoryForm.elements;
  if (categoryEditing || fields.key.dataset.manual) return;
  const key = catalogSlug(fields.name.value).slice(0, 80).replace(/-$/, "");
  fields.key.value = key === "all" ? "nhom-all" : key;
  syncPublicPath();
});
function syncPublicPath() {
  const fields = categoryForm.elements;
  fields.public_path.value = fields.key.value ? `danh-muc/?category=${encodeURIComponent(fields.key.value)}` : "";
}
categoryForm.elements.key.addEventListener("input", () => {
  categoryForm.elements.key.dataset.manual = "1";
  syncPublicPath();
});

function closeCategoryEditor() {
  if (initialCategoryForm === formSnapshot(categoryForm) || confirm("Bỏ các chỉnh sửa chưa lưu?")) categoryDialog.close();
}
categoryDialog.querySelectorAll("[data-category-close]").forEach(control => control.addEventListener("click", closeCategoryEditor));
categoryDialog.addEventListener("cancel", event => { event.preventDefault(); closeCategoryEditor(); });
categoryDialog.addEventListener("close", () => categoryFocus?.focus());
categoryForm.addEventListener("submit", event => {
  event.preventDefault();
  const fields = new FormData(categoryForm);
  const key = categoryEditing?.key || fields.get("key").trim();
  const name = fields.get("name").trim();
  const parent = fields.get("parent");
  if (!name || (!categoryEditing && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key))) {
    showFormError(categoryForm, "Nhập tên và mã danh mục dùng chữ thường, số hoặc dấu gạch nối.");
    return;
  }
  if (!categoryEditing && categories.some(category => category.key === key)) {
    showFormError(categoryForm, "Mã danh mục đã được sử dụng.");
    categoryForm.elements.key.focus();
    return;
  }
  if (parent && !categoryParentOptions(key, categories).some(category => category.key === parent)) {
    showFormError(categoryForm, "Chọn một nhóm cha hợp lệ. Danh mục con không thể làm nhóm cha.");
    return;
  }
  const type = fields.get("type");
  const typeLabel = fields.get("type_label").trim();
  if (type === "custom" && !typeLabel) {
    showFormError(categoryForm, "Hãy đặt tên cho loại danh mục tùy chỉnh.");
    return;
  }
  const nextCategory = {
    ...categoryEditing, id: categoryEditing?.id || `category-${crypto.randomUUID()}`,
    key, name, parent, type, visible:fields.has("visible"), type_label: type === "custom" ? typeLabel : "",
    placements: { ...categoryEditing?.placements, home: fields.has("show_home"), menu: fields.has("show_menu"), filter: fields.has("show_filter") },
    image: fields.get("image"), image_alt: fields.get("image_alt").trim(),
    filter: fields.get("filter").trim(), description: fields.get("description").trim(),
  };
  saveSEOFields(nextCategory, fields);
  saveFrames(nextCategory,fields,["image_frame"]);
  if (!nextCategory.path && !nextCategory.slug) nextCategory.slug = catalogSlug(categoryEditing?.name) || key;
  if (!categoryEditing && categories.some(item => !item.path &&
      catalogSlug(item.slug || item.name || item.key) === nextCategory.slug)) {
    showFormError(categoryForm, "Đường dẫn đã được dùng cho một danh mục khác. Chọn mã khác.");
    categoryForm.elements.key.focus();
    return;
  }
  const next = categoryEditing
    ? categories.map(category => category.key === key ? nextCategory : category)
    : [...categories, nextCategory];
  const error = saveCatalog({ products, categories: next });
  if (error) { showFormError(categoryForm, error); return; }
  categoryDialog.close();
  render();
  notify("Đã lưu danh mục vào bản nháp.");
});

function loadSEOFields(form,record) {
  form.elements.seo_title.value = record.seo?.title || "";
  form.elements.seo_description.value = record.seo?.description || "";
}

function saveSEOFields(record,fields) {
  const title=fields.get("seo_title").trim();
  const description=fields.get("seo_description").trim();
  if (record.seo || title || description) record.seo = {...record.seo,title,description};
}

function studioLink(label,target) {
  const link=node("a",label);
  link.href=target;
  return link;
}

function mediaLibrary() {
  const snapshot=window.MHWorkspaceSnapshot;
  const panel=node("section","","panel");
  panel.append(node("h2","Thư viện ảnh"),publishControls());
  const budget=snapshot.capacity;
  if(budget)panel.append(node("p",
    "Bản đang phục vụ: "+budget.files+"/"+budget.maxFiles+" tệp nội dung · "+
    new Intl.NumberFormat("vi").format(budget.bytes)+" / "+new Intl.NumberFormat("vi").format(budget.maxBytes)+" byte."));
  panel.append(node("p","Ảnh chờ gỡ chỉ được áp dụng sau khi bản nháp thay thế hoặc bỏ hết tham chiếu."));

  const add=button("Thêm ảnh nháp",()=>window.MHMedia.pickImage("",()=>render()),"primary");
  add.disabled=sourceChanged;
  const search=node("input");
  search.type="search";
  search.placeholder="Tìm tên ảnh";
  search.setAttribute("aria-label","Tìm tên ảnh");
  const list=node("div","","media-library-items");
  const usage = new Map();
  function index(value, label) {
    if (typeof value==="string") {
      const path=value.replace(/^\//,"");
      if (!usage.has(path)) usage.set(path,new Set());
      usage.get(path).add(label);
    } else if (value&&typeof value==="object") Object.values(value).forEach(item=>index(item,label));
  }
  const savedSite=window.MHWorkspaceSnapshot?.site;
  index(savedSite,"Website đã xuất bản");
  const snapshotSite=window.MinhHaiSiteEditor.pendingData();
  if (snapshotSite) index(snapshotSite,"Website đang sửa");
  products.forEach(product=>index(product,product.name));
  categories.forEach(category=>index(category,category.name));
  const pending=window.MHMediaDraft.list(baseSHA);
  function draw() {
    list.replaceChildren();
    const queued=new Set(window.MHMediaDraft.removals(baseSHA));
    const images=new Map(snapshot.media.map(path=>[path, {name:path.split("/").at(-1),live:true}]));
    for(const image of pending) if(!images.has(image.path)) images.set(image.path,{name:image.name||"Ảnh nháp",live:false});
    for(const [path,image] of images) {
      if (!textKey(image.name+" "+path).includes(textKey(search.value))) continue;
      const item=node("article","","panel media-library-item");
      const picture=node("img");
      picture.loading="lazy";
      picture.alt="";
      picture.src=window.MHMediaDraft.imageURL(path)||new URL(path,pagesRoot).href;
      const sources=usage.get(path);
      item.append(picture,node("strong",image.name),node("p",image.live?"Đã xuất bản":"Ảnh nháp"));
      item.append(node("p",sources?.size ? "Đang dùng tại "+[...sources].join(", ") : "Chưa thấy vị trí sử dụng"));
      if (image.live) {
        const remove=button(queued.has(path)?"Giữ lại ảnh":"Gỡ ở lần xuất bản tới",()=>{
          if(sources?.size&&!queued.has(path)&&
            !confirm("Ảnh đang được sử dụng. Chỉ có thể gỡ khi bản xuất bản đã thay thế hoặc bỏ tất cả tham chiếu. Đưa ảnh vào danh sách chờ?")) return;
          try { window.MHMediaDraft.toggleRemoval(baseSHA,path); render(); }
          catch { notify("Không lưu được lựa chọn gỡ ảnh."); }
        });
        remove.disabled=sourceChanged;
        item.append(remove);
      }
      list.append(item);
    }
    if(!list.childElementCount) list.append(node("p","Không có ảnh phù hợp."));
  }
  search.addEventListener("input",draw);
  panel.append(add,search,list);
  main.append(panel);
  localNotice();
  draw();
}

function seoCenter() {
  const panel=node("section","","panel");
  panel.append(node("h2","Trung tâm SEO"));
  const website=window.MHWorkspaceSnapshot.site;
  const actual=[];
  actual.push({name:"Trang chủ",old:website,link:pagesRoot.href,edit:studioLink("Chỉnh SEO website","#giao-dien")});
  for(const category of categories) actual.push({
    name:category.name,old:category,link:new URL((category.path||"danh-muc/"+(category.slug||category.key)).replace(/^\//,"").replace(/\/?$/,"/"),pagesRoot).href,
    edit:button("Chỉnh SEO danh mục",()=>openCategoryEditor(category))
  });
  products.forEach((product,i)=>actual.push({
    name:product.name,old:product,link:new URL("san-pham/"+encodeURIComponent(productSlug(product))+"/",pagesRoot).href,
    edit:button("Chỉnh SEO sản phẩm",()=>openEditor(i))
  }));
  const duplicates=new Map();
  actual.forEach(item=>duplicates.set(item.link,(duplicates.get(item.link)||0)+1));
  const list=node("ul","","seo-audit-list");
  for(const item of actual) {
    const row=node("li","","panel");
    const issues=[];
    if (!item.old.seo?.title?.trim()) issues.push("Chưa có tiêu đề SEO riêng");
    if (!item.old.seo?.description?.trim()) issues.push("Chưa có mô tả SEO riêng");
    if (item.old.image&&!item.old.image_alt&&!item.old.seo?.alt) issues.push("Thiếu mô tả ảnh");
    if (duplicates.get(item.link)>1) issues.push("Trùng URL");
    row.append(studioLink(item.name,item.link),node("p",issues.join(" · ")||"Có tiêu đề và mô tả SEO riêng"),item.edit);
    list.append(row);
  }
  const linkIssues=window.MHWorkspaceSnapshot.linkIssues||[];
  const links=node("ul");
  for(const issue of linkIssues)links.append(node("li",issue.field+" · "+issue.reason+" · "+issue.target));
  panel.append(node("h3","Kiểm tra metadata trong dữ liệu quản trị"),list);
  panel.append(node("h3","Liên kết nội bộ của bản đang phục vụ"),
    node("p",linkIssues.length?linkIssues.length+" liên kết cần kiểm tra":"Không phát hiện liên kết hỏng trong các trường đã kiểm tra."),
    links);
  const built = node("section");
  const status = node("p","Đang đọc báo cáo từ bản Pages đã qua Security Gate…");
  status.setAttribute("role","status");
  built.append(node("h3","Metadata thực tế trên Pages"),status);
  panel.append(built);
  main.append(panel);
  loadPublishedSEO(built,status,window.MHWorkspaceSnapshot.base);
}

async function loadPublishedSEO(panel,status,base) {
  try{
    const response=await fetch("/api/workspace/seo",{cache:"no-store",redirect:"error"});
    if(response.status===401||response.status===403)throw new Error("Không còn quyền xem báo cáo SEO. Hãy đăng nhập lại.");
    if(!response.ok)throw new Error("Báo cáo SEO chưa được xác minh cho bản Pages hiện tại. Kiểm tra trạng thái triển khai.");
    const report=await response.json();
    if(!panel.isConnected)return;
    if(report.sha!==base)throw new Error("Pages đã đổi phiên bản. Tải lại Admin để xem báo cáo mới.");
    status.textContent=report.pages.length+" URL đã dựng · SHA "+report.sha.slice(0,12)+
      (report.indexable===false?" · Staging chặn lập chỉ mục":"");
    const list=node("ul","","seo-audit-list");
    for(const page of report.pages){
      const url=new URL(page.url);
      if(url.origin!==pagesRoot.origin||!url.pathname.startsWith(pagesRoot.pathname))continue;
      const row=node("li","","panel");
      row.append(studioLink(page.title||url.pathname,url.href),
        node("p","URL: "+url.pathname),node("p","Canonical: "+page.canonical),
        node("p",[
          page.hasExplicitTitle?"Có tiêu đề riêng":"Dùng tiêu đề mặc định",
          page.hasExplicitDescription?"Có mô tả riêng":"Dùng mô tả mặc định hoặc để trống",
          page.hasImage?"Có ảnh chia sẻ":"Chưa có ảnh chia sẻ",
          page.included?"Có trong sitemap":"Ngoài sitemap"
        ].join(" · ")));
      list.append(row);
    }
    panel.append(list);
  }catch(error){
    if(panel.isConnected)status.textContent=error.message;
  }
}

async function recoveryCenter() {
  const panel=node("section","","panel");
  const status=node("p","Đang xác minh phiên và dữ liệu staging…");
  status.setAttribute("role","status");
  panel.append(node("h2","Bảo mật & khôi phục"),status,
    studioLink("Trạng thái triển khai, gửi lại và khôi phục","/admin/publish"));
  main.append(panel);
  try {
    const response=await fetch("/api/session",{cache:"no-store",redirect:"error"});
    if (!response.ok) throw new Error("Phiên không còn được xác minh. Mở /admin/ để đăng nhập lại.");
    const session=await response.json();
    if (!panel.isConnected) return;
    status.textContent="Đã xác minh phiên quản trị GitHub.";
    panel.append(node("p","Repository: "+session.repository),
      node("p","Phiên hết hạn: "+new Date(session.expiresAt).toLocaleString("vi")),
      node("p","SHA Pages đã xác minh: "+window.MHWorkspaceSnapshot.base));
    const receipts=session.recentClosures;
    if (Array.isArray(receipts) && receipts.length) {
      const list=node("ul");
      for(const result of receipts) list.append(node("li",
        [result.at,result.reason,result.status].filter(Boolean).join(" · ")));
      if (list.textContent.trim()) panel.append(node("h3","Phiên đã đóng gần đây"),list);
    }
    const publication=await fetch("/api/workspace/recovery",{cache:"no-store",redirect:"error"});
    if(!panel.isConnected)return;
    if(!publication.ok){panel.append(node("p","Chưa xác minh được lịch sử triển khai. Mở trang trạng thái để thử lại."));return;}
    const deployments=await publication.json();
    if(!panel.isConnected)return;
    panel.append(node("h3","Triển khai gần đây"),
      node("p","SHA trên GitHub: "+deployments.head),
      node("p","SHA đang phục vụ: "+deployments.serving));
    const runs=node("ul");
    for(const run of deployments.history||[]){
      if(!Number.isSafeInteger(run.id))continue;
      const row=node("li");
      const verdict=run.conclusion==="success"?"Actions thành công":run.conclusion==="failure"?"Actions thất bại":
        run.status==="in_progress"?"Đang chạy":run.status==="queued"?"Đang chờ":"Chưa xác nhận";
      row.append(studioLink(run.sha.slice(0,7)+" · "+verdict,
        "https://github.com/haidn-BHLD/minh-hai-admin-staging/actions/runs/"+run.id));
      runs.append(row);
    }
    if(!runs.childElementCount)runs.append(node("li","Chưa có lần chạy được xác minh trên Gate này."));
    panel.append(runs);
  } catch (error) {
    if (panel.isConnected) status.textContent=error.message;
  }
}

function brandGroups() {
  const groups = new Map();
  for (const product of products) {
    if (product.brand) groups.set(product.brand, (groups.get(product.brand) || 0) + 1);
  }
  return [...groups].sort(([left], [right]) => left.localeCompare(right, "vi"));
}

function openBrandEditor(name, count) {
  const panel = node("dialog");
  panel.setAttribute("aria-label", "Đổi tên thương hiệu");
  const editor = node("form");
  const label = node("label", "Tên thương hiệu");
  const input = node("input");
  input.required = true;
  input.maxLength = 160;
  input.value = name;
  label.append(input);
  const feedback = node("p");
  feedback.setAttribute("role", "status");
  const actions = node("div", "", "catalog-actions");
  const save = node("button", "Lưu vào bản nháp", "primary");
  save.type = "submit";
  actions.append(button("Hủy", () => panel.close()), save);
  editor.append(node("h2", "Đổi tên thương hiệu"), node("p", count + " sản phẩm sẽ dùng tên mới."), label, feedback, actions);
  panel.append(editor);
  editor.addEventListener("submit", event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value || /[<>]/.test(value)) { feedback.textContent = "Nhập tên thương hiệu hợp lệ."; return; }
    if (value === name) { panel.close(); return; }
    if (products.some(product => product.brand !== name && textKey(product.brand?.trim()) === textKey(value))) {
      feedback.textContent = "Tên này đã được sử dụng. Chọn tên khác để giữ các nhóm riêng biệt.";
      return;
    }
    const next = products.map(product => product.brand === name ? { ...product, brand: value } : product);
    const error = saveCatalog({ products: next, categories });
    if (error) { feedback.textContent = error; return; }
    panel.close();
    render();
    notify("Đã lưu tên mới cho " + count + " sản phẩm vào bản nháp.");
  });
  panel.addEventListener("close", () => panel.remove(), { once: true });
  document.body.append(panel);
  panel.showModal();
  input.select();
}

function brandList() {
  const panel = node("section", "", "panel");
  panel.append(node("h2", "Thương hiệu trong catalog"),studioLink("Hồ sơ thương hiệu trong Visual Editor","#giao-dien"), publishControls());
  const filter = node("input");
  filter.type = "search";
  filter.placeholder = "Tìm thương hiệu";
  filter.setAttribute("aria-label", "Tìm thương hiệu");
  const list = node("ul", "", "catalog-actions");
  function refresh() {
    list.replaceChildren();
    for (const [name, count] of brandGroups()) {
      if (!textKey(name).includes(textKey(filter.value.trim()))) continue;
      const item = node("li");
      const edit = button("Đổi tên", () => openBrandEditor(name, count));
      edit.disabled = sourceChanged || busy;
      edit.setAttribute("aria-label", "Đổi tên " + name);
      item.append(node("strong", name), node("p", count + " sản phẩm"), edit);
      list.append(item);
    }
    if (!list.childElementCount) list.append(node("li", "Không tìm thấy thương hiệu."));
  }
  filter.addEventListener("input", refresh);
  panel.append(filter, list);
  main.append(panel);
  localNotice();
  refresh();
}

function render() {
  const requested = location.hash === "#noi-dung" ? "giao-dien" : location.hash.slice(1);
  const current = Object.hasOwn(sections, requested) ? requested : "tong-quan";
  if (!products) return;
  window.MinhHaiSiteEditor.unmount();
  document.querySelector("#breadcrumb").textContent = sections[current];
  document.querySelectorAll("nav a").forEach(link => {
    if (link.hash === `#${current}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  main.replaceChildren();
  main.classList.toggle("is-site-editor",current==="giao-dien");
  if(current==="giao-dien")window.MinhHaiSiteEditor.mount(main,notify);
  else ({ "tong-quan": dashboard, "san-pham": catalog, "danh-muc": categoryList, "thuong-hieu": brandList, "thu-vien": mediaLibrary, seo: seoCenter, "ban-nhap": namedDrafts, "an-toan": recoveryCenter })[current]();
}

function productListEditors(product) {
  galleryDraft=structuredClone(product.gallery||[]);
  specificationDraft=structuredClone(product.specifications||[]);
  const gallery=form.querySelector("[data-product-gallery-editor]");
  const specifications=form.querySelector("[data-product-spec-editor]");
  function drawGallery() {
    gallery.replaceChildren();
    galleryDraft.forEach((item,index)=>{
      const path=typeof item==="string"?item:item.image;
      const row=node("div","","catalog-actions");
      const alt=node("input");
      alt.setAttribute("aria-label","Mô tả ảnh "+(index+1));
      alt.value=typeof item==="string"?"":item.alt||item.image_alt||"";
      alt.maxLength=500;
      alt.oninput=()=>{
        const current=galleryDraft[index];
        galleryDraft[index]=typeof current==="string"?{image:current,alt:alt.value}:{...current,alt:alt.value};
      };
      const shift=delta=>{
        const destination=index+delta;
        [galleryDraft[index],galleryDraft[destination]]=[galleryDraft[destination],galleryDraft[index]];
        drawGallery();
      };
      const up=button("Ảnh lên",()=>shift(-1));
      const down=button("Ảnh xuống",()=>shift(1));
      up.disabled=index===0;
      down.disabled=index+1===galleryDraft.length;
      row.append(thumbnail({image:path},true),alt,
        button("Thay ảnh",()=>window.MHData.pickImage(path,next=>{
          if (!next) galleryDraft.splice(index,1);
          else galleryDraft[index]={image:next,alt:alt.value};
          drawGallery();
        })),up,down,button("Bỏ ảnh",()=>{galleryDraft.splice(index,1);drawGallery();}));
      const crop=frameControls(typeof item==="string"?undefined:item.frame,"","Khung ảnh "+(index+1),frame=>{
        const current=galleryDraft[index];
        const entry=typeof current==="string"?{image:current}:{...current};
        if(Object.keys(frame).length)entry.frame=frame;
        else delete entry.frame;
        galleryDraft[index]=entry;
      });
      gallery.append(row,crop);
    });
    const add=button("Thêm ảnh thư viện",()=>window.MHData.pickImage("",path=>{
      if(path&&!galleryDraft.some(item=>(typeof item==="string"?item:item.image)===path)){
        galleryDraft.push({image:path,alt:""});
        drawGallery();
      }
    }));
    add.disabled=galleryDraft.length>=50;
    gallery.append(add);
  }
  function drawSpecifications() {
    specifications.replaceChildren();
    specificationDraft.forEach((entry,index)=>{
      const row=node("div","","catalog-actions");
      for(const [key,label,max] of [["label","Tên thông số",160],["value","Giá trị",1000]]){
        const wrap=node("label",label);
        const field=node("input");
        field.value=entry[key]||"";
        field.maxLength=max;
        field.required=true;
        field.oninput=()=>{entry[key]=field.value;};
        wrap.append(field);
        row.append(wrap);
      }
      row.append(button("Bỏ thông số",()=>{specificationDraft.splice(index,1);drawSpecifications();}));
      specifications.append(row);
    });
    const add=button("Thêm thông số",()=>{specificationDraft.push({label:"",value:""});drawSpecifications();});
    add.disabled=specificationDraft.length>=100;
    specifications.append(add);
  }
  drawGallery();drawSpecifications();
}
function openEditor(index, template = null) {
  editing = index;
  copyTemplate = template;
  undoFocus = document.activeElement;
  const product = template || products[index] || {};
  const title = template ? "Nhân bản sản phẩm" : index === null ? "Thêm sản phẩm" : "Chỉnh sửa sản phẩm";
  document.querySelector("#edit-title").textContent = title;
  showFormError(form, "");
  for(const details of form.querySelectorAll("details"))details.open=false;
  form.elements.category.replaceChildren(new Option("Chọn danh mục", ""), ...categories.map(c => new Option(c.name, c.key)));
  if (product.category && !categories.some(c => c.key === product.category)) {
    form.elements.category.add(new Option(product.category, product.category));
  }
  for (const key of ["name", "category", "brand", "image", "image_alt", "description", "slug", "details", "sku", "contact_note"]) {
    form.elements[key].value = product[key] ?? "";
  }
  const profiles = window.MHWorkspaceSnapshot?.site?.brands || [];
  form.elements.brand_id.replaceChildren(new Option("Theo tên hiện có",""), ...profiles.map(profile => new Option(profile.name,profile.id)));
  form.elements.brand_id.value = product.brand_id || "";
  document.querySelector("#studio-brand-options").replaceChildren(...brandGroups().map(([name]) => new Option(name)));
  form.elements.visible.checked=product.visible!==false;
  loadSEOFields(form,product);
  imagePicker(form,product);
  productListEditors(product);
  const options = new Map(categories.map(category => [category.key, category.name]));
  const selected = productCategoryKeys(product).filter(key => key !== product.category);
  for (const key of selected) {
    if (!options.has(key)) options.set(key, key);
  }
  document.querySelector("#additional-categories").replaceChildren(...Array.from(options, ([key, label]) => {
    const item = node("label");
    const checkbox = node("input");
    checkbox.type = "checkbox";
    checkbox.name = "categories";
    checkbox.value = key;
    checkbox.checked = selected.includes(key);
    item.append(checkbox, document.createTextNode(label));
    return item;
  }));
  syncCategoryOptions();
  form.querySelector("details").open = false;
  initialForm = formSnapshot(form);
  dialog.showModal();
  form.elements.name.focus();
}

function syncCategoryOptions() {
  for (const checkbox of form.querySelectorAll('input[name="categories"]')) {
    checkbox.disabled = checkbox.value === form.elements.category.value;
  }
}
form.elements.category.addEventListener("change", syncCategoryOptions);
form.elements.brand_id.addEventListener("change", () => {
  const profile = window.MHWorkspaceSnapshot?.site?.brands?.find(item => item.id === form.elements.brand_id.value);
  if (profile && !form.elements.brand.value.trim()) form.elements.brand.value = profile.name;
});

function closeEditor() {
  if (initialForm === formSnapshot(form) || confirm("Bỏ các chỉnh sửa chưa lưu?")) dialog.close();
}
document.querySelectorAll("[data-close]").forEach(control => control.addEventListener("click", closeEditor));
dialog.addEventListener("cancel", event => { event.preventDefault(); closeEditor(); });
dialog.addEventListener("close", () => undoFocus?.focus());
window.addEventListener("beforeunload", event => {
  if(window.MinhHaiSiteEditor.hasUnsavedChanges()){event.preventDefault();return;}
  const dirtyProduct = dialog.open && initialForm !== formSnapshot(form);
  const dirtyCategory = categoryDialog.open && initialCategoryForm !== formSnapshot(categoryForm);
  if (dirtyProduct || dirtyCategory) event.preventDefault();
});
form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = new FormData(form);
  const values = Object.fromEntries([...fields].filter(([key]) => key !== "categories"&&!/^(?:detail_)?image_frame_/.test(key))
    .map(([key, value]) => [key, value.trim()]));
  values.visible=fields.has("visible");
  delete values.seo_title;
  delete values.seo_description;
  values.categories = fields.getAll("categories").filter(key => key !== values.category);
  if (!values.name || !values.brand || !values.category) { showFormError(form, "Nhập tên, danh mục chính và thương hiệu sản phẩm."); return; }
  if (values.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug)) {
    showFormError(form, "Đường dẫn ngắn chỉ dùng chữ thường, số và dấu gạch nối.");
    form.elements.slug.focus();
    return;
  }

  const next = [...products];
  const old = editing === null ? null : products[editing];
  // Keep the original spelling and whitespace of legacy data when editing other fields.
  for (const key of Object.keys(values)) {
    if (old && !["categories","visible"].includes(key) && old[key] === fields.get(key)) values[key] = old[key];
  }
  const item = preserveProductURL(old, { ...old, ...copyTemplate, ...values });
  saveSEOFields(item,fields);
  saveFrames(item,fields,["image_frame","detail_image_frame"]);
  if(item.gallery||galleryDraft.length)item.gallery=structuredClone(galleryDraft);
  const specifications=specificationDraft.map(({label,value})=>({label:label.trim(),value:value.trim()}));
  if(specifications.some(entry=>!entry.label||!entry.value)){
    showFormError(form,"Mỗi hàng thông số cần tên và giá trị.");return;
  }
  if(item.specifications||specifications.length)item.specifications=specifications;
  if (!item.brand_id) delete item.brand_id;
  const slug = productSlug(item);
  if (products.some((product, index) => index !== editing &&
      (productSlug(product) === slug || productSlugAliases(product).includes(slug)))) {
    showFormError(form, "Đường dẫn đã được dùng cho một sản phẩm khác.");
    return;
  }
  if (editing === null) {
    item.id = `product-${crypto.randomUUID()}`;
    next.push(item);
  }
  else next[editing] = item;
  const error = saveCatalog({ products: next, categories });
  if (error) { showFormError(form, error); return; }
  dialog.close();
  render();
  notify("Đã lưu bản nháp trên trình duyệt.");
});
window.addEventListener("hashchange", render);

async function load() {
  try {
    const response=await fetch("/api/workspace/catalog",{cache:"no-store",redirect:"error"});
    const incoming=await response.json();
    if(!response.ok)throw new Error(incoming.message||"Hãy đăng nhập lại để tiếp tục.");
    window.MHWorkspaceSnapshot=incoming;
    catalogUndo=[];
    catalogRedo=[];
    ({products,categories,base:baseSHA}=incoming);
    catalogBase={products,categories};
    draft=false;sourceChanged=false;
    try{
      storedDraftRaw=localStorage.getItem(storeKey);
      const stored=JSON.parse(storedDraftRaw);
      if (catalogFileNames.every(name=>Array.isArray(stored?.[name]))&&/^[a-f0-9]{40}$/.test(stored?.baseSHA||"")) {
        const same=JSON.stringify(stored.products)===JSON.stringify(products)
          &&JSON.stringify(stored.categories)===JSON.stringify(categories);
        if(!same) {
          sourceChanged=stored.baseSHA!==baseSHA;
          ({products,categories,baseSHA}=stored);
          catalogBase=stored.base;
          draft=true;
        }
      }
    }catch{}
    products = normalizeCatalogEntries("products", products);
    categories = normalizeCatalogEntries("categories", categories);
    render();
  } catch (error) {
    main.replaceChildren(node("p", `Không tải được dữ liệu quản trị. ${error.message}`, "panel"), button("Thử lại", load));
  } finally {
    main.setAttribute("aria-busy", "false");
  }
}
load();
