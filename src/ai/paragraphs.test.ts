import { expect, it } from "vitest";
import { paragraphs, validParagraph } from "./paragraphs";

it("keeps sentence context across links without exposing addresses, code, numbers or formulas", () => {
  const cleanHtml =
    '<p>Read <a href="https://example.org">this</a> for 0.75 <code>secret()</code> and $a+b$.</p><pre>private</pre>';
  const plan = paragraphs({ title: "Title", cleanHtml }, 1200);
  const text = "Read [[0]]this[[1]] for [[2]] [[3]] and [[4]].";
  expect(plan.batches).toEqual([["Title", text]]);
  const output = "请参阅[[0]]本文[[1]]，了解 [[2]]、[[3]] 和 [[4]]。";
  expect(validParagraph(text, output)).toBe(true);
  expect(validParagraph(text, output + "42")).toBe(false);
  expect(validParagraph(text, output.replace("[[2]]", "[[1]]"))).toBe(false);
  expect(plan.render(["标题", output]).html).toBe(
    '<p>请参阅<a href="https://example.org">本文</a>，了解 0.75、<code>secret()</code> 和 $a+b$。</p><pre>private</pre>',
  );
});

it("round trips nested block links, figures and long paragraphs", () => {
  const cleanHtml =
    '<a href="x"><figure><img src="y"><figcaption>Title</figcaption></figure></a><p>' +
    "Long sentence. ".repeat(60) +
    "</p>";
  const plan = paragraphs({ title: "Title", cleanHtml }, 128);
  expect(plan.render(plan.batches.flat()).html).toEqual(cleanHtml);
});
