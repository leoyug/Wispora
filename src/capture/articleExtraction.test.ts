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

describe("cross-site boundaries and media fidelity", () => {
  it("selects the X status by id despite a query or an absolute permalink", () => {
    const doc = page(`<article><a href="/b/status/456"></a><div data-testid="twitterArticleReadView"><p>Other</p></div></article>
      <article><a href="https://x.com/test/status/123?s=20"></a><div data-testid="User-Name"><a href="/test">Ada</a></div>
      <div data-testid="twitterArticleReadView"><p>Lead</p><blockquote>Quoted</blockquote></div></article>`);
    const result = prepareArticle(doc, "https://x.com/test/status/123");
    expect(result.root.textContent).toBe("LeadQuoted");
    expect(result.authors).toEqual([{name:"Ada", url:"https://x.com/test"}]);
  });

  it("never substitutes a different answer when the requested answer is unavailable", () => {
    const doc = page('<main><div class="AnswerItem" data-zop-id="33"><div class="RichContent-inner"><p>Other</p></div></div></main>');
    const result = extractArticle(prepareArticle(doc, "https://www.zhihu.com/question/12/answer/42"));
    expect(articleFields(result).completeness).toBe("failed");
    expect(result.cleanHtml).toBe("");
  });

  it("resolves answer metadata with tracking parameters and ignores the question author", () => {
    const doc = page(`<meta name="author" content="Question"><div class="AnswerItem"><meta itemprop="url" content="/question/12/answer/42?source=web">
      <div class="AuthorInfo-name"><a href="/people/ada">Ada</a></div>
      <div class="RichContent-inner"><p>Proof</p><math><mi>x</mi></math></div></div>`);
    const prepared = prepareArticle(doc, "https://www.zhihu.com/question/12/answer/42");
    expect(prepared.specialized).toBe(true);
    expect(prepared.authors).toEqual([{name:"Ada",url:"https://www.zhihu.com/people/ada"}]);
    expect(extractArticle(prepared,d=>d.body.innerHTML).cleanHtml).toContain("<math");
  });

  it("keeps a WeChat byline without a fake profile and recovers picture sources in order", () => {
    const doc = page(`<div class="rich_media_area_primary"><a id="js_name" href="#">Studio</a>
      <div id="js_content"><p>Intro</p><picture><source data-srcset="/small.jpg 320w, /large.jpg 960w"><img src="data:image/gif;base64,AAAA"></picture>
      <figure><img data-lazy-src="/qr.png"><figcaption>Scan</figcaption></figure><img data-src="javascript:x" src="/valid.jpg"></div></div>`);
    const result = prepareArticle(doc, "https://mp.weixin.qq.com/s/abc");
    expect(result.authors).toEqual([{name:"Studio"}]);
    expect([...result.root.querySelectorAll("img")].map(img=>img.getAttribute("src"))).toEqual(
      ["large.jpg","qr.png","valid.jpg"].map(path=>"https://mp.weixin.qq.com/"+path));
    expect(result.root.querySelector("source")).toBeNull();
  });

  it("keeps Markdown task state and leading whitespace without interactive checkboxes", () => {
    const doc = page('<article class="markdown-body"><p>Tasks</p><ul><li><input type="checkbox" checked>done</li><li><input type="checkbox">next</li></ul><pre>  a<br>    b</pre></article>');
    const result = prepareArticle(doc,"https://github.com/org/project/blob/main/readme.md");
    expect(result.root.textContent).toContain("☑ done☐ next");
    expect(result.root.querySelector("pre")?.textContent).toBe("  a\n    b");
  });

  it("avoids duplicate authors and does not credit a figure, recommendation or another story", () => {
    const doc = page(`<article><a rel="author" href="#">Ada</a><a rel="author" href="/ada">Ada</a><p>Lead</p>
      <figure><a rel="author" href="/artist">Artist</a></figure><div data-testid="meteredContentGate">Subscribe</div></article>
      <article><a rel="author" href="/other">Other</a><p>Next</p></article>`);
    const result = prepareArticle(doc, "https://medium.com/@ada/article");
    expect(result.authors).toEqual([{name:"Ada",url:"https://medium.com/ada"}]);
    expect(result.root.textContent).toContain("Artist");
    expect(result.root.textContent).not.toMatch(/Subscribe|Next/);
    expect(result.limited).toBe(true);
  });
});

it("captures the X article cover, heading and body, excluding reply and profile media", () => {
  const doc = page(`<article><a href="/ada/status/42">Time</a><a href="/ada"><img src="/avatar"></a><a href="/ada">Ada</a>
    <a href="/ada/article/42/media/1"><img src="/cover"></a><h1>Essay</h1>
    <div class="x-article-body"><p>First</p><figure><img src="/body"></figure><p>Last</p></div>
    <div>Subscribe</div></article><article><p>Reply</p></article>`);
  const result = prepareArticle(doc, "https://x.com/ada/status/42");
  expect(result.authors).toEqual([{name:"Ada",url:"https://x.com/ada"}]);
  expect(result.articleTitle).toBe("Essay");
  expect(result.root.textContent).toBe("FirstLast");
  expect([...result.root.querySelectorAll("img")].map(x=>x.getAttribute("src"))).toEqual(["https://x.com/cover","https://x.com/body"]);
});

it("keeps Medium body portraits but not the publisher's profile photo or reading time", () => {
  const doc = page(`<article><a data-testid="authorName" href="/@ada?source=header">Ada</a>
    <img data-testid="authorPhoto" src="/face"><span data-testid="storyReadTime">8 min read</span>
    <p>First</p><figure><img src="/face"><figcaption>Ada</figcaption></figure></article>`);
  const result = prepareArticle(doc, "https://medium.com/@ada/story");
  expect(result.authors).toEqual([{name:"Ada",url:"https://medium.com/@ada"}]);
  expect(result.root.textContent?.trim()).toBe("FirstAda");
  expect(result.root.querySelectorAll("img")).toHaveLength(1);
});

it("drops empty credit anchors and preserves same-name authors with different profiles", () => {
  const doc = page('<article><a rel="author" href="/one">Li</a><a rel="author" href="/two">Li</a><a rel="author" href="/help">&#8203;</a><p>Body</p></article>');
  expect(prepareArticle(doc, "https://example.org/post").authors.map(x=>x.url)).toEqual(["https://example.org/one","https://example.org/two"]);
});

it("removes a multi-author credit row without consuming adjoining lead text", () => {
  const doc = page('<article><header><div><a rel="author" href="/a">Ada</a> · <a rel="author" href="/b">Bo</a></div><p>Lead</p></header><p>Main</p></article>');
  const result = prepareArticle(doc, "https://example.org/notes");
  expect(result.authors.map(a=>a.name)).toEqual(["Ada", "Bo"]);
  expect(result.root.textContent).toBe("LeadMain");
});

it("keeps commas in responsive image URLs and rejects empty lazy placeholders", () => {
  const doc = page('<article><img data-src=" " srcset="/resize,w_320/a.jpg 320w, /resize,w_960/a.jpg 960w"><p>Body</p></article>');
  const result = prepareArticle(doc, "https://example.org/notes");
  expect(result.root.querySelector("img")?.getAttribute("src")).toBe("https://example.org/resize,w_960/a.jpg");
});

it("keeps the guide's introductory and final cards when both extractors miss them", () => {
  const doc = page('<main><div class="vt-doc"><div hidden>Hidden prompt</div><p>Start</p><div class="vue-mastery-link"><img src="/ad"></div><p>Guide</p><div><p>Last example</p></div></div><div class="edit-link">Edit</div></main>');
  const prepared = prepareArticle(doc,"https://cn.vuejs.org/guide/introduction");
  const result = extractArticle(prepared, () => "<p>Guide</p>", undefined, true);
  expect(result.cleanText).toContain("Last example");
  expect(result.cleanHtml).not.toMatch(/Hidden prompt|Edit|\/ad/);
  expect(result.loss).toBe(0);
});
