(() => {
  const root = document.body?.dataset.root || "";
  const menu = document.querySelector("[data-site-menu]");
  const toggle = document.querySelector("[data-menu-toggle]");
  const productsToggle = document.querySelector("[data-products-menu-toggle]");
  const categoriesHost = document.querySelector("[data-menu-categories]");
  let siteData = null;
  let contactMapURL = "";
  let previewReceived = false;
  // Content pages reuse the approved homepage shell and component renderer.
  const pageId = document.querySelector("main#top") && (document.body.dataset.contentPage || new URLSearchParams(location.search).get("trang"));
  if (pageId) {
    document.body.dataset.pageKey = "page:" + pageId;
    const title = document.createElement("h1");
    title.className = "container mh-page-title";
    document.querySelector("main").replaceChildren(title);
    document.querySelectorAll('a[href^="#"]').forEach(a => a.href = "./" + a.getAttribute("href"));
    if (!document.body.hasAttribute("data-published")) document.querySelector('script[type="application/ld+json"]')?.remove();
    const robots = document.querySelector('meta[name="robots"]') || document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex,follow";
    document.head.append(robots);
  }

  const esc = (value="") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const joinRoot = (path="") => `${root}${String(path).replace(/^\.\//,"")}`;
  const categoryHref = window.MHData.categoryURL;


  function setMenu(open) {
    if (!menu || !toggle) return;
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }

  toggle?.addEventListener("click", () => setMenu(menu?.hidden ?? true));
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !menu || menu.hidden) return;
    setMenu(false);
    toggle?.focus();
  });
  document.addEventListener("click", e => {
    if (!menu || !toggle || menu.hidden) return;
    if (!menu.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
  });
  menu?.addEventListener("click", event => { if (event.target.closest("a")) setMenu(false); });

  productsToggle?.addEventListener("click", () => {
    const expanded = productsToggle.getAttribute("aria-expanded") === "true";
    productsToggle.setAttribute("aria-expanded", String(!expanded));
    categoriesHost?.classList.toggle("is-collapsed", expanded);
  });

  async function loadMenuCategories() {
    const home = document.querySelector("[data-home-categories]");
    if (!categoriesHost && !home) return;
    try {
      const res = await window.MHData.fetch(joinRoot("data/categories.json"), {cache:"no-store"});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const categories = Array.isArray(data) ? data : (data.categories || []);
      if (!pageId) window.MHHomeShowcase?.load(categories, categoryHref);
      if (home) home.innerHTML = categories.filter(c => c.placements?.home !== false).map(c => `<a href="${esc(categoryHref(c))}"><strong>${esc(c.name)}</strong><span class="category-arrow" aria-hidden="true">↗</span><small>${esc(c.description)}</small></a>`).join("");
      if (!categoriesHost) return;
      categoriesHost.innerHTML = `<a href="${joinRoot("san-pham/")}">Tất cả sản phẩm</a>` + categories.filter(c => c.placements?.menu !== false).map(c => `<a href="${esc(categoryHref(c))}">${esc(c.name || c.filter || c.key)}</a>`).join("");
      categoriesHost.querySelectorAll("a").forEach(a => a.addEventListener("click", () => setMenu(false)));
    } catch (err) {
      if (!categoriesHost) return;
      categoriesHost.innerHTML = `<a href="${joinRoot("san-pham/")}">Xem sản phẩm</a>`;
    }
  }

  const defaults = new WeakMap();
  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(el => {
      if (!defaults.has(el)) defaults.set(el, el.textContent);
      const text = value ?? defaults.get(el);
      if (el.textContent !== text) el.textContent = text;
    });
  }

  function contentURL(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    value = value.trim();
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//")) return "";
    if (value.includes("\\")) return "";
    return value.startsWith("/") && !document.body.hasAttribute("data-published") ? value : joinRoot(value.replace(/^\//, ""));
  }

  function setImage(selector, path) {
    const el = document.querySelector(selector);
    if (!el) return "";
    const url = window.MHData.draftImage(path) || contentURL(path);
    if (!url || /^(mailto:|tel:)/i.test(url)) {
      el.removeAttribute("src");
      el.hidden = true;
      return "";
    }
    el.onerror = () => { el.hidden = true; el.closest(".showcase-hero-photo")?.setAttribute("hidden", ""); el.closest(".hero-grid")?.classList.remove("has-media"); };
    el.hidden = false;
    if (el.getAttribute("src") !== url) el.src = url;
    return url;
  }

  function linkMarkup(items, css = "") {
    return items.flatMap((item,index) => item && item.visible !== false && item.label && contentURL(item.url)
      ? [`<a class="${css}" data-entry-index="${index}" href="${esc(contentURL(item.url))}">${esc(item.label)}</a>`] : []).join("");
  }

  // Keep the original category submenu and its listeners when undoing a menu edit.
  const quickNav = document.querySelector(".home-main-nav");
  const defaultMenu = menu ? [...menu.childNodes] : [];
  const defaultQuickNav = quickNav ? [...quickNav.childNodes] : [];
  let customMenu = false;
  function applyHeader(header) {
    const brand = document.querySelector(".site-header .brand");
    if (brand) {
      setText(".site-header .brand strong", header.brand_name);
      setText(".site-header .brand small", header.description);
      const mark = brand.querySelector(".brand-mark");
      if (mark) {
        const logo = contentURL(header.logo);
        if (logo) mark.innerHTML = `<img src="${esc(logo)}" alt="">`;
        else mark.innerHTML = `<img src="${esc(joinRoot("assets/brand/minh-hai.png"))}" alt="">`;
      }
    }
    if (Array.isArray(header.menu)) {
      if (menu) {
        const submenu = productsToggle?.closest(".site-menu-products");
        menu.innerHTML = linkMarkup(header.menu, "site-menu-link");
        if (submenu) menu.append(submenu);
      }
      if (quickNav) quickNav.innerHTML = linkMarkup(header.menu);
      customMenu = true;
    } else if (customMenu) {
      menu?.replaceChildren(...defaultMenu);
      quickNav?.replaceChildren(...defaultQuickNav);
      customMenu = false;
    }
  }

  function sizeProperty(el, key, value, min, max) {
    if (!el) return;
    const n = Number(value);
    if (n >= min && n <= max) el.style.setProperty(key, `${n}px`);
    else el.style.removeProperty(key);
  }

  function ratioProperty(el, key, value) {
    if (!el) return;
    const ratio = String(value || "").replace(":", "/");
    if (/^[1-9]\d?\s*\/\s*[1-9]\d?$/.test(ratio)) el.style.setProperty(key, ratio);
    else el.style.removeProperty(key);
  }

  function applyContactMap(contact) {
    const wrap = document.querySelector("[data-contact-map]");
    const map = contact.map || {};
    const latitude = Number(map.latitude), longitude = Number(map.longitude);
    const coordinates = map.latitude !== "" && map.longitude !== "" && map.latitude != null && map.longitude != null &&
      Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? `${latitude},${longitude}` : "";
    const locationQuery = coordinates || contact.address || "";
    const search = new URLSearchParams({ api:"1", query:locationQuery });
    if (map.place_id) search.set("query_place_id", map.place_id);
    let open = "";
    try {
      const url = new URL(contact.map_url);
      if (url.protocol === "https:" && ["www.google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl"].includes(url.hostname)) open = url.href;
    } catch {}
    open = open || (locationQuery ? `https://www.google.com/maps/search/?${search}` : "");
    contactMapURL = open;
    document.querySelectorAll("[data-map-link]").forEach(el => {
      if (open) el.href = open;
      else el.removeAttribute("href");
    });
    if (!wrap) return;
    let embed = "";
    try {
      const url = new URL(map.embed_url);
      if (url.protocol === "https:" && ["www.google.com", "maps.google.com"].includes(url.hostname) &&
          url.pathname === "/maps/embed" && url.searchParams.has("pb")) embed = url.href;
    } catch {}
    wrap.hidden = map.visible === false || (!embed && !open);
    wrap.parentElement.dataset.mapPosition = map.position === "left" ? "left" : ["bottom","below"].includes(map.position) ? "below" : "right";
    const frame = wrap.querySelector("iframe");
    frame.hidden = !embed || wrap.hidden;
    if (!frame.hidden && frame.getAttribute("src") !== embed) frame.src = embed;
    if (frame.hidden) frame.removeAttribute("src");
    for (const [key,value,min,max] of [
      ["--map-width",map.max_width,240,1600], ["--map-desktop",map.desktop_height,200,800],
      ["--map-tablet",map.tablet_height,180,700], ["--map-mobile",map.mobile_height,160,650],
      ["--map-radius",map.radius,0,64],
    ]) sizeProperty(wrap,key,value,min,max);
    ratioProperty(wrap,"--map-ratio",map.aspect_ratio);
    if (wrap.style.getPropertyValue("--map-ratio")) {
      for (const key of ["--map-desktop","--map-tablet","--map-mobile"]) {
        if (!wrap.style.getPropertyValue(key)) wrap.style.setProperty(key,"auto");
      }
    }
  }

  function applyFooter(footer,contact) {
    const host = document.querySelector(".site-footer");
    if (!host) return;
    host.hidden = footer.visible === false;
    setImage("[data-footer-logo]",footer.logo);
    setText("[data-footer-brand]",footer.brand_name || contact.brand_name);
    setText("[data-footer-description]",footer.description);
    const legal = document.querySelector("[data-footer-legal]");
    const legalText = footer.legal_text || [contact.legal_name, contact.business_id].filter(Boolean).join(" · ");
    if (legal) { legal.textContent = legalText; legal.hidden = !legalText; }
    const quick = document.querySelector("[data-footer-links]");
    if (quick && Array.isArray(footer.links)) quick.innerHTML = linkMarkup(footer.links);
    const contactLinks = document.querySelector("[data-footer-contact]");
    if (contactLinks) contactLinks.innerHTML = footer.show_contact === false ? "" : linkMarkup([
      {label:contact.phone_display || contact.phone,url:contact.phone && `tel:${contact.phone.replace(/\s+/g,"")}`},
      {label:contact.email,url:contact.email && `mailto:${contact.email}`},
    ]);
    const socials = document.querySelector("[data-footer-social]");
    if (socials) socials.innerHTML = footer.show_social === false ? "" : linkMarkup([
      {label:"Zalo",url:contact.zalo},{label:"Facebook",url:contact.facebook},{label:"Website",url:contact.website},
    ]);
    setText("[data-footer-copyright]",footer.copyright);
  }

  function applySiteData(data) {
    window.MHStudio?.clearRegions();
    siteData = data || {};
    const hero = siteData.hero || {};
    const about = siteData.about || {};
    const contact = siteData.contact || {};
    const header = siteData.header || {};
    applyHeader(header);
    applyContactMap(contact);
    applyFooter(siteData.footer || {},contact);
    if (!pageId && document.querySelector("[data-home-hero]")) {
      const seo = siteData.seo || {};
      if (seo.title) document.title = seo.title;
      for (const [selector,value] of [
        ['meta[name="description"]',seo.description],
        ['meta[property="og:title"]',seo.title],
        ['meta[property="og:description"]',seo.description],
        ['meta[property="og:image"]',contentURL(seo.image)],
      ]) if (value) document.querySelector(selector)?.setAttribute("content",value);
    }
    const heroSection = document.querySelector("[data-home-hero]");
    if (heroSection) {
      heroSection.hidden = hero.visible === false;
      const grid = heroSection.querySelector(".hero-grid");
      const subtitle = heroSection.querySelector("[data-hero-subtitle]");
      subtitle.textContent = hero.subtitle || "";
      subtitle.hidden = !hero.subtitle;
      grid.dataset.alignment = hero.alignment || "left";
      grid.dataset.imagePosition = hero.image_position || "right";
      sizeProperty(grid,"--hero-height",hero.height,180,720);
      const heroImage = heroSection.querySelector("[data-hero-image]");
      grid.classList.toggle("has-media",Boolean(setImage("[data-hero-image]",hero.show_image === false ? "" : hero.image)));
      ratioProperty(grid,"--media-ratio",hero.image_ratio);
      heroImage.alt = hero.image_alt || "";
      const caption = heroSection.querySelector("[data-hero-image-caption]");
      if (caption) {
        caption.textContent = hero.image_caption || "";
        caption.hidden = !hero.image_caption;
      }
      heroSection.querySelector(".showcase-hero-photo")?.toggleAttribute("hidden", heroImage.hidden);
      const routes = heroSection.querySelector("[data-hero-capabilities]");
      if (routes) {
        const entries = Array.isArray(hero.capabilities) ? hero.capabilities : [];
        routes.innerHTML = entries.map((item,index) => item?.visible !== false && item?.label && contentURL(item.url) ?
          `<a class="concept-route" data-entry-index="${index}" href="${esc(contentURL(item.url))}">
            ${contentURL(item.image) ? `<span class="route-photo"><img src="${esc(contentURL(item.image))}" alt="${esc(item.image_alt || "")}" loading="lazy"></span>` : ""}
            <span class="route-text"><strong>${esc(item.label)}</strong><span>${esc(item.description || "")}</span></span>
            <span class="route-arrow" aria-hidden="true"></span></a>` : "").join("");
        routes.hidden = !routes.childElementCount;
        routes.querySelectorAll("img").forEach(img => { img.onerror = () => img.parentElement.remove(); });
      }
      const showcase = siteData.showcase || {};
      setText("#home-categories-title", showcase.title);
      setText("[data-showcase-all]", showcase.all_label);
      window.MHHomeShowcase?.configure(showcase, hero.hotspots);
      const background = contentURL(hero.background_image);
      grid.style.backgroundImage = background ? `linear-gradient(#192d42e8,#192d42e8), url("${encodeURI(background).replace(/"/g,"%22")}")` : "";
      heroSection.querySelector(".hero-actions").hidden = hero.show_actions === false;
      const secondary = heroSection.querySelector("[data-hero-secondary]");
      secondary.textContent = hero.secondary_cta_label || "Yêu cầu báo giá";
      secondary.href = contentURL(hero.secondary_cta_url) || "#lien-he";
    }
    const aboutBlock = document.querySelector("[data-home-about]");
    if (aboutBlock) {
      aboutBlock.hidden = about.visible === false;
      setImage("[data-about-image]",about.image);
      aboutBlock.querySelector("[data-about-image]").alt = about.image_alt || "";
      setText("[data-about-cta]",about.cta_label);
      const aboutCTA = aboutBlock.querySelector("[data-about-cta]");
      aboutCTA.href = contentURL(about.cta_url) || joinRoot("san-pham/");
    }
    const extra = document.querySelector("[data-contact-extra]");
    if (extra) {
      extra.innerHTML = [
        ["Số điện thoại phụ",contact.secondary_phone],
        ["Giờ làm việc",contact.hours],
        ["Tên pháp lý",contact.legal_name],
        ["Mã số doanh nghiệp",contact.business_id],
      ].filter(([,value]) => value).map(([label,value]) =>
        `<div class="contact-row-modern"><span class="contact-icon" aria-hidden="true">·</span><div><small>${esc(label)}</small><strong>${esc(value)}</strong></div></div>`).join("");
    }

    setText("[data-hero-eyebrow]", hero.eyebrow);
    setText("[data-hero-title]", hero.title);
    setText("[data-hero-description]", hero.description);
    const primary = document.querySelector("[data-hero-primary]");
    setText("[data-hero-primary]", hero.primary_cta_label);
    if (primary) primary.href = contentURL(hero.primary_cta_url) || joinRoot("san-pham/");

    setText("[data-about-eyebrow]", about.eyebrow);
    setText("[data-about-title]", about.title);
    setText("[data-about-description]", about.description);

    setText("[data-contact-title]", contact.title);
    setText("[data-contact-description]", contact.description);
    setText("[data-phone-display]", contact.phone_display || contact.phone);
    setText("[data-email]", contact.email);
    setText("[data-address]", contact.address);

    document.querySelectorAll("[data-phone-link]").forEach(el => {
      if (contact.phone) el.setAttribute("href", `tel:${contact.phone.replace(/\s+/g,"")}`);
      if (el.classList.contains("nav-cta")) {
        const prefix = document.body.classList.contains("home-showcase") ? "" : "Gọi ";
        el.textContent = header.phone_label || prefix + (contact.phone_display || contact.phone || "");
      }
    });
    document.querySelectorAll("[data-email-link]").forEach(el => { if (contact.email) el.setAttribute("href", `mailto:${contact.email}`); });

    renderCompanyHighlights(about.highlights || []);
    renderCompanyGallery(about.images || [],siteData.gallery || {});
    renderFloatingContact(contact);
    renderLayout();
    window.MHCurrentSite = siteData;
    document.dispatchEvent(new CustomEvent("mh-site-data", { detail:siteData }));
  }

  // A page type supplies common blocks. Its record can also have independent
  // blocks or instances of the same shared sources with local overrides.
  function renderLayout() {
    if (!siteData) return;
    window.MHStudio?.clearRegions();
    const main = document.querySelector("main");
    const key = document.body.dataset.pageKey || (main?.id === "top" ? "home"
      : document.querySelector("#category-product-grid") ? "category:" + (document.body.dataset.category || new URLSearchParams(location.search).get("category") || "")
      : document.querySelector("#product-grid") ? "catalog"
      : document.querySelector("[data-brand-grid]") ? "brands" : "");
    if (!key) return;
    if (pageId) {
      const label = siteData.layout?.pageNames?.[pageId];
      const settings = siteData.layout?.pageSettings?.[pageId];
      const editing = !document.body.hasAttribute("data-published") && window.parent !== window;
      const visible = typeof label === "string" && (settings?.visible !== false || editing);
      const name = visible ? label : "Không tìm thấy trang";
      main.querySelector(".mh-page-title").textContent = name;
      document.title = (visible && settings?.seo?.title) || name + " | " + (siteData.header?.brand_name || "Minh Hải TN");
      if (!visible) {
        main.replaceChildren(main.querySelector(".mh-page-title"));
        window.MHDesign?.apply(siteData.layout?.design,"page");
        return;
      }
    }
    const template = window.MHStudio?.templateKey(key);
    const requested = new URLSearchParams(location.search).get("mh-template");
    const isCustom = requested?.startsWith("template:") && Object.hasOwn(siteData.layout?.templateNames||{},requested.slice(9));
    const editingTemplate = !document.body.hasAttribute("data-published") && window.parent !== window
      && requested && (requested === template || isCustom);
    const renderKey=editingTemplate ? requested : key;
    window.MHStudio?.renderPage(main, siteData.layout, siteData, renderKey);
    window.MHDesign?.apply(siteData.layout?.design, renderKey);
  }

  function renderCompanyHighlights(items) {
    const host = document.querySelector("[data-company-highlights]");
    if (!host) return;
    const list = (Array.isArray(items) ? items : []).filter(x => x && (x.title || x.description));
    if (!list.length && !Array.isArray(siteData?.about?.highlights)) return;
    host.innerHTML = list.map(item => `<div class="company-fact" data-entry-index="${items.indexOf(item)}"><strong>${esc(item.title || "Thông tin")}</strong><span>${esc(item.description || "")}</span></div>`).join("");
  }

  function renderCompanyGallery(images, settings) {
    const section = document.querySelector("[data-company-gallery-section]");
    const host = document.querySelector("[data-company-gallery]");
    if (!section || !host) return;
    const valid = (Array.isArray(images) ? images : []).filter(x => x && contentURL(x.image));
    if (settings.visible === false || !valid.length) { section.hidden = true; host.innerHTML = ""; return; }
    host.dataset.layout = settings.layout || "grid";
    ratioProperty(host,"--media-ratio",settings.aspect_ratio);
    host.innerHTML = valid.map((item, i) => `
      <figure class="company-gallery-card" data-entry-index="${images.indexOf(item)}">
        <img src="${esc(contentURL(item.image))}" alt="${esc(item.alt || `Hình ảnh Minh Hải ${i+1}`)}" loading="lazy">
        ${item.caption ? `<figcaption>${esc(item.caption)}</figcaption>` : ""}
      </figure>`).join("");
    section.hidden = false;
    host.querySelectorAll("img").forEach(img => {
      const hideBrokenImage = () => {
        img.closest("figure")?.remove();
        if (!host.querySelector("figure")) section.hidden = true;
      };
      img.addEventListener("error",hideBrokenImage,{once:true});
      if (img.complete && !img.naturalWidth) hideBrokenImage();
    });
  }

  function renderFloatingContact(contact) {
    if (!document.body.classList.contains("show-contact-dock")) return;
    let dock = document.querySelector("[data-contact-dock]");
    if (!dock) {
      dock = document.createElement("aside");
      dock.className = "floating-contact-dock";
      dock.dataset.contactDock = "";
      dock.setAttribute("aria-label", "Liên hệ nhanh");
      document.body.appendChild(dock);
    }
    const phone = contact.phone || "";
    const email = contact.email || "";
    const mapUrl = contactMapURL || "https://www.google.com/maps/search/?api=1&query=Minh%20H%E1%BA%A3i%20Th%C3%A1i%20Nguy%C3%AAn";
    dock.innerHTML = `
      <a class="floating-contact-button phone" href="tel:${esc(phone.replace(/\s+/g,""))}" aria-label="Gọi điện" title="Gọi điện"><span>☎</span><small>Gọi</small></a>
      <a class="floating-contact-button email" href="mailto:${esc(email)}" aria-label="Gửi email" title="Gửi email"><span>✉</span><small>Email</small></a>
      <a class="floating-contact-button map" href="${esc(mapUrl)}" target="_blank" rel="noopener" aria-label="Xem địa chỉ" title="Xem địa chỉ"><span>⌖</span><small>Địa chỉ</small></a>`;
  }

  async function copyText(text, button) {
    if (!text) return;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove();
      } catch (_) {}
    }
    if (button) {
      const old = button.textContent;
      button.textContent = ok ? "Đã sao chép" : "Không sao chép được";
      setTimeout(() => { button.textContent = old; }, 1600);
    }
  }

  document.addEventListener("click", e => {
    const btn = e.target.closest("[data-copy-contact]");
    if (!btn) return;
    const contact = siteData?.contact || {};
    const value = btn.dataset.copyContact === "email" ? contact.email : (contact.phone_display || contact.phone);
    copyText(value, btn);
  });

  async function loadSiteData() {
    try {
      const res = await window.MHData.fetch(joinRoot("data/site.json"), {cache:"no-store"});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (previewReceived) return;
      const useTestPublish = ["localhost","127.0.0.1","[::1]"].includes(location.hostname) &&
        new URLSearchParams(location.search).get("mh-test-published") === "1";
      let published;
      if (useTestPublish) {
        try { published = JSON.parse(localStorage.getItem("minh-hai-admin-site-test-published-v1")); } catch {}
      }
      applySiteData(published?.data || data);
      if (useTestPublish) {
        const status = document.createElement("p");
        status.className = "local-publish-status";
        status.textContent = published?.data ? "Đang xem nội dung đã xuất bản thử trên trình duyệt này." : "Trình duyệt này chưa có nội dung xuất bản thử.";
        document.body.prepend(status);
      }
    } catch (e) {
      if (!previewReceived) applySiteData({contact:{}});
    }
  }

  document.addEventListener("click",event=>{
    const anchor=event.target.closest("a[href]");
    if(anchor&&!anchor.getAttribute("href").startsWith("#"))event.preventDefault();
  },true);
  document.addEventListener("mh-page-ready", renderLayout);
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
  if (!document.body.hasAttribute("data-published") && window.parent !== window && new URLSearchParams(location.search).get("mh-preview") === "1") {
    const sectionSelectors = {
      consultation: "[data-category-contact]", header: ".site-header", hero: "[data-home-hero]", gallery: "[data-company-gallery-section]",
      about: "[data-home-about]", map: "[data-contact-map]",
      contact: "#lien-he", footer: ".site-footer", showcase: "#danh-muc-noi-bat", layout: "[data-mh-component]",
    };
    const siteBase = new URL(root || "./", location.href);
    let editing = true;
    let themeBeforePreview;
    let activeSection, activeId;

    function highlight(section, scroll = false) {
      document.querySelector("[data-preview-selected]")?.removeAttribute("data-preview-selected");
      const selector = sectionSelectors[section];
      if (!editing || !selector) return;
      const element = section === "layout" && activeId
        ? document.querySelector('[data-mh-component="' + CSS.escape(activeId) + '"]')
        : document.querySelector(selector);
      if (!element || element.closest("[hidden]")) return;
      element.setAttribute("data-preview-selected", "");
      if (scroll) element.scrollIntoView({ block: "center", behavior:"instant" });
    }

    window.addEventListener("message", event => {
      if (event.origin !== location.origin || event.source !== window.parent) return;
      const message = event.data;
      if (message?.type === "mh-site-preview" && message.data && typeof message.data === "object") {
        previewReceived = true;
        const wasSelected = document.querySelector("[data-preview-selected]");
        applySiteData(message.data);
        highlight(activeSection, !wasSelected && Boolean(activeId));
      } else if (message?.type === "mh-design-theme") {
        const root = document.documentElement;
        if (message.theme === "light" || message.theme === "dark") {
          themeBeforePreview ??= root.dataset.theme;
          root.dataset.theme = message.theme;
        } else if (message.theme === "system" && themeBeforePreview !== undefined) {
          root.dataset.theme = themeBeforePreview;
          themeBeforePreview = undefined;
        }
      } else if (message?.type === "mh-site-editor-mode") {
        editing = message.editing === true;
        highlight(activeSection);
      } else if (message?.type === "mh-site-focus" && Object.hasOwn(sectionSelectors, message.section)) {
        activeSection = message.section;
        activeId = message.id;
        highlight(activeSection, true);
      }
    });

    document.addEventListener("click", event => {
      const link = event.target.closest("a[href]");
      if (editing) {
        if (link) event.preventDefault();
        const entry = event.target.closest("[data-entry-index]");
        const paths = [
          ["[data-hero-capabilities]","hero","hero.capabilities"],
          ["[data-company-highlights]","about","about.highlights"],
          ["[data-company-gallery]","gallery","about.images"],
          [".home-main-nav,[data-site-menu]","header","header.menu"],
          ["[data-footer-links]","footer","footer.links"]
        ];
        const match = entry && paths.find(([selector])=>entry.closest(selector));
        if (match) {
          activeId = undefined;
          activeSection = match[1];
          highlight(activeSection);
          window.parent.postMessage({type:"mh-site-section",section:activeSection,
            item:match[2]+"."+entry.dataset.entryIndex},location.origin);
          return;
        }
        const block = event.target.closest("[data-mh-component-type]");
        activeId = block?.dataset.mhComponent;
        const section = block ? "layout" : Object.keys(sectionSelectors).find(key => event.target.closest(sectionSelectors[key]));
        if (section) {
          activeSection = section;
          highlight(section);
          window.parent.postMessage({ type: "mh-site-section", section, id:activeId }, location.origin);
        }
        return;
      }
      if (!link) return;
      event.preventDefault();
      const next = new URL(link.href, location.href);
      if (next.origin !== siteBase.origin || !next.pathname.startsWith(siteBase.pathname) ||
          next.pathname.slice(siteBase.pathname.length).startsWith("admin/") || link.hasAttribute("download")) return;
      if(next.pathname!==location.pathname)return;
      next.searchParams.set("mh-preview", "1");
      location.assign(next.href);
    },true);
  }
  loadMenuCategories();
  loadSiteData();
})();
