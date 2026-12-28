import { expect, it } from "vitest";
import { inspirationItems } from "@/src/data/demo";
import { queryLibraryItems } from "@/src/search/librarySearch";
import { compatibleStatuses, refine, sourceDomain } from "./filterLibrary";

const now = new Date(2026, 11, 22, 10);
const article = {
  ...inspirationItems[0]!,
  id: "a",
  kind: "article" as const,
  siteHost: "notes.example.co.uk",
  createdAt: new Date(2026, 11, 16).getTime(),
  updatedAt: now.getTime(),
  isRead: false,
  isFavorite: true,
  tagIds: [],
};
const other = { ...article, id: "b", kind: "website" as const, createdAt: now.getTime(), updatedAt: now.getTime() - 1000 };
it("combines types, collections, domain, and article status without changing source order", () => {
  const rows = [other, article];
  expect(
    refine(
      rows,
      { kind: ["article", "website"], domain: ["example.co.uk"], folder: ["x", "y"], status: ["未读", "已星标", "没有标签"] },
      [{ id: "m", itemId: "a", collectionId: "y", createdAt: 0 }],
      now,
    ),
  ).toEqual([article]);
  expect(refine(rows, { status: ["未读"] }, [], now)).toEqual([article]);
  expect(sourceDomain({ ...article, siteHost: "a.github.io" })).toBe("a.github.io");
  expect(compatibleStatuses(["已读", "已星标", "未读"])).toEqual(["已星标", "未读"]);
  expect(compatibleStatuses(["未星标", "已星标"])).toEqual(["已星标"]);
  expect(rows).toEqual([other, article]);
});
it("uses local calendar boundaries and includes today in the last seven days", () => {
  const rows = [article, { ...article, createdAt: article.createdAt - 1 }, other];
  expect(refine(rows, { period: ["过去 7 天"] }, [], now)).toEqual([article, other]);
  expect(refine(rows, { period: ["今天"] }, [], now)).toEqual([other]);
});
it("orders by last update independently of save time", () => {
  expect(queryLibraryItems([other, article], null, { query: "", scope: "all", sort: "updated" })).toEqual([article, other]);
});

it("combines multiple date ranges regardless of selection order", () => {
  for (const period of [["今天", "过去 7 天"], ["过去 7 天", "今天"]]) {
    expect(refine([article, other], { period }, [], now)).toEqual([article, other]);
  }
});

it("keeps only saves without manual descriptions or tags in Unprocessed", () => {
  const pending = { ...article, descriptionSource: "ai" as const };
  const rows = [pending, { ...article, descriptionSource: "user" as const }, { ...pending, tagIds: ["tag"] }];
  expect(refine(rows, { status: ["未处理"] }, [])).toEqual([pending]);
});
