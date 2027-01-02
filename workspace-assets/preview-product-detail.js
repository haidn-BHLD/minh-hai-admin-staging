(async () => {
  const { profileLabel, catalogId, catalogImageURL, productCategoryKeys, productSlug, productSlugAliases } = await import("./catalog-model.mjs");
  const root=document.body.dataset.root||"../";
  const esc=(v="")=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const joinRoot=(p="")=>`${root}${String(p).replace(/^\.\//,"")}`;
  const wanted=document.body.dataset.productSlug||new URLSearchParams(location.search).get("sp")||"";
  let products=[],categories=[],site={};

  function productHref(p){return `${joinRoot("san-pham/chi-tiet.html")}?sp=${encodeURIComponent(productSlug(p))}`;}
  function catMeta(key){return categories.find(c=>c.key===key)||{name:"Bảo hộ lao động",glyph:"PPE",visual:"visual-dark"};}

  function setMeta(p){
    const title=p.seo?.title||`${p.name} | Minh Hải`;
    document.title=title;
    const desc=(p.seo?.description||p.description||p.details||`Thông tin chi tiết ${p.name} tại Minh Hải.`).slice(0,160);
    document.querySelector('meta[name="description"]')?.setAttribute("content",desc);
    const canonical=new URL(joinRoot("san-pham/"+encodeURIComponent(productSlug(p))+"/"),location.origin).href;
    if(!document.body.dataset.productSlug) document.querySelector('link[rel="canonical"]')?.setAttribute("href",canonical);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content",title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content",desc);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content",canonical);
    if(document.body.dataset.productSlug) return;
    const old=document.getElementById("product-jsonld"); if(old)old.remove();
    const categoryNames = productCategoryKeys(p).map(key => catMeta(key).name);
    const json={"@context":"https://schema.org","@type":"Product","name":p.name,"description":desc};
    if(categoryNames.length)json.category=categoryNames;
    if(p.brand)json.brand={"@type":"Brand","name":profileLabel(p,site.brands)};
    const image=catalogImageURL(p.image,"/");
    if(image)json.image=[new URL(image,"https://haidn-bhld.github.io/minh-hai-admin-staging/").href];
    const s=document.createElement("script");s.id="product-jsonld";s.type="application/ld+json";s.textContent=JSON.stringify(json);document.head.appendChild(s);
  }

  function renderGallery(p){
    const host=document.querySelector("[data-product-gallery]"); if(!host)return;
    const entries = p.image ? [{
      image:p.image, alt:p.image_alt||p.seo?.alt||p.name, frame:p.detail_image_frame
    }] : [];
    for(const item of p.gallery||[]) {
      const image=typeof item==="string"?item:item?.image;
      if(image&&!entries.some(entry=>entry.image===image)) entries.push(typeof item==="string"?{image}:item);
    }
    const images=entries.filter(item=>catalogImageURL(item.image,root));
    const meta=catMeta(productCategoryKeys(p)[0]);
    if(!images.length){
      host.innerHTML=`<div class="product-detail-placeholder ${esc(meta.visual||"visual-dark")}"><span>${esc(meta.glyph||"PPE")}</span></div>`;
      return;
    }
    const cover=document.createElement("div");
    cover.className="product-detail-main-image";
    const main=document.createElement("img");
    main.dataset.productMainImage="";
    cover.append(main);
    const thumbnails=document.createElement("div");
    thumbnails.className="product-thumbnails";
    function select(index){
      const item=images[index];
      main.src=catalogImageURL(item.image,root);
      main.alt=item.alt||item.image_alt||p.name;
      window.MHDesign.applyImageFrame(item.frame,cover,main);
      Array.from(thumbnails.children).forEach((button,i)=>{
        button.classList.toggle("active",i===index);
        button.setAttribute("aria-pressed",String(i===index));
      });
    }
    if(images.length>1) images.forEach((item,i)=>{
      const btn=document.createElement("button");
      btn.type="button"; btn.className="product-thumb";
      btn.setAttribute("aria-label","Xem ảnh "+(i+1));
      const picture=document.createElement("img");
      picture.src=catalogImageURL(item.image,root); picture.alt=item.alt||item.image_alt||"";
      btn.append(picture);
      btn.onclick=()=>select(i);
      thumbnails.append(btn);
    });
    host.replaceChildren(cover,...(images.length>1?[thumbnails]:[]));
    select(0);
  }

  function renderSpecs(p){
    const host=document.querySelector("[data-product-specs]"); if(!host)return;
    const specs=Array.isArray(p.specifications)?p.specifications.filter(x=>x&&(x.label||x.value)):[];
    const section=host.closest(".product-spec-section"), grid=host.closest(".product-detail-info-grid");
    if(!specs.length){section?.setAttribute("hidden","");grid?.classList.add("single-column");return;}
    section?.removeAttribute("hidden");grid?.classList.remove("single-column");
    host.innerHTML=specs.map(x=>`<div class="spec-row"><dt>${esc(x.label||"Thông tin")}</dt><dd>${esc(x.value||"")}</dd></div>`).join("");
  }

  function renderContact(p){
    const c=site.contact||{}; const host=document.querySelector("[data-product-contact]"); if(!host)return;
    const phone=c.phone||"", phoneDisplay=c.phone_display||phone, email=c.email||"", address=c.address||"", map=c.map_url||"#";
    host.innerHTML=`<h2>Liên hệ hỏi mẫu / báo giá</h2><p>${esc(p.contact_note||"Liên hệ Minh Hải để xác nhận mẫu, thông số kỹ thuật, khả năng cung cấp và báo giá sản phẩm.")}</p><div class="product-contact-actions"><a class="contact-action-card" href="tel:${esc(phone.replace(/\s+/g,''))}"><span>☎</span><div><small>Gọi điện</small><strong>${esc(phoneDisplay)}</strong></div></a><a class="contact-action-card" href="mailto:${esc(email)}"><span>✉</span><div><small>Email</small><strong>${esc(email)}</strong></div></a><a class="contact-action-card" href="${esc(map)}" target="_blank" rel="noopener"><span>⌖</span><div><small>Địa chỉ</small><strong>${esc(address)}</strong></div></a></div>`;
  }

  function renderRelated(p){
    const host=document.querySelector("[data-related-products]");if(!host)return;
    const tags = new Set(productCategoryKeys(p));
    const related=products.filter(x=>x!==p&&productCategoryKeys(x).some(key=>tags.has(key))).slice(0,4);
    if(!related.length){host.closest(".related-product-section")?.setAttribute("hidden","");return;}
    host.innerHTML=related.map(x=>`<a class="related-product-card" href="${esc(productHref(x))}"><strong>${esc(x.name)}</strong><span>${esc(x.brand||"Minh Hải")}</span></a>`).join("");
  }

  let displayed;
  function render(p){
    displayed=p;
    document.body.dataset.pageKey = "product:" + catalogId("products",p);
    const categoryKeys = productCategoryKeys(p);
    const m=catMeta(categoryKeys[0]); setMeta(p);
    document.querySelector("[data-product-category]").textContent=categoryKeys.map(key=>catMeta(key).name).join(" · ")||"Bảo hộ lao động";
    document.querySelectorAll("[data-product-name]").forEach(el=>{el.textContent=p.name||"Sản phẩm bảo hộ";});
    document.querySelector("[data-product-brand]").textContent=p.brand?`Thương hiệu: ${profileLabel(p,site.brands)}`:"Thương hiệu: Đang cập nhật";
    document.querySelector("[data-product-summary]").textContent=p.description||"Liên hệ Minh Hải để được tư vấn thông tin sản phẩm.";
    document.querySelector("[data-product-details]").textContent=p.details||p.description||"Thông tin chi tiết đang được cập nhật. Vui lòng liên hệ Minh Hải để được tư vấn.";
    const catLink=document.querySelector("[data-category-link]"); if(catLink){catLink.textContent=m.name||"Danh mục";catLink.href=m.path?joinRoot(m.path):`${joinRoot("danh-muc/")}?category=${encodeURIComponent(categoryKeys[0]||"")}`;}
    renderGallery(p);renderSpecs(p);renderContact(p);renderRelated(p);
    document.dispatchEvent(new Event("mh-page-ready"));
  }

  function renderNotFound(){const main=document.querySelector("[data-product-page]");if(main)main.innerHTML='<div class="container product-not-found"><h1>Không tìm thấy sản phẩm</h1><p>Sản phẩm có thể đã được đổi tên hoặc chưa được công bố.</p><a class="btn btn-primary" href="./">Xem danh sách sản phẩm</a></div>';}

  async function load(){
    const main = document.querySelector("[data-product-page]");
    if (!main) return;
    main.querySelector(":scope > [data-mh-status]")?.remove();
    main.setAttribute("aria-busy", "true");
    try{
      const [pr,cr,sr]=await Promise.all([window.MHData.fetch(joinRoot("data/products.json"),{cache:"no-store"}),window.MHData.fetch(joinRoot("data/categories.json"),{cache:"no-store"}),window.MHData.fetch(joinRoot("data/site.json"),{cache:"no-store"})]);
      if(!pr.ok||!cr.ok)throw new Error("fetch failed");const pd=await pr.json(),cd=await cr.json();products=Array.isArray(pd)?pd:(pd.products||[]);categories=Array.isArray(cd)?cd:(cd.categories||[]);if(sr.ok)site=await sr.json();
      const product=products.find(p=>productSlug(p)===wanted)||products.find(p=>productSlugAliases(p).includes(wanted)); if(!product){renderNotFound();return;} render(product);
    } catch (error) {
      console.warn(error);
      window.MHDesign.status(main, "error", "Không tải được thông tin sản phẩm.", load, true);
    } finally {
      main.removeAttribute("aria-busy");
    }
  }
  document.addEventListener("mh-site-data",event=>{
    site=event.detail||{};
    if(displayed) renderContact(displayed);
  });
  load();
})();
