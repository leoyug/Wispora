import { describe, expect, it } from "vitest";
import { isSavedItemProcessed, itemMatchesSavedView, resolveDescription } from "./inspiration";

describe("resolveDescription", () => {
  it("never lets page or AI processing overwrite a user description", () => {
    const current = { description: "用户填写的描述", descriptionSource: "user" as const };

    expect(resolveDescription(current, { description: "网页描述", source: "page" })).toBe(current);
    expect(resolveDescription(current, { description: "AI 总结", source: "ai" })).toBe(current);
  });

  it("prefers a page description over an AI summary", () => {
    expect(resolveDescription(
      { description: "AI 总结", descriptionSource: "ai" },
      { description: "网页描述", source: "page" },
    )).toEqual({ description: "网页描述", descriptionSource: "page" });
  });

  it("uses an AI summary only when no description exists", () => {
    expect(resolveDescription(
      { description: "" },
      { description: "  AI 总结  ", source: "ai" },
    )).toEqual({ description: "AI 总结", descriptionSource: "ai" });
  });

  it("allows a description to be updated by the same source", () => {
    expect(resolveDescription(
      { description: "旧的用户描述", descriptionSource: "user" },
      { description: "新的用户描述", source: "user" },
    )).toEqual({ description: "新的用户描述", descriptionSource: "user" });
  });
});

describe("isSavedItemProcessed", () => {
  it("requires either a user description or at least one tag", () => {
    expect(isSavedItemProcessed({ descriptionSource: undefined, tagIds: [] })).toBe(false);
    expect(isSavedItemProcessed({ descriptionSource: "page", tagIds: [] })).toBe(false);
    expect(isSavedItemProcessed({ descriptionSource: "user", tagIds: [] })).toBe(true);
    expect(isSavedItemProcessed({ descriptionSource: undefined, tagIds: ["tag-1"] })).toBe(true);
  });
});

describe("itemMatchesSavedView", () => {
  const item = { archivedAt: undefined, kind: "website" as const, isFavorite: false, descriptionSource: undefined, tagIds: ["design"] };

  it("matches scope and every saved tag, and ignores archived items", () => {
    expect(itemMatchesSavedView(item, { scope: "website", tagIds: ["design"] })).toBe(true);
    expect(itemMatchesSavedView(item, { scope: "article", tagIds: [] })).toBe(false);
    expect(itemMatchesSavedView(item, { scope: "website", tagIds: ["design", "missing"] })).toBe(false);
    expect(itemMatchesSavedView({ ...item, archivedAt: 1 }, { scope: "website", tagIds: [] })).toBe(false);
  });
});
