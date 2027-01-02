(async () => {
  const { brandProfile, catalogImageURL } = await import("./catalog-model.mjs");
  const root = document.body.dataset.root || "../";
  const host = document.querySelector("[data-brand-grid]");
  if (!host) return;
  let products = null, profiles = [];
  function render() {
    if (!products) return;
    const cards = new Map();
    for (const profile of profiles) {
      if (profile.visible !== false) cards.set(profile.id, profile);
    }
    for (const product of products) {
      if (brandProfile(product, profiles)) continue;
      const name = (product.brand || "").trim();
      if (name) cards.set(name, { name });
    }
    const { status } = window.MHDesign;
    if (!cards.size) {
      status(host, "empty", "Chưa có thương hiệu được khai báo.");
      return;
    }
    status(host);
    host.replaceChildren(...Array.from(cards.values(), profile => {
      const card = document.createElement("a");
      card.className = "brand-card";
      card.href = root + (document.body.hasAttribute("data-published") && profile.id
        ? "thuong-hieu/" + encodeURIComponent(profile.id) + "/"
        : "san-pham/?brand=" + encodeURIComponent(profile.id || profile.name));
      const logo = catalogImageURL(profile.logo,root);
      if (logo) {
        const image = document.createElement("img");
        image.src = logo;
        image.alt = profile.logo_alt || "";
        image.loading = "lazy";
        image.width = 80;
        card.append(image);
      }
      const name = document.createElement("strong");
      name.textContent = profile.name;
      card.append(name);
      if (profile.description) {
        const description = document.createElement("p");
        description.textContent = profile.description;
        card.append(description);
      }
      const linkText = document.createElement("span");
      linkText.textContent = "Xem sản phẩm →";
      card.append(linkText);
      return card;
    }));
  }
  document.addEventListener("mh-site-data", event => {
    profiles = event.detail?.brands || [];
    render();
  });
  async function load() {
    const { status } = window.MHDesign;
    status(host,"loading","Đang tải thương hiệu…");
    try {
      const [catalog,site] = await Promise.all(["products","site"].map(name => window.MHData.fetch(root+"data/"+name+".json")));
      if (!catalog.ok || !site.ok) throw new Error("Không đọc được catalog.");
      const [data,website] = await Promise.all([catalog.json(),site.json()]);
      products = Array.isArray(data) ? data : data.products || [];
      if (!profiles.length) profiles = website.brands || [];
      render();
    } catch {
      status(host,"error","Không thể tải danh sách thương hiệu.",load);
    }
  }
  load();
})();
