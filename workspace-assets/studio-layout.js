"use strict";

(() => {
  // The same allowlist drives draft validation, editor controls and rendering.
  const modes = { fit: "Vừa nội dung", fill: "Lấp đầy", fixed: "Cố định" };
  const dimensions = {
    widthMode: ["Chiều rộng", modes],
    fixedWidth: ["Rộng cố định", 1, 3840],
    heightMode: ["Chiều cao", modes],
    fixedHeight: ["Cao cố định", 1, 4096],
    minWidth: ["Rộng tối thiểu", 0, 3840],
    maxWidth: ["Rộng tối đa", 1, 3840],
    minHeight: ["Cao tối thiểu", 0, 4096],
    maxHeight: ["Cao tối đa", 1, 4096],
  };
  const space = {
    insetX: ["Đệm ngang", 0, 240], insetY: ["Đệm dọc", 0, 360],
    outerX: ["Lề ngang", 0, 240], outerY: ["Lề dọc", 0, 360],
  };
  const row = {
    flow: ["Cách xếp", {
      grid: "Theo số cột", auto: "Cột tự thích ứng", wrap: "Hàng tự xuống dòng", stack: "Xếp dọc",
    }],
    justify: ["Căn ngang", { start: "Trái", center: "Giữa", end: "Phải", stretch: "Trải đều" }],
    items: ["Căn dọc", { start: "Trên", center: "Giữa", end: "Dưới", stretch: "Cao bằng nhau" }],
    gapSize: ["Khoảng cách", 0, 240],
  };
  const media = {
    photoFit: ["Chế độ ảnh", { contain: "Hiện trọn ảnh", cover: "Phủ kín khung" }],
    focalX: ["Điểm nét ngang", 0, 100, 50],
    focalY: ["Điểm nét dọc", 0, 100, 50],
    photoZoom: ["Phóng vùng cắt", 100, 300, 100],
  };
  const typography = {
    ink: ["Màu chữ", "color"], fontSize: ["Cỡ chữ", 10, 144],
    family: ["Kiểu chữ", {inherit:"Theo trang",serif:"Có chân","sans-serif":"Không chân"}],
    weight: ["Độ đậm", {400:"Thường",700:"Đậm"}],
  };
  const appearance = {
    surface: ["Màu nền","color"],
    effect: ["Chuyển động", {none:"Không", rise:"Nâng nhẹ", reveal:"Mở khung"}],
  };
  const groups = type => [
    ["Kích thước", dimensions], ["Khoảng đệm và lề", space],
    ...(["row", "section"].includes(type) ? [["Tự động sắp xếp", row]] : []),
    ...(["heading","text","button","section"].includes(type) ? [["Chữ", typography]] : []),
    ...(["heading","text","button","section","row","image","video","map"].includes(type) ? [["Diện mạo", appearance]] : []),
    ...(type === "image" ? [["Căn và cắt ảnh", media]] : []),
  ];

  function clean(input, type) {
    const result = {};
    for (const [, fields] of groups(type)) {
      for (const [key, [, min, max]] of Object.entries(fields)) {
        const raw = input?.[key];
        if (typeof raw !== "string" && typeof raw !== "number") continue;
        const value = String(raw);
        if (min === "color") {
          if (/^#[0-9a-f]{6}$/i.test(value)) result[key] = value;
        } else if (typeof min === "object") {
          if (Object.hasOwn(min, value)) result[key] = value;
        } else if (/^\d{1,4}$/.test(value) && +value >= min && +value <= max) {
          result[key] = String(+value);
        }
      }
    }
    return result;
  }

  function resolve(block, device) {
    return {
      ...clean(block.props, block.type),
      ...(device !== "base" && clean(block.responsive?.tablet, block.type)),
      ...(device === "mobile" && clean(block.responsive?.mobile, block.type)),
    };
  }

  // Only two breakpoint transitions require a new layout. Avoid resize work
  // for every frame, and keep detached preview elements garbage collectable.
  const models = new WeakMap();
  const tablet = window.matchMedia?.("(max-width:1024px)");
  const mobile = window.matchMedia?.("(max-width:599px)");
  for (const query of [tablet, mobile]) {
    query?.addEventListener?.("change", () => {
      document.querySelectorAll("[data-mh-layout]").forEach(node => {
        if (models.has(node)) paint(node, models.get(node));
      });
    });
  }

  function paint(element, block) {
    const p = resolve(block, mobile?.matches ? "mobile" : tablet?.matches ? "tablet" : "base");
    const flags = Object.keys(p);
    const set = (name, value) => {
      if (value == null) element.style.removeProperty("--mhl-" + name);
      else element.style.setProperty("--mhl-" + name, value);
    };
    for (const [, fields] of groups(block.type)) {
      for (const [key, [, kind, , slider]] of Object.entries(fields)) {
        let value = p[key];
        if (value && typeof kind === "number") {
          if (key === "photoZoom") value = String(+value / 100);
          else value += slider ? "%" : "px";
        }
        set(key, value);
      }
    }
    for (const axis of ["Width", "Height"]) {
      const key = axis.toLowerCase();
      const mode = p[key + "Mode"];
      const size = p["fixed" + axis];
      set(key, mode === "fit" ? "fit-content" : mode === "fill" ? "100%" :
        mode === "fixed" && size ? size + "px" : null);
      if (mode) flags.push(key + "-" + mode);
    }
    if (p.flow) flags.push(p.flow);
    if (p.effect) flags.push("effect-" + p.effect);
    if (p.justify) flags.push("justify-" + p.justify);
    element.dataset.mhLayout = flags.join(" ");
  }

  function apply(element, block) {
    const present = ["base", "tablet", "mobile"].some(device =>
      Object.keys(clean(device === "base" ? block.props : block.responsive?.[device], block.type)).length);
    if (present) {
      models.set(element, block);
      paint(element, block);
    } else if (models.has(element)) {
      paint(element, block);
      models.delete(element);
      delete element.dataset.mhLayout;
    }
  }

  function controlNode(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function measuredWarnings(node) {
    if (!node?.getClientRects().length) return "";
    const flags = new Set((node.dataset.mhLayout || "").split(" "));
    const configured = key => parseFloat(node.style.getPropertyValue("--mhl-" + key)) || 0;
    const actual = node.ownerDocument.defaultView.getComputedStyle(node);
    const problems = [];
    if (node.scrollWidth > node.clientWidth + 1) {
      problems.push("Nội dung tràn ngang " + (node.scrollWidth - node.clientWidth) + " px. Tăng chiều rộng hoặc giảm số cột.");
    }
    if (node.scrollHeight > node.clientHeight + 1 && (flags.has("height-fixed") || flags.has("maxHeight"))) {
      problems.push("Nội dung vượt chiều cao " + (node.scrollHeight - node.clientHeight) + " px. Chọn Vừa nội dung và bỏ giới hạn cao.");
    }
    if (flags.has("width-fixed") && configured("fixedWidth") > node.offsetWidth + 1) {
      problems.push("Khung chỉ rộng " + node.offsetWidth + " px. Giảm chiều rộng cố định hoặc chọn Lấp đầy.");
    }
    if ((flags.has("outerX") && configured("outerX") > parseFloat(actual.marginLeft) + 1) ||
        (flags.has("insetX") && configured("insetX") > parseFloat(actual.paddingLeft) + 1)) {
      problems.push("Khung hẹp nên lề hoặc đệm hiển thị nhỏ hơn giá trị đã lưu.");
    }
    const button = node.matches("a.btn") ? node : node.querySelector(":scope > a.btn");
    if (button && (button.offsetWidth < 44 || button.offsetHeight < 44)) {
      problems.push("Nút nhỏ hơn 44 px. Tăng cỡ chữ hoặc kích thước nút để dễ chạm.");
    }
    return problems.length ? "Trong khung xem trước · " + problems.join(" ") : "";
  }

  // The preview replaces the component tree after an edit. Reconnect only
  // when the selected element changes, and batch layout reads once per frame.
  function watch(host, iframe, id) {
    if (!host || !iframe || !id) return () => {};
    const warning = controlNode("p", "", "mh-size-warning");
    warning.setAttribute("role", "status");
    host.prepend(warning);
    const selector = '[data-mh-component="' + CSS.escape(id) + '"]';
    let frame, selected, doc;
    function request() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const observer = new MutationObserver(request);
    const resize = new ResizeObserver(request);
    function measure() {
      frame = 0;
      const node = doc?.querySelector(selector);
      if (node !== selected) {
        if (selected) resize.unobserve(selected);
        if (node) resize.observe(node);
        selected = node;
      }
      const text = measuredWarnings(node);
      if (warning.textContent !== text) warning.textContent = text;
    }
    function connect() {
      observer.disconnect();
      resize.disconnect();
      selected = null;
      doc = iframe.contentDocument;
      if (doc?.documentElement) {
        observer.observe(doc.body || doc.documentElement, {
          subtree: true, childList: true, characterData: true,
          attributeFilter: ["data-mh-layout", "data-mh-hidden", "hidden"],
        });
        resize.observe(doc.documentElement);
      }
      request();
    }
    iframe.addEventListener("load", connect);
    connect();
    return () => {
      iframe.removeEventListener("load", connect);
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(frame);
      warning.remove();
    };
  }

  function controls(host, block, device, change, source) {
    const values = device === "base" ? block.props : (block.responsive[device] ||= {});
    const sidebar = controlNode("div", "", "mh-size-tools");
    const alert = controlNode("p", "", "mh-size-warning");
    alert.setAttribute("role", "status");
    const refresh = [];
    const sourceProps = size => ({
      ...(size === "base" ? source?.props : source?.responsive?.[size]),
      ...(size === "base" ? block.props : block.responsive?.[size]),
    });
    function update() {
      const p = resolve({
        type: block.type,
        props: sourceProps("base"),
        responsive: { tablet: sourceProps("tablet"), mobile: sourceProps("mobile") },
      }, device);
      for (const callback of refresh) callback(p);
      const warnings = [];
      if (Number(p.fontSize) < 14) warnings.push("Chữ nhỏ có thể khó đọc trên điện thoại.");
      for (const axis of ["Width", "Height"]) {
        const name = axis === "Width" ? "rộng" : "cao";
        const fixed = p[axis.toLowerCase() + "Mode"] === "fixed";
        const value = +(p["fixed" + axis] || 0);
        const min = +(p["min" + axis] || 0);
        const max = +(p["max" + axis] || Infinity);
        if (min > max) warnings.push("Chiều " + name + " tối thiểu vượt tối đa. Hãy giảm giá trị tối thiểu.");
        if (fixed && !value) warnings.push("Nhập chiều " + name + " cố định để áp dụng.");
        if (fixed && value && (value < min || value > max)) {
          warnings.push("Chiều " + name + " cố định nằm ngoài giới hạn đã đặt.");
        }
      }
      const width = p.widthMode === "fixed" && +p.fixedWidth;
      const gutters = 2 * Number(p.outerX || 0);
      const target = device === "mobile" ? 320 : device === "tablet" ? 600 : 1025;
      if (Math.max(width || 0, +p.minWidth || 0, 2 * (p.insetX || 0) + 80) + gutters > target) {
        warnings.push("Khối có thể quá rộng. Khung sẽ giới hạn theo vùng chứa. Hãy giảm lề hoặc chọn Lấp đầy.");
      }
      if (width && width < 2 * (p.insetX || 0) + 80) warnings.push("Đệm ngang có thể làm nội dung quá hẹp.");
      if (p.maxHeight || p.heightMode === "fixed") warnings.push("Nội dung dài có thể phải cuộn. Chọn Vừa nội dung và bỏ giới hạn cao để tự giãn.");
      if (p.photoFit === "cover" || +p.photoZoom > 100) warnings.push("Ảnh có thể mất phần rìa. Kiểm tra điểm nét trên từng thiết bị.");
      alert.textContent = warnings.join(" ");
    }

    for (const [title, fields] of groups(block.type)) {
      const section = controlNode("details");
      section.append(controlNode("summary", title));
      sidebar.append(section);
      for (const [key, [label, min, max, slider]] of Object.entries(fields)) {
        const choice = typeof min === "object";
        const color = min === "color";
        const line = controlNode("div", "", "mh-size-line");
        const field = controlNode("label");
        const name = controlNode("span", label + (choice || color ? "" : slider ? " (%)" : " (px)"));
        const input = controlNode(choice ? "select" : "input");
        input.dataset.sizeField = key;
        input.name = key;
        input.autocomplete = "off";
        const reset = controlNode("button", "↺");
        reset.type = "button";
        reset.title = "Đặt lại " + label.toLocaleLowerCase("vi");
        reset.setAttribute("aria-label", reset.title);
        const hint = controlNode("small", "", "mh-studio-hint");
        if (choice) {
          input.add(new Option("", ""));
          for (const [id, text] of Object.entries(min)) input.add(new Option(text, id));
        } else if (color) {
          input.type = "color";
        } else {
          input.type = slider ? "range" : "number";
          input.min = min;
          input.max = max;
          input.step = "1";
          input.inputMode = "numeric";
          if (slider) input.addEventListener("input", () => { hint.textContent = input.value + "%"; });
        }
        function commit(value) {
          if (value === "") delete values[key];
          else values[key] = value;
          update();
          change();
        }
        input.addEventListener("change", () => {
          if (!input.validity.valid || (input.value !== "" && !clean({ [key]: input.value }, block.type)[key])) {
            hint.textContent = "Nhập số nguyên từ " + min + " đến " + max + ". Giá trị này chưa được áp dụng.";
            input.setAttribute("aria-invalid", "true");
            reset.disabled = false;
            return;
          }
          commit(input.value);
        });
        reset.addEventListener("click", () => { commit(""); input.focus(); });
        refresh.push(p => {
          if (key === "fixedWidth") line.hidden = p.widthMode !== "fixed";
          if (key === "fixedHeight") line.hidden = p.heightMode !== "fixed";
          const own = Object.hasOwn(values, key);
          input.removeAttribute("aria-invalid");
          const current = p[key] ?? slider;
          if (choice) input.options[0].text = current && !own ? "Kế thừa · " + min[current] : "Tự động";
          else input.placeholder = current != null && !own ? "Kế thừa · " + current : "Tự động";
          input.value = values[key] ?? (color ? current || (key === "ink" ? "#19375f" : "#ffffff") : slider ? current : "");
          reset.disabled = !own;
          hint.textContent = (slider ? current + "% · " : "") + (own ? "Đã đặt riêng" : current != null ? "Kế thừa" : "");
        });
        field.append(name, input);
        line.append(field, reset);
        section.append(line, hint);
      }
      const clear = controlNode("button", "Đặt lại nhóm này");
      clear.type = "button";
      clear.addEventListener("click", () => {
        for (const key of Object.keys(fields)) delete values[key];
        update();
        change();
      });
      refresh.push(() => { clear.disabled = !Object.keys(fields).some(key => Object.hasOwn(values, key)); });
      section.append(clear);
    }
    sidebar.append(alert);
    host.append(sidebar);
    update();
  }

  window.MHLayout = Object.freeze({ clean, apply, controls, watch });
})();
