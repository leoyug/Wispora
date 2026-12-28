import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import { readLimitedHtml } from "./readLimitedHtml";

export type FollowUpdate = { title: string; url: string; date?: string };

function publicLink(raw: string | null, base?: URL) {
  if (!raw?.trim() || raw.startsWith("#")) return;
  try {
    const url = new URL(raw, base);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url;
  } catch { /* Ignore malformed entries. */ }
}

export function parseUpdates(text: string, base: URL) {
  const posts = new Map<string, FollowUpdate>();
  function add(title: string | null, href: string | null, date?: string | null) {
    const url = publicLink(href, base);
    const label = title?.trim().replace(/\s+/g, " ");
    if (!url || !label || url.href === base.href || posts.has(url.href)) return;
    const time = Date.parse(date ?? "");
    posts.set(url.href, { title: label.slice(0, 240), url: url.href,
      date: Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : undefined });
  }

  let feed: URL | undefined;
  if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[^]*?-->\s*)*<(?:rss|feed|rdf:RDF)\b/i.test(text)) {
    const xml = new DOMParser().parseFromString(text, "application/xml");
    for (const entry of xml.querySelectorAll("item, entry")) {
      const link = entry.querySelector('link[rel="alternate"], link:not([rel])');
      add(entry.querySelector("title")?.textContent ?? null,
        link?.getAttribute("href") ?? link?.textContent ?? null,
        entry.querySelector("pubDate, published, updated")?.textContent);
    }
  } else {
    // Keep remote markup inert. Render only bounded text and validated links.
    const template = document.createElement("template");
    template.innerHTML = text;
    const root = template.content;
    for (const link of root.querySelectorAll('link[rel~="alternate"][type*="rss" i], link[rel~="alternate"][type*="atom" i]')) {
      const candidate = publicLink(link.getAttribute("href"), base);
      if (candidate?.origin === base.origin && candidate.href !== base.href) { feed = candidate; break; }
    }
    for (const heading of root.querySelectorAll("h2, h3")) {
      if (!/^(?:(?:featured|selected|recent) )?projects$|^(?:精选|近期|开源)?项目$/i.test(heading.textContent?.trim() ?? "")) continue;
      const group = heading.nextElementSibling;
      for (const link of group?.querySelectorAll("a[href]:has(h3,h4)") ?? []) {
        add(link.querySelector("h3,h4")?.textContent ?? null, link.getAttribute("href"), link.querySelector("time")?.getAttribute("datetime"));
      }
    }
    for (const row of root.querySelectorAll("article, main li, [itemtype$='/BlogPosting'], .post-entry, .project")) {
      const time = row.querySelector("time");
      const link = row.querySelector("h1 a, h2 a, h3 a, a[rel~=bookmark], a[itemprop=url], a:has(h2,h3)") ??
        (row.matches(".project, .post-entry") ? row.querySelector("a[href]") : null) ??
        (time ? row.querySelector("a[href]") : null);
      if (link) add(link.querySelector("h2,h3")?.textContent ?? link.textContent, link.getAttribute("href"), time?.getAttribute("datetime"));
    }
  }
  const entries = Array.from(posts.values());
  if (entries.every(entry => entry.date)) entries.sort((a, b) => b.date!.localeCompare(a.date!));
  return { entries: entries.slice(0, 4), feed };
}

export function fetchFollowUpdates(raw: string, signal: AbortSignal) {
  const home = publicLink(raw);
  if (!home) throw new Error("Invalid source");
  return withRequestedHostPermissions([`${home.protocol}//${home.hostname}/*`], async granted => {
    if (!granted) return null;
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
    async function read(url: URL) {
      const res = await fetch(url, { signal: timeout, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
      if (!res.ok) throw new Error("Unavailable");
      return parseUpdates(await readLimitedHtml(res), url);
    }
    const page = await read(home);
    if (page.feed) {
      try {
        const feed = await read(page.feed);
        if (feed.entries.length) return feed.entries;
      } catch (error) {
        if (!page.entries.length) throw error;
      }
    }
    return page.entries;
  });
}
