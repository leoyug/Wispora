import { digestCardDescription } from "./editionView";
import { expect, it } from "vitest";
import type { ContentDigest } from "@/src/domain/digest";
import { archiveIssues, filterIssues, issueName } from "./issueArchive";

function edition(id: string, kind: ContentDigest["kind"], createdAt: number): ContentDigest {
  return {
    id,
    kind,
    title: id,
    introduction: "Grid layout",
    author: "Leo",
    periodStart: 0,
    periodEnd: 86400000,
    createdAt,
    entries: [],
    retrospective: [],
  };
}

const history = [edition("third", "daily", 3), edition("first", "weekly", 1), edition("second", "weekly", 2)];

it("numbers by publication across schedules, independently of covered periods", () => {
  const issues = archiveIssues([...history, { ...edition("fourth", "daily", 4), periodEnd: 1 }]);
  expect(issues.map((i) => [i.id, issueName(i.number)])).toEqual([
    ["fourth", "Issue 004"],
    ["third", "Issue 003"],
    ["second", "Issue 002"],
    ["first", "Issue 001"],
  ]);
  expect(archiveIssues(history).map((i) => i.number)).toEqual([3, 2, 1]);
});

it("keeps numbers when filtering by issue, text, date or saved title", () => {
  const issues = archiveIssues(history);
  issues[1]!.names.push("Paper");
  for (const q of ["Issue 002", "issue 2", " 002 ", "paper", "second"])
    expect(filterIssues(issues, q)).toEqual([issues[1]]);
  expect(filterIssues(issues, "GRID")).toEqual(issues);
  expect(filterIssues(issues, issues[0]!.date)).toEqual(issues);
  expect(filterIssues(issues, "  ")).toEqual(issues);
  expect(filterIssues(issues, "missing")).toEqual([]);
});

it("uses deterministic ordering for backfilled issues generated at the same time", () => {
  const batch = history.map((issue) => ({ ...issue, createdAt: 42 }));
  expect(archiveIssues(batch)).toEqual(archiveIssues([...batch].reverse()));
  expect(issueName(1000)).toBe("Issue 1000");
});

it("lists up to five distinct picks and counts the full issue", () => {
  const picks = ["Statichunt", "Birthday Weather", "Rollout", "Flux Pro", "H1 Gallery"];
  expect(digestCardDescription([...picks, "Six"], "")).toBe(
    "本期推荐：Statichunt、Birthday Weather、Rollout、Flux Pro、H1 Gallery 等 6 个。",
  );
  expect(digestCardDescription(["Paper", "Spline"], "")).toBe("本期推荐：Paper、Spline。");
  expect(digestCardDescription([], "导语")).toBe("导语");
});

it("uses the model headline without rewriting it from tags or names", () => {
  const issue = edition("local", "weekly", 1);
  issue.title = "字号缩小，谁还看得清？";
  expect(archiveIssues([issue])[0]?.title).toBe(issue.title);
  issue.editorial = { groups: [], language: "zh", length: "standard" };
  expect(archiveIssues([issue])[0]?.title).toBe(issue.title);
});

it("recovers a theme from an old issue with only a generic title", () => {
  const issue = edition("old", "weekly", 1);
  issue.title = "这一周，值得留住的灵感";
  issue.entries = [
    {
      id: "a",
      title: "Type",
      kind: "website",
      siteHost: "example.org",
      url: "https://example.org",
      description: "小字号下的字体可读性。第二句。",
      tags: [],
      createdAt: 1,
      cover: { motif: "type", label: "Type", foreground: "", background: "" },
    },
  ];
  expect(archiveIssues([issue])[0]?.title).toBe("小字号下的字体可读性");
});

it("keeps refreshed archive copy separate from the published issue", () => {
  const issue = edition("original", "weekly", 1);
  issue.archiveCopy = { title: "纸上的字也会动", names: ["Paper", "Type"] };
  const [card] = archiveIssues([issue]);
  expect(card?.title).toBe("纸上的字也会动");
  expect(card?.introduction).toBe("本期推荐：Paper、Type。");
  expect(card?.digest.title).toBe("original");
  expect(card?.digest.introduction).toBe("Grid layout");
  expect(digestCardDescription(["Paper", "Type"], "", 7)).toBe("本期推荐：Paper、Type 等 7 个。");
});
