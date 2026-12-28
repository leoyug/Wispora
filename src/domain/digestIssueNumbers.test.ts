import { expect, it } from "vitest";
import { digestIssueNumbers } from "./digest";

it("numbers both schedules by publication time without reordering the mixed archive", () => {
  const history = [
    { id: "w3", kind: "weekly" },
    { id: "d2", kind: "daily" },
    { id: "d1", kind: "daily" },
    { id: "w2", kind: "weekly" },
    { id: "w1", kind: "weekly" },
  ].map((item, index) => ({ ...item, createdAt: 5-index, periodEnd: index }));
  const numbers = digestIssueNumbers(history);
  expect(history.map(({ id }) => [id, numbers.get(id)])).toEqual([
    ["w3", 5], ["d2", 4], ["d1", 3], ["w2", 2], ["w1", 1],
  ]);
  expect(digestIssueNumbers(history.filter(d => d.kind === "weekly")).get("w3")).toBe(3);
  expect(digestIssueNumbers([]).size).toBe(0);
});
