import { expect, it } from "vitest";
import { originalNames, type ManagedFile } from "./fileManager";

function image(title: string): ManagedFile {
  return {
    id: "original",
    name: "original.png",
    size: 15,
    createdAt: 0,
    lastAccess: 0,
    links: [{ id: "ref", owner: "item", role: "cover", fileId: "original", type: "image/png", title }],
  };
}

it("creates flat, safe original filenames and disambiguates collisions", () => {
  expect(originalNames(["A/B", "a:b", "A-B.png", "CON", "...", "灵感"].map(image))).toEqual([
    "A-B.png",
    "a-b (2).png",
    "A-B (3).png",
    "_CON.png",
    "Wispora.png",
    "灵感.png",
  ]);
});
