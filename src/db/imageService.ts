import { LocalFiles } from "./localFiles";
import { db } from "./database";
import { clearPreviews, enforceCacheLimit, loadImage, type ImageRequest } from "./previewCache";
import { writeCachePolicy, type CachePolicy } from "@/src/lib/cachePreferences";

export function requestImage(request: ImageRequest, signal?: AbortSignal) {
  return loadImage(db, request, signal);
}
export async function updateCachePolicy(policy: CachePolicy) {
  await writeCachePolicy(policy);
  await enforceCacheLimit(db);
}
export function clearImageCache() {
  return clearPreviews(db);
}
export async function cacheSize() {
  return (await new LocalFiles(db).cacheUsage()).bytes;
}
