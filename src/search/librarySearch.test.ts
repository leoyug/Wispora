import { archiveIssues } from "@/src/features/digest/issueArchive";
import { matches, rangeIndex, searchWorkbench } from "./workbenchSearch";
import { describe, expect, it } from "vitest";
import type { LibraryItem } from "@/src/domain/inspiration";
import { createIndexSelector, countSearchFacets, createSearchPresentations, getAdjacentSearchPreviewId, highlightSearchText, createLibrarySearchIndex, queryLibraryItems, searchLibrary, selectSearchPreview } from "./librarySearch";

const base = {
  originalUrl: "https://example.com", canonicalUrl: "https://example.com", url: "https://example.com",
  siteHost: "example.com", sourceLabel: "example.com", title: "Grid system", description: "Layout reference",
  descriptionSource: "page" as const, cover: { background: "", foreground: "", label: "", motif: "grid" as const },
  kind: "article" as const, tagIds: [], tags: ["设计"], isFavorite: false, snapshotStatus: "complete" as const,
  aiStatus: "pending" as const, createdAt: 1, updatedAt: 1, savedAt: "刚刚", snapshotText: "正文讨论响应式排版与无障碍设计",
};

describe("searchLibrary", () => {
  const items: LibraryItem[] = [{ ...base, id: "one" }, { ...base, id: "two", title: "Motion", tags: ["动效"], snapshotText: "spring animation" }];
  it("searches title and tags with useful weighting", () => expect([...searchLibrary(items, "Grid")]).toEqual(["one"]));
  it("finds Chinese terms that only exist in snapshot text", () => expect([...searchLibrary(items, "无障碍")]).toEqual(["one"]));
  it("supports English prefixes", () => expect([...searchLibrary(items, "anim")]).toEqual(["two"]));
});

it("filters read articles only when the Read Later constraint applies", () => {
  const items: LibraryItem[] = [
    { ...base, id: "legacy" },
    { ...base, id: "unread", isRead: false },
    { ...base, id: "read", isRead: true },
    { ...base, id: "archived", archivedAt: 2 },
    { ...base, id: "website", kind: "website" },
  ];
  const index = createLibrarySearchIndex(items);
  const options = { query: "Grid", scope: "article", sort: "newest" } as const;
  expect(queryLibraryItems(items, index, { ...options, unreadArticlesOnly: true }).map((item) => item.id)).toEqual(["legacy", "unread"]);
  expect(queryLibraryItems(items, index, options).map((item) => item.id)).toEqual(["legacy", "read", "unread"]);
});

describe("phase two search semantics", () => {
  const items: LibraryItem[] = [
    { ...base, id: "exact", title: "Motion", siteHost: "motion.dev", description: "spring guide", tagIds: ["design", "animation"], tags: ["Design", "Animation"] },
    { ...base, id: "prefix", title: "Motion design toolkit", description: "layout", tagIds: ["design"], tags: ["Design"], createdAt: 20 },
    { ...base, id: "body", title: "Reading", description: "A reference", snapshotText: `${"Earlier text. ".repeat(100)}spring motion with accessible interfaces`, tagIds: ["animation"], tags: ["Animation"] },
    { ...base, id: "archived", title: "Motion", archivedAt: 30, tagIds: ["design", "animation"] },
  ];
  const index = createLibrarySearchIndex(items);
  const options = { query: "motion", scope: "all" as const, fields: ["all"] as const, tagIds: [], sort: "relevance" as const };
  it("prioritizes an exact title and keeps the same keywords in the selected fields only", () => {
    expect(queryLibraryItems(items, index, options)[0]?.id).toBe("exact");
    expect(queryLibraryItems(items, index, { ...options, fields: ["snapshotText"] }).map((item) => item.id)).toEqual(["body"]);
    expect(queryLibraryItems(items, index, { ...options, fields: ["description"] })).toEqual([]);
    expect(queryLibraryItems(items, index, { ...options, query: "spring", fields: ["title-description"] }).map((item) => item.id)).toEqual(["exact"]);
  });
  it("requires all keywords, including matches distributed across fields", () => {
    expect(queryLibraryItems(items, index, { ...options, query: "motion spring" }).map((item) => item.id)).toEqual(["exact", "body"]);
    expect(queryLibraryItems(items, index, { ...options, query: "motion nonexistent" })).toEqual([]);
    expect(queryLibraryItems(items, index, { ...options, query: "motion spring", fields: ["title"] })).toEqual([]);
  });
  it("matches any selected field while requiring every keyword across their union", () => {
    expect(queryLibraryItems(items, index, { ...options, fields: ["title", "description"], query: "motion spring" }).map((item) => item.id)).toEqual(["exact"]);
    expect(queryLibraryItems(items, index, { ...options, fields: ["title", "tags"] }).map((item) => item.id)).toEqual(["exact", "prefix"]);
    expect(queryLibraryItems(items, index, { ...options, fields: ["description", "tags"], query: "spring" }).map((item) => item.id)).toEqual(["exact"]);
    expect(queryLibraryItems(items, index, { ...options, fields: ["title", "description"], query: "motion missing" })).toEqual([]);
  });
  it("keeps tag identity through a rename, and deleted identities continue to constrain results", () => {
    expect(queryLibraryItems(items, index, { ...options, tagIds: ["design", "animation"] }).map((item) => item.id)).toEqual(["exact"]);
    expect(queryLibraryItems(items, index, { ...options, tagIds: ["deleted"] })).toEqual([]);
  });
  it("counts each candidate after other selected tags and excludes archives", () => {
    const counts = countSearchFacets(items, index, { ...options, tagIds: ["design", "animation"] }, ["design", "animation", "missing"]);
    expect([...counts]).toEqual([["design", 1], ["animation", 1], ["missing", 0]]);
    expect(countSearchFacets(items, index, { ...options, tagIds: ["design"] }, ["design"]).get("design")).toBe(2);
  });
  it("does not require a snapshot when the keyword is empty", () => {
    expect(queryLibraryItems(items, index, { ...options, query: "", fields: ["snapshotText"] })).toHaveLength(3);
  });
  it("extracts context around a body match and highlights actual matching text safely", () => {
    const presentation = createSearchPresentations([items[2]!], index, "spring motion", ["snapshotText"]).get("body")!;
    expect(presentation.source).toBe("snapshotText");
    expect(presentation.text).toContain("spring motion");
    expect(presentation.text.length).toBeLessThanOrEqual(162);
    expect(highlightSearchText("İstanbul Widget1", ["widget"])).toContainEqual({ text: "Widget", match: true });
    expect(highlightSearchText("İ🌍", ["i", "🌍"])).toEqual([{ text: "İ🌍", match: true }]);
    expect(highlightSearchText("<script>Motion</script>", ["motion"])).toEqual([{ text: "<script>", match: false }, { text: "Motion", match: true }, { text: "</script>", match: false }]);
    expect(highlightSearchText("Animation", ["anim", "animation"])).toEqual([{ text: "Animation", match: true }]);
  });
  it("generates presentations for at most eight results", () => {
    expect(createSearchPresentations(Array.from({ length: 12 }, (_, n) => ({ ...base, id: `entry-${n}` })), null, "", ["all"]).size).toBe(8);
  });
});

describe("library search results", () => {
  const query = { query: "motion", scope: "all" as const, tags: [], sort: "relevance" as const };
  const items: LibraryItem[] = [
    { ...base, id: "older-title", title: "Motion", description: "Interface references", createdAt: 1, tags: ["交互", "设计"] },
    { ...base, id: "newer-description", title: "Collection", description: "Motion", createdAt: 20, tags: ["设计"], isFavorite: true },
    { ...base, id: "archived", title: "Motion", createdAt: 30, archivedAt: 40 },
  ];
  const index = createLibrarySearchIndex(items);

  it("keeps relevant older titles ahead of newer weak matches and excludes archives", () => {
    expect(queryLibraryItems(items, index, query).map((item) => item.id)).toEqual(["older-title", "newer-description"]);
  });
  it("shares exact scope and all-tag conditions between preview and full results", () => {
    expect(queryLibraryItems(items, index, { ...query, tags: ["交互", "设计"] }).map((item) => item.id)).toEqual(["older-title"]);
    expect(queryLibraryItems(items, index, { ...query, scope: "favorites" }).map((item) => item.id)).toEqual(["newer-description"]);
    expect(queryLibraryItems(items, index, { ...query, scope: "website" })).toEqual([]);
  });
  it("supports explicit date sorting and uses newest for an empty relevance query", () => {
    expect(queryLibraryItems(items, index, { ...query, sort: "newest" }).map((item) => item.id)).toEqual(["newer-description", "older-title"]);
    expect(queryLibraryItems(items, index, { ...query, query: "  " }).map((item) => item.id)).toEqual(["newer-description", "older-title"]);
  });
  it("uses date then stable ID for tied relevance without changing the source array", () => {
    const tied = ["z", "a"].map((id) => ({ ...base, id, title: "Motion" }));
    expect(queryLibraryItems(tied, createLibrarySearchIndex(tied), query).map((item) => item.id)).toEqual(["a", "z"]);
    expect(tied.map((item) => item.id)).toEqual(["z", "a"]);
  });
  it("returns full counts beyond eight preview rows and searches snapshot-only matches", () => {
    const many = Array.from({ length: 12 }, (_, n) => ({ ...base, id: String(n), title: "Example", snapshotText: "motion" }));
    expect(queryLibraryItems(many, createLibrarySearchIndex(many), query)).toHaveLength(12);
  });
  it("distinguishes an unavailable index from zero matches while keeping browsing available", () => {
    expect(() => queryLibraryItems(items, null, query)).toThrow("Local search index unavailable");
    expect(queryLibraryItems(items, null, { ...query, query: "" })).toHaveLength(2);
  });
});

describe("search preview detail navigation", () => {
  const recentItems = (count: number): LibraryItem[] => Array.from({ length: count }, (_, index) => ({
    ...base, id: String.fromCharCode(65 + index), lastOpenedAt: 100 - index,
  }));

  it.each([3, 4])("visits %i recent items in both directions without wrapping or reordering", (count) => {
    const items = recentItems(count);
    const previewIds = selectSearchPreview(items, false).map((item) => item.id);
    for (const [index, id] of previewIds.entries()) {
      items.find((item) => item.id === id)!.lastOpenedAt = 200 + index;
      expect(getAdjacentSearchPreviewId(previewIds, items, id, 1)).toBe(previewIds[index + 1] ?? null);
      expect(getAdjacentSearchPreviewId(previewIds, items, id, -1)).toBe(previewIds[index - 1] ?? null);
    }
  });

  it("continues beyond eight matches and retains the slot of an edited result", () => {
    const items = recentItems(10);
    const ids = items.map(item => item.id);
    const updated = items.filter(item => item.id !== "H");
    expect(getAdjacentSearchPreviewId(ids, updated, "H", 1)).toBe("I");
    expect(getAdjacentSearchPreviewId(ids, updated, "H", -1)).toBe("G");
    expect(getAdjacentSearchPreviewId(ids, updated, "A", -1)).toBeNull();
    expect(getAdjacentSearchPreviewId(ids, updated, "J", 1)).toBeNull();
  });

  it("skips deleted and archived items without changing the remaining preview order", () => {
    const items = recentItems(4);
    const previewIds = selectSearchPreview(items, false).map((item) => item.id);
    const updated = items.filter((item) => item.id !== "B").map((item) => item.id === "C" ? { ...item, archivedAt: 300 } : item);
    expect(getAdjacentSearchPreviewId(previewIds, updated, "A", 1)).toBe("D");
    expect(getAdjacentSearchPreviewId(previewIds, updated, "D", -1)).toBe("A");
  });

  it("returns no destination when the preview or current item is unavailable", () => {
    const items = recentItems(3);
    expect(getAdjacentSearchPreviewId([], items, "A", 1)).toBeNull();
    expect(getAdjacentSearchPreviewId(["A", "B"], [], "A", -1)).toBeNull();
    expect(getAdjacentSearchPreviewId(["A", "B"], items, null, 1)).toBeNull();
    expect(getAdjacentSearchPreviewId(["A", "B"], items, "C", 1)).toBeNull();
  });

  it("stays on the current item when it is the only available preview", () => {
    const items = recentItems(1);
    expect(getAdjacentSearchPreviewId(["A"], items, "A", 1)).toBeNull();
    expect(getAdjacentSearchPreviewId(["A"], items, "A", -1)).toBeNull();
  });
});


describe("date-filtered library search", () => {
  it("includes the previous week's saved items within seven local dates, but excludes older and future items", () => {
    const now = new Date(2026, 9, 28, 14).getTime();
    const start = new Date(2026, 9, 22).getTime();
    const rows = [
      { ...base, id: "start", createdAt: start },
      { ...base, id: "before", createdAt: start - 1 },
      { ...base, id: "friday", createdAt: new Date(2026, 9, 23, 12).getTime() },
      { ...base, id: "now", createdAt: now },
      { ...base, id: "future", createdAt: now + 1 },
    ];
    expect(queryLibraryItems(rows, null, { query: "", scope: "all", timeRange: "week", now, sort: "newest" }).map((item) => item.id)).toEqual(["now", "friday", "start"]);
  });
  it("combines date, content type, tag identity and keywords, with inclusive start and no future dates", () => {
    const now = new Date(2026, 9, 28, 14).getTime();
    const midnight = new Date(2026, 9, 28).getTime();
    const rows = [
      { ...base, id: "start", title: "Motion", kind: "website" as const, tagIds: ["a"], createdAt: midnight },
      { ...base, id: "before", title: "Motion", kind: "website" as const, tagIds: ["a"], createdAt: midnight - 1 },
      { ...base, id: "future", title: "Motion", kind: "website" as const, tagIds: ["a"], createdAt: now + 1 },
      { ...base, id: "other-type", title: "Motion", kind: "article" as const, tagIds: ["a"], createdAt: now },
      { ...base, id: "other-tag", title: "Motion", kind: "website" as const, tagIds: ["b"], createdAt: now },
    ];
    const index = createLibrarySearchIndex(rows);
    expect(queryLibraryItems(rows, index, { query: "motion", scope: "website", tagIds: ["a"], fields: ["title"], timeRange: "today", now, sort: "relevance" }).map((item) => item.id)).toEqual(["start"]);
    expect(queryLibraryItems(rows, index, { query: "", scope: "all", timeRange: "today", now, sort: "newest" }).map((item) => item.id)).toEqual(["other-tag", "other-type", "start"]);
  });
});

it("reuses the index for status writes but updates searchable content and archive membership", () => {
  const item = { ...base, id: "single" };
  const select = createIndexSelector();
  const first = select([item]);
  expect(select([{ ...structuredClone(item), isFavorite: true, isRead: true, updatedAt: 3 }])).toBe(first);
  for (const change of [
    { title: "newterm" }, { description: "newterm" }, { tags: ["newterm"] },
    { siteHost: "newterm" }, { snapshotText: "newterm" },
  ]) {
    expect(select([{ ...item, ...change }]).search("newterm").has(item.id)).toBe(true);
    expect(select([item]).search("newterm").size).toBe(0);
  }
  expect(select([{ ...item, archivedAt: 5 }]).search("").size).toBe(0);
  expect(select([item]).search("").has(item.id)).toBe(true);
});

it("keeps the first prefix hit highlightable across the excerpt boundary", () => {
  const identifier = "Widget" + "a".repeat(170);
  const items = [{ ...base, id: "long", description: "intro ".repeat(50) + identifier }];
  const preview = createSearchPresentations(items, createLibrarySearchIndex(items), "widget", ["description"]).get("long")!;
  expect(highlightSearchText(preview.text, preview.terms)).toContainEqual({ text: identifier, match: true });
});

it("reuses a large library index through repeated star changes and detects removed rows", () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ ...base, id: String(i) }));
  const select = createIndexSelector();
  const index = select(items);
  for (let i = 0; i < 20; i++) {
    items[999] = { ...items[999]!, isFavorite: i % 2 === 0 };
    expect(select(items)).toBe(index);
  }
  expect(select(items.slice(0, -1)).search("Grid").has("999")).toBe(false);
});

describe("workbench search", () => {
  const items: LibraryItem[] = [
    { ...base, id: "one", isFavorite: true, lastOpenedAt: 13 },
    { ...base, id: "two", kind: "website", title: "Grid examples" },
    { ...base, id: "archived", archivedAt: 12 },
  ];
  const index = createLibrarySearchIndex(items);
  const folders = [{ id: "one", name: "Grid", createdAt: 1, updatedAt: 1 }];
  const issues = archiveIssues([{
    kind: "weekly", id: "one", title: "A grid review", introduction: "Weekly report",
    entries: [], retrospective: [], author: "Leo", createdAt: 5, periodStart: 1, periodEnd: 86400001,
  }]);
  const search = (q:string) => searchWorkbench(items, index, folders, issues, () => 2, q, {});
  it("combines all sources with independent keys and ranks exact titles before other matches", () => {
    const results = search("grid");
    expect(results.map(row => row.id)).toEqual(["folder:one", "item:one", "item:two", "digest:one"]);
    expect(results.filter(row => matches(row, rangeIndex("saved")))).toHaveLength(2);
    expect(search("issue 001").map(row => row.id)).toEqual(["digest:one"]);
  });
  it("respects starred, unread article and source scopes and keeps indexed snapshot matches", () => {
    const rows = search("grid");
    for (const scope of ["favorites", "later", "article"] as const)
      expect(rows.filter(row => matches(row, rangeIndex(scope))).map(row => row.id)).toEqual(["item:one"]);
    expect(rows.filter(row => matches(row, rangeIndex("follow")))).toHaveLength(0);
    expect(search("无障碍")).toHaveLength(2);
  });
  it("uses real recency for empty searches and excludes archived content", () => {
    expect(search("").filter(hit => hit.opened).map(hit => hit.id)).toEqual(["item:one"]);
  });
});
