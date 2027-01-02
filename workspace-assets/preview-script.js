(async () => {
  const { brandProfile, profileLabel, catalogImageURL, productCategoryKeys, productSlug } = await import("./catalog-model.mjs");
  const root = document.body?.dataset.root || "../";
  let categories = [], products = [], activeCategory = "all", activeBrand = "all", currentPage = 1;
  const PAGE_SIZE = 8;
  const search = document.querySelector("#product-search");
  const status = document.querySelector("#product-search-status");
  const reset = document.querySelector("#reset-catalog");
  let searchTerms = [], profiles = [], siteFromPreview = false;
  const brandKey = product => brandProfile(product,profiles)?.id || (product.brand || "").trim();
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
    const brands=new Map(products.map(p=>[brandKey(p),profileLabel(p,profiles)]).filter(([id])=>id));
    for (const profile of profiles) if (profile.visible !== false) brands.set(profile.id,profile.name);
    select.replaceChildren(new Option("Tất cả thương hiệu","all"),
      ...[...brands].sort((a,b)=>a[1].localeCompare(b[1],"vi")).map(([id,name])=>new Option(name,id)));
    if(brands.has(activeBrand)) select.value=activeBrand;
    select.onchange=e=>{activeBrand=e.target.value;currentPage=1;renderProducts(true);};
  }

  function card(p) {
    const m = categoryMeta(productCategoryKeys(p)[0]);
    return window.MHDesign.productCard({
      href: productHref(p), img: catalogImageURL(p.image, root),
      name: p.name || "Sản phẩm bảo hộ", alt: p.image_alt || p.seo?.alt || p.name || "Sản phẩm bảo hộ",
      brand: profileLabel(p,profiles) || "Đang cập nhật", description: p.description || "Xem thông tin chi tiết sản phẩm.",
      category: m.name || "Bảo hộ lao động", visual: m.visual || "visual-dark", glyph: m.glyph || "PPE",
    });
  }

  function syncQuery() {
    const target=new URL(location.href);
    for(const [key,value] of [["category",activeCategory],["brand",activeBrand],["q",search?.value.trim()],["page",currentPage>1?String(currentPage):""]]){
      if(!value||value==="all"&&["category","brand"].includes(key))target.searchParams.delete(key);
      else target.searchParams.set(key,value);
    }
    if(target.href!==location.href)history.replaceState(history.state,"",target);
  }
  function renderPagination(total){
    const nav=document.getElementById("product-pagination"); if(!nav)return;
    const pages=Math.max(1,Math.ceil(total/PAGE_SIZE)); currentPage=Math.min(currentPage,pages); nav.hidden=pages<=1;
    syncQuery();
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
    const selectedProfile=profiles.find(profile=>profile.id===activeBrand);
    const currentBrand=selectedProfile && products.find(product=>brandKey(product)===activeBrand)?.brand;
    const pageKey = activeBrand === "all" || (selectedProfile&&!currentBrand) ? "catalog" : "brand:" + (currentBrand || activeBrand);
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
      if (activeBrand !== "all" && brandKey(product) !== activeBrand) return false;
      if (!searchTerms.length) return true;
      const keywords = searchKey([product.name, product.sku, product.brand, profileLabel(product,profiles),
        ...keys.map(key => categoryMeta(key).name)].join(" "));
      return searchTerms.every(term => keywords.includes(term));
    });
    if (status) status.textContent = `${filtered.length} sản phẩm`;
    if (reset) reset.disabled = activeCategory === "all" && activeBrand === "all" && !searchTerms.length;
    if(!filtered.length){grid.className="product-grid empty";window.MHDesign.status(grid, "empty", "Chưa có sản phẩm phù hợp.");renderPagination(0);return;}
    currentPage=Math.min(currentPage,Math.ceil(filtered.length/PAGE_SIZE));
    const start=(currentPage-1)*PAGE_SIZE;
    const shown=filtered.slice(start,start+PAGE_SIZE);
    grid.className="product-grid";
    grid.innerHTML=shown.map(card).join("");
    window.MHDesign.applyCardFrames(grid,shown);
    renderPagination(filtered.length);
    if(scroll) document.getElementById("product-grid")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  }

  function applyQuery(){
    const qs=new URLSearchParams(location.search); const c=qs.get("category"), b=document.body.dataset.brandId||qs.get("brand");
    if(c && categories.some(x=>x.key===c)) activeCategory=c;
    const number=Number(qs.get("page"));
    currentPage=Number.isSafeInteger(number)&&number>0?number:1;
    if (b) {
      const profile=profiles.find(item=>item.id===b||[item.name,...(item.aliases||[])].includes(b));
      const item=products.find(product=>(product.brand||"").trim()===b);
      if (profile || item) activeBrand=profile?.id || brandKey(item);
    }
    if (search) {
      search.value = qs.get("q") || "";
      searchTerms = searchKey(search.value).split(/\s+/).filter(Boolean);
    }
  }

  async function load(){
    const grid = document.getElementById("product-grid");
    window.MHDesign.status(grid, "loading", "Đang tải sản phẩm…", null, Boolean(grid?.querySelector(".product-card")));
    try{
      const [cr,pr,sr]=await Promise.all(["categories","products","site"].map(name=>window.MHData.fetch(joinRoot("data/"+name+".json"),{cache:"no-store"})));
      if(!cr.ok||!pr.ok)throw new Error("catalog fetch failed");
      const cd=await cr.json(),pd=await pr.json(); categories=Array.isArray(cd)?cd:(cd.categories||[]); products=Array.isArray(pd)?pd:(pd.products||[]);
      if (sr.ok&&!siteFromPreview) profiles=(await sr.json()).brands || [];
      catalogUnavailable = false;
    }catch(e){console.warn(e);catalogUnavailable=true;}
    if (catalogUnavailable) { renderProducts(); return; }
    applyQuery(); renderCategories(); renderFilters(); renderBrands();
    const filterBtn=document.querySelector(`[data-filter="${CSS.escape(activeCategory)}"]`); if(filterBtn){document.querySelectorAll("[data-filter]").forEach(x=>x.classList.remove("active"));filterBtn.classList.add("active");}
    renderProducts();
  }
  document.addEventListener("mh-site-data", event => {
    siteFromPreview = true;
    profiles = event.detail?.brands || [];
    if (products.length) { applyQuery(); renderBrands(); renderProducts(); }
  });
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
