import { describe, it, expect } from "vitest";
import { digestOptions, defaultDigestOptions } from "@/src/domain/digestOptions";
import { applyLocalPreferences } from "@/src/domain/localEdition";
import type { ContentDigest, DigestEntry } from "@/src/domain/digest";
import { normalizeDigestSchedule } from "./digestPreferences";
import { readingGroups } from "./editionView";
import { anchors, indexName } from "./ReadingIndex";
function entry(id: string): DigestEntry {
  return {
    id,
    title: id,
    kind: "website",
    url: "https://example.com/" + id,
    siteHost: "example.com",
    description: "text ".repeat(30),
    tags: [],
    createdAt: 1,
    cover: { label: id, background: "", foreground: "", motif: "type" },
  };
}
const digest: ContentDigest = {
  id: "weekly",
  title: "original",
  introduction: "intro",
  author: "Leo",
  kind: "weekly",
  periodStart: 1,
  periodEnd: 2,
  createdAt: 2,
  entries: [entry("pen"), entry("ink")],
  retrospective: [entry("paper")],
};
describe("digest preferences and reader", () => {
  it("keeps old schedules without granting access to AI", () => {
    expect(normalizeDigestSchedule({ frequency: "daily", since: 12 })).toEqual({ frequency: "daily", since: 12 });
    expect(normalizeDigestSchedule({ frequency: "off" }).frequency).toBe("off");
    expect(digestOptions.parse({ ai: "true", vision: 1, kinds: [] })).toEqual(defaultDigestOptions);
    expect(defaultDigestOptions.ai).toBe(false);
    expect(defaultDigestOptions.vision).toBe(false);
  });
  it("applies language, style, length and focus without rewriting the saved snapshot", () => {
    const result = applyLocalPreferences(
      digest,
      { ...defaultDigestOptions, style: "art", length: "brief", focus: "ink", language: "en" },
      false,
    );
    expect(result.entries[0]?.id).toBe("ink");
    expect(result.entries[0]?.description.length).toBeLessThan(81);
    expect(result.coverStyle).toBe("art");
    expect(result.introduction).toContain("ink");
    expect(digest.entries[0]?.id).toBe("pen");
    expect(digest.entries[0]?.description).toHaveLength(150);
  });
  it("adds a reading suggestion only for matching saves and preserves neutral copy", () => {
    const options = { ...defaultDigestOptions, focus: "Ink" };
    const result = applyLocalPreferences(digest, options, true);
    expect(result.entries[0]?.description).toContain("interest in Ink");
    expect(result.entries[1]?.description).toBe(digest.entries[0]?.description);
    expect(applyLocalPreferences(digest, { ...options, voice: "neutral" }, true).entries[0]?.description).toBe(
      digest.entries[1]?.description,
    );
  });
  it("keeps article order, resolves references and collapses further reading in the index", () => {
    const groups = readingGroups({
      ...digest,
      editorial: {
        language: "en",
        length: "standard",
        groups: [
          {
            title: "Tools",
            items: [
              { entryId: "ink", level: "title", related: { entryId: "paper", reason: "same topic" } },
              { entryId: "pen", level: "title" },
            ],
          },
        ],
      },
    });
    expect(anchors(groups).map((r) => r.id)).toEqual(["group-0", "entry-ink"]);
    expect(anchors(groups, true).at(-1)).toMatchObject({ id: "closing", group: true });
    expect(groups[0]?.items[0]?.related?.entry.name).toBe("paper");
  });
  it("does not turn unsafe URLs from older editions into links", () => {
    const groups = readingGroups({ ...digest, entries: [{ ...entry("test"), url: "javascript:alert(1)" }] });
    expect(groups[0]?.items[0]?.url).toBeUndefined();
  });
});

it("keeps product names on either side of a long title in the reading index", () => {
  expect(indexName("Discover and Share the Best UI/UX Tools & Resources | UI root")).toBe("UI root");
  expect(indexName("Search animated SVG icons – Kubai Icons")).toBe("Kubai Icons");
  expect(indexName("Detent UI: React Components for shadcn and AI Apps")).toBe("Detent UI");
  expect(indexName("Aave 101 – Aave Docs")).toBe("Aave 101");
});

it("lists every title-only save in the paper index without merging anchors", () => {
  const items = ["a", "b"].map(id => ({ id, name: id, level: "source" }));
  expect(anchors([{ title: "Group", items }], false, true).map(r => r.label)).toEqual(["Group", "a", "b"]);
});

it("persists a custom item prompt and restores the default on empty input", () => {
  expect(digestOptions.parse({ itemPrompt: "  一句话  " }).itemPrompt).toBe("一句话");
  expect(digestOptions.parse({ itemPrompt: " " }).itemPrompt).toBeUndefined();
});
