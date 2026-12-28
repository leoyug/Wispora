import { expect, it } from "vitest";
import { assembleDigest, digestInstruction, digestResponseFormat } from "./digestEngine";
import { defaultDigestOptions as options } from "@/src/domain/digestOptions";
import type { ContentDigest, DigestEntry } from "@/src/domain/digest";
import { archiveIssues, representativeProduct } from "@/src/features/digest/issueArchive";
import { readingGroups } from "@/src/features/digest/editionView";

const entry = (id: string): DigestEntry => ({
  id,
  title: id,
  url: "https://example.org/" + id,
  description: "Original",
  kind: "article",
  siteHost: "example.org",
  createdAt: 1,
  cover: { label: id, motif: "type", background: "", foreground: "" },
  tags: [],
});
const issue = { entries: [entry("alpha"), entry("beta")], retrospective: [entry("old")] } as ContentDigest;
const pick = {
  source: "C1",
  level: "feature",
  comment: "Compare its grid spacing.",
  related: { source: "P1", reason: "Earlier grid study" },
};
const link = { source: "C2", level: "title", comment: null, related: null };
it("keeps editorial notes on further reading entries", () => {
  const note = { ...link, comment: "Compare the two spacing scales." };
  const result = assembleDigest(reply([pick, note]), issue, options, "en")!;
  expect(readingGroups(result)[0]?.items[1]).toMatchObject({ level: "source", comment: note.comment });
});

function reply(items: unknown[]) {
  return JSON.stringify({
    title: "Layout",
    introduction: "Two studies",
    closing: "Try a smaller grid.",
    groups: [{ title: "Grids", summary: "Both explore spacing.", items }],
  });
}
it("binds each group summary to local sources, preserving order and using local descriptions for older notes", () => {
  const result = assembleDigest("```json\n" + reply([link, pick]) + "\n```", issue, options, "en")!;
  expect(result.editorial?.closing).toBe("Try a smaller grid.");
  expect(readingGroups(result)).toMatchObject([
    {
      showCitations: true,
      items: [
        { id: "beta", comment: "Original", url: "https://example.org/beta" },
        { id: "alpha", comment: pick.comment, related: { entry: { id: "old" } } },
      ],
    },
  ]);
  expect(assembleDigest(reply([pick, link]), issue, { ...options, includePast: false }, "en")).toBeNull();
});
it.each(
  [
    [pick],
    [pick, pick],
    [pick, { ...link, source: "P1" }],
    [pick, { ...link, source: "alpha" }],
    [pick, { ...link, source: "C3" }],
    [{ ...pick, related: { source: "P9", reason: "test" } }, link],
    [{ ...pick, comment: null }, link],
    [{ ...pick, comment: "可与 C1 搭配检查。" }, link],
    [{ ...pick, comment: "对照P1的网格。" }, link],
    [pick, { ...link, url: "https://other.example" }],
    [{ ...pick, comment: "https://other.example" }, link],
  ].map((items) => ({ items })),
)("rejects omitted, forged, duplicated or unsupported citations %#", ({ items }) => {
  expect(assembleDigest(reply(items), issue, options, "en")).toBeNull();
});
it("supports provider-specific structured output and length, language, tone controls", () => {
  expect(digestResponseFormat("schema")).toMatchObject({
    json_schema: { strict: true, schema: { additionalProperties: false } },
  });
  expect(digestResponseFormat()).toEqual({ type: "json_object" });
  expect(digestResponseFormat("prompt")).toBeUndefined();
  const prompt = digestInstruction({ ...options, length: "brief", voice: "neutral" }, "zh", "daily");
  expect(prompt).toContain("Simplified Chinese");
  expect(prompt).toContain("objective");
  expect(prompt).toContain("one sentence");
});

it("prevents a model from moving an earlier source to a different current item", () => {
  const past = { ...entry("old"), connection: { currentId: "beta", term: "Grid", via: "tag" as const } };
  const linked = { ...issue, retrospective: [past] };
  expect(assembleDigest(reply([pick, link]), linked, options, "en")).toBeNull();
  expect(
    assembleDigest(
      reply([
        { ...pick, source: "C2" },
        { ...link, source: "C1" },
      ]),
      linked,
      options,
      "en",
    )?.retrospective,
  ).toEqual([past]);
});

it("requests a distinctive issue title and validates short picks separately from the reader opening", () => {
  const prompt = digestInstruction(options, "zh", "weekly");
  expect(prompt).toContain("8–18");
  expect(prompt).toContain("本期推荐");
  const raw = JSON.parse(reply([link, pick]));
  raw.picks = [{source:"C2", name:"beta"}, {source:"C1",name:"made up"}, {source:"P1",name:"old"}];
  const result = assembleDigest(JSON.stringify(raw),issue,options,"en");
  expect(result?.editorial?.picks).toEqual([{entryId:"beta",name:"beta"}]);
  expect(result?.introduction).toBe("Two studies");
});

it("uses the first verified product pick for the screenshot and short list lead", () => {
  const entries = ["First", "Detent UI: React Components for shadcn and AI Apps"].map((title, index) => ({
    ...entry(String(index)), title, kind: "website" as const,
    cover: { ...entry(title).cover, image: "preview-" + index, source: "screenshot" as const },
  }));
  const raw = JSON.parse(reply([link, pick]));
  raw.picks = [{ source: "C2", name: "Detent UI" }];
  const result = assembleDigest(JSON.stringify(raw), { ...issue, entries, periodStart: 0, periodEnd: 86400000 }, options, "en")!;
  expect(representativeProduct(result)?.id).toBe("1");
  expect(archiveIssues([result])[0]?.names).toEqual(["Detent UI", "First"]);
});

it("replaces the two editorial presets independently while keeping citation rules", () => {
  const custom = digestInstruction({...options, headlinePrompt: "抓住一个反差", leadPrompt: "优先字体工具"}, "zh", "daily");
  expect(custom).toContain("抓住一个反差");
  expect(custom).toContain("优先字体工具");
  expect(custom).not.toContain("8–18");
  expect(custom).not.toContain("Detent UI");
  expect(custom).toContain("distinct current C code");
  expect(digestInstruction({...options, headlinePrompt: "  "}, "en", "weekly")).toContain("5–10 English words");
});

it("applies the item prompt independently of the headline and lead", () => {
  const custom = digestInstruction({ ...options, itemPrompt: "点出一个排版细节" }, "zh", "weekly");
  expect(custom).toContain("点出一个排版细节");
  expect(custom).toContain("8–18");
  expect(custom).not.toContain("普通条目一句即可");
  expect(digestInstruction(options, "zh", "weekly")).toContain("普通条目一句即可");
  expect(digestInstruction(options, "en", "daily")).toContain("distinct angle");
});
