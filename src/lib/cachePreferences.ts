export const limits = ["200", "500", "1024", "2048", "unlimited"] as const;
export type CachePolicy = { automatic: boolean; limit: typeof limits[number] };
export const defaultPolicy: CachePolicy = { automatic: true, limit: "500" };
const key = "wispora.cache";
const extension = () => typeof browser !== "undefined" && browser.runtime?.id;
export function maxBytes(policy: CachePolicy) {
  return !policy.automatic || policy.limit === "unlimited" ? Infinity : Number(policy.limit) * 1024 ** 2;
}
export async function readCachePolicy(): Promise<CachePolicy> {
  try {
    const value = extension() ? (await browser.storage.local.get(key))[key] : JSON.parse(localStorage.getItem(key) ?? "null");
    if (value && typeof value.automatic === "boolean" && limits.includes(value.limit)) return value;
  } catch { /* Keep cache management available without preference storage. */ }
  return defaultPolicy;
}
export async function writeCachePolicy(value: CachePolicy) {
  if (extension()) await browser.storage.local.set({ [key]: value });
  else localStorage.setItem(key, JSON.stringify(value));
}
