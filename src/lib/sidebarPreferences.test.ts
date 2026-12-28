import { describe, expect, it } from "vitest";
import { normalizeSidebarWidth } from "./sidebarPreferences";

describe("normalizeSidebarWidth", () => {
  it("limits expanded sidebars to the compact maximum", () => {
    expect(normalizeSidebarWidth(360)).toBe(320);
  });

  it("snaps a pointer drag back to the default width when released nearby", () => {
    expect(normalizeSidebarWidth(221, true)).toBe(240);
    expect(normalizeSidebarWidth(259, true)).toBe(240);
    expect(normalizeSidebarWidth(219, true)).toBe(219);
    expect(normalizeSidebarWidth(261, true)).toBe(261);
  });

  it("keeps the collapsed threshold intact", () => {
    expect(normalizeSidebarWidth(160)).toBe(64);
  });
});
