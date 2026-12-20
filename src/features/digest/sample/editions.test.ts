import { describe, expect, it } from "vitest";
import editions from "./editions.json";
import dimensions from "./dimensions.json";

describe("archived digest previews", () => {
  it("keeps the 50-entry pacing and group order", () => {
    const groups = editions[0]!.groups;
    expect(groups).toHaveLength(6);
    const items = groups.flatMap((group) => group.items);
    expect(items).toHaveLength(50);
    expect(
      ["feature", "compact", "brief", "source"].map((level) => items.filter((item) => item.level === level).length),
    ).toEqual([5, 10, 15, 20]);
  });
  it("has unique reading anchors, stable image sizes and a resolvable previous issue", () => {
    expect(editions.map((edition) => edition.number)).toEqual([29, 28, 27, 26, 25, 24, 23, 22]);
    for (const edition of editions) {
      const entries = edition.groups.flatMap((group) => group.items);
      expect(new Set(entries.map((item) => item.id)).size).toBe(entries.length);
      for (const item of entries) {
        if (item.image) expect(dimensions).toHaveProperty(item.image);
        if (item.related) expect(item.name).toBe("Framer");
      }
    }
    expect(editions[6]!.groups.flatMap((group) => group.items)).toContainEqual(
      expect.objectContaining({ id: "a8", name: "Stripe" }),
    );
  });
});
