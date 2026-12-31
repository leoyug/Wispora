import { expect, it } from "vitest";
import { bodyLanguage } from "./readerPreferences";

it("uses the interface language for short samples and script for longer prose", () => {
  expect(bodyLanguage("Short", "zh")).toBe("zh");
  expect(bodyLanguage("一篇中文文章中即使偶尔使用 English 术语也应该按照中文显示。", "en")).toBe("zh");
  expect(bodyLanguage("The English language sample uses a few 中文 characters.", "zh")).toBe("en");
});
