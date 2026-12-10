// Raw sources are loaded by the dev-only catalog.
import primitiveSource from "@/src/design-system/primitives.css?raw";
import tokenSource from "@/src/design-system/tokens.css?raw";
import themeSource from "@/src/design-system/theme.css?raw";
import { sidebarCssVariables } from "@/src/design-system/sidebar";

function declarations(source: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(source.matchAll(/(--[\w-]+):\s*([^;{}]+);/g), ([, name, value]) => [name!, value!.trim()]),
  );
}

export const primitiveTokens = declarations(primitiveSource.split("@supports")[0]!);
export const semanticTokens: Record<string, string> = { ...declarations(tokenSource.split("@supports")[0]!), ...sidebarCssVariables };
const darkOverrides = declarations(themeSource.split(".saved-view-editor")[0]!);
const smoothRadii = declarations(tokenSource.match(/@supports\s*\(\s*corner-shape\s*:[\s\S]*$/)?.[0] ?? "");

export function tokenReference(value: string) {
  return value.match(/^var\((--[\w-]+)\)$/)?.[1];
}

function resolveValue(value: string, palette: Record<string, string>): string {
  let current = value;
  const visited = new Set<string>();
  for (let alias = tokenReference(current); alias && palette[alias] && !visited.has(alias); alias = tokenReference(current)) {
    visited.add(alias);
    current = palette[alias]!;
  }
  return current;
}

function colorDetails(declaration: string, palette: Record<string, string>) {
  const mix = declaration.match(/^color-mix\(in display-p3, var\((--[\w-]+)\) ([\d.]+%), transparent\)$/);
  const alias = mix ? mix[1] : tokenReference(declaration);
  const opacity = mix?.[2];
  const hex = (alias ? resolveValue(palette[alias]!, palette) : declaration).toUpperCase();
  return { alias, opacity, value: opacity ? `${hex} · ${opacity}` : hex };
}

const light = { ...primitiveTokens, ...semanticTokens };
const dark = { ...light, ...darkOverrides };

export function getTokenDisplay(token: string, isDark: boolean, usesSmoothRadii: boolean) {
  const palette = isDark ? dark : light;
  const declaration = (usesSmoothRadii ? smoothRadii[token] : undefined) ?? palette[token]!;
  return { declaration, value: resolveValue(declaration, palette), alias: tokenReference(declaration) };
}

export function getPrimitiveReferences(token: string, isDark: boolean): string[] {
  const palette = isDark ? dark : light;
  const visited = new Set<string>();
  const references = new Set<string>();

  function visit(name: string) {
    if (visited.has(name)) return;
    visited.add(name);
    for (const [, reference] of (palette[name] ?? "").matchAll(/var\((--[\w-]+)/g)) {
      if (!reference) continue;
      if (Object.hasOwn(primitiveTokens, reference)) references.add(reference);
      else visit(reference);
    }
  }

  visit(token);
  return [...references];
}

export const colorTokens = Object.keys(semanticTokens).filter((token) => /^--color-(content|background|border|action|feedback)-/.test(token)).map((token) => {
  const { value, alias, opacity } = colorDetails(light[token]!, light);
  const { value: darkValue, alias: darkAlias, opacity: darkOpacity } = colorDetails(dark[token]!, dark);
  return { token, value, darkValue, alias, darkAlias, opacity, darkOpacity };
});

export const primitiveColorTokens = Object.entries(primitiveTokens).filter(([token]) => token.startsWith("--color-")).map(([token, value]) => ({
  token,
  value: value.toUpperCase(),
}));
