import { describe, expect, it } from "vitest";
import { parseBookmarks, serializeBookmarks } from "./bookmarkFiles";

const item = {
  url: "https://example.org/?a=1&b=2", title: '=SUM(1,2) "标题"',
  description: "first\nsecond", tags: ["a,b", "中文"], kind: "article", isFavorite: true,
} as const;

describe("bookmark exchange", () => {
  it("round trips UTF-8, embedded quotes, commas, multiline descriptions and tags without activating formulas", () => {
    const csv = serializeBookmarks([{ ...item, tags: [...item.tags] }], "csv");
    expect(csv).toContain('"\'=SUM');
    const { isFavorite, ...fields } = item;
    expect(parseBookmarks(csv, "csv")).toEqual({ records: [{ ...fields, favorite: isFavorite }], invalid: 0 });
  });

  it("accepts localized headers and excludes invalid, credentialed and non-web links", () => {
    const result = parseBookmarks("标题,网址,类型,标签\n甲,https://example.org,关注源,a;b\n乙,javascript:alert(1)\n丙,/abc\n丁,https://u:p@example.org", "csv");
    expect(result.invalid).toBe(3);
    expect(result.records).toMatchObject([{ title: "甲", kind: "follow", tags: ["a", "b"] }]);
  });

  it("rejects missing URL headers and malformed quotes", () => {
    expect(() => parseBookmarks("title,kind\na,b", "csv")).toThrow();
    expect(() => parseBookmarks('url,title\nhttps://example.org,"broken', "csv")).toThrow();
  });

  it("escapes browser HTML and omits unsafe links", () => {
    const data = { ...item, tags: [], title: "<script>& test" };
    const html = serializeBookmarks([data, { ...data, url: "javascript:alert(1)" }], "html");
    expect(html).toContain('HREF="https://example.org/?a=1&amp;b=2">&lt;script&gt;&amp; test</A>');
    expect(html).not.toContain("javascript:");
  });
});
