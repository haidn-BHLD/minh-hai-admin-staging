// Keep the original primary category as the input to the legacy product URL.
export function productCategoryKeys(product) {
  const additional = Array.isArray(product.categories) ? product.categories : [];
  return [...new Set([product.category, ...additional]
    .filter(key => typeof key === "string" && key.trim())
    .map(key => key.trim()))];
}

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function catalogSlug(value) {
  return String(value ?? "").toLowerCase().replace(/đ/g, "d")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function legacyProductSlug(product) {
  const name = catalogSlug(product.name) || "san-pham";
  let hash = 2166136261;
  for (const character of `${product.name}|${product.brand}|${product.category}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return `${name}-${(hash >>> 0).toString(36).slice(0, 5)}`;
}

export function productSlug(product) {
  return clean(product.slug) || legacyProductSlug(product);
}

export function productSlugAliases(product) {
  const former = Array.isArray(product.previous_slugs) ? product.previous_slugs.map(clean) : [];
  return [...new Set([legacyProductSlug(product), ...former].filter(Boolean))];
}

export function preserveProductURL(previous, next) {
  if (!previous) return next;
  const formerSlug = productSlug(previous);
  const slug = clean(next.slug) || formerSlug;
  const aliases = new Set([...productSlugAliases(previous), formerSlug,
    ...(Array.isArray(next.previous_slugs) ? next.previous_slugs : [])]);
  aliases.delete(slug);
  return { ...next, slug, ...(aliases.size || next.previous_slugs ? { previous_slugs: [...aliases] } : {}) };
}

// Legacy records acquire the same identity in the editor and the published catalog.
// The first save persists it. New records receive independent IDs at creation.
export function catalogId(kind, record) {
  return clean(record.id) || (kind === "products" ? `product-${productSlug(record)}` : `category-${record.key}`);
}

export function normalizeCatalogEntries(kind, entries, previousEntries = []) {
  const products = kind === "products";
  if (!products && kind !== "categories") throw new Error("Loại dữ liệu không hợp lệ.");
  const keyFor = products ? productSlug : item => clean(item.key);
  const previousById = new Map(previousEntries.map(item => [catalogId(kind, item), item]));
  const previousByKey = new Map(previousEntries.map(item => [keyFor(item), item]));
  const ids = new Set(), keys = new Set(), urls = new Set();
  const result = entries.map(entry => {
    const previous = clean(entry.id) ? previousById.get(entry.id) : previousByKey.get(keyFor(entry));
    const id = catalogId(kind, previous || entry);
    if (ids.has(id)) throw new Error("Hai bản ghi trùng định danh. Hãy dùng chức năng nhân bản để tạo bản riêng.");
    ids.add(id);
    const item = { ...entry, id };
    if (products) {
      const product = preserveProductURL(previous, item);
      product.slug = productSlug(product);
      for (const url of new Set([product.slug, ...productSlugAliases(product)])) {
        if (urls.has(url)) throw new Error(`Đường dẫn sản phẩm đã được dùng: ${url}.`);
        urls.add(url);
      }
      return product;
    }
    if (!item.key || item.key === "all" || keys.has(item.key)) throw new Error("Mã danh mục còn trống, trùng hoặc dành cho bộ lọc Tất cả.");
    if (previous && previous.key !== item.key) throw new Error("Không đổi mã danh mục đã lưu. Hãy chỉnh tên hiển thị.");
    keys.add(item.key);
    if (!item.path && !clean(item.slug)) item.slug = catalogSlug(previous?.slug || previous?.name || item.name) || item.key;
    const url = clean(item.path).replace(/^\/+|\/+$/g, "") || `danh-muc/${catalogSlug(item.slug)}`;
    if (urls.has(url)) throw new Error(`Đường dẫn danh mục đã được dùng: ${url}.`);
    urls.add(url);
    return item;
  });
  if (!products) {
    const parents = new Map(result.map(item => [item.key, item.parent]));
    for (const item of result) {
      const seen = new Set([item.key]);
      for (let parent = item.parent; parent; parent = parents.get(parent)) {
        if (!parents.has(parent) || seen.has(parent)) throw new Error(`Nhóm cha không hợp lệ cho danh mục ${item.name}.`);
        seen.add(parent);
      }
    }
  }
  return result;
}

export function catalogImageURL(value, root) {
  const path = clean(value);
  const draft = globalThis.MHData?.draftImage?.(path);
  if (draft) return draft;
  if (!path || path.startsWith("//") || /[\\\x00-\x1f]/.test(path)) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/")) return globalThis.document?.body.hasAttribute("data-published") ? root + path.slice(1) : path;
  if (/^[a-z][a-z\d+.-]*:/i.test(path)) return "";
  return root + path.replace(/^\.\//, "");
}

export function categoryUsage(categoryKey, products, categories) {
  return {
    products: products.filter(product => productCategoryKeys(product).includes(categoryKey)).length,
    children: categories.filter(category => category.parent === categoryKey).length,
  };
}

export function categoryParentOptions(categoryKey, categories) {
  if (!categoryKey) return categories;
  const children = new Map();
  for (const category of categories) {
    if (!category.parent) continue;
    const linked = children.get(category.parent) || [];
    linked.push(category.key);
    children.set(category.parent, linked);
  }
  const excluded = new Set([categoryKey]);
  for (const key of excluded) {
    for (const child of children.get(key) || []) excluded.add(child);
  }
  return categories.filter(category => !excluded.has(category.key));
}

export function moveCategory(categories, fromKey, toKey) {
  const from = categories.findIndex(category => category.key === fromKey);
  const to = categories.findIndex(category => category.key === toKey);
  if (from < 0 || to < 0 || from === to) return categories;
  const next = [...categories];
  const [category] = next.splice(from, 1);
  next.splice(to, 0, category);
  return next;
}

export function duplicateProductDraft(product, products) {
  const draft = structuredClone(product);
  for (const field of ["id", "sku", "slug", "previous_slugs", "seo", "canonical"]) delete draft[field];
  const occupied = new Set(products.flatMap(item => [productSlug(item), ...productSlugAliases(item)]));
  let number = 2;
  draft.name = `${product.name} (bản sao)`;
  while (occupied.has(productSlug(draft))) {
    draft.name = `${product.name} (bản sao ${number++})`;
  }
  return draft;
}

// Existing product labels and URLs remain valid when a profile is added.
export function brandProfile(product, profiles = []) {
  if (product.brand_id) return profiles.find(profile => profile.id === product.brand_id);
  const key = value => String(value || "").trim().normalize("NFC").toLocaleLowerCase("vi");
  const wanted = key(product.brand);
  return wanted && profiles.find(profile => [profile.name, ...(profile.aliases || [])].some(name => key(name) === wanted));
}

export function profileLabel(product, profiles) {
  return brandProfile(product, profiles)?.name || String(product.brand || "").trim();
}

// Compare records by their stable identity. A conflict never returns a draft
// ready to save, so the original remains available for manual reconciliation.
export function reconcileCatalog(base, draft, live) {
  const conflicts=[], catalog={};
  const stable=value=>value===undefined?"":JSON.stringify(value,(_key,item)=>
    item&&typeof item==="object"&&!Array.isArray(item)
      ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
  for(const kind of ["products","categories"]){
    const [before,edited,current]=[base,draft,live].map(value=>normalizeCatalogEntries(kind,value[kind]));
    const identify=item=>catalogId(kind,item);
    const maps=[before,edited,current].map(items=>new Map(items.map(item=>[identify(item),item])));
    const [original,local,remote]=maps;
    const selected=new Map();
    for(const id of new Set([...original.keys(),...local.keys(),...remote.keys()])){
      const old=original.get(id), a=local.get(id), b=remote.get(id);
      if(stable(a)===stable(old)) selected.set(id,b);
      else if(stable(b)===stable(old)||stable(a)===stable(b)) selected.set(id,a);
      else conflicts.push({kind,id,name:a?.name||b?.name||old?.name||id});
    }
    const common=before.map(identify).filter(id=>local.has(id)&&remote.has(id));
    const order=items=>items.map(identify).filter(id=>common.includes(id)).join("\n");
    const localMoved=order(edited)!==common.join("\n");
    const remoteMoved=order(current)!==common.join("\n");
    if(localMoved&&remoteMoved&&order(edited)!==order(current)){
      conflicts.push({kind,id:"order",name:"Thứ tự bản ghi"});
    }
    const orderOfIDs=[...new Set([...(localMoved?edited:current).map(identify),...current.map(identify),...edited.map(identify)])];
    catalog[kind]=orderOfIDs.map(id=>selected.get(id)).filter(Boolean);
  }
  return {catalog:conflicts.length?null:catalog,conflicts};
}

const spreadsheetColumns=["id","sku","name","category","brand","description"];

export function exportProductTable(products) {
  const quote=value=>{
    let text=String(value??"");
    if(/^[\s]*[=+@-]|^'/.test(text))text="'"+text;
    return '"' + text.replaceAll('"','""') + '"';
  };
  return "\uFEFF"+spreadsheetColumns.join(",")+"\r\n"+products.map(product=>
    spreadsheetColumns.map(column=>quote(product[column])).join(",")).join("\r\n")+"\r\n";
}

export function readProductTable(raw) {
  if(typeof raw!=="string"||raw.length>200000)throw new Error("Bảng sản phẩm vượt kích thước được hỗ trợ.");
  const text=raw.replace(/^\uFEFF/,"");
  const rows=[];
  let row=[],value="",quoted=false,closed=false;
  for(let index=0;index<=text.length;index++){
    const char=text[index];
    if(quoted){
      if(char===undefined)throw new Error("Một ô chưa đóng dấu ngoặc kép.");
      if(char==='"'){
        if(text[index+1]==='"'){value+='"';index++;}
        else{quoted=false;closed=true;}
      }else value+=char;
      continue;
    }
    if(char===","||char==="\n"||char==="\r"||char===undefined){
      row.push(value);
      value="";closed=false;
      if(char!==","){
        if(row.some(Boolean))rows.push(row);
        row=[];
        if(char==="\r"&&text[index+1]==="\n")index++;
        if(rows.length>201)throw new Error("Chỉ nhập tối đa 200 sản phẩm mỗi lần.");
      }
      continue;
    }
    if(closed||(char==='"'&&value!==""))throw new Error("Dấu ngoặc kép trong CSV không hợp lệ.");
    if(char==='"')quoted=true;
    else value+=char;
  }
  if(rows.shift()?.join(",")!==spreadsheetColumns.join(","))throw new Error("Dùng bảng mẫu từ nút Tải bảng CSV.");
  return rows.map((fields,i)=>{
    if(fields.length!==spreadsheetColumns.length)throw new Error("Dòng "+(i+2)+" không đủ cột.");
    return Object.fromEntries(spreadsheetColumns.map((key,index)=>{
      const field=fields[index].trim();
      return [key,/^'(?:'|\s*[=+@-])/.test(field)?field.slice(1):field];
    }));
  });
}
