import { archiveIssueLabel as issueName } from "@/src/i18n/digestIssue";
import { digestRangeLabel, newestIssueFirst, type ContentDigest, type DigestEntry } from "@/src/domain/digest";

import { digestCardDescription } from "./editionView";

export type Issue = {
  original?: string[];
  id: string;
  title: string;
  introduction: string;
  date: string;
  names: string[];
  number: number;
};

export { issueName };

export function productCandidates(digest: ContentDigest) {
  const entries = digest.entries.filter((entry) => entry.kind === "website");
  const featured =
    digest.editorial?.groups.flatMap((group) => group.items).filter((item) => item.level === "feature") ?? [];
  const order = [...new Set([...(digest.editorial?.picks ?? []), ...featured].map((item) => item.entryId))];
  const ranked = order
    .map((id) => entries.find((entry) => entry.id === id))
    .filter((entry): entry is DigestEntry => !!entry);
  return [...new Set([...ranked, ...entries])];
}

export function representativeProduct(digest: ContentDigest) {
  const candidates = productCandidates(digest);
  const hasImage = (entry: DigestEntry) => !!(entry.cover.fileId || entry.cover.blob || entry.cover.image);
  return (
    candidates.find((entry) => hasImage(entry) && entry.cover.source === "screenshot") ??
    candidates.find(hasImage) ??
    digest.entries.find(hasImage)
  );
}

// Some older issues have a saved headline but no structured editorial.
export function issueTitle(digest: ContentDigest) {
  if (digest.archiveCopy?.title != null) return digest.archiveCopy.title;
  const title = digest.title.trim();
  if (
    digest.editorial ||
    (title &&
      !/^(本期收藏回顾|这一天收藏的灵感|这一周，值得留住的灵感|This issue’s picks|This week’s finds|Today’s finds)$/.test(
        title,
      ))
  )
    return title;

  // For untitled local snapshots, quote a representative sentence without
  // synthesizing a headline from tag names or sending the archive to a model.
  const sources = digest.entries.length ? digest.entries : digest.retrospective;
  const frequency = new Map<string, number>();
  for (const source of sources)
    for (const tag of new Set(source.tags)) frequency.set(tag, (frequency.get(tag) ?? 0) + 1);
  const ranked = sources
    .map((source) => ({
      source,
      score: source.tags.reduce((best, tag) => Math.max(best, frequency.get(tag) ?? 0), 0),
    }))
    .sort((a, b) => b.score - a.score);
  for (const { source } of ranked) {
    const sentence = source.description
      .trim()
      .split(/[。！？\n]|[.!?]\s/)[0]
      ?.trim();
    if (sentence && sentence.length >= 6 && sentence.length <= 64) return sentence;
  }
  return ranked[0]?.source.title.trim() || title;
}

// Number the entire local archive before searching. The covered period can
// precede publication, especially when a missed issue is generated later.
export function productName(entry: DigestEntry, short?: string) {
  if (short && entry.title.includes(short)) return short;
  const title = entry.title.trim();
  if (entry.kind === "article") return title || entry.siteHost;
  const name = title.split(/\s+[|—–-]\s+|[:：]\s+/)[0]?.trim();
  return name || entry.siteHost;
}

export function archiveIssues(history: readonly ContentDigest[]) {
  return [...history].sort(newestIssueFirst).map((digest, index) => {
    const entries = digest.entries.length ? digest.entries : digest.retrospective;
    const picks = new Map((digest.editorial?.picks ?? []).map((pick) => [pick.entryId, pick.name]));
    const ordered = new Set([...picks.keys(), ...entries.map((entry) => entry.id)]);
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    const names = Array.from(ordered, (id) => byId.get(id))
      .filter((e): e is DigestEntry => !!e)
      .map((entry) => productName(entry, picks.get(entry.id)));
    return {
      digest,
      id: digest.id,
      names,
      original: [digest.title, digest.introduction, ...entries.map((entry) => entry.title)],
      title: issueTitle(digest),
      introduction: digestCardDescription(digest.archiveCopy?.names ?? names, digest.introduction, entries.length),
      date: digestRangeLabel(digest),
      number: history.length - index,
    };
  });
}

export function filterIssues<T extends Issue>(issues: readonly T[], search: string) {
  const query = search.trim().toLocaleLowerCase();
  if (!query) return issues;
  const number = /^issue\s*0*(\d+)$/.exec(query);
  return issues.filter((issue) =>
    number
      ? issue.number === Number(number[1])
      : [
          issueName(issue.number),
          issue.title,
          issue.introduction,
          issue.date,
          ...(issue.original ?? []),
          ...issue.names,
        ].some((value) => value.toLocaleLowerCase().includes(query)),
  );
}

export function canResume(key: string) {
  try {
    const offset = Number(localStorage.getItem(key));
    return Number.isFinite(offset) && offset > 0;
  } catch {
    return false;
  }
}
