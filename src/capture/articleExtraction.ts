import { articleHeading, collectCredits } from "./articleCredits";
import DOMPurify from "dompurify";
import { Readability } from "@mozilla/readability";
import { getCodeLanguage } from "./codeLanguage";

const noise =
  '#comments, [data-testid="reply"], [data-testid="recommendations"], .comment-list, .article-suspended-panel, .RichContent-actions, .copy-code-btn, .js_follow_area, .js_related_area, .highlight .blob-num';
const xHosts = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com"]);
const xRoot = '.x-article-body,[data-testid="twitterArticleReadView"],[data-testid="longformRichTextComponent"]';
function siteRoot(doc: Document, page: URL) {
  const { hostname: host, pathname: path } = page;
  const status = path.match(/^\/[^/]+\/status\/(\d+)(?:\/|$)/)?.[1];
  if (xHosts.has(host) && status) {
    for (const link of doc.querySelectorAll('article a[href*="/status/"]')) {
      const href = httpUrl(link.getAttribute("href"), page.href);
      if (!href) continue;
      const target = new URL(href);
      if (!xHosts.has(target.hostname) || target.pathname.match(/^\/[^/]+\/status\/(\d+)/)?.[1] !== status) continue;
      const root = link.closest("article")?.querySelector(xRoot);
      if (root) return root;
    }
    return;
  }
  if (host === "mp.weixin.qq.com" && /^\/s(?:\/|$)/.test(path)) return doc.querySelector("#js_content");
  if (host === "zhuanlan.zhihu.com" && /^\/p\/\d+/.test(path))
    return doc.querySelector(".Post-RichTextContainer,.Post-RichText");
  const answer = path.match(/^\/question\/\d+\/answer\/(\d+)/)?.[1];
  if (host === "www.zhihu.com" && answer) {
    for (const item of doc.querySelectorAll(".AnswerItem")) {
      const meta = item.querySelector('[itemprop="url"]');
      const href = httpUrl(meta?.getAttribute("content") || meta?.getAttribute("href"), page.href);
      if (item.getAttribute("data-zop-id") === answer ||
          (href && new URL(href).pathname.replace(/\/$/, "") === path.replace(/\/$/, "")))
        return item.querySelector(".RichContent-inner");
    }
    return;
  }
  if (host === "juejin.cn" && /^\/post\/\d+/.test(path)) return doc.querySelector(".article-content, #article-root");
  if ((host === "medium.com" || host.endsWith(".medium.com")) && path.split("/").filter(Boolean).length >= 2)
    return doc.querySelector("article");
  if (host === "sspai.com" && /^\/post\/\d+\/?$/.test(path))
    return doc.querySelector("article .article-body .article__main__content");
  if ((host === "vuejs.org" || host.endsWith(".vuejs.org")) && path.startsWith("/guide/"))
    return doc.querySelector("main .vt-doc");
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
// Resolve lazy sources before Readability strips publisher-specific attributes.
function imageSource(image: Element, base: string) {
  const resolve = (raw: string | null) => raw?.trim() && httpUrl(raw.trim(), base);
  for (const attr of ["data-src", "data-original", "data-lazy-src", "data-actualsrc"]) {
    const src = resolve(image.getAttribute(attr));
    if (src) return src;
  }
  const original = image.getAttribute("src");
  const sources = [image, ...(image.closest("picture")?.querySelectorAll("source") ?? [])];
  for (const source of sources) {
    const set = source.getAttribute("data-srcset") || source.getAttribute("srcset");
    if (!set) continue;
    // URL tokens can contain commas, including image CDN transform parameters.
    let best: string | undefined;
    let largest = 0;
    const entries = /[^,\s]\S*/g;
    for (let match = entries.exec(set); match; match = entries.exec(set)) {
      const token = match[0];
      const candidate = resolve(token.replace(/,+$/, ""));
      let size = 1;
      if (!token.endsWith(",")) {
        const comma = set.indexOf(",", entries.lastIndex);
        const end = comma < 0 ? set.length : comma;
        size = parseFloat(set.slice(entries.lastIndex, end)) || 1;
        entries.lastIndex = end + 1;
      }
      if (candidate && size > largest) {
        best = candidate;
        largest = size;
      }
    }
    if (best) return best;
  }
  return resolve(original) || (original?.startsWith("data:image/") ? original : undefined);
}

export function prepareArticle(source: Document, url: string) {
  const doc = source.cloneNode(true) as Document;
  const pageURL = new URL(url);
  const candidate = siteRoot(doc, pageURL);
  const missingTarget = !candidate && (
    (pageURL.hostname === "www.zhihu.com" && /\/answer\/\d+/.test(pageURL.pathname) && !!doc.querySelector(".AnswerItem")) ||
    (xHosts.has(pageURL.hostname) && pageURL.pathname.includes("/status/") && !!doc.querySelector(xRoot))
  );
  const unavailable = missingTarget ||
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
    !!candidate.querySelector("p,pre,figure,blockquote,h2,img,table,li,[data-block=true]") &&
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
  function profileUrl(raw: string | null) {
    if (!raw?.trim() || raw.trim().startsWith("#")) return;
    const href = httpUrl(raw, base);
    if (!href || href.split("#")[0] === pageURL.href.split("#")[0]) return;
    const { username, password } = new URL(href);
    return username || password ? undefined : href;
  }
  const medium = specialized && (pageURL.hostname === "medium.com" || pageURL.hostname.endsWith(".medium.com"));
  if (medium) {
    for (const link of root.querySelectorAll('a[data-testid="authorName"]')) {
      if (link.closest("blockquote,figure,aside")) continue;
      const profile = profileUrl(link.getAttribute("href"));
      if (profile && new URL(profile).origin === pageURL.origin && /^\/@[^/]+$/.test(new URL(profile).pathname))
        link.setAttribute("href", new URL(profile).pathname);
      link.setAttribute("rel", "author");
    }
  }
  const authors =
    multiple && !specialized
      ? []
      : [
          ...scope.querySelectorAll('a[rel~="author"],.byline a[itemprop="author"],.AuthorInfo-name a,#js_name'),
        ].flatMap((el) => {
          if (el.closest("aside,nav,blockquote,figure,pre,table,footer,.recommendations")) return [];
          const name = el.textContent?.trim();
          const href = profileUrl(el.getAttribute("href"));
          return name ? [{ name, ...(href ? { url: href } : {}) }] : [];
        });
  if (!authors.length && specialized && pageURL.hostname === "sspai.com") {
    for (const anchor of scope.querySelectorAll('.author-item a.nickname[href^="/u/"]')) {
      const name = anchor.textContent?.trim();
      if (name) authors.push({ name, url: httpUrl(anchor.getAttribute("href"), url) });
    }
  }
  if (!authors.length && specialized && xHosts.has(pageURL.hostname)) {
    const account = pageURL.pathname.split("/")[1];
    const profile = [...scope.querySelectorAll("a[href]")].find(link =>
      !root.contains(link) && link.getAttribute("href") === "/" + account && content(link));
    if (account && profile) authors.push({ name: content(profile), url: new URL("/" + account, url).href });
  }
  let headline: string | undefined;
  if (!multiple || specialized) collectCredits(scope, authors, profileUrl);
  const targeted = pageURL.hostname === "www.zhihu.com" && pageURL.pathname.includes("/answer/");
  const metadata = targeted || (multiple && !specialized) ? [] : doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of metadata) {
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
          const href = typeof author?.url === "string" ? profileUrl(author.url) : undefined;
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
  if (!authors.length && meta && !multiple && !targeted) authors.push({ name: meta });
  const credits: typeof authors = [];
  for (const author of authors) {
    const name = author.name.replace(/[\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim();
    if (!name) continue;
    const previous = credits.find(a => a.name === name && (!author.url || !a.url || a.url === author.url));
    if (!previous) credits.push({ ...author, name });
    else if (author.url) previous.url ??= author.url;
  }
  // Readability can remove just the first author, leaving orphan links in the lead.
  for (const link of root.querySelectorAll('header a[rel~="author"], .byline a[rel~="author"]')) {
    const row = link.parentElement;
    if (!row || row === root || link.closest("figure,blockquote,aside") || !credits.some(a => a.name === content(link))) continue;
    const remainder = row.cloneNode(true) as Element;
    remainder.querySelectorAll('a[rel~="author"]').forEach(a => a.remove());
    if (!remainder.querySelector("img,video,figure,pre,table") && /^[\s·,，、&|]*$/.test(content(remainder))) row.remove();
  }
  let articleTitle = !multiple || specialized ? articleHeading(scope, pageURL, headline) : undefined;
  if (specialized && xHosts.has(pageURL.hostname) && root.matches(".x-article-body")) {
    const heading = scope.querySelector("h1");
    if (heading && !root.contains(heading)) articleTitle = content(heading) || articleTitle;
    const status = pageURL.pathname.split("/")[3]!;
    const cover = scope.querySelector('a[href*="/article/' + status + '/"] img');
    if (cover && !root.contains(cover) && heading && (cover.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING))
      root.prepend(cover);
  }
  if (medium) {
    root.querySelectorAll('[data-testid="authorPhoto"],[data-testid="authorName"],[data-testid="storyReadTime"],[data-testid="storyPublishDate"]')
      .forEach(node => { if (!node.closest("figure,blockquote,pre")) node.remove(); });
  }
  if (pageURL.hostname === "web.dev") root.querySelectorAll('.devsite-article-body .nl-signup:has(a[href*="/newsletter"])').forEach(el => el.remove());
  if (pageURL.hostname === "vuejs.org" || pageURL.hostname.endsWith(".vuejs.org"))
    root.querySelectorAll(".vt-doc [hidden], .vt-doc .vue-mastery-link, main > .edit-link").forEach(el => el.remove());
  if (specialized) {
    root.remove();
    doc.body.replaceChildren(root);
    root
      .querySelectorAll('nav, [role="navigation"], [data-testid="paywall"], [data-testid="meteredContentGate"], [data-testid="socialContext"]')
      .forEach((el) => el.remove());
  }
  if (specialized && pageURL.hostname === "github.com") {
    for (const box of root.querySelectorAll('li input[type="checkbox"]'))
      box.replaceWith(box.hasAttribute("checked") ? "☑ " : "☐ ");
  }
  for (const el of doc.querySelectorAll("img,a")) {
    if (el.localName === "a") {
      const href = httpUrl(el.getAttribute("href"), base);
      if (href) el.setAttribute("href", href);
      else el.removeAttribute("href");
      continue;
    }
    const resolved = imageSource(el, base);
    if (resolved) el.setAttribute("src", resolved);
    else el.removeAttribute("src");
    for (const attr of ["srcset","data-srcset","data-src","data-original","data-actualsrc","data-lazy-src"])
      el.removeAttribute(attr);
  }
  doc.querySelectorAll("picture > source").forEach(source => source.remove());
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
  return { doc, root, articleTitle, authors: credits, specialized, url, limited, unavailable };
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
  if (ends.length === 2 && text.includes(ends[1]!) && text.indexOf(ends[0]!) > text.lastIndexOf(ends[1]!)) loss += 3;
  for (const selector of ["pre", "img", "h2,h3,h4", "table", "figcaption", "blockquote", "math"]) {
    const count = root.querySelectorAll(selector).length;
    const kept = parsed.querySelectorAll(selector).length;
    if (count && !kept) loss += 3;
    else if (selector === "h2,h3,h4" ? count > kept * 2 : count > kept) loss += 2;
  }
  const structures = "img,pre,blockquote,figcaption,table,h2,h3,h4,math";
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
