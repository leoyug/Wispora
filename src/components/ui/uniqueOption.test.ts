import { expect, it } from "vitest";
import { uniqueOption } from "./uniqueOption";

it("only resolves an exact, unambiguous collection name", () => {
  const rows = [{ id: "1", name: "UI" }, { id: "2", name: "UI" }, { id: "3", name: "UI kit" }];
  expect(uniqueOption(rows, " UI ")).toBeNull();
  expect(uniqueOption(rows, "UI kit")).toBe("3");
  expect(uniqueOption(rows, "kit")).toBeUndefined();
});
