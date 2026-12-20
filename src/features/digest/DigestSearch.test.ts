import { expect, it } from "vitest";
import type { ContentDigest } from "@/src/domain/digest";
import { issueLabel } from "@/src/i18n/digestIssue";
import { filterDigests } from "./DigestSearch";

function edition(id: string, kind: ContentDigest["kind"]): ContentDigest {
  return {
    id, kind, title: id, introduction: "Grid layout", author: "Leo",
    periodStart: 0, periodEnd: 86400000, createdAt: 0, entries: [], retrospective: [],
  };
}

it("searches the displayed number within each series before filtering", () => {
  const history = [edition("next", "weekly"), edition("today", "daily"), edition("first", "weekly")];
  expect(filterDigests(history, " 002 ")).toEqual([history[0]]);
  expect(filterDigests(history, issueLabel("daily", 1))).toEqual([history[1]]);
  expect(filterDigests(history, "001")).toEqual(history.slice(1));
  expect(filterDigests(history, "GRID")).toEqual(history);
  expect(filterDigests(history, "  ")).toEqual(history);
});
