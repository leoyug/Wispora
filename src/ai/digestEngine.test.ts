import { expect, it } from "vitest";
import { assembleDigest, digestInstruction, digestResponseFormat } from "./digestEngine";
import { defaultDigestOptions as options } from "@/src/domain/digestOptions";
import type { ContentDigest, DigestEntry } from "@/src/domain/digest";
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
function reply(items: unknown[]) {
  return JSON.stringify({
    title: "Layout",
    introduction: "Two studies",
    closing: "Try a smaller grid.",
    groups: [{ title: "Grids", summary: "Both explore spacing.", items }],
  });
}
it("binds each group summary to local sources, preserving the model order, title-only items and the closing", () => {
  const result = assembleDigest("```json\n" + reply([link, pick]) + "\n```", issue, options, "en")!;
  expect(result.editorial?.closing).toBe("Try a smaller grid.");
  expect(readingGroups(result)).toMatchObject([
    {
      showCitations: true,
      items: [
        { id: "beta", comment: undefined, url: "https://example.org/beta" },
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
