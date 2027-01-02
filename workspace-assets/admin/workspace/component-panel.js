"use strict";

(() => {
  function element(tag, text = "", className = "") {
    const item = document.createElement(tag);
    item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function action(label, handler, disabled = false) {
    const button = element("button", label);
    button.type = "button";
    button.disabled = disabled;
    button.addEventListener("click", handler);
    return button;
  }

  const emptyFields = () => ({ props: {}, responsive: { tablet: {}, mobile: {} } });
  const hint = text => element("p", text, "mh-studio-hint");
  const label = (text, input) => {
    const wrap = element("label", text);
    wrap.append(input);
    return wrap;
  };
  const select = (choices, current = "") => {
    const input = element("select");
    for (const [key, text] of choices) input.add(new Option(text, key));
    if (current) input.value = current;
    return input;
  };
  const size = items => items.reduce((sum, b) => sum + (window.MHStudio.definitions[b.type].selector ? 0 : 1) + size(b.children), 0);
  const height = block => 1 + Math.max(0, ...block.children.map(height));

  function mount(container, { value, original, onChange, pageKey = "home", selectedId, onSelect, onFinish, onTemplate, treeHost = container, pages }) {
    const { definitions, addableTypes, blockLimit, depthLimit, normalize, resolve, styles, allowsStyle, validField } = window.MHStudio;
    const state = normalize(value);
    const roots = pageKey === "home" ? state.blocks : (state.pages[pageKey] ||= []);
    const {regionsFor,regionTree,defaultRegion,templateKey} = window.MHStudio;
    const generic = pageKey.startsWith("category:") && pages?.get(pageKey)?.[1]?.includes("danh-muc/?");
    const regions = regionsFor(pageKey).filter(r=>!generic ||
      !["categoryActions","categoryArticle","categoryAdvice","categoryNeeds"].includes(r.key));
    const groups = new Map(regions.map(r=>[r,regionTree(state,r,pageKey)]));
    const isLocal = r => Boolean(state.regionCopies[pageKey]?.[r.key]);
    const usesTemplate = r => Boolean(templateKey(pageKey)) && r.scope !== "global";
    const expanded = new Set();
    const initial = new Map(regions.map(r=>[r,JSON.stringify(defaultRegion(r))]));
    function snapshot() {
      for (const [region,group] of groups) {
        if (usesTemplate(region)) continue;
        if (JSON.stringify(group) === initial.get(region)) delete state.regions[region.key];
        else state.regions[region.key] = group;
      }
      return normalize(state);
    }
    function withOriginal(node) {
      if (!node.origin) return node;
      return {...node,props:{...original(node.origin),...node.props}};
    }
    function portable(node) {
      const block = withOriginal(node);
      if (!block.origin) return block;
      const {origin,...copy} = block;
      return copy;
    }
    let serial = 0;
    let active = selectedId || roots[0]?.id;
    let breakpoint = "base";
    let sharedEdit;
    let dragged;
    let rows;
    container.classList.add("mh-studio-panel");

    function id() {
      return "new-" + Date.now().toString(36) + "-" + ++serial;
    }

    function change() {
      onChange(snapshot());
    }

    function choose(key, message = "") {
      active = key;
      draw(message);
      treeHost.querySelector("[data-studio-open=true]")?.focus({ preventScroll: true });
      if (active) onSelect?.(active);
    }

    function save(key, message) {
      change();
      choose(key, message);
    }

    function instances(ref) {
      const result = [];
      function visit(block) {
        if (block.ref === ref) result.push(block);
        block.children.forEach(visit);
      }
      for (const page of [state.blocks, ...Object.values(state.pages)]) page.forEach(visit);
      const trees = new Set([...Object.values(state.regions), ...groups.values()]);
      for (const copies of Object.values(state.regionCopies)) for (const group of Object.values(copies)) trees.add(group);
      for (const group of trees) visit(group);
      return result;
    }

    // Keep page placement, source tree and per-placement patches distinct. One row per visible tree node.
    function tree() {
      const all = [];
      function visit(items, parent, owner) {
        items.forEach((node, index) => {
          const instance = node.ref ? node : owner;
          const source = node.ref ? state.shared[node.ref] : node;
          const global = Boolean(instance && sharedEdit === instance.id);
          const key = owner ? owner.id + "--" + node.id : node.id;
          const local = owner ? owner.overrides[node.id] : node;
          const inherited = instance && !global;
          const definition = definitions[source.type];
          const parentLocked = parent?.locked || false;
          const row = {
            node, source, instance, owner, parent, items, index, global, inherited, key, definition,
            depth: parent ? parent.depth + 1 : 0,
            parentLocked, locked: parentLocked || node.locked,
            visible: inherited ? local?.visible ?? source.visible : (node.ref ? node : source).visible,
            name: source.name || source.props.title || source.props.text || definition.label,
            container: Boolean(definition.container || definition.selector),
          };
          all.push(row);
          if (definition.selector) for (const r of regions.filter(r=>r.section===source.type)) visitRegion(r,row);
          visit(source.children, row, instance);
        });
      }
      function visitTemplate(source,depth,locked) {
        source = withOriginal(source);
        const local = state.pageOverrides?.[pageKey]?.[source.id];
        const definition = definitions[source.type];
        const name = source.name || local?.props?.title || local?.props?.text ||
          source.props.title || source.props.text || definition.label;
        const row = {template:true, key:source.id, source, definition, depth, name,
          locked:locked || source.locked, visible:local?.visible ?? source.visible};
        all.push(row);
        for (const child of source.children) visitTemplate(child,depth + 1,row.locked);
      }
      function visitRegion(region,parent) {
        const source = groups.get(region);
        const template = usesTemplate(region) && !isLocal(region);
        const start = all.length;
        const row = {region,source,template,parent,key:source.id,name:source.name,container:true,
          restricted:region.restricted,
          visible:true,depth:parent ? 1 : 0,locked:Boolean(parent?.locked),definition:definitions.row};
        all.push(row);
        if (template) {
          for (const child of resolve(source,state.shared).children) visitTemplate(child,1,false);
        } else visit(source.children,row);
        for (const child of all.slice(start+1)) child.group = row;
      }
      for (const r of regions.filter(r=>!r.section && r.scope!=="global")) visitRegion(r);
      for (const source of window.MHStudio.templateBlocks(state,pageKey)) visitTemplate(source,0,false);
      visit(roots);
      for (const r of regions.filter(r=>r.scope==='global')) visitRegion(r);
      return all;
    }

    function canStructure(row) {
      return !row.region && !row.template && !row.locked && (!row.owner || row.global);
    }

    function insertTarget(parent) {
      return parent ? parent.source.children : roots;
    }

    function limitReached(instance, added, target) {
      const group = target?.region ? target : target?.group;
      return size(instance ? [state.shared[instance.ref]] : group ? [group.source] : roots) + added > blockLimit;
    }

    function copy(block) {
      const { tablet, mobile } = block.responsive;
      return {
        ...block, id: id(), locked: false,
        props: { ...block.props },
        responsive: { tablet: { ...tablet }, mobile: { ...mobile } },
        children: block.children.map(copy),
      };
    }

    function childKey(owner, block) {
      return owner ? owner.id + "--" + block.id : block.id;
    }

    // Small diagrams distinguish a container from the content it can hold.
    const symbols = {
      section: "M3 4h26v20H3z M6 8h9 M6 12h18 M6 16h8v5H6z M18 16h8v5h-8z",
      row: "M3 5h11v18H3z M18 5h11v18H18z",
      heading: "M5 5v18 M19 5v18 M5 14h14 M23 12l4-3v12",
      text: "M4 6h24 M4 11h20 M4 16h24 M4 21h13",
      image: "M3 4h26v20H3z M4 21l7-7 5 4 6-8 7 9 M12 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
      video: "M3 4h26v20H3z M13 9l8 5-8 5z",
      button: "M4 7h24v14H4z M8 14h14 M19 11l3 3-3 3",
      map: "M16 25S7 16 7 11a9 9 0 1 1 18 0c0 5-9 14-9 14z M19 11a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    };
    function icon(type) {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns,"svg");
      svg.setAttribute("viewBox","0 0 32 28");
      svg.setAttribute("aria-hidden","true");
      const path = document.createElementNS(ns,"path");
      path.setAttribute("d",symbols[type] || symbols.section);
      svg.append(path);
      return svg;
    }
    function picker(parent) {
      const depth = parent ? parent.depth + 1 : 0;
      const owner = parent?.instance;
      const allowed = type => !parent?.restricted || type === parent.restricted;
      if (depth > depthLimit || limitReached(owner, 1,parent)) return hint("Đã đạt giới hạn của bố cục. Hãy chọn vị trí khác.");
      const wrap = element("div", "", "mh-studio-picker");
      const add = action(parent ? "+ Thêm con" : "+ Thêm khối", () => {
        const dialog = element("dialog","","mh-block-library");
        dialog.setAttribute("aria-label","Thư viện khối");
        const header = element("header");
        header.append(element("h2",parent ? "Thêm vào " + parent.name : "Thư viện khối"),
          action("Đóng",()=>dialog.close()));
        dialog.append(header);
        function entry(type, ref) {
          const name = definitions[type].label;
          const button = action(ref ? state.shared[ref].name || name : name, () => {
            const block = {id:id(),type,...emptyFields(),children:[],visible:true,locked:false};
            if (ref) Object.assign(block, {ref,overrides:{}});
            insertTarget(parent).push(block);
            if (!owner) sharedEdit = null;
            dialog.close();
            save(childKey(owner,block),"Đã thêm " + name.toLocaleLowerCase("vi") + ".");
            container.querySelector(".mh-studio-field :is(input,textarea)")?.focus({preventScroll:true});
          });
          button.dataset.insertType = type;
          if (ref) button.dataset.sharedRef = ref;
          button.prepend(icon(type));
          return button;
        }
        function group(title, buttons) {
          if (!buttons.length) return;
          const list = element("div","","mh-block-choices");
          list.append(...buttons);
          dialog.append(element("h3",title),list);
        }
        // Shared definitions may contain independent children only.
        if (!owner) group("Dùng chung", Object.entries(state.shared)
          .filter(([,source])=>allowed(source.type) && depth + height(source) <= depthLimit + 1)
          .map(([ref,source])=>entry(source.type,ref)));
        group("Bố cục",addableTypes.filter(t=>allowed(t) && definitions[t].container).map(t=>entry(t)));
        group("Nội dung",addableTypes.filter(t=>allowed(t) && !definitions[t].container).map(t=>entry(t)));
        dialog.addEventListener("close",()=>dialog.remove(),{once:true});
        document.body.append(dialog);
        dialog.showModal();
      });
      add.classList.add("primary");
      wrap.append(add);
      return wrap;
    }

    function move(row, index) {
      const range = row.items.slice(Math.min(row.index, index), Math.max(row.index, index) + 1);
      if (!canStructure(row) || !row.items[index] || range.some(item => item.locked)) return;
      row.items.splice(index, 0, row.items.splice(row.index, 1)[0]);
      save(row.key, "Đã đổi thứ tự.");
    }

    function accepts(row, target) {
      if (target?.restricted && target.restricted !== row.source.type) return false;
      if (!canStructure(row) || row.definition.selector || target?.template || row.parent === target) return false;
      if (target && (!target.container || target.locked || target.inherited)) return false;
      if (target?.instance !== row.owner) return false;
      const group = target?.region ? target : target?.group;
      if (group !== row.group && limitReached(row.owner,size([row.node]),target)) return false;
      for (let cursor = target; cursor; cursor = cursor.parent) if (cursor === row) return false;
      return (target?.depth ?? -1) + height(row.source) <= depthLimit;
    }

    function relocate(row, target) {
      if (!accepts(row, target)) return;
      row.items.splice(row.index, 1);
      const moved = portable(row.node);
      if (row.node.origin) moved.id = id();
      insertTarget(target).push(moved);
      save(childKey(row.owner,moved), "Đã chuyển khối.");
    }

    function operations(row, controls) {
      if (!canStructure(row)) return;
      const { node, index, items, owner, key, definition } = row;
      const actions = element("div", "", "mh-studio-operations");
      for (const [text, delta] of [["Lên", -1], ["Xuống", 1]]) {
        const neighbor = items[index + delta];
        actions.append(action(text, () => move(row, index + delta), !neighbor || neighbor.locked));
      }
      if (!definition.selector) {
        const duplicate = () => {
          const clone = copy(portable(resolve(node, state.shared)));
          items.splice(index + 1, 0, clone);
          save(childKey(owner, clone), "Đã tạo bản sao độc lập.");
        };
        const remove = () => {
          if (!window.confirm(owner ? "Xóa khỏi mọi vị trí dùng chung?" : "Xóa khối này và các thành phần bên trong?")) return;
          items.splice(index, 1);
          const next = items[index] || items[index - 1];
          save(next ? childKey(owner, next) : row.parent?.key, "Đã xóa khối.");
        };
        const clone = resolve(node, state.shared);
        actions.append(action("Nhân bản", duplicate, limitReached(owner, size([clone]),row) || row.depth + height(clone) > depthLimit + 1),
          action("Xóa", remove));
      }
      controls.append(actions);
      const targets = [undefined, ...rows].filter(target => accepts(row, target));
      if (targets.length) {
        const destination = select([["", "Chọn nơi chuyển đến"], ...targets.map((target, i) => [
          String(i), target ? (rows.indexOf(target) + 1) + ". " + target.name.slice(0, 54) : "Cấp ngoài cùng",
        ])]);
        destination.addEventListener("change", () => {
          if (destination.value) relocate(row, targets[Number(destination.value)]);
        });
        controls.append(label("Chuyển đến", destination));
      }
    }

    function share(row, controls) {
      const { node, instance, owner, source, key, global, locked } = row;
      if (!instance) {
        if (locked || row.definition.selector) return;
        const promote = action("Tạo khối dùng chung", () => {
          const name = window.prompt("Đặt tên cho khối dùng chung", row.name.slice(0, 60))?.trim();
          if (!name) return;
          const ref = id();
          state.shared[ref] = { ...portable(node), id: ref, name: name.slice(0, 100), visible: true };
          row.items[row.index] = { id: node.id, origin:node.origin, type: node.type, ref, overrides: {}, ...emptyFields(), visible: node.visible, locked: false, children: [] };
          save(key, "Chọn khối vừa tạo trong nhóm Dùng chung để đặt ở nơi khác.");
        });
        const containsRef = block => Boolean(block.ref) || block.children.some(containsRef);
        if (containsRef(node)) controls.append(hint("Tách riêng các khối dùng chung bên trong trước khi tạo khối chung mới."));
        else controls.append(promote);
        return;
      }
      const info = element("div", "", "mh-studio-share");
      info.append(element("strong", state.shared[instance.ref].name + " · " + instances(instance.ref).length + " vị trí"));
      if (pages) {
        const uses = element("details");
        uses.append(element("summary","Xem nơi đang dùng"));
        const count = items => items.reduce((n,b) => n + Number(b.ref === instance.ref) + count(b.children),0);
        for (const [region,group] of groups) {
          if (count(group.children)) uses.append(hint(region.name + " · " + count(group.children)));
        }
        for (const [id, blocks] of [["home",state.blocks],...Object.entries(state.pages)]) {
          const n = count(blocks);
          if (n) uses.append(hint((pages.get(id)?.[0] || "Trang chưa xác định") + " · " + n));
        }
        info.append(uses);
      }
      const modes = element("div", "", "mh-studio-operations");
      for (const [text, mode] of [["Chỉ ở đây", false], ["Sửa bản chung", true]]) {
        const option = action(text, () => {
          sharedEdit = mode ? instance.id : null;
          choose(key);
        });
        option.setAttribute("aria-pressed", String(global === mode));
        modes.append(option);
      }
      info.append(modes, hint(global ? "Nội dung và bố cục sẽ đổi ở mọi vị trí đang kế thừa. Các giá trị riêng được giữ lại."
        : "Sửa riêng từng thuộc tính. Để thêm, xóa hoặc di chuyển khối con, chọn Sửa bản chung hoặc tách riêng."));
      if (!locked && !global) {
        info.append(action("Khôi phục kế thừa", () => {
          if (owner) delete instance.overrides[source.id];
          else Object.assign(instance, emptyFields(), { overrides: {} });
          save(key, "Đã khôi phục các thuộc tính từ bản chung.");
        }));
        if (!owner) {
          const independent = resolve(node, state.shared);
          const unsafe = limitReached(null, size([independent]) - 1,row) || row.depth + height(independent) > depthLimit + 1;
          info.append(action("Tách riêng", () => {
            row.items[row.index] = { ...copy(independent), id: key, origin:node.origin };
            save(key, "Khối này đã độc lập với bản chung.");
          }, unsafe));
        }
      }
      controls.append(info);
    }

    function contentFields(row, block, inherited, controls) {
      for (const [key, title, type, help] of row.definition.fields) {
        if (key === "caption" && (row.group?.region.key==="brandLogo" || (row.node?.origin || row.source.origin)?.startsWith("part-companyPhoto-"))) continue;
        const value = block.props[key] ?? inherited?.props[key] ?? "";
        const group = element("div", "", "mh-studio-field");
        const reset = action("Dùng giá trị chung", () => {
          delete block.props[key];
          save(row.key, "Đã dùng lại " + title.toLocaleLowerCase("vi") + " của bản chung.");
        });
        reset.hidden = !inherited || !Object.hasOwn(block.props, key);
        if ((block.type === "image" && key === "src") || key === "poster") {
          group.append(element("strong", title));
          if (value && validField(block.type, key, value)) {
            const img = element("img", "", "mh-studio-thumb");
            img.alt = "Xem trước " + title.toLocaleLowerCase("vi");
            img.src = window.MHMediaDraft?.imageURL(value) || new URL(value, new URL("../../", document.baseURI)).href;
            group.append(img);
          }
          const set = path => {
            if (!validField(block.type, key, path)) return;
            block.props[key] = path;
            save(row.key, path ? "Đã chọn ảnh." : "Đã gỡ ảnh khỏi vị trí này.");
          };
          group.append(action(value ? "Thay ảnh" : "Chọn ảnh", () => window.MHData.pickImage(value, set), !window.MHData?.pickImage));
          if (value) group.append(action("Gỡ ảnh", () => set("")));
        } else {
          const input = element(type === "textarea" ? "textarea" : "input");
          input.value = value;
          const transform=block.type==="map"&&["embed","href"].includes(key)||
            block.type==="video"&&key==="src";
          const canonical=()=>transform?window.MHStudio.mediaInputValue(block.type,key,input.value):input.value;
          function addChoices(items,caption) {
            if(!items.length)return;
            const pick=select([["",caption],...items],value);
            pick.onchange=()=>{
              if(!pick.value)return;
              input.value=pick.value;
              input.dispatchEvent(new Event("change"));
            };
            group.append(label(caption,pick));
          }
          if(block.type==="video"&&key==="captions"){
            addChoices((window.MHWorkspaceSnapshot?.captions||[]).map(path=>[path,path.split("/").at(-1)]),"Chọn phụ đề đã lưu");
          }
          if(block.type==="video"&&key==="src"){
            const sources=new Map();
            function scan(node){
              if(!node||typeof node!=="object")return;
              if(node.type==="video"){
                const url=window.MHStudio.mediaInputValue("video","src",node.props?.src);
                if(url)sources.set(url,node.props?.title||new URL(url).pathname.split("/").at(-1));
              }
              Object.values(node).forEach(scan);
            }
            scan(window.MHWorkspaceSnapshot?.site?.layout);
            scan(state);
            addChoices([...sources],"Chọn video đã dùng");
          }
          const error = element("small", "Đường dẫn chưa hợp lệ, thay đổi chưa được áp dụng.", "mh-studio-error");
          error.setAttribute("role", "alert");
          const validate = () => {
            const value=canonical();
            const valid = value!==null&&validField(block.type,key,value);
            error.hidden = valid;
            input.setAttribute("aria-invalid", String(!valid));
            return valid;
          };
          if (key === "href" && block.type === "button" && pages) {
            const routes = select([["","Chọn trang hoặc nhập liên kết"], ...Array.from(pages)
              .filter(([id]) => !["product","category","page"].includes(id))
              .map(([id,[name,path]]) => [path || "./",name])],value);
            routes.addEventListener("change", () => {
              if (!routes.value) return;
              input.value = routes.value;
              input.dispatchEvent(new Event("change"));
            });
            group.append(label("Liên kết nội bộ",routes));
          }
          const live = ["text","title","description","alt","caption"].includes(key);
          function applyInput(typing) {
            if (!validate())return;
            const next=canonical();
            if(next===(block.props[key]??inherited?.props[key]??""))return;
            block.props[key]=next;
            if(transform)input.value=next;
            reset.hidden = !inherited;
            const name = treeHost.querySelector("[data-studio-open=true] span");
            if (name && !row.source.name && (key === "title" || key === "text"))
              name.textContent = input.value || row.definition.label;
            onChange(snapshot(), typing);
          }
          input.addEventListener("input", () => live ? applyInput(true) : validate());
          input.addEventListener("change", () => applyInput(false));
          input.addEventListener("blur", () => { if (live) onFinish?.(); });
          group.append(label(title, input));
          if (help) group.append(hint(help));
          group.append(error);
          validate();
        }
        group.append(reset);
        controls.append(group);
      }
    }

    function layoutFields(block, inherited) {
      const layout = element("fieldset");
      layout.append(element("legend", "Bố cục theo thiết bị"));
      const device = select([["base", "Mặc định"], ["tablet", "Tablet"], ["mobile", "Điện thoại"]], breakpoint);
      const options = element("div", "", "mh-studio-settings");
      layout.append(label("Thiết bị", device), options);
      const names = {
        align: "Căn nội dung", spacing: "Khoảng đệm", columns: "Số cột", gap: "Khoảng cách giữa các khối",
        width: "Chiều rộng", tone: "Màu nền", radius: "Bo góc", ratio: "Tỷ lệ khung", display: "Hiển thị",
      };
      function drawOptions() {
        options.replaceChildren();
        const properties = breakpoint === "base" ? block.props : block.responsive[breakpoint];
        const from = breakpoint === "base" ? inherited?.props : inherited?.responsive[breakpoint];
        const presets = element("details", "", "mh-studio-presets");
        presets.append(element("summary", "Thiết lập có sẵn"));
        for (const [key, values] of Object.entries(styles)) {
          if (!allowsStyle(key, block.type, breakpoint)) continue;
          const fallback = from?.[key] ?? (breakpoint==="mobile" && key!=="display" ?
            block.responsive.tablet[key] ?? inherited?.responsive?.tablet?.[key] : undefined) ??
            (breakpoint!=="base" ? block.props[key] ?? inherited?.props?.[key] : undefined);
          const preset = values.find(([token]) => token === fallback);
          const dropdown = select([["", preset ? "Kế thừa · " + preset[1] : "Theo mặc định"], ...values], properties[key]);
          dropdown.addEventListener("change", () => {
            if (dropdown.value) properties[key] = dropdown.value;
            else delete properties[key];
            change();
          });
          presets.append(label(names[key], dropdown));
        }
        options.append(presets);
        window.MHLayout?.controls(options, block, breakpoint, change, inherited);
      }
      device.addEventListener("change", () => { breakpoint = device.value; drawOptions(); });
      drawOptions();
      return layout;
    }

    function templateSettings(row) {
      const controls = element("div","","mh-studio-settings");
      const type = window.MHStudio.templateKey(pageKey);
      const info = element("div","","mh-studio-share");
      info.append(element("strong",pages?.get(type)?.[0] || "Mẫu chung"),
        hint("Thay đổi ở đây chỉ áp dụng cho trang đang chọn. Chỉnh cấu trúc trong mẫu chung."));
      if (onTemplate) info.append(action("Mở mẫu chung",()=>onTemplate(type)));
      controls.append(info,element("strong",row.definition.label));
      if (row.locked) {
        controls.append(hint("Mở khóa trong mẫu chung trước khi chỉnh."));
        return controls;
      }
      const patches = (state.pageOverrides ||= {})[pageKey] ||= {};
      const block = patches[row.key] ||= {type:row.source.type,...emptyFields()};
      controls.append(action(row.visible ? "Ẩn ở trang này" : "Hiện ở trang này",()=>{
        block.visible = !row.visible;
        save(row.key);
      }),action("Khôi phục theo mẫu",()=>{
        delete patches[row.key];
        save(row.key,"Đã khôi phục thành phần này theo mẫu.");
      }));
      contentFields(row, block, row.source, controls);
      controls.append(layoutFields(block,row.source));
      return controls;
    }

    function detachGroup(row) {
      const source = resolve(row.source,state.shared);
      const patches = state.pageOverrides?.[pageKey];
      const independent = structuredClone(window.MHStudio.applyPageOverrides(source,patches));
      if (size([independent]) > blockLimit || height(independent) > depthLimit+1) {
        draw("Nhóm quá lớn để tách. Hãy giảm số khối hoặc cấp lồng trong mẫu.");
        return;
      }
      function assignIds(block) {
        if (patches) delete patches[block.id];
        block.id = id();
        block.children.forEach(assignIds);
      }
      assignIds(independent);
      (state.regionCopies[pageKey] ||= {})[row.region.key] = independent;
      groups.set(row.region,independent);
      expanded.add(independent.id);
      save(independent.id,"Đã tách nhóm trên trang này. Những mục gốc chưa sửa vẫn lấy nội dung từ dữ liệu trang.");
    }

    function settings(row) {
      if (row.region) {
        const controls = element("div","","mh-studio-settings");
        controls.append(element("strong",row.name));
        if (row.template) {
          controls.append(hint("Sửa từng mục vẫn giữ liên kết với mẫu. Tách nhóm để tự thêm, xóa và đổi thứ tự trên trang này."),
            action("Tách bố cục ở trang này",()=>detachGroup(row)),
            action("Mở mẫu chung",()=>onTemplate(templateKey(pageKey))));
          if (row.region.flexible) {
            const patches = (state.pageOverrides ||= {})[pageKey] ||= {};
            const block = patches[row.key] ||= {type:"row",...emptyFields()};
            controls.append(layoutFields(block,row.source),action("Khôi phục bố cục theo mẫu",()=>{
              delete patches[row.key];
              save(row.key);
            }));
          }
        } else if (row.locked) {
          controls.append(action("Mở khóa " + row.parent.name,()=>{row.parent.node.locked=false;save(row.key);}));
        } else {
          if (row.region.scope==="global") controls.append(hint("Dùng chung trên mọi trang có nhóm này."));
          controls.append(picker(row),action(isLocal(row.region) ? "Dùng lại nhóm trong mẫu" : "Khôi phục nhóm gốc",()=>{
            if (!confirm("Khôi phục các mục ban đầu trong nhóm này? Các khối đã thêm vào nhóm sẽ được gỡ.")) return;
            if (isLocal(row.region)) {
              delete state.regionCopies[pageKey][row.region.key];
              groups.set(row.region,regionTree(state,row.region));
            } else groups.set(row.region,defaultRegion(row.region));
            const key = groups.get(row.region).id;
            expanded.add(key);
            save(key);
          }));
          if (row.region.flexible) controls.append(layoutFields(row.source));
        }
        return controls;
      }
      if (row.template) return templateSettings(row);
      const { node, key, source, owner, instance, global, inherited, locked } = row;
      const controls = element("div", "", "mh-studio-settings");
      const title = element("div", "", "mh-studio-block-title");
      title.append(element("strong", row.definition.label));
      if (!row.parentLocked && (!owner || global)) {
        title.append(action(node.locked ? "Mở khóa" : "Khóa", () => {
          node.locked = !node.locked;
          save(key, node.locked ? "Đã khóa khối." : "Đã mở khóa.");
        }));
      }
      controls.append(title);
      if (row.parentLocked) {
        const parent = row.group?.parent;
        if (parent?.node.locked) controls.append(action("Mở khóa " + parent.name,()=>{
          parent.node.locked = false;
          save(key);
        }));
        else controls.append(hint("Mở khóa khối cha trước khi chỉnh thành phần bên trong."));
        return controls;
      }
      share(row, controls);
      if (locked) {
        controls.append(hint(owner ? "Chọn Sửa bản chung để mở khóa thành phần này." : "Mở khóa để chỉnh sửa, thêm khối con hoặc đổi thứ tự."));
        return controls;
      }
      const block = owner && !global ? (owner.overrides[source.id] ||= { type: source.type, ...emptyFields() }) : global ? source : node;
      block.type = source.type;
      const visibility = action(row.visible ? "Ẩn" : "Hiện", () => {
        (node.ref ? node : block).visible = !row.visible;
        save(key, row.visible ? "Đã ẩn." : "Đã hiển thị.");
      });
      visibility.title = node.ref ? "Chỉ thay đổi vị trí này" : "Hiển thị trên trang";
      title.append(visibility);
      operations(row, controls);
      if (row.definition.selector) {
        controls.append(hint("Giữ khu vực gốc để liên kết điều hướng hoạt động. Có thể ẩn, sắp xếp và thêm nội dung ở cuối khu vực."));
      }
      if (row.container && !inherited) controls.append(picker(row));
      if (row.group?.region.scope==="global") controls.append(hint("Áp dụng trên mọi trang dùng chung nhóm “" + row.group.region.name + "”."));
      if (node.origin && !instance) {
        controls.append(hint("Kế thừa nội dung gốc. Chỉ các thuộc tính bạn sửa mới được đặt riêng."),
          action("Khôi phục mục gốc",()=>{
            Object.assign(node,emptyFields(),{visible:true});
            save(key);
          }));
      }
      contentFields(row, block, inherited ? source : node.origin && !instance ? {props:original(node.origin)} : undefined, controls);
      controls.append(layoutFields(block, inherited ? source : undefined));
      return controls;
    }

    let treeQuery="";
    const matchName=value=>String(value||"").toLocaleLowerCase("vi").normalize("NFD")
      .replace(/\p{Diacritic}/gu,"").replaceAll("đ","d");
    function list(query=treeQuery) {
      const list = element("ol", "", "mh-studio-list");
      list.setAttribute("aria-label", "Cấu trúc trang");
      for (const row of rows) {
        if (query&&!matchName(row.name+" "+row.definition.label).includes(query))continue;
        if (!query&&row.group&&!expanded.has(row.group.key))continue;
        const item = element("li");
        item.style.setProperty("--depth", row.depth);
        const choice = action("", () => {
          if (row.region && expanded.has(row.key)) expanded.delete(row.key);
          else if (row.region) expanded.add(row.key);
          if (row.instance?.id !== sharedEdit) sharedEdit = null;
          choose(row.key);
        });
        if (row.region) {
          choice.setAttribute("aria-expanded",String(expanded.has(row.key)));
          choice.classList.add("mh-region-choice");
        }
        choice.dataset.studioBlock = row.key;
        choice.dataset.studioOpen = String(active === row.key);
        choice.setAttribute("aria-pressed", String(active === row.key));
        const name = element("span", row.name);
        choice.title = row.definition.label + " · " + row.name;
        const state = [row.region?.scope==="global" && "Dùng chung",row.region && isLocal(row.region) && "Riêng",row.template && "Mẫu", row.instance && "Chung", row.locked && "Khóa", !row.visible && "Ẩn"].filter(Boolean);
        choice.append(name);
        if (state.length) choice.append(element("small", state.join(" · ")));
        item.append(choice);
        item.draggable = canStructure(row);
        item.addEventListener("dragstart", event => {
          dragged = row;
          event.dataTransfer?.setData("text/plain", row.key);
        });
        item.addEventListener("dragover", event => {
          if (row.template || !dragged || row === dragged || row.locked) return;
          if (dragged.items !== row.items && !accepts(dragged, row)) return;
          event.preventDefault();
          item.classList.add("is-drop-target");
        });
        item.addEventListener("dragleave", () => item.classList.remove("is-drop-target"));
        item.addEventListener("drop", event => {
          event.preventDefault();
          item.classList.remove("is-drop-target");
          if (row.template || !dragged || row.locked) return;
          if (dragged.items === row.items) move(dragged, row.index);
          else relocate(dragged, row);
          dragged = null;
        });
        item.addEventListener("dragend", () => { dragged = null; });
        list.append(item);
      }
      if(!list.childElementCount&&query)list.append(element("li","Không tìm thấy khối phù hợp."));
      return list;
    }

    function draw(message = "") {
      rows = tree();
      const current = rows.find(row => row.key === active) || rows[0];
      active = current?.key;
      if (current?.group) expanded.add(current.group.key);
      const status = element("p", message, "mh-studio-status");
      status.setAttribute("role", "status");
      const scroll = treeHost.querySelector(".mh-studio-list")?.scrollTop || 0;
      container.replaceChildren();
      const search=element("input");
      search.type="search";
      search.placeholder="Tìm khối trên trang";
      search.setAttribute("aria-label","Tìm khối trên trang");
      search.value=treeQuery;
      search.disabled=!rows.length;
      search.oninput=()=>{
        treeQuery=matchName(search.value.trim());
        treeHost.querySelector(".mh-studio-list")?.replaceWith(list());
      };
      treeHost.replaceChildren(picker(),search, rows.length ? list() : hint("Thêm khối đầu tiên để bắt đầu."));
      container.append(status);
      if (current) {
        container.append(settings(current));
        const tree = treeHost.querySelector(".mh-studio-list");
        tree.scrollTop = scroll;
        const row = tree.querySelector("[data-studio-open=true]");
        if (row&&(row.offsetTop < tree.scrollTop || row.offsetTop + row.offsetHeight > tree.scrollTop + tree.clientHeight)) {
          tree.scrollTop = row.offsetTop - tree.clientHeight / 2;
        }
      }
      const unused = Object.entries(state.shared).filter(([ref]) => !instances(ref).length);
      if (unused.length) {
        const library = element("details");
        library.append(element("summary", "Khối chung chưa sử dụng · " + unused.length));
        for (const [ref, block] of unused) {
          library.append(action("Xóa “" + block.name + "” khỏi thư viện", () => {
            if (instances(ref).length || !window.confirm("Xóa khối chưa dùng này khỏi thư viện?")) return;
            delete state.shared[ref];
            save(active, "Đã xóa khỏi thư viện.");
          }));
        }
        container.append(library);
      }
    }
    draw();
  }

  window.MHComponentPanel = Object.freeze({ mount });
})();
