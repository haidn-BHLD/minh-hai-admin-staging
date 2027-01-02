import { catalogId, catalogSlug, productSlug, productSlugAliases } from './catalog-model.mjs';

const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reserved = new Set(['constructor', 'prototype', '__proto__']);
const routes = new Set(['admin', 'assets', 'data', 'danh-muc', 'san-pham', 'thuong-hieu', 'scripts', 'design-previews']);

function check(ok, message = 'Cấu trúc danh mục hoặc sản phẩm không hợp lệ') {
  if (!ok) throw new Error(message);
}

const text = (max, required = false) => value => {
  check(typeof value === 'string' && value.length <= max && (!required || value.trim().length));
};
const oneOf = (...choices) => value => check(choices.includes(value));
const flag = oneOf(true, false);
const code = max => value => {
  text(max, true)(value);
  check(segment.test(value) && !reserved.has(value), 'Mã hoặc slug không hợp lệ');
};
const key = code(80);
const slug = code(240);
const optional = test => value => { if (value !== '') test(value); };
const record = fields => value => {
  check(value && typeof value === 'object' && !Array.isArray(value));
  for (const [field, entry] of Object.entries(value)) {
    check(Object.hasOwn(fields, field), 'Trường dữ liệu không được hỗ trợ');
    fields[field](entry);
  }
};
const list = (max, test, unique = false) => values => {
  check(Array.isArray(values) && values.length <= max);
  if (unique) check(new Set(values).size === values.length, 'Danh sách có giá trị trùng');
  for (const value of values) test(value);
};

function schemas(ctx) {
  const media = path => {
    text(1024, true)(path);
    check(ctx.media(path) !== false, 'Ảnh không hợp lệ');
  };
  const image = optional(media);
  const focal=value=>check(Number.isInteger(value)&&value>=0&&value<=100,"Điểm lấy nét ngoài phạm vi.");
  const frame=record({fit:oneOf("cover","contain"),ratio:oneOf("1:1","4:3","3:2","16:9"),x:focal,y:focal});
  const common = {
    id: value => {
      text(256, true)(value);
      check(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value) && !reserved.has(value), 'Định danh không hợp lệ');
    },
    name: text(200, true), visible: flag, slug: optional(slug), image, image_alt: text(500), image_frame:frame,
    description: text(5000), seo: record({ title: text(250), description: text(1000), image, alt: text(500) })
  };
  const gallery = record({ image: media, alt: text(500), image_alt: text(500), frame });
  const spec = record({ label: text(160, true), value: text(1000, true) });
  return {
    category: record({
      ...common, key, parent: optional(key), filter: text(120), glyph: text(60), type_label: text(80),
      type: oneOf('', 'product', 'collection', 'industry', 'environment', 'purpose', 'custom'),
      visual: oneOf('', 'visual-blue', 'visual-green', 'visual-orange', 'visual-red', 'visual-purple',
        'visual-cyan', 'visual-dark', 'visual-yellow'),
      placements: record({ home: flag, menu: flag, filter: flag }),
      path: optional(path => {
        text(241, true)(path);
        const route = path.replace(/\/$/, '');
        slug(route);
        check(!routes.has(route) && ctx.url(path) !== false, 'Đường dẫn danh mục không hợp lệ');
      })
    }),
    product: record({
      ...common, detail_image_frame:frame, brand: text(160, true), brand_id: value=>check(typeof value==="string"&&/^brand-[a-z0-9-]{1,72}$/.test(value)), sku: text(100), category: key, categories: list(100, key, true),
      previous_slugs: list(100, slug, true), contact_note: text(1000), details: text(30000),
      gallery: list(50, item => {
        if (typeof item === 'string') media(item);
        else { gallery(item); check(Object.hasOwn(item, 'image')); }
      }),
      specifications: list(100, item => {
        spec(item);
        check(Object.hasOwn(item, 'label') && Object.hasOwn(item, 'value'));
      })
    })
  };
}

function categoryRoute(item) {
  return item.path?.replace(/\/$/, '') || 'danh-muc/' + (item.slug || catalogSlug(item.name) || item.key);
}

function productRoutes(item) {
  return new Set([productSlug(item), ...productSlugAliases(item)]);
}

// Validate the submitted snapshot without normalizing or mutating it. Use the
// same derived identities as Workspace for rows predating persisted IDs.
export function validateCatalog(products, categories, ctx, previous) {
  const schema = schemas(ctx);
  const old = new Map(), owners = new Map();
  for (const kind of ['categories', 'products']) {
    for (const row of previous?.[kind] || []) {
      const id = catalogId(kind, row);
      old.set(id, { kind, row });
      const refs = kind === 'categories' ? [row.key, categoryRoute(row)] : productRoutes(row);
      for (const ref of refs) owners.set(kind + ':' + ref, id);
    }
  }

  const ids = new Set(), keys = new Set(), paths = new Set(), slugs = new Set();
  function identity(kind, row) {
    const id = catalogId(kind, row);
    check(!ids.has(id), 'Định danh bị trùng');
    ids.add(id);
    const prior = old.get(id);
    check(!prior || prior.kind === kind, 'Không được chuyển loại bản ghi');
    check(!previous || (prior && !prior.row.id) || row.id, 'Thiếu định danh ổn định');
    return { id, before: prior?.row };
  }
  function reserve(set, kind, address, id) {
    const owner = owners.get(kind + ':' + address);
    check(!set.has(address) && (!owner || owner === id), 'Trùng mã hoặc thay đổi chủ sở hữu đường dẫn');
    set.add(address);
  }

  const parents = new Map();
  list(500, item => {
    schema.category(item);
    check(item.key && item.key !== 'all' && item.name);
    if (item.type === 'custom') check(item.type_label?.trim(), 'Thiếu tên loại danh mục');
    const { id, before } = identity('categories', item);
    const path = categoryRoute(item);
    if (before) check(before.key === item.key && categoryRoute(before) === path, 'Không được đổi mã hoặc đường dẫn danh mục');
    reserve(keys, 'categories', item.key, id);
    reserve(paths, 'categories', path, id);
    parents.set(item.key, item.parent);
  })(categories);

  const checked = new Set();
  for (const start of keys) {
    const seen = new Set();
    for (let parent = start; parent && !checked.has(parent); parent = parents.get(parent)) {
      check(keys.has(parent) && !seen.has(parent), 'Nhóm cha không tồn tại hoặc tạo vòng lặp');
      seen.add(parent);
    }
    for (const key of seen) checked.add(key);
  }

  list(5000, item => {
    schema.product(item);
    check(item.name && item.brand && keys.has(item.category), 'Thiếu thông tin hoặc danh mục chính');
    for (const additional of item.categories || []) {
      check(keys.has(additional) && additional !== item.category, 'Danh mục phụ không hợp lệ');
    }
    const { id, before } = identity('products', item);
    const refs = productRoutes(item);
    check(!item.previous_slugs?.includes(productSlug(item)), 'Slug chính bị lặp trong đường dẫn cũ');
    if (before) {
      for (const ref of productRoutes(before)) check(refs.has(ref), 'Thiếu đường dẫn sản phẩm đã dùng');
    }
    for (const ref of refs) {
      slug(ref);
      reserve(slugs, 'products', ref, id);
    }
  })(products);
  return { categories: keys, products: slugs };
}
