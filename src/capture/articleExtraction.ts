import { articleHeading, collectCredits } from "./articleCredits";
import DOMPurify from "dompurify";
import { Readability } from "@mozilla/readability";
import { getCodeLanguage } from "./codeLanguage";

const noise =
  '#comments, [data-testid="reply"], [data-testid="recommendations"], .comment-list, .article-suspended-panel, .RichContent-actions, .copy-code-btn, .js_follow_area, .js_related_area, .highlight .blob-num';
function siteRoot(doc: Document, { hostname: host, pathname: path }: URL) {
  if (["x.com", "twitter.com", "www.twitter.com"].includes(host) && /^\/[^/]+\/status\/\d+/.test(path)) {
    const link = Array.from(doc.querySelectorAll<HTMLAnchorElement>('article a[href*="/status/"]')).find(
      (a) => a.getAttribute("href") === path,
    );
    return link
      ?.closest("article")
      ?.querySelector('[data-testid="twitterArticleReadView"],[data-testid="longformRichTextComponent"]');
  }
  if (host === "mp.weixin.qq.com" && /^\/s(?:\/|$)/.test(path)) return doc.querySelector("#js_content");
  if (host === "zhuanlan.zhihu.com" && /^\/p\/\d+/.test(path))
    return doc.querySelector(".Post-RichTextContainer,.Post-RichText");
  const answer = path.match(/^\/question\/\d+\/answer\/(\d+)/)?.[1];
  if (host === "www.zhihu.com" && answer)
    return (
      doc.querySelector(`.AnswerItem[data-zop-id="${answer}"] .RichContent-inner`) ??
      doc
        .querySelector(`.AnswerItem [itemprop="url"][content$="/answer/${answer}"]`)
        ?.closest(".AnswerItem")
        ?.querySelector(".RichContent-inner")
    );
  if (host === "juejin.cn" && /^\/post\/\d+/.test(path)) return doc.querySelector(".article-content, #article-root");
  if ((host === "medium.com" || host.endsWith(".medium.com")) && path.split("/").filter(Boolean).length >= 2)
    return doc.querySelector("article");
  if (host === "sspai.com" && /^\/post\/\d+\/?$/.test(path))
    return doc.querySelector("article .article-body .article__main__content");
  if (host === "github.com") {
    if (/^\/[^/]+\/[^/]+\/?$/.test(path))
      return doc.querySelector(
        "#readme .markdown-body, #repos-split-pane-content article.markdown-body, [data-target='readme-toc.content'] .markdown-body",
      );
    if (/^\/[^/]+\/[^/]+\/blob\/.+\.md(?:own|x)?$/i.test(path)) return doc.querySelector("article.markdown-body");
  }
}
export function httpUrl(value?: string | null, base?: string) {
  if (!value) return;
  try {
    const url = new URL(value, base);
    if (["http:", "https:"].includes(url.protocol)) return url.href;
  } catch {
    return;
  }
}
export function prepareArticle(source: Document, url: string) {
  const doc = source.cloneNode(true) as Document;
  const pageURL = new URL(url);
  const candidate = siteRoot(doc, pageURL);
  const unavailable =
    !candidate &&
    !doc.querySelector("article,main p") &&
    (!!doc.querySelector("#cf-error-details,#challenge-form,#challenge-running,.cf-error-details,.Captcha-container") ||
      (pageURL.hostname === "zhuanlan.zhihu.com" &&
        !doc.title.trim() &&
        (doc.contentType === "application/json" ||
          !!doc.body.querySelector(":scope > pre:only-child, :scope > pre + .json-formatter-container"))));
  const limited = !!doc.querySelector('article [data-testid="paywall"],article [data-testid="meteredContentGate"]');
  const specialized =
    !!candidate &&
    !!candidate.querySelector("p,pre,figure,blockquote,h2,[data-block=true]") &&
    (!!candidate.textContent?.trim() || !!candidate.querySelector("img"));
  const multiple = doc.querySelectorAll("article").length > 1;
  const root =
    specialized && candidate
      ? candidate
      : ((!multiple ? doc.querySelector("main article, main [itemprop=articleBody], main .vp-doc") : null) ??
        doc.querySelector(multiple ? "main,[role=main]" : "main,article,[role=main]") ??
        doc.body);
  const base = httpUrl(doc.querySelector("base")?.getAttribute("href"), url) ?? url;
  doc.querySelectorAll(noise).forEach((el) => el.remove());
  const scope = root.closest("article,.AnswerItem,.rich_media_area_primary") ?? root;
  scope.querySelectorAll('[role="tooltip"], [hidden], [aria-hidden="true"]').forEach((node) => {
    if (node.closest('a[rel~="author"],.nickname,[itemprop="author"],.byline')) node.remove();
  });
  const authors =
    multiple && !specialized
      ? []
      : [
          ...scope.querySelectorAll('a[rel~="author"],.byline a[itemprop="author"],.AuthorInfo-name a,#js_name'),
        ].flatMap((el) => {
          if (el.closest("aside,nav,blockquote,footer,.recommendations")) return [];
          const name = el.textContent?.trim();
          const href = httpUrl(el.getAttribute("href"), base);
          return name ? [{ name, ...(href ? { url: href } : {}) }] : [];
        });
  if (!authors.length && specialized && new URL(url).hostname === "sspai.com") {
    for (const anchor of scope.querySelectorAll('.author-item a.nickname[href^="/u/"]')) {
      const name = anchor.textContent?.trim();
      if (name) authors.push({ name, url: httpUrl(anchor.getAttribute("href"), url) });
    }
  }
  if (!authors.length && specialized && ["x.com", "twitter.com", "www.twitter.com"].includes(new URL(url).hostname)) {
    const profile = scope.querySelector('[data-testid="User-Name"] a[href^="/"]');
    const account = new URL(url).pathname.split("/")[1];
    if (account && profile?.getAttribute("href") === "/" + account) {
      authors.push({ name: profile.textContent?.trim() || "@" + account, url: new URL("/" + account, url).href });
    }
  }
  let headline: string | undefined;
  if (!multiple || specialized) collectCredits(scope, authors, (href) => httpUrl(href, base));
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent ?? "");
      for (const record of [data].flat().flatMap((value) => value?.["@graph"] ?? value)) {
        if (!["Article", "NewsArticle", "BlogPosting", "TechArticle"].includes(record?.["@type"])) continue;
        if (record.url && httpUrl(record.url, base)?.split("#")[0] !== url.split("#")[0]) continue;
        if (typeof record.headline === "string") headline = record.headline.trim();
        const explicit = authors.length > 0;
        for (const author of [record.author].flat()) {
          const name =
            typeof author === "string" ? author.trim() : typeof author?.name === "string" ? author.name.trim() : "";
          if (!name) continue;
          const href = typeof author?.url === "string" ? httpUrl(author.url, base) : undefined;
          const found = authors.find((a) => a.name === name);
          if (found) found.url ??= href;
          else if (!explicit) authors.push({ name, url: href });
        }
        if (authors.length) break;
      }
    } catch {
      /* Invalid publisher metadata is optional. */
    }
  }
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="author"]')?.content.trim();
  if (!authors.length && meta) authors.push({ name: meta });
  const articleTitle = !multiple || specialized ? articleHeading(scope, pageURL, headline) : undefined;
  if (specialized) {
    root.remove();
    doc.body.replaceChildren(root);
    root
      .querySelectorAll('nav, [role="navigation"], [data-testid="paywall"], [data-testid="socialContext"]')
      .forEach((el) => el.remove());
  }
  for (const el of doc.querySelectorAll("img,a")) {
    const attr = el.localName === "img" ? "src" : "href";
    const raw =
      attr === "src"
        ? el.getAttribute("data-src") || el.getAttribute("data-original") || el.getAttribute("src")
        : el.getAttribute("href");
    const resolved = httpUrl(raw, base);
    if (resolved) el.setAttribute(attr, resolved);
    else if (raw && !raw.startsWith("data:image/")) el.removeAttribute(attr);
    el.removeAttribute("srcset");
  }
  if (articleTitle) {
    const heading = scope.querySelector("h1");
    if (heading && root.contains(heading) && !heading.querySelector("img,video")) heading.remove();
  }
  const first = root.firstElementChild;
  if (first?.matches("h1,h2") && content(first) === doc.title.trim()) first.remove();
  const cover = root.querySelector(
    ":scope > img:first-child, :scope > figure:first-child:not(:has(figcaption)) > img:only-child",
  );
  if (
    cover &&
    cover.getAttribute("src") ===
      httpUrl(doc.querySelector('meta[property="og:image"]')?.getAttribute("content"), base) &&
    root.querySelector("p") &&
    root.querySelectorAll("img").length > 1 &&
    cover.nextElementSibling?.matches("img") &&
    cover.nextElementSibling.getAttribute("src") === cover.getAttribute("src")
  )
    cover.remove();
  for (const pre of doc.querySelectorAll("pre")) {
    for (const br of pre.querySelectorAll("br")) br.replaceWith("\n");
    const language = getCodeLanguage(pre);
    if (language) pre.dataset.language = language;
  }
  return { doc, root, articleTitle, authors, specialized, url, limited, unavailable };
}
type Prepared = ReturnType<typeof prepareArticle>;
const content = (el: Element) => el.textContent?.replace(/\s+/g, " ").trim() ?? "";
function assess(root: Element, html: string) {
  const safe = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true },
    FORBID_TAGS: ["script", "style", "form", "input", "button", "iframe", "object", "embed"],
    FORBID_ATTR: ["style", "srcdoc"],
  });
  const parsed = new DOMParser().parseFromString(safe, "text/html").body;
  const text = content(parsed);
  const paragraphs = [...root.querySelectorAll("p")]
    .filter((node) => !node.closest("nav,footer,aside,header") && !node.querySelector("style,script"))
    .map(content)
    .filter(Boolean);
  const ends = [paragraphs[0], paragraphs.at(-1)].filter(Boolean) as string[];
  let loss = text || parsed.querySelector("img") ? 0 : 100;
  for (const key of ends) if (!text.includes(key)) loss += 4;
  if (ends.length === 2 && text.indexOf(ends[0]!) > text.lastIndexOf(ends[1]!)) loss += 3;
  for (const selector of ["pre", "img", "h2,h3,h4", "table", "figcaption", "blockquote"]) {
    const count = root.querySelectorAll(selector).length;
    const kept = parsed.querySelectorAll(selector).length;
    if (count && !kept) loss += 3;
    else if (selector === "h2,h3,h4" && count > kept * 2) loss += 2;
  }
  const structures = "img,pre,blockquote,figcaption,table,h2,h3,h4";
  const identity = (element: Element) => (element.localName === "img" ? element.getAttribute("src") : content(element));
  const expected = [...root.querySelectorAll(structures)].map(identity);
  const actual = [...parsed.querySelectorAll(structures)].map(identity);
  const available = new Set(actual);
  const shared = expected.filter((key) => available.has(key));
  let cursor = 0;
  for (const key of actual) if (shared[cursor] === key) cursor++;
  if (cursor < shared.length) loss += 2;
  if (parsed.querySelector(noise)) loss += 10;
  return { cleanHtml: safe, cleanText: text, loss };
}
type Extraction = ReturnType<typeof assess> & {
  needsFallback: boolean;
  limited: boolean;
  authors: Prepared["authors"];
  articleTitle?: string;
  byline?: string;
  excerpt?: string;
};
export function extractArticle(
  prepared: Prepared,
  backup?: (doc: Document) => string,
  primary?: Extraction,
  onlyBackup = false,
): Extraction {
  if (prepared.unavailable)
    return {
      cleanHtml: "",
      cleanText: "",
      authors: [],
      loss: 100,
      limited: true,
      needsFallback: false,
    };
  const { doc, root, authors, specialized } = prepared;
  let article;
  try {
    if (!primary && !onlyBackup) article = new Readability(doc.cloneNode(true) as Document).parse();
  } catch {
    article = null;
  }
  let selected = primary ?? assess(root, article?.content ?? "");
  const needsFallback = selected.loss > 0;
  if (needsFallback && backup) {
    const alternate = assess(root, backup(doc.cloneNode(true) as Document));
    if (alternate.loss < selected.loss) selected = alternate;
  }
  if (selected.loss && backup && (specialized || !selected.cleanText)) {
    const original = assess(root, root.innerHTML);
    if (original.loss < selected.loss) selected = original;
  }
  const byline = authors.map((a) => a.name).join(", ") || primary?.byline || article?.byline || undefined;
  return {
    ...selected,
    needsFallback,
    limited: prepared.limited,
    articleTitle: prepared.articleTitle,
    authors,
    byline,
    excerpt: primary?.excerpt || article?.excerpt || undefined,
  };
}

export function articleFields({
  articleTitle,
  cleanText,
  cleanHtml,
  authors,
  byline,
  excerpt,
  loss,
  limited,
}: Extraction) {
  const truncated = cleanHtml.length > 2_000_000 || cleanText.length > 1_000_000;
  const completeness =
    !cleanText && !cleanHtml.includes("<img") ? "failed" : truncated || loss || limited ? "partial" : "complete";
  return {
    articleTitle,
    cleanHtml: cleanHtml.slice(0, 2_000_000),
    cleanText: cleanText.slice(0, 1_000_000),
    authors,
    byline,
    excerpt,
    completeness,
  } as const;
}
