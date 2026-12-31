import { prepareArticle, extractArticle, articleFields } from "./articleExtraction";
import { matchesArticleCover, resolveArticleCoverUrl } from "./articleCover";

import type { PageCapture } from "./types";

function metaContent(...selectors: string[]) {
  for (const selector of selectors) {
    const content = document.querySelector<HTMLMetaElement>(selector)?.content.trim();
    if (content) return content;
  }
  return "";
}

function absoluteUrl(value?: string | null) {
  if (!value) return undefined;
  try {
    return new URL(value, location.href).href;
  } catch {
    return undefined;
  }
}

function readArticleCover() {
  for (const header of document.querySelectorAll("article header")) {
    const heading = header.querySelector("h1")?.textContent ?? "";
    const followingFigure = header.nextElementSibling;
    const images = [...header.querySelectorAll("img")];
    if (followingFigure?.matches("figure")) images.push(...followingFigure.querySelectorAll("img"));
    for (const image of images) {
      if (!matchesArticleCover(heading, image.alt, image.getAttribute("itemprop") ?? "")) continue;
      const url = resolveArticleCoverUrl(image.currentSrc || image.getAttribute("src"), location.href);
      if (url) return url;
    }
  }
  return undefined;
}

/** Runs only after an explicit user action through scripting.executeScript. */
export function readCurrentPage(
  backup?: (doc: Document) => string,
): PageCapture & { needsFallback: boolean; loss: number } {
  const article = extractArticle(prepareArticle(document, location.href), backup, undefined, !!backup);
  const canonicalUrl = absoluteUrl(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href);
  const favicon =
    absoluteUrl(document.querySelector<HTMLLinkElement>('link[rel~="icon"]')?.href) ?? absoluteUrl("/favicon.ico");

  const documentTitle = document.title.trim();
  const title = metaContent('meta[property="og:title"]', 'meta[name="twitter:title"]') || documentTitle;
  const description = metaContent(
    'meta[property="og:description"]',
    'meta[name="description"]',
    'meta[name="twitter:description"]',
  );

  return {
    title,
    documentTitle,
    description,
    url: location.href,
    baseUrl: /^https?:\/\//i.test(document.baseURI) ? document.baseURI : undefined,
    canonicalUrl,
    siteName: metaContent('meta[property="og:site_name"]') || undefined,
    ...articleFields(article),
    needsFallback: article.needsFallback,
    loss: article.loss,
    articleCover: readArticleCover(),
    ogImage: absoluteUrl(metaContent('meta[property="og:image"]', 'meta[name="twitter:image"]')),
    favicon,
  };
}
