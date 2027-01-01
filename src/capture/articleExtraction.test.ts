// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { prepareArticle, extractArticle, articleFields } from "./articleExtraction";

const samples = [
  [
    "https://sspai.com/post/80000",
    '<article><div class="article-body"><div class="article__main__content">',
    "</div></div></article>",
  ],
  [
    "https://x.com/test/status/123",
    '<article><a href="/test/status/123">Time</a><div data-testid="twitterArticleReadView">',
    "</div></article>",
  ],
  ["https://mp.weixin.qq.com/s/abc", '<div id="js_content">', "</div>"],
  ["https://zhuanlan.zhihu.com/p/123", '<div class="Post-RichTextContainer">', "</div>"],
  [
    "https://www.zhihu.com/question/123/answer/42",
    '<div class="AnswerItem" data-zop-id="42"><div class="RichContent-inner">',
    "</div></div>",
  ],
  ["https://juejin.cn/post/123", '<article class="article-content">', "</article>"],
  ["https://medium.com/@writer/example-123", "<article>", "</article>"],
  ["https://github.com/org/repo", '<div id="readme"><article class="markdown-body">', "</article></div>"],
  ["https://github.com/org/repo/blob/main/a.md", '<article class="markdown-body">', "</article>"],
] as const;
const body =
  '<p>First paragraph of this article.</p><h2>Introduction</h2><figure><img data-src="/one.png"><figcaption>One</figcaption></figure><pre><code class="language-js">  x();\n</code></pre><p>End of article.</p>';
function page(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}
for (const [url, start, end] of samples)
  describe(url, () => {
    for (const noise of [false, true])
      it(noise ? "removes adjacent distractions" : "keeps structured content", () => {
        const doc = page(
          start +
            '<a rel="author" href="/a">Ada</a><a rel="author" href="javascript:void(0)">Bob</a>' +
            body +
            (noise ? '<section id="comments"><p>unrelated</p></section>' : "") +
            end +
            "<aside>outside</aside>",
        );
        const prepared = prepareArticle(doc, url);
        expect(prepared.specialized).toBe(true);
        expect(prepared.authors).toEqual([{ name: "Ada", url: new URL("/a", url).href }, { name: "Bob" }]);
        expect(prepared.root.textContent).not.toMatch(/outside|unrelated/);
        expect(prepared.root.querySelector("img")?.getAttribute("src")).toBe(new URL("/one.png", url).href);
        expect(prepared.root.querySelector("pre")?.textContent).toBe("  x();\n");
        expect(doc.querySelector("img")?.hasAttribute("src")).toBe(false);
        const result = extractArticle(prepared, (doc) => doc.body.innerHTML);
        expect(result.cleanHtml).not.toMatch(/outside|unrelated|javascript:/);
        expect(result.cleanHtml).toMatch(
          /First paragraph[\s\S]*Introduction[\s\S]*one.png[\s\S]*x\(\)[\s\S]*End of article/,
        );
      });
    it("does not clip a changed layout", () => {
      expect(prepareArticle(page("<main>" + body + "</main>"), url).specialized).toBe(false);
    });
  });
it("does not use a length threshold on short prose", () => {
  const result = extractArticle(prepareArticle(page("<article><p>Short poem.</p></article>"), "https://example.org/"));
  expect(result.needsFallback).toBe(false);
});

it("keeps author order, excludes commenters and resolves safe metadata only", () => {
  const prepared = prepareArticle(
    page(`<script type="application/ld+json">{"@type":"Article","author":[{"name":"Ada","url":"https://example.org/ada"},{"name":"Bob","url":"javascript:alert(0)"}]}</script>
    <article><header><a rel="author">Ada</a><a rel="author">Bob</a></header><p>Text</p><div id="comments"><a rel="author">Eve</a></div></article>`),
    "https://example.org/",
  );
  expect(prepared.authors).toEqual([{ name: "Ada", url: "https://example.org/ada" }, { name: "Bob" }]);
});
it("runs a backup only once for an empty primary and keeps the input intact", () => {
  const prepared = prepareArticle(page("<article></article>"), "https://example.org/");
  let calls = 0;
  const result = extractArticle(prepared, (doc) => {
    calls++;
    doc.body.replaceChildren();
    return "<p>Recovered</p><script>alert(1)</script>";
  });
  expect(calls).toBe(1);
  expect(result.cleanHtml).toBe("<p>Recovered</p>");
  expect(prepared.doc.querySelector("article")).not.toBeNull();
});
it("keeps only the credited author and actual body on SSPAI", () => {
  const doc = page(
    `<article><div class="author-item"><a class="nickname" href="/u/editor">Editor</a><img src="/face"></div><h1>Title</h1><img src="/header"><div class="article-body"><div class="article__main__content">${body}</div></div></article>`,
  );
  const prepared = prepareArticle(doc, "https://sspai.com/post/80000");
  expect(prepared.authors).toEqual([{ name: "Editor", url: "https://sspai.com/u/editor" }]);
  expect(prepared.root.querySelectorAll("img")).toHaveLength(1);
  expect(prepared.root.querySelector("h1")).toBeNull();
});
it("does not mark a gated preview complete or credit a quoted person", () => {
  const prepared = prepareArticle(
    page(
      '<article><blockquote><a rel="author" href="/other">Other</a></blockquote><p>Intro</p><div data-testid="paywall">Preview</div></article>',
    ),
    "https://medium.com/@writer/story",
  );
  expect(prepared.authors).toHaveLength(0);
  expect(articleFields(extractArticle(prepared)).completeness).toBe("partial");
});
it("does not specialize a question list or use the first answer as the entire page", () => {
  const prepared = prepareArticle(
    page("<main><article>First</article><article>Second</article></main>"),
    "https://www.zhihu.com/question/12",
  );
  expect(prepared.specialized).toBe(false);
  expect(prepared.root.textContent).toContain("Second");
});

it.each([
  ["https://medium.com/@writer/story", '<div id="cf-error-details"><p>Blocked</p></div>'],
  ["https://zhuanlan.zhihu.com/p/123", "<pre>error response</pre>"],
  ["https://zhuanlan.zhihu.com/p/123", '<pre>{}</pre><div class="json-formatter-container"></div>'],
])("leaves a challenge response empty at %s", (url, html) => {
  const result = extractArticle(prepareArticle(page(html), url));
  expect(result.needsFallback).toBe(false);
  expect(articleFields(result)).toMatchObject({ cleanHtml: "", cleanText: "", completeness: "failed" });
});

describe("article credits and titles", () => {
  const url = "https://example.org/post";
  it("separates multiple credits before extraction without deleting reused portraits", () => {
    const doc = page(`<title>A | B - C | Docs | Example</title><article><h1>A | B - C<button>Copy</button></h1>
      <div class="team-authors"><div class="team-author"><img alt="Li" src="/li"><span>Li</span><a rel="me">Social</a></div>
      <div class="team-author"><img alt="Jo" src="/jo"><span>Jo</span></div></div>
      <p>Intro</p><figure><img width="32" src="/li"><figcaption>Portrait</figcaption></figure><p>End</p></article>`);
    const prepared = prepareArticle(doc, url);
    expect(prepared.authors).toEqual([{ name: "Li" }, { name: "Jo" }]);
    expect(doc.images).toHaveLength(3);
    for (const onlyBackup of [true, false]) {
      const fields = articleFields(extractArticle(prepared, (d) => d.body.innerHTML, undefined, onlyBackup));
      expect(fields.articleTitle).toBe("A | B - C");
      expect(fields.cleanText).toBe("IntroPortraitEnd");
      expect(fields.cleanHtml.match(/<img/g)).toHaveLength(1);
      expect(fields.cleanHtml).toContain("/li");
    }
  });
  it("keeps mixed paragraphs and figures, extracts a footer profile", () => {
    const result = prepareArticle(
      page(`<article><div class="byline"><p>开篇</p><figure><img src="/qr"></figure></div>
      <footer><div itemprop="author"><a rel="author" href="/a">作者甲</a><a rel="me">社交</a></div></footer></article>`),
      url,
    );
    expect(result.authors).toEqual([{ name: "作者甲", url: "https://example.org/a" }]);
    expect(result.root.textContent?.trim()).toBe("开篇");
    expect(result.root.querySelector("img")).toBeTruthy();
  });
  it("does not truncate uncertain titles or treat body photos as credits", () => {
    const result = prepareArticle(
      page('<title>A - Part II</title><article><h1>A</h1><p><img alt="Jo">Jo</p></article>'),
      url,
    );
    expect(result.articleTitle).toBeUndefined();
    expect(result.root.querySelector("img")).toBeTruthy();
  });
});

it("uses the heading over a site-only share title and ignores hidden profile cards", () => {
  const doc = page(`<title>简介 | Foo.js</title><meta property="og:title" content="Foo.js">
    <main><div><h1>简介<a class="header-anchor">#</a></h1>
    <div class="byline"><a rel="author" href="/team">团队<span role="tooltip">关注 简介</span></a></div>
    <p>第一段</p></div></main>`);
  const result = prepareArticle(doc, "https://cn.foojs.org/guide");
  expect(result.articleTitle).toBe("简介");
  expect(result.authors).toEqual([{ name: "团队", url: "https://cn.foojs.org/team" }]);
  expect(result.root.textContent?.trim()).toBe("第一段");
});

it("removes only confirmed credits from a shared header and keeps body portraits", () => {
  const doc = page(`<article><header><img alt="Lee" src="/face"><a rel="author" href="/lee">Lee</a>
    <a rel="me" href="/social">Social</a><p>Lead</p></header>
    <p>Body</p><figure><img src="/face" alt="Lee"><figcaption>Lee</figcaption></figure></article>`);
  const { root, authors } = prepareArticle(doc, "https://example.org/post");
  expect(authors).toEqual([{ name: "Lee", url: "https://example.org/lee" }]);
  expect(root.querySelector("header")?.textContent?.trim()).toBe("Lead");
  expect(root.querySelectorAll("img")).toHaveLength(1);
});
