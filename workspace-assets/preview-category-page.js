(async () => {
  const { catalogImageURL, productCategoryKeys, productSlug } = await import("./catalog-model.mjs");
  const root=document.body.dataset.root||"../";
  const categoryKey=document.body.dataset.category||new URLSearchParams(location.search).get("category")||"";
  let categories=[],products=[],currentPage=1,activeBrand="all"; const PAGE_SIZE=8;
  let resultsPageCount = 1, empty = false;

  function syncContactVisibility() {
    const pagination = document.getElementById("category-product-pagination");
    if (!pagination) return;
    let host = document.querySelector("[data-category-contact]");
    if (!host) {
      host = document.createElement("section");
      host.dataset.categoryContact = "";
      host.setAttribute("aria-labelledby","category-contact-title");
      pagination.after(host);
    }
    if (currentPage < resultsPageCount) { host.hidden = true; return; }
    window.MHData.renderConsultation(host, currentSite, categoryKey, empty);
    const grid = document.getElementById("category-product-grid");
    if (empty) {
      grid.hidden = !host.hidden && activeBrand === "all";
      if (host.hidden) grid.textContent = "Chưa có sản phẩm trong danh mục này.";
    }
  }
  const esc=(v="")=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const joinRoot=(p="")=>`${root}${String(p).replace(/^\.\//,"")}`;
  const productHref=p=>`${joinRoot("san-pham/chi-tiet.html")}?sp=${encodeURIComponent(productSlug(p))}`;
  const meta=()=>categories.find(c=>c.key===categoryKey)||{key:categoryKey,name:"Danh mục sản phẩm",filter:"Danh mục",glyph:"PPE",visual:"visual-dark"};

  function card(p) {
    const m = meta();
    return window.MHDesign.productCard({
      href: productHref(p), img: catalogImageURL(p.image, root),
      name: p.name || "Sản phẩm bảo hộ", alt: p.image_alt || p.seo?.alt || p.name || "Sản phẩm bảo hộ",
      brand: p.brand || "Đang cập nhật", description: p.description || "Xem thông tin chi tiết sản phẩm.",
      category: m.name || "Bảo hộ lao động", visual: m.visual || "visual-dark", glyph: m.glyph || "PPE",
    });
  }

  function renderBrand(){const sel=document.getElementById("category-brand-filter");if(!sel)return;const inCat=products.filter(p=>productCategoryKeys(p).includes(categoryKey));const brands=[...new Set(inCat.map(p=>(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"));sel.innerHTML='<option value="all">Tất cả thương hiệu</option>'+brands.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join("");sel.onchange=e=>{activeBrand=e.target.value;currentPage=1;render(true);};}
  function pagination(total){const nav=document.getElementById("category-product-pagination");if(!nav)return;const pages=Math.max(1,Math.ceil(total/PAGE_SIZE));currentPage=Math.min(currentPage,pages);nav.hidden=pages<=1;nav.querySelector("[data-page-status]").textContent=`Trang ${currentPage}/${pages}`;const nums=nav.querySelector("[data-page-numbers]");nums.innerHTML=Array.from({length:pages},(_,i)=>i+1).map(n=>`<button type="button" class="page-number${n===currentPage?' active':''}" data-page="${n}">${n}</button>`).join("");nums.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{currentPage=Number(b.dataset.page);render(true)});nav.querySelector("[data-page-prev]").disabled=currentPage===1;nav.querySelector("[data-page-next]").disabled=currentPage===pages;nav.querySelector("[data-page-prev]").onclick=()=>{if(currentPage>1){currentPage--;render(true)}};nav.querySelector("[data-page-next]").onclick=()=>{if(currentPage<pages){currentPage++;render(true)}};}
  function render(scroll=false) {
    const grid = document.getElementById("category-product-grid");
    if (!grid) return;
    const all = products.filter(p => productCategoryKeys(p).includes(categoryKey) &&
      (activeBrand === "all" || (p.brand || "").trim() === activeBrand));
    resultsPageCount = Math.max(1,Math.ceil(all.length/PAGE_SIZE));
    currentPage = Math.min(currentPage,resultsPageCount);
    const start = (currentPage-1)*PAGE_SIZE;
    empty = !all.length;
    window.MHDesign.status(grid);
    grid.hidden = false;
    grid.className = empty ? "product-grid empty" : "product-grid";
    const shown=all.slice(start,start+PAGE_SIZE);
    grid.innerHTML=shown.map(card).join("");
    window.MHDesign.applyCardFrames(grid,shown);
    if (empty && activeBrand !== "all") {
      const clear = document.createElement("button");
      clear.className = "btn btn-ghost";
      clear.textContent = "Không có kết quả · Xóa bộ lọc";
      clear.onclick = () => { activeBrand = "all"; renderBrand(); render(); };
      window.MHDesign.status(grid, "empty", "Không có sản phẩm phù hợp.");
      clear.textContent = "Xóa bộ lọc";
      grid.querySelector("[data-mh-status]").append(clear);
    }
    pagination(all.length);
    syncContactVisibility();
    if (scroll) grid.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",block:"start"});
  }
  function applyGenericMeta() {
    const item = meta();
    const generic = document.body.classList.contains("generic-category-page");
    const heading = document.querySelector(".category-hero h1");
    if (heading && (generic || heading.textContent !== item.name)) {
      const previous = heading.textContent;
      heading.textContent = item.name;
      document.title = generic ? item.name + " Thái Nguyên | Minh Hải" : document.title.replace(previous,item.name);
      const last = document.querySelector(".breadcrumbs")?.lastChild;
      if (last?.nodeType === Node.TEXT_NODE) last.textContent = " / " + item.name;
    }
    document.querySelectorAll("[data-category-name], .category-products-heading h2").forEach(el => el.textContent = item.name);
    const intro = document.querySelector("[data-category-description]");
    if (intro) intro.textContent = item.description || "Tham khảo các sản phẩm thuộc danh mục " + item.name + " tại Minh Hải.";
    const related = document.querySelector(".related-categories");
    if (related && categories.length) {
      related.replaceChildren(...categories.filter(c => c.key !== categoryKey).map(c => {
        const link = document.createElement("a");
        link.href = window.MHData.categoryURL(c);
        link.textContent = c.name;
        return link;
      }));
    }
  }
  let currentSite = window.MHCurrentSite;
  let loaded = false;
  document.addEventListener("mh-site-data", event => {
    currentSite = event.detail;
    if (loaded) syncContactVisibility();
  });
  async function load() {
    const grid = document.getElementById("category-product-grid");
    const hasCards = Boolean(grid?.querySelector(".product-card"));
    window.MHDesign.status(grid, "loading", "Đang tải sản phẩm…", null, hasCards);
    try {
      [categories,products] = await Promise.all(["categories","products"].map(async name => {
        const response = await window.MHData.fetch(joinRoot("data/" + name + ".json"), {cache:"no-store"});
        if (!response.ok) throw new Error(name);
        const data = await response.json();
        return Array.isArray(data) ? data : data[name];
      }));
      window.MHStudio?.clearRegions();
      applyGenericMeta();
      document.dispatchEvent(new Event("mh-page-ready"));
      renderBrand();
      loaded = true;
      render();
    } catch (error) {
      console.warn(error);
      grid?.classList.remove("loading");
      window.MHDesign.status(grid, "error", "Không tải được sản phẩm.", load, hasCards);
    }
  }
  load();
})();
