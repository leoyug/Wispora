import { describe, expect, it } from "vitest";
import primitives from "./primitives.css?raw";
import tokens from "./tokens.css?raw";
import theme from "./theme.css?raw";
import { colorTokens, primitiveColorTokens } from "@/src/features/design-system/tokenCatalog";
import { semanticColorUsage } from "@/src/features/design-system/semanticColorUsage";
import { enUS } from "@/src/i18n/messages.en";

// Validate the actual stylesheet boundary: missing media radii and stale color
// catalogs silently invalidate CSS rather than producing build errors.
describe("design system token integrity", () => {
  it("documented usage matches every semantic color in both languages", () => {
    expect(Object.keys(semanticColorUsage).sort()).toEqual(colorTokens.map(({ token }) => token).sort());
    for (const [token, usage] of Object.entries(semanticColorUsage)) {
      expect(usage.trim(), token).not.toBe("");
      expect(enUS[usage]?.trim(), token).toBeTruthy();
    }
  });

  it("defines every stylesheet variable or supplies a fallback/runtime value", () => {
    const sheets = import.meta.glob<string>(["./*.css", "../features/**/*.css"], { query: "?raw", import: "default", eager: true });
    const source = Object.values(sheets).join("\n");
    const definitions = new Set([...source.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
    const runtime = new Set(["--available-height", "--trigger-anchor-point", "--trigger-width", "--sidebar-width", "--sidebar-width-default", "--sidebar-width-min", "--sidebar-width-max", "--sidebar-width-collapsed", "--cover-background", "--saved-view-label-duration", "--saved-view-label-travel", "--spark-x", "--spark-y"]);
    const missing = [...source.matchAll(/var\((--[\w-]+)\s*([,)])/g)].filter((match) => match[2] !== "," && !definitions.has(match[1]) && !runtime.has(match[1]!)).map((match) => match[1]);
    expect([...new Set(missing)]).toEqual([]);
  });

  it("defines each opaque primitive in sRGB and Display-P3", () => {
    const definitions = /(--color-[\w-]+):\s*([^;]+);/g;
    const [fallback, canonical] = primitives.split("@supports");
    for (const [, name, value] of fallback!.matchAll(definitions)) {
      expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
      expect(canonical, name).toContain(`${name}: color(display-p3 `);
    }
  });

  it("shows every color with uppercase six-digit references in both themes", () => {
    const names = [...tokens.split("@supports")[0]!.matchAll(/(--color-(?:content|background|border|action|feedback)-[\w-]+):/g)].map((match) => match[1]);
    expect(colorTokens.map((token) => token.token).sort()).toEqual(names.sort());
    for (const token of [...primitiveColorTokens, ...colorTokens]) {
      expect(token.value, token.token).toMatch(/^#[0-9A-F]{6}(?: · [\d.]+%)?$/);
      if ("darkValue" in token) expect(token.darkValue, token.token).toMatch(/^#[0-9A-F]{6}(?: · [\d.]+%)?$/);
    }
  });

  it("traces every semantic color to a primitive in both themes", () => {
    const palette = new Set(primitiveColorTokens.map(({ token }) => token));
    for (const token of colorTokens) {
      expect(palette.has(token.alias ?? ""), `${token.token} in light mode`).toBe(true);
      expect(palette.has(token.darkAlias ?? ""), `${token.token} in dark mode`).toBe(true);
    }
  });

  it("matches each semantic opacity mix to its sRGB fallback", () => {
    const palette = new Map(primitiveColorTokens.map(({ token, value }) => [token, value]));
    for (const source of [tokens, theme]) {
      const [canonical, fallback] = source.split("@supports not (color: color-mix");
      const mixes = /(--color-[\w-]+): color-mix\(in display-p3, var\((--color-[\w-]+)\) ([\d.]+%), transparent\);/g;
      const recipes = [...canonical!.matchAll(mixes)];
      expect(recipes.length).toBeGreaterThan(0);
      for (const [, role, base, opacity] of recipes) {
        const hex = palette.get(base!);
        expect(hex, role).toMatch(/^#[0-9A-F]{6}$/);
        const channels = hex!.slice(1).match(/../g)!.map((channel) => parseInt(channel, 16)).join(" ");
        expect(fallback, role).toContain(`${role}: rgb(${channels} / ${opacity});`);
      }
    }
    const hover = colorTokens.find(({ token }) => token === "--color-background-surface-hover");
    expect(hover).toMatchObject({ value: "#2C2C2C · 6%", darkValue: "#FFFFFF · 8%", alias: "--color-neutral-800", darkAlias: "--color-neutral-25" });
  });

  it("keeps dark brand emphasis aligned with the logo", () => {
    const roles = new Map(colorTokens.map((color) => [color.token, color]));
    for (const role of ["action-primary", "action-secondary-content", "action-filter-selected", "content-highlight-match", "content-label-emphasis"]) {
      expect(roles.get(`--color-${role}`)?.darkAlias, role).toBe("--color-brand-500");
    }
    expect(roles.get("--color-background-label-emphasis-hover")).toMatchObject({ darkAlias: "--color-brand-500", darkOpacity: "18%" });
  });

  it("keeps equal roles distinct and maps the same role across themes", () => {
    const byName = Object.fromEntries(colorTokens.map((color) => [color.token, color]));
    expect(byName["--color-background-surface-secondary"]).toMatchObject({ alias: "--color-neutral-50", darkAlias: "--color-neutral-900" });
    expect(byName["--color-background-subtle"]).toMatchObject({ alias: "--color-neutral-50", darkAlias: "--color-neutral-800" });
    expect(byName["--color-content-label-emphasis"]).toMatchObject({ alias: "--color-brand-500", darkAlias: "--color-brand-500" });
    expect(tokens).toContain("--color-tag-text: var(--color-content-label-emphasis)");
    expect(tokens).toContain("--color-cover-text: var(--color-content-on-media)");
  });

  it("defines exactly twelve ordered grades for each opaque palette", () => {
    const grades = [25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
    const families = ["neutral", "brand", "red", "orange", "yellow", "green", "blue"];
    const names = primitiveColorTokens.map(({ token }) => token);
    const accents = ["violet", "pink", "orange", "green", "blue"];
    expect(names.filter(name => name.startsWith("--color-collection-"))).toEqual(
      accents.map(name => `--color-collection-${name}`),
    );
    for (const name of accents) {
      const token = colorTokens.find(entry => entry.token === `--color-content-collection-${name}`);
      expect(token?.alias).toBe(`--color-collection-${name}`);
      expect(token?.darkAlias).toBe(token?.alias);
    }
    const scale = names.filter(name => !name.startsWith("--color-collection-"));
    expect(scale).toEqual(families.flatMap((family) => grades.map((grade) => `--color-${family}-${grade}`)));
  });
});
