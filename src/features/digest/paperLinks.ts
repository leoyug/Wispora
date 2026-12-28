import type { Story } from "./editionView";

// Only link literal names already present in the saved introduction.
export function introLinks(text: string, items: Pick<Story, "id" | "name">[]) {
  const candidates = items
    .filter((x) => x.name.trim().length > 1 && text.includes(x.name))
    .sort((a, b) => b.name.length - a.name.length);
  const result: { text: string; id?: string }[] = [];
  let offset = 0;
  while (offset < text.length) {
    let next = text.length;
    let match: (typeof candidates)[number] | undefined;
    for (const item of candidates) {
      const start = text.indexOf(item.name, offset);
      if (start >= 0 && start < next) {
        next = start;
        match = item;
      }
    }
    if (next > offset) result.push({ text: text.slice(offset, next) });
    if (!match) break;
    result.push({ text: match.name, id: match.id });
    offset = next + match.name.length;
  }
  return result;
}

export function paperDate(value: string | undefined, locale: string) {
  if (!value) return;
  const date = new Date(value.replaceAll(".", "-") + "T12:00:00");
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(date)
    : value;
}
