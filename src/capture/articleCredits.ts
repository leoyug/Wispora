const text = (node?: Element | null) => node?.textContent?.replace(/\s+/g, " ").trim() ?? "";

export function articleHeading(scope: Element, url: URL, headline?: string) {
  const headings = scope.querySelectorAll("h1");
  if (headings.length !== 1) return;
  const heading = headings[0]!.cloneNode(true) as Element;
  heading
    .querySelectorAll("button,[data-nosnippet],.header-anchor,[aria-hidden=true]")
    .forEach((node) => node.remove());
  const title = text(heading)
    .replace(/\u200b/g, "")
    .trim();
  if (!title) return;
  const doc = scope.ownerDocument;
  const meta = (key: string) => doc.querySelector<HTMLMetaElement>(`meta[property="${key}"]`)?.content.trim();
  const og = meta("og:title")?.replace(/\s+/g, " ");
  const site = meta("og:site_name")?.split(/\s+[-–—|]\s+/)[0];
  const brand = (value: string) => value.toLowerCase().replace(/[.\s]/g, "");
  const brands = [site ?? "", url.hostname, ...url.hostname.split(".").slice(0, -1)].map(brand);
  const page = doc.title.replace(/\s+/g, " ").trim();
  if (og === title || headline === title || (page === title && !og)) return title;
  // A heading alone cannot tell us whether the last clause is a subtitle.
  for (const candidate of [og, page]) {
    if (!candidate?.startsWith(title)) continue;
    const rest = candidate.slice(title.length);
    if (!/^(?:\s*[|｜]\s*|\s+[-–—]\s+)/.test(rest)) continue;
    const suffix = rest
      .split(/\s*[|｜]\s*|\s+[-–—]\s+/)
      .at(-1)
      ?.toLowerCase();
    if (suffix && brands.includes(brand(suffix))) return title;
  }
}

type Credit = { name: string; url?: string };
const protectedContent = "figure,blockquote,pre,table,nav,.recommendations,figcaption";
const creditClass = /(?:^|[\s_-])(?:authors?|byline|writer|contributor)(?:$|[\s_-])/i;

// Work on the cloned source, while class names and relationships still exist.
// Never remove by image URL: the same portrait may appear in a figure later.
export function collectCredits(
  scope: Element,
  authors: Credit[],
  resolve: (href: string | null) => string | undefined,
) {
  const add = (name: string, url?: string) => {
    const existing = authors.find((a) => a.name === name);
    if (existing) existing.url ??= url;
    else authors.push({ name, ...(url ? { url } : {}) });
  };
  const paragraphs = [...scope.querySelectorAll("p")].filter((p) => !p.querySelector("style,script") && text(p));
  const first = paragraphs[0];
  const last = paragraphs.at(-1);
  if (first && !first.closest(protectedContent) && first.querySelectorAll("a").length === 1) {
    const link = first.querySelector("a")!;
    const name = text(link);
    if (
      !first.querySelector("img,video,code") &&
      name &&
      text(first).endsWith(name) &&
      /^(?:(?:[A-Za-z]+ \d{1,2}, \d{4} )?by |作者[：:]\s*)$/i.test(text(first).slice(0, -name.length))
    ) {
      add(name, resolve(link.getAttribute("href")));
      first.remove();
    }
  }
  // A semantic author link can identify a credit even without any CSS classes.
  for (const link of scope.querySelectorAll('a[rel~="author"]')) {
    if (link.closest(protectedContent) || !text(link)) continue;
    const group = link.parentElement;
    if (!group || !group.matches("header,footer,div,span,p") || group === scope) continue;
    if (!group.closest("header,footer") && !group.matches(".byline") && !creditClass.test(group.className)) continue;
    const portrait = [...group.children].find(
      (node) => node.matches("img") && node.getAttribute("alt")?.trim() === text(link),
    );
    if (!portrait && !link.querySelector("img")) continue;
    add(text(link), resolve(link.getAttribute("href")));
    portrait?.remove();
    link.remove();
    group.querySelectorAll(':scope > a[rel~="me"]').forEach((a) => a.remove());
    if (!text(group) && !group.querySelector("img,video,svg,figure")) group.remove();
  }
  const cards = [
    ...scope.querySelectorAll(
      '[itemprop~="author"],.byline,[class*="author" i],[class*="writer" i],[class*="contributor" i]',
    ),
  ];
  for (const card of cards) {
    if (!scope.contains(card) || card.querySelectorAll("img").length > 1) continue;
    if (
      card.closest(protectedContent) ||
      card.matches("img,a") ||
      card.querySelector("figure,pre,blockquote,table,h1,h2")
    )
      continue;
    if (!card.matches('[itemprop~="author"]') && !creditClass.test(card.getAttribute("class") ?? "")) continue;
    const insideBody =
      first &&
      last &&
      first.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING &&
      last.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_PRECEDING;
    if (insideBody && !card.closest("header,footer") && !card.matches('[itemprop~="author"]')) continue;
    const link = card.querySelector('a[rel~="author"],a[itemprop=url],a[itemprop=author]');
    const portrait = card.querySelector("img[alt]");
    const alt = portrait?.getAttribute("alt")?.trim();
    const label = card.querySelector("[itemprop=name],.author-name");
    const name = text(label) || text(link) || (alt && text(card).includes(alt) ? alt : "");
    if (!name || name.length > 100) continue;
    const profile = link ?? [...card.querySelectorAll("a[href]")].find((a) => text(a) === name);
    add(name, resolve(profile?.getAttribute("href") ?? null));
    if ([...card.querySelectorAll("p")].some((p) => text(p) && text(p) !== name)) {
      // A byline wrapper may also contain the lead. Trim only confirmed credit nodes.
      if (alt === name) portrait?.remove();
      if (label && text(label) === name) label.remove();
      if (profile && text(profile) === name) profile.remove();
      card.querySelectorAll(':scope > a[rel~="me"]').forEach((a) => a.remove());
      continue;
    }
    if (text(card).length > 300) continue;
    card.remove();
  }
}
