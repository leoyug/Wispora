import {
  isUnreadArticle,
  type LibraryItem,
  type InspirationCollection,
  type LibraryScope,
} from "@/src/domain/inspiration";
import {
  archiveIssues,
  filterIssues,
  issueName,
} from "@/src/features/digest/issueArchive";
import {
  queryLibraryItems,
  createSearchPresentations,
  type LibrarySearchIndex,
} from "./librarySearch";
import { t, tf } from "@/src/i18n/ui";

export const scopes = [
  "all",
  "favorites",
  "later",
  "website",
  "article",
  "follow",
  "collections",
  "digests",
  "saved",
] as const;
export type Range = (typeof scopes)[number];
export const rangeIndex = (s: Range | LibraryScope) =>
  Math.max(
    0,
    scopes.findIndex((v) => v === s),
  );
export type Issue = ReturnType<typeof archiveIssues>[number];
interface Base {
  id: string;
  title: string;
  description: string;
  meta: string;
  opened: number;
}
export type Hit = Base &
  (
    | { k: 3 | 4 | 5; item: LibraryItem }
    | { k: 6; folder: InspirationCollection }
    | { k: 7; issue: Issue }
  );
export function matches(hit: Hit, s: number) {
  if (!s || s === hit.k) return true;
  if (!("item" in hit)) return false;
  return (
    s === 8 ||
    (s === 1 && hit.item.isFavorite) ||
    (s === 2 && isUnreadArticle(hit.item))
  );
}
export function wordsFor(q: string) {
  return [
    ...new Set(q.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)),
  ];
}
export function rank(title: string, query: string) {
  const name = title.trim().toLocaleLowerCase(),
    q = query.trim().toLocaleLowerCase();
  return name === q
    ? 4
    : name.startsWith(q)
      ? 3
      : name.includes(q)
        ? 2
        : wordsFor(q).every((w) => name.includes(w))
          ? 1
          : 0;
}
export function searchWorkbench(
  items: LibraryItem[],
  index: LibrarySearchIndex | null,
  folders: InspirationCollection[],
  issues: Issue[],
  count: (id: string) => number,
  query: string,
  opened: Record<string, number>,
) {
  const q = query.trim();
  const saved =
    q && index
      ? queryLibraryItems(items, index, {
          query: q,
          scope: "all",
          sort: "relevance",
        })
      : items.filter(
          (x) =>
            !x.archivedAt &&
            (!q ||
              wordsFor(q).every((w) =>
                [x.title, x.description, x.siteHost, ...x.tags, x.snapshotText]
                  .join(" ")
                  .toLocaleLowerCase()
                  .includes(w),
              )),
        );
  const snippets =
    q && index ? createSearchPresentations(saved, index, q, ["all"]) : null;
  const rows: Hit[] = saved.map((item) => {
    const snippet = snippets?.get(item.id);
    return {
      item,
      k: item.kind === "website" ? 3 : item.kind === "article" ? 4 : 5,
      id: "item:" + item.id,
      title: item.title,
      description: snippet?.text
        ? (snippet.source === "tags"
            ? t("标签") + " · "
            : snippet.source === "snapshotText"
              ? t("正文") + " · "
              : "") + snippet.text
        : item.description,
      meta: item.siteHost || item.sourceLabel,
      opened: Math.max(item.lastOpenedAt || 0, opened["item:" + item.id] || 0),
    };
  });
  for (const folder of folders) {
    if (q && !rank(folder.name, q)) continue;
    const id = "folder:" + folder.id;
    rows.push({
      k: 6,
      id,
      title: folder.name,
      folder,
      description: "",
      meta: tf("{count} 项收藏", { count: count(folder.id) }),
      opened: opened[id] || 0,
    });
  }
  for (const issue of filterIssues(issues, q)) {
    const id = "digest:" + issue.id;
    rows.push({
      k: 7,
      id,
      title: issue.title,
      issue,
      description: issue.introduction,
      meta: issueName(issue.number) + " · " + issue.date,
      opened: Math.max(issue.digest.readAt || 0, opened[id] || 0),
    });
  }
  // Stable ordering keeps the local index's relevance within each title tier.
  return q
    ? rows
        .map((hit) => ({ hit, score: rank(hit.title, q) }))
        .sort((a, b) => b.score - a.score)
        .map(({ hit }) => hit)
    : rows.sort((a, b) => b.opened - a.opened);
}
