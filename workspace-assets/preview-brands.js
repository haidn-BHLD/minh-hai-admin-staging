(() => {
  const root = document.body.dataset.root || "../";
  const host = document.querySelector("[data-brand-grid]");
  if (!host) return;
  async function load() {
    const preserve = Boolean(host.querySelector(".brand-card"));
    const { status } = window.MHDesign;
    status(host, "loading", "Đang tải thương hiệu…", null, preserve);
    try {
      const response = await window.MHData.fetch(root + "data/products.json", { cache:"no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      const products = Array.isArray(data) ? data : data.products || [];
      const names = [...new Set(products.map(p => (p.brand || "").trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b,"vi"));
      if (!names.length) {
        status(host, "empty", "Chưa có thương hiệu được khai báo.");
        return;
      }
      status(host);
      host.replaceChildren(...names.map(name => {
        const card = document.createElement("a");
        card.className = "brand-card";
        card.href = root + "san-pham/?brand=" + encodeURIComponent(name);
        const label = document.createElement("strong");
        label.textContent = name;
        const linkText = document.createElement("span");
        linkText.textContent = "Xem sản phẩm →";
        card.append(label, linkText);
        return card;
      }));
    } catch {
      status(host, "error", "Không thể tải danh sách thương hiệu.", load, preserve);
    }
  }
  load();
})();
