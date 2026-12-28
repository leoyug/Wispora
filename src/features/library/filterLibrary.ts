import { isSavedItemProcessed } from "@/src/domain/inspiration";
import { getDomain } from "tldts";
import type { LibraryItem, CollectionMembership } from "@/src/domain/inspiration";

export type FiltersState = Record<string, string[]>;
export const statuses = ["已星标", "未星标", "没有标签", "未处理", "未读", "已读"];
export const dates = ["今天", "过去 7 天", "过去 30 天", "今年"];
export const sourceDomain = (item: LibraryItem) => getDomain(item.siteHost, { allowPrivateDomains: true }) ?? item.siteHost;

const opposite: Record<string, string> = { 已星标: "未星标", 未星标: "已星标", 已读: "未读", 未读: "已读" };
export function compatibleStatuses(values: string[]) {
  const excluded = opposite[values.at(-1) ?? ""];
  return values.filter((value) => value !== excluded);
}
function matchesStatus(item: LibraryItem, status: string) {
  switch (status) {
    case "已星标":
      return item.isFavorite;
    case "未星标":
      return !item.isFavorite;
    case "未处理":
      return !isSavedItemProcessed(item);
    case "没有标签":
      return !item.tagIds.length;
    case "已读":
      return item.kind === "article" && item.isRead;
    case "未读":
      return item.kind === "article" && !item.isRead;
    default:
      return true;
  }
}
// Calendar days use local midnight, including across daylight saving changes.
export function refine(rows: LibraryItem[], filters: FiltersState, memberships: CollectionMembership[], now = new Date()) {
  const { kind, folder, domain, period, status } = filters;
  if (![kind, folder, domain, period, status].some((values) => values?.length)) return rows;
  const members = folder?.length
    ? new Set(memberships.filter((m) => folder.includes(m.collectionId)).map((m) => m.itemId))
    : null;
  const dayOffset: Record<string, number> = { 今天: 0, "过去 7 天": 6, "过去 30 天": 29 };
  // All periods end at now, so their union starts at the earliest boundary.
  let since: number | undefined;
  for (const range of period ?? []) {
    const days = dayOffset[range];
    if (range !== "今年" && !Number.isFinite(days)) continue;
    const start = range === "今年"
      ? new Date(now.getFullYear(), 0, 1)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days!);
    since = Math.min(since ?? Infinity, start.getTime());
  }
  return rows.filter(
    (item) =>
      (!kind?.length || kind.includes(item.kind)) &&
      (!members || members.has(item.id)) &&
      (!domain?.length || domain.includes(sourceDomain(item))) &&
      (since === undefined || (item.createdAt >= since && item.createdAt <= now.getTime())) &&
      (!status?.length || status.every((value) => matchesStatus(item, value))),
  );
}
