import type { DigestOptions } from "./digestOptions";
import type { ContentDigest } from "./digest";
export function applyLocalPreferences(digest: ContentDigest, options: DigestOptions, english: boolean): ContentDigest {
  const en = options.language === "en" || (options.language === "auto" && english);
  const terms = [...new Set(options.focus.split(/[\s,，、]+/).filter(Boolean))];
  const ranked = digest.entries.map((entry) => {
    const text = [entry.title, entry.description, ...entry.tags].join(" ").toLowerCase();
    const matches = terms.filter((term) => text.includes(term.toLowerCase()));
    return { entry, matches };
  });
  if (terms.length) ranked.sort((a, b) => b.matches.length - a.matches.length);
  const entries = ranked.map(({ entry, matches }) => {
    let description = entry.description;
    if (options.length === "brief") {
      if (description.length > 80) description = description.slice(0, 79) + "…";
    } else if (matches.length && options.voice !== "neutral" && !digest.editorial) {
      const focus = matches.slice(0, 2).join(en ? " and " : "、");
      const note = en
        ? "Worth a closer look for your interest in " + focus + "."
        : "如果你最近在关注「" + focus + "」，这条值得细看。";
      description = [description, note].filter(Boolean).join(" ");
    }
    return { ...entry, description };
  });
  const result = { ...digest, entries, coverStyle: options.style };
  const tags = Array.from(new Set(entries.flatMap((e) => e.tags))).slice(0, 2);
  const count = entries.length;
  if (en) {
    result.title = tags.length
      ? "Discoveries in " + tags.join(" and ")
      : digest.kind === "weekly"
        ? "This week’s finds"
        : "Today’s finds";
    result.introduction =
      count + " " + (count === 1 ? "save" : "saves") + (tags.length ? " about " + tags.join(" and ") : "") + ".";
    if (options.voice === "friendly") result.introduction += " Start with " + entries[0]?.title + ".";
    if (options.voice === "editor") result.introduction += " First up: " + entries[0]?.title + ".";
  } else if (options.voice !== "neutral" && entries.length) {
    result.introduction =
      options.voice === "friendly"
        ? "这次攒下了 " + count + " 条收藏，先从「" + entries[0]!.title + "」看起吧。"
        : "本期收录 " + count + " 条收藏，开篇是「" + entries[0]!.title + "」。";
  }
  if (options.length === "rich" && entries.length > 1)
    result.introduction +=
      (en ? " Also in this issue: " : "本期还可以看看") +
      entries
        .slice(1, 4)
        .map((e) => e.title)
        .join(en ? ", " : "、") +
      (en ? "." : "。");
  return result;
}
