"use strict";

(() => {
  const key = "minh-hai-staging-media-v1";
  const pattern = /^assets\/products\/draft-[a-f0-9]{64}\.(png|jpg|webp)$/;
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved?.versions)) return saved.versions;
      return saved?.base && Array.isArray(saved.images) ? [saved] : [];
    }
    catch { return []; }
  }
  function list(base) {
    return read().find(version => version.base === base)?.images || [];
  }
  function capture(base) {
    return {images:list(base),removeMedia:removals(base)};
  }
  function validCapture(value) {
    return Boolean(value&&Array.isArray(value.images)&&value.images.length<=2&&
      value.images.every(image=>pattern.exec(image.path)?.[1]===image.extension&&
        typeof image.contents==="string"&&image.contents.length<=1398104&&/^[A-Za-z0-9+/]+={0,2}$/.test(image.contents))&&
      Array.isArray(value.removeMedia)&&value.removeMedia.length<=18&&
      value.removeMedia.every(path=>typeof path==="string"&&path.length<=180));
  }
  function imageURL(path,source) {
    if (typeof path !== "string") return "";
    const normalized = path.replace(/^\//, "");
    const match = pattern.exec(normalized);
    if (!match) return "";
    const image = (source||read().flatMap(version => version.images)).find(record => record.path === normalized);
    if (!image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.contents)) return "";
    return "data:image/" + (match[1] === "jpg" ? "jpeg" : match[1]) + ";base64," + image.contents;
  }
  const removalKey = key + "-remove";
  function removals(base) {
    try {
      const saved = JSON.parse(localStorage.getItem(removalKey));
      const entry=Array.isArray(saved)?saved.find(item=>item.base===base):saved;
      return entry?.base === base && Array.isArray(entry.paths) ? entry.paths : [];
    } catch { return []; }
  }
  function toggleRemoval(base,path) {
    const paths = new Set(removals(base));
    if (paths.has(path)) paths.delete(path);
    else paths.add(path);
    const saved=JSON.parse(localStorage.getItem(removalKey)||"null");
    const revisions=(Array.isArray(saved)?saved:saved?[saved]:[]).filter(item=>item.base!==base);
    if (paths.size) revisions.push({base,paths:[...paths]});
    localStorage.setItem(removalKey,JSON.stringify(revisions));
  }
  function forPayload(payload,captured) {
    const values = new Set();
    function visit(value) {
      if (typeof value === "string") values.add(value.replace(/^\//, ""));
      else if (value && typeof value === "object") Object.values(value).forEach(visit);
    }
    visit(payload);
    const media = (captured?.images||list(payload.base)).filter(image => values.has(image.path))
      .map(({ extension, contents }) => ({ extension, contents }));
    if (media.length) payload.media = media;
    const removeMedia = captured?.removeMedia||removals(payload.base);
    if (removeMedia.length) payload.removeMedia = removeMedia;
    return payload;
  }
  async function upload(file, base) {
    const extension = /\.(png|jpe?g|webp)$/i.exec(file.name)?.[1].toLowerCase().replace("jpeg", "jpg");
    if (!extension || file.size > 1048576 || file.size === 0)
      throw new Error("Chọn ảnh PNG, JPEG hoặc WebP, tối đa 1 MiB.");
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(new Error("Không đọc được ảnh đã chọn."));
      reader.readAsDataURL(file);
    });
    const entry = { extension, contents: encoded };
    const response = await fetch("/api/workspace/media/check", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base, media: [entry] }), redirect: "error"
    });
    const result = await response.json();
    if (!response.ok || result.base !== base || !pattern.test(result.path || ""))
      throw new Error(result.message || "Ảnh chưa được xác nhận.");
    if (!result.existing) {
      const images = list(base);
      if (!images.some(image => image.path === result.path)) {
        if (images.length >= 2) throw new Error("Mỗi SHA gốc hỗ trợ tối đa hai ảnh mới.");
        try {
          const versions = read().filter(version => version.base !== base);
          versions.push({ base, images: [...images, { ...entry, path: result.path, name: file.name }] });
          localStorage.setItem(key, JSON.stringify({ versions }));
        } catch { throw new Error("Trình duyệt không còn chỗ để lưu ảnh nháp."); }
      }
    }
    return result.path;
  }
  window.MHMediaDraft = Object.freeze({ list, imageURL, forPayload, upload, removals, toggleRemoval, capture, validCapture });
})();
