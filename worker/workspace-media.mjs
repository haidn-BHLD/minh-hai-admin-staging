import { validateMedia, maxMedia } from "../lib/media.mjs";
import { check } from "../lib/snapshot.mjs";

export const encodedMediaLimit = Math.ceil(maxMedia / 3) * 4;
const extensions = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

export async function workspaceImage(entry) {
  check(entry && Object.keys(entry).length === 2 && Object.hasOwn(extensions, entry.extension) &&
    typeof entry.contents === "string" && entry.contents.length <= encodedMediaLimit &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(entry.contents), "Dữ liệu ảnh không hợp lệ.");
  const bytes = Uint8Array.from(atob(entry.contents), character => character.charCodeAt(0));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, value => value.toString(16).padStart(2, "0")).join("");
  const path = "assets/products/draft-" + hash + "." + entry.extension;
  await validateMedia(path, bytes);
  return { path, bytes, type: extensions[entry.extension] };
}
