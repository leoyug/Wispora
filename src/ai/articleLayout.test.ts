import { expect, it } from "vitest";
import { planArticle, readBatch, translatedArticle } from "./articleLayout";
import type { Snapshot } from "@/src/domain/inspiration";

function render(html: string) {
  const input = { title: "Example", cleanHtml: html };
  const { batches } = planArticle(input, 128);
  const parts = batches.map(batch => JSON.stringify(batch.map(x => x === "Test" ? "<img onerror=bad>" : x.toUpperCase())));
  const translation = { layoutLimit: 128, parts, total: parts.length };
  return { result: translatedArticle({ ...input, translation } as Snapshot), sent: batches.flat() };
}

it("keeps media, destinations, nested code, whitespace, formulas and decimals out of model requests", () => {
  const protectedHtml = '<figure><img src="a.png" alt="sample"></figure><pre><code><span>let x = 1;</span></code></pre>' +
    '<math><mi>x</mi></math><div translate="no">raw</div><kbd>ctrl</kbd><video src="movie"></video>';
  const { result, sent } = render(protectedHtml + '<p> The <a href="/path">link</a> is 0.75 <code>a.b()</code>.</p>');
  expect(sent).toEqual(["Example", "The", "link", "is"]);
  expect(result).toEqual({ title: "EXAMPLE", retained: 0, html: protectedHtml + '<p> THE <a href="/path">LINK</a> IS 0.75 <code>a.b()</code>.</p>' });
});

it("keeps markup inert and preserves list, caption and table structure across batches", () => {
  const prefix = "<ul><li>item</li></ul><figcaption>caption</figcaption><table><tr><td>Test</td></tr></table>";
  const text = "article &amp; text ".repeat(80);
  expect(render(prefix + text).result?.html).toBe(
    "<ul><li>ITEM</li></ul><figcaption>CAPTION</figcaption><table><tr><td>&lt;img onerror=bad&gt;</td></tr></table>" +
    "ARTICLE &amp; TEXT ".repeat(80));
});

it("rejects invalid mappings and ignores legacy plain text caches", () => {
  for (const value of ['["one"]', '["one",null]', '["one"," "]', 'unsafe']) expect(() => readBatch(value, 2)).toThrow();
  expect(translatedArticle({ translation: { parts: ["old"], total: 1 } } as Snapshot)).toBeUndefined();
});

it("falls back only for runaway responses and handles corrupt local data", () => {
  const snapshot = { title: "Example", cleanHtml: "<a>Report</a><p>Test</p>",
    translation: { layoutLimit: 128, total: 1, parts: [JSON.stringify(["示例", "报告".repeat(80), "测试"])] } } as Snapshot;
  expect(translatedArticle(snapshot)).toEqual({ title: "示例", html: "<a>Report</a><p>测试</p>", retained: 1 });
  snapshot.translation!.parts[0] = "broken";
  expect(translatedArticle(snapshot)).toBeUndefined();
});
