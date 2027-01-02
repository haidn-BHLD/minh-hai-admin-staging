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
    upload.multiple=true;
    upload.accept = "image/png,image/jpeg,image/webp";
    upload.setAttribute("aria-label", "Thêm ảnh nháp");
    const uploadLabel = node("label", "Thêm ảnh nháp ");
    uploadLabel.append(upload);
    const drop = node("p", "Kéo tối đa hai ảnh PNG, JPEG hoặc WebP vào đây.");
    drop.className = "mh-media-drop";
    panel.append(filter, uploadLabel, drop, status, grid);
    const footer = node("footer");
    const selection = node("span");
    const entries = new Map();
    let selected = imageURL(currentPath);
    const finish = path => {
      dialog.close();
      onPick(path);
    };
    const crop = button("Cắt một bản sao", () => openCrop());
    const confirm = button("Dùng ảnh này", () => finish(entries.get(selected).path));
    confirm.className = "primary";
    footer.append(selection);
    if (currentPath) footer.append(button("Gỡ ảnh", () => finish("")));
    footer.append(button("Hủy", close), crop, confirm);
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
      const record = { path, label, choice, image, usages: new Set(), keywords: new Set([searchable(label), searchable(path)]) };
      choice.append(image, node("span", label), info);
      image.addEventListener("load", () => {
        const normalized = path.replace(/^\//,"");
        const draft = window.MHMediaDraft.list(window.MHWorkspaceSnapshot?.base).find(item => item.path === normalized);
        const size = draft ? draft.contents.length * 3 / 4 - (draft.contents.match(/=+$/)?.[0].length || 0)
          : window.MHWorkspaceSnapshot?.mediaSizes?.[normalized];
        info.textContent = image.naturalWidth + " × " + image.naturalHeight
          + (size ? " · " + new Intl.NumberFormat("vi", { maximumFractionDigits: 1 }).format(size / 1024) + " KiB" : "");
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

    function collect(data, area) {
      if (typeof data === "string") {
        const record = [...entries.values()].find(item => item.path.replace(/^\//,"") === data.replace(/^\//,""));
        record?.usages.add(area);
      } else if (data && typeof data === "object") {
        Object.values(data).forEach(value => collect(value, area));
      }
    }

    let notice = "";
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
      crop.disabled = confirm.disabled || !window.MHWorkspaceSnapshot?.base;
      selection.textContent = active
        ? active.label + (active.usages.size ? " · Đang dùng tại " + [...active.usages].join(", ") : "")
        : "Chưa chọn ảnh";
    }
    filter.addEventListener("input", refresh);
    for (const path of window.MHWorkspaceSnapshot?.media||[]) register(path,path.split("/").at(-1));
    const base = window.MHWorkspaceSnapshot?.base;
    for (const image of window.MHMediaDraft.list(base)) register(image.path, image.name || "Ảnh nháp");
    const snapshot = window.MHWorkspaceSnapshot;
    collect(snapshot?.site, "website");
    snapshot?.products?.forEach(product => collect(product, product.name || "sản phẩm"));
    snapshot?.categories?.forEach(category => collect(category, category.name || "danh mục"));
    upload.disabled = !base;
    upload.addEventListener("change",()=>addImages(Array.from(upload.files)));
    drop.addEventListener("dragover",event=>event.preventDefault());
    drop.addEventListener("drop",event=>{
      event.preventDefault();
      addImages(Array.from(event.dataTransfer.files));
    });
    async function addImages(files) {
      if(upload.disabled||!files.length)return;
      if(files.length>2){
        notice="Chọn tối đa hai ảnh mỗi lượt.";
        upload.value="";
        refresh();
        return;
      }
      upload.disabled=true;
      notice="Đang kiểm tra ảnh…";
      refresh();
      const failures=[];
      let accepted=0;
      try {
        for(const file of files){
          try{
            const path=await window.MHMediaDraft.upload(file,base);
            register(path,file.name);
            selected=imageURL(path);
            filter.value="";
            accepted++;
          }catch(error){failures.push(file.name+": "+error.message);}
        }
        notice=[accepted?accepted+" ảnh đã kiểm tra.":"",...failures].filter(Boolean).join(" ");
      } finally {
        upload.value="";
        upload.disabled=false;
        refresh();
      }
    }
    function openCrop() {
      const source = entries.get(selected);
      if (!source || crop.disabled) return;
      const editor = node("dialog");
      editor.className = "mh-media";
      editor.setAttribute("aria-label","Cắt một bản sao ảnh");
      const heading = node("header");
      heading.append(node("h2","Cắt một bản sao ảnh"),button("Đóng",()=>editor.close()));
      const controls=node("div");
      controls.className="mh-media-content";
      const canvas=node("canvas");
      canvas.setAttribute("aria-label","Ảnh xem trước sau khi cắt");
      const state=node("p","Đang mở ảnh…");
      state.setAttribute("role","status");
      const ratio=node("select");
      for(const [value,label] of [["1","Vuông 1:1"],["1.5","Ngang 3:2"],["1.7777778","Ngang 16:9"],["0.8","Dọc 4:5"]])
        ratio.add(new Option(label,value));
      const ratioLabel=node("label","Tỷ lệ ");
      ratioLabel.append(ratio);
      const range=(label,min,max,initial)=>{
        const wrap=node("label",label+" ");
        const input=node("input");
        input.type="range";
        input.min=min; input.max=max; input.value=initial;
        wrap.append(input);
        controls.append(wrap);
        return input;
      };
      const original=node("img");
      original.alt="Ảnh nguồn trước khi cắt";
      original.referrerPolicy="no-referrer";
      original.src=selected;
      const compare=node("details");
      compare.append(node("summary","So sánh với ảnh gốc"),original);
      controls.append(canvas,compare,ratioLabel);
      const horizontal=range("Điểm lấy nét ngang",0,100,50);
      const vertical=range("Điểm lấy nét dọc",0,100,50);
      const zoom=range("Thu phóng",100,300,100);
      const width=range("Chiều rộng ảnh (px)",160,1600,1000);
      controls.append(state);
      const readImage=new Image();
      if (!selected.startsWith("data:")) readImage.crossOrigin="anonymous";
      const actions=node("footer");
      const save=button("Lưu bản sao vào nháp",async()=>{
        save.disabled=true;
        try {
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",0.84));
          if (!blob || blob.type!=="image/webp") throw new Error("Trình duyệt không thể tạo ảnh WebP.");
          const path=await window.MHMediaDraft.upload(new File([blob],"anh-da-cat.webp",{type:blob.type}),base);
          register(path,"Ảnh đã cắt");
          selected=imageURL(path);
          notice="Đã lưu bản sao. Ảnh nguồn vẫn được giữ.";
          editor.close();
          refresh();
        } catch(error) { state.textContent=error.message; save.disabled=false; }
      });
      save.disabled=true;
      actions.append(button("Hủy",()=>editor.close()),save);
      editor.append(heading,controls,actions);
      document.body.append(editor);
      editor.addEventListener("close",()=>editor.remove(),{once:true});
      editor.showModal();
      function draw() {
        if (!readImage.naturalWidth) return;
        const target=Number(ratio.value);
        const factor=Number(zoom.value)/100;
        const sw=Math.min(readImage.naturalWidth,readImage.naturalHeight*target)/factor;
        const sh=sw/target;
        const sx=(readImage.naturalWidth-sw)*Number(horizontal.value)/100;
        const sy=(readImage.naturalHeight-sh)*Number(vertical.value)/100;
        canvas.width=Math.max(1,Math.min(Number(width.value),Math.floor(sw)));
        canvas.height=Math.max(1,Math.round(canvas.width/target));
        canvas.getContext("2d").drawImage(readImage,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
        state.textContent=canvas.width+" × "+canvas.height+" px · Lưu thành ảnh mới.";
        save.disabled=false;
      }
      function moveFocus(event) {
        const bounds=original.getBoundingClientRect();
        if(!bounds.width||!bounds.height)return;
        horizontal.value=Math.round((event.clientX-bounds.left)*100/bounds.width);
        vertical.value=Math.round((event.clientY-bounds.top)*100/bounds.height);
        draw();
      }
      original.draggable=false;
      original.addEventListener("pointerdown",event=>{
        original.setPointerCapture(event.pointerId);
        moveFocus(event);
      });
      original.addEventListener("pointermove",event=>{
        if(original.hasPointerCapture(event.pointerId))moveFocus(event);
      });
      for(const input of [ratio,horizontal,vertical,zoom,width]) input.addEventListener("input",draw);
      readImage.onload=draw;
      readImage.onerror=()=>{state.textContent="Không thể mở ảnh để cắt. Tải ảnh gốc từ máy vào thư viện rồi thử lại.";};
      readImage.src=selected;
    }
    register(currentPath, "Ảnh đang dùng");
    refresh();

  }

  window.MHMedia = Object.freeze({ pickImage });
})();
