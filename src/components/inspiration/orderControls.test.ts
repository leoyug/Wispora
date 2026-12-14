import { expect, it } from "vitest";
import { moveBeforeOrAfter } from "./orderControls";

it("moves in either direction without mutating the current result", () => {
  const ids = ["a", "b", "c"];
  expect(moveBeforeOrAfter(ids, "c", "a")).toEqual(["c", "a", "b"]);
  expect(moveBeforeOrAfter(ids, "a", "c")).toEqual(["b", "c", "a"]);
  expect(moveBeforeOrAfter(ids, "missing", "a")).toBe(ids);
  expect(ids).toEqual(["a", "b", "c"]);
});
