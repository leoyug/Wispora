import type { LibraryItem } from "./inspiration";

export type DigestConnection = { currentId: string; term: string; via: "tag" | "title" | "focus" };
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const stop = new Set(
  "the a an and or to of for in with on how from this that your is by what are www com html https http 的 如何 使用 一个 什么 关于 我们 可以 这些".split(
    " ",
  ),
);
const normalize = (s: string) => s.normalize("NFKC").trim().toLowerCase();
type Signal = { term: string; via: DigestConnection["via"] };
function signals(item: LibraryItem, focus: string[], preview: boolean) {
  const terms = new Map<string, Signal>();
  const title = preview ? item.title.slice(0, 180) : item.title;
  const tags = preview ? item.tags.slice(0, 8).map((t) => t.slice(0, 48)) : item.tags;
  function add(term: string, via: Signal["via"]) {
    const key = normalize(term);
    if (key.length < 2 || key.length > 80 || stop.has(key) || /^\d+$/.test(key)) return;
    terms.set(key, { term, via });
  }
  if (normalize(title) !== normalize(item.siteHost)) {
    for (const word of segmenter.segment(title)) if (word.isWordLike) add(word.segment, "title");
  }
  for (const tag of tags) add(tag, "tag");
  const text = normalize([title, ...tags].join(" "));
  for (const term of focus)
    if (terms.has(normalize(term)) || (/\p{Script=Han}/u.test(term) && text.includes(normalize(term))))
      add(term, "focus");
  return terms;
}

export function matchPast(current: LibraryItem[], older: LibraryItem[], focus: string, preview: boolean) {
  const keywords = focus.split(/[\s,，、]+/).filter(Boolean);
  const index = new Map<string, Map<string, Signal>>();
  for (const entry of current) {
    for (const [key, signal] of signals(entry, keywords, preview)) {
      const matches = index.get(key) ?? new Map<string, Signal>();
      matches.set(entry.id, signal);
      index.set(key, matches);
    }
  }
  const ranked: { entry: LibraryItem; connection: DigestConnection; score: number }[] = [];
  for (const entry of older) {
    const candidates = new Map<string, { score: number; best: number; connection: DigestConnection }>();
    for (const [key, old] of signals(entry, keywords, preview)) {
      const matches = index.get(key);
      if (!matches) continue;
      for (const [currentId, signal] of matches) {
        const via = signal.via === old.via ? signal.via : "title";
        const weight = (via === "focus" ? 12 : via === "tag" ? 6 : 4) / Math.sqrt(matches.size);
        const candidate = candidates.get(currentId);
        const connection = { currentId, term: signal.term, via };
        candidates.set(currentId, {
          score: (candidate?.score ?? 0) + weight,
          best: Math.max(candidate?.best ?? 0, weight),
          connection: candidate && candidate.best >= weight ? candidate.connection : connection,
        });
      }
    }
    // Only three different targets can ever be used per issue.
    for (const pair of [...candidates.values()].sort((a, b) => b.score - a.score).slice(0, 3))
      ranked.push({ entry, ...pair });
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.entry.isFavorite) - Number(a.entry.isFavorite) ||
      b.entry.createdAt - a.entry.createdAt ||
      a.entry.id.localeCompare(b.entry.id),
  );
  const chosen: typeof ranked = [];
  for (const pair of ranked) {
    if (
      chosen.some(
        (p) => p.entry.canonicalUrl === pair.entry.canonicalUrl || p.connection.currentId === pair.connection.currentId,
      )
    )
      continue;
    chosen.push(pair);
    if (chosen.length === 3) break;
  }
  return chosen;
}
