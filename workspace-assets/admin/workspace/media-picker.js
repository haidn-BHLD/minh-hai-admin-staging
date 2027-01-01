"use strict";

(() => {
  const root = new URL("https://haidn-bhld.github.io/minh-hai-admin-staging/");
  const searchable = value => value.normalize("NFD").toLowerCase().replace(/\p{M}/gu, "").replace(/đ/g, "d");
  function node(tag, text = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }
  function button(text, fn) {
    const element = node("button", text);
    element.type = "button";
    element.addEventListener("click", fn);
    return element;
  }

  function imageURL(path) {
    if (typeof path !== "string" || !path || /[\\\u0000-\u001f]/.test(path)) return;
    const pending = window.MHMediaDraft.imageURL(path);
    if (pending) return pending;
    try {
      const url = new URL(path.replace(/^\//,""), root);
      if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) ||
          !window.MHWorkspaceSnapshot?.media?.includes(path.replace(/^\//,""))) return;
      return url.href;
    } catch {
      return;
    }
  }

  function pickImage(currentPath, onPick) {
    const dialog = node("dialog");
    dialog.className = "mh-media";
    dialog.setAttribute("aria-label", "Chọn ảnh");
    const header = node("header");
    const close = () => dialog.close();
    const cancel = button("×", close);
    cancel.setAttribute("aria-label", "Đóng thư viện ảnh");
    header.append(node("h2", "Chọn ảnh"), cancel);
    const filter = node("input");
    filter.type = "search";
    filter.placeholder = "Tìm theo tên hoặc nội dung ảnh";
    filter.setAttribute("aria-label", "Tìm ảnh");
    filter.autofocus = true;
    const status = node("p");
    status.setAttribute("role", "status");
    const grid = node("div");
    grid.className = "mh-media-grid";
    const panel = node("div");
    panel.className = "mh-media-content";
    const upload = node("input");
    upload.type = "file";
    upload.accept = "image/png,image/jpeg,image/webp";
    upload.setAttribute("aria-label", "Thêm ảnh nháp");
    const uploadLabel = node("label", "Thêm ảnh nháp ");
    uploadLabel.append(upload);
    panel.append(filter, uploadLabel, status, grid);
    const footer = node("footer");
    const selection = node("span");
    const entries = new Map();
    let selected = imageURL(currentPath);
    const finish = path => {
      dialog.close();
      onPick(path);
    };
    const confirm = button("Dùng ảnh này", () => finish(entries.get(selected).path));
    confirm.className = "primary";
    footer.append(selection);
    if (currentPath) footer.append(button("Gỡ ảnh", () => finish("")));
    footer.append(button("Hủy", close), confirm);
    dialog.append(header, panel, footer);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();

    function register(path, title) {
      const url = imageURL(path);
      if (!url) return;
      const label = typeof title === "string" && title.trim() || path.split("/").pop().split("?")[0];
      if (entries.has(url)) {
        entries.get(url).keywords.add(searchable(label));
        return;
      }
      const image = node("img");
      image.alt = "";
      image.loading = url === selected ? "eager" : "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      const choice = button("", () => {
        selected = url;
        refresh();
      });
      const info = node("small");
      const record = { path, label, choice, image, keywords: new Set([searchable(label), searchable(path)]) };
      choice.append(image, node("span", label), info);
      image.addEventListener("load", () => {
        info.textContent = image.naturalWidth + " × " + image.naturalHeight;
        if (selected === url) refresh();
      });
      image.addEventListener("error", () => {
        info.textContent = "Không tải được ảnh";
        choice.disabled = true;
        if (selected === url) refresh();
      });
      entries.set(url, record);
      image.src = url;
      grid.append(choice);
    }

    function collect(data) {
      if (!data || typeof data !== "object") return;
      const title = data.image_alt || data.alt || data.name || data.title || data.label;
      for (const [key, value] of Object.entries(data)) {
        if (/^(?:src|image|logo|poster|background_image|og_image|share_image|thumbnail)$/.test(key)) register(value, title);
        else if (key === "images" && Array.isArray(value)) value.forEach(item => typeof item === "string" ? register(item, title) : collect(item));
        else if (value && typeof value === "object") collect(value);
      }
    }

    let notice = "Đang đọc dữ liệu…";
    function refresh() {
      const search = searchable(filter.value.trim());
      let total = 0;
      for (const [url, record] of entries) {
        record.choice.hidden = !Array.from(record.keywords).some(word => word.includes(search));
        record.choice.setAttribute("aria-pressed", String(url === selected));
        if (!record.choice.hidden) total++;
      }
      status.textContent = (total ? total + " ảnh" : "Không tìm thấy ảnh phù hợp.") + (notice ? " · " + notice : "");
      const active = entries.get(selected);
      confirm.disabled = !active?.image.naturalWidth || active.choice.disabled;
      selection.textContent = active?.label || "Chưa chọn ảnh";
    }
    filter.addEventListener("input", refresh);
    for (const path of window.MHWorkspaceSnapshot?.media||[]) register(path,path.split("/").at(-1));
    const base = window.MHWorkspaceSnapshot?.base;
    for (const image of window.MHMediaDraft.list(base)) register(image.path, "Ảnh nháp");
    upload.disabled = !base;
    upload.addEventListener("change", async () => {
      const file = upload.files[0];
      if (!file) return;
      upload.disabled = true;
      notice = "Đang kiểm tra ảnh…";
      refresh();
      try {
        const path = await window.MHMediaDraft.upload(file, base);
        register(path, file.name);
        selected = imageURL(path);
        filter.value = "";
        notice = "Đã kiểm tra ảnh.";
      } catch (error) {
        notice = error.message;
      } finally {
        upload.value = "";
        upload.disabled = false;
        refresh();
      }
    });
    register(currentPath, "Ảnh đang dùng");
    refresh();

  }

  window.MHMedia = Object.freeze({ pickImage });
})();
