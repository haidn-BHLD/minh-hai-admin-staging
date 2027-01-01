"use strict";

window.MHHomeShowcase = (() => {
  const section = document.querySelector("#danh-muc-noi-bat");
  const image = document.querySelector("[data-hero-image]");
  const points = document.querySelector(".gear-points");
  let groups = [], photos = new Map(), options = {}, markers = [], selected = "";
  let imageURL;
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  // Coordinates belong to the uncropped image. Match object-fit: cover, including the mobile crop.
  function placePoints() {
    if (!image.naturalWidth || !image.clientWidth) return;
    const w = image.clientWidth, h = image.clientHeight;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    const [px, py] = getComputedStyle(image).objectPosition.split(" ").map(parseFloat);
    const occupied = [];
    for (const link of points.children) {
      const x = (width * link.dataset.x + (w - width) * px) / 100;
      const y = (height * link.dataset.y + (h - height) * py) / 100;
      link.hidden = x < 22 || y < 22 || x > w - 22 || y > h - 22 ||
        occupied.some(([a,b]) => Math.abs(a-x) < 44 && Math.abs(b-y) < 44);
      if (link.hidden) continue;
      occupied.push([x,y]);
      link.style.left = x + "px";
      link.style.top = y + "px";
      link.classList.toggle("label-left", x > w - 210);
      link.toggleAttribute("data-hint", y > h * .6 && (w <= 760 ? x > 150 : x < w - 225));
    }
  }

  function renderPoints() {
    points.replaceChildren();
    for (const point of markers) {
      const group = groups.find(item => item.key === point?.key);
      if (!group || ![point.x, point.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) continue;
      const link = element("a", "gear-point");
      link.href = group.href;
      link.setAttribute("aria-label", group.name);
      link.hidden = true;
      link.dataset.x = point.x;
      link.dataset.y = point.y;
      link.append(element("span", "", group.name));
      points.append(link);
    }
    placePoints();
  }
  image.addEventListener("load", placePoints);
  new ResizeObserver(placePoints).observe(image);

  function renderCatalog() {
    if (!groups.length || !imageURL) return;
    const explorer = element("div", "concept-catalog");
    const list = element("div", "concept-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-labelledby", "home-categories-title");
    const panel = element("article", "concept-panel");
    panel.setAttribute("aria-live", "polite");
    const illustrations = Array.isArray(options.illustrations) ? options.illustrations : [];
    const buttons = groups.map((group,index) => {
      const button = element("button", "concept-filter", group.name);
      button.type = "button";
      button.addEventListener("click", () => show(index));
      button.addEventListener("keydown", event => {
        const step = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1}[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (index + step + groups.length) % groups.length;
        buttons[next].focus();
        show(next);
      });
      list.append(button);
      return button;
    });

    const controls = element("div", "concept-controls");
    for (const [step, label] of [[-1,"Danh mục trước"], [1,"Danh mục sau"]]) {
      const button = element("button");
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.addEventListener("click", () => {
        const index = groups.findIndex(group => group.key === selected);
        show((index + step + groups.length) % groups.length);
      });
      controls.append(button);
    }

    function show(index) {
      const group = groups[index];
      if (selected === group.key && panel.childElementCount) return;
      selected = group.key;
      buttons.forEach((button,i) => button.setAttribute("aria-pressed", String(index === i)));
      const current = buttons[index];
      if (list.scrollWidth > list.clientWidth) {
        list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
      }
      const artwork = illustrations.find(item => item?.key === selected);
      const photo = photos.get(selected);
      const cover = imageURL(group.image, "");
      const src = cover || imageURL(artwork?.image, "") || photo?.src;
      const link = element("a", "concept-panel-visual");
      link.href = group.href;
      link.setAttribute("aria-label", group.name);
      if (src) {
        const img = element("img");
        img.alt = cover ? group.image_alt || group.name : artwork?.alt || photo?.alt || group.name;
        img.loading = "lazy";
        img.onerror = () => { link.textContent = group.name; };
        img.src = src;
        link.append(img);
        if (!cover && src !== photo?.src) link.append(element("small", "", options.illustration_label || "Ảnh minh họa"));
      } else link.textContent = group.name;
      const copy = element("div", "concept-panel-copy");
      const action = element("a", "catalog-action", options.view_label || "Xem danh mục");
      action.href = group.href;
      copy.append(element("h3", "", group.name), element("p", "", group.description), action);
      panel.replaceChildren(link, copy);
    }

    const stage = element("div", "catalog-stage");
    stage.append(panel);
    if (groups.length > 1) stage.append(controls);
    explorer.append(list, stage);
    section.querySelector(".concept-catalog")?.remove();
    section.querySelector(".container").append(explorer);
    section.classList.add("has-showcase");
    show(Math.max(0, groups.findIndex(group => group.key === selected)));
  }

  async function load(categories, categoryHref) {
    if (!section) return;
    groups = categories.filter(item => item.placements?.home !== false).map(item => ({...item, href:categoryHref(item)}));
    renderPoints();
    if (!groups.length) {
      section.querySelector(".concept-catalog")?.remove();
      section.classList.remove("has-showcase");
      return;
    }
    try {
      const model = await import("./catalog-model.mjs");
      imageURL = model.catalogImageURL;
      const response = await window.MHData.fetch("data/products.json");
      if (response.ok) {
        const data = await response.json();
        for (const item of Array.isArray(data) ? data : data.products || []) {
          const src = imageURL(item.image, "");
          if (!src) continue;
          for (const key of model.productCategoryKeys(item)) {
            if (!photos.has(key)) photos.set(key, {src, alt:item.image_alt || item.name});
          }
        }
      }
    } catch { /* Keep the static links if the catalog module is unavailable. */ }
    renderCatalog();
  }
  function configure(settings, hotspots) {
    options = settings;
    markers = Array.isArray(hotspots) ? hotspots : [];
    renderPoints();
    renderCatalog();
  }
  return { load, configure };
})();
