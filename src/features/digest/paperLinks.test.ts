import { expect, it } from "vitest";
import { introLinks, paperDate } from "./paperLinks";

it("uses the longest saved title at each position and preserves the introduction verbatim", () => {
  const entries = [
    { id: "a", name: "Paper" },
    { id: "b", name: "Paper Design" },
    { id: "c", name: "C++" },
    { id: "empty", name: "" },
  ];
  const intro = "Paper Design 与 Paper，C++ 和 Paper。";
  const parts = introLinks(intro, entries);
  expect(parts.map((p) => p.text).join("")).toBe(intro);
  expect(parts.flatMap((p) => (p.id ? [p.id] : []))).toEqual(["b", "a", "c", "a"]);
  expect(introLinks("No matches", entries)).toEqual([{ text: "No matches" }]);
});
it("formats the local date keys used in snapshots without UTC drift", () => {
  expect(paperDate("2026.12.07", "en-US")).toEqual("Dec 7");
  expect(paperDate("2026.12.07", "zh-CN")).toEqual("12月7日");
  expect(paperDate(undefined, "en-US")).toBeUndefined();
});
