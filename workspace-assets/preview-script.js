(async () => {
  const { catalogImageURL, productCategoryKeys, productSlug } = await import("./catalog-model.mjs");
  const root = document.body?.dataset.root || "../";
  let categories = [], products = [], activeCategory = "all", activeBrand = "all", currentPage = 1;
  const PAGE_SIZE = 8;
  const search = document.querySelector("#product-search");
  const status = document.querySelector("#product-search-status");
  const reset = document.querySelector("#reset-catalog");
  let searchTerms = [];
  let catalogUnavailable = false;
  const searchKey = value => String(value ?? "").toLocaleLowerCase("vi").normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").replaceAll("đ","d").trim();
  const esc = (v="") => String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const joinRoot = (path="") => `${root}${String(path).replace(/^\.\//,"")}`;
  function productHref(p){ return `${joinRoot("san-pham/chi-tiet.html")}?sp=${encodeURIComponent(productSlug(p))}`; }
  function categoryMeta(key){ return categories.find(c=>c.key===key) || {name:"Bảo hộ lao động",glyph:"PPE",visual:"visual-dark"}; }
  const categoryHref = window.MHData.categoryURL;

  function renderCategories(){
    const host = document.querySelector("[data-category-grid]");
    if (!host) return;
    host.innerHTML = categories.map(c => `<a class="seo-category-card" href="${esc(categoryHref(c))}"><strong>${esc(c.name||c.filter||c.key)}</strong><span>Xem danh mục →</span></a>`).join("");
  }

  function renderFilters(){
    const filters = document.getElementById("category-filters");
    if (!filters) return;
    filters.innerHTML = '<button class="filter active" data-filter="all">Tất cả</button>' + categories.filter(c=>c.placements?.filter!==false || c.key===activeCategory).map(c=>`<button class="filter" data-filter="${esc(c.key)}">${esc(c.filter||c.name||c.key)}</button>`).join("");
    filters.querySelectorAll("[data-filter]").forEach(btn=>btn.addEventListener("click",()=>{
      activeCategory=btn.dataset.filter; currentPage=1;
      filters.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===btn));
      renderProducts(true);
    }));
  }

  function renderBrands(){
    const select=document.getElementById("brand-filter"); if(!select)return;
    const brands=[...new Set(products.map(p=>(p.brand||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"));
    select.innerHTML='<option value="all">Tất cả thương hiệu</option>'+brands.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join("");
    if(brands.includes(activeBrand)) select.value=activeBrand;
    select.onchange=e=>{activeBrand=e.target.value;currentPage=1;renderProducts(true);};
  }

  function card(p) {
    const m = categoryMeta(productCategoryKeys(p)[0]);
    return window.MHDesign.productCard({
      href: productHref(p), img: catalogImageURL(p.image, root),
      name: p.name || "Sản phẩm bảo hộ", alt: p.image_alt || p.seo?.alt || p.name || "Sản phẩm bảo hộ",
      brand: p.brand || "Đang cập nhật", description: p.description || "Xem thông tin chi tiết sản phẩm.",
      category: m.name || "Bảo hộ lao động", visual: m.visual || "visual-dark", glyph: m.glyph || "PPE",
    });
  }

  function renderPagination(total){
    const nav=document.getElementById("product-pagination"); if(!nav)return;
    const pages=Math.max(1,Math.ceil(total/PAGE_SIZE)); currentPage=Math.min(currentPage,pages); nav.hidden=pages<=1;
    const nums=nav.querySelector("[data-page-numbers]");
    nums.innerHTML=Array.from({length:pages},(_,i)=>i+1).map(n=>`<button type="button" class="page-number${n===currentPage?' active':''}" data-page="${n}">${n}</button>`).join("");
    nav.querySelector("[data-page-prev]").disabled=currentPage===1; nav.querySelector("[data-page-next]").disabled=currentPage===pages;
    nav.querySelector("[data-page-status]").textContent=`Trang ${currentPage}/${pages}`;
    nums.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{currentPage=Number(b.dataset.page);renderProducts(true);});
    nav.querySelector("[data-page-prev]").onclick=()=>{if(currentPage>1){currentPage--;renderProducts(true)}};
    nav.querySelector("[data-page-next]").onclick=()=>{if(currentPage<pages){currentPage++;renderProducts(true)}};
  }

  function renderProducts(scroll=false){
    const grid=document.getElementById("product-grid"); if(!grid)return;
    const pageKey = activeBrand === "all" ? "catalog" : "brand:" + activeBrand;
    if (document.body.dataset.pageKey !== pageKey) {
      document.body.dataset.pageKey = pageKey;
      document.dispatchEvent(new Event("mh-page-ready"));
    }
    if (catalogUnavailable) {
      grid.className = "product-grid empty";
      window.MHDesign.status(grid, "error", "Không tải được sản phẩm.", load, Boolean(grid.querySelector(".product-card")));
      return;
    }
    window.MHDesign.status(grid);
    const filtered = products.filter(product => {
      const keys = productCategoryKeys(product);
      if (activeCategory !== "all" && !keys.includes(activeCategory)) return false;
      if (activeBrand !== "all" && (product.brand || "").trim() !== activeBrand) return false;
      if (!searchTerms.length) return true;
      const keywords = searchKey([product.name, product.sku, product.brand,
        ...keys.map(key => categoryMeta(key).name)].join(" "));
      return searchTerms.every(term => keywords.includes(term));
    });
    if (status) status.textContent = `${filtered.length} sản phẩm`;
    if (reset) reset.disabled = activeCategory === "all" && activeBrand === "all" && !searchTerms.length;
    if(!filtered.length){grid.className="product-grid empty";window.MHDesign.status(grid, "empty", "Chưa có sản phẩm phù hợp.");renderPagination(0);return;}
    const start=(currentPage-1)*PAGE_SIZE;
    grid.className="product-grid";grid.innerHTML=filtered.slice(start,start+PAGE_SIZE).map(card).join("");renderPagination(filtered.length);
    if(scroll) document.getElementById("product-grid")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  }

  function applyQuery(){
    const qs=new URLSearchParams(location.search); const c=qs.get("category"), b=qs.get("brand");
    if(c && categories.some(x=>x.key===c)) activeCategory=c;
    if (b && products.some(product => (product.brand || "").trim() === b)) activeBrand = b;
    if (search) {
      search.value = qs.get("q") || "";
      searchTerms = searchKey(search.value).split(/\s+/).filter(Boolean);
    }
  }

  async function load(){
    const grid = document.getElementById("product-grid");
    window.MHDesign.status(grid, "loading", "Đang tải sản phẩm…", null, Boolean(grid?.querySelector(".product-card")));
    try{
      const [cr,pr]=await Promise.all([window.MHData.fetch(joinRoot("data/categories.json"),{cache:"no-store"}),window.MHData.fetch(joinRoot("data/products.json"),{cache:"no-store"})]);
      if(!cr.ok||!pr.ok)throw new Error("catalog fetch failed");
      const cd=await cr.json(),pd=await pr.json(); categories=Array.isArray(cd)?cd:(cd.categories||[]); products=Array.isArray(pd)?pd:(pd.products||[]);
      catalogUnavailable = false;
    }catch(e){console.warn(e);catalogUnavailable=true;}
    if (catalogUnavailable) { renderProducts(); return; }
    applyQuery(); renderCategories(); renderFilters(); renderBrands();
    const filterBtn=document.querySelector(`[data-filter="${CSS.escape(activeCategory)}"]`); if(filterBtn){document.querySelectorAll("[data-filter]").forEach(x=>x.classList.remove("active"));filterBtn.classList.add("active");}
    renderProducts();
  }
  search?.addEventListener("input", () => {
    searchTerms = searchKey(search.value).split(/\s+/).filter(Boolean);
    currentPage = 1;
    renderProducts();
  });
  reset?.addEventListener("click", () => {
    activeCategory = "all";
    activeBrand = "all";
    currentPage = 1;
    searchTerms = [];
    if (search) search.value = "";
    renderFilters();
    renderBrands();
    renderProducts();
    search?.focus();
  });
  load();
})();
