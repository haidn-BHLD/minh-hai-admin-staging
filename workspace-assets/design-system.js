(() => {
  "use strict";

  const fields = Object.freeze({
    bg: { label: "Nền trang", type: "color" },
    surface: { label: "Nền khối", type: "color" },
    text: { label: "Chữ chính", type: "color" },
    muted: { label: "Chữ phụ", type: "color" },
    line: { label: "Viền", type: "color" },
    accent: { label: "Điểm nhấn", type: "color" },
    action: { label: "Nền nút chính", type: "color" },
    "action-text": { label: "Chữ nút chính", type: "color" },
    radius: { label: "Bo góc", type: "number", min: 0, max: 40, step: 1, unit: "px" },
    gap: { label: "Khoảng cách trong lưới", type: "number", min: 8, max: 48, step: 1, unit: "px" },
    "type-scale": { label: "Tỷ lệ cỡ chữ", type: "number", min: 0.85, max: 1.25, step: 0.01, unit: "" },
    motion: { label: "Thời lượng chuyển động", type: "number", min: 0, max: 400, step: 10, unit: "ms" },
  });

  const metrics = { radius: 6, gap: 18, "type-scale": 1, motion: 180 };
  const defaults = {
    light: { bg: "#f0f3f7", surface: "#ffffff", text: "#19375f", muted: "#4c6078", line: "#cfd7e3", accent: "#234f86", action: "#204b82", "action-text": "#ffffff", ...metrics },
    dark: { bg: "#192b42", surface: "#203651", text: "#f3f7fd", muted: "#c7d3e2", line: "#486079", accent: "#bad8ff", action: "#bad8ff", "action-text": "#19375f", ...metrics },
  };
  const templateNames = new Set(["category", "product", "catalog", "page"]);

  function template(pageKey) {
    const [first] = String(pageKey || "").replace(/^template:/, "").split(":");
    const name = first === "brand" ? "catalog" : first;
    return templateNames.has(name) ? "template:" + name : "";
  }

  function assignedTemplate(pageKey,layout) {
    if(pageKey?.startsWith("template:custom-"))return pageKey;
    const id=pageKey?.startsWith("page:")&&layout?.pageSettings?.[pageKey.slice(5)]?.template;
    return id&&Object.hasOwn(layout?.templateNames||{},id)?"template:"+id:"";
  }

  function scopeKey(scope, pageKey, componentId,layout) {
    if (scope === "global") return "global";
    if (scope === "template") return assignedTemplate(pageKey,layout)||template(pageKey);
    if (scope === "page") return pageKey || "";
    if (scope === "component" && pageKey && componentId) return "component:" + pageKey + "/" + componentId;
    return "";
  }

  function valueOf(field, value) {
    if (field.type === "color") return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
    return typeof value === "number" && Number.isFinite(value) && value >= field.min && value <= field.max ? value : undefined;
  }

  function resolve(design, pageKey, componentId, theme = "light", device = "base", options = {}) {
    theme = theme === "dark" ? "dark" : "light";
    const mode = ["mobile", "tablet"].includes(device) ? ["base", device] : ["base"];
    const baseTemplate = template(pageKey);
    const custom=assignedTemplate(pageKey,options.layout);
    const scopes = new Set(["global", baseTemplate, custom, pageKey]);
    if (componentId) {
      if (baseTemplate) scopes.add(scopeKey("component", baseTemplate.slice(9), componentId));
      if(custom)scopes.add(scopeKey("component",custom,componentId));
      scopes.add(scopeKey("component", pageKey, componentId));
    }
    const result = Object.fromEntries(Object.entries(defaults[theme]).map(([key, value]) => [key, { value, source: "default", device: "base" }]));
    for (const scope of scopes) {
      if (!scope || !Object.hasOwn(design?.scopes || {}, scope)) continue;
      const profile = design.scopes[scope]?.[theme];
      for (const size of mode) {
        const settings = profile?.[size];
        if (!settings || typeof settings !== "object") continue;
        for (const [key, field] of Object.entries(fields)) {
          if (options.excludeScope === scope && (!options.excludeKey || options.excludeKey === key)) continue;
          const value = valueOf(field, settings[key]);
          if (value !== undefined) result[key] = { value, source: scope, device: size };
        }
      }
    }
    return result;
  }

  const applied = new Set();
  const mobile = matchMedia("(max-width: 680px)");
  const tablet = matchMedia("(max-width: 1024px)");
  let currentDesign, currentPage, currentLayout;

  function apply(design, pageKey,layout) {
    currentLayout=layout;
    currentDesign = design;
    currentPage = pageKey;
    const theme = document.documentElement.dataset.theme;
    const device = mobile.matches ? "mobile" : tablet.matches ? "tablet" : "base";
    const body = document.body;
    for (const element of applied) {
      for (const key of Object.keys(fields)) element.style.removeProperty("--mh-ds-" + key);
      delete element.dataset.mhDesignOverride;
    }
    applied.clear();
    if (!design?.scopes || !body) return;

    function applyValues(element, values, matchesScope) {
      const keys = [];
      for (const [key, entry] of Object.entries(values)) {
        if (!matchesScope(entry.source)) continue;
        element.style.setProperty("--mh-ds-" + key, entry.value + (fields[key].unit || ""));
        keys.push(key);
      }
      if (keys.length) {
        element.dataset.mhDesignOverride = keys.join(" ");
        applied.add(element);
      }
    }

    applyValues(body, resolve(design, pageKey, "", theme, device,{layout}), source => source !== "default");
    if (!Object.keys(design.scopes).some(scope => scope.startsWith("component:"))) return;
    document.querySelectorAll("[data-mh-component]").forEach(node => {
      applyValues(node, resolve(design, pageKey, node.dataset.mhComponent, theme, device,{layout}), source => source.startsWith("component:"));
    });
  }

  function refresh() {
    if (currentPage) apply(currentDesign, currentPage,currentLayout);
  }
  mobile.addEventListener("change", refresh);
  tablet.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  function status(host, state, message, retry, preserve = false) {
    if (!host) return;
    host.querySelector(":scope > [data-mh-status]")?.remove();
    host.toggleAttribute("aria-busy", state === "loading");
    if (!state) return;
    const node = document.createElement("div");
    node.dataset.mhStatus = state;
    node.setAttribute("role", state === "error" ? "alert" : "status");
    const text = document.createElement("p");
    text.textContent = message;
    node.append(text);
    if (retry) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-ghost";
      button.textContent = "Thử lại";
      button.addEventListener("click", retry);
      node.append(button);
    }
    if (preserve) host.prepend(node);
    else host.replaceChildren(node);
    return node;
  }

  function applyImageFrame(frame,host,image) {
    const config=frame||{};
    const ratio=["1:1","4:3","3:2","16:9"].includes(config.ratio)?config.ratio.replace(":"," / "):"";
    const fit=["cover","contain"].includes(config.fit)?config.fit:"";
    const point=value=>Number.isInteger(value)&&value>=0&&value<=100?value:50;
    const position=config.x!==undefined||config.y!==undefined?point(config.x)+"% "+point(config.y)+"%":"";
    if(host)host.style.aspectRatio=ratio;
    if(image){image.style.objectFit=fit;image.style.objectPosition=position;}
  }

  function applyCardFrames(grid,products) {
    Array.from(grid.querySelectorAll(".product-image")).forEach((host,index)=>{
      applyImageFrame(products[index]?.image_frame,host,host.querySelector("img"));
    });
  }

  function productCard({ href, img, name, alt, brand, description, category, visual, glyph }) {
    const escape = value => String(value ?? "").replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
    const media = img ? `<img src="${escape(img)}" alt="${escape(alt)}" loading="lazy">`
      : `<div class="product-visual ${escape(visual)}"><span>${escape(glyph)}</span></div>`;
    return `<a class="product-card" href="${escape(href)}" aria-label="Xem chi tiết ${escape(name)}">
      <div class="product-image">${media}</div>
      <div class="product-body"><span class="tag">${escape(category.toUpperCase())}</span>
        <h3>${escape(name)}</h3><div class="product-brand">Thương hiệu: ${escape(brand)}</div>
        <p>${escape(description)}</p><span class="text-link">Xem chi tiết sản phẩm →</span>
      </div>
    </a>`;
  }

  window.MHDesign = Object.freeze({ fields, resolve, scopeKey, apply, status, productCard, applyImageFrame, applyCardFrames });
})();
