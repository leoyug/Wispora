import { expect, it } from "vitest";
import { inspirationItems } from "@/src/data/demo";
import { createLibraryProjection } from "./libraryProjection";

it("preserves the wall across visits but invalidates changed records and ordering", () => {
  const project = createLibraryProjection();
  const original = inspirationItems.slice(0, 2);
  expect(project(original)).toBe(original);
  const visited = structuredClone(original);
  visited[0]!.lastOpenedAt = Date.now();
  expect(project(visited)).toBe(original);

  for (const change of [
    { tags: ["new tag"] },
    { isFavorite: !visited[0]!.isFavorite },
    { snapshotText: "changed snapshot" },
    { cover: { ...visited[0]!.cover, width: 12345 } },
  ]) {
    const next = [{ ...visited[0]!, ...change }, visited[1]!];
    expect(project(next)).toBe(next);
    expect(project(visited)).toBe(visited);
  }
  const reversed = [...visited].reverse();
  expect(project(reversed)).toBe(reversed);
  expect(project([])).toHaveLength(0);
});
