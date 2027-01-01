import {
  catalogSlug, categoryParentOptions, categoryUsage, duplicateProductDraft, moveCategory,
  normalizeCatalogEntries, preserveProductURL, productCategoryKeys, productSlug, productSlugAliases,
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
let baseSHA, busy=false;
const catalogFileNames = ["products", "categories"];
const sections = {
  "tong-quan": "Tổng quan",
  "san-pham": "Sản phẩm",
  "danh-muc": "Danh mục",
  "thuong-hieu": "Thương hiệu",
  "giao-dien": "Giao diện & Nội dung",
};
let products, categories, catalogBase, storedDraftRaw, draft, sourceChanged;
let editing, copyTemplate, initialForm, toastTimer, undoFocus;
let categoryEditing, initialCategoryForm, categoryFocus, categoryQuery = "";
const view = { query: "", category: "", layout: "table", missingImage: false };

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
  if (sourceChanged) notice.append(button("Cất nháp cũ và mở bản đang phục vụ", archiveCatalogDraft));
  main.append(notice);
}

const catalogArchiveKey = storeKey + "-archive";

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

function saveCatalog(next) {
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
  return JSON.stringify([...new FormData(form)]);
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
  else main.append(node("p", "Đang xem dữ liệu từ website local.", "muted"));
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
  controls.append(status,button("Đối chiếu bản đang phục vụ",load));
  if (localStorage.getItem(catalogArchiveKey)) controls.append(button("Tải bản nháp đã cất",downloadCatalogArchive));
  if (!draft||sourceChanged) return controls;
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
      if(!confirm("Xuất bản staging "+checked.products+" sản phẩm và "+checked.categories+" danh mục từ SHA "+sha.slice(0,7)+"?"))return;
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

function imagePicker(editor) {
  const input = editor.elements.image;
  const holder = editor.querySelector("[data-image-picker]");
  const update = path => {
    input.value = path;
    const choose = button(path ? "Đổi ảnh" : "Chọn ảnh", () => window.MHData.pickImage(input.value, update));
    holder.replaceChildren(thumbnail({image: path}, true), choose);
    if (path) holder.append(button("Gỡ ảnh", () => update("")));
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

function catalog() {
  catalogHeading("Sản phẩm", "products", button("+ Thêm sản phẩm", () => openEditor(null), "primary"));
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
  const count = node("p", "", "muted");
  count.setAttribute("role", "status");
  const results = node("div");
  filters.append(query, category, missing, layout);
  main.append(filters, count, results);

  const names = new Map(categories.map(c => [c.key, c.name]));
  const categoryLabels = product => productCategoryKeys(product).map(key => names.get(key) || key).join(" · ");
  function showResults() {
    const matches = products.map((product, index) => ({ product, index })).filter(({ product }) =>
      (!view.category || productCategoryKeys(product).includes(view.category)) &&
      (!view.missingImage || !product.image?.trim()) &&
      textKey([product.name, product.sku, product.brand, categoryLabels(product)].join(" ")).includes(textKey(view.query.trim()))
    );
    missing.setAttribute("aria-pressed", String(view.missingImage));
    missing.classList.toggle("primary", view.missingImage);
    count.textContent = `${matches.length} sản phẩm`;
    if (!matches.length) {
      results.replaceChildren(node("p", "Không có sản phẩm phù hợp.", "panel"));
      return;
    }
    if (view.layout === "grid") {
      const grid = node("div", "", "tiles");
      for (const { product, index } of matches) {
        const card = node("article", "", "tile");
        card.append(thumbnail(product), node("h3", product.name), node("p", [product.brand, categoryLabels(product)].filter(Boolean).join(" · "), "muted"),
          productActions(product, index));
        grid.append(card);
      }
      results.replaceChildren(grid);
      return;
    }
    const wrap = node("div", "", "table-wrap");
    const table = node("table");
    const head = table.createTHead().insertRow();
    ["Ảnh", "Tên sản phẩm", "Danh mục", "Thương hiệu", "Thao tác"].forEach(label => {
      const cell = node("th", label);
      cell.scope = "col";
      head.append(cell);
    });
    const body = table.createTBody();
    for (const { product, index } of matches) {
      const row = body.insertRow();
      row.insertCell().append(thumbnail(product, true));
      row.insertCell().textContent = product.name;
      row.insertCell().textContent = categoryLabels(product) || "—";
      row.insertCell().textContent = product.brand || "—";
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
      controls.append(edit, remove);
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

function openCategoryEditor(category = null) {
  categoryEditing = category;
  categoryFocus = document.activeElement;
  categoryForm.reset();
  const fields = categoryForm.elements;
  const current = category || {};
  document.querySelector("#category-editor-title").textContent = category ? "Chỉnh sửa danh mục" : "Thêm danh mục";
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
  const groups = new Set(categories.map(item => item.type_label).filter(Boolean));
  document.getElementById("custom-groups").replaceChildren(...Array.from(groups, value => new Option(value, value)));
  syncTypeLabel();
  imagePicker(categoryForm);
  for (const position of ["home", "menu", "filter"]) fields[`show_${position}`].checked = current.placements?.[position] !== false;
  fields.key.readOnly = Boolean(category);
  fields.key.dataset.manual = "";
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
    key, name, parent, type, type_label: type === "custom" ? typeLabel : "",
    placements: { ...categoryEditing?.placements, home: fields.has("show_home"), menu: fields.has("show_menu"), filter: fields.has("show_filter") },
    image: fields.get("image"), image_alt: fields.get("image_alt").trim(),
    filter: fields.get("filter").trim(), description: fields.get("description").trim(),
  };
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
  panel.append(node("h2", "Thương hiệu trong catalog"), publishControls());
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
  else ({ "tong-quan": dashboard, "san-pham": catalog, "danh-muc": categoryList, "thuong-hieu": brandList })[current]();
}

function openEditor(index, template = null) {
  editing = index;
  copyTemplate = template;
  undoFocus = document.activeElement;
  const product = template || products[index] || {};
  const title = template ? "Nhân bản sản phẩm" : index === null ? "Thêm sản phẩm" : "Chỉnh sửa sản phẩm";
  document.querySelector("#edit-title").textContent = title;
  showFormError(form, "");
  form.elements.category.replaceChildren(new Option("Chọn danh mục", ""), ...categories.map(c => new Option(c.name, c.key)));
  if (product.category && !categories.some(c => c.key === product.category)) {
    form.elements.category.add(new Option(product.category, product.category));
  }
  for (const key of ["name", "category", "brand", "image", "image_alt", "description", "slug", "details"]) {
    form.elements[key].value = product[key] ?? "";
  }
  document.querySelector("#studio-brand-options").replaceChildren(...brandGroups().map(([name]) => new Option(name)));
  imagePicker(form);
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
  const values = Object.fromEntries([...fields].filter(([key]) => key !== "categories")
    .map(([key, value]) => [key, value.trim()]));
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
    if (old && key !== "categories" && old[key] === fields.get(key)) values[key] = old[key];
  }
  const item = preserveProductURL(old, { ...old, ...copyTemplate, ...values });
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
