import { expect, it } from "vitest";
import { bodyLanguage, initialReader, readerLayout, readerSelection } from "./readerPreferences";

it("uses the interface language for short samples and script for longer prose", () => {
  expect(bodyLanguage("Short", "zh")).toBe("zh");
  expect(bodyLanguage("一篇中文文章中即使偶尔使用 English 术语也应该按照中文显示。", "en")).toBe("zh");
  expect(bodyLanguage("The English language sample uses a few 中文 characters.", "zh")).toBe("en");
});

it("shows the preset font only when present and clears preset selection for manual fonts", () => {
  const choice = { ...initialReader, preset: "Linear" as const };
  expect(readerSelection(choice, "zh")).toEqual({ font: "system", preset: "Linear" });
  const options = ["system", "Charter"];
  expect(options.includes(readerSelection(choice, "en", "Unavailable").font)).toBe(false);
  expect(readerSelection(choice, "en", "Charter").font).toBe("Charter");
  expect(readerSelection({ ...choice, font: "Charter" }, "en")).toEqual({ font: "Charter", preset: undefined });
});

it("preserves legacy sizes until a preset or reset takes over for this language", () => {
  for (const size of ["normal", "large", "larger", "largest"]) {
    expect(readerLayout(initialReader, size)).toEqual({ size, canReset: size !== "normal" });
    expect(readerLayout({ ...initialReader, font: "Charter" }, size)).toEqual({ size, canReset: true });
    expect(readerLayout({ ...initialReader, resetSize: true }, size)).toEqual({ size: "normal", canReset: false });
    expect(readerLayout({ ...initialReader, preset: "Medium", resetSize: true }, size))
      .toEqual({ size: "normal", canReset: true });
  }
});
